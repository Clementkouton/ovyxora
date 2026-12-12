import type { NextRequest } from "next/server"
import type { Organization } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { getSessionUser, type SessionUser } from "@/lib/security/auth"
import { logAudit, getClientIp } from "@/lib/security/audit"
import {
  organizationHasModuleData,
  hasPermission,
  hasGranularPermissionFor,
  isMemberRole,
  isSuperAdmin,
  isPlatformStaff,
  parseCustomRolePermissions,
  resolveGranularPermissions,
  type GranularMemberContext,
  type MemberRole,
  type ModuleType,
  type Permission,
} from "@/lib/rbac-core"

/**
 * ===========================================================================
 * OVYXORA — Contrôle d'accès RBAC côté serveur (route handlers)
 * ---------------------------------------------------------------------------
 * Réexporte tout le cœur pur et ajoute les helpers serveur :
 *  - `authorizeRequest` : session, appartenance, permission grossière OU
 *    granulaire ("ressource:action") et activation du module ;
 *  - `requirePermission` / `assertPermission` : vérification granulaire
 *    stricte côté serveur (jamais seulement masquer des boutons) ;
 *  - `assertExpenseApproval` : interdiction d'auto-validation des dépenses ;
 *  - `assertSuperAdminAccess` : accès exceptionnel à des données client
 *    justifié, limité et journalisé dans AuditLog.
 * ===========================================================================
 */

export * from "@/lib/rbac-core"

export function organizationHasModule(
  organization: Pick<Organization, "activeModules">,
  moduleType: ModuleType
): boolean {
  return organizationHasModuleData(organization.activeModules, moduleType)
}

// ---------------------------------------------------------------------------
// Helper serveur : authorizeRequest
// ---------------------------------------------------------------------------

export interface AuthorizeOptions {
  /** Identifiant de l'organisation ciblée par la requête. */
  orgId: string
  /** Permission(s) grossière(s) requise(s) — au moins une doit être détenue. */
  permission?: Permission | Permission[]
  /** Permission(s) granulaire(s) "ressource:action" — toutes requises. */
  granular?: string | string[]
  /** Module devant être activé sur l'organisation. */
  module?: ModuleType
}

export type AuthorizeResult =
  | {
      ok: true
      user: SessionUser
      role: MemberRole
      organization: Organization
      /** Permissions granulaires résolues (rôle natif + rôle personnalisé). */
      granularPermissions: string[]
    }
  | {
      ok: false
      status: 401 | 403
      error: string
    }

/**
 * Vérifie dans l'ordre :
 *  1. session valide (cookie JWT signé) ;
 *  2. compte actif côté plateforme (status ACTIVE) ;
 *  3. appartenance active à l'organizationId demandé ;
 *  4. permission du rôle selon ROLE_PERMISSIONS et/ou permissions granulaires
 *     résolues (rôle natif + CustomRole éventuel) ;
 *  5. activation du module dans organization.activeModules.
 */
export async function authorizeRequest(request: NextRequest, options: AuthorizeOptions): Promise<AuthorizeResult> {
  const user = await getSessionUser(request)
  if (!user) {
    return {
      ok: false,
      status: 401,
      error: "Session expirée ou absente. Veuillez vous reconnecter.",
    }
  }

  // Suspension plateforme : tout accès Business est bloqué (traçable côté /admin).
  const account = await prisma.user.findUnique({
    where: { id: user.id },
    select: { status: true },
  })
  if (account && account.status !== "ACTIVE") {
    return {
      ok: false,
      status: 403,
      error: "Votre compte est actuellement suspendu. Contactez le support OVYXORA.",
    }
  }

  const membership = await prisma.organizationMember.findUnique({
    where: {
      userId_organizationId: {
        userId: user.id,
        organizationId: options.orgId,
      },
    },
    include: { organization: true, customRole: true },
  })

  if (!membership || !membership.isActive) {
    return {
      ok: false,
      status: 403,
      error: "Vous n'êtes pas membre actif de cette organisation.",
    }
  }

  const role = membership.role
  if (!isMemberRole(role)) {
    return {
      ok: false,
      status: 403,
      error: "Rôle de membre invalide. Contactez le propriétaire de l'organisation.",
    }
  }

  if (options.module && !organizationHasModule(membership.organization, options.module)) {
    return {
      ok: false,
      status: 403,
      error: "Le module requis n'est pas activé pour cette organisation.",
    }
  }

  // Suspension plateforme (Étape 2) : espace organisation suspendu → API bloquée.
  if (membership.organization.status !== "ACTIVE") {
    return {
      ok: false,
      status: 403,
      error: "Cet espace organisation est actuellement suspendu. Contactez le support OVYXORA.",
    }
  }

  const granularMember: GranularMemberContext = {
    role,
    customPermissions: parseCustomRolePermissions(membership.customRole?.permissions ?? null),
  }
  const granularPermissions = resolveGranularPermissions(granularMember)

  if (options.permission && !hasPermission(role, options.permission)) {
    return {
      ok: false,
      status: 403,
      error: "Vous ne disposez pas des autorisations nécessaires pour cette action.",
    }
  }

  if (options.granular && !hasGranularPermissionFor(granularMember, options.granular)) {
    return {
      ok: false,
      status: 403,
      error: "Action refusée : votre rôle ne couvre pas cette opération (RBAC granulaire).",
    }
  }

  return {
    ok: true,
    user,
    role,
    organization: membership.organization,
    granularPermissions,
  }
}

