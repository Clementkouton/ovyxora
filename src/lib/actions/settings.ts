"use server"

import { headers } from "next/headers"
import { revalidatePath } from "next/cache"
import { prisma } from "@/lib/prisma"
import { authorizeAction } from "@/lib/session"
import { AUDIT_ACTIONS, logAudit } from "@/lib/security/audit"
import {
  modulesUpdateSchema,
  organizationUpdateSchema,
  organizationVisibilitySchema,
} from "@/lib/validations"
import { firstFormError, type FormState } from "@/lib/actions/types"

/**
 * ===========================================================================
 * OVYXORA — Server Actions Paramètres de l'organisation (LOT 3)
 * ---------------------------------------------------------------------------
 * Identité & devise, horaires d'ouverture (utilisés par BooklyPro),
 * activation des modules, visibilité publique de la page de réservation.
 * Accès : permission manage_org (Propriétaire / Administrateur).
 * ===========================================================================
 */

async function getClientIp(): Promise<string> {
  try {
    const headerList = await headers()
    const forwarded = headerList.get("x-forwarded-for")
    if (forwarded) return forwarded.split(",")[0]?.trim() || "unknown"
    return headerList.get("x-real-ip")?.trim() || "unknown"
  } catch {
    return "unknown"
  }
}

// ---------------------------------------------------------------------------
// 1. Identité + devise + horaires hebdomadaires
// ---------------------------------------------------------------------------

export async function updateOrganizationAction(
  _prevState: FormState,
  formData: FormData
): Promise<FormState> {
  const days = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"] as const
  const businessHours = days.map((day) => ({
    day,
    enabled: formData.get(`hours_${day}_enabled`) === "on",
    openTime: String(formData.get(`hours_${day}_open`) ?? "09:00"),
    closeTime: String(formData.get(`hours_${day}_close`) ?? "18:00"),
  }))

  const parsed = organizationUpdateSchema.safeParse({
    organizationId: formData.get("organizationId"),
    name: formData.get("name"),
    description: formData.get("description") ?? "",
    sector: formData.get("sector"),
    city: formData.get("city"),
    country: formData.get("country"),
    currency: formData.get("currency"),
    businessHours,
  })
  if (!parsed.success) {
    return { error: firstFormError(parsed.error) }
  }
  const { organizationId, name, description, sector, city, country, currency } = parsed.data

  for (const day of parsed.data.businessHours) {
    if (day.enabled && day.openTime >= day.closeTime) {
      return { error: `Les horaires du ${day.day} sont incohérents : l'ouverture doit précéder la fermeture.` }
    }
  }

  const authorization = await authorizeAction(organizationId, { permission: "manage_org" })
  if (!authorization.ok) {
    return { error: authorization.error }
  }

  try {
    await prisma.organization.update({
      where: { id: organizationId },
      data: {
        name,
        description: description && description.length > 0 ? description : null,
        sector,
        city,
        country,
        currency,
        businessHours: JSON.stringify(parsed.data.businessHours),
      },
    })
  } catch {
    return { error: "La mise à jour de l'organisation a échoué. Veuillez réessayer." }
  }

  await logAudit({
    organizationId,
    userId: authorization.user.id,
    action: AUDIT_ACTIONS.ORG_UPDATED,
    entityType: "Organization",
    entityId: organizationId,
    details: { name, sector, city, currency },
    ipAddress: await getClientIp(),
  })

  revalidatePath("/business/settings")
  revalidatePath("/business/dashboard")
  return { success: "Identité, devise et horaires enregistrés avec succès." }
}

// ---------------------------------------------------------------------------
// 2. Activation / désactivation d'un module
// ---------------------------------------------------------------------------

export async function updateOrganizationModulesAction(
  _prevState: FormState,
  formData: FormData
): Promise<FormState> {
  const parsed = modulesUpdateSchema.safeParse({
    organizationId: formData.get("organizationId"),
    module: formData.get("module"),
    enabled: formData.get("enabled") === "on" || formData.get("enabled") === "true",
  })
  if (!parsed.success) {
    return { error: firstFormError(parsed.error) }
  }
  const { organizationId, module, enabled } = parsed.data

  const authorization = await authorizeAction(organizationId, { permission: "manage_org" })
  if (!authorization.ok) {
    return { error: authorization.error }
  }

  const current = JSON.parse(authorization.organization.activeModules || "[]") as string[]
  const next = enabled
    ? Array.from(new Set([...current, module]))
    : current.filter((value) => value !== module)
  if (next.length === 0) {
    return { error: "Au moins un module doit rester activé sur votre organisation." }
  }

  await prisma.organization.update({
    where: { id: organizationId },
    data: { activeModules: JSON.stringify(next) },
  })
  await logAudit({
    organizationId,
    userId: authorization.user.id,
    action: AUDIT_ACTIONS.ORG_MODULES_UPDATED,
    entityType: "Organization",
    entityId: organizationId,
    details: { module, enabled, modules: next },
    ipAddress: await getClientIp(),
  })

  revalidatePath("/business/settings")
  revalidatePath("/business/dashboard")
  return {
    success: enabled
      ? "Module activé — il apparaît dès à présent dans votre espace."
      : "Module désactivé — les données existantes sont conservées.",
  }
}

// ---------------------------------------------------------------------------
// 3. Visibilité publique (page de réservation en ligne)
// ---------------------------------------------------------------------------

export async function updateOrganizationVisibilityAction(
  _prevState: FormState,
  formData: FormData
): Promise<FormState> {
  const parsed = organizationVisibilitySchema.safeParse({
    organizationId: formData.get("organizationId"),
    isPublic: formData.get("isPublic") === "on" || formData.get("isPublic") === "true",
  })
  if (!parsed.success) {
    return { error: firstFormError(parsed.error) }
  }
  const { organizationId, isPublic } = parsed.data

  const authorization = await authorizeAction(organizationId, { permission: "manage_org" })
  if (!authorization.ok) {
    return { error: authorization.error }
  }

  await prisma.organization.update({
    where: { id: organizationId },
    data: { isPublic },
  })
  await logAudit({
    organizationId,
    userId: authorization.user.id,
    action: AUDIT_ACTIONS.ORG_VISIBILITY_UPDATED,
    entityType: "Organization",
    entityId: organizationId,
    details: { isPublic },
    ipAddress: await getClientIp(),
  })

  revalidatePath("/business/settings")
  return {
    success: isPublic
      ? "Votre organisation est désormais visible publiquement : réservation en ligne activée."
      : "Votre organisation est privée : la page de réservation en ligne est désactivée.",
  }
}
