import { prisma } from "@/lib/prisma"
import { AUDIT_ACTIONS, logAudit } from "@/lib/security/audit"
import { generateInvoiceReminder } from "@/lib/ai/engine"

/**
 * ===========================================================================
 * OVYXORA — Moteur d'automatisations intermodules OVYXORA AI (Étape 5 / 8.5)
 * ---------------------------------------------------------------------------
 * Scénarios « déclencheur → conditions → actions » qui traversent les trois
 * modules métier (Talent AI, CashFlow AI, BooklyPro) conformément au cahier
 * des charges (section 8.5) :
 *
 *   - Chaque automatisation possède un déclencheur, des conditions, une ou
 *     plusieurs actions, des permissions, un historique d'exécution
 *     (WorkflowLog), une gestion des erreurs par action et une
 *     désactivation instantanée (isActive).
 *   - Les actions financières, RH ou engageant juridiquement l'organisation
 *     portent « requiresConfirmation » : elles ne s'exécutent PAS
 *     automatiquement. Elles créent une entrée WorkflowLog « PENDING » et
 *     une notification ; un membre autorisé (« automations:manage ») doit
 *     les approuver ou les refuser (validation humaine).
 *   - `dispatchAutomationTrigger` ne lève JAMAIS d'exception : les points
 *     d'appel (actions existantes des modules) restent inchangés en cas
 *     d'échec du moteur (règle d'or — zéro régression).
 * ===========================================================================
 */

// ---------------------------------------------------------------------------
// Déclencheurs (section 8.5 du cahier des charges)
// ---------------------------------------------------------------------------

export const AUTOMATION_TRIGGERS = {
  NEW_CANDIDATE: "Nouveau candidat (Talent AI)",
  INTERVIEW_SCHEDULED: "Entretien programmé (Talent AI)",
  CANDIDATE_HIRED: "Candidat recruté (Talent AI)",
  NEW_BOOKING: "Nouveau rendez-vous (BooklyPro)",
  BOOKING_CONFIRMED: "Rendez-vous confirmé (BooklyPro)",
  PAYMENT_CONFIRMED: "Paiement confirmé (CashFlow AI)",
  INVOICE_OVERDUE: "Facture en retard (CashFlow AI)",
  SERVICE_COMPLETED: "Prestation terminée (BooklyPro)",
  MONTH_END: "Fin de mois (rapport d'activité)",
  MANUAL: "Exécution manuelle (bouton « Exécuter »)",
} as const

export type AutomationTrigger = keyof typeof AUTOMATION_TRIGGERS

const TRIGGER_IDS = Object.keys(AUTOMATION_TRIGGERS) as AutomationTrigger[]

export function isAutomationTrigger(value: unknown): value is AutomationTrigger {
  return typeof value === "string" && TRIGGER_IDS.includes(value as AutomationTrigger)
}

/** Déclencheurs qui ne s'exécutent pas sur événement (rapport / manuel). */
const NON_EVENT_TRIGGERS: AutomationTrigger[] = ["MONTH_END", "MANUAL"]

// ---------------------------------------------------------------------------
// Actions disponibles
// ---------------------------------------------------------------------------

export const AUTOMATION_ACTION_TYPES = {
  NOTIFY: "Notification interne (recruteur, finance, planning, direction…)",
  CREATE_EMPLOYEE_DRAFT: "Préparer le dossier du nouvel employé (RH)",
  BOOKING_INVITE_MESSAGE: "Préparer le message d'invitation / confirmation du rendez-vous",
  REQUEST_DEPOSIT: "Générer la demande d'acompte (financier — validation humaine)",
  PREPARE_REMINDER: "Préparer une relance de facture (financier — validation humaine)",
  PROPOSE_FINAL_INVOICE: "Proposer la création de la facture finale (financier — validation humaine)",
  PREPARE_MONTHLY_REPORT: "Préparer le rapport d'activité du mois",
} as const

export type AutomationActionType = keyof typeof AUTOMATION_ACTION_TYPES

const ACTION_TYPE_IDS = Object.keys(AUTOMATION_ACTION_TYPES) as AutomationActionType[]

export function isAutomationActionType(value: unknown): value is AutomationActionType {
  return typeof value === "string" && ACTION_TYPE_IDS.includes(value as AutomationActionType)
}

/** Audiences possibles d'une notification interne. */
export const AUTOMATION_AUDIENCES = {
  OWNER: "Direction (propriétaire)",
  HR: "Équipe RH",
  FINANCE: "Équipe finance & comptabilité",
  PLANNING: "Équipe planification",
  CREATOR: "Créateur de l'automatisation",
} as const

export type AutomationAudience = keyof typeof AUTOMATION_AUDIENCES

export interface AutomationActionSpec {
  type: AutomationActionType
  /** Paramètres libres : audience, title, message, percent, tone… */
  params: Record<string, string>
  /** Validation humaine obligatoire avant exécution (finance / RH / juridique). */
  requiresConfirmation: boolean
}

