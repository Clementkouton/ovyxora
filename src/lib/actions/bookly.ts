"use server"

import { revalidatePath } from "next/cache"
import { prisma } from "@/lib/prisma"
import { authorizeAction, getAppUrl } from "@/lib/session"
import { hasPermission } from "@/lib/rbac-core"
import { AUDIT_ACTIONS, logAudit } from "@/lib/security/audit"
import { findOrCreateClientUser } from "@/lib/client-user"
import { computeAvailableSlots } from "@/lib/booking-availability"
import { runCashflowBridge } from "@/lib/booking-bridge"
import { dispatchAutomationTrigger } from "@/lib/ai/automations"
import {
  serviceSchema,
  bookingStatusSchema,
  manualBookingSchema,
  publicBookingSchema,
  bookingRescheduleSchema,
  bookingStaffAssignSchema,
} from "@/lib/validations"
import type { CashFlowActionState } from "@/lib/actions/types"

/**
 * ===========================================================================
 * OVYXORA — Server Actions BooklyPro (LOT 6a + Étape 4)
 * ---------------------------------------------------------------------------
 * Catalogue de prestations, agenda de l'équipe (réservations manuelles avec
 * validation des créneaux via le moteur de disponibilités), cycle de vie des
 * rendez-vous avec pont automatique BooklyPro → CashFlow AI à la confirmation,
 * et tunnel de réservation public OVYXORA Connect (/reserver/[slug]).
 * Étape 4 (incréments) : replanification d'un rendez-vous avec contrôle
 * anti-doublon par le moteur de disponibilités et affectation / réaffectation
 * du prestataire (réservée au périmètre global). Aucune action existante
 * n'est modifiée.
 * ===========================================================================
 */

function firstZodError(error: { issues: Array<{ message: string }> }): string {
  return error.issues[0]?.message ?? "Les informations transmises sont incomplètes."
}

interface BookingLike {
  id: string
  serviceId: string
  staffId: string | null
  organizationId: string
}

/**
 * Garde de statut : booking_manage_all, ou booking_manage_own limité aux
 * réservations dont l'utilisateur est le prestataire assigné.
 */
async function authorizeBooking(
  booking: BookingLike,
  organizationId: string
): Promise<{ ok: true; role: string; userId: string; organizationName: string } | { ok: false; error: string }> {
  const auth = await authorizeAction(organizationId, {
    module: "BOOKLY_PRO",
    permission: ["booking_manage_all", "booking_manage_own"],
  })
  if (!auth.ok) {
    return { ok: false, error: auth.error }
  }
  if (auth.organization.id !== booking.organizationId) {
    return { ok: false, error: "Réservation introuvable dans votre organisation." }
  }
  const canAll = hasPermission(auth.role, "booking_manage_all")
  if (!canAll && booking.staffId !== auth.user.id) {
    return {
      ok: false,
      error: "Vous ne pouvez gérer que les rendez-vous qui vous sont assignés.",
    }
  }
  return { ok: true, role: auth.role, userId: auth.user.id, organizationName: auth.organization.name }
}

// ---------------------------------------------------------------------------
// 1. Création d'une prestation
// ---------------------------------------------------------------------------

