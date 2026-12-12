import "server-only"

import { prisma } from "@/lib/prisma"
import { getCurrentUser, type CurrentUser } from "@/lib/session"
import {
  GRANULAR_PRESETS,
  hasGranularPermission,
  isMemberRole,
  parseCustomRolePermissions,
  resolveGranularPermissions,
  type MemberRole,
} from "@/lib/rbac-core"

/**
 * ===========================================================================
 * OVYXORA — Périmètre multi-établissements (RBAC granulaire, Étape 3)
 * ---------------------------------------------------------------------------
 * Résout, pour un membre d'organisation, ses permissions granulaires
 * « branches:* » / « team:* » et son périmètre de visibilité :
 *   - périmètre GLOBAL : l'ensemble des établissements de l'organisation
 *     (permissions « branches:* » ou aucune affectation d'établissement) ;
 *   - périmètre ÉTABLISSEMENT : limité à l'établissement d'affectation du
 *     membre (profil « Responsable d'Établissement » affecté à une agence).
 * Utilisé par les pages /business/branches/* et par les server actions de
 * branches.ts — la permission n'est jamais seulement masquée côté interface.
 * ===========================================================================
 */

/** Libellé du rôle système « Responsable d'Établissement » (preset BRANCH_MANAGER). */
export const BRANCH_MANAGER_ROLE_NAME = GRANULAR_PRESETS.BRANCH_MANAGER.label

export type BranchScope = { kind: "ALL" } | { kind: "BRANCH"; branchId: string }

export interface BranchAccessContext {
  role: MemberRole
  /** Permissions granulaires résolues (rôle natif + CustomRole éventuel). */
  permissions: string[]
  /** Établissement d'affectation du membre (null = aucune affectation). */
  assignedBranchId: string | null
  /** Périmètre de visibilité des données d'établissement. */
  scope: BranchScope
  /** branches:view — consultation des établissements. */
  canView: boolean
  /** branches:create — création d'un établissement. */
  canCreate: boolean
  /** branches:update — modification, activation/désactivation, responsable. */
  canUpdate: boolean
  /** branches:delete — suppression d'un établissement vide. */
  canDelete: boolean
  /** team:assign — affectation des collaborateurs à un établissement. */
  canAssignStaff: boolean
}

interface MembershipSource {
  role: MemberRole
  branchId: string | null
  customPermissions: string[] | null
}

/** Construit le contexte d'accès depuis un membership résolu. */
export function buildBranchAccess(membership: MembershipSource): BranchAccessContext {
  const permissions = resolveGranularPermissions({
    role: membership.role,
    customPermissions: membership.customPermissions,
  })
  const seesAll =
    hasGranularPermission(permissions, "branches:*") || membership.branchId === null
  return {
    role: membership.role,
    permissions,
    assignedBranchId: membership.branchId,
    scope: seesAll ? { kind: "ALL" } : { kind: "BRANCH", branchId: membership.branchId! },
    canView: hasGranularPermission(permissions, "branches:view"),
    canCreate: hasGranularPermission(permissions, "branches:create"),
    canUpdate: hasGranularPermission(permissions, "branches:update"),
    canDelete: hasGranularPermission(permissions, "branches:delete"),
    canAssignStaff: hasGranularPermission(permissions, "team:assign"),
  }
}

/** Le membre actif est-il rattaché à un CustomRole ? (permissions JSON) */
function customRolePermissionsOf(customRole: { permissions: string } | null): string[] | null {
  return customRole ? parseCustomRolePermissions(customRole.permissions) : null
}

/**
 * Contexte d'accès multi-établissements pour les pages serveur.
 * Retourne null si le membre est absent ou inactif (les gardes de page
 * requireBusinessMembership / getActiveWorkspace restent la première barrière).
 */
export async function getBranchAccessContext(
  organizationId: string,
  userId?: string
): Promise<BranchAccessContext | null> {
  const resolvedUserId = userId ?? (await getCurrentUser())?.id
  if (!resolvedUserId) return null

  const membership = await prisma.organizationMember.findUnique({
    where: { userId_organizationId: { userId: resolvedUserId, organizationId } },
    select: {
      role: true,
      branchId: true,
      isActive: true,
      customRole: { select: { permissions: true } },
    },
  })
  if (!membership || !membership.isActive || !isMemberRole(membership.role)) return null

  return buildBranchAccess({
    role: membership.role,
    branchId: membership.branchId,
    customPermissions: customRolePermissionsOf(membership.customRole),
  })
}

export type BranchActionAuthorization =
  | { ok: true; user: CurrentUser; role: MemberRole; access: BranchAccessContext }
  | { ok: false; error: string }

/**
 * Miroir de authorizeAction pour les server actions d'établissements :
 * session, e-mail vérifié, compte actif, appartenance active, organisation
 * active, puis permission(s) granulaire(s) — toutes requises si tableau.
 */
export async function authorizeBranchAction(
  organizationId: string,
  required: string | string[]
): Promise<BranchActionAuthorization> {
  const user = await getCurrentUser()
  if (!user) {
    return { ok: false, error: "Session expirée ou absente. Veuillez vous reconnecter." }
  }
  if (!user.emailVerified) {
    return { ok: false, error: "Veuillez vérifier votre adresse e-mail avant de continuer." }
  }
  if (user.status !== "ACTIVE") {
    return { ok: false, error: "Votre compte est actuellement suspendu. Contactez le support OVYXORA." }
  }

  const membership = await prisma.organizationMember.findUnique({
    where: { userId_organizationId: { userId: user.id, organizationId } },
    include: { organization: { select: { status: true } }, customRole: { select: { permissions: true } } },
  })
  if (!membership || !membership.isActive) {
    return { ok: false, error: "Vous n'êtes pas membre actif de cette organisation." }
  }
  if (membership.organization.status !== "ACTIVE") {
    return { ok: false, error: "Cet espace organisation est actuellement suspendu. Contactez le support OVYXORA." }
  }
  if (!isMemberRole(membership.role)) {
    return { ok: false, error: "Rôle de membre invalide. Contactez le propriétaire de l'organisation." }
  }

  const access = buildBranchAccess({
    role: membership.role,
    branchId: membership.branchId,
    customPermissions: customRolePermissionsOf(membership.customRole),
  })

  if (!hasGranularPermission(access.permissions, required)) {
    const label = Array.isArray(required) ? required.join(" + ") : required
    return {
      ok: false,
      error: `Action refusée : votre rôle ne couvre pas la permission « ${label} » (RBAC granulaire).`,
    }
  }

  return { ok: true, user, role: membership.role, access }
}
