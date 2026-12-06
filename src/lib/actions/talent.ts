"use server"

import { revalidatePath } from "next/cache"
import { prisma } from "@/lib/prisma"
import { authorizeAction } from "@/lib/session"
import { AUDIT_ACTIONS, logAudit } from "@/lib/security/audit"
import {
  jobOfferSchema,
  jobOfferStatusSchema,
  applicationStatusSchema,
  interviewSchema,
  jobGenerationSchema,
} from "@/lib/validations"
import { generateJobOfferDraft } from "@/lib/ai/engine"
import { sendApplicationStatusEmail } from "@/lib/mail"
import type { TalentActionState } from "@/lib/actions/types"

/**
 * ===========================================================================
 * OVYXORA — Server Actions Talent AI (LOT 4)
 * ---------------------------------------------------------------------------
 * Cycle complet du recrutement : création et publication d'offres, génération
 * IA de fiches de poste, évolution du pipeline des candidatures avec e-mails
 * automatiques, planification d'entretiens et conversion d'une recrue en
 * collaborateur. Toutes les actions exigent la permission `hr_write` et le
 * module TALENT_AI activé.
 * ===========================================================================
 */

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

  await sendApplicationStatusEmail(
    application.candidate.email,
    application.candidate.name,
    application.jobOffer.title,
    auth.organization.name,
    parsed.data.status
  )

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

  await sendApplicationStatusEmail(
    application.candidate.email,
    application.candidate.name,
    application.jobOffer.title,
    auth.organization.name,
    "INTERVIEW",
    { date: interviewDate, link: interviewLink ?? undefined }
  )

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
