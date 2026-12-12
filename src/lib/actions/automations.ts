"use server"

import { revalidatePath } from "next/cache"
import { prisma } from "@/lib/prisma"
import { getCurrentUser } from "@/lib/session"
import {
  hasGranularPermission,
  isMemberRole,
  parseCustomRolePermissions,
  resolveGranularPermissions,
  type MemberRole,
} from "@/lib/rbac-core"
import { organizationHasModule } from "@/lib/security/rbac"
import { AUDIT_ACTIONS, logAudit } from "@/lib/security/audit"
import {
  automationSaveSchema,
  automationToggleSchema,
  automationRunNowSchema,
  automationDecisionSchema,
} from "@/lib/validations"
import {
  approvePendingWorkflowAction,
  AUTOMATION_TRIGGERS,
  dispatchAutomationTrigger,
  isAutomationTrigger,
  parseAutomationActions,
  parseAutomationConditions,
  rejectPendingWorkflowAction,
  runAutomationManually,
} from "@/lib/ai/automations"
import type { AutomationActionState } from "@/lib/actions/types"
import type {
  AutomationListItem,
  AutomationLogItem,
  AutomationPendingItem,
  AutomationsData,
} from "@/lib/actions/types"

/**
 * ===========================================================================
 * OVYXORA — Server Actions du centre d'automatisations OVYXORA AI (Étape 5)
 * ---------------------------------------------------------------------------
 * CRUD des scénarios « déclencheur → conditions → actions » (cahier des
 * charges 8.5) avec :
 *   - vérification RBAC granulaire « automations:manage » (écriture) et
 *     « automations:view » (lecture) sur chaque appel ;
 *   - module OVYXORA_AI obligatoirement activé sur l'organisation ;
 *   - journalisation AuditLog systématique ;
 *   - exécutions et validations humaines déléguées au moteur
 *     src/lib/ai/automations.ts (jamais d'exception transmise au client).
 * ===========================================================================
 */

// ---------------------------------------------------------------------------
// Autorisation interne (RBAC granulaire, même modèle que branch-scope)
// ---------------------------------------------------------------------------

interface AutomationAuthorization {
  ok: boolean
  error?: string
  userId?: string
  userName?: string
  role?: MemberRole
}

const ERROR_SESSION = "Session expirée ou absente. Veuillez vous reconnecter."

