"use server"

import { revalidatePath } from "next/cache"
import { prisma } from "@/lib/prisma"
import { AUDIT_ACTIONS, logAudit } from "@/lib/security/audit"
import { MAX_CV_SIZE_BYTES, saveUpload } from "@/lib/storage"
import { extractTextFromPdf } from "@/lib/ai/pdf-text"
import { analyzeCv, extractSkillsFromText } from "@/lib/ai/engine"
import { dispatchAutomationTrigger } from "@/lib/ai/automations"
import { findOrCreateClientUser } from "@/lib/client-user"
import type { AuthActionState } from "@/lib/actions/types"

/**
 * ===========================================================================
 * OVYXORA — Server Actions publiques Talent AI (LOT 7)
 * ---------------------------------------------------------------------------
 * Candidature publique à une offre : compte Connect retrouvé ou créé, CV PDF
 * stocké, texte extrait puis analysé par le moteur IA (score /100, points
 * forts, points de vigilance, résumé), notification au propriétaire et audit.
 * ===========================================================================
 */

function firstError(error: { issues: Array<{ message: string }> }): string {
  return error.issues[0]?.message ?? "Les informations transmises sont incomplètes."
}

export async function publicApplyAction(
  _prevState: AuthActionState,
  formData: FormData
): Promise<AuthActionState> {
  const offerId = formData.get("offerId")?.toString().trim() ?? ""
  const name = formData.get("name")?.toString().trim() ?? ""
  const email = formData.get("email")?.toString().trim().toLowerCase() ?? ""
  const phone = formData.get("phone")?.toString().trim() ?? ""
  const coverLetter = formData.get("coverLetter")?.toString().trim() ?? ""
  const cvFile = formData.get("cv")

  if (name.length < 2) {
    return { error: "Votre nom complet est requis (2 caractères minimum)." }
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { error: "Votre adresse e-mail est invalide." }
  }

  // Offre : publiée, dans une organisation publique avec Talent AI activé.
  const offer = await prisma.jobOffer.findUnique({
    where: { id: offerId },
    include: {
      organization: { select: { id: true, name: true, isPublic: true, activeModules: true, ownerId: true } },
    },
  })
  if (!offer || offer.status !== "PUBLISHED" || !offer.organization.isPublic) {
    return { error: "Cette offre n'est plus disponible." }
  }
  if (!offer.organization.activeModules.includes("TALENT_AI")) {
    return { error: "Cette organisation n'accepte plus les candidatures." }
  }

  // CV obligatoire : PDF de 5 Mo maximum.
  if (!(cvFile instanceof File) || cvFile.size === 0) {
    return { error: "Votre CV au format PDF est requis." }
  }
  if (cvFile.type !== "application/pdf" && !cvFile.name.toLowerCase().endsWith(".pdf")) {
    return { error: "Le CV doit être au format PDF." }
  }
  if (cvFile.size > MAX_CV_SIZE_BYTES) {
    return { error: "Le CV dépasse la taille maximale de 5 Mo." }
  }

  const candidate = await findOrCreateClientUser({ email, name, phone })

  // Une seule candidature par offre et par candidat.
  const existingApplication = await prisma.application.findFirst({
    where: { jobOfferId: offer.id, candidateId: candidate.id },
    select: { id: true },
  })
  if (existingApplication) {
    return {
      error: "Vous avez déjà postulé à cette offre : suivez votre candidature depuis votre espace OVYXORA Connect.",
    }
  }

  const buffer = Buffer.from(await cvFile.arrayBuffer())
  const upload = await saveUpload("cv", buffer, cvFile.name)

  // Analyse IA : extraction du texte PDF puis scoring sur 100 points.
  let cvText = ""
  try {
    cvText = await extractTextFromPdf(buffer)
  } catch (error) {
    console.error("[OVYXORA TALENT] Extraction PDF impossible :", error)
    cvText = `${name} ${offer.title} ${coverLetter}`
  }

  const analysis = analyzeCv({
    cvText,
    coverLetter: coverLetter.length > 0 ? coverLetter : null,
    jobOffer: { title: offer.title, description: offer.description, requirements: offer.requirements },
  })

  const detectedSkills = extractSkillsFromText(cvText)
  if (detectedSkills.length > 0) {
    let candidateSkills: string[] = []
    try {
      const parsed = JSON.parse((await prisma.user.findUnique({ where: { id: candidate.id }, select: { skills: true } }))?.skills ?? "[]")
      candidateSkills = Array.isArray(parsed) ? parsed.map(String) : []
    } catch {
      candidateSkills = []
    }
    if (candidateSkills.length === 0) {
      await prisma.user.update({
        where: { id: candidate.id },
        data: { skills: JSON.stringify(detectedSkills.slice(0, 30)) },
      })
    }
  }

  const application = await prisma.application.create({
    data: {
      jobOfferId: offer.id,
      organizationId: offer.organization.id,
      candidateId: candidate.id,
      cvUrl: upload.publicPath,
      coverLetter: coverLetter.length > 0 ? coverLetter : null,
      aiScore: analysis.score,
      aiStrengths: JSON.stringify(analysis.strengths),
      aiWeaknesses: JSON.stringify(analysis.weaknesses),
      aiSummary: analysis.summary,
      status: "NEW",
    },
  })

  // Notification au propriétaire de l'organisation.
  await prisma.notification.create({
    data: {
      userId: offer.organization.ownerId,
      organizationId: offer.organization.id,
      title: `Nouvelle candidature : ${offer.title}`,
      message: `${name} a postulé avec un score IA de ${analysis.score}/100. Ouvrez Talent AI pour trier votre pipeline.`,
      type: "INFO",
      actionUrl: "/business/talent",
    },
  })

  await logAudit({
    userId: candidate.id,
    organizationId: offer.organization.id,
    action: AUDIT_ACTIONS.APPLICATION_RECEIVED,
    entityType: "Application",
    entityId: application.id,
    details: { offer: offer.title, candidate: email, cvSize: upload.sizeBytes },
  })
  await logAudit({
    userId: candidate.id,
    organizationId: offer.organization.id,
    action: AUDIT_ACTIONS.APPLICATION_ANALYZED,
    entityType: "Application",
    entityId: application.id,
    details: { score: analysis.score, strengths: analysis.strengths.length },
  })

  // Automatisations intermodules (Étape 5) : déclencheur « Nouveau candidat ».
  await dispatchAutomationTrigger(offer.organization.id, "NEW_CANDIDATE", {
    candidateName: name,
    candidateEmail: email,
    offerTitle: offer.title,
    aiScore: analysis.score,
  })

  revalidatePath("/business/talent")
  revalidatePath("/business/dashboard")

  return {
    success: `Candidature envoyée ! Votre CV a été analysé par l'IA (score ${analysis.score}/100) : ${offer.organization.name} vous contactera via votre espace OVYXORA Connect.`,
  }
}