export async function createServiceAction(
  _prevState: CashFlowActionState,
  formData: FormData
): Promise<CashFlowActionState> {
  let staffIds: unknown = []
  try {
    staffIds = JSON.parse(formData.get("assignedStaffIds")?.toString() ?? "[]")
  } catch {
    staffIds = []
  }

  const parsed = serviceSchema.safeParse({
    organizationId: formData.get("organizationId"),
    title: formData.get("title"),
    description: formData.get("description") ?? "",
    category: formData.get("category") ?? "",
    durationMinutes: formData.get("durationMinutes"),
    price: formData.get("price"),
    currency: formData.get("currency") ?? "",
    isActive: formData.get("isActive") !== "false",
    assignedStaffIds: staffIds,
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

  // Seuls les membres actifs de l'organisation peuvent être assignés.
  const memberUserIds = await prisma.organizationMember.findMany({
    where: { organizationId: auth.organization.id, isActive: true },
    select: { userId: true },
  })
  const assignable = new Set(memberUserIds.map((member) => member.userId))
  const assignedStaffIds = parsed.data.assignedStaffIds.filter((id) => assignable.has(id))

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
      assignedStaffIds: JSON.stringify(assignedStaffIds),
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
  revalidatePath(`/reserver/${auth.organization.slug}`)

  return { success: `Prestation « ${parsed.data.title} » ajoutée au catalogue.` }
}

// ---------------------------------------------------------------------------
// 2. Activation / désactivation d'une prestation
// ---------------------------------------------------------------------------

export async function toggleServiceAction(
  _prevState: CashFlowActionState,
  formData: FormData
): Promise<CashFlowActionState> {
  const organizationId = formData.get("organizationId")?.toString() ?? ""
  const serviceId = formData.get("serviceId")?.toString() ?? ""
  const isActive = formData.get("isActive") === "true"
  if (!organizationId || !serviceId) {
    return { error: "Les informations de la prestation sont incomplètes." }
  }

  const auth = await authorizeAction(organizationId, {
    module: "BOOKLY_PRO",
    permission: "booking_manage_all",
  })
  if (!auth.ok) {
    return { error: auth.error }
  }

  const service = await prisma.service.findUnique({ where: { id: serviceId } })
  if (!service || service.organizationId !== auth.organization.id) {
    return { error: "Prestation introuvable dans votre organisation." }
  }

  await prisma.service.update({ where: { id: service.id }, data: { isActive } })

  await logAudit({
    userId: auth.user.id,
    organizationId: auth.organization.id,
    action: AUDIT_ACTIONS.SERVICE_UPDATED,
    entityType: "Service",
    entityId: service.id,
    details: { title: service.title, isActive },
  })

  revalidatePath("/business/bookly")
  revalidatePath(`/reserver/${auth.organization.slug}`)

  return { success: isActive ? "Prestation activée : elle rejoint la réservation en ligne." : "Prestation désactivée de la réservation en ligne." }
}

// ---------------------------------------------------------------------------
// 3. Réservation manuelle (agenda de l'équipe)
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

  const service = await prisma.service.findUnique({ where: { id: parsed.data.serviceId } })
  if (!service || service.organizationId !== auth.organization.id) {
    return { error: "Prestation introuvable dans votre organisation." }
  }

  // Le prestataire : celui choisi (si gestion globale) sinon l'utilisateur courant.
  const canAll = hasPermission(auth.role, "booking_manage_all")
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
    details: { service: service.title, client: client.email, staffId, startTime: startTime.toISOString(), manual: true },
  })

  // Automatisations intermodules (Étape 5) : déclencheur « Nouveau rendez-vous ».
  await dispatchAutomationTrigger(auth.organization.id, "NEW_BOOKING", {
    serviceTitle: service.title,
    clientName: client.name,
    startTime: startTime.toLocaleString("fr-FR", { dateStyle: "full", timeStyle: "short" }),
    durationMinutes: service.durationMinutes,
  })

  revalidatePath("/business/bookly")
  revalidatePath("/business/dashboard")

  return {
    success: `Rendez-vous créé pour ${client.name} le ${startTime.toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" })}${client.created ? " (compte client OVYXORA Connect créé automatiquement)" : ""}.`,
  }
}

// ---------------------------------------------------------------------------
// 4. Changement de statut d'une réservation (+ pont CashFlow AI)
// ---------------------------------------------------------------------------

