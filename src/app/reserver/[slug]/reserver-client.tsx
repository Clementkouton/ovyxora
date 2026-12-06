"use client"

import { useEffect, useMemo, useState, useActionState } from "react"
import Link from "next/link"
import {
  Building2,
  CalendarDays,
  CircleCheck,
  ChevronLeft,
  Clock,
  MapPin,
  Sparkles,
  UserRound,
} from "lucide-react"
import { createPublicBookingAction } from "@/lib/actions/bookly"
import { INITIAL_CASHFLOW_STATE } from "@/lib/actions/types"
import { formatCurrency } from "@/lib/format"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { FormButton } from "@/components/ui/form-button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"

/**
 * OVYXORA — Assistant de réservation publique en 3 étapes :
 * 1. choix de la prestation ; 2. date + prestataire + créneau (API
 * /api/availability) ; 3. coordonnées client puis envoi de la demande.
 */

interface PublicService {
  id: string
  title: string
  description: string | null
  category: string | null
  durationMinutes: number
  price: number
  currency: string
}

interface PublicBookingWizardProps {
  orgSlug: string
  organizationName: string
  description: string | null
  sector: string | null
  city: string | null
  country: string | null
  currency: string
  services: PublicService[]
}

export function PublicBookingWizard({
  orgSlug,
  organizationName,
  description,
  sector,
  city,
  country,
  currency,
  services,
}: PublicBookingWizardProps) {
  const [step, setStep] = useState(1)
  const [serviceId, setServiceId] = useState("")
  const [staffId, setStaffId] = useState("")
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10))
  const [slots, setSlots] = useState<string[]>([])
  const [slotsMessage, setSlotsMessage] = useState<string | null>(null)
  const [slotsLoading, setSlotsLoading] = useState(false)
  const [slot, setSlot] = useState("")

  const selectedService = useMemo(
    () => services.find((service) => service.id === serviceId) ?? null,
    [services, serviceId]
  )

  useEffect(() => {
    if (!serviceId || step !== 2) return
    let cancelled = false
    setSlotsLoading(true)
    setSlot("")
    const params = new URLSearchParams({ org: orgSlug, service: serviceId, date })
    if (staffId) params.set("staff", staffId)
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
          setSlotsMessage("Impossible de charger les créneaux. Réessayez.")
        }
      })
      .finally(() => {
        if (!cancelled) setSlotsLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [serviceId, staffId, date, step, orgSlug])

  const [state, formAction] = useActionState(createPublicBookingAction, INITIAL_CASHFLOW_STATE)

  if (state.success) {
    return (
      <div className="flex flex-col items-center gap-5 py-10 text-center">
        <span className="flex size-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400">
          <CircleCheck className="size-7" />
        </span>
        <h1 className="text-xl font-bold sm:text-2xl">Demande envoyée !</h1>
        <p className="max-w-md text-sm leading-relaxed text-muted-foreground">{state.success}</p>
        <div className="rounded-xl border border-border bg-muted/50 p-4 text-left">
          <p className="text-sm font-semibold">{selectedService?.title}</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {date} à {slot} chez {organizationName}
          </p>
        </div>
        <Button variant="outline" onClick={() => window.location.reload()}>
          Prendre un autre rendez-vous
        </Button>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.25em] text-amber-600">
          <Sparkles className="size-3.5" />
          OVYXORA BooklyPro
        </p>
        <h1 className="text-2xl font-bold sm:text-3xl">{organizationName}</h1>
        <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          {sector ? (
            <span className="flex items-center gap-1">
              <Building2 className="size-3.5" />
              {sector}
            </span>
          ) : null}
          {city ? (
            <span className="flex items-center gap-1">
              <MapPin className="size-3.5" />
              {city}
              {country ? `, ${country}` : ""}
            </span>
          ) : null}
        </p>
        {description ? <p className="mt-1 text-sm text-muted-foreground">{description}</p> : null}
      </div>

      {/* Fil d'Ariane des étapes */}
      <div className="flex items-center gap-2 text-sm">
        {["Prestation", "Créneau", "Vos coordonnées"].map((label, index) => {
          const value = index + 1
          const active = step === value
          const done = step > value
          return (
            <div key={label} className="flex items-center gap-2">
              <span
                className={`flex size-6 items-center justify-center rounded-full text-xs font-bold ${
                  active
                    ? "bg-[#172554] text-white"
                    : done
                      ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400"
                      : "bg-muted text-muted-foreground"
                }`}
              >
                {done ? <CircleCheck className="size-3.5" /> : value}
              </span>
              <span className={active ? "font-semibold" : "text-muted-foreground"}>{label}</span>
              {index < 2 ? <span className="mx-1 text-muted-foreground">·</span> : null}
            </div>
          )
        })}
      </div>

      {/* Étape 1 : prestation */}
      {step === 1 ? (
        <div className="flex flex-col gap-3">
          {services.length === 0 ? (
            <Card>
              <CardContent className="py-8 text-center text-sm text-muted-foreground">
                Aucune prestation disponible actuellement.
              </CardContent>
            </Card>
          ) : (
            services.map((service) => (
              <button
                key={service.id}
                type="button"
                onClick={() => {
                  setServiceId(service.id)
                  setStep(2)
                }}
                className="flex items-start justify-between gap-3 rounded-2xl border border-border bg-card p-4 text-left transition-all hover:border-amber-400/70 hover:shadow-sm"
              >
                <div className="min-w-0">
                  <p className="flex items-center gap-2 text-sm font-semibold">
                    {service.title}
                    <Badge variant="outline">
                      <Clock className="size-3" />
                      {service.durationMinutes} min
                    </Badge>
                  </p>
                  {service.description ? (
                    <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{service.description}</p>
                  ) : null}
                </div>
                <span className="shrink-0 text-sm font-bold text-primary">
                  {formatCurrency(service.price, service.currency)}
                </span>
              </button>
            ))
          )}
        </div>
      ) : null}

      {/* Étape 2 : créneau */}
      {step === 2 ? (
        <Card>
          <CardContent className="flex flex-col gap-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="public-date">Choisissez un jour</Label>
                <Input
                  id="public-date"
                  type="date"
                  value={date}
                  min={new Date().toISOString().slice(0, 10)}
                  onChange={(event) => setDate(event.target.value)}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="public-staff">Prestataire (optionnel)</Label>
                <Select
                  id="public-staff"
                  value={staffId}
                  onChange={(event) => setStaffId(event.target.value)}
                >
                  <option value="">Sans préférence</option>
                  {selectedService ? (
                    <option value={selectedService.id} disabled className="hidden">
                      —
                    </option>
                  ) : null}
                </Select>
                <p className="text-xs text-muted-foreground">
                  Les créneaux respectent les horaires d&apos;ouverture et les rendez-vous déjà pris.
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <Label>Créneaux disponibles</Label>
              {slotsLoading ? (
                <p className="text-sm text-muted-foreground">Chargement…</p>
              ) : slots.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  {slotsMessage ?? "Aucun créneau pour ce jour — essayez une autre date."}
                </p>
              ) : (
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                  {slots.map((value) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setSlot(value)}
                      className={`rounded-lg border px-2 py-1.5 text-sm font-medium transition-all ${
                        slot === value
                          ? "border-amber-500 bg-amber-50 text-amber-800 ring-2 ring-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300"
                          : "border-border bg-background hover:border-amber-400/60"
                      }`}
                    >
                      {value}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="flex items-center justify-between">
              <Button variant="ghost" onClick={() => setStep(1)} className="gap-1.5">
                <ChevronLeft className="size-4" />
                Retour
              </Button>
              <Button disabled={!slot} onClick={() => setStep(3)} className="gap-2">
                <CalendarDays className="size-4" />
                Continuer
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {/* Étape 3 : coordonnées */}
      {step === 3 ? (
        <Card>
          <CardContent>
            <form action={formAction} className="flex flex-col gap-4">
              <input type="hidden" name="orgSlug" value={orgSlug} />
              <input type="hidden" name="serviceId" value={serviceId} />
              <input type="hidden" name="staffId" value={staffId} />
              <input type="hidden" name="date" value={date} />
              <input type="hidden" name="slot" value={slot} />

              <div className="rounded-xl border border-border bg-muted/50 p-3.5 text-sm">
                <p className="font-semibold">{selectedService?.title}</p>
                <p className="text-muted-foreground">
                  {date} à {slot} ·{" "}
                  {selectedService ? formatCurrency(selectedService.price, selectedService.currency) : ""}
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="public-name">Nom complet *</Label>
                  <Input id="public-name" name="clientName" required minLength={2} maxLength={100} autoComplete="name" />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="public-email">Adresse e-mail *</Label>
                  <Input id="public-email" name="clientEmail" type="email" required autoComplete="email" />
                </div>
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="public-phone">
                  Téléphone <span className="text-xs font-normal text-muted-foreground">(optionnel)</span>
                </Label>
                <Input id="public-phone" name="clientPhone" type="tel" maxLength={30} autoComplete="tel" />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="public-notes">
                  Message à l&apos;organisation{" "}
                  <span className="text-xs font-normal text-muted-foreground">(optionnel)</span>
                </Label>
                <Textarea id="public-notes" name="notes" rows={3} maxLength={1000} />
              </div>

              {state.error ? (
                <p role="alert" className="rounded-lg bg-destructive/10 px-3.5 py-2.5 text-sm font-medium text-destructive">
                  {state.error}
                </p>
              ) : null}

              <div className="flex items-center justify-between">
                <Button type="button" variant="ghost" onClick={() => setStep(2)} className="gap-1.5">
                  <ChevronLeft className="size-4" />
                  Retour
                </Button>
                <FormButton pendingLabel="Envoi de la demande…" className="gap-2">
                  <UserRound className="size-4" />
                  Confirmer ma demande
                </FormButton>
              </div>

              <p className="text-xs text-muted-foreground">
                Un compte OVYXORA Connect sera créé avec votre e-mail pour suivre ce rendez-vous.{" "}
                <Link href="/login" className="font-medium text-primary underline underline-offset-2">
                  Vous avez déjà un compte ?
                </Link>
              </p>
            </form>
          </CardContent>
        </Card>
      ) : null}
    </div>
  )
}
