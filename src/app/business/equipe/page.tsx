import { prisma } from "@/lib/prisma"
import { getActiveWorkspace } from "@/lib/workspace-context"
import { requireBusinessMembership } from "@/lib/session"
import { canAssignRole, MEMBER_ROLE_LABELS, type MemberRole } from "@/lib/rbac-core"
import { EquipeView } from "@/app/business/equipe/equipe-client"

/**
 * ===========================================================================
 * OVYXORA — Page Équipe (LOT 3)
 * ---------------------------------------------------------------------------
 * Annuaire des membres actifs, invitations en attente et gestion des rôles.
 * La consultation est ouverte à tous les membres actifs ; les actions
 * (invitation, changement de rôle, révocation) exigent `manage_team`.
 * ===========================================================================
 */

export const metadata = { title: "Équipe" }

export default async function EquipePage() {
  const workspace = await getActiveWorkspace({ redirectTo: "/business/equipe" })
  const guard = await requireBusinessMembership(workspace.organization.id)

  const organizationId = workspace.organization.id

  const [members, invitations] = await Promise.all([
    prisma.organizationMember.findMany({
      where: { organizationId, isActive: true },
      include: { user: { select: { name: true, email: true, avatarUrl: true } } },
      orderBy: { joinedAt: "asc" },
    }),
    prisma.invitation.findMany({
      where: { organizationId, accepted: false, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: "desc" },
    }),
  ])

  const canManage = guard.membership.role === "OWNER" || guard.membership.role === "ADMIN"

  const assignableRoles = canManage
    ? (Object.keys(MEMBER_ROLE_LABELS) as MemberRole[]).filter((role) =>
        canAssignRole(guard.membership.role, role)
      )
    : []

  return (
    <EquipeView
      organizationId={organizationId}
      organizationName={workspace.organization.name}
      currentUserId={guard.user.id}
      canManage={canManage}
      assignableRoles={assignableRoles}
      members={members.map((member) => ({
        id: member.id,
        userId: member.userId,
        role: member.role,
        jobTitle: member.jobTitle,
        joinedAt: member.joinedAt.toISOString(),
        name: member.user.name,
        email: member.user.email,
        avatarUrl: member.user.avatarUrl,
      }))}
      invitations={invitations.map((invitation) => ({
        id: invitation.id,
        email: invitation.email,
        role: invitation.role,
        expiresAt: invitation.expiresAt.toISOString(),
      }))}
    />
  )
}
