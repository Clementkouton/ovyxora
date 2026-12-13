"use server"

import { revalidatePath } from "next/cache"
import { headers } from "next/headers"
import { prisma } from "@/lib/prisma"
import { AUDIT_ACTIONS, logAudit } from "@/lib/security/audit"
import { MAX_CV_SIZE_BYTES, MAX_AVATAR_SIZE_BYTES, saveUpload } from "@/lib/storage"
import { hashPassword, verifyPassword } from "@/lib/security/auth"
import { buildRateLimitKey, checkRateLimit, RATE_LIMITS } from "@/lib/security/rate-limit"
import { getCurrentUser } from "@/lib/session"
import { isMissingColumnError } from "@/lib/connect-prefs"
import {
  communicationPrefsSchema,
  connectPasswordSchema,
  connectProfileSchema,
  connectSkillsSchema,
} from "@/lib/validations"
import type { AuthActionState } from "@/lib/actions/types"

/**
 * ===========================================================================
 * OVYXORA — Server Actions de l'espace Connect (Étape 6/6)
 * ---------------------------------------------------------------------------
 * Profil candidat/client entièrement gérable depuis OVYXORA Connect :
 * identité, photo, CV principal, compétences, mot de passe, préférences de
 * communication et annulation de rendez-vous. Toute mutation est tracée dans
 * AuditLog et les entrées sont validées par les schémas Zod de validations.ts.
 * ===========================================================================
 */

const ALLOWED_AVATAR_TYPES = ["image/png", "image/jpeg", "image/webp"]

/** Règle d'annulation : possible jusqu'à 2 h avant le début du rendez-vous. */
const CANCELLATION_LEAD_MS = 2 * 60 * 60 * 1000

function firstError(error: { issues: Array<{ message: string }> }): string {
  return error.issues[0]?.message ?? "Les informations transmises sont incomplètes."
}

async function getConnectUser(): Promise<
  { ok: true; userId: string; name: string } | { ok: false; error: string }
> {
  const user = await getCurrentUser()
  if (!user) {
    return { ok: false, error: "Session expirée ou absente. Veuillez vous reconnecter." }
  }
  if (user.globalRole !== "CONNECT_USER") {
    return { ok: false, error: "Cette section est réservée à l'espace OVYXORA Connect." }
  }
  return { ok: true, userId: user.id, name: user.name }
}

async function getClientIp(): Promise<string> {
  try {
    const headerList = await headers()
    const forwarded = headerList.get("x-forwarded-for")
    if (forwarded) {
      return forwarded.split(",")[0]?.trim() || "unknown"
    }
    return headerList.get("x-real-ip")?.trim() || "unknown"
  } catch {
    return "unknown"
  }
}

// ---------------------------------------------------------------------------
// 1. Identité : nom complet et téléphone
// ---------------------------------------------------------------------------

export async function updateConnectProfileAction(
  _prevState: AuthActionState,
  formData: FormData
): Promise<AuthActionState> {
  const session = await getConnectUser()
  if (!session.ok) {
    return { error: session.error }
  }

  const parsed = connectProfileSchema.safeParse({
    name: formData.get("name")?.toString() ?? "",
    phone: formData.get("phone")?.toString() ?? "",
  })
  if (!parsed.success) {
    return { error: firstError(parsed.error) }
  }

  await prisma.user.update({
    where: { id: session.userId },
    data: {
      name: parsed.data.name,
      phone: parsed.data.phone && parsed.data.phone.length > 0 ? parsed.data.phone : null,
    },
  })

  await logAudit({
    userId: session.userId,
    action: AUDIT_ACTIONS.PROFILE_UPDATED,
    entityType: "User",
    entityId: session.userId,
    details: { name: parsed.data.name, phoneUpdated: Boolean(parsed.data.phone) },
  })

  revalidatePath("/connect/profil")
  revalidatePath("/connect")

  return { success: "Vos informations personnelles ont été mises à jour." }
}

// ---------------------------------------------------------------------------
// 2. Photo de profil (facultative) — image PNG/JPEG/WebP, 2 Mo maximum
// ---------------------------------------------------------------------------

export async function uploadConnectAvatarAction(
  _prevState: AuthActionState,
  formData: FormData
): Promise<AuthActionState> {
  const session = await getConnectUser()
  if (!session.ok) {
    return { error: session.error }
  }

  const avatarFile = formData.get("avatar")
  if (!(avatarFile instanceof File) || avatarFile.size === 0) {
    return { error: "Veuillez choisir une image (PNG, JPEG ou WebP)." }
  }
  if (!ALLOWED_AVATAR_TYPES.includes(avatarFile.type)) {
    return { error: "La photo doit être au format PNG, JPEG ou WebP." }
  }
  if (avatarFile.size > MAX_AVATAR_SIZE_BYTES) {
    return { error: "La photo dépasse la taille maximale de 2 Mo." }
  }

  const buffer = Buffer.from(await avatarFile.arrayBuffer())
  const upload = await saveUpload("avatars", buffer, avatarFile.name)

  await prisma.user.update({
    where: { id: session.userId },
    data: { avatarUrl: upload.publicPath },
  })

  await logAudit({
    userId: session.userId,
    action: AUDIT_ACTIONS.AVATAR_UPDATED,
    entityType: "User",
    entityId: session.userId,
    details: { sizeBytes: upload.sizeBytes, contentType: avatarFile.type },
  })

  revalidatePath("/connect/profil")
  revalidatePath("/connect")

  return { success: "Votre photo de profil a été mise à jour." }
}

