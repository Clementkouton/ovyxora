"use client"

import { useEffect, useMemo, useRef, useState, useActionState, useTransition } from "react"
import { useRouter } from "next/navigation"
import {
  BarChart3,
  CalendarPlus,
  CalendarClock,
  CircleCheck,
  CircleAlert,
  CirclePlus,
  Clock,
  Link2,
  PowerOff,
  Receipt,
  UserCog,
  Users,
} from "lucide-react"
import {
  createServiceAction,
  toggleServiceAction,
  createManualBookingAction,
  updateBookingStatusAction,
  rescheduleBookingAction,
  assignBookingStaffAction,
} from "@/lib/actions/bookly"
import { INITIAL_CASHFLOW_STATE } from "@/lib/actions/types"
import { formatCurrency, formatDateTime, STATUS_LABELS } from "@/lib/format"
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
import { SaspayCheckoutButton } from "@/components/payments/saspay-checkout-button"
import { BooklyAiPanel } from "@/app/business/bookly/bookly-ai-panel"

/**
 * OVYXORA — Interface client BooklyPro : prestations, agenda avec cycle de vie
 * des rendez-vous (pont CashFlow AI à la confirmation) et réservations
 * manuelles avec créneaux validés par le moteur de disponibilités.
 */

interface ServiceItem {
  id: string
  title: string
  description: string | null
  category: string | null
  durationMinutes: number
  price: number
  currency: string
  isActive: boolean
  assignedStaffIds: string
}

interface MemberItem {
  userId: string
  name: string
  role: string
}

interface BookingItem {
  id: string
  status: string
  startTime: string
  endTime: string
  clientNotes: string | null
  invoiceId: string | null
  serviceId: string
  serviceTitle: string
  clientId: string
  clientName: string
  clientEmail: string
  clientPhone: string | null
  staffId: string | null
  staffName: string | null
}

interface BooklyViewProps {
  organizationId: string
  organizationSlug: string
  currency: string
  currentUserId: string
  canManageAll: boolean
  stats: BooklyStatsItem
  services: ServiceItem[]
  members: MemberItem[]
  upcoming: BookingItem[]
  past: BookingItem[]
}

/** Statistiques 90 jours (Étape 4) — agrégats calculés côté serveur. */
interface BooklyStatsItem {
  windowDays: number
  totalBookings: number
  pending: number
  confirmed: number
  completed: number
  cancelled: number
  cancellationRate: number
  completionRate: number
  completedRevenue: number
  distinctClients: number
  topServices: Array<{ serviceId: string; serviceTitle: string; bookingsCount: number }>
}

const BOOKING_BADGE_VARIANTS: Record<string, "muted" | "info" | "success" | "warning"> = {
  PENDING: "muted",
  CONFIRMED: "info",
  COMPLETED: "success",
  CANCELLED: "warning",
}

