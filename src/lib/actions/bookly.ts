"use server"

import { revalidatePath } from "next/cache"
import { prisma } from "@/lib/prisma"
import { authorizeAction } from "@/lib/session"
import { AUDIT_ACTIONS, logAudit } from "@/lib/security/audit"
import { manualBookingSchema } from "@/lib/validations"
import { computeAvailableSlots } from "@/lib/booking-availability"
import { runCashflowBridge } from "@/lib/booking-bridge"
import { sendBookingConfirmationEmail } from "@/lib/mail"
import { findOrCreateClientUser } from "@/lib/client-user"
import { formatCurrency, formatSequentialNumber } from "@/lib/format"
import type { CashFlowActionState } from "@/lib/actions/types"

/**
 * ===========================================================================
 * OVYXORA — Server Actions BooklyPro (LOT 6a)
 * ---------------------------------------------------------------------------
 * Agenda de l'équipe : réservations manuelles validées par le moteur de
 * disponibilités (horaires hebdo + chevauchements), e-mail de confirmation
 * Nodemailer à la création, cycle de vie (confirmer / terminer / annuler)
 * avec pont automatique BooklyPro → CashFlow AI (facture générée).
 * ===========================================================================
 */

function firstZodError(error: { issues: Array<{ message: string }> }): string {
  return error.issues[0]?.message ?? "Les informations transmises sont incomplètes."
}

// ---------------------------------------------------------------------------
// 1. Création manuelle d'une réservation (agenda de l'équipe)
// ---------------------------------------------------------------------------

export async function createManualBookingAction(
  _prevState: CashFlowActionState,
  formData: FormData
): Promise<CashFlowActionState> {
  const parsed = manualBookingSchema.safeParse({
    organizationId: formData.get("organizationId"),
    serviceId: formData.get("serviceId"),
    staffId: formData.get("staffId") ?? "",
    clientName: formData.get("clientName"),
    clientEmail: formData.get("clientEmail"),
    clientPhone: formData.get("clientPhone") ?? "",
    date: formData.get("date"),
    slot: formData.get("slot"),
    notes: formData.get("notes") ?? "",
  })
  if (!parsed.success) {
    return { error: firstZodError(parsed.error) }
  }

  const auth = await authorizeAction(parsed.data.organizationId, {
    module: "BOOKLY_PRO",
    permission: ["booking_manage_all", "booking_manage_own"],
  })
  if (!auth.ok) {
    return { error: auth.error }
  }

  const service = await prisma.service.findUnique({
    where: { id: parsed.data.serviceId },
    select: { id: true, title: true, durationMinutes: true, price: true, currency: true, organizationId: true },
  })
  if (!service || service.organizationId !== auth.organization.id) {
    return { error: "Prestation introuvable dans votre organisation." }
  }

  // Le prestataire : celui choisi (si gestion globale) sinon l'utilisateur courant.
  const canAll = auth.role === "OWNER" || auth.role === "ADMIN" || auth.role === "PLANNING_MANAGER"
  const staffId = canAll && parsed.data.staffId && parsed.data.staffId.length > 0 ? parsed.data.staffId : auth.user.id

  const membership = await prisma.organizationMember.findUnique({
    where: { userId_organizationId: { userId: staffId, organizationId: auth.organization.id } },
    include: { user: { select: { name: true } } },
  })
  if (!membership || !membership.isActive) {
    return { error: "Le prestataire sélectionné n'est pas un membre actif de l'organisation." }
  }

  // Validation du créneau via le moteur de disponibilités.
  const availability = await computeAvailableSlots({
    organizationId: auth.organization.id,
    serviceId: service.id,
    staffId,
    date: parsed.data.date,
  })
  if (!availability.slots.includes(parsed.data.slot)) {
    return {
      error: availability.message ?? "Créneau indisponible : choisissez un autre horaire.",
    }
  }

  const client = await findOrCreateClientUser({
    email: parsed.data.clientEmail,
    name: parsed.data.clientName,
    phone: parsed.data.clientPhone,
  })

  const startTime = new Date(`${parsed.data.date}T${parsed.data.slot}:00`)
  const endTime = new Date(startTime.getTime() + service.durationMinutes * 60 * 1000)

  const booking = await prisma.booking.create({
    data: {
      organizationId: auth.organization.id,
      serviceId: service.id,
      clientId: client.id,
      staffId,
      startTime,
      endTime,
      status: "PENDING",
      clientNotes: parsed.data.notes && parsed.data.notes.length > 0 ? parsed.data.notes : null,
    },
  })

  await prisma.notification.create({
    data: {
      userId: client.id,
      organizationId: auth.organization.id,
      title: "Rendez-vous enregistré",
      message: `Votre rendez-vous « ${service.title} » chez ${auth.organization.name} a été enregistré le ${startTime.toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" })}. Il sera confirmé par l'équipe.`,
      type: "INFO",
      actionUrl: "/connect",
    },
  })

  await logAudit({
    userId: auth.user.id,
    organizationId: auth.organization.id,
    action: AUDIT_ACTIONS.BOOKING_CREATED,
    entityType: "Booking",
    entityId: booking.id,
    details: {
      service: service.title,
      client: client.email,
      staffId,
      startTime: startTime.toISOString(),
      manual: true,
    },
  })

  revalidatePath("/business/bookly")
  revalidatePath("/business/dashboard")

  return {
    success: `Rendez-vous créé pour ${client.name} le ${startTime.toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" })}${client.created ? " (compte client OVYXORA Connect créé automatiquement)" : ""}.`,
  }
}

