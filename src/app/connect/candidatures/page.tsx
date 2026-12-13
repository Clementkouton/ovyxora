import Link from "next/link"
import { redirect } from "next/navigation"
import { Briefcase, CalendarDays, FileText, Inbox, MapPin, Star, Video } from "lucide-react"
import { prisma } from "@/lib/prisma"
import { getCurrentUser } from "@/lib/session"
import { formatDateTime, STATUS_LABELS } from "@/lib/format"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"

/**
 * ===========================================================================
 * OVYXORA — Mes candidatures : suivi complet (Étape 6/6)
 * ---------------------------------------------------------------------------
 * Toutes les candidatures déposées par l'utilisateur Connect avec l'état
 * avancé communiqué par les recruteurs : statut, score IA, entretien
 * programmé (date, format, lieu ou lien de visioconférence). Le candidat ne
 * voit que les informations que le recruteur a choisi de lui communiquer —
 * jamais les notes internes.
 * ===========================================================================
 */

export const metadata = { title: "Mes candidatures" }

const APPLICATION_BADGE_VARIANTS: Record<string, "navy" | "info" | "amber" | "success" | "danger" | "muted"> = {
  NEW: "navy",
  SCREENING: "info",
  INTERVIEW: "amber",
  OFFER: "success",
  HIRED: "success",
  REJECTED: "danger",
}

export default async function ConnectApplicationsPage() {
  const user = await getCurrentUser()
  if (!user) {
    redirect("/login?next=/connect/candidatures")
  }
  if (!user.emailVerified) {
    redirect(`/verify-email?email=${encodeURIComponent(user.email)}`)
  }

  const applications = await prisma.application.findMany({
    where: { candidateId: user.id },
    include: {
      jobOffer: { select: { id: true, title: true } },
      organization: { select: { id: true, name: true } },
      interviews: {
        where: { status: "SCHEDULED" },
        orderBy: { scheduledAt: "asc" },
      },
    },
    orderBy: { createdAt: "desc" },
  })

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold sm:text-2xl">Mes candidatures</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {applications.length > 0
              ? `${applications.length} candidature(s) déposée(s) — suivez l'avancement communiqué par les recruteurs.`
              : "Le suivi détaillé de toutes vos candidatures, étape par étape."}
          </p>
        </div>
        <Button asChild size="sm" variant="outline" className="gap-1.5">
          <Link href="/emplois">
            <Briefcase className="size-3.5" />
            Parcourir les offres
          </Link>
        </Button>
      </div>

      {applications.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
            <Inbox className="size-8 text-muted-foreground" />
            <p className="max-w-md text-sm text-muted-foreground">
              Aucune candidature pour l&apos;instant. Parcourez les offres publiées par les organisations OVYXORA et
              postulez avec votre CV en deux minutes — votre candidature apparaîtra ici avec son score IA.
            </p>
            <Button asChild size="sm" className="gap-1.5">
              <Link href="/emplois">
                <Briefcase className="size-3.5" />
                Découvrir les offres d&apos;emploi
              </Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="flex flex-col gap-3">
          {applications.map((application) => {
            const interview = application.interviews[0]
            return (
              <Card key={application.id}>
                <CardContent className="flex flex-col gap-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">{application.jobOffer.title}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {application.organization.name} — déposée le {formatDateTime(application.createdAt)}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <Badge variant={APPLICATION_BADGE_VARIANTS[application.status] ?? "muted"}>
                        {STATUS_LABELS.application[application.status] ?? application.status}
                      </Badge>
                      <Badge variant={application.aiScore >= 70 ? "success" : application.aiScore >= 40 ? "amber" : "muted"}>
                        <Star className="size-3" />
                        Score IA : {application.aiScore}/100
                      </Badge>
                    </div>
                  </div>

                  {interview ? (
                    <div className="flex flex-col gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 dark:border-amber-500/30 dark:bg-amber-500/10">
                      <p className="flex items-center gap-2 text-sm font-medium text-amber-700 dark:text-amber-400">
                        <CalendarDays className="size-4" />
                        Entretien prévu le {formatDateTime(interview.scheduledAt)}
                        {" · "}
                        {STATUS_LABELS.interviewFormat[interview.format] ?? interview.format}
                      </p>
                      {interview.format === "PRESENTIEL" && interview.location ? (
                        <p className="flex items-center gap-2 text-xs text-muted-foreground">
                          <MapPin className="size-3.5" /> {interview.location}
                        </p>
                      ) : null}
                      {interview.format === "VISIO" && interview.meetingLink ? (
                        <a
                          href={interview.meetingLink}
                          target="_blank"
                          rel="noreferrer"
                          className="flex items-center gap-2 text-xs font-semibold text-primary underline underline-offset-4 hover:underline"
                        >
                          <Video className="size-3.5" /> Rejoindre la salle de visioconférence
                        </a>
                      ) : null}
                    </div>
                  ) : null}

                  <div className="flex justify-end">
                    <Link
                      href={`/emplois/${application.jobOffer.id}`}
                      className="flex items-center gap-1.5 text-xs font-semibold text-primary underline underline-offset-4 hover:underline"
                    >
                      <FileText className="size-3.5" />
                      Revoir l&apos;offre
                    </Link>
                  </div>
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}
    </div>
  )
}
