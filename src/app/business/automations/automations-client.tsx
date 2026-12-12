"use client"

import { useEffect, useMemo, useState, useActionState, useTransition } from "react"
import {
  BadgeCheck,
  CircleAlert,
  CircleCheck,
  Clock,
  FileText,
  ListChecks,
  Pause,
  Pencil,
  Play,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
  Workflow,
  X,
} from "lucide-react"
import {
  decidePendingAutomationAction,
  deleteAutomationAction,
  loadAutomationsDataAction,
  runAutomationNowAction,
  saveAutomationAction,
  toggleAutomationAction,
} from "@/lib/actions/automations"
import type { AutomationActionState, AutomationListItem, AutomationsData } from "@/lib/actions/types"
import type { AutomationTemplate } from "@/lib/ai/automations"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Dialog } from "@/components/ui/dialog"
import { FormButton } from "@/components/ui/form-button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select } from "@/components/ui/select"

/**
 * OVYXORA — Interface client du centre d'automatisations OVYXORA AI (Étape 5).
 * Liste des scénarios, modèles prêts à l'emploi (table 8.5), validations
 * humaines des actions financières/RH et historique d'exécution. Les
 * permissions sont revérifiées côté serveur dans chaque action.
 */

const INITIAL_STATE: AutomationActionState = { error: null, success: null }

interface ActionDraft {
  type: string
  params: Record<string, string>
  requiresConfirmation: boolean
}

interface ConditionDraft {
  field: string
  operator: string
  value: string
}

/** Champs de contexte courants (datalist du constructeur de conditions). */
const COMMON_FIELDS = [
  "candidateName",
  "candidateEmail",
  "offerTitle",
  "aiScore",
  "clientName",
  "serviceTitle",
  "startTime",
  "invoiceNumber",
  "customerName",
  "amount",
  "currency",
  "daysLate",
]

const OPERATOR_LABELS: Record<string, string> = {
  equals: "est égal à",
  not_equals: "est différent de",
  contains: "contient",
  greater_than: "est supérieur à",
  less_than: "est inférieur à",
}

const LOG_STATUS_BADGES: Record<string, { variant: "success" | "danger" | "warning" | "muted"; label: string }> = {
  SUCCESS: { variant: "success", label: "Réussie" },
  FAILED: { variant: "danger", label: "Échec" },
  SKIPPED: { variant: "muted", label: "Ignorée" },
  PENDING: { variant: "warning", label: "À valider" },
}

export interface AutomationsViewProps {
  organizationId: string
  organizationName: string
  canManage: boolean
  initialData: AutomationsData
  templates: AutomationTemplate[]
  triggerLabels: Record<string, string>
  actionTypes: Record<string, string>
  audiences: Record<string, string>
}

