import type { NextRequest } from "next/server"
import { prisma } from "@/lib/prisma"
import { jsonOk, jsonError } from "@/lib/api"
import { sendBookingReminderEmail } from "@/lib/mail"
import { getCommunicationPrefs } from "@/lib/connect-prefs"
import { dispatchAutomationTrigger, runDueMonthEndAutomations } from "@/lib/ai/automations"

/**
 * ===========================================================================
 * OVYXORA — Planificateur des rappels BooklyPro (LOT 7)
 * ---------------------------------------------------------------------------
 * Exécuté quotidiennement par Vercel Cron (vercel.json, 08:00 UTC) et
 * interrogeable manuellement avec le jeton CRON_SECRET :
 *   1. rappels 24 h avant les rendez-vous du lendemain (drapeau reminder24hSent) ;
 *   2. rappels 1 h avant les rendez-vous de l'heure suivante (reminder1hSent) ;
 *   3. bascule automatique des factures SENT échues en OVERDUE, puis
 *      déclencheur « Facture en retard » par organisation concernée ;
 *   4. automatisations « Fin de mois » OVYXORA AI — rapport d'activité,
 *      exécuté le dernier jour du mois (un passage par mois civil).
 * Chaque envoi est journalisé dans MailLog par le transporteur Nodemailer.
 * Les rappels respectent les préférences de communication du client (Étape 6) :
 * un client ayant désactivé les e-mails de rendez-vous n'est jamais relancé.
 * ===========================================================================
 */

const WINDOW_MS = 60 * 60 * 1000
const BATCH_LIMIT = 100

export async function GET(request: NextRequest) {
  const authorization = request.headers.get("authorization") ?? ""
  const secret = process.env.CRON_SECRET ?? ""
  if (!secret || authorization !== `Bearer ${secret}`) {
    return jsonError("Accès refusé : jeton de planificateur manquant ou invalide.", 401)
  }

  const now = new Date()

  // 1. Rappels 24 h : rendez-vous dans la fenêtre [23 h, 25 h] à venir.
  const in23h = new Date(now.getTime() + 23 * WINDOW_MS)
  const in25h = new Date(now.getTime() + 25 * WINDOW_MS)
  const bookings24h = await prisma.booking.findMany({
    where: {
      status: { in: ["PENDING", "CONFIRMED"] },
      startTime: { gte: in23h, lte: in25h },
      reminder24hSent: false,
    },
    include: {
      service: { select: { title: true } },
      client: { select: { id: true, email: true, name: true } },
      organization: { select: { name: true } },
    },
    take: BATCH_LIMIT,
  })

  let reminder24hCount = 0
  for (const booking of bookings24h) {
    // Préférences de communication (Étape 6) : rappels 24 h désactivables.
    if (!(await getCommunicationPrefs(booking.client.id)).booking) {
      continue
    }
    const delivery = await sendBookingReminderEmail(
      booking.client.email,
      booking.client.name,
      booking.organization.name,
      booking.service.title,
      booking.startTime
    )
    if (delivery.status !== "FAILED") {
      await prisma.booking.update({
        where: { id: booking.id },
        data: { reminder24hSent: true },
      })
      reminder24hCount += 1
    }
  }

  // 2. Rappels 1 h : rendez-vous dans la fenêtre [55 min, 65 min] à venir.
  const in55min = new Date(now.getTime() + 55 * 60 * 1000)
  const in65min = new Date(now.getTime() + 65 * 60 * 1000)
  const bookings1h = await prisma.booking.findMany({
    where: {
      status: { in: ["PENDING", "CONFIRMED"] },
      startTime: { gte: in55min, lte: in65min },
      reminder1hSent: false,
    },
    include: {
      service: { select: { title: true } },
      client: { select: { id: true, email: true, name: true } },
      organization: { select: { name: true } },
    },
    take: BATCH_LIMIT,
  })

  let reminder1hCount = 0
  for (const booking of bookings1h) {
    // Préférences de communication (Étape 6) : rappels 1 h désactivables.
    if (!(await getCommunicationPrefs(booking.client.id)).booking) {
      continue
    }
    const delivery = await sendBookingReminderEmail(
      booking.client.email,
      booking.client.name,
      booking.organization.name,
      booking.service.title,
      booking.startTime
    )
    if (delivery.status !== "FAILED") {
      await prisma.booking.update({
        where: { id: booking.id },
        data: { reminder1hSent: true },
      })
      reminder1hCount += 1
    }
  }

  // 3. Factures échues : SENT dont l'échéance est dépassée → OVERDUE.
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const overdueWhere = {
    status: "SENT",
    type: "INVOICE",
    dueDate: { lt: startOfToday },
  } as const
  // Lecture préalable pour alimenter les automatisations intermodules (Étape 5).
  const overdueInvoices = await prisma.invoice.findMany({
    where: overdueWhere,
    select: {
      organizationId: true,
      number: true,
      total: true,
      currency: true,
      dueDate: true,
      customer: { select: { name: true } },
    },
    take: BATCH_LIMIT,
  })
  const overdueResult = await prisma.invoice.updateMany({
    where: overdueWhere,
    data: { status: "OVERDUE" },
  })

  // 4. Automatisations intermodules : déclencheur « Facture en retard » par
  //    organisation concernée (le moteur ne lève jamais d'exception).
  const invoicesByOrganization = new Map<string, typeof overdueInvoices>()
  for (const invoice of overdueInvoices) {
    const list = invoicesByOrganization.get(invoice.organizationId) ?? []
    list.push(invoice)
    invoicesByOrganization.set(invoice.organizationId, list)
  }
  for (const [organizationId, invoices] of invoicesByOrganization) {
    for (const invoice of invoices) {
      const dueDate = invoice.dueDate ? new Date(invoice.dueDate) : null
      const daysLate = dueDate
        ? Math.max(0, Math.floor((startOfToday.getTime() - dueDate.getTime()) / (24 * 3600 * 1000)))
        : 0
      await dispatchAutomationTrigger(organizationId, "INVOICE_OVERDUE", {
        invoiceNumber: invoice.number,
        customerName: invoice.customer?.name ?? "Client",
        amount: invoice.total,
        currency: invoice.currency,
        dueDate: dueDate ? dueDate.toLocaleDateString("fr-FR") : "—",
        daysLate,
      })
    }
  }

  // 5. Automatisations « Fin de mois » (OVYXORA AI) : le rapport d'activité
  //    est préparé le dernier jour du mois ; runDueMonthEndAutomations
  //    garantit un seul passage par mois civil (garde lastRunAt) et ne lève
  //    jamais d'exception.
  const isLastDayOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate() === now.getDate()
  let monthEndRuns = 0
  if (isLastDayOfMonth) {
    const monthEndOrganizations = await prisma.workflowAutomation.findMany({
      where: { trigger: "MONTH_END", isActive: true },
      select: { organizationId: true },
      distinct: ["organizationId"],
      take: 200,
    })
    for (const row of monthEndOrganizations) {
      monthEndRuns += await runDueMonthEndAutomations(row.organizationId)
    }
  }

  return jsonOk({
    runAt: now.toISOString(),
    reminder24h: reminder24hCount,
    reminder1h: reminder1hCount,
    invoicesMarkedOverdue: overdueResult.count,
    monthEndAutomations: monthEndRuns,
  })
}