export async function updateBookingStatusAction(
  _prevState: CashFlowActionState,
  formData: FormData
): Promise<CashFlowActionState> {
  const parsed = bookingStatusSchema.safeParse({
    organizationId: formData.get("organizationId"),
    bookingId: formData.get("bookingId"),
    status: formData.get("status"),
  })
  if (!parsed.success) {
    return { error: firstZodError(parsed.error) }
  }

  const booking = await prisma.booking.findUnique({
    where: { id: parsed.data.bookingId },
    include: {
      service: { select: { title: true } },
      client: { select: { name: true } },
    },
  })
  if (!booking) {
    return { error: "Réservation introuvable." }
  }

  const guard = await authorizeBooking(booking, parsed.data.organizationId)
  if (!guard.ok) {
    return { error: guard.error }
  }
  if (booking.status === parsed.data.status) {
    return { error: "Cette réservation possède déjà ce statut." }
  }

  await prisma.booking.update({
    where: { id: booking.id },
    data: { status: parsed.data.status },
  })

  let bridgeMessage = ""
  if (parsed.data.status === "CONFIRMED") {
    bridgeMessage = await runCashflowBridge(booking.id)
  }

  if (parsed.data.status === "CANCELLED") {
    await prisma.notification.create({
      data: {
        userId: booking.clientId,
        organizationId: booking.organizationId,
        title: "Rendez-vous annulé",
        message: `Votre rendez-vous « ${booking.service.title} » chez ${guard.organizationName} a été annulé par l'organisation.`,
        type: "WARNING",
        actionUrl: "/connect",
      },
    })
  }

  await logAudit({
    userId: guard.userId,
    organizationId: booking.organizationId,
    action:
      parsed.data.status === "CANCELLED"
        ? AUDIT_ACTIONS.BOOKING_CANCELLED
        : AUDIT_ACTIONS.BOOKING_STATUS_CHANGED,
    entityType: "Booking",
    entityId: booking.id,
    details: { service: booking.service.title, from: booking.status, to: parsed.data.status },
  })

  // Automatisations intermodules (Étape 5) : « Rendez-vous confirmé » et
  // « Prestation terminée ».
  if (parsed.data.status === "CONFIRMED") {
    await dispatchAutomationTrigger(booking.organizationId, "BOOKING_CONFIRMED", {
      serviceTitle: booking.service.title,
      clientName: booking.client.name,
      startTime: new Date(booking.startTime).toLocaleString("fr-FR", {
        dateStyle: "full",
        timeStyle: "short",
      }),
    })
  }
  if (parsed.data.status === "COMPLETED") {
    await dispatchAutomationTrigger(booking.organizationId, "SERVICE_COMPLETED", {
      serviceTitle: booking.service.title,
      clientName: booking.client.name,
      completedAt: new Date().toLocaleDateString("fr-FR"),
    })
  }

  revalidatePath("/business/bookly")
  revalidatePath("/business/cashflow")
  revalidatePath("/business/dashboard")

  return {
    success: `Rendez-vous ${parsed.data.status === "CONFIRMED" ? "confirmé" : parsed.data.status === "COMPLETED" ? "marqué terminé" : parsed.data.status === "CANCELLED" ? "annulé" : "mis à jour"}${bridgeMessage ? ` — ${bridgeMessage}` : ""}.`,
  }
}

// ---------------------------------------------------------------------------
// 5. Réservation publique (tunnel /reserver/[slug])
// ---------------------------------------------------------------------------

export async function createPublicBookingAction(
  _prevState: CashFlowActionState,
  formData: FormData
): Promise<CashFlowActionState> {
  const parsed = publicBookingSchema.safeParse({
    orgSlug: formData.get("orgSlug"),
    serviceId: formData.get("serviceId"),
    staffId: formData.get("staffId") ?? "",
    date: formData.get("date"),
    slot: formData.get("slot"),
    clientName: formData.get("clientName"),
    clientEmail: formData.get("clientEmail"),
    clientPhone: formData.get("clientPhone") ?? "",
    notes: formData.get("notes") ?? "",
  })
  if (!parsed.success) {
    return { error: firstZodError(parsed.error) }
  }

  const organization = await prisma.organization.findUnique({
    where: { slug: parsed.data.orgSlug },
    select: { id: true, name: true, slug: true, isPublic: true, activeModules: true },
  })
  if (!organization || !organization.isPublic || !organization.activeModules.includes("BOOKLY_PRO")) {
    return { error: "Cette organisation n'accepte pas les réservations en ligne." }
  }

  const service = await prisma.service.findUnique({ where: { id: parsed.data.serviceId } })
  if (!service || service.organizationId !== organization.id || !service.isActive) {
    return { error: "Prestation indisponible." }
  }

  const staffId = parsed.data.staffId && parsed.data.staffId.length > 0 ? parsed.data.staffId : null

  const availability = await computeAvailableSlots({
    organizationId: organization.id,
    serviceId: service.id,
    staffId,
    date: parsed.data.date,
  })
  if (!availability.slots.includes(parsed.data.slot)) {
    return { error: availability.message ?? "Créneau indisponible : choisissez un autre horaire." }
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
      organizationId: organization.id,
      serviceId: service.id,
      clientId: client.id,
      staffId,
      startTime,
      endTime,
      status: "PENDING",
      clientNotes: parsed.data.notes && parsed.data.notes.length > 0 ? parsed.data.notes : null,
    },
  })

  const appUrl = await getAppUrl()

  await prisma.notification.create({
    data: {
      userId: client.id,
      organizationId: organization.id,
      title: "Demande de rendez-vous reçue",
      message: `Votre demande pour « ${service.title} » chez ${organization.name} (${startTime.toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" })}) a été transmise. Vous recevrez une confirmation.`,
      type: "INFO",
      actionUrl: "/connect",
    },
  })

  await logAudit({
    userId: client.id,
    organizationId: organization.id,
    action: AUDIT_ACTIONS.BOOKING_CREATED,
    entityType: "Booking",
    entityId: booking.id,
    details: {
      service: service.title,
      client: client.email,
      startTime: startTime.toISOString(),
      source: "public",
      accountCreated: client.created,
    },
  })

  // Automatisations intermodules (Étape 5) : déclencheur « Nouveau rendez-vous ».
  await dispatchAutomationTrigger(organization.id, "NEW_BOOKING", {
    serviceTitle: service.title,
    clientName: client.name,
    startTime: startTime.toLocaleString("fr-FR", { dateStyle: "full", timeStyle: "short" }),
    durationMinutes: service.durationMinutes,
  })

  revalidatePath("/business/bookly")
  revalidatePath("/business/dashboard")

  return {
    success: `Demande envoyée ! ${organization.name} confirmera votre rendez-vous « ${service.title} ». Vous recevrez un e-mail de confirmation et pourrez suivre votre rendez-vous sur ${appUrl.replace(/^https?:\/\//, "")}/connect.`,
  }
}