export interface AutomationConditionSpec {
  field: string
  operator: "equals" | "not_equals" | "contains" | "greater_than" | "less_than"
  value: string
}

export type AutomationEventContext = Record<string, string | number>

/** Actions qui ne s'exécutent JAMAIS sans validation humaine (politique OVYXORA). */
const FORCED_CONFIRMATION_TYPES: AutomationActionType[] = [
  "REQUEST_DEPOSIT",
  "PREPARE_REMINDER",
  "PROPOSE_FINAL_INVOICE",
  "CREATE_EMPLOYEE_DRAFT",
]

// ---------------------------------------------------------------------------
// Statuts WorkflowLog
// ---------------------------------------------------------------------------

export const WORKFLOW_LOG_STATUS = {
  SUCCESS: "SUCCESS",
  FAILED: "FAILED",
  SKIPPED: "SKIPPED",
  PENDING: "PENDING",
} as const

// ---------------------------------------------------------------------------
// Modèles d'automatisations prêts à l'emploi (table 8.5 du cahier des charges)
// ---------------------------------------------------------------------------

export interface AutomationTemplate {
  key: string
  name: string
  description: string
  trigger: AutomationTrigger
  conditions: AutomationConditionSpec[]
  actions: AutomationActionSpec[]
}

export const AUTOMATION_TEMPLATES: AutomationTemplate[] = [
  {
    key: "nouveau-candidat",
    name: "Nouveau candidat → notifier le recruteur",
    description: "À chaque candidature reçue, prévient immédiatement l'équipe RH pour trier le pipeline.",
    trigger: "NEW_CANDIDATE",
    conditions: [],
    actions: [
      {
        type: "NOTIFY",
        params: {
          audience: "HR",
          title: "Nouveau candidat : {{candidateName}}",
          message:
            "{{candidateName}} a postulé à « {{offerTitle}} » avec un score IA de {{aiScore}}/100. Ouvrez Talent AI pour trier la candidature.",
        },
        requiresConfirmation: false,
      },
    ],
  },
  {
    key: "entretien-programme",
    name: "Entretien programmé → invitation & suivi",
    description: "Prépare le message d'invitation interne dès qu'un entretien est planifié avec un candidat.",
    trigger: "INTERVIEW_SCHEDULED",
    conditions: [],
    actions: [{ type: "BOOKING_INVITE_MESSAGE", params: {}, requiresConfirmation: false }],
  },
  {
    key: "candidat-recrute",
    name: "Candidat recruté → dossier employé (RH)",
    description: "Prépare le dossier d'intégration du recrue ; l'action RH exige une validation humaine.",
    trigger: "CANDIDATE_HIRED",
    conditions: [],
    actions: [{ type: "CREATE_EMPLOYEE_DRAFT", params: {}, requiresConfirmation: true }],
  },
  {
    key: "nouveau-rendez-vous",
    name: "Nouveau rendez-vous → associer le client",
    description: "Informe l'équipe planification qu'un nouveau rendez-vous doit être rattaché au bon client.",
    trigger: "NEW_BOOKING",
    conditions: [],
    actions: [
      {
        type: "NOTIFY",
        params: {
          audience: "PLANNING",
          title: "Nouveau rendez-vous : {{serviceTitle}}",
          message:
            "Rendez-vous de {{clientName}} prévu le {{startTime}}. Vérifiez la fiche client et l'affectation du prestataire dans BooklyPro.",
        },
        requiresConfirmation: false,
      },
    ],
  },
  {
    key: "rendez-vous-confirme",
    name: "Rendez-vous confirmé → demande d'acompte",
    description: "Prépare une demande d'acompte (30 %) dès la confirmation ; validation humaine obligatoire.",
    trigger: "BOOKING_CONFIRMED",
    conditions: [],
    actions: [{ type: "REQUEST_DEPOSIT", params: { percent: "30" }, requiresConfirmation: true }],
  },
  {
    key: "paiement-confirme",
    name: "Paiement confirmé → actualiser la facture",
    description: "Informe l'équipe finance qu'un encaissement est arrivé pour rapprocher la facture.",
    trigger: "PAYMENT_CONFIRMED",
    conditions: [],
    actions: [
      {
        type: "NOTIFY",
        params: {
          audience: "FINANCE",
          title: "Paiement reçu : {{invoiceNumber}}",
          message:
            "{{customerName}} a réglé {{amount}} {{currency}}. Rapprochez la facture {{invoiceNumber}} dans CashFlow AI.",
        },
        requiresConfirmation: false,
      },
    ],
  },
  {
    key: "facture-en-retard",
    name: "Facture en retard → préparer une relance",
    description: "Prépare un brouillon de relance dès qu'une facture dépasse son échéance ; validation humaine.",
    trigger: "INVOICE_OVERDUE",
    conditions: [],
    actions: [{ type: "PREPARE_REMINDER", params: { tone: "courtois" }, requiresConfirmation: true }],
  },
  {
    key: "prestation-terminee",
    name: "Prestation terminée → facture finale",
    description: "Propose la création de la facture finale après chaque prestation réalisée.",
    trigger: "SERVICE_COMPLETED",
    conditions: [],
    actions: [{ type: "PROPOSE_FINAL_INVOICE", params: {}, requiresConfirmation: true }],
  },
  {
    key: "fin-de-mois",
    name: "Fin de mois → rapport d'activité",
    description: "Compile chaque mois un rapport d'activité (revenus, impayés, dépenses, rendez-vous, recrutement).",
    trigger: "MONTH_END",
    conditions: [],
    actions: [{ type: "PREPARE_MONTHLY_REPORT", params: {}, requiresConfirmation: false }],
  },
]

