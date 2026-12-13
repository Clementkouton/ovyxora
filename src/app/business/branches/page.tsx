import { redirect } from "next/navigation"
import { prisma } from "@/lib/prisma"
import { getActiveWorkspace } from "@/lib/workspace-context"
import { requireBusinessMembership } from "@/lib/session"
import { BRANCH_MANAGER_ROLE_NAME, getBranchAccessContext } from "@/lib/branch-scope"
import { BranchesView } from "./branches-client"

/**
 * ===========================================================================
 * OVYXORA — Page Établissements (multi-Branch, Étape 3)
 * ---------------------------------------------------------------------------
 * Portefeuille des établissements de l'organisation : cartes récapitulatives
 * (siège, contact, horaires, effectifs, prestations, rendez-vous à venir),
 * création/modification sous permissions « branches:* » et tableau des
 * affectations du personnel sous permission « team:assign ».
 * Un membre rattaché à un établissement (Responsable d'Établissement) ne voit
 * que son périmètre. La consultation est ouverte aux profils « branches:view ».
 * ===========================================================================
 */

export const metadata = { title: "Établissements" }

export default async function BranchesPage() {
  const workspace = await getActiveWorkspace({ redirectTo: "/business/branches" })
  const guard = await requireBusinessMembership(workspace.organization.id)

  const organizationId = workspace.organization.id
  const access = await getBranchAccessContext(organizationId, guard.user.id)
  if (!access?.canView) {
    redirect("/business/dashboard")
  }

  const now = new Date()
  const [branches, members, memberCounts, serviceCounts, upcomingCounts] = await Promise.all([
    prisma.branch.findMany({
      where: { organizationId },
      orderBy: [{ isMain: "desc" }, { name: "asc" }],
    }),
    prisma.organizationMember.findMany({
      where: { organizationId, isActive: true },
      include: {
        user: { select: { name: true, email: true, avatarUrl: true } },
        customRole: { select: { name: true } },
      },
      orderBy: { joinedAt: "asc" },
    }),
    prisma.organizationMember.groupBy({
      by: ["branchId"],
      where: { organizationId, isActive: true, branchId: { not: null } },
      _count: { _all: true },
    }),
    prisma.service.groupBy({
      by: ["branchId"],
      where: { organizationId, branchId: { not: null } },
      _count: { _all: true },
    }),
    prisma.booking.groupBy({
      by: ["branchId"],
      where: {
        organizationId,
        branchId: { not: null },
        startTime: { gte: now },
        status: { in: ["PENDING", "CONFIRMED"] },
      },
      _count: { _all: true },
    }),
  ])

  const memberCountByBranch = new Map(
    memberCounts.filter((row) => row.branchId).map((row) => [row.branchId as string, row._count._all])
  )
  const serviceCountByBranch = new Map(
    serviceCounts.filter((row) => row.branchId).map((row) => [row.branchId as string, row._count._all])
  )
  const upcomingCountByBranch = new Map(
    upcomingCounts.filter((row) => row.branchId).map((row) => [row.branchId as string, row._count._all])
  )

  // Périmètre : un membre affecté à un établissement ne voit que le sien.
  // Constante locale : le narrowing du discriminant survit aux closures TS.
  const scope = access.scope
  const visibleBranches =
    scope.kind === "ALL"
      ? branches
      : branches.filter((branch) => branch.id === scope.branchId)

  // Responsable désigné de chaque établissement (CustomRole système + affectation).
  const managerByBranch = new Map<string, string>()
  for (const member of members) {
    if (
      member.branchId &&
      member.customRole?.name === BRANCH_MANAGER_ROLE_NAME &&
      !managerByBranch.has(member.branchId)
    ) {
      managerByBranch.set(member.branchId, member.user.name)
    }
  }

  const branchItems = visibleBranches.map((branch) => ({
    id: branch.id,
    name: branch.name,
    address: branch.address,
    city: branch.city,
    phone: branch.phone,
    email: branch.email,
    isMain: branch.isMain,
    isActive: branch.isActive,
    openingHours: branch.openingHours,
    memberCount: memberCountByBranch.get(branch.id) ?? 0,
    serviceCount: serviceCountByBranch.get(branch.id) ?? 0,
    upcomingCount: upcomingCountByBranch.get(branch.id) ?? 0,
    managerName: managerByBranch.get(branch.id) ?? null,
  }))

  // Tableau des affectations : périmètre global = toute l'équipe ;
  // périmètre établissement = l'équipe locale + les candidats non affectés.
  const assignmentMembers =
    scope.kind === "ALL"
      ? members
      : members.filter(
          (member) => member.branchId === null || member.branchId === scope.branchId
        )

  return (
    <BranchesView
      organizationId={organizationId}
      organizationName={workspace.organization.name}
      currency={workspace.organization.currency}
      currentUserId={guard.user.id}
      scopeKind={access.scope.kind}
      canCreate={access.canCreate}
      canUpdate={access.canUpdate}
      canDelete={access.canDelete}
      canAssignStaff={access.canAssignStaff}
      branches={branchItems}
      members={assignmentMembers.map((member) => ({
        id: member.id,
        name: member.user.name,
        email: member.user.email,
        avatarUrl: member.user.avatarUrl,
        role: member.role,
        customRoleName: member.customRole?.name ?? null,
        branchId: member.branchId,
        isOwner: member.role === "OWNER",
      }))}
    />
  )
}
