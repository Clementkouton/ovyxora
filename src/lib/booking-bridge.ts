import { prisma } from "@/lib/prisma"
import { sendBookingConfirmationEmail } from "@/lib/mail"
import { getCommunicationPrefs } from "@/lib/connect-prefs"
import { formatSequentialNumber } from "@/lib/format"

/**
 * ===========================================================================
 * OVYXORA — Pont automatique BooklyPro → CashFlow AI
 * ---------------------------------------------------------------------------
 * À la confirmation d'une réservation :
 *   1. le client est créé dans Customer s'il n'existe pas (par e-mail) ;
 *   2. une facture Invoice est générée et liée au booking (invoiceId) ;
 *   3. l'e-mail de confirmation Gmail est envoyé — sauf si le client a
 *      désactivé les communications de rendez-vous dans ses préférences
 *      (Étape 6) ;
 *   4. les rappels 24 h / 1 h seront traités par /api/cron/reminders.
 * ===========================================================================
 */

export async function runCashflowBridge(bookingId: string): Promise<string> {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: {
      service: { select: { title: true, price: true, currency: true } },
      client: { select: { id: true, email: true, name: true, phone: true } },
      organization: { select: { id: true, name: true, currency: true } },
      staff: { select: { name: true } },
    },
  })
  if (!booking) return "Pont impossible : réservation introuvable."

  // 1. Client existant dans le CRM de l'organisation ?
  let customer = await prisma.customer.findFirst({
    where: { organizationId: booking.organizationId, email: booking.client.email },
  })
  if (!customer) {
    customer = await prisma.customer.create({
      data: {
        organizationId: booking.organizationId,
        userId: booking.client.id,
        name: booking.client.name,
        email: booking.client.email,
        phone: booking.client.phone,
        isProspect: false,
      },
    })
  }

  // 2. Facture automatique liée au booking.
  let invoiceMessage = ""
  if (!booking.invoiceId) {
    const year = new Date().getFullYear()
    const count = await prisma.invoice.count({
      where: {
        organizationId: booking.organizationId,
        type: "INVOICE",
        createdAt: { gte: new Date(`${year}-01-01T00:00:00.000Z`) },
      },
    })
    const number = formatSequentialNumber("FAC", year, count + 1)
    const amount = booking.service.price
    const invoice = await prisma.invoice.create({
      data: {
        organizationId: booking.organizationId,
        customerId: customer.id,
        number,
        type: "INVOICE",
        status: "SENT",
        items: JSON.stringify([
          {
            description: `${booking.service.title} — réservation du ${booking.startTime.toLocaleDateString("fr-FR")}`,
            quantity: 1,
            unitPrice: amount,
            taxRate: 0,
          },
        ]),
        subtotal: amount,
        taxTotal: 0,
        discount: 0,
        total: amount,
        currency: booking.service.currency,
        dueDate: booking.startTime,
        notes: `Générée automatiquement depuis BooklyPro (réservation ${booking.id.slice(-6)}).`,
      },
    })
    await prisma.booking.update({ where: { id: booking.id }, data: { invoiceId: invoice.id } })
    invoiceMessage = `Facture ${number} générée dans CashFlow AI.`
  }

  // 3. E-mail de confirmation Gmail (simulé si Gmail non configuré) —
  //    respecte les préférences de communication du client (Étape 6).
  const clientAllowsBookingEmails = (await getCommunicationPrefs(booking.client.id)).booking
  const delivery = clientAllowsBookingEmails
    ? await sendBookingConfirmationEmail(
        booking.client.email,
        booking.client.name,
        booking.organization.name,
        booking.service.title,
        booking.startTime,
        booking.staff?.name ?? undefined
      )
    : { status: "SKIPPED" as const }

  // 4. Notification client.
  await prisma.notification.create({
    data: {
      userId: booking.client.id,
      organizationId: booking.organizationId,
      title: "Réservation confirmée",
      message: `Votre rendez-vous « ${booking.service.title} » chez ${booking.organization.name} est confirmé.`,
      type: "SUCCESS",
      actionUrl: "/connect/client",
    },
  })

  const emailMessage =
    delivery.status === "SENT"
      ? "E-mail de confirmation envoyé via Gmail."
      : delivery.status === "SKIPPED"
        ? "E-mail de confirmation non envoyé : désactivé par les préférences du client."
        : "E-mail de confirmation simulé (Gmail non configuré) — contenu journalisé."
  return `${invoiceMessage} ${emailMessage}`.trim()
}
