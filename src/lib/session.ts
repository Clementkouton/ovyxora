import "server-only"

import { cookies, headers } from "next/headers"
import { redirect } from "next/navigation"
import { prisma } from "@/lib/prisma"
import { verifySessionToken, AUTH_COOKIE_NAME, type SessionUser } from "@/lib/security/auth"
import {
  hasPermission,
  isMemberRole,
  organizationHasModule,
  type MemberRole,
  type ModuleType,
  type Permission,
} from "@/lib/security/rbac"

/**
 * ===========================================================================
 * OVYXORA — Contexte de session côté Server Components & Server Actions
 * ---------------------------------------------------------------------------
 * Contrairement aux route handlers (NextRequest), les pages et actions
 * lisent le cookie via `cookies()` de `next/headers`.
 * ===========================================================================
 */

const SAFE_USER_SELECT = {
  id: true,
  email: true,
  name: true,
  phone: true,
  avatarUrl: true,
  globalRole: true,
  platformRole: true,
  status: true,
  emailVerified: true,
  cvUrl: true,
  createdAt: true,
} as const

export type CurrentUser = SessionUser & { cvUrl: string | null }

/** Utilisateur courant à partir du cookie de session (null si non connecté). */
export async function getCurrentUser(): Promise<CurrentUser | null> {
  const cookieStore = await cookies()
  const token = cookieStore.get(AUTH_COOKIE_NAME)?.value ?? null
  if (!token) return null
  const payload = await verifySessionToken(token)
  if (!payload) return null
  const user = await prisma.user.findUnique({
    where: { id: payload.userId },
    select: SAFE_USER_SELECT,
  })
  return user
}

/** Exige un utilisateur connecté et actif, sinon redirige vers /login. */
export async function requireUser(returnTo?: string): Promise<CurrentUser> {
  const user = await getCurrentUser()
  if (!user) {
    redirect(returnTo ? `/login?next=${encodeURIComponent(returnTo)}` : "/login")
  }
  // Suspension plateforme (Étape 2) : aucun accès aux espaces authentifiés.
  if (user.status !== "ACTIVE") {
    redirect("/login?suspended=1")
  }
  return user
}

// ---------------------------------------------------------------------------
// Contexte Business
// ---------------------------------------------------------------------------

export interface MembershipContext {
  organization: {
    id: string
    name: string
    slug: string
    description: string | null
    sector: string | null
    city: string | null
    country: string | null
    teamSize: string | null
    currency: string
    logoUrl: string | null
    activeModules: string
    plan: string
    isPublic: boolean
    businessHours: string
    ownerId: string
  }
  role: MemberRole
  isOwner: boolean
}

export interface BusinessContext {
  user: CurrentUser
  memberships: Array<MembershipContext>
  active: MembershipContext | null
}

/** Charge toutes les adhésions actives de l'utilisateur (sélecteur d'organisation). */
export async function getBusinessContext(user: CurrentUser): Promise<BusinessContext> {
  const memberships = await prisma.organizationMember.findMany({
    where: { userId: user.id, isActive: true },
    include: { organization: true },
    orderBy: { joinedAt: "asc" },
  })

  const mapped: Array<MembershipContext> = []
  for (const membership of memberships) {
    if (!isMemberRole(membership.role)) continue
    mapped.push({
      organization: membership.organization,
      role: membership.role,
      isOwner: membership.role === "OWNER",
    })
  }

  return { user, memberships: mapped, active: mapped[0] ?? null }
}

export interface BusinessGuardResult {
  ok: true
  user: CurrentUser
  membership: MembershipContext
}

/**
 * Garde-fou des pages /business/* : session valide, organisation existante
 * et appartenance active. Redirige proprement sinon.
 */
export async function requireBusinessMembership(
  organizationId: string,
  options?: { permission?: Permission | Permission[]; module?: ModuleType }
): Promise<BusinessGuardResult> {
  const user = await requireUser("/business/dashboard")
  const membership = await prisma.organizationMember.findUnique({
    where: { userId_organizationId: { userId: user.id, organizationId } },
    include: { organization: true },
  })

  if (!membership || !membership.isActive || !isMemberRole(membership.role)) {
    redirect("/business")
  }

  // Suspension plateforme (Étape 2) : espace organisation suspendu → hors ligne.
  if (membership.organization.status !== "ACTIVE") {
    redirect("/business")
  }

  const context: MembershipContext = {
    organization: membership.organization,
    role: membership.role,
    isOwner: membership.role === "OWNER",
  }

  if (options?.module && !organizationHasModule(membership.organization, options.module)) {
    redirect("/business")
  }

  if (options?.permission && !hasPermission(membership.role, options.permission)) {
    redirect("/business")
  }

  return { ok: true, user, membership: context }
}

// ---------------------------------------------------------------------------
// Server Actions : résultat d'autorisation (sans redirection)
// ---------------------------------------------------------------------------

export type ActionAuthorization =
  | { ok: true; user: CurrentUser; role: MemberRole; organization: { id: string; name: string; slug: string; currency: string; activeModules: string; ownerId: string } }
  | { ok: false; error: string }

/**
 * Miroir de `authorizeRequest` pour les Server Actions : vérifie la session,
 * l'appartenance active, la permission du rôle et le module requis.
 */
export async function authorizeAction(
  organizationId: string,
  options?: { permission?: Permission | Permission[]; module?: ModuleType; requireVerified?: boolean }
): Promise<ActionAuthorization> {
  const user = await getCurrentUser()
  if (!user) {
    return { ok: false, error: "Session expirée ou absente. Veuillez vous reconnecter." }
  }
  if (options?.requireVerified !== false && !user.emailVerified) {
    return { ok: false, error: "Veuillez vérifier votre adresse e-mail avant de continuer." }
  }

  const membership = await prisma.organizationMember.findUnique({
    where: { userId_organizationId: { userId: user.id, organizationId } },
    include: { organization: true },
  })
  if (!membership || !membership.isActive) {
    return { ok: false, error: "Vous n'êtes pas membre actif de cette organisation." }
  }
  // Suspension plateforme (Étape 2) : compte ou espace organisation suspendu.
  if (user.status !== "ACTIVE") {
    return { ok: false, error: "Votre compte est actuellement suspendu. Contactez le support OVYXORA." }
  }
  if (membership.organization.status !== "ACTIVE") {
    return { ok: false, error: "Cet espace organisation est actuellement suspendu. Contactez le support OVYXORA." }
  }
  if (!isMemberRole(membership.role)) {
    return { ok: false, error: "Rôle de membre invalide. Contactez le propriétaire de l'organisation." }
  }
  if (options?.module && !organizationHasModule(membership.organization, options.module)) {
    return { ok: false, error: "Le module requis n'est pas activé pour cette organisation." }
  }
  if (options?.permission && !hasPermission(membership.role, options.permission)) {
    return { ok: false, error: "Vous ne disposez pas des autorisations nécessaires pour cette action." }
  }

  return {
    ok: true,
    user,
    role: membership.role,
    organization: membership.organization,
  }
}

/** Adresse publique de l'application pour les liens contenus dans les e-mails. */
export async function getAppUrl(): Promise<string> {
  if (process.env.APP_URL) return process.env.APP_URL
  try {
    const headerList = await headers()
    const host = headerList.get("host")
    if (host) {
      const protocol = host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https"
      return `${protocol}://${host}`
    }
  } catch {
    // Hors contexte de requête : fallback sur localhost.
  }
  return "http://localhost:3000"
}
