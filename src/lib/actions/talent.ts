"use server"

import { revalidatePath } from "next/cache"
import { prisma } from "@/lib/prisma"
import { authorizeAction } from "@/lib/session"
import { hasPermission, hasGranularPermissionFor, parseCustomRolePermissions } from "@/lib/rbac-core"
import { AUDIT_ACTIONS, logAudit } from "@/lib/security/audit"
import {
  jobOfferSchema,
  jobOfferStatusSchema,
  applicationStatusSchema,
  interviewSchema,
  jobGenerationSchema,
  structuredInterviewSchema,
  interviewStatusSchema,
  interviewEvaluationSchema,
  applicationNoteSchema,
} from "@/lib/validations"
import { generateJobOfferDraft } from "@/lib/ai/engine"
import { dispatchAutomationTrigger } from "@/lib/ai/automations"
import { sendApplicationStatusEmail } from "@/lib/mail"
import { getCommunicationPrefs } from "@/lib/connect-prefs"
import type { TalentActionState } from "@/lib/actions/types"

/**
 * ===========================================================================
 * OVYXORA — Server Actions Talent AI (LOT 4 + Étape 4)
 * ---------------------------------------------------------------------------
 * Cycle complet du recrutement : création et publication d'offres, génération
 * IA de fiches de poste, évolution du pipeline des candidatures avec e-mails
 * automatiques, planification d'entretiens et conversion d'une recrue en
 * collaborateur. Toutes les actions exigent la permission `hr_write` et le
 * module TALENT_AI activé.
 * Étape 4 (incréments) : entretiens structurés (format présentiel/visio,
 * évaluateurs multiples, grille de notation + score global), cycle de vie des
 * entretiens et notes internes sur les candidatures. Les évaluateurs habilités
 * (RBAC granulaire « interviews:update ») participent sans accès RH complet.
 * ===========================================================================
 */

/** Grille d'évaluation standard OVYXORA (100 points) quand aucune grille personnalisée n'est fournie. */
const DEFAULT_EVALUATION_GRID = [
  { label: "Compétences techniques", noteMax: 30 },
  { label: "Communication & présentation", noteMax: 20 },
  { label: "Expérience & parcours", noteMax: 30 },
  { label: "Adéquation avec le poste", noteMax: 20 },
]

function firstZodError(error: { issues: Array<{ message: string }> }): string {
  return error.issues[0]?.message ?? "Les informations transmises sont incomplètes."
}

// ---------------------------------------------------------------------------
// 1. Création d'une offre d'emploi
// ---------------------------------------------------------------------------

export async function createJobOfferAction(
  _prevState: TalentActionState,
  formData: FormData
): Promise<TalentActionState> {
  const parsed = jobOfferSchema.safeParse({
    organizationId: formData.get("organizationId"),
    title: formData.get("title"),
    department: formData.get("department") ?? "",
    location: formData.get("location") ?? "",
    contractType: formData.get("contractType"),
    salaryMin: formData.get("salaryMin") === "" ? undefined : formData.get("salaryMin"),
    salaryMax: formData.get("salaryMax") === "" ? undefined : formData.get("salaryMax"),
    description: formData.get("description"),
    requirements: formData.get("requirements") ?? "",
    status: formData.get("status") ?? "DRAFT",
  })
  if (!parsed.success) {
    return { error: firstZodError(parsed.error) }
  }

  const auth = await authorizeAction(parsed.data.organizationId, {
    module: "TALENT_AI",
    permission: "hr_write",
  })
  if (!auth.ok) {
    return { error: auth.error }
  }

  const salaryMin = parsed.data.salaryMin
  const salaryMax = parsed.data.salaryMax
  if (salaryMin != null && salaryMax != null && salaryMin > salaryMax) {
    return { error: "Le salaire minimum ne peut pas dépasser le salaire maximum." }
  }

  const offer = await prisma.jobOffer.create({
    data: {
      organizationId: auth.organization.id,
      title: parsed.data.title,
      department:
        parsed.data.department && parsed.data.department.length > 0 ? parsed.data.department : null,
      location: parsed.data.location && parsed.data.location.length > 0 ? parsed.data.location : null,
      contractType: parsed.data.contractType,
      salaryMin: salaryMin ?? null,
      salaryMax: salaryMax ?? null,
      description: parsed.data.description,
      requirements:
        parsed.data.requirements && parsed.data.requirements.length > 0 ? parsed.data.requirements : "",
      status: parsed.data.status,
    },
  })

  await logAudit({
    userId: auth.user.id,
    organizationId: auth.organization.id,
    action: AUDIT_ACTIONS.JOB_OFFER_CREATED,
    entityType: "JobOffer",
    entityId: offer.id,
    details: { title: parsed.data.title, contractType: parsed.data.contractType, status: parsed.data.status },
  })

  revalidatePath("/business/talent")
  revalidatePath("/business/dashboard")

  return {
    success:
      parsed.data.status === "PUBLISHED"
        ? `Offre « ${parsed.data.title} » créée et publiée : elle rejoint immédiatement les annonces visibles des candidats.`
        : `Offre « ${parsed.data.title} » enregistrée en brouillon.`,
  }
}

