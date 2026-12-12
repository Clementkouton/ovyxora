"use server"

import { revalidatePath } from "next/cache"
import { prisma } from "@/lib/prisma"
import { authorizePlatformAction } from "@/lib/admin-session"
import { hasPlatformCapability } from "@/lib/security/rbac"
import { isPlatformRole } from "@/lib/rbac-core"
import { logAudit } from "@/lib/security/audit"
import { PLATFORM_AUDIT_ACTIONS } from "@/lib/security/rbac"
import { isTicketStatus } from "@/lib/support-labels"

/**
 * ===========================================================================
 * OVYXORA — Server Actions de l'administration plateforme (Étape 2)
 * ---------------------------------------------------------------------------
 * Réservées à l'équipe OVYXORA (SUPER_ADMIN / SUPPORT_ADMIN) : suspension de
 * comptes, rôles plateforme, suspension d'espaces organisations, centre de
 * support. Chaque action :
 *   1. re-vérifie la session staff et la capacité plateforme requise ;
 *   2. journalise l'opération dans AuditLog (actions PLATFORM_* / SUPPORT_*) ;
 *   3. notifie l'utilisateur concerné via Notification.
 * Les échecs d'autorisation sont des tentatives falsifiées : exception levée.
 * ===========================================================================
 */

/** Changement de rôle plateforme (traçabilité dédiée). */
const PLATFORM_ROLE_CHANGED = "PLATFORM_ROLE_CHANGED"
const PLATFORM_ORG_REACTIVATED = "PLATFORM_ORG_REACTIVATED"
const SUPPORT_TICKET_ASSIGNED = "SUPPORT_TICKET_ASSIGNED"

/** Le staff peut-il suspendre / réactiver un compte ? */
function canManageAccounts(platformRole: string): boolean {
  return (
    hasPlatformCapability(platformRole, "platform_users") ||
    hasPlatformCapability(platformRole, "account_recovery")
  )
}

// ---------------------------------------------------------------------------
// 1. Suspension / réactivation d'un compte utilisateur
// ---------------------------------------------------------------------------

export async function setUserStatusAction(formData: FormData): Promise<void> {
  const auth = await authorizePlatformAction()
  if (!auth.ok) {
    throw new Error(auth.error)
  }
  if (!canManageAccounts(auth.actor.platformRole)) {
    throw new Error("Votre rôle plateforme ne couvre pas cette opération.")
  }

  const userId = formData.get("userId")?.toString() ?? ""
  const nextStatus = formData.get("status")?.toString() ?? ""
  if (!userId || (nextStatus !== "ACTIVE" && nextStatus !== "SUSPENDED")) {
    throw new Error("Paramètres invalides.")
  }
  // Auto-protection : jamais se suspendre soi-même.
  if (userId === auth.actor.id) {
    throw new Error("Un administrateur ne peut pas modifier son propre statut.")
  }

  const target = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, name: true, email: true, platformRole: true, status: true },
  })
  if (!target) throw new Error("Utilisateur introuvable.")
  if (target.status === nextStatus) return
  // Un SUPPORT_ADMIN ne peut pas toucher à un compte de l'équipe plateforme.
  if (target.platformRole !== "USER" && auth.actor.platformRole !== "SUPER_ADMIN") {
    throw new Error("Seul le super administrateur peut modifier un compte de l'équipe plateforme.")
  }

  await prisma.user.update({
    where: { id: userId },
    data: { status: nextStatus },
  })

  await logAudit({
    userId: auth.actor.id,
    action: PLATFORM_AUDIT_ACTIONS.PLATFORM_ACCOUNT_STATUS_CHANGED,
    entityType: "User",
    entityId: userId,
    details: {
      previousStatus: target.status,
      newStatus: nextStatus,
      targetEmail: target.email,
    },
  })

  await prisma.notification.create({
    data: {
      userId,
      title: nextStatus === "SUSPENDED" ? "Compte suspendu" : "Compte réactivé",
      message:
        nextStatus === "SUSPENDED"
          ? "Votre compte OVYXORA a été suspendu par l'équipe support. Contactez-nous pour régulariser votre situation."
          : "Bonne nouvelle : votre compte OVYXORA est de nouveau actif. Vous pouvez vous reconnecter.",
      type: nextStatus === "SUSPENDED" ? "ALERT" : "SUCCESS",
      actionUrl: "/login",
    },
  })

  revalidatePath("/admin/users")
}

// ---------------------------------------------------------------------------
// 2. Changement de rôle plateforme (réservé au SUPER_ADMIN)
// ---------------------------------------------------------------------------