// ---------------------------------------------------------------------------
// Helpers JSON (les champs conditions/actions sont sérialisés en base)
// ---------------------------------------------------------------------------

export function parseAutomationActions(value: string | null | undefined): AutomationActionSpec[] {
  try {
    const raw = (value ?? "[]").trim()
    const parsed: unknown = JSON.parse(raw === "{}" || raw === "" ? "[]" : raw)
    if (!Array.isArray(parsed)) return []
    const actions: AutomationActionSpec[] = []
    for (const entry of parsed) {
      if (!entry || typeof entry !== "object") continue
      const record = entry as Record<string, unknown>
      const type = record.type
      if (!isAutomationActionType(type)) continue
      const rawParams = record.params
      const params: Record<string, string> = {}
      if (rawParams && typeof rawParams === "object") {
        for (const [key, val] of Object.entries(rawParams as Record<string, unknown>)) {
          if (typeof val === "string" || typeof val === "number") {
            params[key] = String(val)
          }
        }
      }
      actions.push({
        type,
        params,
        requiresConfirmation: record.requiresConfirmation === true,
      })
    }
    return actions
  } catch {
    return []
  }
}

export function parseAutomationConditions(value: string | null | undefined): AutomationConditionSpec[] {
  try {
    const raw = (value ?? "{}").trim() || "{}"
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    const conditions: AutomationConditionSpec[] = []
    for (const entry of parsed) {
      if (!entry || typeof entry !== "object") continue
      const record = entry as Record<string, unknown>
      const field = typeof record.field === "string" ? record.field.trim() : ""
      const operator = record.operator
      const val = record.value
      if (
        field.length > 0 &&
        typeof operator === "string" &&
        ["equals", "not_equals", "contains", "greater_than", "less_than"].includes(operator) &&
        (typeof val === "string" || typeof val === "number")
      ) {
        conditions.push({
          field,
          operator: operator as AutomationConditionSpec["operator"],
          value: String(val),
        })
      }
    }
    return conditions
  } catch {
    return []
  }
}

/** Remplace les {{champs}} d'un texte par les valeurs du contexte d'événement. */
function interpolate(text: string, context: AutomationEventContext): string {
  return text.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (match, field: string) => {
    const value = context[field]
    return value === undefined ? match : String(value)
  })
}

/** Évalue les conditions d'une automatisation contre le contexte d'événement. */
export function evaluateAutomationConditions(
  conditions: AutomationConditionSpec[],
  context: AutomationEventContext
): { matched: boolean; failedField?: string } {
  for (const condition of conditions) {
    const actual = context[condition.field]
    if (actual === undefined) {
      return { matched: false, failedField: condition.field }
    }
    const actualText = String(actual)
    const actualNumber = typeof actual === "number" ? actual : Number.parseFloat(actualText)
    const expectedNumber = Number.parseFloat(condition.value)
    let ok = false
    switch (condition.operator) {
      case "equals":
        ok = actualText.toLowerCase() === condition.value.toLowerCase()
        break
      case "not_equals":
        ok = actualText.toLowerCase() !== condition.value.toLowerCase()
        break
      case "contains":
        ok = actualText.toLowerCase().includes(condition.value.toLowerCase())
        break
      case "greater_than":
        ok = Number.isFinite(actualNumber) && Number.isFinite(expectedNumber) && actualNumber > expectedNumber
        break
      case "less_than":
        ok = Number.isFinite(actualNumber) && Number.isFinite(expectedNumber) && actualNumber < expectedNumber
        break
    }
    if (!ok) {
      return { matched: false, failedField: condition.field }
    }
  }
  return { matched: true }
}

// ---------------------------------------------------------------------------
// Destinataires des notifications (cloisonnés par rôle)
// ---------------------------------------------------------------------------

const AUDIENCE_ROLES: Record<Exclude<AutomationAudience, "OWNER" | "CREATOR">, string[]> = {
  HR: ["OWNER", "ADMIN", "HR_MANAGER"],
  FINANCE: ["OWNER", "ADMIN", "FINANCE_MANAGER", "ACCOUNTANT"],
  PLANNING: ["OWNER", "ADMIN", "PLANNING_MANAGER"],
}

