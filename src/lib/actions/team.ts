"use server"

import { cookies, headers } from "next/headers"
import { redirect } from "next/navigation"
import { revalidatePath } from "next/cache"
import { prisma } from "@/lib/prisma"
import { getCurrentUser, getAppUrl } from "@/lib/session"
import { AUDIT_ACTIONS, logAudit } from "@/lib/security/audit"
import { canAssignRole, isMemberRole, type MemberRole } from "@/lib/rbac-core"
import { sendInvitationEmail } from "@/lib/mail"
import { generateSecureToken } from "@/lib/security/auth"
import { inviteSchema, memberRevokeSchema, memberRoleUpdateSchema } from "@/lib/validations"
import { ACTIVE_ORG_COOKIE } from "@/lib/workspace-context"
import { firstFormError, type FormState } from "@/lib/actions/types"

/**
 * ===========================================================================
 * OVYXORA — Server Actions Équipe (LOT 3)
 * ---------------------------------------------------------------------------
 * Invitation d'un collaborateur par e-mail (jeton valable 7 jours), acceptation
 * via la page publique /join, changement de rôle et révocation d'accès.
 * Toutes les entrées sont validées par Zod et journalisées dans AuditLog.
 * ===========================================================================
 */

async function getClientIp(): Promise<string> {
  try {
    const headerList = await headers()
    const forwarded = headerList.get("x-forwarded-for")
    if (forwarded) return forwarded.split(",")[0]?.trim() || "unknown"
    return headerList.get("x-real-ip")?.trim() || "unknown"
  } catch {
    return "unknown"
  }
}

/** Vérifie que l'utilisateur courant peut gérer l'équipe de l'organisation. */
async function requireTeamManager(organizationId: string) {
  const user = await getCurrentUser()
  if (!user) {
    return { error: "Session expirée ou absente. Veuillez vous reconnecter." as const }
  }
  if (!user.emailVerified) {
    return { error: "Veuillez vérifier votre adresse e-mail avant de continuer." as const }
  }
  const membership = await prisma.organizationMember.findUnique({
    where: { userId_organizationId: { userId: user.id, organizationId } },
    include: { organization: { select: { id: true, name: true, ownerId: true } } },
  })
  if (!membership || !membership.isActive || !isMemberRole(membership.role)) {
    return { error: "Vous n'êtes pas membre actif de cette organisation." as const }
  }
  const role: MemberRole = membership.role
  if (!canAssignRole(role, "STAFF")) {
    return { error: "Seuls le propriétaire et l'administrateur gèrent l'équipe." as const }
  }
  return { user, membership: { ...membership, role } }
}

// ---------------------------------------------------------------------------
// 1. Invitation d'un membre (e-mail + jeton)
// ---------------------------------------------------------------------------