export async function setPlatformRoleAction(formData: FormData): Promise<void> {
  const auth = await authorizePlatformAction("platform_users")
  if (!auth.ok) {
    throw new Error(auth.error)
  }

  const userId = formData.get("userId")?.toString() ?? ""
  const nextRole = formData.get("platformRole")?.toString() ?? ""
  if (!userId || !isPlatformRole(nextRole)) {
    throw new Error("Paramètres invalides.")
  }
  if (userId === auth.actor.id) {
    throw new Error("Vous ne pouvez pas modifier votre propre rôle plateforme.")
  }

  const target = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, email: true, platformRole: true },
  })
  if (!target) throw new Error("Utilisateur introuvable.")
  if (target.platformRole === nextRole) return

  await prisma.user.update({
    where: { id: userId },
    data: { platformRole: nextRole },
  })

  await logAudit({
    userId: auth.actor.id,
    action: PLATFORM_ROLE_CHANGED,
    entityType: "User",
    entityId: userId,
    details: {
      previousPlatformRole: target.platformRole,
      newPlatformRole: nextRole,
      targetEmail: target.email,
    },
  })

  await prisma.notification.create({
    data: {
      userId,
      title: "Rôle plateforme mis à jour",
      message: `Votre rôle plateforme OVYXORA est désormais : ${nextRole}.`,
      type: "INFO",
    },
  })

  revalidatePath("/admin/users")
}

// ---------------------------------------------------------------------------
// 3. Suspension / réactivation d'un espace organisation
// ---------------------------------------------------------------------------

export async function setOrganizationStatusAction(formData: FormData): Promise<void> {
  const auth = await authorizePlatformAction("platform_orgs")
  if (!auth.ok) {
    throw new Error(auth.error)
  }

  const organizationId = formData.get("organizationId")?.toString() ?? ""
  const nextStatus = formData.get("status")?.toString() ?? ""
  if (!organizationId || (nextStatus !== "ACTIVE" && nextStatus !== "SUSPENDED")) {
    throw new Error("Paramètres invalides.")
  }

  const organization = await prisma.organization.findUnique({
    where: { id: organizationId },
    select: { id: true, name: true, status: true, ownerId: true },
  })
  if (!organization) throw new Error("Organisation introuvable.")
  if (organization.status === nextStatus) return

  await prisma.organization.update({
    where: { id: organizationId },
    data: { status: nextStatus },
  })

  await logAudit({
    userId: auth.actor.id,
    organizationId,
    action:
      nextStatus === "SUSPENDED"
        ? PLATFORM_AUDIT_ACTIONS.PLATFORM_ORG_SUSPENDED
        : PLATFORM_ORG_REACTIVATED,
    entityType: "Organization",
    entityId: organizationId,
    details: {
      previousStatus: organization.status,
      newStatus: nextStatus,
      organizationName: organization.name,
    },
  })

  await prisma.notification.create({
    data: {
      userId: organization.ownerId,
      organizationId,
      title: nextStatus === "SUSPENDED" ? "Espace organisation suspendu" : "Espace organisation réactivé",
      message:
        nextStatus === "SUSPENDED"
          ? `L'espace « ${organization.name} » a été suspendu par l'équipe OVYXORA. Vos collaborateurs ne peuvent plus y accéder. Contactez le support pour régulariser la situation.`
          : `L'espace « ${organization.name} » est de nouveau actif. L'accès est rétabli pour toute votre équipe.`,
      type: nextStatus === "SUSPENDED" ? "ALERT" : "SUCCESS",
      actionUrl: "/business",
    },
  })

  revalidatePath("/admin/organizations")
  revalidatePath(`/admin/organizations/${organizationId}`)
}

// ---------------------------------------------------------------------------
// 4. Réponse de l'équipe support à un ticket
// ---------------------------------------------------------------------------

export async function replySupportTicketAction(formData: FormData): Promise<void> {
  const auth = await authorizePlatformAction("support_reply")
  if (!auth.ok) {
    throw new Error(auth.error)
  }

  const ticketId = formData.get("ticketId")?.toString() ?? ""
  const content = formData.get("content")?.toString().trim() ?? ""
  const isInternalNote = formData.get("isInternalNote") === "on" || formData.get("isInternalNote") === "true"
  if (!ticketId || content.length < 2) {
    throw new Error("Message vide ou ticket invalide.")
  }

  const ticket = await prisma.supportTicket.findUnique({
    where: { id: ticketId },
    select: { id: true, userId: true, subject: true, status: true },
  })
  if (!ticket) throw new Error("Ticket introuvable.")

  await prisma.ticketMessage.create({
    data: {
      ticketId,
      authorId: auth.actor.id,
      content,
      isInternalNote,
    },
  })

  // Réponse staff : un ticket ouvert passe automatiquement en cours.
  if (ticket.status === "OPEN") {
    await prisma.supportTicket.update({
      where: { id: ticketId },
      data: { status: "IN_PROGRESS" },
    })
  }

  await logAudit({
    userId: auth.actor.id,
    action: PLATFORM_AUDIT_ACTIONS.SUPPORT_TICKET_UPDATED,
    entityType: "SupportTicket",
    entityId: ticketId,
    details: { kind: "reply", isInternalNote, previousStatus: ticket.status },
  })

  // Le client est notifié uniquement des réponses publiques.
  if (!isInternalNote) {
    await prisma.notification.create({
      data: {
        userId: ticket.userId,
        title: "Nouvelle réponse du support",
        message: `Votre ticket « ${ticket.subject} » a reçu une nouvelle réponse de l'équipe OVYXORA.`,
        type: "INFO",
        actionUrl: `/support/${ticketId}`,
      },
    })
  }

  revalidatePath(`/admin/support/${ticketId}`)
  revalidatePath("/admin/support")
}

