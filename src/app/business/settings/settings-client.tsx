"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { CircleCheck, CircleAlert, Eye, EyeOff, Puzzle, Save } from "lucide-react"
import {
  updateOrganizationAction,
  toggleModuleAction,
  updateOrganizationVisibilityAction,
} from "@/lib/actions/settings"
import { INITIAL_AUTH_STATE } from "@/lib/actions/types"
import { MODULE_METADATA, parseJsonArray, isModuleType, type ModuleType } from "@/lib/rbac-core"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { FormButton } from "@/components/ui/form-button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"

/**
 * OVYXORA — Interface client des Paramètres : identité + horaires, modules
 * métier activables et visibilité publique de l'organisation.
 */

const DAYS: Array<{ key: string; label: string }> = [
  { key: "monday", label: "Lundi" },
  { key: "tuesday", label: "Mardi" },
  { key: "wednesday", label: "Mercredi" },
  { key: "thursday", label: "Jeudi" },
  { key: "friday", label: "Vendredi" },
  { key: "saturday", label: "Samedi" },
  { key: "sunday", label: "Dimanche" },
]

interface HourRow {
  day: string
  enabled: boolean
  openTime: string
  closeTime: string
}

interface SettingsViewProps {
  organizationId: string
  organizationSlug: string
  initialName: string
  initialDescription: string
  initialSector: string
  initialCity: string
  initialCountry: string
  initialCurrency: string
  initialHours: HourRow[]
  activeModules: string
  isPublic: boolean
  plan: string
}