async function authorizeAutomations(
  organizationId: string,
  required: "automations:view" | "automations:manage"
): Promise<AutomationAuthorization> {
  const user = await getCurrentUser()
  if (!user) {
    return { ok: false, error: ERROR_SESSION }
  }
  if (!user.emailVerified) {
    return { ok: false, error: "Veuillez vérifier votre adresse e-mail avant de continuer." }
  }
  if (user.status !== "ACTIVE") {
    return { ok: false, error: "Votre compte est actuellement suspendu. Contactez le support OVYXORA." }
  }

  const membership = await prisma.organizationMember.findUnique({
    where: { userId_organizationId: { userId: user.id, organizationId } },
    include: {
      organization: { select: { id: true, name: true, status: true, activeModules: true } },
      customRole: { select: { permissions: true } },
    },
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
  if (!organizationHasModule(membership.organization, "OVYXORA_AI")) {
    return { ok: false, error: "Le module OVYXORA AI n'est pas activé pour cette organisation." }
  }

  // Union des permissions granulaires natives du rôle (presets OWNER,
  // ADMIN, HR_MANAGER…) et du rôle personnalisé éventuellement attaché.
  const permissions = resolveGranularPermissions({
    role: membership.role,
    customPermissions: parseCustomRolePermissions(membership.customRole?.permissions),
  })
  if (!hasGranularPermission(permissions, required)) {
    return {
      ok: false,
      error: `Action refusée : votre rôle ne couvre pas la permission « ${required} » (RBAC granulaire OVYXORA AI).`,
    }
  }

  return { ok: true, userId: user.id, userName: user.name, role: membership.role }
}

// ---------------------------------------------------------------------------
// Lecture sérialisée (rafraîchissement du client après mutation) — les
// formes sérialisées (AutomationListItem, AutomationsData…) vivent dans
// src/lib/actions/types.ts (client-safe, conforme au fichier « use server »).
// ---------------------------------------------------------------------------

export async function loadAutomationsDataAction(
  organizationId: string
): Promise<{ ok: boolean; error?: string; data?: AutomationsData }> {
  const auth = await authorizeAutomations(organizationId, "automations:view")
  if (!auth.ok) {
    return { ok: false, error: auth.error ?? ERROR_SESSION }
  }

  const [automations, pendingLogs, recentLogs] = await Promise.all([
    prisma.workflowAutomation.findMany({
      where: { organizationId },
      orderBy: [{ isActive: "desc" }, { createdAt: "desc" }],
      take: 60,
      include: { createdBy: { select: { name: true } } },
    }),
    prisma.workflowLog.findMany({
      where: { status: "PENDING", automation: { organizationId } },
      orderBy: { createdAt: "desc" },
      take: 12,
      include: { automation: { select: { name: true } } },
    }),
    prisma.workflowLog.findMany({
      where: { automation: { organizationId }, status: { not: "PENDING" } },
      orderBy: { createdAt: "desc" },
      take: 30,
      include: { automation: { select: { name: true } } },
    }),
  ])

  const data: AutomationsData = {
    automations: automations.map((automation) => {
      const trigger = isAutomationTrigger(automation.trigger) ? automation.trigger : "MANUAL"
      return {
        id: automation.id,
        name: automation.name,
        description: automation.description ?? "",
        trigger,
        triggerLabel: AUTOMATION_TRIGGERS[trigger],
        conditions: parseAutomationConditions(automation.conditions),
        actions: parseAutomationActions(automation.actions),
        isActive: automation.isActive,
        runCount: automation.runCount,
        lastRunAt: automation.lastRunAt ? automation.lastRunAt.toISOString() : null,
        createdAt: automation.createdAt.toISOString(),
      }
    }),
    pending: pendingLogs.map((log) => {
      let actionType = "NOTIFY"
      let triggerLabel = "événement"
      try {
        const input = JSON.parse(log.input || "{}") as Record<string, unknown>
        if (typeof input.actionType === "string") actionType = input.actionType
        if (typeof input.triggerLabel === "string") triggerLabel = input.triggerLabel
      } catch {
        // Contexte illisible : on garde les valeurs par défaut.
      }
      let summary = "Action en attente de validation."
      try {
        const output = JSON.parse(log.output || "{}") as { summary?: unknown }
        if (typeof output.summary === "string") summary = output.summary
      } catch {
        // Sortie illisible : message par défaut.
      }
      return {
        id: log.id,
        automationName: log.automation.name,
        actionType,
        triggerLabel,
        createdAt: log.createdAt.toISOString(),
        summary,
      }
    }),
    logs: recentLogs.map((log) => {
      let summary = ""
      try {
        const output = JSON.parse(log.output || "{}") as { summary?: unknown }
        if (typeof output.summary === "string") summary = output.summary
      } catch {
        // Sortie illisible : chaîne vide.
      }
      return {
        id: log.id,
        automationName: log.automation.name,
        status: log.status,
        summary,
        error: log.error,
        createdAt: log.createdAt.toISOString(),
      }
    }),
  }

  return { ok: true, data }
}

// ---------------------------------------------------------------------------
// Création / modification
// ---------------------------------------------------------------------------

export async function saveAutomationAction(
  _prevState: AutomationActionState,
  formData: FormData
): Promise<AutomationActionState> {
  let rawPayload: unknown
  try {
    const payload = formData.get("payload")
    if (typeof payload !== "string" || payload.length === 0) {
      return { error: "Le formulaire est incomplet." }
    }
    rawPayload = JSON.parse(payload)
  } catch {
    return { error: "Les données du formulaire sont illisibles. Réessayez." }
  }

  const parsed = automationSaveSchema.safeParse(rawPayload)
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Données d'automatisation invalides." }
  }

  const auth = await authorizeAutomations(parsed.data.organizationId, "automations:manage")
  if (!auth.ok) {
    return { error: auth.error ?? ERROR_SESSION }
  }

  const isUpdate = Boolean(parsed.data.id)
  if (isUpdate) {
    const existing = await prisma.workflowAutomation.findUnique({
      where: { id: parsed.data.id },
      select: { id: true, organizationId: true },
    })
    if (!existing || existing.organizationId !== parsed.data.organizationId) {
      return { error: "Automatisation introuvable dans votre organisation." }
    }
  }

  const data = {
    name: parsed.data.name,
    description: parsed.data.description && parsed.data.description.length > 0 ? parsed.data.description : null,
    trigger: parsed.data.trigger,
    conditions: JSON.stringify(parsed.data.conditions),
    actions: JSON.stringify(parsed.data.actions),
    isActive: parsed.data.isActive,
  }

  const automationId = isUpdate
    ? (
        await prisma.workflowAutomation.update({
          where: { id: parsed.data.id },
          data,
          select: { id: true },
        })
      ).id
    : (
        await prisma.workflowAutomation.create({
          data: {
            ...data,
            organizationId: parsed.data.organizationId,
            createdById: auth.userId ?? null,
          },
          select: { id: true },
        })
      ).id

  await logAudit({
    userId: auth.userId,
    organizationId: parsed.data.organizationId,
    action: isUpdate ? AUDIT_ACTIONS.AUTOMATION_UPDATED : AUDIT_ACTIONS.AUTOMATION_CREATED,
    entityType: "WorkflowAutomation",
    entityId: automationId,
    details: {
      name: parsed.data.name,
      trigger: parsed.data.trigger,
      actionsCount: parsed.data.actions.length,
      conditionsCount: parsed.data.conditions.length,
      isActive: parsed.data.isActive,
    },
  })

  revalidatePath("/business/automations")

  return {
    success: isUpdate
      ? `Automatisation « ${parsed.data.name} » mise à jour.`
      : `Automatisation « ${parsed.data.name} » créée et ${parsed.data.isActive ? "active" : "en pause"}.`,
  }
}

// ---------------------------------------------------------------------------
// Activation / désactivation (désactivation instantanée exigée par la spec)
// ---------------------------------------------------------------------------

export async function toggleAutomationAction(
  _prevState: AutomationActionState,
  formData: FormData
): Promise<AutomationActionState> {
  const parsed = automationToggleSchema.safeParse({
    organizationId: formData.get("organizationId"),
    automationId: formData.get("automationId"),
  })
  if (!parsed.success) {
    return { error: "Requête d'activation invalide." }
  }

  const auth = await authorizeAutomations(parsed.data.organizationId, "automations:manage")
  if (!auth.ok) {
    return { error: auth.error ?? ERROR_SESSION }
  }

  const automation = await prisma.workflowAutomation.findUnique({
    where: { id: parsed.data.automationId },
    select: { id: true, organizationId: true, name: true, isActive: true },
  })
  if (!automation || automation.organizationId !== parsed.data.organizationId) {
    return { error: "Automatisation introuvable dans votre organisation." }
  }

  await prisma.workflowAutomation.update({
    where: { id: automation.id },
    data: { isActive: !automation.isActive },
  })

  await logAudit({
    userId: auth.userId,
    organizationId: parsed.data.organizationId,
    action: AUDIT_ACTIONS.AUTOMATION_STATUS_CHANGED,
    entityType: "WorkflowAutomation",
    entityId: automation.id,
    details: { name: automation.name, from: automation.isActive, to: !automation.isActive },
  })

  revalidatePath("/business/automations")

  return {
    success: !automation.isActive
      ? `Automatisation « ${automation.name} » activée.`
      : `Automatisation « ${automation.name} » désactivée — aucun déclencheur ne l'exécutera plus.`,
  }
}

// ---------------------------------------------------------------------------
// Suppression (historique WorkflowLog supprimé en cascade)
// ---------------------------------------------------------------------------

export async function deleteAutomationAction(
  _prevState: AutomationActionState,
  formData: FormData
): Promise<AutomationActionState> {
  const parsed = automationToggleSchema.safeParse({
    organizationId: formData.get("organizationId"),
    automationId: formData.get("automationId"),
  })
  if (!parsed.success) {
    return { error: "Requête de suppression invalide." }
  }

  const auth = await authorizeAutomations(parsed.data.organizationId, "automations:manage")
  if (!auth.ok) {
    return { error: auth.error ?? ERROR_SESSION }
  }

  const automation = await prisma.workflowAutomation.findUnique({
    where: { id: parsed.data.automationId },
    select: { id: true, organizationId: true, name: true },
  })
  if (!automation || automation.organizationId !== parsed.data.organizationId) {
    return { error: "Automatisation introuvable dans votre organisation." }
  }

  await prisma.workflowAutomation.delete({ where: { id: automation.id } })

  await logAudit({
    userId: auth.userId,
    organizationId: parsed.data.organizationId,
    action: AUDIT_ACTIONS.AUTOMATION_DELETED,
    entityType: "WorkflowAutomation",
    entityId: automation.id,
    details: { name: automation.name },
  })

  revalidatePath("/business/automations")

  return { success: `Automatisation « ${automation.name} » supprimée (historique inclus).` }
}

// ---------------------------------------------------------------------------
// Exécution manuelle immédiate
// ---------------------------------------------------------------------------

export async function runAutomationNowAction(
  _prevState: AutomationActionState,
  formData: FormData
): Promise<AutomationActionState> {
  const parsed = automationRunNowSchema.safeParse({
    organizationId: formData.get("organizationId"),
    automationId: formData.get("automationId"),
  })
  if (!parsed.success) {
    return { error: "Requête d'exécution invalide." }
  }

  const auth = await authorizeAutomations(parsed.data.organizationId, "automations:manage")
  if (!auth.ok) {
    return { error: auth.error ?? ERROR_SESSION }
  }

  const result = await runAutomationManually(parsed.data.organizationId, parsed.data.automationId)
  if (!result.ok) {
    return { error: result.message }
  }

  revalidatePath("/business/automations")

  return { success: result.message }
}

// ---------------------------------------------------------------------------
// Validation humaine : approbation ou refus d'une action en attente
// ---------------------------------------------------------------------------

export async function decidePendingAutomationAction(
  _prevState: AutomationActionState,
  formData: FormData
): Promise<AutomationActionState> {
  const parsed = automationDecisionSchema.safeParse({
    organizationId: formData.get("organizationId"),
    logId: formData.get("logId"),
    reason: formData.get("reason") ?? "",
  })
  if (!parsed.success) {
    return { error: "Requête de validation invalide." }
  }

  const auth = await authorizeAutomations(parsed.data.organizationId, "automations:manage")
  if (!auth.ok) {
    return { error: auth.error ?? ERROR_SESSION }
  }

  const decision = formData.get("decision") === "approve" ? "approve" : "reject"
  const result =
    decision === "approve"
      ? await approvePendingWorkflowAction(
          parsed.data.organizationId,
          parsed.data.logId,
          auth.userId ?? "",
          auth.userName ?? "un membre autorisé"
        )
      : await rejectPendingWorkflowAction(
          parsed.data.organizationId,
          parsed.data.logId,
          auth.userId ?? "",
          auth.userName ?? "un membre autorisé",
          parsed.data.reason ?? ""
        )

  if (!result.ok) {
    return { error: result.message }
  }

  revalidatePath("/business/automations")

  return { success: result.message }
}

// ---------------------------------------------------------------------------
// Utilitaire de test : déclencheur simulé (mode MANUAL uniquement)
// ---------------------------------------------------------------------------

/**
 * Rejoue un déclencheur réel avec un contexte minimal pour vérifier le
 * câblage d'un scénario. Réservé au déclencheur MANUAL (les autres
 * déclencheurs ne se lancent que sur événements métier authentiques).
 */
export async function simulateAutomationTriggerAction(
  _prevState: AutomationActionState,
  formData: FormData
): Promise<AutomationActionState> {
  const parsed = automationToggleSchema.safeParse({
    organizationId: formData.get("organizationId"),
    automationId: formData.get("automationId"),
  })
  if (!parsed.success) {
    return { error: "Requête de simulation invalide." }
  }

  const auth = await authorizeAutomations(parsed.data.organizationId, "automations:manage")
  if (!auth.ok) {
    return { error: auth.error ?? ERROR_SESSION }
  }

  const automation = await prisma.workflowAutomation.findUnique({
    where: { id: parsed.data.automationId },
    select: { id: true, organizationId: true, name: true, trigger: true, isActive: true },
  })
  if (!automation || automation.organizationId !== parsed.data.organizationId) {
    return { error: "Automatisation introuvable dans votre organisation." }
  }
  if (automation.trigger !== "MANUAL") {
    return {
      error:
        "Seules les automatisations à déclencheur manuel peuvent être simulées. Les autres s'exécutent sur leurs événements métier.",
    }
  }
  if (!automation.isActive) {
    return { error: "Activez d'abord l'automatisation avant de la simuler." }
  }

  const result = await dispatchAutomationTrigger(parsed.data.organizationId, "MANUAL", {
    simulation: "oui",
    note: `Simulation lancée par ${auth.userName ?? "un membre autorisé"}`,
  })

  revalidatePath("/business/automations")

  return {
    success:
      result.matched > 0
        ? `Simulation exécutée : ${result.executed} action(s), ${result.pending} en attente de validation, ${result.failed} échec(s). Consultez l'historique.`
        : "Aucune automatisation active à déclencheur manuel n'a été trouvée.",
  }
}
