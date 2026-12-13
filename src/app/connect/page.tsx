import Link from "next/link"
import { redirect } from "next/navigation"
import { Briefcase, CalendarCheck, FileText, GraduationCap, Inbox } from "lucide-react"
import { prisma } from "@/lib/prisma"
import { getCurrentUser } from "@/lib/session"
import { formatDateTime, STATUS_LABELS } from "@/lib/format"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"

/**
 * ===========================================================================
 * OVYXORA — Tableau de bord Connect (candidat / client)
 * ---------------------------------------------------------------------------
 * Mes candidatures (avec score IA), mes rendez-vous à venir, profil CV.
 * Découverte des offres publiques sur /emplois et réservation via /reserver/[slug].
 * Les données existantes sont réelles et persistées.
 * ===========================================================================
 */

export const metadata = { title: "Mon espace Connect" }

const APPLICATION_BADGE_VARIANTS: Record<string, "navy" | "info" | "amber" | "success" | "danger" | "muted"> = {
  NEW: "navy",
  SCREENING: "info",
  INTERVIEW: "amber",
  OFFER: "success",
  HIRED: "success",
  REJECTED: "danger",
}

export default async function ConnectDashboardPage() {
  const user = await getCurrentUser()
  if (!user) {
    redirect("/login?next=/connect")
  }
  if (!user.emailVerified) {
    redirect(`/verify-email?email=${encodeURIComponent(user.email)}`)
  }

  const [applications, upcomingBookings, pastBookings] = await Promise.all([
    prisma.application.findMany({
      where: { candidateId: user.id },
      include: {
        jobOffer: { select: { title: true, organization: { select: { name: true } } } },
      },
      orderBy: { createdAt: "desc" },
      take: 5,
    }),
    prisma.booking.findMany({
      where: { clientId: user.id, status: { in: ["PENDING", "CONFIRMED"] }, startTime: { gte: new Date() } },
      include: {
        service: { select: { title: true } },
        organization: { select: { name: true } },
        staff: { select: { name: true } },
      },
      orderBy: { startTime: "asc" },
      take: 5,
    }),
    prisma.booking.count({
      where: { clientId: user.id, status: "COMPLETED" },
    }),
  ])

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-xl font-bold sm:text-2xl">Bonjour {user.name.split(" ")[0]}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Retrouvez vos candidatures et vos rendez-vous en un coup d&apos;œil.
        </p>
      </div>

      {/* Profil CV */}
      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <GraduationCap className="size-5" />
            </span>
            <div>
              <CardTitle>Mon profil candidat</CardTitle>
              <CardDescription>
                {user.cvUrl
                  ? "CV principal téléversé — les recruteurs verront votre dossier."
                  : "Aucun CV enregistré pour le moment."}
              </CardDescription>
            </div>
          </div>
          <Button asChild size="sm" variant="outline">
            <Link href="/connect/profil">Gérer mon profil</Link>
          </Button>
        </CardHeader>
      </Card>

      {/* Mes candidatures */}
      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <FileText className="size-5" />
            </span>
            <div>
              <CardTitle>Mes candidatures</CardTitle>
              <CardDescription>Les cinq dernières, avec l&apos;analyse IA du CV.</CardDescription>
            </div>
          </div>
          <Button asChild size="sm" variant="outline" className="gap-1.5">
            <Link href="/connect/candidatures">
              <FileText className="size-3.5" />
              Toutes mes candidatures
            </Link>
          </Button>
        </CardHeader>
        <CardContent>
          {applications.length === 0 ? (
            <div className="flex flex-col items-center gap-3 py-6 text-center">
              <Inbox className="size-6 text-muted-foreground" />
              <p className="text-sm text-muted-foreground">
                Aucune candidature pour l&apos;instant. Parcourez les offres publiées par les
                organisations OVYXORA et postulez avec votre CV en deux minutes.
              </p>
              <Button asChild size="sm" className="gap-1.5">
                <Link href="/emplois">
                  <Briefcase className="size-3.5" />
                  Parcourir les offres d&apos;emploi
                </Link>
              </Button>
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {applications.map((application) => (
                <div
                  key={application.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border px-4 py-3"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{application.jobOffer.title}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {application.jobOffer.organization.name} — déposée le {formatDateTime(application.createdAt)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <Badge variant={APPLICATION_BADGE_VARIANTS[application.status] ?? "muted"}>
                      {STATUS_LABELS.application[application.status] ?? application.status}
                    </Badge>
                    <Badge variant={application.aiScore >= 70 ? "success" : application.aiScore >= 40 ? "amber" : "muted"}>
                      Score IA : {application.aiScore}/100
                    </Badge>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Mes rendez-vous */}
      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <CalendarCheck className="size-5" />
            </span>
            <div>
              <CardTitle>Mes rendez-vous</CardTitle>
              <CardDescription>
                {upcomingBookings.length > 0
                  ? "Vos prochains rendez-vous confirmés ou en attente."
                  : `${pastBookings} rendez-vous terminé(s) à ce jour.`}
              </CardDescription>
            </div>
          </div>
          <Button asChild size="sm" variant="outline" className="gap-1.5">
            <Link href="/connect/rendez-vous">
              <CalendarCheck className="size-3.5" />
              Gérer mes rendez-vous
            </Link>
          </Button>
        </CardHeader>
        <CardContent>
          {upcomingBookings.length === 0 ? (
            <p className="py-4 text-center text-sm text-muted-foreground">
              Aucun rendez-vous à venir. Réservez une prestation depuis la page publique d&apos;une
              organisation OVYXORA BooklyPro.
            </p>
          ) : (
            <div className="flex flex-col gap-2">
              {upcomingBookings.map((booking) => (
                <div
                  key={booking.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border px-4 py-3"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{booking.service.title}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {booking.organization.name}
                      {booking.staff ? ` — avec ${booking.staff.name}` : ""}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="text-xs text-muted-foreground">{formatDateTime(booking.startTime)}</span>
                    <Badge variant={booking.status === "CONFIRMED" ? "success" : "warning"}>
                      {STATUS_LABELS.booking[booking.status] ?? booking.status}
                    </Badge>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