export function SettingsView({
  organizationId,
  organizationSlug,
  initialName,
  initialDescription,
  initialSector,
  initialCity,
  initialCountry,
  initialCurrency,
  initialHours,
  activeModules,
  isPublic,
  plan,
}: SettingsViewProps) {
  const router = useRouter()
  const [name, setName] = useState(initialName)
  const [description, setDescription] = useState(initialDescription)
  const [sector, setSector] = useState(initialSector)
  const [city, setCity] = useState(initialCity)
  const [country, setCountry] = useState(initialCountry)
  const [currency, setCurrency] = useState(initialCurrency)
  const [hours, setHours] = useState<HourRow[]>(
    DAYS.map(
      (day) =>
        initialHours.find((row) => row.day === day.key) ?? {
          day: day.key,
          enabled: false,
          openTime: "09:00",
          closeTime: "18:00",
        }
    )
  )
  const [result, setResult] = useState<{ kind: "success" | "error"; message: string } | null>(null)
  const [pendingModule, startModule] = useTransition()
  const [pendingVisibility, startVisibility] = useTransition()

  const activeModuleList = parseJsonArray(activeModules).filter(isModuleType)

  function updateHour(day: string, patch: Partial<HourRow>) {
    setHours((rows) => rows.map((row) => (row.day === day ? { ...row, ...patch } : row)))
  }

  function toggleModule(module: string, enabled: boolean) {
    startModule(async () => {
      const formData = new FormData()
      formData.set("organizationId", organizationId)
      formData.set("module", module)
      formData.set("enabled", String(enabled))
      const response = await toggleModuleAction(INITIAL_AUTH_STATE, formData)
      if (response.error) {
        setResult({ kind: "error", message: response.error })
      } else if (response.success) {
        setResult({ kind: "success", message: response.success })
        router.refresh()
      }
    })
  }

  function toggleVisibility(next: boolean) {
    startVisibility(async () => {
      const formData = new FormData()
      formData.set("organizationId", organizationId)
      formData.set("isPublic", String(next))
      const response = await updateOrganizationVisibilityAction(INITIAL_AUTH_STATE, formData)
      if (response.error) {
        setResult({ kind: "error", message: response.error })
      } else if (response.success) {
        setResult({ kind: "success", message: response.success })
        router.refresh()
      }
    })
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-xl font-bold sm:text-2xl">Paramètres</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Identité de {organizationSlug}, horaires et modules de l&apos;espace de travail.
        </p>
      </div>

      {result ? (
        <p
          role={result.kind === "error" ? "alert" : "status"}
          className={`flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-sm font-medium ${
            result.kind === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300"
              : "border-red-200 bg-red-50 text-red-800 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300"
          }`}
        >
          {result.kind === "success" ? (
            <CircleCheck className="mt-0.5 size-4 shrink-0" />
          ) : (
            <CircleAlert className="mt-0.5 size-4 shrink-0" />
          )}
          <span>{result.message}</span>
          <button
            type="button"
            onClick={() => setResult(null)}
            className="ml-auto text-xs underline underline-offset-2"
          >
            Fermer
          </button>
        </p>
      ) : null}

      {/* Identité & horaires */}
      <Card>
        <CardHeader>
          <CardTitle>Identité de l&apos;organisation</CardTitle>
          <CardDescription>
            Ces informations apparaissent sur vos factures, vos pages publiques et vos rendez-vous.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            action={async (formData: FormData) => {
              formData.set("businessHours", JSON.stringify(hours))
              const response = await updateOrganizationAction(INITIAL_AUTH_STATE, formData)
              if (response.error) {
                setResult({ kind: "error", message: response.error })
              } else if (response.success) {
                setResult({ kind: "success", message: response.success })
                router.refresh()
              }
            }}
            className="flex flex-col gap-5"
          >
            <input type="hidden" name="organizationId" value={organizationId} />

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="org-name">Nom de la structure</Label>
                <Input
                  id="org-name"
                  name="name"
                  required
                  minLength={2}
                  maxLength={100}
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="org-sector">Secteur d&apos;activité</Label>
                <Input
                  id="org-sector"
                  name="sector"
                  required
                  maxLength={80}
                  value={sector}
                  onChange={(event) => setSector(event.target.value)}
                  placeholder="Ex. Services & consulting"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="org-city">Ville</Label>
                <Input
                  id="org-city"
                  name="city"
                  required
                  maxLength={80}
                  value={city}
                  onChange={(event) => setCity(event.target.value)}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="org-country">Pays</Label>
                <Input
                  id="org-country"
                  name="country"
                  required
                  maxLength={80}
                  value={country}
                  onChange={(event) => setCountry(event.target.value)}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="org-currency">Devise de facturation</Label>
                <Select
                  id="org-currency"
                  name="currency"
                  value={currency}
                  onChange={(event) => setCurrency(event.target.value)}
                >
                  <option value="FCFA">FCFA</option>
                  <option value="EUR">EUR</option>
                  <option value="USD">USD</option>
                </Select>
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="org-description">Description</Label>
              <Textarea
                id="org-description"
                name="description"
                maxLength={600}
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="Présentez votre activité en quelques lignes (600 caractères maximum)."
              />
            </div>

            <div className="flex flex-col gap-2">
              <Label>Horaires d&apos;ouverture (BooklyPro)</Label>
              <p className="text-xs text-muted-foreground">
                Ces créneaux cadrent la prise de rendez-vous publique et le calcul des disponibilités.
              </p>
              <div className="flex flex-col divide-y rounded-xl border border-border">
                {hours.map((row) => (
                  <div key={row.day} className="flex flex-wrap items-center gap-3 px-3.5 py-2.5">
                    <Switch
                      checked={row.enabled}
                      onCheckedChange={(checked) => updateHour(row.day, { enabled: checked })}
                      ariaLabel={`${row.enabled ? "Fermer" : "Ouvrir"} le ${DAYS.find((day) => day.key === row.day)?.label ?? row.day}`}
                    />
                    <span className="w-24 text-sm font-medium">
                      {DAYS.find((day) => day.key === row.day)?.label ?? row.day}
                    </span>
                    {row.enabled ? (
                      <span className="ml-auto flex items-center gap-2 text-sm">
                        <Input
                          type="time"
                          aria-label={`Heure d'ouverture le ${row.day}`}
                          value={row.openTime}
                          onChange={(event) => updateHour(row.day, { openTime: event.target.value })}
                          className="h-8 w-28"
                        />
                        <span className="text-muted-foreground">→</span>
                        <Input
                          type="time"
                          aria-label={`Heure de fermeture le ${row.day}`}
                          value={row.closeTime}
                          onChange={(event) => updateHour(row.day, { closeTime: event.target.value })}
                          className="h-8 w-28"
                        />
                      </span>
                    ) : (
                      <span className="ml-auto text-xs text-muted-foreground">Fermé</span>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-end">
              <Button type="submit" className="gap-2">
                <Save className="size-4" />
                Enregistrer les paramètres
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Modules métier */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Puzzle className="size-4 text-primary" />
            Modules métier
          </CardTitle>
          <CardDescription>
            Activez uniquement les modules dont votre organisation a besoin : la navigation, les
            données et le tableau de bord s&apos;adaptent instantanément.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {Object.entries(MODULE_METADATA).map(([key, meta]) => {
            const enabled = activeModuleList.includes(key as ModuleType)
            return (
              <div
                key={key}
                className="flex flex-wrap items-center gap-3 rounded-xl border border-border px-3.5 py-3"
              >
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 text-sm font-semibold">
                    {meta.label}
                    <Badge variant={enabled ? "amber" : "muted"}>{enabled ? "Actif" : "Inactif"}</Badge>
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{meta.description}</p>
                </div>
                <Switch
                  checked={enabled}
                  disabled={pendingModule}
                  onCheckedChange={(checked) => toggleModule(key, checked)}
                  ariaLabel={`${enabled ? "Désactiver" : "Activer"} le module ${meta.label}`}
                />
              </div>
            )
          })}
        </CardContent>
      </Card>

      {/* Visibilité publique */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            {isPublic ? <Eye className="size-4 text-primary" /> : <EyeOff className="size-4 text-muted-foreground" />}
            Visibilité publique
          </CardTitle>
          <CardDescription>
            Une organisation visible peut recevoir des candidatures et des réservations via les
            pages publiques OVYXORA (offres d&apos;emploi, prise de rendez-vous en ligne).
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">
            Statut actuel :{" "}
            <Badge variant={isPublic ? "success" : "muted"}>{isPublic ? "Publique" : "Privée"}</Badge>
          </p>
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium">{isPublic ? "Publique" : "Privée"}</span>
            <Switch
              checked={isPublic}
              disabled={pendingVisibility}
              onCheckedChange={(checked) => toggleVisibility(checked)}
              ariaLabel="Basculer la visibilité publique de l'organisation"
            />
          </div>
        </CardContent>
      </Card>

      <p className="text-xs text-muted-foreground">
        Formule actuelle : <span className="font-semibold text-foreground">{plan}</span>. La gestion
        de l&apos;abonnement et de la facturation OVYXORA reste réservée au propriétaire.
      </p>
    </div>
  )
}