// ---------------------------------------------------------------------------
// 2. Changement de statut d'une offre (brouillon / publiée / clôturée)
// ---------------------------------------------------------------------------

export async function updateJobOfferStatusAction(
  _prevState: TalentActionState,
  formData: FormData
): Promise<TalentActionState> {
  const parsed = jobOfferStatusSchema.safeParse({
    organizationId: formData.get("organizationId"),
    jobOfferId: formData.get("jobOfferId"),
    status: formData.get("status"),
  })
  if (!parsed.success) {
    return { error: firstZodError(parsed.error) }
  }

  const auth = await authorizeAction(parsed.data.organizationId, {
    module: "TALENT_AI",
    permission: "hr_write",
  })
  if (!auth.ok) {
    return { error: auth.error }
  }

  const offer = await prisma.jobOffer.findUnique({
    where: { id: parsed.data.jobOfferId },
    select: { id: true, title: true, status: true, organizationId: true },
  })
  if (!offer || offer.organizationId !== auth.organization.id) {
    return { error: "Offre d'emploi introuvable dans votre organisation." }
  }
  if (offer.status === parsed.data.status) {
    return { error: "Cette offre possède déjà ce statut." }
  }

  await prisma.jobOffer.update({
    where: { id: offer.id },
    data: { status: parsed.data.status },
  })

  await logAudit({
    userId: auth.user.id,
    organizationId: auth.organization.id,
    action: AUDIT_ACTIONS.JOB_OFFER_STATUS_CHANGED,
    entityType: "JobOffer",
    entityId: offer.id,
    details: { title: offer.title, from: offer.status, to: parsed.data.status },
  })

  revalidatePath("/business/talent")

  return { success: `Statut de l'offre « ${offer.title} » mis à jour.` }
}

// ---------------------------------------------------------------------------
// 3. Génération IA d'une fiche de poste
// ---------------------------------------------------------------------------

export async function generateJobOfferAction(
  _prevState: TalentActionState,
  formData: FormData
): Promise<TalentActionState> {
  const parsed = jobGenerationSchema.safeParse({
    organizationId: formData.get("organizationId"),
    title: formData.get("title"),
    keywords: formData.get("keywords") ?? "",
    contractType: formData.get("contractType") ?? "CDI",
  })
  if (!parsed.success) {
    return { error: firstZodError(parsed.error) }
  }

  const auth = await authorizeAction(parsed.data.organizationId, {
    module: "TALENT_AI",
    permission: "hr_write",
  })
  if (!auth.ok) {
    return { error: auth.error }
  }

  const draft = generateJobOfferDraft({
    title: parsed.data.title,
    keywords: parsed.data.keywords,
    contractType: parsed.data.contractType,
  })

  await logAudit({
    userId: auth.user.id,
    organizationId: auth.organization.id,
    action: AUDIT_ACTIONS.AI_JOB_GENERATED,
    entityType: "JobOffer",
    details: { title: parsed.data.title, contractType: parsed.data.contractType },
  })

  return {
    success: `Fiche de poste générée par OVYXORA AI pour « ${parsed.data.title} » : relisez et adaptez-la avant publication.`,
    generatedDescription: draft.description,
    generatedRequirements: draft.requirements,
  }
}