async function resolveAudienceUserIds(
  organizationId: string,
  audience: AutomationAudience,
  creatorId: string | null
): Promise<string[]> {
  if (audience === "OWNER") {
    const organization = await prisma.organization.findUnique({
      where: { id: organizationId },
      select: { ownerId: true },
    })
    return organization?.ownerId ? [organization.ownerId] : []
  }
  if (audience === "CREATOR") {
    return creatorId ? [creatorId] : []
  }
  const members = await prisma.organizationMember.findMany({
    where: { organizationId, isActive: true, role: { in: AUDIENCE_ROLES[audience] } },
    select: { userId: true },
  })
  const ids = members.map((member) => member.userId)
  // Le propriétaire reste informé de tout, par conception.
  const organization = await prisma.organization.findUnique({
    where: { id: organizationId },
    select: { ownerId: true },
  })
  if (organization?.ownerId && !ids.includes(organization.ownerId)) {
    ids.push(organization.ownerId)
  }
  return ids
}

async function notifyUsers(
  userIds: string[],
  organizationId: string,
  title: string,
  message: string,
  type: string,
  actionUrl: string
): Promise<number> {
  let count = 0
  for (const userId of userIds) {
    try {
      await prisma.notification.create({
        data: { userId, organizationId, title, message, type, actionUrl },
      })
      count += 1
    } catch {
      // Une notification perdue ne doit jamais bloquer l'automatisation.
    }
  }
  return count
}

// ---------------------------------------------------------------------------
// Exécution directe d'une action (après décision de validation humaine)
// ---------------------------------------------------------------------------

interface RunActionOutcome {
  status: "SUCCESS" | "FAILED" | "PENDING"
  summary: string
  error?: string
}

