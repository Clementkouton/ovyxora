"use client"

import { useMemo, useState } from "react"
import {
  CalendarClock,
  Check,
  Copy,
  Gauge,
  Loader2,
  MessageSquareText,
  ShieldAlert,
  Sparkles,
  Wand2,
} from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select } from "@/components/ui/select"
import { Tabs } from "@/components/ui/tabs"

/**
 * OVYXORA — Panneau « Assistant IA » de BooklyPro (Étape 5, cahier des
 * charges §8.4). Consomme le service /api/ai/bookly :
 *   - Créneaux      : suggestions de créneaux libres (aucun conflit proposé) ;
 *   - Conflits      : détection des chevauchements de planning à venir ;
 *   - Confirmation  : message client prêt à relire — validation humaine
 *                     systématique (aucun envoi automatique) ;
 *   - Occupation    : taux d'occupation, annulations et suggestions.
 * Dégradation gracieuse : sans clé Groq côté serveur, l'analyse reste
 * calculée sur les données (badge « Moteur local »).
 */

interface AiServiceItem {
  id: string
  title: string
  durationMinutes: number
  isActive: boolean
  assignedStaffIds: string
}

interface AiMemberItem {
  userId: string
  name: string
}

interface AiUpcomingItem {
  id: string
  serviceTitle: string
  clientName: string
  startTime: string
  staffName: string | null
  status: string
}

export interface BooklyAiPanelProps {
  organizationId: string
  canManageAll: boolean
  services: AiServiceItem[]
  members: AiMemberItem[]
  upcoming: AiUpcomingItem[]
}

interface SlotItem {
  startISO: string
  label: string
  staffNames: string[]
  extraStaff: number
}

interface ConflictItem {
  kind: "staff" | "client"
  labelA: string
  labelB: string
}

interface TopServiceItem {
  title: string
  minutesLabel: string
}

interface AiResponse {
  ok?: boolean
  engine?: string
  error?: string
  // SLOT_SUGGESTIONS
  closed?: boolean
  message?: string
  slots?: SlotItem[]
  openLabel?: string
  synthesis?: string | null
  // CONFLICT_SCAN
  scanned?: number
  conflicts?: ConflictItem[]
  // CONFIRMATION_DRAFT
  subject?: string
  body?: string
  dateLabel?: string
  // OCCUPANCY_REPORT
  windowDays?: number
  total?: number
  bookedHoursLabel?: string
  capacityHoursLabel?: string | null
  occupancyRate?: number | null
  cancellationRate?: number
  cancellations?: Array<{ label: string; when: string }>
  topServices?: TopServiceItem[]
  suggestions?: string[]
}

type TabKey = "creneaux" | "conflits" | "confirmation" | "occupation"

function todayIso(): string {
  const now = new Date()
  const month = String(now.getMonth() + 1).padStart(2, "0")
  const day = String(now.getDate()).padStart(2, "0")
  return `${now.getFullYear()}-${month}-${day}`
}