// ---------------------------------------------------------------------------
// 4. Évolution d'une candidature dans le pipeline (+ e-mail automatique)
// ---------------------------------------------------------------------------

export async function updateApplicationStatusAction(
  _prevState: TalentActionState,
  formData: FormData
): Promise<TalentActionState> {
  const parsed = applicationStatusSchema.safeParse({
    organizationId: formData.get("organizationId"),
    applicationId: formData.get("applicationId"),
    status: formData.get("status"),
    notes: formData.get("notes") ?? "",
  })
  if (!parsed.success) {
    return { error: firstZodError(parsed.error) }
  }

  const auth = await authorizeAction(parsed.data.organizationId, {
    module: "TALENT_AI",
    permission: "hr_write",
  })
  if (!auth.ok) {
    return { error: auth.error }
  }

  const application = await prisma.application.findUnique({
    where: { id: parsed.data.applicationId },
    include: {
      candidate: { select: { id: true, name: true, email: true } },
      jobOffer: { select: { id: true, title: true } },
    },
  })
  if (!application || application.organizationId !== auth.organization.id) {
    return { error: "Candidature introuvable dans votre organisation." }
  }
  if (application.status === parsed.data.status) {
    return { error: "Cette candidature possède déjà ce statut." }
  }

  const notes =
    parsed.data.notes && parsed.data.notes.length > 0
      ? [application.notes, parsed.data.notes].filter(Boolean).join("\n---\n")
      : application.notes

  await prisma.application.update({
    where: { id: application.id },
    data: { status: parsed.data.status, notes },
  })

  // Préférences de communication (Étape 6) : e-mails de candidature désactivables.
  if ((await getCommunicationPrefs(application.candidate.id)).application) {
    await sendApplicationStatusEmail(
      application.candidate.email,
      application.candidate.name,
      application.jobOffer.title,
      auth.organization.name,
      parsed.data.status
    )
  }

  await prisma.notification.create({
    data: {
      userId: application.candidate.id,
      organizationId: auth.organization.id,
      title: `Candidature mise à jour : ${application.jobOffer.title}`,
      message: `Le statut de votre candidature chez ${auth.organization.name} vient d'évoluer. Consultez votre espace OVYXORA Connect pour les détails.`,
      type: parsed.data.status === "REJECTED" ? "WARNING" : "SUCCESS",
      actionUrl: "/connect",
    },
  })

  await logAudit({
    userId: auth.user.id,
    organizationId: auth.organization.id,
    action: AUDIT_ACTIONS.APPLICATION_STATUS_CHANGED,
    entityType: "Application",
    entityId: application.id,
    details: { candidate: application.candidate.email, from: application.status, to: parsed.data.status },
  })

  // Automatisations intermodules (Étape 5) : déclencheur « Candidat recruté ».
  if (parsed.data.status === "HIRED") {
    await dispatchAutomationTrigger(auth.organization.id, "CANDIDATE_HIRED", {
      candidateName: application.candidate.name,
      candidateEmail: application.candidate.email,
      offerTitle: application.jobOffer.title,
    })
  }

  revalidatePath("/business/talent")
  revalidatePath("/business/dashboard")

  return { success: `Candidature de ${application.candidate.name} déplacée dans le pipeline.` }
}

// ---------------------------------------------------------------------------
// 5. Planification d'un entretien
// ---------------------------------------------------------------------------

