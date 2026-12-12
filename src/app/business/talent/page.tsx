import { prisma } from "@/lib/prisma"
import { getActiveWorkspace } from "@/lib/workspace-context"
import { requireBusinessMembership } from "@/lib/session"
import { hasPermission } from "@/lib/rbac-core"
import { TalentView } from "@/app/business/talent/talent-client"

/**
 * ===========================================================================
 * OVYXORA — Page Talent AI (LOT 4 + Étape 4)
 * ---------------------------------------------------------------------------
 * Offres d'emploi et pipeline complet des candidatures (scoring IA, Kanban,
 * entretiens, conversion en collaborateur). Consultation : hr_read ; actions :
 * hr_write. Module TALENT_AI requis.
 * Étape 4 (incréments) : entretiens structurés (modèle Interview, grille de
 * notation, évaluateurs) et rapports RH calculés côté serveur (candidatures,
 * postes ouverts, recrutements, taux de conversion). Les pages et actions
 * existantes restent inchangées — uniquement des données supplémentaires.
 * ===========================================================================
 */

export const metadata = { title: "Talent AI" }

export default async function TalentPage() {
  const workspace = await getActiveWorkspace({ redirectTo: "/business/talent" })
  const guard = await requireBusinessMembership(workspace.organization.id, {
    module: "TALENT_AI",
    permission: ["hr_read", "hr_write"],
  })

  const organizationId = workspace.organization.id
  const canWrite = hasPermission(guard.membership.role, "hr_write")

  const [offers, applications, interviews, applicationsByStatus, publishedOffers] = await Promise.all([
    prisma.jobOffer.findMany({
      where: { organizationId },
      include: { _count: { select: { applications: true } } },
      orderBy: { createdAt: "desc" },
    }),
    prisma.application.findMany({
      where: { organizationId },
      include: {
        candidate: { select: { id: true, name: true, email: true, cvUrl: true } },
        jobOffer: { select: { id: true, title: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 150,
    }),
    prisma.interview.findMany({
      where: { organizationId },
      include: {
        application: {
          include: {
            candidate: { select: { id: true, name: true, email: true } },
            jobOffer: { select: { id: true, title: true } },
          },
        },
      },
      orderBy: { scheduledAt: "desc" },
      take: 80,
    }),
    prisma.application.groupBy({
      by: ["status"],
      _count: { _all: true },
      where: { organizationId },
    }),
    prisma.jobOffer.count({ where: { organizationId, status: "PUBLISHED" } }),
  ])

  // Rapports RH (Étape 4) — agrégats fiables sur l'ensemble de l'organisation.
  const byStatus: Record<string, number> = {}
  for (const row of applicationsByStatus) {
    byStatus[row.status] = row._count._all
  }
  const totalApplications = Object.values(byStatus).reduce((sum, count) => sum + count, 0)
  const hiredCount = byStatus.HIRED ?? 0
  const interviewCount = byStatus.INTERVIEW ?? 0
  const pendingCount = totalApplications - hiredCount - (byStatus.REJECTED ?? 0)

  return (
    <TalentView
      organizationId={organizationId}
      currentUserId={guard.user.id}
      canWrite={canWrite}
      hrReports={{
        totalApplications,
        openOffers: publishedOffers,
        hired: hiredCount,
        interviews: interviewCount,
        pending: pendingCount,
        conversionRate: totalApplications > 0 ? Math.round((hiredCount / totalApplications) * 100) : 0,
        byStatus,
      }}
      offers={offers.map((offer) => ({
        id: offer.id,
        title: offer.title,
        department: offer.department,
        location: offer.location,
        contractType: offer.contractType,
        salaryMin: offer.salaryMin,
        salaryMax: offer.salaryMax,
        description: offer.description,
        requirements: offer.requirements,
        status: offer.status,
        applicationsCount: offer._count.applications,
        createdAt: offer.createdAt.toISOString(),
      }))}
      applications={applications.map((application) => ({
        id: application.id,
        status: application.status,
        aiScore: application.aiScore,
        aiStrengths: application.aiStrengths,
        aiWeaknesses: application.aiWeaknesses,
        aiSummary: application.aiSummary,
        notes: application.notes,
        interviewDate: application.interviewDate ? application.interviewDate.toISOString() : null,
        interviewLink: application.interviewLink,
        cvUrl: application.cvUrl,
        coverLetter: application.coverLetter,
        createdAt: application.createdAt.toISOString(),
        candidateId: application.candidate.id,
        candidateName: application.candidate.name,
        candidateEmail: application.candidate.email,
        jobOfferId: application.jobOffer.id,
        jobOfferTitle: application.jobOffer.title,
      }))}
      interviews={interviews.map((interview) => ({
        id: interview.id,
        applicationId: interview.applicationId,
        scheduledAt: interview.scheduledAt.toISOString(),
        format: interview.format,
        location: interview.location,
        meetingLink: interview.meetingLink,
        status: interview.status,
        evaluatorIds: interview.evaluatorIds,
        evaluationGrid: interview.evaluationGrid,
        scoreOverall: interview.scoreOverall,
        notes: interview.notes,
        candidateId: interview.application.candidate.id,
        candidateName: interview.application.candidate.name,
        candidateEmail: interview.application.candidate.email,
        jobOfferTitle: interview.application.jobOffer.title,
      }))}
    />
  )
}