export async function inviteMemberAction(
  _prevState: FormState,
  formData: FormData
): Promise<FormState> {
  const parsed = inviteSchema.safeParse({
    organizationId: formData.get("organizationId"),
    email: formData.get("email"),
    role: formData.get("role"),
    jobTitle: formData.get("jobTitle") ?? "",
  })
  if (!parsed.success) {
    return { error: firstFormError(parsed.error) }
  }
  const { organizationId, email, role, jobTitle } = parsed.data

  const guard = await requireTeamManager(organizationId)
  if ("error" in guard) {
    return { error: guard.error }
  }
  if (!canAssignRole(guard.membership.role, role as MemberRole)) {
    return { error: "Vous ne pouvez pas attribuer un rôle supérieur ou égal au vôtre." }
  }
  if (email === guard.user.email) {
    return { error: "Cette adresse e-mail est déjà membre de l'organisation (vous)." }
  }

  const [existingUser, pendingInvitation] = await Promise.all([
    prisma.user.findUnique({ where: { email }, select: { id: true, globalRole: true } }),
    prisma.invitation.findFirst({
      where: { organizationId, email, accepted: false, expiresAt: { gt: new Date() } },
      select: { id: true, token: true },
    }),
  ])
  if (existingUser) {
    const existingMember = await prisma.organizationMember.findUnique({
      where: { userId_organizationId: { userId: existingUser.id, organizationId } },
    })
    if (existingMember) {
      return { error: "Un membre actif possède déjà cette adresse e-mail dans l'organisation." }
    }
  }

  const appUrl = await getAppUrl()
  let token = pendingInvitation?.token ?? generateSecureToken()
  if (pendingInvitation) {
    await prisma.invitation.update({
      where: { id: pendingInvitation.id },
      data: { role, expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) },
    })
  } else {
    await prisma.invitation.create({
      data: {
        email,
        organizationId,
        role,
        token,
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        invitedBy: guard.user.id,
      },
    })
  }

  const inviteLink = `${appUrl}/join?token=${token}`
  await sendInvitationEmail(email, guard.membership.organization.name, role, inviteLink)
  await logAudit({
    organizationId,
    userId: guard.user.id,
    action: AUDIT_ACTIONS.TEAM_MEMBER_INVITED,
    entityType: "Invitation",
    details: { email, role, jobTitle: jobTitle || null },
    ipAddress: await getClientIp(),
  })

  revalidatePath("/business/equipe")
  return { success: `Invitation envoyée à ${email} (rôle : ${role}). Lien d'acceptation valable 7 jours.` }
}

// ---------------------------------------------------------------------------
// 2. Changement de rôle d'un membre
// ---------------------------------------------------------------------------

export async function updateMemberRoleAction(
  _prevState: FormState,
  formData: FormData
): Promise<FormState> {
  const parsed = memberRoleUpdateSchema.safeParse({
    organizationId: formData.get("organizationId"),
    memberId: formData.get("memberId"),
    role: formData.get("role"),
  })
  if (!parsed.success) {
    return { error: firstFormError(parsed.error) }
  }
  const { organizationId, memberId, role } = parsed.data

  const guard = await requireTeamManager(organizationId)
  if ("error" in guard) {
    return { error: guard.error }
  }
  if (!canAssignRole(guard.membership.role, role as MemberRole)) {
    return { error: "Vous ne pouvez pas attribuer ce rôle (niveau supérieur au vôtre)." }
  }

  const target = await prisma.organizationMember.findUnique({
    where: { id: memberId },
    include: { user: { select: { name: true, email: true } } },
  })
  if (!target || target.organizationId !== organizationId || !target.isActive) {
    return { error: "Membre introuvable ou déjà désactivé." }
  }
  if (!isMemberRole(target.role) || !canAssignRole(guard.membership.role, target.role)) {
    return { error: "Vous ne pouvez pas modifier un membre dont le rôle est supérieur au vôtre." }
  }
  if (target.role === "OWNER" && role !== "OWNER") {
    const ownerCount = await prisma.organizationMember.count({
      where: { organizationId, role: "OWNER", isActive: true },
    })
    if (ownerCount <= 1) {
      return { error: "Impossible de rétrograder le dernier propriétaire de l'organisation." }
    }
  }
  if (target.userId === guard.user.id && role !== "OWNER" && guard.membership.role === "OWNER") {
    return { error: "Vous ne pouvez pas rétrograder votre propre rôle de propriétaire." }
  }

  await prisma.organizationMember.update({
    where: { id: memberId },
    data: { role },
  })
  await logAudit({
    organizationId,
    userId: guard.user.id,
    action: AUDIT_ACTIONS.TEAM_MEMBER_ROLE_UPDATED,
    entityType: "OrganizationMember",
    entityId: memberId,
    details: { from: target.role, to: role, member: target.user.email },
    ipAddress: await getClientIp(),
  })

  revalidatePath("/business/equipe")
  return { success: `Rôle de ${target.user.name} mis à jour.` }
}

// ---------------------------------------------------------------------------
// 3. Révocation d'accès (désactivation sans perte d'historique)
// ---------------------------------------------------------------------------