export async function scheduleInterviewAction(
  _prevState: TalentActionState,
  formData: FormData
): Promise<TalentActionState> {
  const parsed = interviewSchema.safeParse({
    organizationId: formData.get("organizationId"),
    applicationId: formData.get("applicationId"),
    interviewDate: formData.get("interviewDate"),
    interviewLink: formData.get("interviewLink") ?? "",
  })
  if (!parsed.success) {
    return { error: firstZodError(parsed.error) }
  }

  const auth = await authorizeAction(parsed.data.organizationId, {
    module: "TALENT_AI",
    permission: "hr_write",
  })
  if (!auth.ok) {
    return { error: auth.error }
  }

  const application = await prisma.application.findUnique({
    where: { id: parsed.data.applicationId },
    include: {
      candidate: { select: { id: true, name: true, email: true } },
      jobOffer: { select: { title: true } },
    },
  })
  if (!application || application.organizationId !== auth.organization.id) {
    return { error: "Candidature introuvable dans votre organisation." }
  }

  const interviewDate = new Date(parsed.data.interviewDate)
  if (Number.isNaN(interviewDate.getTime())) {
    return { error: "La date de l'entretien est invalide." }
  }
  if (interviewDate.getTime() < Date.now()) {
    return { error: "La date de l'entretien doit être dans le futur." }
  }

  const interviewLink =
    parsed.data.interviewLink && parsed.data.interviewLink.length > 0 ? parsed.data.interviewLink : null

  await prisma.application.update({
    where: { id: application.id },
    data: {
      status: "INTERVIEW",
      interviewDate,
      interviewLink,
    },
  })

  // Préférences de communication (Étape 6) : e-mails de candidature désactivables.
  if ((await getCommunicationPrefs(application.candidate.id)).application) {
    await sendApplicationStatusEmail(
      application.candidate.email,
      application.candidate.name,
      application.jobOffer.title,
      auth.organization.name,
      "INTERVIEW",
      { date: interviewDate, link: interviewLink ?? undefined }
    )
  }

  await prisma.notification.create({
    data: {
      userId: application.candidate.id,
      organizationId: auth.organization.id,
      title: `Entretien programmé : ${application.jobOffer.title}`,
      message: `Votre entretien avec ${auth.organization.name} est prévu. Tous les détails sont disponibles dans votre espace OVYXORA Connect.`,
      type: "INFO",
      actionUrl: "/connect",
    },
  })

  await logAudit({
    userId: auth.user.id,
    organizationId: auth.organization.id,
    action: AUDIT_ACTIONS.INTERVIEW_SCHEDULED,
    entityType: "Application",
    entityId: application.id,
    details: {
      candidate: application.candidate.email,
      interviewDate: interviewDate.toISOString(),
      link: interviewLink,
    },
  })

  // Automatisations intermodules (Étape 5) : déclencheur « Entretien programmé ».
  await dispatchAutomationTrigger(auth.organization.id, "INTERVIEW_SCHEDULED", {
    candidateName: application.candidate.name,
    candidateEmail: application.candidate.email,
    offerTitle: application.jobOffer.title,
    interviewDate: interviewDate.toLocaleString("fr-FR", { dateStyle: "full", timeStyle: "short" }),
  })

  revalidatePath("/business/talent")

  return {
    success: `Entretien planifié avec ${application.candidate.name} — l'e-mail de convocation a été envoyé.`,
  }
}

// ---------------------------------------------------------------------------
// 6. Conversion d'une recrue en collaborateur (pont Recrutement → Équipe)
// ---------------------------------------------------------------------------

export async function convertToCollaboratorAction(
  _prevState: TalentActionState,
  formData: FormData
): Promise<TalentActionState> {
  const organizationId = formData.get("organizationId")?.toString() ?? ""
  const applicationId = formData.get("applicationId")?.toString() ?? ""
  if (!organizationId || !applicationId) {
    return { error: "Les informations de conversion sont incomplètes." }
  }

  const auth = await authorizeAction(organizationId, {
    module: "TALENT_AI",
    permission: "hr_write",
  })
  if (!auth.ok) {
    return { error: auth.error }
  }

  const application = await prisma.application.findUnique({
    where: { id: applicationId },
    include: {
      candidate: { select: { id: true, name: true, email: true } },
      jobOffer: { select: { title: true } },
    },
  })
  if (!application || application.organizationId !== auth.organization.id) {
    return { error: "Candidature introuvable dans votre organisation." }
  }
  if (application.status !== "HIRED") {
    return { error: "Seule une candidature marquée « Recrutée » peut être convertie en collaborateur." }
  }

  const existingMembership = await prisma.organizationMember.findUnique({
    where: { userId_organizationId: { userId: application.candidate.id, organizationId: auth.organization.id } },
  })
  if (existingMembership?.isActive) {
    return { error: `${application.candidate.name} fait déjà partie de votre équipe.` }
  }

  await prisma.$transaction([
    prisma.user.update({
      where: { id: application.candidate.id },
      data: { globalRole: "BUSINESS_USER" },
    }),
    existingMembership
      ? prisma.organizationMember.update({
          where: { id: existingMembership.id },
          data: { isActive: true, role: "STAFF", jobTitle: application.jobOffer.title },
        })
      : prisma.organizationMember.create({
          data: {
            userId: application.candidate.id,
            organizationId: auth.organization.id,
            role: "STAFF",
            jobTitle: application.jobOffer.title,
            invitedBy: auth.user.id,
          },
        }),
    prisma.notification.create({
      data: {
        userId: application.candidate.id,
        organizationId: auth.organization.id,
        title: "Bienvenue dans l'équipe !",
        message: `Votre candidature a abouti : vous rejoignez ${auth.organization.name} en tant que collaborateur. Votre espace OVYXORA BUSINESS est prêt.`,
        type: "SUCCESS",
        actionUrl: "/business/dashboard",
      },
    }),
  ])

  await logAudit({
    userId: auth.user.id,
    organizationId: auth.organization.id,
    action: AUDIT_ACTIONS.TEAM_MEMBER_CONVERTED,
    entityType: "Application",
    entityId: application.id,
    details: { candidate: application.candidate.email, jobTitle: application.jobOffer.title },
  })

  revalidatePath("/business/talent")
  revalidatePath("/business/equipe")

  return {
    success: `${application.candidate.name} a rejoint votre équipe en tant que collaborateur : son compte OVYXORA BUSINESS est actif.`,
  }
}

