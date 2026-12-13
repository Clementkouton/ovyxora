"use server"

import { revalidatePath } from "next/cache"
import { prisma } from "@/lib/prisma"
import { authorizeBranchAction, BRANCH_MANAGER_ROLE_NAME } from "@/lib/branch-scope"
import { serializeOpeningHours, sanitizeOpeningHoursInput, BRANCH_DAY_KEYS } from "@/lib/branch-utils"
import {
  GRANULAR_PRESETS,
  sanitizeGranularPermissions,
  type MemberRole,
} from "@/lib/rbac-core"
import { AUDIT_ACTIONS, logAudit } from "@/lib/security/audit"
import {
  branchAssignSchema,
  branchFormSchema,
  branchManagerSchema,
} from "@/lib/validations"
import type { AuthActionState } from "@/lib/actions/types"

/**
 * ===========================================================================
 * OVYXORA — Server Actions multi-établissements (Étape 3)
 * ---------------------------------------------------------------------------
 * Cycle de vie des établissements (Branch) et affectation du personnel :
 *   - création / modification / activation / suppression d'établissements ;
 *   - affectation des collaborateurs à un établissement ;
 *   - désignation du « Responsable d'Établissement » (CustomRole système).
 * Chaque action :
 *   1. autorise via authorizeBranchAction (RBAC granulaire « branches:* » / « team:* ») ;
 *   2. respecte le périmètre du membre (Responsable d'Établissement limité à
 *      son établissement d'affectation) ;
 *   3. journalise dans AuditLog (actions BRANCH_*) ;
 *   4. notifie le collaborateur concerné le cas échéant.
 * Aucune fonctionnalité existante n'est modifiée : les champs Branch et
 * OrganizationMember.branchId introduits à l'Étape 1 sont activés ici.
 * ===========================================================================
 */

function firstZodError(error: { issues: Array<{ message: string }> }): string {
  return error.issues[0]?.message ?? "Les informations transmises sont incomplètes."
}

function revalidateBranches(branchId?: string): void {
  revalidatePath("/business/branches")
  if (branchId) {
    revalidatePath(`/business/branches/${branchId}`)
  }
}

// ---------------------------------------------------------------------------
// 1. Création / modification d'un établissement (dialog unique)
// ---------------------------------------------------------------------------

export async function saveBranchAction(
  _prevState: AuthActionState,
  formData: FormData
): Promise<AuthActionState> {
  const parsed = branchFormSchema.safeParse({
    organizationId: formData.get("organizationId"),
    branchId: formData.get("branchId") ?? "",
    name: formData.get("name"),
    address: formData.get("address") ?? "",
    city: formData.get("city") ?? "",
    phone: formData.get("phone") ?? "",
    email: formData.get("email") ?? "",
  })
  if (!parsed.success) {
    return { error: firstZodError(parsed.error) }
  }

  const organizationId = parsed.data.organizationId
  // Coalescence : branchId est optionnel dans le schéma (string | undefined).
  const branchId = parsed.data.branchId ?? ""
  const isUpdate = branchId.length > 0

  const auth = await authorizeBranchAction(
    organizationId,
    isUpdate ? "branches:update" : "branches:create"
  )
  if (!auth.ok) {
    return { error: auth.error }
  }

  const hours = sanitizeOpeningHoursInput(
    Object.fromEntries(BRANCH_DAY_KEYS.map((day) => [day, formData.get(`hours-${day}`)]))
  )

  const clean = {
    name: parsed.data.name,
    address: parsed.data.address ? parsed.data.address : null,
    city: parsed.data.city ? parsed.data.city : null,
    phone: parsed.data.phone ? parsed.data.phone : null,
    email: parsed.data.email ? parsed.data.email : null,
  }
  const openingHours = serializeOpeningHours(hours)

  // Unicité du nom d'établissement dans l'organisation (insensible à la casse).
  const duplicate = await prisma.branch.findFirst({
    where: {
      organizationId,
      name: { equals: clean.name, mode: "insensitive" },
      ...(isUpdate ? { id: { not: branchId } } : {}),
    },
    select: { id: true },
  })
  if (duplicate) {
    return { error: "Un établissement porte déjà ce nom dans votre organisation." }
  }

  if (isUpdate) {
    const branch = await prisma.branch.findFirst({
      where: { id: branchId, organizationId },
      select: { id: true, name: true, isMain: true },
    })
    if (!branch) {
      return { error: "Établissement introuvable dans votre organisation." }
    }
    // Périmètre : un Responsable d'Établissement ne modifie que le sien.
    if (auth.access.scope.kind === "BRANCH" && auth.access.scope.branchId !== branch.id) {
      return { error: "Votre périmètre est limité à votre établissement d'affectation." }
    }

    await prisma.branch.update({
      where: { id: branch.id },
      data: { ...clean, openingHours },
    })

    await logAudit({
      userId: auth.user.id,
      organizationId,
      action: AUDIT_ACTIONS.BRANCH_UPDATED,
      entityType: "Branch",
      entityId: branch.id,
      details: { name: clean.name, previousName: branch.name },
    })

    revalidateBranches(branch.id)
    return { success: `Établissement « ${clean.name} » mis à jour.` }
  }

  // Création : le premier établissement devient automatiquement le siège.
  const existingCount = await prisma.branch.count({ where: { organizationId } })
  const branch = await prisma.branch.create({
    data: {
      organizationId,
      ...clean,
      openingHours,
      isMain: existingCount === 0,
      isActive: true,
    },
    select: { id: true, name: true },
  })

  await logAudit({
    userId: auth.user.id,
    organizationId,
    action: AUDIT_ACTIONS.BRANCH_CREATED,
    entityType: "Branch",
    entityId: branch.id,
    details: { name: branch.name, isMain: existingCount === 0 },
  })

  revalidateBranches(branch.id)
  return {
    success: `Établissement « ${branch.name} » créé${existingCount === 0 ? " et désigné siège de l'organisation" : ""}.`,
  }
}

