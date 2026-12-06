"use server"

import { revalidatePath } from "next/cache"
import { prisma } from "@/lib/prisma"
import { authorizeAction, getAppUrl } from "@/lib/session"
import { canAssignRole, MEMBER_ROLE_LABELS, type MemberRole } from "@/lib/rbac-core"
import { AUDIT_ACTIONS, logAudit } from "@/lib/security/audit"
import { generateSecureToken } from "@/lib/security/auth"
import {
  inviteSchema,
  memberRoleUpdateSchema,
  memberRevokeSchema,
  invitationCancelSchema,
} from "@/lib/validations"
import { sendInvitationEmail } from "@/lib/mail"
import type { AuthActionState, InvitationPreview } from "@/lib/actions/types"

/**
 * ===========================================================================
 * OVYXORA — Server Actions de gestion d'équipe (LOT 3)
 * ---------------------------------------------------------------------------
 * Invitations par e-mail avec lien d'acceptation, ajout direct des comptes
 * Business vérifiés, modification des rôles sous contrainte canAssignRole,
 * révocation de membres et annulation des invitations en attente.
 * Toutes les actions sont protégées par la permission `manage_team`.
 * ===========================================================================
 */

/** Durée de validité d'une invitation avant expiration. */
const INVITATION_TTL_DAYS = 7

function firstZodError(error: { issues: Array<{ message: string }> }): string {
  return error.issues[0]?.message ?? "Les informations transmises sont incomplètes."
}

// ---------------------------------------------------------------------------
// Aperçu d'invitation (page d'inscription via lien d'acceptation)
// ---------------------------------------------------------------------------

/**
 * Charge les informations publiques d'une invitation (nom d'organisation,
 * rôle, e-mail cible) pour pré-remplir le formulaire d'inscription.
 * Renvoie null si le lien est invalide, expiré ou déjà accepté.
 */
export async function getInvitationPreview(token: string): Promise<InvitationPreview | null> {
  const clean = token.trim()
  if (!clean) return null

  const invitation = await prisma.invitation.findUnique({
    where: { token: clean },
    include: { organization: { select: { name: true } } },
  })

  if (!invitation || invitation.accepted || invitation.expiresAt <= new Date()) {
    return null
  }

  const role = invitation.role as MemberRole
  return {
    token: clean,
    organizationName: invitation.organization.name,
    roleLabel: MEMBER_ROLE_LABELS[role] ?? invitation.role,
    email: invitation.email,
  }
}

// ---------------------------------------------------------------------------
// 1. Invitation d'un membre
// ---------------------------------------------------------------------------

