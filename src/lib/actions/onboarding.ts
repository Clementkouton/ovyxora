"use server"

import { cookies } from "next/headers"
import { redirect } from "next/navigation"
import { prisma } from "@/lib/prisma"
import { getCurrentUser } from "@/lib/session"
import { AUDIT_ACTIONS, logAudit } from "@/lib/security/audit"
import { onboardingFinalizeSchema } from "@/lib/validations"
import { uniqueSlug } from "@/lib/format"
import { ACTIVE_ORG_COOKIE } from "@/lib/workspace-context"
import type { AuthActionState } from "@/lib/actions/types"

/**
 * ===========================================================================
 * OVYXORA — Server Actions d'onboarding (création de l'organisation)
 * ---------------------------------------------------------------------------
 * 3 étapes côté client (identité → besoins → confirmation), une seule action
 * serveur transactionnelle à la fin. Le propriétaire devient membre OWNER.
 * ===========================================================================
 */

/** Modules activés selon le besoin exprimé à l'étape 2. */
function modulesForFocus(focus: string): string[] {
  switch (focus) {
    case "TALENT":
      return ["TALENT_AI"]
    case "CASHFLOW":
      return ["CASHFLOW_AI"]
    case "BOOKLY":
      return ["BOOKLY_PRO"]
    case "FULL_SUITE":
      return ["TALENT_AI", "CASHFLOW_AI", "BOOKLY_PRO", "OVYXORA_AI"]
    default:
      return []
  }
}

/** Horaires par défaut : lundi-vendredi 09:00-18:00, week-end fermé. */
function defaultBusinessHours(): string {
  const days = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"]
  const config = Object.fromEntries(
    days.map((day) => [
      day,
      { enabled: !["saturday", "sunday"].includes(day), openTime: "09:00", closeTime: "18:00" },
    ])
  )
  return JSON.stringify(config)
}

export async function createOrganizationAction(
  _prevState: AuthActionState,
  formData: FormData
): Promise<AuthActionState> {
  const user = await getCurrentUser()
  if (!user) {
    return { error: "Session expirée ou absente. Veuillez vous reconnecter." }
  }
  if (!user.emailVerified) {
    return { error: "Veuillez vérifier votre adresse e-mail avant de créer votre organisation." }
  }

  const parsed = onboardingFinalizeSchema.safeParse({
    identity: {
      name: formData.get("orgName"),
      sector: formData.get("orgSector"),
      city: formData.get("orgCity"),
      country: formData.get("orgCountry"),
      teamSize: formData.get("orgTeamSize"),
      currency: formData.get("orgCurrency"),
      description: formData.get("orgDescription") ?? "",
    },
    focus: { focus: formData.get("orgFocus") },
    logoOption: { mode: "initials", initialsColor: "navy" },
  })

  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0]
    return { error: firstIssue?.message ?? "Les informations de l'organisation sont incomplètes." }
  }

  const { identity, focus } = parsed.data
  const activeModules = modulesForFocus(focus.focus)
  if (activeModules.length === 0) {
    return { error: "Sélectionnez au moins un module à l'étape des besoins." }
  }

  try {
    const organization = await prisma.$transaction(async (tx) => {
      const created = await tx.organization.create({
        data: {
          name: identity.name,
          slug: uniqueSlug(identity.name),
          description: identity.description && identity.description.length > 0 ? identity.description : null,
          sector: identity.sector,
          city: identity.city,
          country: identity.country,
          teamSize: identity.teamSize,
          currency: identity.currency,
          activeModules: JSON.stringify(activeModules),
          plan: "FREEMIUM",
          businessHours: defaultBusinessHours(),
          ownerId: user.id,
        },
      })
      await tx.organizationMember.create({
        data: {
          userId: user.id,
          organizationId: created.id,
          role: "OWNER",
          isActive: true,
        },
      })
      return created
    })

    await logAudit({
      organizationId: organization.id,
      userId: user.id,
      action: AUDIT_ACTIONS.ORG_CREATED,
      entityType: "Organization",
      entityId: organization.id,
      details: { name: organization.name, focus: focus.focus, modules: activeModules },
    })

    // La nouvelle organisation devient l'espace actif.
    const cookieStore = await cookies()
    cookieStore.set({
      name: ACTIVE_ORG_COOKIE,
      value: organization.id,
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    })
  } catch (error) {
    console.error("[OVYXORA ONBOARDING] Échec de création de l'organisation :", error)
    return { error: "La création de l'organisation a échoué. Veuillez réessayer dans quelques instants." }
  }

  // IMPORTANT : redirect() est volontairement en dehors de tout try/catch —
  // il lève NEXT_REDIRECT, une erreur de contrôle interceptée par Next.js ;
  // l'enfermer avalerait la redirection vers /business/dashboard.
  redirect("/business/dashboard")
}
