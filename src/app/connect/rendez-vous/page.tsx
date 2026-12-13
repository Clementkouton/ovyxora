import { redirect } from "next/navigation"
import { CalendarDays, CalendarX2, Clock, Inbox } from "lucide-react"
import { prisma } from "@/lib/prisma"
import { getCurrentUser } from "@/lib/session"
import { formatCurrency, formatDateTime, formatTime, STATUS_LABELS } from "@/lib/format"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { BookingCancelButton } from "./booking-cancel"

/**
 * ===========================================================================
 * OVYXORA — Mes rendez-vous Connect (Étape 6/6)
 * ---------------------------------------------------------------------------
 * Historique complet des réservations du client : rendez-vous à venir
 * (confirmés ou en attente) et historique (terminés, annulés, passés).
 * Le client peut annuler un rendez-vous à venir jusqu'à 2 heures avant son
 * début — l'organisation est alors notifiée et le créneau libéré.
 * ===========================================================================
 */

export const metadata = { title: "Mes rendez-vous" }

/** Règle d'annulation : jusqu'à 2 h avant le début du rendez-vous. */
const CANCELLATION_LEAD_MS = 2 * 60 * 60 * 1000

const BOOKING_BADGE_VARIANTS: Record<string, "success" | "warning" | "info" | "muted" | "danger"> = {
  PENDING: "warning",
  CONFIRMED: "success",
  COMPLETED: "muted",
  CANCELLED: "danger",
}

export default async function ConnectBookingsPage() {
  const user = await getCurrentUser()
  if (!user) {
    redirect("/login?next=/connect/rendez-vous")
  }
  if (!user.emailVerified) {
    redirect(`/verify-email?email=${encodeURIComponent(user.email)}`)
  }

  const now = new Date()
  const [upcoming, history] = await Promise.all([
    prisma.booking.findMany({
      where: {
        clientId: user.id,
        status: { in: ["PENDING", "CONFIRMED"] },
        startTime: { gte: now },
      },
      include: {
        service: { select: { title: true, currency: true } },
        organization: { select: { name: true } },
        branch: { select: { name: true } },
        staff: { select: { name: true } },
      },
      orderBy: { startTime: "asc" },
    }),
    prisma.booking.findMany({
      where: {
        clientId: user.id,
        OR: [{ status: "COMPLETED" }, { status: "CANCELLED" }, { startTime: { lt: now } }],
      },
      include: {
        service: { select: { title: true, currency: true } },
        organization: { select: { name: true } },
        branch: { select: { name: true } },
        staff: { select: { name: true } },
      },
      orderBy: { startTime: "desc" },
      take: 20,
    }),
  ])

  function BookingRow({
    booking,
    showCancel,
  }: {
    booking: (typeof upcoming)[number]
    showCancel: boolean
  }) {
    const canCancel =
      showCancel &&
      (booking.status === "PENDING" || booking.status === "CONFIRMED") &&
      booking.startTime.getTime() - Date.now() >= CANCELLATION_LEAD_MS

    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border px-4 py-3">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{booking.service.title}</p>
          <p className="truncate text-xs text-muted-foreground">
            {booking.organization.name}
            {booking.branch ? ` — ${booking.branch.name}` : ""}
            {booking.staff ? ` — avec ${booking.staff.name}` : ""}
          </p>
          <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            <span className="flex items-center gap-1">
              <CalendarDays className="size-3.5" /> {formatDateTime(booking.startTime)}
            </span>
            <span className="flex items-center gap-1">
              <Clock className="size-3.5" /> fin prévue {formatTime(booking.endTime)}
            </span>
            {booking.depositRequired ? (
              <span className="font-medium">
                Acompte : {formatCurrency(booking.depositAmount, booking.service.currency)}{" "}
                {booking.depositPaid ? "(payé)" : "(à régler)"}
              </span>
            ) : null}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-3">
          <Badge variant={BOOKING_BADGE_VARIANTS[booking.status] ?? "muted"}>
            {STATUS_LABELS.booking[booking.status] ?? booking.status}
          </Badge>
          {canCancel ? <BookingCancelButton bookingId={booking.id} /> : null}
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-xl font-bold sm:text-2xl">Mes rendez-vous</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Vos réservations chez les organisations OVYXORA — annulation possible jusqu&apos;à 2 heures avant le début.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CalendarDays className="size-4 text-primary" /> Rendez-vous à venir
          </CardTitle>
          <CardDescription>
            {upcoming.length > 0
              ? `${upcoming.length} rendez-vous confirmé(s) ou en attente de confirmation.`
              : "Aucun rendez-vous à venir pour le moment."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {upcoming.length === 0 ? (
            <div className="flex flex-col items-center gap-3 py-6 text-center">
              <Inbox className="size-6 text-muted-foreground" />
              <p className="max-w-md text-sm text-muted-foreground">
                Réservez une prestation depuis la page publique d&apos;une organisation OVYXORA BooklyPro : votre
                rendez-vous apparaîtra ici avec son statut et ses rappels.
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {upcoming.map((booking) => (
                <BookingRow key={booking.id} booking={booking} showCancel />
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CalendarX2 className="size-4 text-primary" /> Historique
          </CardTitle>
          <CardDescription>Vos rendez-vous terminés, annulés ou passés (20 plus récents).</CardDescription>
        </CardHeader>
        <CardContent>
          {history.length === 0 ? (
            <p className="py-4 text-center text-sm text-muted-foreground">
              Aucun rendez-vous dans votre historique pour le moment.
            </p>
          ) : (
            <div className="flex flex-col gap-2">
              {history.map((booking) => (
                <BookingRow key={booking.id} booking={booking} showCancel={false} />
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
