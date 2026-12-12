"use client"

import { useEffect, useMemo, useRef, useState, useActionState, useTransition } from "react"
import { useRouter } from "next/navigation"
import {
  BarChart3,
  Bot,
  CalendarPlus,
  CircleCheck,
  CircleAlert,
  CirclePlus,
  ClipboardCheck,
  FileText,
  GraduationCap,
  MessageSquarePlus,
  Sparkles,
  UserPlus,
  X,
} from "lucide-react"
import {
  createJobOfferAction,
  updateJobOfferStatusAction,
  generateJobOfferAction,
  updateApplicationStatusAction,
  scheduleInterviewAction,
  convertToCollaboratorAction,
  createStructuredInterviewAction,
  updateInterviewStatusAction,
  submitInterviewEvaluationAction,
  addApplicationNoteAction,
} from "@/lib/actions/talent"
import { INITIAL_TALENT_STATE } from "@/lib/actions/types"
import { STATUS_LABELS } from "@/lib/format"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Dialog } from "@/components/ui/dialog"
import { FormButton } from "@/components/ui/form-button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select } from "@/components/ui/select"
import { Tabs } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"

/**
 * OVYXORA — Interface client Talent AI : gestion des offres (avec génération
 * IA de fiche de poste) et pipeline Kanban des candidatures avec actions de
 * progression, planification d'entretiens et conversion en collaborateur.
 */

interface OfferItem {
  id: string
  title: string
  department: string | null
  location: string | null
  contractType: string
  salaryMin: number | null
  salaryMax: number | null
  description: string
  requirements: string
  status: string
  applicationsCount: number
  createdAt: string
}

interface ApplicationItem {
  id: string
  status: string
  aiScore: number
  aiStrengths: string
  aiWeaknesses: string
  aiSummary: string | null
  notes: string | null
  interviewDate: string | null
  interviewLink: string | null
  cvUrl: string | null
  coverLetter: string | null
  createdAt: string
  candidateId: string
  candidateName: string
  candidateEmail: string
  jobOfferId: string
  jobOfferTitle: string
}

/** Entretien structuré (Étape 4) — modèle Interview exposé à l'interface. */
interface InterviewItem {
  id: string
  applicationId: string
  scheduledAt: string
  format: string
  location: string | null
  meetingLink: string | null
  status: string
  evaluatorIds: string
  evaluationGrid: string
  scoreOverall: number | null
  notes: string | null
  candidateId: string
  candidateName: string
  candidateEmail: string
  jobOfferTitle: string
}

/** Critère de grille d'évaluation (JSON sérialisé). */
interface GridCriterion {
  label: string
  noteMax: number
}

/** Critère évalué (grille soumise). */
interface EvaluatedCriterion {
  label: string
  note?: number
  noteMax: number
  commentaire?: string
}

/** Rapports RH (Étape 4) — agrégats calculés côté serveur. */
interface HrReports {
  totalApplications: number
  openOffers: number
  hired: number
  interviews: number
  pending: number
  conversionRate: number
  byStatus: Record<string, number>
}

interface TalentViewProps {
  organizationId: string
  currentUserId: string
  canWrite: boolean
  hrReports: HrReports
  offers: OfferItem[]
  applications: ApplicationItem[]
  interviews: InterviewItem[]
}

const PIPELINE_STEPS = ["NEW", "SCREENING", "INTERVIEW", "OFFER", "HIRED", "REJECTED"] as const

const APPLICATION_BADGE_VARIANTS: Record<string, "navy" | "info" | "amber" | "success" | "danger" | "muted"> = {
  NEW: "navy",
  SCREENING: "info",
  INTERVIEW: "amber",
  OFFER: "success",
  HIRED: "success",
  REJECTED: "danger",
}

const INTERVIEW_BADGE_VARIANTS: Record<string, "navy" | "info" | "success" | "danger" | "muted"> = {
  SCHEDULED: "info",
  COMPLETED: "success",
  CANCELLED: "danger",
  RESCHEDULED: "muted",
}

const OFFER_BADGE_VARIANTS: Record<string, "muted" | "success" | "danger"> = {
  DRAFT: "muted",
  PUBLISHED: "success",
  CLOSED: "danger",
}

function parseJsonList(value: string): string[] {
  try {
    const parsed = JSON.parse(value)
    return Array.isArray(parsed) ? parsed.map((item) => String(item)) : []
  } catch {
    return []
  }
}

function scoreVariant(score: number): "success" | "amber" | "muted" {
  if (score >= 80) return "success"
  if (score >= 60) return "amber"
  return "muted"
}