// ---------------------------------------------------------------------------
// 7. Entretien structuré (Étape 4) — format, évaluateurs multiples, grille
// ---------------------------------------------------------------------------

export async function createStructuredInterviewAction(
  _prevState: TalentActionState,
  formData: FormData
): Promise<TalentActionState> {
  let evaluatorIds: unknown = []
  let gridItems: unknown = []
  try {
    evaluatorIds = JSON.parse(formData.get("evaluatorIds")?.toString() ?? "[]")
  } catch {
    evaluatorIds = []
  }
  try {
    gridItems = JSON.parse(formData.get("gridItems")?.toString() ?? "[]")
  } catch {
    gridItems = []
  }

  const parsed = structuredInterviewSchema.safeParse({
    organizationId: formData.get("organizationId"),
    applicationId: formData.get("applicationId"),
    scheduledAt: formData.get("scheduledAt"),
    format: formData.get("format") ?? "VISIO",
    location: formData.get("location") ?? "",
    meetingLink: formData.get("meetingLink") ?? "",
    evaluatorIds,
    gridItems,
  })
  if (!parsed.success) {
    return { error: firstZodError(parsed.error) }
  }

  const auth = await authorizeAction(parsed.data.organizationId, {
    module: "TALENT_AI",
    permission: "hr_write",
  })
  if (!auth.ok) {
    return { error: auth.error }
  }

  const application = await prisma.application.findUnique({
    where: { id: parsed.data.applicationId },
    include: {
      candidate: { select: { id: true, name: true, email: true } },
      jobOffer: { select: { title: true } },
    },
  })
  if (!application || application.organizationId !== auth.organization.id) {
    return { error: "Candidature introuvable dans votre organisation." }
  }
  if (["HIRED", "REJECTED"].includes(application.status)) {
    return { error: "Cette candidature est déjà clôturée : impossible de programmer un entretien." }
  }

  const scheduledAt = new Date(parsed.data.scheduledAt)
  if (Number.isNaN(scheduledAt.getTime())) {
    return { error: "La date de l'entretien est invalide." }
  }
  if (scheduledAt.getTime() < Date.now()) {
    return { error: "La date de l'entretien doit être dans le futur." }
  }

  // Évaluateurs : seuls les membres actifs de l'organisation peuvent être désignés.
  const memberUserIds = await prisma.organizationMember.findMany({
    where: { organizationId: auth.organization.id, isActive: true },
    select: { userId: true },
  })
  const assignable = new Set(memberUserIds.map((member) => member.userId))
  const evaluatorIdList = Array.from(new Set(parsed.data.evaluatorIds.filter((id) => assignable.has(id))))

  // Grille : personnalisée si fournie, sinon la grille standard OVYXORA (100 points).
  const grid =
    parsed.data.gridItems.length > 0
      ? parsed.data.gridItems.map((item) => ({ label: item.label, noteMax: item.noteMax }))
      : DEFAULT_EVALUATION_GRID

  const interview = await prisma.interview.create({
    data: {
      organizationId: auth.organization.id,
      applicationId: application.id,
      scheduledAt,
      format: parsed.data.format,
      location:
        parsed.data.format === "PRESENTIEL" && parsed.data.location && parsed.data.location.length > 0
          ? parsed.data.location
          : null,
      meetingLink:
        parsed.data.format === "VISIO" && parsed.data.meetingLink && parsed.data.meetingLink.length > 0
          ? parsed.data.meetingLink
          : null,
      status: "SCHEDULED",
      evaluatorIds: JSON.stringify(evaluatorIdList),
      evaluationGrid: JSON.stringify(grid),
      createdById: auth.user.id,
    },
  })

  await prisma.application.update({
    where: { id: application.id },
    data: {
      status: "INTERVIEW",
      interviewDate: scheduledAt,
      interviewLink: parsed.data.format === "VISIO" ? (interview.meetingLink ?? null) : null,
    },
  })

  // Préférences de communication (Étape 6) : e-mails de candidature désactivables.
  if ((await getCommunicationPrefs(application.candidate.id)).application) {
    await sendApplicationStatusEmail(
      application.candidate.email,
      application.candidate.name,
      application.jobOffer.title,
      auth.organization.name,
      "INTERVIEW",
      { date: scheduledAt, link: parsed.data.format === "VISIO" ? (interview.meetingLink ?? undefined) : undefined }
    )
  }

  await prisma.notification.create({
    data: {
      userId: application.candidate.id,
      organizationId: auth.organization.id,
      title: `Entretien programmé : ${application.jobOffer.title}`,
      message: `Votre entretien avec ${auth.organization.name} est prévu le ${scheduledAt.toLocaleString("fr-FR", { dateStyle: "long", timeStyle: "short" })} (${parsed.data.format === "PRESENTIEL" ? "en présentiel" : "en visioconférence"}). Tous les détails sont dans votre espace OVYXORA Connect.`,
      type: "INFO",
      actionUrl: "/connect",
    },
  })

  // Notification des évaluateurs désignés (hors responsable RH).
  for (const evaluatorId of evaluatorIdList) {
    if (evaluatorId === auth.user.id) continue
    await prisma.notification.create({
      data: {
        userId: evaluatorId,
        organizationId: auth.organization.id,
        title: "Entretien à évaluer",
        message: `Vous avez été désigné comme évaluateur pour l'entretien de ${application.candidate.name} (${application.jobOffer.title}), prévu le ${scheduledAt.toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" })}.`,
        type: "INFO",
        actionUrl: "/business/talent",
      },
    })
  }

  await logAudit({
    userId: auth.user.id,
    organizationId: auth.organization.id,
    action: AUDIT_ACTIONS.INTERVIEW_CREATED,
    entityType: "Interview",
    entityId: interview.id,
    details: {
      candidate: application.candidate.email,
      jobOffer: application.jobOffer.title,
      scheduledAt: scheduledAt.toISOString(),
      format: parsed.data.format,
      evaluators: evaluatorIdList.length,
      criteria: grid.length,
    },
  })

  revalidatePath("/business/talent")
  revalidatePath("/business/dashboard")

  return {
    success: `Entretien structuré programmé avec ${application.candidate.name} le ${scheduledAt.toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" })} — convocation envoyée et ${evaluatorIdList.length} évaluateur(s) notifié(s).`,
  }
}