// ---------------------------------------------------------------------------
// 2. Activation / désactivation d'un établissement
// ---------------------------------------------------------------------------

export async function setBranchStatusAction(
  _prevState: AuthActionState,
  formData: FormData
): Promise<AuthActionState> {
  const organizationId = formData.get("organizationId")?.toString() ?? ""
  const branchId = formData.get("branchId")?.toString() ?? ""
  const nextActive = formData.get("nextActive") === "true"
  if (!organizationId || !branchId) {
    return { error: "Paramètres invalides." }
  }

  const auth = await authorizeBranchAction(organizationId, "branches:update")
  if (!auth.ok) {
    return { error: auth.error }
  }

  const branch = await prisma.branch.findFirst({
    where: { id: branchId, organizationId },
    select: { id: true, name: true, isMain: true, isActive: true },
  })
  if (!branch) {
    return { error: "Établissement introuvable dans votre organisation." }
  }
  if (branch.isActive === nextActive) {
    return { success: "Cet établissement est déjà dans cet état." }
  }
  if (branch.isMain && !nextActive) {
    return {
      error: "Le siège de l'organisation ne peut pas être désactivé. Désignez d'abord un autre établissement comme siège.",
    }
  }

  await prisma.branch.update({
    where: { id: branch.id },
    data: { isActive: nextActive },
  })

  await logAudit({
    userId: auth.user.id,
    organizationId,
    action: AUDIT_ACTIONS.BRANCH_STATUS_CHANGED,
    entityType: "Branch",
    entityId: branch.id,
    details: { name: branch.name, isActive: nextActive },
  })

  revalidateBranches(branch.id)
  return {
    success: nextActive
      ? `Établissement « ${branch.name} » réactivé.`
      : `Établissement « ${branch.name} » désactivé — il reste consultable mais sort des plannings actifs.`,
  }
}

// ---------------------------------------------------------------------------
// 3. Suppression d'un établissement vide
// ---------------------------------------------------------------------------

export async function deleteBranchAction(
  _prevState: AuthActionState,
  formData: FormData
): Promise<AuthActionState> {
  const organizationId = formData.get("organizationId")?.toString() ?? ""
  const branchId = formData.get("branchId")?.toString() ?? ""
  if (!organizationId || !branchId) {
    return { error: "Paramètres invalides." }
  }

  const auth = await authorizeBranchAction(organizationId, "branches:delete")
  if (!auth.ok) {
    return { error: auth.error }
  }

  const branch = await prisma.branch.findFirst({
    where: { id: branchId, organizationId },
    select: { id: true, name: true, isMain: true },
  })
  if (!branch) {
    return { error: "Établissement introuvable dans votre organisation." }
  }
  if (branch.isMain) {
    return { error: "Le siège de l'organisation ne peut pas être supprimé." }
  }

  const [memberCount, serviceCount, bookingCount] = await Promise.all([
    prisma.organizationMember.count({ where: { organizationId, branchId } }),
    prisma.service.count({ where: { organizationId, branchId } }),
    prisma.booking.count({ where: { organizationId, branchId } }),
  ])
  if (memberCount > 0 || serviceCount > 0 || bookingCount > 0) {
    return {
      error:
        "Suppression impossible : cet établissement contient encore des données (collaborateurs affectés, prestations ou réservations). Désactivez-le plutôt, ou déplacez ces données vers un autre établissement.",
    }
  }

  await prisma.branch.delete({ where: { id: branch.id } })

  await logAudit({
    userId: auth.user.id,
    organizationId,
    action: AUDIT_ACTIONS.BRANCH_DELETED,
    entityType: "Branch",
    entityId: branch.id,
    details: { name: branch.name },
  })

  revalidateBranches()
  return { success: `Établissement « ${branch.name} » supprimé.` }
}