export function AutomationsView({
  organizationId,
  organizationName,
  canManage,
  initialData,
  templates,
  triggerLabels,
  actionTypes,
  audiences,
}: AutomationsViewProps) {
  const [data, setData] = useState<AutomationsData>(initialData)
  const [feedback, setFeedback] = useState<{ kind: "success" | "error"; message: string } | null>(null)
  const [pendingAction, startAction] = useTransition()

  // Dialog de création / modification
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<AutomationListItem | null>(null)
  const [name, setName] = useState("")
  const [description, setDescription] = useState("")
  const [trigger, setTrigger] = useState("NEW_CANDIDATE")
  const [isActive, setIsActive] = useState(true)
  const [conditions, setConditions] = useState<ConditionDraft[]>([])
  const [actions, setActions] = useState<ActionDraft[]>([])
  const [payload, setPayload] = useState("")

  const [saveState, saveFormAction] = useActionState(saveAutomationAction, INITIAL_STATE)

  // Synchronisation du payload sérialisé (schémas Zod côté serveur).
  useEffect(() => {
    setPayload(
      JSON.stringify({
        organizationId,
        id: editing?.id ?? "",
        name,
        description,
        trigger,
        conditions: conditions.filter((condition) => condition.field && condition.value),
        actions: actions.map((action) => ({
          type: action.type,
          params: action.params,
          requiresConfirmation: action.requiresConfirmation,
        })),
        isActive,
      })
    )
  }, [organizationId, editing, name, description, trigger, conditions, actions, isActive])

  // Fermeture du dialog + rafraîchissement après une sauvegarde réussie.
  useEffect(() => {
    if (saveState.success) {
      setDialogOpen(false)
      setFeedback({ kind: "success", message: saveState.success })
      refresh()
    } else if (saveState.error) {
      setFeedback({ kind: "error", message: saveState.error })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [saveState])

  async function refresh() {
    const result = await loadAutomationsDataAction(organizationId)
    if (result.ok && result.data) {
      setData(result.data)
    }
  }

  /** Actions serveur : signature (prevState, formData) comme useActionState. */
  function runMutation(
    fn: (prevState: AutomationActionState, formData: FormData) => Promise<AutomationActionState>,
    fields: Record<string, string>
  ) {
    startAction(async () => {
      const formData = new FormData()
      for (const [key, value] of Object.entries(fields)) {
        formData.set(key, value)
      }
      const result = await fn(INITIAL_STATE, formData)
      setFeedback(
        result.error
          ? { kind: "error", message: result.error }
          : result.success
            ? { kind: "success", message: result.success }
            : null
      )
      if (!result.error) {
        await refresh()
      }
    })
  }

  function openCreateDialog() {
    setEditing(null)
    setName("")
    setDescription("")
    setTrigger("NEW_CANDIDATE")
    setIsActive(true)
    setConditions([])
    setActions([{ type: "NOTIFY", params: { audience: "OWNER", title: "", message: "" }, requiresConfirmation: false }])
    setDialogOpen(true)
  }

  function openEditDialog(automation: AutomationListItem) {
    setEditing(automation)
    setName(automation.name)
    setDescription(automation.description)
    setTrigger(automation.trigger)
    setIsActive(automation.isActive)
    setConditions(automation.conditions.map((condition) => ({ ...condition })))
    setActions(
      automation.actions.length > 0
        ? automation.actions.map((action) => ({ ...action, params: { ...action.params } }))
        : [{ type: "NOTIFY", params: { audience: "OWNER", title: "", message: "" }, requiresConfirmation: false }]
    )
    setDialogOpen(true)
  }

  function useTemplate(template: AutomationTemplate) {
    setEditing(null)
    setName(template.name)
    setDescription(template.description)
    setTrigger(template.trigger)
    setIsActive(true)
    setConditions(template.conditions.map((condition) => ({ ...condition })))
    setActions(template.actions.map((action) => ({ ...action, params: { ...action.params } })))
    setDialogOpen(true)
  }

  function updateAction(index: number, patch: Partial<ActionDraft>) {
    setActions((current) =>
      current.map((action, position) => (position === index ? { ...action, ...patch } : action))
    )
  }

  const stats = useMemo(() => {
    const activeCount = data.automations.filter((automation) => automation.isActive).length
    const totalRuns = data.automations.reduce((sum, automation) => sum + automation.runCount, 0)
    return { activeCount, totalRuns, pendingCount: data.pending.length }
  }, [data])

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      {/* En-tête */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-[#172554]">
            <Workflow className="h-6 w-6 text-[#F59E0B]" />
            Automatisations OVYXORA AI
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            Scénarios intermodules de {organizationName} : déclencheur, conditions, actions —
            avec validation humaine des actions financières et RH.
          </p>
        </div>
        {canManage ? (
          <Button onClick={openCreateDialog} className="gap-2 bg-[#172554] text-white hover:bg-[#1e2f6e]">
            <Plus className="size-4" /> Nouvelle automatisation
          </Button>
        ) : (
          <Badge variant="muted" className="gap-1.5">
            <ShieldCheck className="size-3" /> Consultation seule
          </Badge>
        )}
      </div>

      {/* Bandeau de retour */}
      {feedback ? (
        <div
          role="status"
          className={`mt-5 flex items-start gap-2 rounded-xl border p-3.5 text-sm ${
            feedback.kind === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-red-800"
          }`}
        >
          {feedback.kind === "success" ? (
            <CircleCheck className="mt-0.5 size-4 shrink-0" />
          ) : (
            <CircleAlert className="mt-0.5 size-4 shrink-0" />
          )}
          <span className="flex-1">{feedback.message}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-current opacity-60 hover:opacity-100"
            aria-label="Fermer"
          >
            <X className="size-4" />
          </button>
        </div>
      ) : null}

      {/* Indicateurs */}
      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="flex items-center gap-3 p-5">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#172554]">
              <Workflow className="size-5 text-[#F59E0B]" />
            </span>
            <div>
              <p className="text-2xl font-bold text-[#172554]">{stats.activeCount}</p>
              <p className="text-xs text-slate-600">automatisation(s) active(s) sur {data.automations.length}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 p-5">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#172554]">
              <BadgeCheck className="size-5 text-[#F59E0B]" />
            </span>
            <div>
              <p className="text-2xl font-bold text-[#172554]">{stats.pendingCount}</p>
              <p className="text-xs text-slate-600">validation(s) humaine(s) en attente</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 p-5">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#172554]">
              <Sparkles className="size-5 text-[#F59E0B]" />
            </span>
            <div>
              <p className="text-2xl font-bold text-[#172554]">{stats.totalRuns}</p>
              <p className="text-xs text-slate-600">exécution(s) depuis la création</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Validations humaines en attente */}
      {data.pending.length > 0 ? (
        <Card className="mt-6 border-amber-200">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base text-[#172554]">
              <ShieldCheck className="size-5 text-[#F59E0B]" />
              Validations humaines requises
            </CardTitle>
            <CardDescription>
              Actions financières ou RH préparées par vos automatisations : approuvez pour exécuter,
              refusez pour consigner.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {data.pending.map((item) => (
              <div
                key={item.id}
                className="flex flex-col gap-3 rounded-xl border border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#172554]">
                    {item.automationName} — {actionTypes[item.actionType] ?? item.actionType}
                  </p>
                  <p className="mt-1 line-clamp-2 text-xs text-slate-600">{item.summary}</p>
                  <p className="mt-1 text-xs text-slate-500">
                    Déclencheur : {item.triggerLabel} · {new Date(item.createdAt).toLocaleString("fr-FR")}
                  </p>
                </div>
                {canManage ? (
                  <div className="flex shrink-0 gap-2">
                    <Button
                      size="sm"
                      disabled={pendingAction}
                      onClick={() =>
                        runMutation(decidePendingAutomationAction, {
                          organizationId,
                          logId: item.id,
                          decision: "approve",
                          reason: "",
                        })
                      }
                      className="gap-1.5 bg-emerald-600 text-white hover:bg-emerald-700"
                    >
                      <CircleCheck className="size-4" /> Approuver
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={pendingAction}
                      onClick={() =>
                        runMutation(decidePendingAutomationAction, {
                          organizationId,
                          logId: item.id,
                          decision: "reject",
                          reason: "Refusé depuis le centre d'automatisations",
                        })
                      }
                      className="gap-1.5"
                    >
                      <X className="size-4" /> Refuser
                    </Button>
                  </div>
                ) : null}
              </div>
            ))}
          </CardContent>
        </Card>
      ) : null}

      {/* Liste des automatisations */}
      <Card className="mt-6">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base text-[#172554]">
            <ListChecks className="size-5 text-[#F59E0B]" />
            Vos scénarios
          </CardTitle>
          <CardDescription>
            Désactivez instantanément un scénario : aucun déclencheur ne l'exécutera plus.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {data.automations.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-600">
              Aucune automatisation pour le moment — partez d&apos;un modèle prêt à l&apos;emploi ci-dessous.
            </p>
          ) : (
            data.automations.map((automation) => (
              <div
                key={automation.id}
                className="rounded-xl border border-slate-200 p-4 transition-colors hover:border-slate-300"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-bold text-[#172554]">{automation.name}</h3>
                      <Badge variant={automation.isActive ? "success" : "muted"}>
                        {automation.isActive ? "Active" : "En pause"}
                      </Badge>
                      {automation.actions.some((action) => action.requiresConfirmation) ? (
                        <Badge variant="amber" className="gap-1">
                          <ShieldCheck className="size-3" /> Validation humaine
                        </Badge>
                      ) : null}
                    </div>
                    {automation.description ? (
                      <p className="mt-1 text-xs text-slate-600">{automation.description}</p>
                    ) : null}
                    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                      <span className="flex items-center gap-1">
                        <Sparkles className="size-3" /> Déclencheur : {automation.triggerLabel}
                      </span>
                      <span>
                        {automation.conditions.length > 0
                          ? `${automation.conditions.length} condition(s)`
                          : "Sans condition"}
                      </span>
                      <span>{automation.actions.length} action(s)</span>
                      <span>{automation.runCount} exécution(s)</span>
                      {automation.lastRunAt ? (
                        <span className="flex items-center gap-1">
                          <Clock className="size-3" /> Dernière :{" "}
                          {new Date(automation.lastRunAt).toLocaleString("fr-FR")}
                        </span>
                      ) : (
                        <span>Jamais exécutée</span>
                      )}
                    </div>
                    {automation.actions.length > 0 ? (
                      <ul className="mt-2 space-y-1">
                        {automation.actions.map((action, index) => (
                          <li key={index} className="flex items-center gap-1.5 text-xs text-slate-600">
                            <span className="size-1.5 rounded-full bg-[#F59E0B]" />
                            {actionTypes[action.type] ?? action.type}
                            {action.requiresConfirmation ? " (validation humaine)" : ""}
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </div>
                  {canManage ? (
                    <div className="flex shrink-0 flex-wrap gap-1.5">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={pendingAction}
                        onClick={() =>
                          runMutation(toggleAutomationAction, {
                            organizationId,
                            automationId: automation.id,
                          })
                        }
                        className="gap-1.5"
                      >
                        {automation.isActive ? <Pause className="size-4" /> : <Play className="size-4" />}
                        {automation.isActive ? "Désactiver" : "Activer"}
                      </Button>
                      {automation.trigger === "MANUAL" ? (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={pendingAction || !automation.isActive}
                          onClick={() =>
                            runMutation(runAutomationNowAction, {
                              organizationId,
                              automationId: automation.id,
                            })
                          }
                          className="gap-1.5"
                        >
                          <Play className="size-4" /> Exécuter
                        </Button>
                      ) : null}
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={pendingAction}
                        onClick={() => openEditDialog(automation)}
                        className="gap-1.5"
                      >
                        <Pencil className="size-4" /> Modifier
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={pendingAction}
                        onClick={() => {
                          if (window.confirm(`Supprimer définitivement « ${automation.name} » et son historique ?`)) {
                            runMutation(deleteAutomationAction, {
                              organizationId,
                              automationId: automation.id,
                            })
                          }
                        }}
                        className="gap-1.5 text-red-600 hover:bg-red-50 hover:text-red-700"
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </div>
                  ) : null}
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      {/* Modèles prêts à l'emploi */}
      {canManage ? (
        <Card className="mt-6">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base text-[#172554]">
              <Sparkles className="size-5 text-[#F59E0B]" />
              Modèles prêts à l&apos;emploi
            </CardTitle>
            <CardDescription>
              Les 9 scénarios types du cahier des charges OVYXORA : cliquez pour préremplir puis
              ajuster.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {templates.map((template) => (
              <div key={template.key} className="flex flex-col rounded-xl border border-slate-200 p-4">
                <Badge variant="navy" className="w-fit gap-1 text-[10px]">
                  {triggerLabels[template.trigger] ?? template.trigger}
                </Badge>
                <h3 className="mt-2 text-sm font-bold text-[#172554]">{template.name}</h3>
                <p className="mt-1 flex-1 text-xs leading-relaxed text-slate-600">{template.description}</p>
                <Button
                  size="sm"
                  variant="outline"
                  className="mt-3 w-fit gap-1.5"
                  onClick={() => useTemplate(template)}
                >
                  <Plus className="size-3.5" /> Utiliser ce modèle
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      ) : null}

      {/* Historique d'exécution */}
      <Card className="mt-6">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base text-[#172554]">
            <FileText className="size-5 text-[#F59E0B]" />
            Historique d&apos;exécution
          </CardTitle>
          <CardDescription>
            Les 30 derniers passages : succès, échecs avec erreur, ignorés (conditions non remplies).
          </CardDescription>
        </CardHeader>
        <CardContent>
          {data.logs.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-600">
              Aucune exécution enregistrée pour le moment.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {data.logs.map((log) => {
                const badge = LOG_STATUS_BADGES[log.status] ?? LOG_STATUS_BADGES.SKIPPED
                return (
                  <li key={log.id} className="flex flex-col gap-1 py-3 sm:flex-row sm:items-start sm:gap-3">
                    <Badge variant={badge.variant} className="w-fit shrink-0">
                      {badge.label}
                    </Badge>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-[#172554]">{log.automationName}</p>
                      <p className="text-xs text-slate-600">{log.summary}</p>
                      {log.error ? (
                        <p className="mt-0.5 text-xs text-red-600">Erreur : {log.error}</p>
                      ) : null}
                    </div>
                    <span className="shrink-0 text-xs text-slate-500">
                      {new Date(log.createdAt).toLocaleString("fr-FR")}
                    </span>
                  </li>
                )
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* Dialog de création / modification */}
      <Dialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        title={editing ? `Modifier « ${editing.name} »` : "Nouvelle automatisation"}
        description="Déclencheur, conditions, actions : le scénario s'exécute uniquement sur vos données et sous vos permissions."
        className="max-w-2xl"
      >
        <form action={saveFormAction} className="space-y-5">
          <input type="hidden" name="payload" value={payload} />

          <div className="space-y-1.5">
            <Label htmlFor="automation-name">Nom du scénario</Label>
            <Input
              id="automation-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Ex. : Facture en retard → préparer une relance"
              required
              minLength={3}
              maxLength={80}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="automation-description">Description (optionnelle)</Label>
            <Input
              id="automation-description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="À quoi sert ce scénario ?"
              maxLength={300}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="automation-trigger">Déclencheur</Label>
            <Select
              id="automation-trigger"
              value={trigger}
              onChange={(event) => setTrigger(event.target.value)}
            >
              {Object.entries(triggerLabels).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </div>

          {/* Conditions */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label>Conditions (toutes obligatoires)</Label>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="gap-1"
                disabled={conditions.length >= 5}
                onClick={() =>
                  setConditions((current) => [...current, { field: "", operator: "equals", value: "" }])
                }
              >
                <Plus className="size-3.5" /> Ajouter
              </Button>
            </div>
            {conditions.length === 0 ? (
              <p className="text-xs text-slate-500">
                Aucune condition : le scénario s&apos;exécute à chaque déclenchement.
              </p>
            ) : (
              <div className="space-y-2">
                {conditions.map((condition, index) => (
                  <div key={index} className="flex flex-wrap items-center gap-2">
                    <Input
                      list="automation-fields"
                      value={condition.field}
                      onChange={(event) =>
                        setConditions((current) =>
                          current.map((item, position) =>
                            position === index ? { ...item, field: event.target.value } : item
                          )
                        )
                      }
                      placeholder="Champ (ex. : amount)"
                      className="w-44"
                    />
                    <Select
                      value={condition.operator}
                      onChange={(event) =>
                        setConditions((current) =>
                          current.map((item, position) =>
                            position === index ? { ...item, operator: event.target.value } : item
                          )
                        )
                      }
                      className="w-40"
                    >
                      {Object.entries(OPERATOR_LABELS).map(([value, label]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </Select>
                    <Input
                      value={condition.value}
                      onChange={(event) =>
                        setConditions((current) =>
                          current.map((item, position) =>
                            position === index ? { ...item, value: event.target.value } : item
                          )
                        )
                      }
                      placeholder="Valeur attendue"
                      className="w-40"
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      aria-label="Supprimer la condition"
                      onClick={() =>
                        setConditions((current) => current.filter((_, position) => position !== index))
                      }
                    >
                      <X className="size-4" />
                    </Button>
                  </div>
                ))}
                <datalist id="automation-fields">
                  {COMMON_FIELDS.map((field) => (
                    <option key={field} value={field} />
                  ))}
                </datalist>
              </div>
            )}
          </div>

          {/* Actions */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label>Actions (dans l&apos;ordre)</Label>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="gap-1"
                disabled={actions.length >= 6}
                onClick={() =>
                  setActions((current) => [
                    ...current,
                    { type: "NOTIFY", params: { audience: "OWNER", title: "", message: "" }, requiresConfirmation: false },
                  ])
                }
              >
                <Plus className="size-3.5" /> Ajouter
              </Button>
            </div>
            <div className="space-y-3">
              {actions.map((action, index) => (
                <div key={index} className="rounded-xl border border-slate-200 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <Select
                      value={action.type}
                      onChange={(event) => updateAction(index, { type: event.target.value, params: {} })}
                      className="max-w-sm flex-1"
                    >
                      {Object.entries(actionTypes).map(([value, label]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </Select>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      aria-label="Supprimer l'action"
                      onClick={() =>
                        setActions((current) => current.filter((_, position) => position !== index))
                      }
                    >
                      <X className="size-4" />
                    </Button>
                  </div>

                  {action.type === "NOTIFY" ? (
                    <div className="mt-3 space-y-2">
                      <Select
                        value={action.params.audience ?? "OWNER"}
                        onChange={(event) =>
                          updateAction(index, { params: { ...action.params, audience: event.target.value } })
                        }
                      >
                        {Object.entries(audiences).map(([value, label]) => (
                          <option key={value} value={value}>
                            {label}
                          </option>
                        ))}
                      </Select>
                      <Input
                        value={action.params.title ?? ""}
                        onChange={(event) =>
                          updateAction(index, { params: { ...action.params, title: event.target.value } })
                        }
                        placeholder="Titre de la notification — variables : {{candidateName}}, {{invoiceNumber}}…"
                      />
                      <textarea
                        value={action.params.message ?? ""}
                        onChange={(event) =>
                          updateAction(index, { params: { ...action.params, message: event.target.value } })
                        }
                        placeholder="Message de la notification (variables {{champ}} interpolées depuis l'événement)"
                        rows={3}
                        className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm shadow-xs outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40"
                      />
                    </div>
                  ) : null}

                  {action.type === "REQUEST_DEPOSIT" ? (
                    <div className="mt-3">
                      <Input
                        type="number"
                        min={1}
                        max={90}
                        value={action.params.percent ?? "30"}
                        onChange={(event) =>
                          updateAction(index, { params: { ...action.params, percent: event.target.value } })
                        }
                        placeholder="Pourcentage d'acompte (ex. : 30)"
                      />
                    </div>
                  ) : null}

                  {action.type === "PREPARE_REMINDER" ? (
                    <div className="mt-3">
                      <Select
                        value={action.params.tone ?? "courtois"}
                        onChange={(event) =>
                          updateAction(index, { params: { ...action.params, tone: event.target.value } })
                        }
                      >
                        <option value="courtois">Ton courtois</option>
                        <option value="ferme">Ton ferme</option>
                      </Select>
                    </div>
                  ) : null}

                  {["CREATE_EMPLOYEE_DRAFT", "BOOKING_INVITE_MESSAGE", "PROPOSE_FINAL_INVOICE", "PREPARE_MONTHLY_REPORT"].includes(
                    action.type
                  ) ? (
                    <p className="mt-3 text-xs text-slate-500">
                      Cette action n&apos;a pas de paramètre : elle s&apos;appuie sur le contexte de
                      l&apos;événement déclencheur.
                    </p>
                  ) : null}

                  <label className="mt-3 flex items-start gap-2 text-xs text-slate-600">
                    <input
                      type="checkbox"
                      checked={action.requiresConfirmation}
                      onChange={(event) =>
                        updateAction(index, { requiresConfirmation: event.target.checked })
                      }
                      className="mt-0.5 size-4 accent-[#F59E0B]"
                    />
                    <span>
                      Exiger une validation humaine avant exécution — les actions financières et RH
                      l&apos;imposent de toute façon (politique OVYXORA).
                    </span>
                  </label>
                </div>
              ))}
            </div>
          </div>

          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(event) => setIsActive(event.target.checked)}
              className="size-4 accent-[#F59E0B]"
            />
            Automatisation active dès l&apos;enregistrement
          </label>

          {saveState.error ? (
            <p className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-2.5 text-sm text-red-700">
              <CircleAlert className="size-4 shrink-0" /> {saveState.error}
            </p>
          ) : null}

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
              Annuler
            </Button>
            <FormButton
              pendingLabel="Enregistrement…"
              className="gap-1.5 bg-[#172554] text-white hover:bg-[#1e2f6e]"
            >
              {editing ? "Enregistrer les modifications" : "Créer l'automatisation"}
            </FormButton>
          </div>
        </form>
      </Dialog>
    </div>
  )
}
