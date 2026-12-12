import "server-only"

import { cookies } from "next/headers"
import { redirect } from "next/navigation"
import { prisma } from "@/lib/prisma"
import { AUTH_COOKIE_NAME, verifySessionToken } from "@/lib/security/auth"
import { PLATFORM_ROLE_LABELS } from "@/lib/rbac-core"
import {
  isPlatformRole,
  SUPPORT_ADMIN_CAPABILITIES,
  hasPlatformCapability,
  type PlatformCapability,
  type PlatformRole,
} from "@/lib/security/rbac"

/**
 * ===========================================================================
 * OVYXORA — Contexte de session de l'équipe plateforme (Server Components &
 * Server Actions de /admin)
 * ---------------------------------------------------------------------------
 * Contrairement à session.ts (espaces Business / Connect), ce contexte
 * authentifie les membres de l'équipe OVYXORA : SUPER_ADMIN et SUPPORT_ADMIN,
 * identifiés par User.platformRole et toujours exigés ACTIVE.
 * Les capacités sont celles définies dans security/rbac.ts :
 *   - SUPPORT_ADMIN : support, articles d'aide, récupération de compte,
 *     remboursements ;
 *   - SUPER_ADMIN : en plus, utilisateurs, organisations, formules, IA et
 *     opérations techniques.
 * ===========================================================================
 */

export interface PlatformStaffUser {
  id: string
  email: string
  name: string
  avatarUrl: string | null
  platformRole: PlatformRole
  roleLabel: string
  capabilities: PlatformCapability[]
}

/** Résout le membre de l'équipe plateforme courant (null si non autorisé). */
export async function getPlatformStaffUser(): Promise<PlatformStaffUser | null> {
  const cookieStore = await cookies()
  const token = cookieStore.get(AUTH_COOKIE_NAME)?.value ?? null
  if (!token) return null
  const payload = await verifySessionToken(token)
  if (!payload) return null

  const user = await prisma.user.findUnique({
    where: { id: payload.userId },
    select: {
      id: true,
      email: true,
      name: true,
      avatarUrl: true,
      platformRole: true,
      status: true,
    },
  })

  if (!user || user.status !== "ACTIVE" || !isPlatformRole(user.platformRole)) return null
  if (user.platformRole === "USER") return null

  const platformRole = user.platformRole
  const capabilities = SUPPORT_ADMIN_CAPABILITIES.filter((capability) =>
    hasPlatformCapability(platformRole, capability)
  )
  // Capacités exclusives au SUPER_ADMIN (platform_users, platform_orgs…).
  const superOnly: PlatformCapability[] = [
    "platform_users",
    "platform_orgs",
    "platform_plans",
    "platform_ai",
    "platform_technical",
  ]
  for (const capability of superOnly) {
    if (hasPlatformCapability(platformRole, capability)) capabilities.push(capability)
  }

  return {
    id: user.id,
    email: user.email,
    name: user.name,
    avatarUrl: user.avatarUrl,
    platformRole,
    roleLabel: PLATFORM_ROLE_LABELS[platformRole],
    capabilities,
  }
}

/** Garde-fou des pages /admin/* : session staff plateforme obligatoire. */
export async function requirePlatformStaff(): Promise<PlatformStaffUser> {
  const staff = await getPlatformStaffUser()
  if (!staff) {
    redirect("/login?next=%2Fadmin")
  }
  return staff
}

export type PlatformActionAuthorization =
  | { ok: true; actor: PlatformStaffUser }
  | { ok: false; error: string }

/**
 * Miroir de authorizeAction pour l'espace plateforme : vérifie la session
 * staff, le statut ACTIVE et la capacité plateforme requise (optionnelle).
 */
export async function authorizePlatformAction(
  capability?: PlatformCapability
): Promise<PlatformActionAuthorization> {
  const staff = await getPlatformStaffUser()
  if (!staff) {
    return { ok: false, error: "Session expirée ou accès réservé à l'équipe OVYXORA." }
  }
  if (capability && !hasPlatformCapability(staff.platformRole, capability)) {
    return { ok: false, error: "Votre rôle plateforme ne couvre pas cette opération." }
  }
  return { ok: true, actor: staff }
}