// ---------------------------------------------------------------------------
// 4. Affectation d'un collaborateur à un établissement
// ---------------------------------------------------------------------------

export async function assignMemberBranchAction(
  _prevState: AuthActionState,
  formData: FormData
): Promise<AuthActionState> {
  const parsed = branchAssignSchema.safeParse({
    organizationId: formData.get("organizationId"),
    memberId: formData.get("memberId"),
    branchId: formData.get("branchId") ?? "",
  })
  if (!parsed.success) {
    return { error: firstZodError(parsed.error) }
  }

  const auth = await authorizeBranchAction(parsed.data.organizationId, "team:assign")
  if (!auth.ok) {
    return { error: auth.error }
  }

  const { organizationId, memberId } = parsed.data
  const targetBranchId = parsed.data.branchId

  const member = await prisma.organizationMember.findFirst({
    where: { id: memberId, organizationId, isActive: true },
    include: { user: { select: { name: true } } },
  })
  if (!member) {
    return { error: "Collaborateur introuvable dans votre organisation." }
  }
  if (member.role === "OWNER") {
    return {
      error: "Le propriétaire de l'organisation conserve un périmètre global et ne peut pas être rattaché à un établissement.",
    }
  }

  let targetBranchName: string | null = null
  if (targetBranchId) {
    const branch = await prisma.branch.findFirst({
      where: { id: targetBranchId, organizationId },
      select: { id: true, name: true, isActive: true },
    })
    if (!branch) {
      return { error: "Établissement introuvable dans votre organisation." }
    }
    if (!branch.isActive) {
      return { error: "Cet établissement est désactivé : réactivez-le avant d'y affecter des collaborateurs." }
    }
    // Périmètre : un Responsable d'Établissement affecte uniquement vers son établissement.
    if (auth.access.scope.kind === "BRANCH" && auth.access.scope.branchId !== branch.id) {
      return { error: "Votre périmètre est limité à votre établissement d'affectation." }
    }
    targetBranchName = branch.name
  } else if (auth.access.scope.kind === "BRANCH") {
    return { error: "Votre périmètre est limité à votre établissement : seul le responsable général peut retirer une affectation." }
  }

  const previousBranchId = member.branchId
  if (previousBranchId === (targetBranchId || null)) {
    return { success: "Ce collaborateur est déjà affecté à cet établissement." }
  }

  await prisma.organizationMember.update({
    where: { id: member.id },
    data: { branchId: targetBranchId || null },
  })

  await logAudit({
    userId: auth.user.id,
    organizationId,
    action: targetBranchId ? AUDIT_ACTIONS.BRANCH_MEMBER_ASSIGNED : AUDIT_ACTIONS.BRANCH_MEMBER_UNASSIGNED,
    entityType: "OrganizationMember",
    entityId: member.id,
    details: {
      memberName: member.user.name,
      previousBranchId,
      newBranchId: targetBranchId || null,
      branchName: targetBranchName,
    },
  })

  await prisma.notification.create({
    data: {
      userId: member.userId,
      organizationId,
      title: targetBranchId ? "Nouvelle affectation d'établissement" : "Affectation d'établissement retirée",
      message: targetBranchId
        ? `Vous êtes désormais rattaché(e) à l'établissement « ${targetBranchName} » de votre organisation.`
        : "Votre rattachement à un établissement a été retiré : votre périmètre redevient global.",
      type: "INFO",
      actionUrl: "/business/branches",
    },
  })

  revalidateBranches(targetBranchId ?? undefined)
  return {
    success: targetBranchId
      ? `${member.user.name} est affecté(e) à l'établissement « ${targetBranchName} ».`
      : `${member.user.name} n'est plus rattaché(e) à un établissement.`,
  }
}

// ---------------------------------------------------------------------------
// 5. Désignation du « Responsable d'Établissement » (profil BRANCH_MANAGER)
// ---------------------------------------------------------------------------

/**
 * Récupère — ou provisionne à la demande — le rôle personnalisé système
 * « Responsable d'Établissement » de l'organisation (CustomRole isSystem,
 * permissions issues du preset GRANULAR_PRESETS.BRANCH_MANAGER).
 */
