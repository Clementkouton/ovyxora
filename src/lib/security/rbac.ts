import type { NextRequest } from "next/server"
import type { Organization } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { getSessionUser, type SessionUser } from "@/lib/security/auth"
import {
  organizationHasModuleData,
  hasPermission,
  isMemberRole,
  type MemberRole,
  type ModuleType,
  type Permission,
} from "@/lib/rbac-core"

/**
 * ===========================================================================
 * OVYXORA — Contrôle d'accès RBAC côté serveur (route handlers)
 * ---------------------------------------------------------------------------
 * Réexporte tout le cœur pur et ajoute le helper serveur `authorizeRequest`
 * qui vérifie : session valide, appartenance à l'organisation, permission du
 * rôle et activation du module dans organization.activeModules.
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
  /** Permission(s) requise(s) — au moins une doit être détenue. */
  permission?: Permission | Permission[]
  /** Module devant être activé sur l'organisation. */
  module?: ModuleType
}

export type AuthorizeResult =
  | {
      ok: true
      user: SessionUser
      role: MemberRole
      organization: Organization
    }
  | {
      ok: false
      status: 401 | 403
      error: string
    }

/**
 * Vérifie dans l'ordre :
 *  1. session valide (cookie JWT signé) ;
 *  2. appartenance active à l'organizationId demandé ;
 *  3. permission du rôle selon ROLE_PERMISSIONS ;
 *  4. activation du module dans organization.activeModules.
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

  const membership = await prisma.organizationMember.findUnique({
    where: {
      userId_organizationId: {
        userId: user.id,
        organizationId: options.orgId,
      },
    },
    include: { organization: true },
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

  if (options.permission && !hasPermission(role, options.permission)) {
    return {
      ok: false,
      status: 403,
      error: "Vous ne disposez pas des autorisations nécessaires pour cette action.",
    }
  }

  return {
    ok: true,
    user,
    role,
    organization: membership.organization,
  }
}