// ---------------------------------------------------------------------------
// 6. Replanification d'un rendez-vous (Étape 4) — anti-doublon systématique
// ---------------------------------------------------------------------------

export async function rescheduleBookingAction(
  _prevState: CashFlowActionState,
  formData: FormData
): Promise<CashFlowActionState> {
  const parsed = bookingRescheduleSchema.safeParse({
    organizationId: formData.get("organizationId"),
    bookingId: formData.get("bookingId"),
    date: formData.get("date"),
    slot: formData.get("slot"),
  })
  if (!parsed.success) {
    return { error: firstZodError(parsed.error) }
  }

  const booking = await prisma.booking.findUnique({
    where: { id: parsed.data.bookingId },
    include: {
      service: { select: { id: true, title: true, durationMinutes: true } },
      client: { select: { id: true, name: true, email: true } },
    },
  })
  if (!booking) {
    return { error: "Réservation introuvable." }
  }

  const guard = await authorizeBooking(booking, parsed.data.organizationId)
  if (!guard.ok) {
    return { error: guard.error }
  }
  if (booking.status === "CANCELLED" || booking.status === "COMPLETED") {
    return { error: "Un rendez-vous terminé ou annulé ne peut pas être replanifié." }
  }

  const startTime = new Date(`${parsed.data.date}T${parsed.data.slot}:00`)
  if (Number.isNaN(startTime.getTime())) {
    return { error: "La date ou l'horaire saisi est invalide." }
  }
  const endTime = new Date(startTime.getTime() + booking.service.durationMinutes * 60 * 1000)
  if (
    booking.startTime.getTime() === startTime.getTime() &&
    booking.endTime.getTime() === endTime.getTime()
  ) {
    return { error: "Le rendez-vous est déjà programmé à ce créneau." }
  }

  // Le nouveau créneau est revalidé par le moteur de disponibilités (anti-doublon).
  const availability = await computeAvailableSlots({
    organizationId: booking.organizationId,
    serviceId: booking.serviceId,
    staffId: booking.staffId,
    date: parsed.data.date,
  })
  if (!availability.slots.includes(parsed.data.slot)) {
    return {
      error: availability.message ?? "Créneau indisponible : choisissez un autre horaire.",
    }
  }

  await prisma.booking.update({
    where: { id: booking.id },
    data: { startTime, endTime, status: booking.status === "PENDING" ? "PENDING" : "CONFIRMED" },
  })

  await prisma.notification.create({
    data: {
      userId: booking.clientId,
      organizationId: booking.organizationId,
      title: "Rendez-vous replanifié",
      message: `Votre rendez-vous « ${booking.service.title} » chez ${guard.organizationName} a été déplacé au ${startTime.toLocaleString("fr-FR", { dateStyle: "long", timeStyle: "short" })}.`,
      type: "INFO",
      actionUrl: "/connect",
    },
  })

  await logAudit({
    userId: guard.userId,
    organizationId: booking.organizationId,
    action: AUDIT_ACTIONS.BOOKING_RESCHEDULED,
    entityType: "Booking",
    entityId: booking.id,
    details: {
      service: booking.service.title,
      client: booking.client.email,
      from: booking.startTime.toISOString(),
      to: startTime.toISOString(),
    },
  })

  revalidatePath("/business/bookly")
  revalidatePath("/business/dashboard")

  return {
    success: `Rendez-vous replanifié : ${startTime.toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" })} — le client est notifié du changement.`,
  }
}