// ---------------------------------------------------------------------------
// 2. Changement de statut (confirmer / terminer / annuler) + pont CashFlow AI
// ---------------------------------------------------------------------------

export async function updateBookingStatusAction(
  _prevState: CashFlowActionState,
  formData: FormData
): Promise<CashFlowActionState> {
  const organizationId = formData.get("organizationId")?.toString() ?? ""
  const bookingId = formData.get("bookingId")?.toString() ?? ""
  const status = formData.get("status")?.toString() ?? ""
  if (!organizationId || !bookingId) {
    return { error: "Les informations de la réservation sont incomplètes." }
  }
  if (!["PENDING", "CONFIRMED", "COMPLETED", "CANCELLED"].includes(status)) {
    return { error: "Statut de réservation invalide." }
  }

  const auth = await authorizeAction(organizationId, {
    module: "BOOKLY_PRO",
    permission: ["booking_manage_all", "booking_manage_own"],
  })
  if (!auth.ok) {
    return { error: auth.error }
  }

  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: {
      service: { select: { id: true, title: true, durationMinutes: true } },
      client: { select: { id: true, name: true, email: true, phone: true } },
    },
  })
  if (!booking || booking.organizationId !== auth.organization.id) {
    return { error: "Réservation introuvable dans votre organisation." }
  }
  if (booking.status === status) {
    return { error: "Cette réservation possède déjà ce statut." }
  }
  // booking_manage_own : seulement ses propres rendez-vous.
  const canAll = auth.role === "OWNER" || auth.role === "ADMIN" || auth.role === "PLANNING_MANAGER"
  if (!canAll && booking.staffId !== auth.user.id) {
    return { error: "Vous ne pouvez gérer que les rendez-vous qui vous sont assignés." }
  }

  await prisma.booking.update({
    where: { id: booking.id },
    data: { status },
  })

  // Pont automatique : à la CONFIRMATION, facture brouillon générée dans CashFlow AI.
  let bridgeMessage = ""
  if (status === "CONFIRMED" && !booking.invoiceId) {
    bridgeMessage = await runCashflowBridge(booking.id)
    await logAudit({
      userId: auth.user.id,
      organizationId: auth.organization.id,
      action: AUDIT_ACTIONS.BOOKING_STATUS_CHANGED,
      entityType: "Booking",
      entityId: booking.id,
      details: { status, bridge: "cashflow" },
    })
  }

  if (status === "CANCELLED") {
    await prisma.notification.create({
      data: {
        userId: booking.clientId,
        organizationId: auth.organization.id,
        title: "Rendez-vous annulé",
        message: `Votre rendez-vous « ${booking.service.title} » chez ${auth.organization.name} a été annulé.`,
        type: "WARNING",
        actionUrl: "/connect",
      },
    })
    await logAudit({
      userId: auth.user.id,
      organizationId: auth.organization.id,
      action: AUDIT_ACTIONS.BOOKING_CANCELLED,
      entityType: "Booking",
      entityId: booking.id,
      details: { from: booking.status, to: status },
    })
  }

  revalidatePath("/business/bookly")
  revalidatePath("/business/cashflow")
  revalidatePath("/business/dashboard")

  return {
    success: `Rendez-vous mis à jour (${status.toLowerCase()})${bridgeMessage ? ` — ${bridgeMessage}` : ""}.`,
  }
}

