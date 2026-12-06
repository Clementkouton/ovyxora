import "server-only"

import { cookies } from "next/headers"
import { redirect } from "next/navigation"
import { prisma } from "@/lib/prisma"
import { requireUser, type CurrentUser } from "@/lib/session"
import { isMemberRole, type MemberRole } from "@/lib/rbac-core"

/**
 * ===========================================================================
 * OVYXORA — Contexte d'espace de travail (organisation active)
 * ---------------------------------------------------------------------------
 * Résout l'organisation active depuis le cookie `ovyxora_active_org`
 * (posé par l'onboarding et le sélecteur du shell), avec repli sur la
 * première adhésion. Module serveur classique (pas « use server »).
 * ===========================================================================
 */

export const ACTIVE_ORG_COOKIE = "ovyxora_active_org"

export interface ActiveWorkspace {
  user: CurrentUser
  organization: {
    id: string
    name: string
    slug: string
    description: string | null
    sector: string | null
    city: string | null
    country: string | null
    currency: string
    activeModules: string
    businessHours: string
    plan: string
    isPublic: boolean
  }
  role: MemberRole
  isOwner: boolean
}

/** Charge l'organisation active de l'utilisateur, ou redirige vers l'onboarding. */
export async function getActiveWorkspace(options?: {
  redirectTo?: string
}): Promise<ActiveWorkspace> {
  const user = await requireUser(options?.redirectTo ?? "/business/dashboard")
  const cookieStore = await cookies()
  const activeOrgCookie = cookieStore.get(ACTIVE_ORG_COOKIE)?.value ?? null

  const memberships = await prisma.organizationMember.findMany({
    where: { userId: user.id, isActive: true },
    include: { organization: true },
    orderBy: { joinedAt: "asc" },
  })

  if (memberships.length === 0) {
    redirect("/onboarding")
  }

  const active =
    memberships.find((membership) => membership.organization.id === activeOrgCookie) ??
    memberships[0]

  if (!isMemberRole(active.role)) {
    redirect("/onboarding")
  }

  return {
    user,
    organization: active.organization,
    role: active.role,
    isOwner: active.role === "OWNER",
  }
}