/** Exécute immédiatement une action déjà validée (ou sans validation requise). */
async function executeActionDirect(
  organizationId: string,
  automationName: string,
  action: AutomationActionSpec,
  context: AutomationEventContext,
  creatorId: string | null
): Promise<RunActionOutcome> {
  switch (action.type) {
    case "NOTIFY": {
      const audience = (
        Object.keys(AUTOMATION_AUDIENCES) as AutomationAudience[]
      ).includes(action.params.audience as AutomationAudience)
        ? (action.params.audience as AutomationAudience)
        : "OWNER"
      const userIds = await resolveAudienceUserIds(organizationId, audience, creatorId)
      const title = interpolate(action.params.title ?? "Automatisation OVYXORA AI", context)
      const message = interpolate(
        action.params.message ?? `L'automatisation « ${automationName} » s'est exécutée.`,
        context
      )
      const notified = await notifyUsers(userIds, organizationId, title, message, "INFO", "/business/automations")
      return {
        status: "SUCCESS",
        summary: `Notification ${audience} envoyée à ${notified} destinataire(s).`,
      }
    }

    case "CREATE_EMPLOYEE_DRAFT": {
      const userIds = await resolveAudienceUserIds(organizationId, "HR", creatorId)
      const name = String(context.candidateName ?? "le recrue")
      const offer = String(context.offerTitle ?? "poste non précisé")
      const notified = await notifyUsers(
        userIds,
        organizationId,
        `Dossier employé préparé : ${name}`,
        `Le dossier d'intégration de ${name} (poste : ${offer}) est prêt : vérifiez le contrat, la fiche de poste et l'invitation équipe dans OVYXORA. Consultez le centre d'automatisations pour l'historique.`,
        "INFO",
        "/business/equipe"
      )
      return {
        status: "SUCCESS",
        summary: `Dossier employé de ${name} préparé et transmis à ${notified} membre(s) RH.`,
      }
    }

    case "BOOKING_INVITE_MESSAGE": {
      const userIds = await resolveAudienceUserIds(organizationId, "CREATOR", creatorId)
      const who = String(context.candidateName ?? context.clientName ?? "le participant")
      const when = String(context.interviewDate ?? context.startTime ?? "date à confirmer")
      const what = String(context.offerTitle ?? context.serviceTitle ?? "rendez-vous")
      const notified = await notifyUsers(
        userIds,
        organizationId,
        "Invitation prête à envoyer",
        `Message d'invitation suggéré pour ${what} — ${who}, le ${when} : « Bonjour ${who}, nous vous confirmons notre rendez-vous « ${what} » prévu le ${when}. Un lien de visioconférence ou l'adresse du lieu vous sera partagé juste avant l'échange. »`,
        "INFO",
        "/business/automations"
      )
      return {
        status: "SUCCESS",
        summary: `Message d'invitation préparé (${notified} destinataire(s) interne(s)).`,
      }
    }

    case "REQUEST_DEPOSIT": {
      const userIds = await resolveAudienceUserIds(organizationId, "FINANCE", creatorId)
      const percent = Number.parseInt(action.params.percent ?? "30", 10) || 30
      const who = String(context.clientName ?? "le client")
      const amount = String(context.amount ?? "montant à définir")
      const currency = String(context.currency ?? "")
      const service = String(context.serviceTitle ?? context.invoiceNumber ?? "prestation")
      const notified = await notifyUsers(
        userIds,
        organizationId,
        `Demande d'acompte prête : ${service}`,
        `Demande d'acompte de ${percent} % préparée pour ${who} (référence : ${service}, base : ${amount} ${currency}). Créez la demande depuis CashFlow AI puis envoyez-la via SasPay.`,
        "INFO",
        "/business/cashflow"
      )
      return {
        status: "SUCCESS",
        summary: `Demande d'acompte (${percent} %) préparée pour ${service} et transmise à ${notified} membre(s) finance.`,
      }
    }

    case "PREPARE_REMINDER": {
      const organization = await prisma.organization.findUnique({
        where: { id: organizationId },
        select: { name: true, currency: true },
      })
      const currency = organization?.currency ?? String(context.currency ?? "XOF")
      const amount = typeof context.amount === "number" ? context.amount : Number.parseFloat(String(context.amount ?? "0")) || 0
      const daysLate = typeof context.daysLate === "number" ? context.daysLate : Number.parseInt(String(context.daysLate ?? "0"), 10) || 0
      const tone = action.params.tone === "ferme" ? "ferme" : "courtois"
      const draft = generateInvoiceReminder({
        orgName: organization?.name ?? "votre organisation",
        customerName: String(context.customerName ?? "Client"),
        invoiceNumber: String(context.invoiceNumber ?? "—"),
        amountLabel: `${amount.toLocaleString("fr-FR")} ${currency}`,
        dueDateLabel: String(context.dueDate ?? "échéance dépassée"),
        daysLate,
        tone,
      })
      const userIds = await resolveAudienceUserIds(organizationId, "FINANCE", creatorId)
      const notified = await notifyUsers(
        userIds,
        organizationId,
        `Relance ${tone} prête : ${context.invoiceNumber ?? "facture"}`,
        `Brouillon de relance ${tone} pour ${context.invoiceNumber ?? "la facture"} (${amount.toLocaleString("fr-FR")} ${currency}, ${daysLate} jour(s) de retard) :\n\nObjet : ${draft.subject}\n\n${draft.body}`,
        "INFO",
        "/business/cashflow"
      )
      return {
        status: "SUCCESS",
        summary: `Relance ${tone} préparée pour ${context.invoiceNumber ?? "la facture"} et transmise à ${notified} membre(s) finance.`,
      }
    }

    case "PROPOSE_FINAL_INVOICE": {
      const userIds = await resolveAudienceUserIds(organizationId, "FINANCE", creatorId)
      const service = String(context.serviceTitle ?? "prestation")
      const who = String(context.clientName ?? "le client")
      const notified = await notifyUsers(
        userIds,
        organizationId,
        `Facture finale proposée : ${service}`,
        `La prestation « ${service} » de ${who} est terminée. Créez la facture finale dans CashFlow AI puis envoyez-la au client (paiement SasPay disponible).`,
        "INFO",
        "/business/cashflow"
      )
      return {
        status: "SUCCESS",
        summary: `Proposition de facture finale (« ${service} ») transmise à ${notified} membre(s) finance.`,
      }
    }

    case "PREPARE_MONTHLY_REPORT": {
      const report = await buildMonthlyActivityReport(organizationId)
      const userIds = await resolveAudienceUserIds(organizationId, "OWNER", creatorId)
      await notifyUsers(
        userIds,
        organizationId,
        `Rapport d'activité — ${report.monthLabel}`,
        `Le rapport d'activité du mois est disponible : ${report.headline} Détail :\n${report.lines.map((line) => `· ${line}`).join("\n")}`,
        "INFO",
        "/business/automations"
      )
      return {
        status: "SUCCESS",
        summary: `Rapport d'activité ${report.monthLabel} généré : ${report.headline}`,
      }
    }

    default:
      return { status: "FAILED", summary: "Type d'action inconnu.", error: `UNKNOWN_TYPE:${action.type}` }
  }
}

/** Décision d'exécution : file de validation humaine ou exécution directe. */
async function executeAutomationAction(
  organizationId: string,
  automationName: string,
  action: AutomationActionSpec,
  context: AutomationEventContext,
  creatorId: string | null
): Promise<RunActionOutcome> {
  const requiresConfirmation =
    action.requiresConfirmation || FORCED_CONFIRMATION_TYPES.includes(action.type)

  if (requiresConfirmation) {
    const approvers = await resolveAudienceUserIds(organizationId, "OWNER", creatorId)
    await notifyUsers(
      approvers,
      organizationId,
      `Validation requise — ${automationName}`,
      `L'automatisation « ${automationName} » a produit une action ${AUTOMATION_ACTION_TYPES[action.type]} (déclencheur : ${context.triggerLabel ?? "événement"}). Les actions financières et RH exigent une validation humaine : approuvez ou refusez-la depuis le centre d'automatisations OVYXORA AI.`,
      "WARNING",
      "/business/automations"
    )
    return {
      status: "PENDING",
      summary: `Action ${action.type} mise en attente de validation humaine.`,
    }
  }

  try {
    return await executeActionDirect(organizationId, automationName, action, context, creatorId)
  } catch (error) {
    return {
      status: "FAILED",
      summary: "L'action a échoué.",
      error: error instanceof Error ? error.message : "Erreur inconnue",
    }
  }
}