// ---------------------------------------------------------------------------
// 3. CV principal — PDF de 5 Mo maximum (mêmes règles que la candidature)
// ---------------------------------------------------------------------------

export async function uploadConnectCvAction(
  _prevState: AuthActionState,
  formData: FormData
): Promise<AuthActionState> {
  const session = await getConnectUser()
  if (!session.ok) {
    return { error: session.error }
  }

  const cvFile = formData.get("cv")
  if (!(cvFile instanceof File) || cvFile.size === 0) {
    return { error: "Veuillez choisir votre CV au format PDF." }
  }
  if (cvFile.type !== "application/pdf" && !cvFile.name.toLowerCase().endsWith(".pdf")) {
    return { error: "Le CV doit être au format PDF." }
  }
  if (cvFile.size > MAX_CV_SIZE_BYTES) {
    return { error: "Le CV dépasse la taille maximale de 5 Mo." }
  }

  const buffer = Buffer.from(await cvFile.arrayBuffer())
  const upload = await saveUpload("cv", buffer, cvFile.name)

  await prisma.user.update({
    where: { id: session.userId },
    data: { cvUrl: upload.publicPath },
  })

  await logAudit({
    userId: session.userId,
    action: AUDIT_ACTIONS.CV_UPDATED,
    entityType: "User",
    entityId: session.userId,
    details: { sizeBytes: upload.sizeBytes, fileName: upload.fileName },
  })

  revalidatePath("/connect/profil")
  revalidatePath("/connect")

  return { success: "Votre CV principal a été téléversé : les recruteurs verront votre dossier." }
}

// ---------------------------------------------------------------------------
// 4. Compétences du dossier candidat (30 maximum)
// ---------------------------------------------------------------------------

export async function updateConnectSkillsAction(
  _prevState: AuthActionState,
  formData: FormData
): Promise<AuthActionState> {
  const session = await getConnectUser()
  if (!session.ok) {
    return { error: session.error }
  }

  let rawSkills: unknown
  try {
    rawSkills = JSON.parse(formData.get("skills")?.toString() ?? "[]")
  } catch {
    return { error: "La liste des compétences est illisible. Veuillez réessayer." }
  }
  if (!Array.isArray(rawSkills)) {
    return { error: "La liste des compétences est invalide." }
  }

  // Nettoyage : trim, suppression des doublons (casse insensible) et des vides.
  const seen = new Set<string>()
  const cleaned: string[] = []
  for (const item of rawSkills) {
    if (typeof item !== "string") continue
    const value = item.trim().slice(0, 40)
    if (value.length === 0) continue
    const key = value.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    cleaned.push(value)
  }

  const parsed = connectSkillsSchema.safeParse(cleaned)
  if (!parsed.success) {
    return { error: firstError(parsed.error) }
  }

  await prisma.user.update({
    where: { id: session.userId },
    data: { skills: JSON.stringify(parsed.data) },
  })

  await logAudit({
    userId: session.userId,
    action: AUDIT_ACTIONS.SKILLS_UPDATED,
    entityType: "User",
    entityId: session.userId,
    details: { count: parsed.data.length },
  })

  revalidatePath("/connect/profil")
  revalidatePath("/connect")

  return {
    success:
      parsed.data.length > 0
        ? `Dossier candidat mis à jour : ${parsed.data.length} compétence(s) enregistrée(s).`
        : "Votre liste de compétences a été vidée.",
  }
}

// ---------------------------------------------------------------------------
// 5. Sécurité : changement de mot de passe (mot de passe actuel exigé)
// ---------------------------------------------------------------------------