export async function inviteMemberAction(
  _prevState: AuthActionState,
  formData: FormData
): Promise<AuthActionState> {
  const parsed = inviteSchema.safeParse({
    organizationId: formData.get("organizationId"),
    email: formData.get("email"),
    role: formData.get("role"),
    jobTitle: formData.get("jobTitle") ?? "",
  })
  if (!parsed.success) {
    return { error: firstZodError(parsed.error) }
  }

  const auth = await authorizeAction(parsed.data.organizationId, { permission: "manage_team" })
  if (!auth.ok) {
    return { error: auth.error }
  }

  const targetRole = parsed.data.role
  if (!canAssignRole(auth.role, targetRole)) {
    return {
      error:
        "Votre rôle ne permet pas d'attribuer ce niveau de responsabilité (Propriétaire et Administrateur uniquement).",
    }
  }

  const email = parsed.data.email
  const organizationId = auth.organization.id
  const jobTitle = parsed.data.jobTitle && parsed.data.jobTitle.length > 0 ? parsed.data.jobTitle : null

  // Cas 1 — compte Business vérifié existant : ajout direct à l'équipe.
  const existingUser = await prisma.user.findUnique({
    where: { email },
    select: { id: true, name: true, emailVerified: true, globalRole: true },
  })

  if (existingUser && existingUser.emailVerified && existingUser.globalRole === "BUSINESS_USER") {
    const membership = await prisma.organizationMember.findUnique({
      where: { userId_organizationId: { userId: existingUser.id, organizationId } },
    })
    if (membership?.isActive) {
      return { error: "Cette personne fait déjà partie de votre équipe active." }
    }

    await prisma.organizationMember.upsert({
      where: { userId_organizationId: { userId: existingUser.id, organizationId } },
      update: { isActive: true, role: targetRole, jobTitle, invitedBy: auth.user.id },
      create: {
        userId: existingUser.id,
        organizationId,
        role: targetRole,
        jobTitle,
        invitedBy: auth.user.id,
      },
    })

    await prisma.notification.create({
      data: {
        userId: existingUser.id,
        organizationId,
        title: `Nouvelle équipe : ${auth.organization.name}`,
        message: `Vous avez été ajouté(e) à ${auth.organization.name} en tant que ${MEMBER_ROLE_LABELS[targetRole]}.`,
        type: "SUCCESS",
        actionUrl: "/business/dashboard",
      },
    })

    await logAudit({
      userId: auth.user.id,
      organizationId,
      action: AUDIT_ACTIONS.TEAM_MEMBER_JOINED,
      entityType: "OrganizationMember",
      entityId: existingUser.id,
      details: { email, role: targetRole, mode: "direct" },
    })

    revalidatePath("/business/equipe")
    revalidatePath("/business/dashboard")
    return {
      success: `${existingUser.name} possède déjà un compte OVYXORA : il/elle a été ajouté(e) directement à l'équipe en tant que ${MEMBER_ROLE_LABELS[targetRole]}.`,
    }
  }

  if (existingUser && !existingUser.emailVerified) {
    return {
      error:
        "Un compte non vérifié existe déjà avec cette adresse. Demandez à cette personne de finaliser la vérification de son e-mail, puis réessayez.",
    }
  }

  if (existingUser && existingUser.globalRole !== "BUSINESS_USER") {
    return {
      error:
        "Cette adresse est liée à un compte Candidat / Client (OVYXORA Connect) et ne peut pas rejoindre un espace Business.",
    }
  }

  // Cas 2 — invitation par e-mail avec lien d'acceptation.
  const pending = await prisma.invitation.findFirst({
    where: { organizationId, email, accepted: false, expiresAt: { gt: new Date() } },
    select: { id: true },
  })
  if (pending) {
    return { error: "Une invitation est déjà en attente pour cette adresse e-mail." }
  }

  const token = generateSecureToken()
  const expiresAt = new Date(Date.now() + INVITATION_TTL_DAYS * 24 * 3600 * 1000)

  await prisma.invitation.create({
    data: { email, organizationId, role: targetRole, token, expiresAt, invitedBy: auth.user.id },
  })

  const appUrl = await getAppUrl()
  const inviteLink = `${appUrl}/register?invite=${token}`
  const delivery = await sendInvitationEmail(email, auth.organization.name, targetRole, inviteLink)

  await logAudit({
    userId: auth.user.id,
    organizationId,
    action: AUDIT_ACTIONS.TEAM_MEMBER_INVITED,
    entityType: "Invitation",
    details: { email, role: targetRole, jobTitle, mailStatus: delivery.status },
  })

  revalidatePath("/business/equipe")

  return {
    success:
      delivery.delivered
        ? `Invitation envoyée à ${email} — le lien reste valable ${INVITATION_TTL_DAYS} jours.`
        : `Invitation créée pour ${email}. L'e-mail n'a pas pu être remis (SMTP non configuré) : le lien reste valable ${INVITATION_TTL_DAYS} jours et l'invitation apparaît ci-dessous.`,
  }
}

// ---------------------------------------------------------------------------
// 2. Modification du rôle d'un membre
// ---------------------------------------------------------------------------

export async function updateMemberRoleAction(
  _prevState: AuthActionState,
  formData: FormData
): Promise<AuthActionState> {
  const parsed = memberRoleUpdateSchema.safeParse({
    organizationId: formData.get("organizationId"),
    memberId: formData.get("memberId"),
    role: formData.get("role"),
  })
  if (!parsed.success) {
    return { error: firstZodError(parsed.error) }
  }

  const auth = await authorizeAction(parsed.data.organizationId, { permission: "manage_team" })
  if (!auth.ok) {
    return { error: auth.error }
  }

  const target = await prisma.organizationMember.findUnique({
    where: { id: parsed.data.memberId },
    include: { user: { select: { name: true, email: true } } },
  })
  if (!target || target.organizationId !== parsed.data.organizationId || !target.isActive) {
    return { error: "Ce membre est introuvable ou déjà désactivé dans votre organisation." }
  }

  const newRole = parsed.data.role
  if (!canAssignRole(auth.role, newRole)) {
    return { error: "Votre rôle ne permet pas d'attribuer ce niveau de responsabilité." }
  }
  if (target.userId === auth.user.id) {
    return { error: "Vous ne pouvez pas modifier votre propre rôle." }
  }
  if (target.role === "OWNER" && auth.role !== "OWNER") {
    return { error: "Seul le propriétaire peut modifier le rôle d'un autre propriétaire." }
  }
  if (target.role === "OWNER" && newRole !== "OWNER") {
    const owners = await prisma.organizationMember.count({
      where: { organizationId: parsed.data.organizationId, role: "OWNER", isActive: true },
    })
    if (owners <= 1) {
      return { error: "Impossible de rétrograder le dernier propriétaire de l'organisation." }
    }
  }

  await prisma.organizationMember.update({
    where: { id: target.id },
    data: { role: newRole },
  })

  await logAudit({
    userId: auth.user.id,
    organizationId: auth.organization.id,
    action: AUDIT_ACTIONS.TEAM_MEMBER_ROLE_UPDATED,
    entityType: "OrganizationMember",
    entityId: target.id,
    details: { email: target.user.email, from: target.role, to: newRole },
  })

  revalidatePath("/business/equipe")
  revalidatePath("/business/dashboard")

  return {
    success: `Rôle de ${target.user.name} mis à jour : ${MEMBER_ROLE_LABELS[newRole]}.`,
  }
}