// ---------------------------------------------------------------------------
// 5. Assignation d'un ticket à un membre de l'équipe
// ---------------------------------------------------------------------------

export async function assignSupportTicketAction(formData: FormData): Promise<void> {
  const auth = await authorizePlatformAction("support_assign")
  if (!auth.ok) {
    throw new Error(auth.error)
  }

  const ticketId = formData.get("ticketId")?.toString() ?? ""
  const assigneeId = formData.get("assigneeId")?.toString() ?? ""
  if (!ticketId) throw new Error("Ticket invalide.")

  const ticket = await prisma.supportTicket.findUnique({
    where: { id: ticketId },
    select: { id: true, assignedToId: true, subject: true },
  })
  if (!ticket) throw new Error("Ticket introuvable.")

  let assigneeLabel = "Aucun (non assigné)"
  let assigneeNotifyId: string | null = null
  if (assigneeId) {
    const assignee = await prisma.user.findUnique({
      where: { id: assigneeId },
      select: { id: true, name: true, platformRole: true, status: true },
    })
    if (!assignee || assignee.platformRole === "USER" || assignee.status !== "ACTIVE") {
      throw new Error("L'assignataire doit être un membre actif de l'équipe plateforme.")
    }
    assigneeLabel = assignee.name
    assigneeNotifyId = assignee.id
  }

  await prisma.supportTicket.update({
    where: { id: ticketId },
    data: { assignedToId: assigneeId || null },
  })

  await logAudit({
    userId: auth.actor.id,
    action: SUPPORT_TICKET_ASSIGNED,
    entityType: "SupportTicket",
    entityId: ticketId,
    details: { previousAssignee: ticket.assignedToId, newAssignee: assigneeId || null },
  })

  if (assigneeNotifyId) {
    await prisma.notification.create({
      data: {
        userId: assigneeNotifyId,
        title: "Ticket assigné",
        message: `Le ticket « ${ticket.subject} » vous a été assigné.`,
        type: "INFO",
        actionUrl: `/admin/support/${ticketId}`,
      },
    })
  }

  revalidatePath(`/admin/support/${ticketId}`)
  revalidatePath("/admin/support")
}

// ---------------------------------------------------------------------------
// 6. Changement de statut d'un ticket
// ---------------------------------------------------------------------------

export async function updateTicketStatusAction(formData: FormData): Promise<void> {
  const auth = await authorizePlatformAction("support_reply")
  if (!auth.ok) {
    throw new Error(auth.error)
  }

  const ticketId = formData.get("ticketId")?.toString() ?? ""
  const nextStatus = formData.get("status")?.toString() ?? ""
  if (!ticketId || !isTicketStatus(nextStatus)) {
    throw new Error("Paramètres invalides.")
  }

  const ticket = await prisma.supportTicket.findUnique({
    where: { id: ticketId },
    select: { id: true, userId: true, subject: true, status: true },
  })
  if (!ticket) throw new Error("Ticket introuvable.")
  if (ticket.status === nextStatus) return

  await prisma.supportTicket.update({
    where: { id: ticketId },
    data: {
      status: nextStatus,
      resolvedAt: nextStatus === "RESOLVED" || nextStatus === "CLOSED" ? new Date() : null,
    },
  })

  await logAudit({
    userId: auth.actor.id,
    action: PLATFORM_AUDIT_ACTIONS.SUPPORT_TICKET_UPDATED,
    entityType: "SupportTicket",
    entityId: ticketId,
    details: { kind: "status", previousStatus: ticket.status, newStatus: nextStatus },
  })

  if (nextStatus === "RESOLVED" || nextStatus === "CLOSED") {
    await prisma.notification.create({
      data: {
        userId: ticket.userId,
        title: nextStatus === "RESOLVED" ? "Ticket résolu" : "Ticket clôturé",
        message: `Votre ticket « ${ticket.subject} » a été ${
          nextStatus === "RESOLVED" ? "marqué comme résolu" : "clôturé"
        } par l'équipe OVYXORA.`,
        type: "SUCCESS",
        actionUrl: `/support/${ticketId}`,
      },
    })
  }

  revalidatePath(`/admin/support/${ticketId}`)
  revalidatePath("/admin/support")
}