// ---------------------------------------------------------------------------
// 3. Rappel e-mail manuel pour un rendez-vous (Nodemailer / Gmail)
// ---------------------------------------------------------------------------

export async function sendBookingReminderAction(
  _prevState: CashFlowActionState,
  formData: FormData
): Promise<CashFlowActionState> {
  const organizationId = formData.get("organizationId")?.toString() ?? ""
  const bookingId = formData.get("bookingId")?.toString() ?? ""
  if (!organizationId || !bookingId) {
    return { error: "Les informations du rappel sont incomplètes." }
  }

  const auth = await authorizeAction(organizationId, {
    module: "BOOKLY_PRO",
    permission: ["booking_manage_all", "booking_manage_own"],
  })
  if (!auth.ok) {
    return { error: auth.error }
  }

  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: {
      service: { select: { title: true } },
      client: { select: { id: true, name: true, email: true } },
    },
  })
  if (!booking || booking.organizationId !== auth.organization.id) {
    return { error: "Réservation introuvable dans votre organisation." }
  }

  const delivery = await sendBookingConfirmationEmail(
    booking.client.email,
    booking.client.name,
    auth.organization.name,
    booking.service.title,
    booking.startTime
  )

  await logAudit({
    userId: auth.user.id,
    organizationId: auth.organization.id,
    action: AUDIT_ACTIONS.BOOKING_STATUS_CHANGED,
    entityType: "Booking",
    entityId: booking.id,
    details: { action: "reminder", mailStatus: delivery.status },
  })

  revalidatePath("/business/bookly")

  return {
    success:
      delivery.delivered
        ? `Rappel envoyé à ${booking.client.email} pour « ${booking.service.title} ».`
        : `Rappel simulé (SMTP non configuré) : le contenu est journalisé dans MailLog.`,
  }
}

// ---------------------------------------------------------------------------
// 4. Catalogue : création d'une prestation (durée, tarif, devise)
// ---------------------------------------------------------------------------

export async function createServiceAction(
  _prevState: CashFlowActionState,
  formData: FormData
): Promise<CashFlowActionState> {
  const parsed = serviceSchema.safeParse({
    organizationId: formData.get("organizationId"),
    title: formData.get("title"),
    description: formData.get("description") ?? "",
    category: formData.get("category") ?? "",
    durationMinutes: formData.get("durationMinutes"),
    price: formData.get("price"),
    currency: formData.get("currency") ?? "",
    isActive: formData.get("isActive") !== "false",
    assignedStaffIds: [],
  })
  if (!parsed.success) {
    return { error: firstZodError(parsed.error) }
  }

  const auth = await authorizeAction(parsed.data.organizationId, {
    module: "BOOKLY_PRO",
    permission: "booking_manage_all",
  })
  if (!auth.ok) {
    return { error: auth.error }
  }

  const service = await prisma.service.create({
    data: {
      organizationId: auth.organization.id,
      title: parsed.data.title,
      description:
        parsed.data.description && parsed.data.description.length > 0 ? parsed.data.description : null,
      category: parsed.data.category && parsed.data.category.length > 0 ? parsed.data.category : null,
      durationMinutes: parsed.data.durationMinutes,
      price: parsed.data.price,
      currency: parsed.data.currency,
      isActive: parsed.data.isActive,
      assignedStaffIds: "[]",
    },
  })

  await logAudit({
    userId: auth.user.id,
    organizationId: auth.organization.id,
    action: AUDIT_ACTIONS.SERVICE_CREATED,
    entityType: "Service",
    entityId: service.id,
    details: { title: parsed.data.title, price: parsed.data.price, currency: parsed.data.currency },
  })

  revalidatePath("/business/bookly")

  return {
    success: `Prestation « ${parsed.data.title} » ajoutée au catalogue (${formatCurrency(parsed.data.price, parsed.data.currency)} / ${parsed.data.durationMinutes} min).`,
  }
}
