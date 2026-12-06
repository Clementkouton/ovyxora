"use server"

import { revalidatePath } from "next/cache"
import { prisma } from "@/lib/prisma"
import { authorizeAction } from "@/lib/session"
import { parseJsonArray, MODULE_TYPES, type ModuleType } from "@/lib/rbac-core"
import { AUDIT_ACTIONS, logAudit } from "@/lib/security/audit"
import {
  organizationUpdateSchema,
  modulesUpdateSchema,
  organizationVisibilitySchema,
} from "@/lib/validations"
import type { AuthActionState } from "@/lib/actions/types"

/**
 * ===========================================================================
 * OVYXORA — Server Actions des paramètres d'organisation (LOT 3)
 * ---------------------------------------------------------------------------
 * Identité de la structure et horaires d'ouverture, activation/désactivation
 * des modules métier, visibilité publique. Toutes les actions exigent la
 * permission `manage_org` (Propriétaire / Administrateur).
 * ===========================================================================
 */

function firstZodError(error: { issues: Array<{ message: string }> }): string {
  return error.issues[0]?.message ?? "Les informations transmises sont incomplètes."
}

// ---------------------------------------------------------------------------
// 1. Identité de l'organisation + horaires d'ouverture
// ---------------------------------------------------------------------------

export async function updateOrganizationAction(
  _prevState: AuthActionState,
  formData: FormData
): Promise<AuthActionState> {
  let businessHoursRaw: unknown = []
  try {
    businessHoursRaw = JSON.parse(formData.get("businessHours")?.toString() ?? "[]")
  } catch {
    businessHoursRaw = []
  }

  const parsed = organizationUpdateSchema.safeParse({
    organizationId: formData.get("organizationId"),
    name: formData.get("name"),
    description: formData.get("description") ?? "",
    sector: formData.get("sector"),
    city: formData.get("city"),
    country: formData.get("country"),
    currency: formData.get("currency"),
    businessHours: businessHoursRaw,
  })
  if (!parsed.success) {
    return { error: firstZodError(parsed.error) }
  }

  const auth = await authorizeAction(parsed.data.organizationId, { permission: "manage_org" })
  if (!auth.ok) {
    return { error: auth.error }
  }

  const hoursConfig = Object.fromEntries(
    parsed.data.businessHours.map((day) => [
      day.day,
      { enabled: day.enabled, openTime: day.openTime, closeTime: day.closeTime },
    ])
  )

  await prisma.organization.update({
    where: { id: auth.organization.id },
    data: {
      name: parsed.data.name,
      description:
        parsed.data.description && parsed.data.description.length > 0 ? parsed.data.description : null,
      sector: parsed.data.sector,
      city: parsed.data.city,
      country: parsed.data.country,
      currency: parsed.data.currency,
      businessHours: JSON.stringify(hoursConfig),
    },
  })

  await logAudit({
    userId: auth.user.id,
    organizationId: auth.organization.id,
    action: AUDIT_ACTIONS.ORG_UPDATED,
    entityType: "Organization",
    entityId: auth.organization.id,
    details: { name: parsed.data.name, currency: parsed.data.currency },
  })

  revalidatePath("/business/settings")
  revalidatePath("/business/dashboard")

  return { success: "Paramètres de l'organisation enregistrés avec succès." }
}

// ---------------------------------------------------------------------------
// 2. Activation / désactivation d'un module métier
// ---------------------------------------------------------------------------

export async function toggleModuleAction(
  _prevState: AuthActionState,
  formData: FormData
): Promise<AuthActionState> {
  const parsed = modulesUpdateSchema.safeParse({
    organizationId: formData.get("organizationId"),
    module: formData.get("module"),
    enabled: formData.get("enabled") === "true",
  })
  if (!parsed.success) {
    return { error: firstZodError(parsed.error) }
  }

  const auth = await authorizeAction(parsed.data.organizationId, { permission: "manage_org" })
  if (!auth.ok) {
    return { error: auth.error }
  }

  const current = parseJsonArray(auth.organization.activeModules).filter((value): value is ModuleType =>
    MODULE_TYPES.includes(value as ModuleType)
  )

  const next = parsed.data.enabled
    ? current.includes(parsed.data.module)
      ? current
      : [...current, parsed.data.module]
    : current.filter((moduleType) => moduleType !== parsed.data.module)

  await prisma.organization.update({
    where: { id: auth.organization.id },
    data: { activeModules: JSON.stringify(next) },
  })

  await logAudit({
    userId: auth.user.id,
    organizationId: auth.organization.id,
    action: AUDIT_ACTIONS.ORG_MODULES_UPDATED,
    entityType: "Organization",
    entityId: auth.organization.id,
    details: { module: parsed.data.module, enabled: parsed.data.enabled },
  })

  revalidatePath("/business/settings")
  revalidatePath("/business/dashboard")
  revalidatePath("/business/talent")
  revalidatePath("/business/cashflow")
  revalidatePath("/business/bookly")
  revalidatePath("/business/copilote")

  return { success: parsed.data.enabled ? "Module activé : l'espace de travail est mis à jour." : "Module désactivé : l'espace de travail est mis à jour." }
}

// ---------------------------------------------------------------------------
// 3. Visibilité publique de l'organisation
// ---------------------------------------------------------------------------

export async function updateOrganizationVisibilityAction(
  _prevState: AuthActionState,
  formData: FormData
): Promise<AuthActionState> {
  const parsed = organizationVisibilitySchema.safeParse({
    organizationId: formData.get("organizationId"),
    isPublic: formData.get("isPublic") === "true",
  })
  if (!parsed.success) {
    return { error: firstZodError(parsed.error) }
  }

  const auth = await authorizeAction(parsed.data.organizationId, { permission: "manage_org" })
  if (!auth.ok) {
    return { error: auth.error }
  }

  await prisma.organization.update({
    where: { id: auth.organization.id },
    data: { isPublic: parsed.data.isPublic },
  })

  await logAudit({
    userId: auth.user.id,
    organizationId: auth.organization.id,
    action: AUDIT_ACTIONS.ORG_VISIBILITY_UPDATED,
    entityType: "Organization",
    entityId: auth.organization.id,
    details: { isPublic: parsed.data.isPublic },
  })

  revalidatePath("/business/settings")

  return {
    success: parsed.data.isPublic
      ? "Votre organisation est désormais visible sur les pages publiques OVYXORA."
      : "Votre organisation est masquée des pages publiques OVYXORA.",
  }
}