/** Prochaines transitions proposées pour chaque étape du pipeline. */
function nextTransitions(status: string): Array<{ to: string; label: string }> {
  switch (status) {
    case "NEW":
      return [
        { to: "SCREENING", label: "Présélectionner" },
        { to: "REJECTED", label: "Écarter" },
      ]
    case "SCREENING":
      return [
        { to: "INTERVIEW", label: "Convoyer en entretien" },
        { to: "REJECTED", label: "Écarter" },
      ]
    case "INTERVIEW":
      return [
        { to: "OFFER", label: "Proposer l'offre" },
        { to: "REJECTED", label: "Écarter" },
      ]
    case "OFFER":
      return [
        { to: "HIRED", label: "Marquer recrutée" },
        { to: "REJECTED", label: "Écarter" },
      ]
    default:
      return []
  }
}

export function TalentView({ organizationId, currentUserId, canWrite, hrReports, offers, applications, interviews }: TalentViewProps) {
  const router = useRouter()
  const [tab, setTab] = useState("offers")
  const [offerDialogOpen, setOfferDialogOpen] = useState(false)
  const offerDialogWasOpen = useRef(false)
  const [interviewTarget, setInterviewTarget] = useState<ApplicationItem | null>(null)
  const interviewWasOpen = useRef(false)
  const [feedback, setFeedback] = useState<{ kind: "success" | "error"; message: string } | null>(null)
  const [pendingAction, startAction] = useTransition()

  // Étape 4 — évaluation d'un entretien structuré (grille dynamique)
  const [evaluationTarget, setEvaluationTarget] = useState<InterviewItem | null>(null)
  const evaluationWasOpen = useRef(false)
  const [evaluationCriterion, setEvaluationCriterion] = useState<GridCriterion[]>([])
  const [evaluationScores, setEvaluationScores] = useState<Record<number, { note: string; commentaire: string }>>({})
  const [evaluationOverall, setEvaluationOverall] = useState("")
  const [evaluationNotes, setEvaluationNotes] = useState("")
  const [noteTarget, setNoteTarget] = useState<ApplicationItem | null>(null)
  const [noteText, setNoteText] = useState("")

  // Génération IA de fiche de poste
  const [generatedTitle, setGeneratedTitle] = useState("")
  const [generatedKeywords, setGeneratedKeywords] = useState("")
  const [generationState, generationAction] = useActionState(generateJobOfferAction, INITIAL_TALENT_STATE)
  const [draftDescription, setDraftDescription] = useState("")
  const [draftRequirements, setDraftRequirements] = useState("")
  const appliedGeneration = useRef(0)

  useEffect(() => {
    if (
      generationState.generatedDescription &&
      generationState.generatedRequirements &&
      appliedGeneration.current !== 1
    ) {
      appliedGeneration.current = 1
      setDraftDescription(generationState.generatedDescription)
      setDraftRequirements(generationState.generatedRequirements)
      if (generationState.success) {
        setFeedback({ kind: "success", message: generationState.success })
      }
    }
    if (generationState.error) {
      setFeedback({ kind: "error", message: generationState.error })
    }
  }, [generationState])

  // Création d'offre
  const [createState, createAction] = useActionState(createJobOfferAction, INITIAL_TALENT_STATE)
  useEffect(() => {
    if (createState.success && offerDialogWasOpen.current) {
      offerDialogWasOpen.current = false
      setOfferDialogOpen(false)
      setDraftDescription("")
      setDraftRequirements("")
      setGeneratedTitle("")
      setGeneratedKeywords("")
      appliedGeneration.current = 0
      setFeedback({ kind: "success", message: createState.success })
      router.refresh()
    }
  }, [createState, router])

  // Planification d'entretien
  const [interviewState, interviewFormAction] = useActionState(scheduleInterviewAction, INITIAL_TALENT_STATE)
  useEffect(() => {
    if (interviewState.success && interviewWasOpen.current) {
      interviewWasOpen.current = false
      setInterviewTarget(null)
      setFeedback({ kind: "success", message: interviewState.success })
      router.refresh()
    }
    if (interviewState.error && interviewWasOpen.current) {
      setFeedback({ kind: "error", message: interviewState.error })
    }
  }, [interviewState, router])

  function runAction(
    action: (
      prevState: typeof INITIAL_TALENT_STATE,
      formData: FormData
    ) => Promise<{ error?: string | null; success?: string | null }>,
    payload: Record<string, string>
  ) {
    startAction(async () => {
      const formData = new FormData()
      for (const [key, value] of Object.entries(payload)) {
        formData.set(key, value)
      }
      const result = await action(INITIAL_TALENT_STATE, formData)
      if (result.error) {
        setFeedback({ kind: "error", message: result.error })
      } else if (result.success) {
        setFeedback({ kind: "success", message: result.success })
      }
      router.refresh()
    })
  }

  const publishedCount = offers.filter((offer) => offer.status === "PUBLISHED").length
  const activePipeline = applications.filter((application) => !["HIRED", "REJECTED"].includes(application.status))

  // Étape 4 — lecture des grilles et détection de l'évaluateur désigné
  const gridCriteriaOf = useMemo(() => {
    const map = new Map<string, GridCriterion[]>()
    for (const interview of interviews) {
      try {
        const parsed = JSON.parse(interview.evaluationGrid)
        map.set(interview.id, Array.isArray(parsed) ? (parsed as GridCriterion[]) : [])
      } catch {
        map.set(interview.id, [])
      }
    }
    return map
  }, [interviews])

  const evaluatedGridOf = useMemo(() => {
    const map = new Map<string, EvaluatedCriterion[]>()
    for (const interview of interviews) {
      if (interview.status !== "COMPLETED") continue
      try {
        const parsed = JSON.parse(interview.evaluationGrid)
        map.set(interview.id, Array.isArray(parsed) ? (parsed as EvaluatedCriterion[]) : [])
      } catch {
        map.set(interview.id, [])
      }
    }
    return map
  }, [interviews])

  function evaluatorIdsOf(json: string): string[] {
    try {
      const parsed = JSON.parse(json)
      return Array.isArray(parsed) ? parsed.map(String) : []
    } catch {
      return []
    }
  }

  function canActOnInterview(interview: InterviewItem): boolean {
    return canWrite || evaluatorIdsOf(interview.evaluatorIds).includes(currentUserId)
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold sm:text-2xl">Talent AI</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {publishedCount} offre{publishedCount > 1 ? "s" : ""} publiée{publishedCount > 1 ? "s" : ""} ·{" "}
            {activePipeline.length} candidature{activePipeline.length > 1 ? "s" : ""} en cours · scoring IA sur 100 points
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Tabs
            value={tab}
            onValueChange={setTab}
            items={[
              { value: "offers", label: `Offres (${offers.length})` },
              { value: "applications", label: `Candidatures (${applications.length})` },
              { value: "interviews", label: `Entretiens (${interviews.length})` },
              { value: "reports", label: "Rapports RH" },
            ]}
          />
          {canWrite && tab === "offers" ? (
            <Button
              onClick={() => {
                offerDialogWasOpen.current = true
                setOfferDialogOpen(true)
              }}
              className="gap-2"
            >
              <CirclePlus className="size-4" />
              Nouvelle offre
            </Button>
          ) : null}
        </div>
      </div>

      {feedback ? (
        <p
          role={feedback.kind === "error" ? "alert" : "status"}
          className={`flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-sm font-medium ${
            feedback.kind === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300"
              : "border-red-200 bg-red-50 text-red-800 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300"
          }`}
        >
          {feedback.kind === "success" ? (
            <CircleCheck className="mt-0.5 size-4 shrink-0" />
          ) : (
            <CircleAlert className="mt-0.5 size-4 shrink-0" />
          )}
          <span>{feedback.message}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="ml-auto text-xs underline underline-offset-2"
          >
            Fermer
          </button>
        </p>
      ) : null}

      {/* ---------------------------------------------------------------- Onglet Offres */}
      {tab === "offers" ? (
        offers.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
              <span className="flex size-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                <FileText className="size-6" />
              </span>
              <p className="text-sm font-semibold">Aucune offre d&apos;emploi pour le moment</p>
              <p className="max-w-md text-sm text-muted-foreground">
                Créez votre première offre : OVYXORA AI peut rédiger la fiche de poste complète à
                partir du titre du poste et de quelques mots-clés.
              </p>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            {offers.map((offer) => (
              <Card key={offer.id}>
                <CardHeader className="flex-row items-start justify-between gap-3">
                  <div className="min-w-0">
                    <CardTitle className="text-base leading-snug">{offer.title}</CardTitle>
                    <CardDescription className="mt-1">
                      {offer.contractType}
                      {offer.location ? ` · ${offer.location}` : ""}
                      {offer.department ? ` · ${offer.department}` : ""}
                    </CardDescription>
                  </div>
                  <Badge variant={OFFER_BADGE_VARIANTS[offer.status] ?? "muted"}>
                    {STATUS_LABELS.job[offer.status] ?? offer.status}
                  </Badge>
                </CardHeader>
                <CardContent className="flex flex-col gap-3">
                  <p className="line-clamp-2 text-sm text-muted-foreground">{offer.description}</p>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <Badge variant="outline">
                      {offer.applicationsCount} candidature{offer.applicationsCount > 1 ? "s" : ""}
                    </Badge>
                    {offer.salaryMin != null && offer.salaryMax != null ? (
                      <Badge variant="muted">
                        {offer.salaryMin.toLocaleString("fr-FR")} – {offer.salaryMax.toLocaleString("fr-FR")}
                      </Badge>
                    ) : null}
                  </div>
                  {canWrite ? (
                    <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
                      {offer.status !== "PUBLISHED" ? (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={pendingAction}
                          onClick={() =>
                            runAction(updateJobOfferStatusAction, {
                              organizationId,
                              jobOfferId: offer.id,
                              status: "PUBLISHED",
                            })
                          }
                        >
                          Publier
                        </Button>
                      ) : null}
                      {offer.status !== "CLOSED" ? (
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={pendingAction}
                          onClick={() =>
                            runAction(updateJobOfferStatusAction, {
                              organizationId,
                              jobOfferId: offer.id,
                              status: "CLOSED",
                            })
                          }
                        >
                          Clôturer
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={pendingAction}
                          onClick={() =>
                            runAction(updateJobOfferStatusAction, {
                              organizationId,
                              jobOfferId: offer.id,
                              status: "DRAFT",
                            })
                          }
                        >
                          Repasser en brouillon
                        </Button>
                      )}
                    </div>
                  ) : null}
                </CardContent>
              </Card>
            ))}
          </div>
        )
      ) : null}

      {/* ------------------------------------------------------ Onglet Candidatures */}
      {tab === "applications" ? (
        applications.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
              <span className="flex size-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                <GraduationCap className="size-6" />
              </span>
              <p className="text-sm font-semibold">Aucune candidature reçue</p>
              <p className="max-w-md text-sm text-muted-foreground">
                Publiez vos offres et partagez-les : chaque CV reçu est analysé automatiquement par
                l&apos;IA (score sur 100, points forts, points de vigilance).
              </p>
            </CardContent>
          </Card>
        ) : (
          <div className="ovy-scrollbar -mx-1 overflow-x-auto px-1 pb-2">
            <div className="grid min-w-[64rem] grid-cols-6 gap-3">
              {PIPELINE_STEPS.map((step) => {
                const columnItems = applications.filter((application) => application.status === step)
                return (
                  <div key={step} className="flex min-w-0 flex-col gap-2 rounded-xl bg-muted/60 p-2">
                    <p className="flex items-center justify-between gap-1 px-1 pt-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      {STATUS_LABELS.application[step] ?? step}
                      <Badge variant={APPLICATION_BADGE_VARIANTS[step] ?? "muted"} className="px-1.5 py-0">
                        {columnItems.length}
                      </Badge>
                    </p>
                    {columnItems.map((application) => {
                      const strengths = parseJsonList(application.aiStrengths).slice(0, 2)
                      const transitions = nextTransitions(application.status)
                      return (
                        <Card key={application.id} className="gap-2 rounded-lg p-3">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold">{application.candidateName}</p>
                              <p className="truncate text-xs text-muted-foreground">{application.jobOfferTitle}</p>
                            </div>
                            <Badge variant={scoreVariant(application.aiScore)} className="shrink-0">
                              {application.aiScore}/100
                            </Badge>
                          </div>
                          {strengths.length > 0 ? (
                            <div className="flex flex-wrap gap-1">
                              {strengths.map((strength) => (
                                <span
                                  key={strength}
                                  className="rounded-md bg-muted px-1.5 py-0.5 text-[0.7rem] text-muted-foreground"
                                >
                                  {strength}
                                </span>
                              ))}
                            </div>
                          ) : null}
                          {application.status === "INTERVIEW" && application.interviewDate ? (
                            <p className="text-xs font-medium text-amber-700 dark:text-amber-400">
                              Entretien : {new Date(application.interviewDate).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" })}
                            </p>
                          ) : null}
                          {canWrite && transitions.length > 0 ? (
                            <div className="flex flex-col gap-1.5 border-t border-border pt-2">
                              {transitions.map((transition) =>
                                transition.to === "REJECTED" ? (
                                  <Button
                                    key={transition.to}
                                    size="xs"
                                    variant="ghost"
                                    disabled={pendingAction}
                                    className="justify-start text-destructive hover:text-destructive"
                                    onClick={() =>
                                      runAction(updateApplicationStatusAction, {
                                        organizationId,
                                        applicationId: application.id,
                                        status: transition.to,
                                      })
                                    }
                                  >
                                    <X className="size-3" />
                                    {transition.label}
                                  </Button>
                                ) : (
                                  <Button
                                    key={transition.to}
                                    size="xs"
                                    variant="outline"
                                    disabled={pendingAction}
                                    className="justify-start"
                                    onClick={() =>
                                      runAction(updateApplicationStatusAction, {
                                        organizationId,
                                        applicationId: application.id,
                                        status: transition.to,
                                      })
                                    }
                                  >
                                    {transition.label}
                                  </Button>
                                )
                              )}
                              {application.status === "SCREENING" || application.status === "INTERVIEW" ? (
                                <Button
                                  size="xs"
                                  variant="ghost"
                                  className="justify-start gap-1.5"
                                  onClick={() => {
                                    interviewWasOpen.current = true
                                    setInterviewTarget(application)
                                  }}
                                >
                                  <CalendarPlus className="size-3" />
                                  {application.status === "INTERVIEW" ? "Reprogrammer" : "Planifier l'entretien"}
                                </Button>
                              ) : null}
                              <Button
                                size="xs"
                                variant="ghost"
                                className="justify-start gap-1.5"
                                onClick={() => {
                                  setNoteTarget(application)
                                  setNoteText("")
                                }}
                              >
                                <MessageSquarePlus className="size-3" />
                                Note interne
                              </Button>
                              {application.status === "HIRED" ? (
                                <Button
                                  size="xs"
                                  variant="outline"
                                  disabled={pendingAction}
                                  className="justify-start gap-1.5 border-amber-300 text-amber-700 hover:bg-amber-50 dark:border-amber-500/40 dark:text-amber-400 dark:hover:bg-amber-500/10"
                                  onClick={() =>
                                    runAction(convertToCollaboratorAction, {
                                      organizationId,
                                      applicationId: application.id,
                                    })
                                  }
                                >
                                  <UserPlus className="size-3" />
                                  Convertir en collaborateur
                                </Button>
                              ) : null}
                            </div>
                          ) : null}
                        </Card>
                      )
                    })}
                    {columnItems.length === 0 ? (
                      <p className="px-1 pb-1 text-xs text-muted-foreground/70">—</p>
                    ) : null}
                  </div>
                )
              })}
            </div>
          </div>
        )
      ) : null}

      {/* ------------------------------------------------ Onglet Entretiens (Étape 4) */}
      {tab === "interviews" ? (
        interviews.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
              <span className="flex size-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                <ClipboardCheck className="size-6" />
              </span>
              <p className="text-sm font-semibold">Aucun entretien structuré</p>
              <p className="max-w-md text-sm text-muted-foreground">
                Programmez un entretien depuis une candidature (format présentiel ou visioconférence,
                évaluateurs multiples, grille de notation sur 100 points).
              </p>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            {interviews.map((interview) => {
              const criteria = gridCriteriaOf.get(interview.id) ?? []
              const evaluated = evaluatedGridOf.get(interview.id) ?? []
              const evaluatorCount = evaluatorIdsOf(interview.evaluatorIds).length
              const amEvaluator = evaluatorIdsOf(interview.evaluatorIds).includes(currentUserId)
              return (
                <Card key={interview.id}>
                  <CardHeader className="flex-row items-start justify-between gap-3">
                    <div className="min-w-0">
                      <CardTitle className="text-base leading-snug">{interview.candidateName}</CardTitle>
                      <CardDescription className="mt-1">
                        {interview.jobOfferTitle} ·{" "}
                        {new Date(interview.scheduledAt).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" })}
                      </CardDescription>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1.5">
                      <Badge variant={INTERVIEW_BADGE_VARIANTS[interview.status] ?? "muted"}>
                        {STATUS_LABELS.interview[interview.status] ?? interview.status}
                      </Badge>
                      <Badge variant="outline">{STATUS_LABELS.interviewFormat[interview.format] ?? interview.format}</Badge>
                    </div>
                  </CardHeader>
                  <CardContent className="flex flex-col gap-3">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      <Badge variant="muted">
                        {evaluatorCount} évaluateur{evaluatorCount > 1 ? "s" : ""}
                        {amEvaluator ? " · dont vous" : ""}
                      </Badge>
                      <Badge variant="muted">{criteria.length} critère{criteria.length > 1 ? "s" : ""}</Badge>
                      {interview.scoreOverall != null ? (
                        <Badge variant={scoreVariant(interview.scoreOverall)}>
                          Score : {interview.scoreOverall}/100
                        </Badge>
                      ) : null}
                    </div>
                    {interview.format === "PRESENTIEL" && interview.location ? (
                      <p className="text-sm text-muted-foreground">Lieu : {interview.location}</p>
                    ) : null}
                    {interview.format === "VISIO" && interview.meetingLink ? (
                      <a
                        href={interview.meetingLink}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 text-sm font-medium text-primary underline underline-offset-2"
                      >
                        Rejoindre la visioconférence
                      </a>
                    ) : null}
                    {evaluated.length > 0 ? (
                      <div className="flex flex-col gap-1.5 rounded-lg bg-muted/60 p-2.5">
                        {evaluated.map((criterion) => (
                          <p key={criterion.label} className="flex items-center justify-between gap-2 text-xs">
                            <span className="text-muted-foreground">{criterion.label}</span>
                            <span className="font-semibold">
                              {criterion.note ?? "—"}/{criterion.noteMax}
                            </span>
                          </p>
                        ))}
                      </div>
                    ) : null}
                    {canActOnInterview(interview) && interview.status !== "CANCELLED" ? (
                      <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={pendingAction}
                          onClick={() => {
                            setEvaluationTarget(interview)
                            setEvaluationCriterion(criteria)
                            setEvaluationScores({})
                            setEvaluationOverall(String(interview.scoreOverall ?? ""))
                            setEvaluationNotes("")
                            evaluationWasOpen.current = true
                          }}
                          className="gap-1.5"
                        >
                          <ClipboardCheck className="size-3.5" />
                          {interview.status === "COMPLETED" ? "Réévaluer" : "Évaluer"}
                        </Button>
                        {canWrite ? (
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={pendingAction}
                            onClick={() =>
                              runAction(updateInterviewStatusAction, {
                                organizationId,
                                interviewId: interview.id,
                                status: "CANCELLED",
                              })
                            }
                          >
                            Annuler
                          </Button>
                        ) : null}
                      </div>
                    ) : null}
                  </CardContent>
                </Card>
              )
            })}
          </div>
        )
      ) : null}

      {/* ------------------------------------------------ Rapports RH (Étape 4) */}
      {tab === "reports" ? (
        <div className="flex flex-col gap-4">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Card>
              <CardHeader className="pb-2">
                <CardDescription className="flex items-center gap-1.5">
                  <GraduationCap className="size-3.5" /> Candidatures reçues
                </CardDescription>
                <CardTitle className="text-xl">{hrReports.totalApplications}</CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription className="flex items-center gap-1.5">
                  <FileText className="size-3.5" /> Postes ouverts
                </CardDescription>
                <CardTitle className="text-xl">{hrReports.openOffers}</CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription className="flex items-center gap-1.5">
                  <UserPlus className="size-3.5" /> Recrutements terminés
                </CardDescription>
                <CardTitle className="text-xl text-emerald-700 dark:text-emerald-400">{hrReports.hired}</CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription className="flex items-center gap-1.5">
                  <BarChart3 className="size-3.5" /> Taux de conversion
                </CardDescription>
                <CardTitle className="text-xl">{hrReports.conversionRate}%</CardTitle>
              </CardHeader>
            </Card>
          </div>
          <Card>
            <CardHeader>
              <CardTitle>Répartition du pipeline</CardTitle>
              <CardDescription>
                {hrReports.pending} candidature(s) encore en cours · {hrReports.interviews} au stade entretien ·
                agrégats calculés sur l&apos;ensemble de l&apos;organisation.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-2.5">
              {PIPELINE_STEPS.map((step) => {
                const count = hrReports.byStatus[step] ?? 0
                const percentage = hrReports.totalApplications > 0 ? Math.round((count / hrReports.totalApplications) * 100) : 0
                return (
                  <div key={step} className="flex items-center gap-3">
                    <span className="w-28 shrink-0 text-xs font-medium text-muted-foreground">
                      {STATUS_LABELS.application[step] ?? step}
                    </span>
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-primary"
                        style={{ width: `${percentage}%` }}
                      />
                    </div>
                    <span className="w-12 shrink-0 text-right text-xs font-semibold">
                      {count} ({percentage}%)
                    </span>
                  </div>
                )
              })}
            </CardContent>
          </Card>
        </div>
      ) : null}

      {/* --------------------------------------------------- Dialog : nouvelle offre */}
      <Dialog
        open={offerDialogOpen}
        onClose={() => setOfferDialogOpen(false)}
        title="Nouvelle offre d'emploi"
        description="OVYXORA AI peut rédiger la fiche complète à partir du titre et de vos mots-clés."
        className="max-w-2xl"
      >
        <form action={createAction} className="flex flex-col gap-4">
          <input type="hidden" name="organizationId" value={organizationId} />

          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 dark:border-amber-500/30 dark:bg-amber-500/10">
            <p className="flex items-center gap-2 text-sm font-semibold">
              <Sparkles className="size-4 text-amber-600" />
              Génération assistée par l&apos;IA
            </p>
            <div className="mt-2.5 flex flex-col gap-2.5">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="gen-title">Intitulé du poste</Label>
                <Input
                  id="gen-title"
                  value={generatedTitle}
                  onChange={(event) => setGeneratedTitle(event.target.value)}
                  placeholder="Ex. Développeur Full-Stack"
                  maxLength={120}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="gen-keywords">
                  Mots-clés <span className="text-xs font-normal text-muted-foreground">(séparés par des virgules)</span>
                </Label>
                <Input
                  id="gen-keywords"
                  value={generatedKeywords}
                  onChange={(event) => setGeneratedKeywords(event.target.value)}
                  placeholder="Ex. React, Node.js, trésorerie"
                  maxLength={300}
                />
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={generatedTitle.trim().length < 3}
                  onClick={() => {
                    const formData = new FormData()
                    formData.set("organizationId", organizationId)
                    formData.set("title", generatedTitle)
                    formData.set("keywords", generatedKeywords)
                    formData.set("contractType", "CDI")
                    generationAction(formData)
                  }}
                  className="gap-2"
                >
                  <Bot className="size-4" />
                  Générer avec l&apos;IA
                </Button>
                {generationState.generatedDescription ? (
                  <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                    Fiche prête : relisez et ajustez ci-dessous.
                  </span>
                ) : null}
              </div>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="offer-title">Intitulé du poste *</Label>
              <Input id="offer-title" name="title" required minLength={3} maxLength={120} defaultValue={generatedTitle} key={`title-${generatedTitle}`} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="offer-contract">Type de contrat</Label>
              <Select id="offer-contract" name="contractType" defaultValue="CDI">
                <option value="CDI">CDI</option>
                <option value="CDD">CDD</option>
                <option value="Stage">Stage</option>
                <option value="Freelance">Freelance</option>
              </Select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="offer-department">Département / équipe</Label>
              <Input id="offer-department" name="department" maxLength={80} placeholder="Ex. Commercial" />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="offer-location">Localisation</Label>
              <Input id="offer-location" name="location" maxLength={120} placeholder="Ex. Dakar · Hybride" />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="offer-salary-min">Salaire min.</Label>
              <Input id="offer-salary-min" name="salaryMin" type="number" min={0} placeholder="Optionnel" />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="offer-salary-max">Salaire max.</Label>
              <Input id="offer-salary-max" name="salaryMax" type="number" min={0} placeholder="Optionnel" />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="offer-status">Statut</Label>
              <Select id="offer-status" name="status" defaultValue="DRAFT">
                <option value="DRAFT">Brouillon</option>
                <option value="PUBLISHED">Publier immédiatement</option>
              </Select>
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="offer-description">Description du poste *</Label>
            <Textarea
              id="offer-description"
              name="description"
              required
              minLength={20}
              rows={7}
              value={draftDescription}
              onChange={(event) => setDraftDescription(event.target.value)}
              placeholder="Missions, responsabilités, environnement de travail… (20 caractères minimum)"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="offer-requirements">Prérequis</Label>
            <Textarea
              id="offer-requirements"
              name="requirements"
              rows={4}
              value={draftRequirements}
              onChange={(event) => setDraftRequirements(event.target.value)}
              placeholder="Diplômes, expériences, compétences attendues…"
            />
          </div>

          {createState.error ? (
            <p role="alert" className="rounded-lg bg-destructive/10 px-3.5 py-2.5 text-sm font-medium text-destructive">
              {createState.error}
            </p>
          ) : null}

          <div className="flex items-center justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setOfferDialogOpen(false)}>
              Annuler
            </Button>
            <FormButton pendingLabel="Création de l'offre…">Créer l&apos;offre</FormButton>
          </div>
        </form>
      </Dialog>

      {/* ------------------------------------------------ Dialog : planifier entretien */}
      <Dialog
        open={interviewTarget !== null}
        onClose={() => setInterviewTarget(null)}
        title={interviewTarget ? `Entretien — ${interviewTarget.candidateName}` : "Entretien"}
        description="Une convocation est envoyée automatiquement au candidat avec les détails."
      >
        {interviewTarget ? (
          <form action={interviewFormAction} className="flex flex-col gap-4">
            <input type="hidden" name="organizationId" value={organizationId} />
            <input type="hidden" name="applicationId" value={interviewTarget.id} />

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="interview-date">Date et heure de l&apos;entretien *</Label>
              <Input
                id="interview-date"
                name="interviewDate"
                type="datetime-local"
                required
                min={new Date(Date.now() - 60_000).toISOString().slice(0, 16)}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="interview-link">
                Lien de visioconférence{" "}
                <span className="text-xs font-normal text-muted-foreground">(optionnel)</span>
              </Label>
              <Input id="interview-link" name="interviewLink" type="url" placeholder="https://meet.google.com/…" />
            </div>

            {interviewState.error ? (
              <p role="alert" className="rounded-lg bg-destructive/10 px-3.5 py-2.5 text-sm font-medium text-destructive">
                {interviewState.error}
              </p>
            ) : null}

            <div className="flex items-center justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setInterviewTarget(null)}>
                Annuler
              </Button>
              <FormButton pendingLabel="Envoi de la convocation…">Programmer l&apos;entretien</FormButton>
            </div>
          </form>
        ) : null}
      </Dialog>

      {/* ------------------------------------- Dialog : évaluation d'entretien (Étape 4) */}
      <Dialog
        open={evaluationTarget !== null}
        onClose={() => setEvaluationTarget(null)}
        title={evaluationTarget ? `Évaluer l'entretien de ${evaluationTarget.candidateName}` : "Évaluation d'entretien"}
        description="Noter chaque critère selon sa note maximale : l'ensemble est vérifié côté serveur."
        className="max-w-2xl"
      >
        {evaluationTarget ? (
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault()
              const grid = evaluationCriterion.map((criterion, index) => ({
                label: criterion.label,
                note: Number(evaluationScores[index]?.note ?? 0),
                noteMax: criterion.noteMax,
                commentaire: evaluationScores[index]?.commentaire ?? "",
              }))
              startAction(async () => {
                const formData = new FormData()
                formData.set("organizationId", organizationId)
                formData.set("interviewId", evaluationTarget.id)
                formData.set("grid", JSON.stringify(grid))
                formData.set("scoreOverall", evaluationOverall)
                formData.set("notes", evaluationNotes)
                const result = await submitInterviewEvaluationAction(INITIAL_TALENT_STATE, formData)
                if (result.error) {
                  setFeedback({ kind: "error", message: result.error })
                } else if (result.success) {
                  evaluationWasOpen.current = false
                  setEvaluationTarget(null)
                  setFeedback({ kind: "success", message: result.success })
                  router.refresh()
                }
              })
            }}
          >
            {evaluationCriterion.map((criterion, index) => (
              <div key={criterion.label} className="flex flex-col gap-2 rounded-xl border border-border p-3">
                <div className="flex items-center justify-between gap-3">
                  <Label htmlFor={`eval-note-${index}`}>{criterion.label}</Label>
                  <span className="text-xs text-muted-foreground">max {criterion.noteMax}</span>
                </div>
                <Input
                  id={`eval-note-${index}`}
                  type="number"
                  min={0}
                  max={criterion.noteMax}
                  step="1"
                  required
                  value={evaluationScores[index]?.note ?? ""}
                  onChange={(event) =>
                    setEvaluationScores((previous) => ({
                      ...previous,
                      [index]: { note: event.target.value, commentaire: previous[index]?.commentaire ?? "" },
                    }))
                  }
                />
                <Input
                  placeholder="Commentaire (optionnel)"
                  maxLength={500}
                  value={evaluationScores[index]?.commentaire ?? ""}
                  onChange={(event) =>
                    setEvaluationScores((previous) => ({
                      ...previous,
                      [index]: { note: previous[index]?.note ?? "", commentaire: event.target.value },
                    }))
                  }
                />
              </div>
            ))}

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="eval-overall">Score global (0 à 100) *</Label>
                <Input
                  id="eval-overall"
                  type="number"
                  min={0}
                  max={100}
                  required
                  value={evaluationOverall}
                  onChange={(event) => setEvaluationOverall(event.target.value)}
                />
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="eval-notes">Compte rendu libre</Label>
              <Textarea
                id="eval-notes"
                rows={4}
                maxLength={4000}
                value={evaluationNotes}
                onChange={(event) => setEvaluationNotes(event.target.value)}
                placeholder="Synthèse de l'entretien, recommandations…"
              />
            </div>

            <div className="flex items-center justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setEvaluationTarget(null)}>
                Annuler
              </Button>
              <FormButton pendingLabel="Enregistrement de l'évaluation…">Soumettre l&apos;évaluation</FormButton>
            </div>
          </form>
        ) : null}
      </Dialog>

      {/* --------------------------------------- Dialog : note interne (Étape 4) */}
      <Dialog
        open={noteTarget !== null}
        onClose={() => setNoteTarget(null)}
        title={noteTarget ? `Note interne — ${noteTarget.candidateName}` : "Note interne"}
        description="Visible uniquement par l'équipe RH : horodatée et journalisée dans AuditLog."
      >
        {noteTarget ? (
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault()
              startAction(async () => {
                const formData = new FormData()
                formData.set("organizationId", organizationId)
                formData.set("applicationId", noteTarget.id)
                formData.set("note", noteText)
                const result = await addApplicationNoteAction(INITIAL_TALENT_STATE, formData)
                if (result.error) {
                  setFeedback({ kind: "error", message: result.error })
                } else if (result.success) {
                  setNoteTarget(null)
                  setNoteText("")
                  setFeedback({ kind: "success", message: result.success })
                  router.refresh()
                }
              })
            }}
          >
            {noteTarget.notes ? (
              <div className="max-h-40 overflow-y-auto rounded-xl bg-muted/60 p-3">
                <p className="whitespace-pre-line text-xs text-muted-foreground">{noteTarget.notes}</p>
              </div>
            ) : null}
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="note-internal">Nouvelle note *</Label>
              <Textarea
                id="note-internal"
                rows={4}
                required
                minLength={2}
                maxLength={2000}
                value={noteText}
                onChange={(event) => setNoteText(event.target.value)}
                placeholder="Observations internes, avis sur le CV, points à vérifier en entretien…"
              />
            </div>

            <div className="flex items-center justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setNoteTarget(null)}>
                Annuler
              </Button>
              <FormButton pendingLabel="Enregistrement…">Ajouter la note</FormButton>
            </div>
          </form>
        ) : null}
      </Dialog>
    </div>
  )
}