// ---------------------------------------------------------------------------
// 8. Cycle de vie d'un entretien (Étape 4) — hr_write ou évaluateur désigné
// ---------------------------------------------------------------------------

export async function updateInterviewStatusAction(
  _prevState: TalentActionState,
  formData: FormData
): Promise<TalentActionState> {
  const parsed = interviewStatusSchema.safeParse({
    organizationId: formData.get("organizationId"),
    interviewId: formData.get("interviewId"),
    status: formData.get("status"),
  })
  if (!parsed.success) {
    return { error: firstZodError(parsed.error) }
  }

  const auth = await authorizeAction(parsed.data.organizationId, { module: "TALENT_AI" })
  if (!auth.ok) {
    return { error: auth.error }
  }

  const interview = await prisma.interview.findUnique({
    where: { id: parsed.data.interviewId },
    include: {
      application: {
        include: {
          candidate: { select: { id: true, name: true, email: true } },
          jobOffer: { select: { title: true } },
        },
      },
    },
  })
  if (!interview || interview.organizationId !== auth.organization.id) {
    return { error: "Entretien introuvable dans votre organisation." }
  }
  if (interview.status === parsed.data.status) {
    return { error: "Cet entretien possède déjà ce statut." }
  }

  const evaluatorIds = (() => {
    try {
      const parsedIds = JSON.parse(interview.evaluatorIds)
      return Array.isArray(parsedIds) ? parsedIds.map(String) : []
    } catch {
      return []
    }
  })()
  const isHr = hasPermission(auth.role, "hr_write")
  const isDesignatedEvaluator = evaluatorIds.includes(auth.user.id)
  if (!isHr && !isDesignatedEvaluator) {
    return { error: "Seul le responsable RH ou un évaluateur désigné peut modifier cet entretien." }
  }

  await prisma.interview.update({
    where: { id: interview.id },
    data: { status: parsed.data.status },
  })

  if (parsed.data.status === "CANCELLED" && isHr) {
    await prisma.notification.create({
      data: {
        userId: interview.application.candidate.id,
        organizationId: auth.organization.id,
        title: "Entretien annulé",
        message: `Votre entretien prévu pour le poste « ${interview.application.jobOffer.title} » chez ${auth.organization.name} a été annulé. L'équipe vous recontactera pour le replanifier.`,
        type: "WARNING",
        actionUrl: "/connect",
      },
    })
  }

  await logAudit({
    userId: auth.user.id,
    organizationId: auth.organization.id,
    action: AUDIT_ACTIONS.INTERVIEW_STATUS_CHANGED,
    entityType: "Interview",
    entityId: interview.id,
    details: {
      candidate: interview.application.candidate.email,
      from: interview.status,
      to: parsed.data.status,
      role: isHr ? "hr" : "evaluator",
    },
  })

  revalidatePath("/business/talent")

  return { success: `Statut de l'entretien mis à jour : ${parsed.data.status}.` }
}