// ---------------------------------------------------------------------------
// 3. Révocation d'un membre
// ---------------------------------------------------------------------------

export async function revokeMemberAction(
  _prevState: AuthActionState,
  formData: FormData
): Promise<AuthActionState> {
  const parsed = memberRevokeSchema.safeParse({
    organizationId: formData.get("organizationId"),
    memberId: formData.get("memberId"),
  })
  if (!parsed.success) {
    return { error: firstZodError(parsed.error) }
  }

  const auth = await authorizeAction(parsed.data.organizationId, { permission: "manage_team" })
  if (!auth.ok) {
    return { error: auth.error }
  }

  const target = await prisma.organizationMember.findUnique({
    where: { id: parsed.data.memberId },
    include: { user: { select: { name: true, email: true } } },
  })
  if (!target || target.organizationId !== parsed.data.organizationId || !target.isActive) {
    return { error: "Ce membre est introuvable ou déjà désactivé." }
  }
  if (target.userId === auth.user.id) {
    return { error: "Vous ne pouvez pas révoquer votre propre accès." }
  }
  if (target.role === "OWNER" && auth.role !== "OWNER") {
    return { error: "Seul le propriétaire peut révoquer un autre propriétaire." }
  }
  if (target.role === "OWNER") {
    const owners = await prisma.organizationMember.count({
      where: { organizationId: parsed.data.organizationId, role: "OWNER", isActive: true },
    })
    if (owners <= 1) {
      return { error: "Impossible de retirer le dernier propriétaire de l'organisation." }
    }
  }

  await prisma.organizationMember.update({
    where: { id: target.id },
    data: { isActive: false },
  })

  await logAudit({
    userId: auth.user.id,
    organizationId: auth.organization.id,
    action: AUDIT_ACTIONS.TEAM_MEMBER_REVOKED,
    entityType: "OrganizationMember",
    entityId: target.id,
    details: { email: target.user.email, previousRole: target.role },
  })

  revalidatePath("/business/equipe")

  return {
    success: `L'accès de ${target.user.name} à ${auth.organization.name} a été révoqué.`,
  }
}

// ---------------------------------------------------------------------------
// 4. Annulation d'une invitation en attente
// ---------------------------------------------------------------------------

export async function cancelInvitationAction(
  _prevState: AuthActionState,
  formData: FormData
): Promise<AuthActionState> {
  const parsed = invitationCancelSchema.safeParse({
    organizationId: formData.get("organizationId"),
    invitationId: formData.get("invitationId"),
  })
  if (!parsed.success) {
    return { error: firstZodError(parsed.error) }
  }

  const auth = await authorizeAction(parsed.data.organizationId, { permission: "manage_team" })
  if (!auth.ok) {
    return { error: auth.error }
  }

  const invitation = await prisma.invitation.findUnique({
    where: { id: parsed.data.invitationId },
  })
  if (!invitation || invitation.organizationId !== parsed.data.organizationId || invitation.accepted) {
    return { error: "Cette invitation est introuvable ou déjà acceptée." }
  }

  await prisma.invitation.delete({ where: { id: invitation.id } })

  await logAudit({
    userId: auth.user.id,
    organizationId: auth.organization.id,
    action: AUDIT_ACTIONS.TEAM_MEMBER_REVOKED,
    entityType: "Invitation",
    entityId: invitation.id,
    details: { email: invitation.email, role: invitation.role, cancelled: true },
  })

  revalidatePath("/business/equipe")

  return { success: `L'invitation destinée à ${invitation.email} a été annulée.` }
}
