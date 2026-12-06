import { prisma } from "@/lib/prisma"
import { getActiveWorkspace } from "@/lib/workspace-context"
import { requireBusinessMembership } from "@/lib/session"
import { hasPermission } from "@/lib/rbac-core"
import { TalentView } from "@/app/business/talent/talent-client"

/**
 * ===========================================================================
 * OVYXORA — Page Talent AI (LOT 4)
 * ---------------------------------------------------------------------------
 * Offres d'emploi et pipeline complet des candidatures (scoring IA, Kanban,
 * entretiens, conversion en collaborateur). Consultation : hr_read ; actions :
 * hr_write. Module TALENT_AI requis.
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

  const [offers, applications] = await Promise.all([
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
  ])

  return (
    <TalentView
      organizationId={organizationId}
      canWrite={canWrite}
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
    />
  )
}