export function BooklyAiPanel({ organizationId, canManageAll, services, members, upcoming }: BooklyAiPanelProps) {
  const [tab, setTab] = useState<TabKey>("creneaux")
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<AiResponse | null>(null)
  const [copied, setCopied] = useState(false)

  // Formulaire créneaux
  const activeServices = useMemo(() => services.filter((service) => service.isActive), [services])
  const [slotServiceId, setSlotServiceId] = useState("")
  const [slotDate, setSlotDate] = useState(todayIso())
  const [slotStaffId, setSlotStaffId] = useState("")

  // Formulaire confirmation
  const confirmable = useMemo(
    () => upcoming.filter((booking) => booking.status === "PENDING" || booking.status === "CONFIRMED"),
    [upcoming]
  )
  const [confirmationBookingId, setConfirmationBookingId] = useState("")

  // Formulaires sans paramètre
  const [scanDays, setScanDays] = useState("7")
  const [reportDays, setReportDays] = useState("30")

  async function callAi(payload: Record<string, unknown>) {
    setPending(true)
    setError(null)
    setResult(null)
    setCopied(false)
    try {
      const response = await fetch("/api/ai/bookly", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      const data = (await response.json().catch(() => null)) as AiResponse | null
      if (!response.ok || !data?.ok) {
        setError(data?.error ?? "Le service IA est momentanément indisponible. Réessayez dans un instant.")
        return
      }
      setResult(data)
    } catch {
      setError("Connexion impossible au service IA. Vérifiez votre réseau et réessayez.")
    } finally {
      setPending(false)
    }
  }

  function runOperation(operation: string, extra: Record<string, unknown> = {}) {
    void callAi({ operation, organizationId, ...extra })
  }

  function copyDraft() {
    if (!result?.subject || !result?.body) return
    const text = `${result.subject}\n\n${result.body}`
    void navigator.clipboard?.writeText(text).then(() => {
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2500)
    })
  }

  const engineBadge =
    result?.engine === "groq" ? (
      <Badge variant="info">IA Groq</Badge>
    ) : result?.engine ? (
      <Badge variant="muted">Moteur local</Badge>
    ) : null

  return (
    <Card className="border-amber-200 dark:border-amber-500/30">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Sparkles className="size-5 text-amber-600 dark:text-amber-400" />
          Assistant IA de réservation
        </CardTitle>
        <CardDescription>
          Créneaux libres, détection de conflits, messages clients et analyse d&apos;occupation — calculés sur vos
          données réelles. Toute proposition reste à relire avant usage.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <Tabs
          value={tab}
          onValueChange={(value) => {
            setTab(value as TabKey)
            setError(null)
            setResult(null)
          }}
          items={[
            { value: "creneaux", label: "Créneaux" },
            { value: "conflits", label: "Conflits" },
            { value: "confirmation", label: "Confirmation" },
            { value: "occupation", label: "Occupation" },
          ]}
          className="w-full justify-start overflow-x-auto"
        />

        {/* ------------------------------------------------------- Créneaux */}
        {tab === "creneaux" ? (
          <div className="flex flex-col gap-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="ai-slot-service">Prestation</Label>
                <Select
                  id="ai-slot-service"
                  value={slotServiceId}
                  onChange={(event) => setSlotServiceId(event.target.value)}
                >
                  <option value="">Choisir…</option>
                  {activeServices.map((service) => (
                    <option key={service.id} value={service.id}>
                      {service.title} ({service.durationMinutes} min)
                    </option>
                  ))}
                </Select>
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="ai-slot-date">Date</Label>
                <Input id="ai-slot-date" type="date" value={slotDate} onChange={(event) => setSlotDate(event.target.value)} />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="ai-slot-staff">Prestataire (optionnel)</Label>
                <Select id="ai-slot-staff" value={slotStaffId} onChange={(event) => setSlotStaffId(event.target.value)}>
                  <option value="">Tous / affectés</option>
                  {members.map((member) => (
                    <option key={member.userId} value={member.userId}>
                      {member.name}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
            <div>
              <Button
                type="button"
                className="gap-2 bg-amber-500 text-slate-950 hover:bg-amber-600"
                disabled={pending || slotServiceId === "" || slotDate === ""}
                onClick={() => runOperation("SLOT_SUGGESTIONS", { serviceId: slotServiceId, date: slotDate, staffId: slotStaffId || undefined })}
              >
                {pending ? <Loader2 className="size-4 animate-spin" /> : <CalendarClock className="size-4" />}
                Suggérer les créneaux libres
              </Button>
            </div>
          </div>
        ) : null}

        {/* ------------------------------------------------------- Conflits */}
        {tab === "conflits" ? (
          <div className="flex flex-col gap-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="ai-conflict-days">Fenêtre à scanner</Label>
                <Select id="ai-conflict-days" value={scanDays} onChange={(event) => setScanDays(event.target.value)}>
                  <option value="1">Demain (24 h)</option>
                  <option value="3">3 jours</option>
                  <option value="7">7 jours</option>
                  <option value="14">14 jours</option>
                </Select>
              </div>
            </div>
            <div>
              <Button
                type="button"
                className="gap-2 bg-amber-500 text-slate-950 hover:bg-amber-600"
                disabled={pending}
                onClick={() => runOperation("CONFLICT_SCAN", { days: Number.parseInt(scanDays, 10) })}
              >
                {pending ? <Loader2 className="size-4 animate-spin" /> : <ShieldAlert className="size-4" />}
                Détecter les conflits de planning
              </Button>
            </div>
          </div>
        ) : null}

        {/* ---------------------------------------------------- Confirmation */}
        {tab === "confirmation" ? (
          <div className="flex flex-col gap-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="flex flex-col gap-1.5 sm:col-span-2">
                <Label htmlFor="ai-confirm-booking">Rendez-vous</Label>
                <Select
                  id="ai-confirm-booking"
                  value={confirmationBookingId}
                  onChange={(event) => setConfirmationBookingId(event.target.value)}
                >
                  <option value="">Choisir un rendez-vous à venir…</option>
                  {confirmable.map((booking) => (
                    <option key={booking.id} value={booking.id}>
                      {booking.serviceTitle} · {booking.clientName}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
            <div>
              <Button
                type="button"
                className="gap-2 bg-amber-500 text-slate-950 hover:bg-amber-600"
                disabled={pending || confirmationBookingId === ""}
                onClick={() => runOperation("CONFIRMATION_DRAFT", { bookingId: confirmationBookingId })}
              >
                {pending ? <Loader2 className="size-4 animate-spin" /> : <MessageSquareText className="size-4" />}
                Préparer le message de confirmation
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              Le message est une proposition : relisez-le et envoyez-le vous-même depuis votre canal habituel (e-mail,
              WhatsApp…). Aucun envoi automatique n&apos;est effectué.
            </p>
          </div>
        ) : null}

        {/* ------------------------------------------------------ Occupation */}
        {tab === "occupation" ? (
          <div className="flex flex-col gap-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="ai-occupancy-days">Période analysée</Label>
                <Select id="ai-occupancy-days" value={reportDays} onChange={(event) => setReportDays(event.target.value)}>
                  <option value="7">7 derniers jours</option>
                  <option value="30">30 derniers jours</option>
                  <option value="60">60 derniers jours</option>
                  <option value="90">90 derniers jours</option>
                </Select>
              </div>
            </div>
            <div>
              <Button
                type="button"
                className="gap-2 bg-amber-500 text-slate-950 hover:bg-amber-600"
                disabled={pending}
                onClick={() => runOperation("OCCUPANCY_REPORT", { days: Number.parseInt(reportDays, 10) })}
              >
                {pending ? <Loader2 className="size-4 animate-spin" /> : <Gauge className="size-4" />}
                Analyser l&apos;occupation du planning
              </Button>
            </div>
          </div>
        ) : null}

        {error ? (
          <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-800 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
            {error}
          </p>
        ) : null}

        {/* ------------------------------------------------------- Résultats */}
        {result ? (
          <div className="flex flex-col gap-3 rounded-xl border border-border bg-muted/40 p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Résultat</span>
              {engineBadge}
            </div>

            {result.closed ? (
              <p className="text-sm text-muted-foreground">{result.message}</p>
            ) : null}

            {Array.isArray(result.slots) ? (
              result.slots.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Aucun créneau libre trouvé{result.openLabel ? ` (horaires : ${result.openLabel})` : ""}.
                </p>
              ) : (
                <div className="flex flex-col gap-2">
                  <p className="text-sm text-muted-foreground">
                    {result.slots.length} créneau(x) libre(s){result.openLabel ? ` · horaires ${result.openLabel}` : ""}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {result.slots.map((slot) => (
                      <span
                        key={slot.startISO}
                        className="inline-flex flex-col rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs dark:border-amber-500/30 dark:bg-amber-500/10"
                      >
                        <span className="font-semibold text-amber-800 dark:text-amber-300">{slot.label}</span>
                        <span className="text-muted-foreground">
                          {slot.staffNames.join(", ")}
                          {slot.extraStaff > 0 ? ` +${slot.extraStaff}` : ""}
                        </span>
                      </span>
                    ))}
                  </div>
                </div>
              )
            ) : null}

            {Array.isArray(result.conflicts) ? (
              result.conflicts.length === 0 ? (
                <p className="flex items-center gap-2 text-sm text-emerald-700 dark:text-emerald-400">
                  <Check className="size-4" /> Aucun conflit détecté sur {result.scanned ?? 0} rendez-vous à venir.
                </p>
              ) : (
                <div className="flex flex-col gap-2">
                  <p className="text-sm font-medium text-red-700 dark:text-red-400">
                    {result.conflicts.length} conflit(s) détecté(s) sur {result.scanned ?? 0} rendez-vous analysés :
                  </p>
                  {result.conflicts.map((conflict, index) => (
                    <div key={`${index}-${conflict.labelA}`} className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs dark:border-red-500/30 dark:bg-red-500/10">
                      <Badge variant={conflict.kind === "staff" ? "warning" : "info"}>
                        {conflict.kind === "staff" ? "Prestataire double-réservé" : "Client double-réservé"}
                      </Badge>
                      <p className="mt-1.5 text-foreground">{conflict.labelA}</p>
                      <p className="text-muted-foreground">chevauche — {conflict.labelB}</p>
                    </div>
                  ))}
                </div>
              )
            ) : null}

            {result.subject && result.body ? (
              <div className="flex flex-col gap-2">
                <p className="text-sm font-semibold">{result.subject}</p>
                <pre className="max-h-72 overflow-y-auto whitespace-pre-wrap rounded-lg border border-border bg-card p-3 text-sm leading-relaxed">
                  {result.body}
                </pre>
                <Button type="button" variant="outline" className="gap-2 self-start" onClick={copyDraft}>
                  {copied ? <Check className="size-4 text-emerald-600" /> : <Copy className="size-4" />}
                  {copied ? "Copié" : "Copier le message"}
                </Button>
              </div>
            ) : null}

            {typeof result.occupancyRate === "number" || result.windowDays ? (
              <div className="flex flex-col gap-2">
                <div className="grid gap-2 sm:grid-cols-4">
                  <div className="rounded-lg border border-border bg-card px-3 py-2">
                    <p className="text-xs text-muted-foreground">Rendez-vous</p>
                    <p className="text-lg font-bold">{result.total ?? 0}</p>
                  </div>
                  <div className="rounded-lg border border-border bg-card px-3 py-2">
                    <p className="text-xs text-muted-foreground">Temps booké</p>
                    <p className="text-lg font-bold">{result.bookedHoursLabel ?? "—"}</p>
                  </div>
                  <div className="rounded-lg border border-border bg-card px-3 py-2">
                    <p className="text-xs text-muted-foreground">Occupation</p>
                    <p className="text-lg font-bold text-amber-700 dark:text-amber-400">
                      {typeof result.occupancyRate === "number" ? `${result.occupancyRate}%` : "—"}
                    </p>
                  </div>
                  <div className="rounded-lg border border-border bg-card px-3 py-2">
                    <p className="text-xs text-muted-foreground">Annulations</p>
                    <p className="text-lg font-bold">{result.cancellationRate ?? 0}%</p>
                  </div>
                </div>
                {Array.isArray(result.cancellations) && result.cancellations.length > 0 ? (
                  <div className="text-xs text-muted-foreground">
                    <p className="font-medium text-foreground">Dernières annulations :</p>
                    {result.cancellations.map((cancellation, index) => (
                      <p key={`${index}-${cancellation.when}`}>· {cancellation.label} — {cancellation.when}</p>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : null}

            {Array.isArray(result.topServices) && result.topServices.length > 0 ? (
              <p className="text-xs text-muted-foreground">
                Temps le plus booké : {result.topServices.map((service) => `${service.title} (${service.minutesLabel})`).join(", ")}
              </p>
            ) : null}

            {result.synthesis ? (
              <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm text-foreground dark:border-amber-500/30 dark:bg-amber-500/10">
                <Wand2 className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" />
                <p className="whitespace-pre-wrap">{result.synthesis}</p>
              </div>
            ) : null}

            {Array.isArray(result.suggestions) && result.suggestions.length > 0 ? (
              <div className="text-sm">
                <p className="font-medium">Suggestions d&apos;amélioration :</p>
                <ul className="mt-1 flex flex-col gap-1 text-muted-foreground">
                  {result.suggestions.map((suggestion, index) => (
                    <li key={index}>· {suggestion}</li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        ) : null}

        {!canManageAll ? (
          <p className="text-xs text-muted-foreground">
            Vous voyez les analyses sur l&apos;ensemble du planning du module ; seules vos actions de gestion restent
            limitées à vos rendez-vous.
          </p>
        ) : null}
      </CardContent>
    </Card>
  )
}
