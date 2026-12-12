import { redirect } from "next/navigation"
import { prisma } from "@/lib/prisma"
import { getActiveWorkspace } from "@/lib/workspace-context"
import { requireBusinessMembership } from "@/lib/session"
import { canPerform, parseCustomRolePermissions, type GranularMemberContext } from "@/lib/security/rbac"
import {
  AUTOMATION_ACTION_TYPES,
  AUTOMATION_AUDIENCES,
  AUTOMATION_TEMPLATES,
  AUTOMATION_TRIGGERS,
  isAutomationTrigger,
  parseAutomationActions,
  parseAutomationConditions,
  runDueMonthEndAutomations,
} from "@/lib/ai/automations"
import { AutomationsView } from "./automations-client"
import type { AutomationsData } from "@/lib/actions/types"

/**
 * ===========================================================================
 * OVYXORA — Centre d'automatisations intermodules OVYXORA AI (Étape 5 / 8.5)
 * ---------------------------------------------------------------------------
 * Scénarios « déclencheur → conditions → actions » traversant les trois
 * modules métier : 9 modèles prêts à l'emploi (table 8.5 du cahier des
 * charges), validations humaines des actions financières/RH, historique
 * d'exécution WorkflowLog, désactivation instantanée.
 *
 * Sécurité : module OVYXORA_AI activé + permission granulaire
 * « automations:view » (consultation) ou « automations:manage » (gestion),
 * revérifiées dans chaque server action. Les rapports « fin de mois »
 * arrivés à échéance sont exécutés paresseusement au chargement.
 * ===========================================================================
 */

export const metadata = { title: "Automatisations OVYXORA AI" }

export default async function AutomationsPage() {
  const workspace = await getActiveWorkspace({ redirectTo: "/business/automations" })
  const guard = await requireBusinessMembership(workspace.organization.id, {
    module: "OVYXORA_AI",
  })

  const organizationId = workspace.organization.id

  // RBAC granulaire : l'union des permissions natives du rôle et du rôle
  // personnalisé éventuel (même résolution que les server actions).
  const customPermissions = await prisma.organizationMember
    .findUnique({
      where: { userId_organizationId: { userId: guard.user.id, organizationId } },
      select: { customRole: { select: { permissions: true } } },
    })
    .then((membership) => parseCustomRolePermissions(membership?.customRole?.permissions))

  const memberContext: GranularMemberContext = {
    role: guard.membership.role,
    customPermissions,
  }
  if (!canPerform(memberContext, "automations:view")) {
    redirect("/business/dashboard")
  }
  const canManage = canPerform(memberContext, "automations:manage")

  // Rapports mensuels (MONTH_END) arrivés à échéance : exécution paresseuse,
  // silencieuse et non bloquante (le moteur ne lève jamais d'exception).
  await runDueMonthEndAutomations(organizationId)

  const [automations, pendingLogs, recentLogs] = await Promise.all([
    prisma.workflowAutomation.findMany({
      where: { organizationId },
      orderBy: [{ isActive: "desc" }, { createdAt: "desc" }],
      take: 60,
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

  const initialData: AutomationsData = {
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
      let summary = "Action en attente de validation."
      try {
        const input = JSON.parse(log.input || "{}") as Record<string, unknown>
        if (typeof input.actionType === "string") actionType = input.actionType
        if (typeof input.triggerLabel === "string") triggerLabel = input.triggerLabel
        const output = JSON.parse(log.output || "{}") as Record<string, unknown>
        if (typeof output.summary === "string") summary = output.summary
      } catch {
        // Contexte illisible : valeurs par défaut.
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
        const output = JSON.parse(log.output || "{}") as Record<string, unknown>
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

  return (
    <AutomationsView
      organizationId={organizationId}
      organizationName={workspace.organization.name}
      canManage={canManage}
      initialData={initialData}
      templates={AUTOMATION_TEMPLATES}
      triggerLabels={AUTOMATION_TRIGGERS}
      actionTypes={AUTOMATION_ACTION_TYPES}
      audiences={AUTOMATION_AUDIENCES}
    />
  )
}