// ---------------------------------------------------------------------------
// 7. Affectation du prestataire d'un rendez-vous (Étape 4) — périmètre global
// ---------------------------------------------------------------------------

export async function assignBookingStaffAction(
  _prevState: CashFlowActionState,
  formData: FormData
): Promise<CashFlowActionState> {
  const parsed = bookingStaffAssignSchema.safeParse({
    organizationId: formData.get("organizationId"),
    bookingId: formData.get("bookingId"),
    staffId: formData.get("staffId") ?? "",
  })
  if (!parsed.success) {
    return { error: firstZodError(parsed.error) }
  }

  const booking = await prisma.booking.findUnique({
    where: { id: parsed.data.bookingId },
    include: {
      service: { select: { title: true } },
      client: { select: { name: true } },
      staff: { select: { id: true, name: true } },
    },
  })
  if (!booking) {
    return { error: "Réservation introuvable." }
  }

  // L'affectation traverse les périmètres : réservée au gestionnaire global.
  const auth = await authorizeAction(parsed.data.organizationId, {
    module: "BOOKLY_PRO",
    permission: "booking_manage_all",
  })
  if (!auth.ok) {
    return { error: auth.error }
  }
  if (auth.organization.id !== booking.organizationId) {
    return { error: "Réservation introuvable dans votre organisation." }
  }

  const newStaffId = parsed.data.staffId && parsed.data.staffId.length > 0 ? parsed.data.staffId : null
  if (newStaffId === booking.staffId) {
    return { error: "Ce prestataire est déjà affecté à ce rendez-vous." }
  }

  let newStaffName: string | null = null
  if (newStaffId) {
    const membership = await prisma.organizationMember.findUnique({
      where: { userId_organizationId: { userId: newStaffId, organizationId: auth.organization.id } },
      include: { user: { select: { name: true } } },
    })
    if (!membership || !membership.isActive) {
      return { error: "Le prestataire sélectionné n'est pas un membre actif de l'organisation." }
    }
    newStaffName = membership.user.name
  }

  await prisma.booking.update({
    where: { id: booking.id },
    data: { staffId: newStaffId },
  })

  if (newStaffId) {
    await prisma.notification.create({
      data: {
        userId: newStaffId,
        organizationId: auth.organization.id,
        title: "Rendez-vous vous est affecté",
        message: `Un rendez-vous « ${booking.service.title} » (${booking.startTime.toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" })}) avec ${booking.client.name} vous a été affecté par ${auth.user.name ?? "un responsable"}.`,
        type: "INFO",
        actionUrl: "/business/bookly",
      },
    })
  }

  await logAudit({
    userId: auth.user.id,
    organizationId: auth.organization.id,
    action: AUDIT_ACTIONS.BOOKING_STAFF_ASSIGNED,
    entityType: "Booking",
    entityId: booking.id,
    details: {
      service: booking.service.title,
      client: booking.client.name,
      previousStaffId: booking.staffId,
      newStaffId,
      newStaffName,
    },
  })

  revalidatePath("/business/bookly")

  return {
    success: newStaffId
      ? `Prestataire mis à jour : ${newStaffName} est affecté au rendez-vous « ${booking.service.title} » et en est notifié.`
      : `Prestataire retiré du rendez-vous « ${booking.service.title} » : il reste à affecter.`,
  }
}