async function ensureBranchManagerRole(organizationId: string) {
  const existing = await prisma.customRole.findFirst({
    where: { organizationId, name: BRANCH_MANAGER_ROLE_NAME, isSystem: true },
    select: { id: true },
  })
  if (existing) return existing

  return prisma.customRole.create({
    data: {
      organizationId,
      name: BRANCH_MANAGER_ROLE_NAME,
      description: GRANULAR_PRESETS.BRANCH_MANAGER.description,
      permissions: JSON.stringify(
        sanitizeGranularPermissions(GRANULAR_PRESETS.BRANCH_MANAGER.permissions)
      ),
      isSystem: true,
    },
    select: { id: true },
  })
}

export async function setBranchManagerAction(
  _prevState: AuthActionState,
  formData: FormData
): Promise<AuthActionState> {
  const parsed = branchManagerSchema.safeParse({
    organizationId: formData.get("organizationId"),
    branchId: formData.get("branchId"),
    memberId: formData.get("memberId"),
  })
  if (!parsed.success) {
    return { error: firstZodError(parsed.error) }
  }
  const remove = formData.get("remove") === "true"

  // Désigner ou retirer un responsable exige à la fois la gestion des
  // établissements et celle de l'équipe (séparation des périmètres).
  const auth = await authorizeBranchAction(parsed.data.organizationId, [
    "branches:update",
    "team:assign",
  ])
  if (!auth.ok) {
    return { error: auth.error }
  }

  const { organizationId, branchId, memberId } = parsed.data

  const branch = await prisma.branch.findFirst({
    where: { id: branchId, organizationId },
    select: { id: true, name: true },
  })
  if (!branch) {
    return { error: "Établissement introuvable dans votre organisation." }
  }

  const member = await prisma.organizationMember.findFirst({
    where: { id: memberId, organizationId, isActive: true },
    include: {
      user: { select: { name: true } },
      customRole: { select: { id: true, name: true } },
    },
  })
  if (!member) {
    return { error: "Collaborateur introuvable dans votre organisation." }
  }
  if ((member.role as MemberRole) === "OWNER") {
    return {
      error: "Le propriétaire dispose déjà du périmètre complet : désignez plutôt un collaborateur non propriétaire.",
    }
  }

  const managerRole = await ensureBranchManagerRole(organizationId)

  if (remove) {
    if (member.customRole?.id !== managerRole.id) {
      return { error: "Ce collaborateur n'est pas le responsable désigné de cet établissement." }
    }

    await prisma.organizationMember.update({
      where: { id: member.id },
      data: { customRoleId: null },
    })

    await logAudit({
      userId: auth.user.id,
      organizationId,
      action: AUDIT_ACTIONS.BRANCH_MANAGER_REMOVED,
      entityType: "Branch",
      entityId: branch.id,
      details: { branchName: branch.name, memberName: member.user.name },
    })

    await prisma.notification.create({
      data: {
        userId: member.userId,
        organizationId,
        title: "Responsable d'établissement",
        message: `Vous n'êtes plus responsable de l'établissement « ${branch.name} ». Votre rôle personnalisé a été retiré.`,
        type: "INFO",
        actionUrl: `/business/branches/${branch.id}`,
      },
    })

    revalidateBranches(branch.id)
    return { success: `${member.user.name} n'est plus responsable de « ${branch.name} ».` }
  }

  if (member.customRole && member.customRole.id !== managerRole.id) {
    return {
      error: `${member.user.name} porte déjà un rôle personnalisé (« ${member.customRole.name} »). Retirez-le d'abord depuis la gestion des rôles avant de désigner un responsable d'établissement.`,
    }
  }
  if (member.customRole?.id === managerRole.id && member.branchId === branch.id) {
    return { success: `${member.user.name} est déjà responsable de cet établissement.` }
  }

  await prisma.organizationMember.update({
    where: { id: member.id },
    data: { customRoleId: managerRole.id, branchId: branch.id },
  })

  await logAudit({
    userId: auth.user.id,
    organizationId,
    action: AUDIT_ACTIONS.BRANCH_MANAGER_SET,
    entityType: "Branch",
    entityId: branch.id,
    details: { branchName: branch.name, memberName: member.user.name },
  })

  await prisma.notification.create({
    data: {
      userId: member.userId,
      organizationId,
      title: "Responsable d'établissement",
      message: `Vous êtes désigné(e) responsable de l'établissement « ${branch.name} » : planning local, équipe, prestations et revenus de votre agence.`,
      type: "SUCCESS",
      actionUrl: `/business/branches/${branch.id}`,
    },
  })

  revalidateBranches(branch.id)
  return {
    success: `${member.user.name} est désormais responsable de l'établissement « ${branch.name} » (profil « ${BRANCH_MANAGER_ROLE_NAME} »).`,
  }
}