export async function revokeMemberAction(
  _prevState: FormState,
  formData: FormData
): Promise<FormState> {
  const parsed = memberRevokeSchema.safeParse({
    organizationId: formData.get("organizationId"),
    memberId: formData.get("memberId"),
  })
  if (!parsed.success) {
    return { error: firstFormError(parsed.error) }
  }
  const { organizationId, memberId } = parsed.data

  const guard = await requireTeamManager(organizationId)
  if ("error" in guard) {
    return { error: guard.error }
  }

  const target = await prisma.organizationMember.findUnique({
    where: { id: memberId },
    include: { user: { select: { name: true, email: true } } },
  })
  if (!target || target.organizationId !== organizationId) {
    return { error: "Membre introuvable dans cette organisation." }
  }
  if (target.userId === guard.user.id) {
    return { error: "Vous ne pouvez pas révoquer votre propre accès." }
  }
  if (!isMemberRole(target.role) || !canAssignRole(guard.membership.role, target.role)) {
    return { error: "Vous ne pouvez pas révoquer un membre dont le rôle est supérieur au vôtre." }
  }

  await prisma.organizationMember.update({
    where: { id: memberId },
    data: { isActive: false },
  })
  await logAudit({
    organizationId,
    userId: guard.user.id,
    action: AUDIT_ACTIONS.TEAM_MEMBER_REVOKED,
    entityType: "OrganizationMember",
    entityId: memberId,
    details: { member: target.user.email, formerRole: target.role },
    ipAddress: await getClientIp(),
  })

  revalidatePath("/business/equipe")
  return { success: `Accès de ${target.user.name} révoqué. L'historique est conservé.` }
}

// ---------------------------------------------------------------------------
// 4. Acceptation d'une invitation (page publique /join)
// ---------------------------------------------------------------------------

export async function acceptInvitationAction(token: string): Promise<{ error?: string }> {
  const user = await getCurrentUser()
  if (!user) {
    return { error: "Session expirée ou absente. Veuillez vous reconnecter." }
  }
  if (!user.emailVerified) {
    return { error: "Vérifiez d'abord votre adresse e-mail depuis le lien de connexion." }
  }

  const invitation = await prisma.invitation.findUnique({
    where: { token },
    include: { organization: { select: { id: true, name: true } } },
  })
  if (!invitation || invitation.accepted) {
    return { error: "Cette invitation est invalide ou a déjà été utilisée." }
  }
  if (invitation.expiresAt.getTime() < Date.now()) {
    return { error: "Cette invitation a expiré (valable 7 jours). Demandez une nouvelle invitation." }
  }
  if (invitation.email !== user.email) {
    return { error: `Cette invitation est personnelle : connectez-vous avec l'adresse ${invitation.email}.` }
  }

  const existing = await prisma.organizationMember.findUnique({
    where: { userId_organizationId: { userId: user.id, organizationId: invitation.organizationId } },
  })
  if (existing) {
    await prisma.organizationMember.update({
      where: { id: existing.id },
      data: { isActive: true, role: invitation.role },
    })
  } else {
    await prisma.organizationMember.create({
      data: {
        userId: user.id,
        organizationId: invitation.organizationId,
        role: invitation.role,
        isActive: true,
        invitedBy: invitation.invitedBy,
        jobTitle: null,
      },
    })
  }
  await prisma.invitation.update({
    where: { id: invitation.id },
    data: { accepted: true },
  })
  if (user.globalRole !== "BUSINESS_USER") {
    await prisma.user.update({
      where: { id: user.id },
      data: { globalRole: "BUSINESS_USER" },
    })
  }
  await logAudit({
    organizationId: invitation.organizationId,
    userId: user.id,
    action: AUDIT_ACTIONS.TEAM_MEMBER_JOINED,
    entityType: "OrganizationMember",
    details: { email: user.email, role: invitation.role },
  })

  const cookieStore = await cookies()
  cookieStore.set({
    name: ACTIVE_ORG_COOKIE,
    value: invitation.organizationId,
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  })

  revalidatePath("/business/equipe")
  redirect("/business/dashboard")
}