// ---------------------------------------------------------------------------
// Permissions granulaires — assertions côté serveur
// ---------------------------------------------------------------------------

/** Erreur levée quand une opération dépasse le périmètre RBAC du membre. */
export class PermissionDeniedError extends Error {
  constructor(message = "Action refusée par la politique de permissions OVYXORA.") {
    super(message)
    this.name = "PermissionDeniedError"
  }
}

/**
 * requirePermission — vérification granulaire stricte d'un membre :
 * ex. requirePermission({ role: "ACCOUNTANT" }, "invoices:approve") échoue
 * car la validation n'appartient pas au comptable.
 * Ne masque pas seulement les boutons : à appeler dans chaque server action
 * ou route handler avant toute écriture.
 */
export function requirePermission(
  member: GranularMemberContext,
  required: string | string[]
): { ok: true; permissions: string[] } {
  if (!hasGranularPermissionFor(member, required)) {
    const label = Array.isArray(required) ? required.join(" + ") : required
    throw new PermissionDeniedError(
      `Action refusée : votre rôle ne couvre pas la permission « ${label} » (RBAC granulaire).`
    )
  }
  return { ok: true, permissions: resolveGranularPermissions(member) }
}

/** Variante booléenne sans exception (filtrage de listes, UI serveur). */
export function canPerform(
  member: GranularMemberContext,
  required: string | string[]
): boolean {
  return hasGranularPermissionFor(member, required)
}

/** Alias de requirePermission levant une PermissionDeniedError. */
export function assertPermission(
  member: GranularMemberContext,
  required: string | string[]
): { ok: true; permissions: string[] } {
  return requirePermission(member, required)
}

// ---------------------------------------------------------------------------
// Interdiction d'auto-validation des dépenses (règle OVYXORA)
// ---------------------------------------------------------------------------

/** La dépense peut-elle être approuvée par cet utilisateur ? Jamais si
 *  l'approbateur est la personne qui l'a soumise (sauf délégation explicite
 *  renvoyant une politique d'exception, à tracer en AuditLog). */
export function canApproveExpense(
  submittedById: string | null | undefined,
  approverId: string
): boolean {
  return Boolean(submittedById) && submittedById !== approverId
}

/**
 * assertExpenseApproval — combine la permission granulaire expenses:approve
 * et l'interdiction stricte d'auto-validation (séparation des tâches).
 */
export function assertExpenseApproval(
  member: GranularMemberContext,
  submittedById: string,
  approverId: string
): void {
  requirePermission(member, "expenses:approve")
  if (!canApproveExpense(submittedById, approverId)) {
    throw new PermissionDeniedError(
      "Interdiction d'auto-validation : une dépense ne peut pas être approuvée par la personne qui l'a soumise."
    )
  }
}

// ---------------------------------------------------------------------------
// Accès exceptionnel Super-Admin — justifié, limité et journalisé
// ---------------------------------------------------------------------------
// Règle de sécurité du cahier des charges : le super administrateur ne doit
// PAS avoir automatiquement accès au contenu confidentiel des entreprises.
// Tout accès exceptionnel exige un motif détaillé et est consigné dans
// AuditLog (action PLATFORM_ADMIN_EXCEPTIONAL_ACCESS).