export async function changeConnectPasswordAction(
  _prevState: AuthActionState,
  formData: FormData
): Promise<AuthActionState> {
  const session = await getConnectUser()
  if (!session.ok) {
    return { error: session.error }
  }

  const ip = await getClientIp()
  const rate = checkRateLimit(buildRateLimitKey("password-change", [ip, session.userId]), RATE_LIMITS.PASSWORD_CHANGE)
  if (!rate.allowed) {
    return {
      error: `Trop de tentatives : veuillez réessayer dans ${Math.ceil((rate.retryAfterSeconds ?? 60) / 60)} minute(s).`,
    }
  }

  const parsed = connectPasswordSchema.safeParse({
    currentPassword: formData.get("currentPassword"),
    newPassword: formData.get("newPassword"),
    confirmPassword: formData.get("confirmPassword"),
  })
  if (!parsed.success) {
    return { error: firstError(parsed.error) }
  }

  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    select: { passwordHash: true },
  })
  if (!user) {
    return { error: "Compte introuvable. Veuillez vous reconnecter." }
  }

  const currentOk = await verifyPassword(parsed.data.currentPassword, user.passwordHash)
  if (!currentOk) {
    return { error: "Votre mot de passe actuel est incorrect." }
  }
  if (parsed.data.currentPassword === parsed.data.newPassword) {
    return { error: "Le nouveau mot de passe doit être différent de l'actuel." }
  }

  const passwordHash = await hashPassword(parsed.data.newPassword)
  await prisma.user.update({
    where: { id: session.userId },
    data: { passwordHash },
  })

  await logAudit({
    userId: session.userId,
    action: AUDIT_ACTIONS.AUTH_PASSWORD_CHANGED,
    entityType: "User",
    entityId: session.userId,
    details: { source: "espace-connect" },
  })

  return {
    success: "Votre mot de passe a été modifié avec succès. Vos autres sessions restent actives.",
  }
}

// ---------------------------------------------------------------------------
// 6. Préférences de communication (e-mails de réservation et de candidature)
// ---------------------------------------------------------------------------

export async function updateCommunicationPrefsAction(
  _prevState: AuthActionState,
  formData: FormData
): Promise<AuthActionState> {
  const session = await getConnectUser()
  if (!session.ok) {
    return { error: session.error }
  }

  const parsed = communicationPrefsSchema.safeParse({
    booking: formData.get("booking") === "true",
    application: formData.get("application") === "true",
  })
  if (!parsed.success) {
    return { error: firstError(parsed.error) }
  }

  try {
    await prisma.user.update({
      where: { id: session.userId },
      data: { notificationPrefs: JSON.stringify(parsed.data) },
    })
  } catch (error) {
    if (isMissingColumnError(error)) {
      return {
        error:
          "La migration de base de données (docs/etape-6-connect.sql) n'a pas encore été appliquée : vos préférences ne peuvent pas être enregistrées pour le moment.",
      }
    }
    throw error
  }

  await logAudit({
    userId: session.userId,
    action: AUDIT_ACTIONS.COMMUNICATION_PREFERENCES_UPDATED,
    entityType: "User",
    entityId: session.userId,
    details: { booking: parsed.data.booking, application: parsed.data.application },
  })

  revalidatePath("/connect/profil")

  return { success: "Vos préférences de communication ont été enregistrées." }
}

// ---------------------------------------------------------------------------
// 7. Annulation d'un rendez-vous par le client (jusqu'à 2 h avant le début)
// ---------------------------------------------------------------------------

export async function cancelConnectBookingAction(
  _prevState: AuthActionState,
  formData: FormData
): Promise<AuthActionState> {
  const session = await getConnectUser()
  if (!session.ok) {
    return { error: session.error }
  }

  const bookingId = formData.get("bookingId")?.toString().trim() ?? ""
  if (bookingId.length === 0) {
    return { error: "Réservation introuvable. Veuillez actualiser la page." }
  }

  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: {
      service: { select: { title: true } },
      organization: { select: { id: true, name: true, ownerId: true } },
    },
  })
  if (!booking || booking.clientId !== session.userId) {
    return { error: "Réservation introuvable dans votre espace." }
  }
  if (booking.status !== "PENDING" && booking.status !== "CONFIRMED") {
    return { error: "Ce rendez-vous ne peut plus être annulé (statut actuel : terminé ou déjà annulé)." }
  }
  if (booking.startTime.getTime() - Date.now() < CANCELLATION_LEAD_MS) {
    return {
      error:
        "L'annulation n'est plus possible : elle est ouverte jusqu'à 2 heures avant le début du rendez-vous. Contactez directement l'organisation.",
    }
  }

  await prisma.booking.update({
    where: { id: booking.id },
    data: { status: "CANCELLED" },
  })

  await prisma.notification.create({
    data: {
      userId: booking.organization.ownerId,
      organizationId: booking.organization.id,
      title: "Rendez-vous annulé par le client",
      message: `${session.name} a annulé le rendez-vous « ${booking.service.title} ». Le créneau est libéré dans votre planning BooklyPro.`,
      type: "WARNING",
      actionUrl: "/business/bookly",
    },
  })

  await logAudit({
    userId: session.userId,
    organizationId: booking.organization.id,
    action: AUDIT_ACTIONS.BOOKING_CLIENT_CANCELLED,
    entityType: "Booking",
    entityId: booking.id,
    details: {
      service: booking.service.title,
      organization: booking.organization.name,
      startAt: booking.startTime.toISOString(),
      depositPaid: booking.depositPaid,
    },
  })

  revalidatePath("/connect/rendez-vous")
  revalidatePath("/connect")
  revalidatePath("/business/bookly")

  return {
    success:
      `Votre rendez-vous « ${booking.service.title} » chez ${booking.organization.name} a été annulé.` +
      (booking.depositPaid
        ? " Pour toute question concernant l'acompte versé, contactez directement l'organisation."
        : ""),
  }
}