export function BooklyView({
  organizationId,
  organizationSlug,
  currency,
  currentUserId,
  canManageAll,
  stats,
  services,
  members,
  upcoming,
  past,
}: BooklyViewProps) {
  const router = useRouter()
  const [tab, setTab] = useState("agenda")
  const [feedback, setFeedback] = useState<{ kind: "success" | "error"; message: string } | null>(null)
  const [pendingAction, startAction] = useTransition()

  const [serviceOpen, setServiceOpen] = useState(false)
  const serviceWasOpen = useRef(false)
  const [bookingOpen, setBookingOpen] = useState(false)
  const bookingWasOpen = useRef(false)

  // Étape 4 — replanification et affectation de prestataire
  const [rescheduleTarget, setRescheduleTarget] = useState<BookingItem | null>(null)
  const [rescheduleDate, setRescheduleDate] = useState("")
  const [rescheduleSlots, setRescheduleSlots] = useState<string[]>([])
  const [rescheduleMessage, setRescheduleMessage] = useState<string | null>(null)
  const [rescheduleLoading, setRescheduleLoading] = useState(false)
  const [rescheduleSlot, setRescheduleSlot] = useState("")
  const [staffAssignTarget, setStaffAssignTarget] = useState<BookingItem | null>(null)
  const [staffAssignId, setStaffAssignId] = useState("")

  // Réservation manuelle : créneaux dynamiques
  const [bookingServiceId, setBookingServiceId] = useState("")
  const [bookingStaffId, setBookingStaffId] = useState("")
  const [bookingDate, setBookingDate] = useState(new Date().toISOString().slice(0, 10))
  const [slots, setSlots] = useState<string[]>([])
  const [slotsMessage, setSlotsMessage] = useState<string | null>(null)
  const [slotsLoading, setSlotsLoading] = useState(false)
  const [selectedSlot, setSelectedSlot] = useState("")

  useEffect(() => {
    if (!bookingServiceId || !bookingDate || !bookingOpen) return
    let cancelled = false
    setSlotsLoading(true)
    setSelectedSlot("")
    const params = new URLSearchParams({
      org: organizationSlug,
      service: bookingServiceId,
      date: bookingDate,
    })
    if (bookingStaffId) params.set("staff", bookingStaffId)
    fetch(`/api/availability?${params.toString()}`)
      .then((response) => response.json())
      .then((payload: { ok?: boolean; data?: { slots: string[]; message?: string } }) => {
        if (cancelled) return
        setSlots(payload.data?.slots ?? [])
        setSlotsMessage(payload.data?.message ?? null)
      })
      .catch(() => {
        if (!cancelled) {
          setSlots([])
          setSlotsMessage("Impossible de charger les créneaux.")
        }
      })
      .finally(() => {
        if (!cancelled) setSlotsLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [bookingServiceId, bookingStaffId, bookingDate, bookingOpen, organizationSlug])

  const [serviceState, serviceFormAction] = useActionState(createServiceAction, INITIAL_CASHFLOW_STATE)
  useEffect(() => {
    if (serviceState.success && serviceWasOpen.current) {
      serviceWasOpen.current = false
      setServiceOpen(false)
      setFeedback({ kind: "success", message: serviceState.success })
      router.refresh()
    }
  }, [serviceState, router])

  const [bookingState, bookingFormAction] = useActionState(createManualBookingAction, INITIAL_CASHFLOW_STATE)
  useEffect(() => {
    if (bookingState.success && bookingWasOpen.current) {
      bookingWasOpen.current = false
      setBookingOpen(false)
      setFeedback({ kind: "success", message: bookingState.success })
      router.refresh()
    }
    if (bookingState.error && bookingWasOpen.current) {
      setFeedback({ kind: "error", message: bookingState.error })
    }
  }, [bookingState, router])

  function runAction(
    action: (
      prevState: typeof INITIAL_CASHFLOW_STATE,
      formData: FormData
    ) => Promise<{ error?: string | null; success?: string | null }>,
    payload: Record<string, string>
  ) {
    startAction(async () => {
      const formData = new FormData()
      for (const [key, value] of Object.entries(payload)) {
        formData.set(key, value)
      }
      const result = await action(INITIAL_CASHFLOW_STATE, formData)
      if (result.error) {
        setFeedback({ kind: "error", message: result.error })
      } else if (result.success) {
        setFeedback({ kind: "success", message: result.success })
      }
      router.refresh()
    })
  }

  function parseStaffIds(json: string): string[] {
    try {
      const parsed = JSON.parse(json)
      return Array.isArray(parsed) ? parsed.map(String) : []
    } catch {
      return []
    }
  }

  const serviceNameById = useMemo(
    () => new Map(services.map((service) => [service.id, service.title])),
    [services]
  )

  // Étape 4 — créneaux disponibles pour la replanification (même moteur que la création)
  useEffect(() => {
    if (!rescheduleTarget || !rescheduleDate || !rescheduleTarget.serviceId) return
    let cancelled = false
    setRescheduleLoading(true)
    setRescheduleSlot("")
    const params = new URLSearchParams({
      org: organizationSlug,
      service: rescheduleTarget.serviceId,
      date: rescheduleDate,
    })
    if (rescheduleTarget.staffId) params.set("staff", rescheduleTarget.staffId)
    fetch(`/api/availability?${params.toString()}`)
      .then((response) => response.json())
      .then((payload: { ok?: boolean; data?: { slots: string[]; message?: string } }) => {
        if (cancelled) return
        setRescheduleSlots(payload.data?.slots ?? [])
        setRescheduleMessage(payload.data?.message ?? null)
      })
      .catch(() => {
        if (!cancelled) {
          setRescheduleSlots([])
          setRescheduleMessage("Impossible de charger les créneaux.")
        }
      })
      .finally(() => {
        if (!cancelled) setRescheduleLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [rescheduleTarget, rescheduleDate, organizationSlug])

  function groupByDay(items: BookingItem[]): Array<{ day: string; bookings: BookingItem[] }> {
    const groups = new Map<string, BookingItem[]>()
    for (const booking of items) {
      const day = new Date(booking.startTime).toLocaleDateString("fr-FR", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
      })
      const list = groups.get(day) ?? []
      list.push(booking)
      groups.set(day, list)
    }
    return Array.from(groups.entries()).map(([day, bookings]) => ({ day, bookings }))
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold sm:text-2xl">BooklyPro</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {services.filter((service) => service.isActive).length} prestation{services.filter((service) => service.isActive).length > 1 ? "s" : ""} active
            {services.filter((service) => service.isActive).length > 1 ? "s" : ""} · {upcoming.length} rendez-vous à venir ·{" "}
            <a href={`/reserver/${organizationSlug}`} target="_blank" rel="noreferrer" className="font-medium text-primary underline underline-offset-2">
              page de réservation publique
            </a>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Tabs
            value={tab}
            onValueChange={setTab}
            items={[
              { value: "agenda", label: `Agenda (${upcoming.length})` },
              { value: "services", label: `Prestations (${services.length})` },
              { value: "stats", label: "Statistiques" },
              { value: "assistant", label: "Assistant IA" },
            ]}
          />
          <Button
            onClick={() => {
              bookingWasOpen.current = true
              setBookingOpen(true)
            }}
            className="gap-2"
          >
            <CalendarPlus className="size-4" />
            Nouveau rendez-vous
          </Button>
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

      {/* ------------------------------------------------------- Onglet Agenda */}
      {tab === "agenda" ? (
        upcoming.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
              <span className="flex size-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                <Clock className="size-6" />
              </span>
              <p className="text-sm font-semibold">Aucun rendez-vous à venir</p>
              <p className="max-w-md text-sm text-muted-foreground">
                Partagez votre page de réservation publique : vos créneaux se remplissent 24 h/24 et
                chaque confirmation génère automatiquement la facture CashFlow AI.
              </p>
            </CardContent>
          </Card>
        ) : (
          groupByDay(upcoming).map((group) => (
            <Card key={group.day}>
              <CardHeader>
                <CardTitle className="text-base capitalize">{group.day}</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-3">
                {group.bookings.map((booking) => {
                  const canAct = canManageAll || booking.staffId === currentUserId
                  return (
                    <div
                      key={booking.id}
                      className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-border p-3.5"
                    >
                      <div className="min-w-0">
                        <p className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                          <Clock className="size-3.5 text-primary" />
                          {formatDateTime(booking.startTime)} –{" "}
                          {new Date(booking.endTime).toLocaleTimeString("fr-FR", { timeStyle: "short" })}
                          <Badge variant={BOOKING_BADGE_VARIANTS[booking.status] ?? "muted"}>
                            {STATUS_LABELS.booking[booking.status] ?? booking.status}
                          </Badge>
                        </p>
                        <p className="mt-1 text-sm">
                          {booking.serviceTitle} · {booking.clientName}
                          <span className="text-muted-foreground"> ({booking.clientEmail})</span>
                        </p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          Prestataire : {booking.staffName ?? "Non assigné"}
                          {booking.clientNotes ? ` · Note : ${booking.clientNotes}` : ""}
                          {booking.invoiceId ? ` · ${serviceNameById.get(booking.serviceId) ?? ""}` : ""}
                        </p>
                        {booking.invoiceId ? (
                          <p className="mt-1 flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                            <Receipt className="size-3" />
                            Facture générée automatiquement dans CashFlow AI
                          </p>
                        ) : null}
                      </div>
                      {canAct ? (
                        <div className="flex flex-wrap items-center gap-1.5">
                          {booking.status === "PENDING" || booking.status === "CONFIRMED" ? (
                            <Button
                              size="xs"
                              variant="outline"
                              disabled={pendingAction}
                              onClick={() => {
                                setRescheduleTarget(booking)
                                setRescheduleDate(booking.startTime.slice(0, 10))
                                setRescheduleSlots([])
                                setRescheduleMessage(null)
                                setRescheduleSlot("")
                              }}
                              className="gap-1"
                            >
                              <CalendarClock className="size-3" />
                              Replanifier
                            </Button>
                          ) : null}
                          {canManageAll ? (
                            <Button
                              size="xs"
                              variant="ghost"
                              disabled={pendingAction}
                              onClick={() => {
                                setStaffAssignTarget(booking)
                                setStaffAssignId(booking.staffId ?? "")
                              }}
                              className="gap-1"
                            >
                              <UserCog className="size-3" />
                              {booking.staffId ? "Réaffecter" : "Affecter"}
                            </Button>
                          ) : null}
                          {booking.status === "PENDING" ? (
                            <>
                              <Button
                                size="xs"
                                disabled={pendingAction}
                                onClick={() =>
                                  runAction(updateBookingStatusAction, {
                                    organizationId,
                                    bookingId: booking.id,
                                    status: "CONFIRMED",
                                  })
                                }
                              >
                                Confirmer
                              </Button>
                              {/* Règlement en ligne SasPay (si la prestation est payante) */}
                              {(services.find((service) => service.id === booking.serviceId)?.price ?? 0) > 0 ? (
                                <SaspayCheckoutButton
                                  compact
                                  payload={{
                                    purpose: "BOOKING_PAYMENT",
                                    bookingId: booking.id,
                                    clientEmail: booking.clientEmail ?? undefined,
                                  }}
                                  label="Payer via SasPay"
                                />
                              ) : null}
                            </>
                          ) : null}
                          {booking.status === "CONFIRMED" ? (
                            <Button
                              size="xs"
                              variant="outline"
                              disabled={pendingAction}
                              onClick={() =>
                                runAction(updateBookingStatusAction, {
                                  organizationId,
                                  bookingId: booking.id,
                                  status: "COMPLETED",
                                })
                              }
                            >
                              Terminé
                            </Button>
                          ) : null}
                          <Button
                            size="xs"
                            variant="ghost"
                            className="text-destructive hover:text-destructive"
                            disabled={pendingAction}
                            onClick={() => {
                              if (window.confirm(`Annuler le rendez-vous de ${booking.clientName} ?`)) {
                                runAction(updateBookingStatusAction, {
                                  organizationId,
                                  bookingId: booking.id,
                                  status: "CANCELLED",
                                })
                              }
                            }}
                          >
                            Annuler
                          </Button>
                        </div>
                      ) : (
                        <Badge variant={BOOKING_BADGE_VARIANTS[booking.status] ?? "muted"}>
                          {STATUS_LABELS.booking[booking.status] ?? booking.status}
                        </Badge>
                      )}
                    </div>
                  )
                })}
              </CardContent>
            </Card>
          ))
        )
      ) : null}

      {/* --------------------------------------------------- Onglet Prestations */}
      {tab === "services" ? (
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle>Catalogue de prestations</CardTitle>
              <CardDescription>
                Durée et tarif alimentent les créneaux disponibles et les factures automatiques.
              </CardDescription>
            </div>
            {canManageAll ? (
              <Button
                onClick={() => {
                  serviceWasOpen.current = true
                  setServiceOpen(true)
                }}
                className="gap-2"
              >
                <CirclePlus className="size-4" />
                Nouvelle prestation
              </Button>
            ) : null}
          </CardHeader>
          <CardContent className="overflow-x-auto">
            {services.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                Aucune prestation : créez votre catalogue pour ouvrir la réservation en ligne.
              </p>
            ) : (
              <div className="grid gap-4 lg:grid-cols-2">
                {services.map((service) => {
                  const staffIds = parseStaffIds(service.assignedStaffIds)
                  const staffNames = staffIds
                    .map((id) => members.find((member) => member.userId === id)?.name)
                    .filter(Boolean) as string[]
                  return (
                    <div key={service.id} className="flex flex-col gap-2.5 rounded-xl border border-border p-4">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold">{service.title}</p>
                          {service.description ? (
                            <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{service.description}</p>
                          ) : null}
                        </div>
                        <Badge variant={service.isActive ? "success" : "muted"}>
                          {service.isActive ? "Active" : "Inactive"}
                        </Badge>
                      </div>
                      <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
                        <Badge variant="outline">
                          <Clock className="size-3" />
                          {service.durationMinutes} min
                        </Badge>
                        <Badge variant="outline">{formatCurrency(service.price, service.currency)}</Badge>
                        {service.category ? <Badge variant="muted">{service.category}</Badge> : null}
                      </div>
                      {staffNames.length > 0 ? (
                        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                          <Users className="size-3" />
                          {staffNames.join(", ")}
                        </p>
                      ) : (
                        <p className="text-xs text-muted-foreground">Tous les prestataires disponibles</p>
                      )}
                      {canManageAll ? (
                        <div className="flex items-center gap-2 border-t border-border pt-2.5">
                          <Button
                            size="xs"
                            variant={service.isActive ? "outline" : "default"}
                            disabled={pendingAction}
                            onClick={() =>
                              runAction(toggleServiceAction, {
                                organizationId,
                                serviceId: service.id,
                                isActive: String(!service.isActive),
                              })
                            }
                          >
                            <PowerOff className="size-3" />
                            {service.isActive ? "Désactiver" : "Activer"}
                          </Button>
                        </div>
                      ) : null}
                    </div>
                  )
                })}
              </div>
            )}
          </CardContent>
        </Card>
      ) : null}

      {/* ------------------------------------------- Statistiques (Étape 4) */}
      {tab === "stats" ? (
        <div className="flex flex-col gap-4">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Card>
              <CardHeader className="pb-2">
                <CardDescription className="flex items-center gap-1.5">
                  <CalendarPlus className="size-3.5" /> Rendez-vous ({stats.windowDays} jours)
                </CardDescription>
                <CardTitle className="text-xl">{stats.totalBookings}</CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription className="flex items-center gap-1.5">
                  <BarChart3 className="size-3.5" /> Taux d&apos;annulation
                </CardDescription>
                <CardTitle className="text-xl text-amber-700 dark:text-amber-400">{stats.cancellationRate}%</CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription className="flex items-center gap-1.5">
                  <CircleCheck className="size-3.5" /> Prestations réalisées
                </CardDescription>
                <CardTitle className="text-xl text-emerald-700 dark:text-emerald-400">{stats.completed}</CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription className="flex items-center gap-1.5">
                  <Receipt className="size-3.5" /> CA des prestations réalisées
                </CardDescription>
                <CardTitle className="text-xl">{formatCurrency(stats.completedRevenue, currency)}</CardTitle>
              </CardHeader>
            </Card>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Décomposition des statuts</CardTitle>
                <CardDescription>
                  {stats.pending} en attente · {stats.confirmed} confirmés · {stats.completed} terminés ·{" "}
                  {stats.cancelled} annulés
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-2.5">
                {[
                  { key: "PENDING", count: stats.pending },
                  { key: "CONFIRMED", count: stats.confirmed },
                  { key: "COMPLETED", count: stats.completed },
                  { key: "CANCELLED", count: stats.cancelled },
                ].map((row) => {
                  const percentage = stats.totalBookings > 0 ? Math.round((row.count / stats.totalBookings) * 100) : 0
                  return (
                    <div key={row.key} className="flex items-center gap-3">
                      <span className="w-24 shrink-0 text-xs font-medium text-muted-foreground">
                        {STATUS_LABELS.booking[row.key] ?? row.key}
                      </span>
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                        <div className="h-full rounded-full bg-primary" style={{ width: `${percentage}%` }} />
                      </div>
                      <span className="w-12 shrink-0 text-right text-xs font-semibold">
                        {row.count} ({percentage}%)
                      </span>
                    </div>
                  )
                })}
                <p className="mt-1 text-xs text-muted-foreground">
                  Taux de réalisation : {stats.completionRate}% · {stats.distinctClients} client(s) distinct(s) sur la
                  période.
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Prestations les plus demandées</CardTitle>
                <CardDescription>Top 5 par nombre de réservations sur {stats.windowDays} jours.</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-2.5">
                {stats.topServices.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Aucune réservation sur la période.</p>
                ) : (
                  stats.topServices.map((service, index) => {
                    const maxCount = stats.topServices[0]?.bookingsCount ?? 1
                    const percentage = Math.round((service.bookingsCount / Math.max(maxCount, 1)) * 100)
                    return (
                      <div key={service.serviceId} className="flex items-center gap-3">
                        <span className="w-6 shrink-0 text-xs font-bold text-muted-foreground">#{index + 1}</span>
                        <span className="w-40 shrink-0 truncate text-xs font-medium">{service.serviceTitle}</span>
                        <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                          <div className="h-full rounded-full bg-primary" style={{ width: `${percentage}%` }} />
                        </div>
                        <span className="w-10 shrink-0 text-right text-xs font-semibold">{service.bookingsCount}</span>
                      </div>
                    )
                  })
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      ) : null}

      {/* Assistant IA de réservation (Étape 5 — cahier des charges §8.4) */}
      {tab === "assistant" ? (
        <BooklyAiPanel
          organizationId={organizationId}
          canManageAll={canManageAll}
          services={services}
          members={members}
          upcoming={upcoming}
        />
      ) : null}

      {/* Historique */}
      {past.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>Historique récent</CardTitle>
            <CardDescription>Rendez-vous terminés ou annulés (40 derniers).</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            {past.slice(0, 12).map((booking) => (
              <p key={booking.id} className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                <Badge variant={BOOKING_BADGE_VARIANTS[booking.status] ?? "muted"}>
                  {STATUS_LABELS.booking[booking.status] ?? booking.status}
                </Badge>
                {formatDateTime(booking.startTime)} · {booking.serviceTitle} · {booking.clientName}
                {booking.staffName ? ` · ${booking.staffName}` : ""}
              </p>
            ))}
          </CardContent>
        </Card>
      ) : null}

      {/* ---------------------------------------------- Dialog : nouvelle prestation */}
      <Dialog
        open={serviceOpen}
        onClose={() => setServiceOpen(false)}
        title="Nouvelle prestation"
        description="Elle apparaîtra immédiatement sur la page de réservation publique."
      >
        <form action={serviceFormAction} className="flex flex-col gap-4">
          <input type="hidden" name="organizationId" value={organizationId} />
          <input type="hidden" name="currency" value={currency} />
          <input type="hidden" name="assignedStaffIds" value="[]" />

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="service-title">Intitulé *</Label>
            <Input id="service-title" name="title" required minLength={2} maxLength={120} placeholder="Ex. Coiffure & styling" />
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="service-duration">Durée (min) *</Label>
              <Input id="service-duration" name="durationMinutes" type="number" min={5} max={480} required defaultValue={30} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="service-price">Tarif ({currency}) *</Label>
              <Input id="service-price" name="price" type="number" min={0} step="0.01" required defaultValue={0} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="service-category">Catégorie</Label>
              <Input id="service-category" name="category" maxLength={80} placeholder="Optionnel" />
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="service-description">Description</Label>
            <Textarea id="service-description" name="description" rows={3} maxLength={2000} placeholder="Décrivez la prestation pour vos clients (optionnel)" />
          </div>

          {serviceState.error ? (
            <p role="alert" className="rounded-lg bg-destructive/10 px-3.5 py-2.5 text-sm font-medium text-destructive">
              {serviceState.error}
            </p>
          ) : null}

          <div className="flex items-center justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setServiceOpen(false)}>
              Annuler
            </Button>
            <FormButton pendingLabel="Création…">Créer la prestation</FormButton>
          </div>
        </form>
      </Dialog>

      {/* --------------------------------------------- Dialog : nouveau rendez-vous */}
      <Dialog
        open={bookingOpen}
        onClose={() => setBookingOpen(false)}
        title="Nouveau rendez-vous"
        description="Le créneau est validé automatiquement par le moteur de disponibilités."
        className="max-w-2xl"
      >
        <form action={bookingFormAction} className="flex flex-col gap-4">
          <input type="hidden" name="organizationId" value={organizationId} />
          <input type="hidden" name="slot" value={selectedSlot} />

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="booking-service">Prestation *</Label>
              <Select
                id="booking-service"
                name="serviceId"
                required
                value={bookingServiceId}
                onChange={(event) => setBookingServiceId(event.target.value)}
              >
                <option value="" disabled>
                  Choisir une prestation…
                </option>
                {services
                  .filter((service) => service.isActive)
                  .map((service) => (
                    <option key={service.id} value={service.id}>
                      {service.title} ({service.durationMinutes} min)
                    </option>
                  ))}
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="booking-date">Date *</Label>
              <Input
                id="booking-date"
                name="date"
                type="date"
                required
                value={bookingDate}
                min={new Date().toISOString().slice(0, 10)}
                onChange={(event) => setBookingDate(event.target.value)}
              />
            </div>
          </div>

          {canManageAll ? (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="booking-staff">Prestataire</Label>
              <Select
                id="booking-staff"
                name="staffId"
                value={bookingStaffId}
                onChange={(event) => setBookingStaffId(event.target.value)}
              >
                <option value="">Moi ({members.find((m) => m.userId === currentUserId)?.name ?? "utilisateur courant"})</option>
                {members
                  .filter((member) => member.userId !== currentUserId)
                  .map((member) => (
                    <option key={member.userId} value={member.userId}>
                      {member.name}
                    </option>
                  ))}
              </Select>
            </div>
          ) : null}

          <div className="flex flex-col gap-1.5">
            <Label>Créneaux disponibles</Label>
            {slotsLoading ? (
              <p className="text-sm text-muted-foreground">Chargement des créneaux…</p>
            ) : slots.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {slotsMessage ?? "Sélectionnez une prestation et une date pour voir les créneaux."}
              </p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {slots.map((slot) => (
                  <button
                    key={slot}
                    type="button"
                    onClick={() => setSelectedSlot(slot)}
                    className={`rounded-lg border px-2.5 py-1.5 text-sm font-medium transition-all ${
                      selectedSlot === slot
                        ? "border-amber-500 bg-amber-50 text-amber-800 ring-2 ring-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300"
                        : "border-border bg-background hover:border-amber-400/60"
                    }`}
                  >
                    {slot}
                  </button>
                ))}
              </div>
            )}
            {selectedSlot ? (
              <input type="hidden" value={selectedSlot} readOnly aria-hidden="true" />
            ) : null}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="booking-client-name">Nom du client *</Label>
              <Input id="booking-client-name" name="clientName" required minLength={2} maxLength={100} placeholder="Ex. Moussa Traoré" />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="booking-client-email">E-mail du client *</Label>
              <Input id="booking-client-email" name="clientEmail" type="email" required placeholder="client@exemple.com" />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="booking-client-phone">Téléphone du client</Label>
              <Input id="booking-client-phone" name="clientPhone" type="tel" maxLength={30} placeholder="Optionnel" />
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="booking-notes">Note interne / demande client</Label>
            <Textarea id="booking-notes" name="notes" rows={2} maxLength={1000} placeholder="Optionnel" />
          </div>

          {bookingState.error ? (
            <p role="alert" className="rounded-lg bg-destructive/10 px-3.5 py-2.5 text-sm font-medium text-destructive">
              {bookingState.error}
            </p>
          ) : null}

          <div className="flex items-center justify-between gap-2">
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Link2 className="size-3" />
              La confirmation du rendez-vous génère automatiquement la facture.
            </p>
            <div className="flex items-center gap-2">
              <Button type="button" variant="outline" onClick={() => setBookingOpen(false)}>
                Annuler
              </Button>
              <FormButton pendingLabel="Création du rendez-vous…" disabled={!selectedSlot}>
                Créer le rendez-vous
              </FormButton>
            </div>
          </div>
        </form>
      </Dialog>

      {/* ------------------------------------ Dialog : replanification (Étape 4) */}
      <Dialog
        open={rescheduleTarget !== null}
        onClose={() => setRescheduleTarget(null)}
        title={rescheduleTarget ? `Replanifier — ${rescheduleTarget.serviceTitle}` : "Replanifier le rendez-vous"}
        description="Choisissez un créneau libre : le moteur de disponibilités évite les doubles réservations."
        className="max-w-2xl"
      >
        {rescheduleTarget ? (
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault()
              startAction(async () => {
                const formData = new FormData()
                formData.set("organizationId", organizationId)
                formData.set("bookingId", rescheduleTarget.id)
                formData.set("date", rescheduleDate)
                formData.set("slot", rescheduleSlot)
                const result = await rescheduleBookingAction(INITIAL_CASHFLOW_STATE, formData)
                if (result.error) {
                  setFeedback({ kind: "error", message: result.error })
                } else if (result.success) {
                  setRescheduleTarget(null)
                  setRescheduleSlot("")
                  setFeedback({ kind: "success", message: result.success })
                  router.refresh()
                }
              })
            }}
          >
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="reschedule-date">Nouvelle date *</Label>
              <Input
                id="reschedule-date"
                type="date"
                required
                min={new Date().toISOString().slice(0, 10)}
                value={rescheduleDate}
                onChange={(event) => setRescheduleDate(event.target.value)}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label>Nouveaux créneaux disponibles</Label>
              {rescheduleLoading ? (
                <p className="text-sm text-muted-foreground">Chargement des créneaux…</p>
              ) : rescheduleSlots.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  {rescheduleMessage ?? "Choisissez une date pour voir les créneaux libres."}
                </p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {rescheduleSlots.map((slot) => (
                    <button
                      key={slot}
                      type="button"
                      onClick={() => setRescheduleSlot(slot)}
                      className={`rounded-lg border px-2.5 py-1.5 text-sm font-medium transition-all ${
                        rescheduleSlot === slot
                          ? "border-amber-500 bg-amber-50 text-amber-800 ring-2 ring-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300"
                          : "border-border bg-background hover:border-amber-400/60"
                      }`}
                    >
                      {slot}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setRescheduleTarget(null)}>
                Annuler
              </Button>
              <FormButton pendingLabel="Replanification…" disabled={!rescheduleSlot}>
                Confirmer la replanification
              </FormButton>
            </div>
          </form>
        ) : null}
      </Dialog>

      {/* ------------------------------ Dialog : affectation prestataire (Étape 4) */}
      <Dialog
        open={staffAssignTarget !== null}
        onClose={() => setStaffAssignTarget(null)}
        title={staffAssignTarget ? `Affecter un prestataire — ${staffAssignTarget.serviceTitle}` : "Affecter un prestataire"}
        description={
          staffAssignTarget
            ? `Rendez-vous du ${formatDateTime(staffAssignTarget.startTime)} avec ${staffAssignTarget.clientName}. Le prestataire choisi sera notifié.`
            : ""
        }
      >
        {staffAssignTarget ? (
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault()
              startAction(async () => {
                const formData = new FormData()
                formData.set("organizationId", organizationId)
                formData.set("bookingId", staffAssignTarget.id)
                formData.set("staffId", staffAssignId)
                const result = await assignBookingStaffAction(INITIAL_CASHFLOW_STATE, formData)
                if (result.error) {
                  setFeedback({ kind: "error", message: result.error })
                } else if (result.success) {
                  setStaffAssignTarget(null)
                  setStaffAssignId("")
                  setFeedback({ kind: "success", message: result.success })
                  router.refresh()
                }
              })
            }}
          >
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="staff-assign-select">Prestataire</Label>
              <Select
                id="staff-assign-select"
                value={staffAssignId}
                onChange={(event) => setStaffAssignId(event.target.value)}
              >
                <option value="">Aucun (à affecter)</option>
                {members.map((member) => (
                  <option key={member.userId} value={member.userId}>
                    {member.name}
                    {member.userId === staffAssignTarget.staffId ? " (actuel)" : ""}
                  </option>
                ))}
              </Select>
            </div>

            <div className="flex items-center justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setStaffAssignTarget(null)}>
                Annuler
              </Button>
              <FormButton pendingLabel="Affectation…">Confirmer l&apos;affectation</FormButton>
            </div>
          </form>
        ) : null}
      </Dialog>
    </div>
  )
}