// ---------------------------------------------------------------------------
// 9. Soumission d'une évaluation d'entretien (Étape 4) — grille + score global
// ---------------------------------------------------------------------------

export async function submitInterviewEvaluationAction(
  _prevState: TalentActionState,
  formData: FormData
): Promise<TalentActionState> {
  let grid: unknown = []
  try {
    grid = JSON.parse(formData.get("grid")?.toString() ?? "[]")
  } catch {
    grid = []
  }

  const parsed = interviewEvaluationSchema.safeParse({
    organizationId: formData.get("organizationId"),
    interviewId: formData.get("interviewId"),
    grid,
    scoreOverall: formData.get("scoreOverall"),
    notes: formData.get("notes") ?? "",
  })
  if (!parsed.success) {
    return { error: firstZodError(parsed.error) }
  }

  const auth = await authorizeAction(parsed.data.organizationId, { module: "TALENT_AI" })
  if (!auth.ok) {
    return { error: auth.error }
  }

  const interview = await prisma.interview.findUnique({
    where: { id: parsed.data.interviewId },
    include: {
      application: {
        include: {
          candidate: { select: { id: true, name: true, email: true } },
          jobOffer: { select: { title: true } },
        },
      },
    },
  })
  if (!interview || interview.organizationId !== auth.organization.id) {
    return { error: "Entretien introuvable dans votre organisation." }
  }
  if (interview.status === "CANCELLED") {
    return { error: "Cet entretien a été annulé : il ne peut plus être évalué." }
  }

  const evaluatorIds = (() => {
    try {
      const parsedIds = JSON.parse(interview.evaluatorIds)
      return Array.isArray(parsedIds) ? parsedIds.map(String) : []
    } catch {
      return []
    }
  })()
  const isHr = hasPermission(auth.role, "hr_write")
  const isDesignatedEvaluator = evaluatorIds.includes(auth.user.id)
  if (!isHr && !isDesignatedEvaluator) {
    return { error: "Seul le responsable RH ou un évaluateur désigné peut soumettre cette évaluation." }
  }
  if (!isHr) {
    // Évaluateur sans accès RH complet : permission granulaire obligatoire.
    const membership = await prisma.organizationMember.findUnique({
      where: { userId_organizationId: { userId: auth.user.id, organizationId: auth.organization.id } },
      include: { customRole: { select: { permissions: true } } },
    })
    const allowed = hasGranularPermissionFor(
      {
        role: auth.role,
        customPermissions: membership?.customRole
          ? parseCustomRolePermissions(membership.customRole.permissions)
          : null,
      },
      "interviews:update"
    )
    if (!allowed) {
      return { error: "Votre rôle ne couvre pas la soumission d'évaluations (RBAC granulaire)." }
    }
  }

  // Chaque note est bornée par sa note maximale — vérification serveur stricte.
  for (const item of parsed.data.grid) {
    if (item.note > item.noteMax) {
      return { error: `« ${item.label} » : la note dépasse le maximum autorisé (${item.noteMax}).` }
    }
  }

  const cleanGrid = parsed.data.grid.map((item) => ({
    label: item.label,
    note: item.note,
    noteMax: item.noteMax,
    ...(item.commentaire && item.commentaire.length > 0 ? { commentaire: item.commentaire } : {}),
  }))

  await prisma.interview.update({
    where: { id: interview.id },
    data: {
      evaluationGrid: JSON.stringify(cleanGrid),
      scoreOverall: parsed.data.scoreOverall,
      notes: parsed.data.notes && parsed.data.notes.length > 0 ? parsed.data.notes : interview.notes,
      status: "COMPLETED",
    },
  })

  await logAudit({
    userId: auth.user.id,
    organizationId: auth.organization.id,
    action: AUDIT_ACTIONS.INTERVIEW_EVALUATED,
    entityType: "Interview",
    entityId: interview.id,
    details: {
      candidate: interview.application.candidate.email,
      jobOffer: interview.application.jobOffer.title,
      scoreOverall: parsed.data.scoreOverall,
      criteria: cleanGrid.length,
      evaluatedBy: isHr ? "hr" : "evaluator",
    },
  })

  revalidatePath("/business/talent")

  return {
    success: `Évaluation enregistrée pour ${interview.application.candidate.name} : score global ${parsed.data.scoreOverall}/100.`,
  }
}