// ---------------------------------------------------------------------------
// Rapport d'activité mensuel (action PREPARE_MONTHLY_REPORT)
// ---------------------------------------------------------------------------

export interface MonthlyActivityReport {
  monthLabel: string
  headline: string
  lines: string[]
}

export async function buildMonthlyActivityReport(organizationId: string): Promise<MonthlyActivityReport> {
  const now = new Date()
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1)
  const monthLabel = now.toLocaleDateString("fr-FR", { month: "long", year: "numeric" })

  const organization = await prisma.organization.findUnique({
    where: { id: organizationId },
    select: { currency: true },
  })
  const currency = organization?.currency ?? "XOF"

  const [paid, unpaid, overdueCount, expenses, bookingsCompleted, newApplications] = await Promise.all([
    prisma.invoice.aggregate({
      where: { organizationId, status: "PAID", type: "INVOICE", paidAt: { gte: monthStart } },
      _sum: { total: true },
    }),
    prisma.invoice.aggregate({
      where: { organizationId, status: { in: ["SENT", "OVERDUE"] }, type: "INVOICE" },
      _sum: { total: true },
    }),
    prisma.invoice.count({ where: { organizationId, status: "OVERDUE", type: "INVOICE" } }),
    prisma.expense.aggregate({
      where: { organizationId, date: { gte: monthStart } },
      _sum: { amount: true },
    }),
    prisma.booking.count({
      where: { organizationId, status: "COMPLETED", startTime: { gte: monthStart } },
    }),
    prisma.application.count({ where: { organizationId, createdAt: { gte: monthStart } } }),
  ])

  const fmt = (amount: number | null | undefined): string =>
    `${Math.round(amount ?? 0).toLocaleString("fr-FR")} ${currency}`

  const lines = [
    `Encaissements du mois : ${fmt(paid._sum?.total)}`,
    `Impayés en cours : ${fmt(unpaid._sum?.total)} (${overdueCount} facture(s) en retard)`,
    `Dépenses du mois : ${fmt(expenses._sum?.amount)}`,
    `Rendez-vous terminés : ${bookingsCompleted}`,
    `Nouvelles candidatures : ${newApplications}`,
  ]
  const headline = `${fmt(paid._sum?.total)} encaissés, ${fmt(unpaid._sum?.total)} en attente, ${bookingsCompleted} rendez-vous terminés.`

  return { monthLabel, headline, lines }
}

// ---------------------------------------------------------------------------
// Exécution complète d'une automatisation (actions ordonnées + historique)
// ---------------------------------------------------------------------------

interface AutomationRecord {
  id: string
  name: string
  actions: string
  createdById: string | null
}

async function runAutomation(
  organizationId: string,
  automation: AutomationRecord,
  triggerLabel: string,
  context: AutomationEventContext
): Promise<{ executed: number; pending: number; failed: number }> {
  const actions = parseAutomationActions(automation.actions)
  if (actions.length === 0) {
    await prisma.workflowLog.create({
      data: {
        automationId: automation.id,
        status: "SKIPPED",
        input: JSON.stringify({ ...context, triggerLabel }),
        output: JSON.stringify({ summary: "Aucune action configurée." }),
      },
    })
    return { executed: 0, pending: 0, failed: 0 }
  }

  let executed = 0
  let pending = 0
  let failed = 0

  for (const action of actions) {
    let outcome: RunActionOutcome
    try {
      outcome = await executeAutomationAction(
        organizationId,
        automation.name,
        action,
        { ...context, triggerLabel },
        automation.createdById
      )
    } catch (error) {
      outcome = {
        status: "FAILED",
        summary: "L'action a échoué.",
        error: error instanceof Error ? error.message : "Erreur inconnue",
      }
    }

    if (outcome.status === "PENDING") {
      pending += 1
      await prisma.workflowLog.create({
        data: {
          automationId: automation.id,
          status: "PENDING",
          input: JSON.stringify({
            ...context,
            triggerLabel,
            actionType: action.type,
            actionParams: action.params,
          }),
          output: JSON.stringify({ summary: outcome.summary, requiresConfirmation: true }),
        },
      })
    } else if (outcome.status === "FAILED") {
      failed += 1
      await prisma.workflowLog.create({
        data: {
          automationId: automation.id,
          status: "FAILED",
          input: JSON.stringify({ ...context, triggerLabel, actionType: action.type }),
          output: JSON.stringify({ summary: outcome.summary }),
          error: outcome.error ?? "Erreur inconnue",
        },
      })
    } else {
      executed += 1
      await prisma.workflowLog.create({
        data: {
          automationId: automation.id,
          status: "SUCCESS",
          input: JSON.stringify({ ...context, triggerLabel, actionType: action.type }),
          output: JSON.stringify({ summary: outcome.summary }),
        },
      })
    }
  }

  await prisma.workflowAutomation.update({
    where: { id: automation.id },
    data: {
      lastRunAt: new Date(),
      runCount: { increment: 1 },
    },
  })

  return { executed, pending, failed }
}