export const PLATFORM_AUDIT_ACTIONS = {
  /** Accès exceptionnel du SUPER_ADMIN à des données d'une organisation. */
  PLATFORM_ADMIN_EXCEPTIONAL_ACCESS: "PLATFORM_ADMIN_EXCEPTIONAL_ACCESS",
  /** Suspension / réactivation d'un compte utilisateur. */
  PLATFORM_ACCOUNT_STATUS_CHANGED: "PLATFORM_ACCOUNT_STATUS_CHANGED",
  /** Suspension d'un espace organisation. */
  PLATFORM_ORG_SUSPENDED: "PLATFORM_ORG_SUSPENDED",
  /** Réponse / escalation d'un ticket de support. */
  SUPPORT_TICKET_UPDATED: "SUPPORT_TICKET_UPDATED",
} as const

export interface SuperAdminAccessInput {
  actorId: string
  actorPlatformRole: string
  organizationId?: string | null
  /** Ressource consultée (ex. "Invoice", "Organization", "AuditLog"). */
  resource: string
  resourceId?: string | null
  /** Motif détaillé obligatoire (10 caractères minimum). */
  justification: string
  request?: NextRequest
}

export type SuperAdminAccessResult =
  | { ok: true; logged: true }
  | { ok: false; status: 401 | 403; error: string }

/**
 * Valide puis journalise un accès exceptionnel d'un SUPER_ADMIN.
 * - Non-SUPER_ADMIN : refus 403 systématique.
 * - Motif absent ou trop court : refus 403 (procédure tracée).
 * - Accès validé : écriture immédiate dans AuditLog avant tout renvoi de
 *   données au client.
 */
export async function assertSuperAdminAccess(
  input: SuperAdminAccessInput
): Promise<SuperAdminAccessResult> {
  if (!isSuperAdmin(input.actorPlatformRole)) {
    return {
      ok: false,
      status: 403,
      error: "Accès réservé au super administrateur OVYXORA.",
    }
  }

  const justification = input.justification.trim()
  if (justification.length < 10) {
    return {
      ok: false,
      status: 403,
      error:
        "Un motif détaillé (10 caractères minimum) est requis pour tout accès exceptionnel aux données client.",
    }
  }

  await logAudit({
    userId: input.actorId,
    organizationId: input.organizationId ?? null,
    action: PLATFORM_AUDIT_ACTIONS.PLATFORM_ADMIN_EXCEPTIONAL_ACCESS,
    entityType: input.resource,
    entityId: input.resourceId ?? null,
    details: {
      justification,
      resource: input.resource,
      resourceId: input.resourceId ?? null,
    },
    ipAddress: input.request ? getClientIp(input.request) : null,
  })

  return { ok: true, logged: true }
}

// ---------------------------------------------------------------------------
// Capacités plateforme (SUPER_ADMIN / SUPPORT_ADMIN)
// ---------------------------------------------------------------------------
// Ces capacités sont indépendantes du RBAC organisationnel : elles encadrent
// l'espace /admin de la plateforme (Étape 2).

export type PlatformCapability =
  | "support_tickets"
  | "support_reply"
  | "support_assign"
  | "help_articles"
  | "account_recovery"
  | "refunds"
  | "platform_users"
  | "platform_orgs"
  | "platform_plans"
  | "platform_ai"
  | "platform_technical"

export const SUPPORT_ADMIN_CAPABILITIES: PlatformCapability[] = [
  "support_tickets",
  "support_reply",
  "support_assign",
  "help_articles",
  "account_recovery",
  "refunds",
]

export const SUPER_ADMIN_CAPABILITIES: PlatformCapability[] = [
  "support_tickets",
  "support_reply",
  "support_assign",
  "help_articles",
  "account_recovery",
  "refunds",
  "platform_users",
  "platform_orgs",
  "platform_plans",
  "platform_ai",
  "platform_technical",
]

/** Un membre de l'équipe plateforme dispose-t-il de cette capacité ? */
export function hasPlatformCapability(
  platformRole: string,
  capability: PlatformCapability
): boolean {
  if (isSuperAdmin(platformRole)) return SUPER_ADMIN_CAPABILITIES.includes(capability)
  if (isPlatformStaff(platformRole)) return SUPPORT_ADMIN_CAPABILITIES.includes(capability)
  return false
}
