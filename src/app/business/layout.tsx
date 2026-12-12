import type { ReactNode } from "react"
import { redirect } from "next/navigation"
import { requireUser } from "@/lib/session"
import { isMemberRole, isModuleType, parseJsonArray } from "@/lib/rbac-core"
import { getBranchAccessContext } from "@/lib/branch-scope"
import { getActiveWorkspace } from "@/lib/workspace-context"
import { prisma } from "@/lib/prisma"
import { BusinessShell } from "@/components/business/business-shell"

/**
 * ===========================================================================
 * OVYXORA — Coquille de l'espace Business
 * ---------------------------------------------------------------------------
 * Charge le contexte d'adhésions, résout l'organisation active (cookie ou
 * première adhésion) et fournit au shell client les données d'affichage.
 * Les vérifications fines par page utilisent getActiveWorkspace() + les
 * permissions RBAC.
 * ===========================================================================
 */

export default async function BusinessLayout({ children }: { children: ReactNode }) {
  const user = await requireUser("/business")

  const memberships = await prisma.organizationMember.findMany({
    where: { userId: user.id, isActive: true },
    include: { organization: true },
    orderBy: { joinedAt: "asc" },
  })

  if (memberships.length === 0) {
    redirect("/onboarding")
  }

  const workspace = await getActiveWorkspace({ redirectTo: "/business" })

  if (!isMemberRole(workspace.role)) {
    redirect("/onboarding")
  }

  // Étape 3 (multi-établissements) : l'entrée « Établissements » n'apparaît que
  // si le rôle du membre couvre « branches:view » (RBAC granulaire).
  const branchAccess = await getBranchAccessContext(workspace.organization.id, user.id)

  return (
    <BusinessShell
      user={{ name: user.name, email: user.email, avatarUrl: user.avatarUrl }}
      activeOrganization={{
        id: workspace.organization.id,
        name: workspace.organization.name,
        plan: workspace.organization.plan,
        activeModules: parseJsonArray(workspace.organization.activeModules).filter(isModuleType),
      }}
      role={workspace.role}
      isOwner={workspace.isOwner}
      canViewBranches={branchAccess?.canView ?? false}
      organizations={memberships.map((membership) => ({
        id: membership.organization.id,
        name: membership.organization.name,
      }))}
    >
      {children}
    </BusinessShell>
  )
}