// ---------------------------------------------------------------------------
// Point d'entrée : dispatch d'un déclencheur (ne lève JAMAIS d'exception)
// ---------------------------------------------------------------------------

export interface AutomationDispatchResult {
  matched: number
  executed: number
  pending: number
  failed: number
}

export async function dispatchAutomationTrigger(
  organizationId: string,
  trigger: AutomationTrigger,
  context: AutomationEventContext
): Promise<AutomationDispatchResult> {
  const empty: AutomationDispatchResult = { matched: 0, executed: 0, pending: 0, failed: 0 }
  try {
    if (NON_EVENT_TRIGGERS.includes(trigger)) {
      return empty
    }

    const automations = await prisma.workflowAutomation.findMany({
      where: { organizationId, trigger, isActive: true },
      orderBy: { createdAt: "asc" },
      take: 20,
    })
    if (automations.length === 0) {
      return empty
    }

    const fullContext: AutomationEventContext = {
      ...context,
      organizationId,
      triggerLabel: AUTOMATION_TRIGGERS[trigger],
    }
    const result: AutomationDispatchResult = { ...empty, matched: automations.length }

    for (const automation of automations) {
      const conditions = parseAutomationConditions(automation.conditions)
      if (!evaluateAutomationConditions(conditions, fullContext).matched) {
        await prisma.workflowLog.create({
          data: {
            automationId: automation.id,
            status: "SKIPPED",
            input: JSON.stringify(fullContext),
            output: JSON.stringify({ summary: "Conditions non remplies — exécution ignorée." }),
          },
        })
        continue
      }
      const outcome = await runAutomation(organizationId, automation, AUTOMATION_TRIGGERS[trigger], fullContext)
      result.executed += outcome.executed
      result.pending += outcome.pending
      result.failed += outcome.failed
    }

    await logAudit({
      userId: null,
      organizationId,
      action: AUDIT_ACTIONS.AUTOMATION_EXECUTED,
      entityType: "WorkflowAutomation",
      details: { trigger, ...result },
    }).catch(() => {
      // L'audit ne doit jamais bloquer le dispatch.
    })

    return result
  } catch {
    // Règle d'or : un échec du moteur d'automatisations ne doit JAMAIS
    // impacter l'action métier qui l'a appelé.
    return empty
  }
}

// ---------------------------------------------------------------------------
// Fin de mois : exécution paresseuse (lazy) des rapports mensuels
// ---------------------------------------------------------------------------

function monthLabelOf(date: Date): string {
  return date.toLocaleDateString("fr-FR", { month: "long", year: "numeric" })
}

/**
 * Exécute les automatisations MONTH_END arrivées à échéance (un passage par
 * mois civil). Appelée en toute sécurité depuis la page des automatisations.
 */
export async function runDueMonthEndAutomations(organizationId: string): Promise<number> {
  try {
    const now = new Date()
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1)
    const due = await prisma.workflowAutomation.findMany({
      where: {
        organizationId,
        trigger: "MONTH_END",
        isActive: true,
        OR: [{ lastRunAt: null }, { lastRunAt: { lt: monthStart } }],
      },
      take: 10,
    })
    let count = 0
    for (const automation of due) {
      await runAutomation(organizationId, automation, AUTOMATION_TRIGGERS.MONTH_END, {
        organizationId,
        month: monthLabelOf(monthStart),
      })
      count += 1
    }
    return count
  } catch {
    return 0
  }
}

// ---------------------------------------------------------------------------
// Exécution manuelle (bouton « Exécuter maintenant ») & approbations
// ---------------------------------------------------------------------------

/** Exécute immédiatement une automatisation avec un contexte minimal. */
export async function runAutomationManually(
  organizationId: string,
  automationId: string
): Promise<{ ok: boolean; message: string }> {
  try {
    const automation = await prisma.workflowAutomation.findUnique({
      where: { id: automationId },
      select: {
        id: true,
        organizationId: true,
        name: true,
        trigger: true,
        actions: true,
        createdById: true,
        isActive: true,
      },
    })
    if (!automation || automation.organizationId !== organizationId) {
      return { ok: false, message: "Automatisation introuvable dans votre organisation." }
    }
    if (!automation.isActive) {
      return { ok: false, message: "Cette automatisation est désactivée. Activez-la avant de l'exécuter." }
    }
    const outcome = await runAutomation(organizationId, automation, "Exécution manuelle", {
      organizationId,
      month: monthLabelOf(new Date()),
    })
    const parts: string[] = []
    if (outcome.executed > 0) parts.push(`${outcome.executed} action(s) exécutée(s)`)
    if (outcome.pending > 0) parts.push(`${outcome.pending} action(s) en attente de validation`)
    if (outcome.failed > 0) parts.push(`${outcome.failed} échec(s)`)
    return {
      ok: true,
      message: parts.length > 0 ? `Exécution terminée : ${parts.join(", ")}.` : "Aucune action n'était à exécuter.",
    }
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? `Échec de l'exécution : ${error.message}` : "Échec de l'exécution.",
    }
  }
}