// ---------------------------------------------------------------------------
// 10. Note interne sur une candidature (Étape 4)
// ---------------------------------------------------------------------------

export async function addApplicationNoteAction(
  _prevState: TalentActionState,
  formData: FormData
): Promise<TalentActionState> {
  const parsed = applicationNoteSchema.safeParse({
    organizationId: formData.get("organizationId"),
    applicationId: formData.get("applicationId"),
    note: formData.get("note"),
  })
  if (!parsed.success) {
    return { error: firstZodError(parsed.error) }
  }

  const auth = await authorizeAction(parsed.data.organizationId, {
    module: "TALENT_AI",
    permission: "hr_write",
  })
  if (!auth.ok) {
    return { error: auth.error }
  }

  const application = await prisma.application.findUnique({
    where: { id: parsed.data.applicationId },
    include: {
      candidate: { select: { name: true } },
      jobOffer: { select: { title: true } },
    },
  })
  if (!application || application.organizationId !== auth.organization.id) {
    return { error: "Candidature introuvable dans votre organisation." }
  }

  const stamp = `[${new Date().toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" })} — ${auth.user.name ?? "Équipe RH"}]`
  const notes = [application.notes, `${stamp} ${parsed.data.note}`].filter(Boolean).join("\n---\n")

  await prisma.application.update({
    where: { id: application.id },
    data: { notes },
  })

  await logAudit({
    userId: auth.user.id,
    organizationId: auth.organization.id,
    action: AUDIT_ACTIONS.APPLICATION_NOTE_ADDED,
    entityType: "Application",
    entityId: application.id,
    details: { candidate: application.candidate.name, jobOffer: application.jobOffer.title },
  })

  revalidatePath("/business/talent")

  return { success: "Note interne ajoutée à la candidature." }
}