/**
 * Approuve une action en attente (WorkflowLog PENDING) : rejoue l'action
 * stockée avec le contexte d'origine, en exécution directe (la validation
 * humaine a été donnée — plus aucun passage par la file).
 */
export async function approvePendingWorkflowAction(
  organizationId: string,
  logId: string,
  approverId: string,
  approverName: string
): Promise<{ ok: boolean; message: string }> {
  try {
    const log = await prisma.workflowLog.findUnique({
      where: { id: logId },
      include: { automation: { select: { id: true, organizationId: true, name: true, createdById: true } } },
    })
    if (!log || log.automation.organizationId !== organizationId) {
      return { ok: false, message: "Validation introuvable dans votre organisation." }
    }
    if (log.status !== "PENDING") {
      return { ok: false, message: "Cette demande a déjà été traitée." }
    }

    const input = JSON.parse(log.input || "{}") as Record<string, unknown>
    const actionType = typeof input.actionType === "string" ? input.actionType : ""
    const actionParams: Record<string, string> = {}
    const rawParams = input.actionParams
    if (rawParams && typeof rawParams === "object") {
      for (const [key, val] of Object.entries(rawParams as Record<string, unknown>)) {
        if (typeof val === "string" || typeof val === "number") actionParams[key] = String(val)
      }
    }
    const context: AutomationEventContext = {}
    for (const [key, val] of Object.entries(input)) {
      if (key === "actionType" || key === "actionParams") continue
      if (typeof val === "string" || typeof val === "number") context[key] = val
    }

    const action: AutomationActionSpec = {
      type: isAutomationActionType(actionType) ? actionType : "NOTIFY",
      params: actionParams,
      requiresConfirmation: false,
    }

    let outcome: RunActionOutcome
    try {
      outcome = await executeActionDirect(
        organizationId,
        log.automation.name,
        action,
        { ...context, triggerLabel: `${context.triggerLabel ?? "événement"} (validé par ${approverName})` },
        log.automation.createdById
      )
    } catch (error) {
      outcome = {
        status: "FAILED",
        summary: "L'action approuvée a échoué.",
        error: error instanceof Error ? error.message : "Erreur inconnue",
      }
    }

    await prisma.workflowLog.update({
      where: { id: log.id },
      data: {
        status: outcome.status === "FAILED" ? "FAILED" : "SUCCESS",
        output: JSON.stringify({ summary: `Approuvé par ${approverName} — ${outcome.summary}` }),
        error: outcome.error ?? null,
      },
    })

    await logAudit({
      userId: approverId,
      organizationId,
      action: AUDIT_ACTIONS.AUTOMATION_APPROVAL_DECIDED,
      entityType: "WorkflowLog",
      entityId: log.id,
      details: { decision: "APPROVED", automation: log.automation.name, actionType: action.type },
    })

    return { ok: true, message: `Action approuvée : ${outcome.summary}` }
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? `Échec de l'approbation : ${error.message}` : "Échec de l'approbation.",
    }
  }
}

/** Refuse une action en attente (traçabilité complète conservée). */
export async function rejectPendingWorkflowAction(
  organizationId: string,
  logId: string,
  approverId: string,
  approverName: string,
  reason: string
): Promise<{ ok: boolean; message: string }> {
  try {
    const log = await prisma.workflowLog.findUnique({
      where: { id: logId },
      include: { automation: { select: { organizationId: true, name: true } } },
    })
    if (!log || log.automation.organizationId !== organizationId) {
      return { ok: false, message: "Validation introuvable dans votre organisation." }
    }
    if (log.status !== "PENDING") {
      return { ok: false, message: "Cette demande a déjà été traitée." }
    }

    await prisma.workflowLog.update({
      where: { id: log.id },
      data: {
        status: "SKIPPED",
        output: JSON.stringify({
          summary: `Refusé par ${approverName}${reason ? ` — motif : ${reason}` : "."}`,
        }),
      },
    })

    await logAudit({
      userId: approverId,
      organizationId,
      action: AUDIT_ACTIONS.AUTOMATION_APPROVAL_DECIDED,
      entityType: "WorkflowLog",
      entityId: log.id,
      details: { decision: "REJECTED", automation: log.automation.name, reason },
    })

    return { ok: true, message: "Action refusée et consignée dans l'historique." }
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? `Échec du refus : ${error.message}` : "Échec du refus.",
    }
  }
}
