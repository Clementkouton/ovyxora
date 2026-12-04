"use client"

import { useActionState, useState } from "react"
import { ArrowLeft, ArrowRight, CalendarCheck, Check, Rocket, Sparkles, TrendingUp, Users } from "lucide-react"
import { createOrganizationAction } from "@/lib/actions/onboarding"
import { INITIAL_AUTH_STATE } from "@/lib/actions/types"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select } from "@/components/ui/select"
import { SubmitButton } from "@/app/(auth)/submit-button"

/**
 * OVYXORA — Wizard d'onboarding en 3 étapes :
 *  1. Identité de l'organisation (secteur, ville, taille, devise…)
 *  2. Besoins prioritaires (module à activer en premier)
 *  3. Récapitulatif et création de l'espace de travail
 *
 * Tous les champs restent dans le même <form> : les étapes inactives sont
 * masquées mais conservent leurs valeurs jusqu'à la soumission finale.
 */

interface OnboardingWizardProps {
  ownerName: string
}

const SECTORS = [
  "Commerce & Distribution",
  "Services professionnels",
  "Santé & Bien-être",
  "Éducation & Formation",
  "Technologie & Numérique",
  "Restauration & Hôtellerie",
  "Transport & Logistique",
  "BTP & Immobilier",
  "Autre",
]

const TEAM_SIZES = [
  { value: "1", label: "Je travaille seul(e)" },
  { value: "2-10", label: "2 à 10 personnes" },
  { value: "11-50", label: "11 à 50 personnes" },
  { value: "50+", label: "Plus de 50 personnes" },
]

const CURRENCIES = [
  { value: "FCFA", label: "FCFA (XOF)" },
  { value: "EUR", label: "Euro (€)" },
  { value: "USD", label: "Dollar US ($)" },
]

const FOCUS_OPTIONS = [
  {
    value: "TALENT",
    title: "Recruter une équipe",
    description: "Offres d'emploi, CV analysés par l'IA et suivi des candidatures.",
    icon: Users,
  },
  {
    value: "CASHFLOW",
    title: "Facturer et suivre ma trésorerie",
    description: "Devis, factures PDF, dépenses et relances automatiques.",
    icon: TrendingUp,
  },
  {
    value: "BOOKLY",
    title: "Organiser mes rendez-vous",
    description: "Catalogue de prestations et réservation en ligne 24h/24.",
    icon: CalendarCheck,
  },
  {
    value: "FULL_SUITE",
    title: "La suite complète",
    description:
      "Les quatre modules OVYXORA activés dès maintenant — le meilleur rapport valeur/prix.",
    icon: Sparkles,
  },
]

const STEP_TITLES = ["Identité de l'organisation", "Votre besoin prioritaire", "Récapitulatif"]

export function OnboardingWizard({ ownerName }: OnboardingWizardProps) {
  const [state, formAction] = useActionState(createOrganizationAction, INITIAL_AUTH_STATE)
  const [step, setStep] = useState(1)
  const [focus, setFocus] = useState<string>("FULL_SUITE")
  const [orgName, setOrgName] = useState("")

  const selectedFocus = FOCUS_OPTIONS.find((option) => option.value === focus)

  function goTo(nextStep: number) {
    setStep(nextStep)
    window.scrollTo({ top: 0, behavior: "smooth" })
  }

  return (
    <div className="w-full max-w-2xl">
      {/* Fil d'Ariane */}
      <ol className="mb-8 flex items-center gap-2">
        {STEP_TITLES.map((title, index) => {
          const stepNumber = index + 1
          const isDone = step > stepNumber
          const isCurrent = step === stepNumber
          return (
            <li key={title} className="flex flex-1 items-center gap-2 last:flex-none">
              <span
                className={`flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold transition-colors ${
                  isDone
                    ? "bg-emerald-500 text-white"
                    : isCurrent
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted text-muted-foreground"
                }`}
              >
                {isDone ? <Check className="size-4" /> : stepNumber}
              </span>
              <span className={`hidden text-sm font-medium sm:block ${isCurrent ? "text-foreground" : "text-muted-foreground"}`}>
                {title}
              </span>
              {stepNumber < STEP_TITLES.length ? (
                <span aria-hidden className={`h-px flex-1 ${isDone ? "bg-emerald-400" : "bg-border"}`} />
              ) : null}
            </li>
          )
        })}
      </ol>

      <form action={formAction} className="rounded-2xl border border-border bg-card shadow-sm">
        {/* Étape 1 : identité */}
        <div className={step === 1 ? "flex flex-col gap-5 p-6 sm:p-8" : "hidden"}>
          <div>
            <h1 className="text-xl font-bold sm:text-2xl">Présentez votre organisation</h1>
            <p className="mt-1.5 text-sm text-muted-foreground">
              Ces informations apparaîtront sur votre page publique et vos documents.
            </p>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="orgName">Nom de l&apos;organisation *</Label>
            <Input
              id="orgName"
              name="orgName"
              required
              minLength={2}
              maxLength={100}
              placeholder="Ex. Clinique Espoir Dakar"
              value={orgName}
              onChange={(event) => setOrgName(event.target.value)}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="orgSector">Secteur d&apos;activité *</Label>
              <Select id="orgSector" name="orgSector" required defaultValue="">
                <option value="" disabled>
                  Choisissez un secteur
                </option>
                {SECTORS.map((sectorOption) => (
                  <option key={sectorOption} value={sectorOption}>
                    {sectorOption}
                  </option>
                ))}
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="orgTeamSize">Taille de l&apos;équipe *</Label>
              <Select id="orgTeamSize" name="orgTeamSize" required defaultValue="1">
                {TEAM_SIZES.map((size) => (
                  <option key={size.value} value={size.value}>
                    {size.label}
                  </option>
                ))}
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="orgCity">Ville *</Label>
              <Input id="orgCity" name="orgCity" required minLength={2} maxLength={80} placeholder="Ex. Dakar" />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="orgCountry">Pays *</Label>
              <Input id="orgCountry" name="orgCountry" required minLength={2} maxLength={80} placeholder="Ex. Sénégal" />
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="orgCurrency">Devise principale *</Label>
            <Select id="orgCurrency" name="orgCurrency" required defaultValue="FCFA">
              {CURRENCIES.map((currency) => (
                <option key={currency.value} value={currency.value}>
                  {currency.label}
                </option>
              ))}
            </Select>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="orgDescription">
              Description <span className="text-xs font-normal text-muted-foreground">(optionnel)</span>
            </Label>
            <textarea
              id="orgDescription"
              name="orgDescription"
              rows={3}
              maxLength={600}
              placeholder="Présentez votre activité en quelques phrases…"
              className="flex w-full rounded-lg border border-input bg-background px-3 py-2 text-sm shadow-xs transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 outline-none"
            />
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => goTo(2)}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90"
            >
              Continuer <ArrowRight className="size-4" />
            </button>
          </div>
        </div>

        {/* Étape 2 : besoins */}
        <div className={step === 2 ? "flex flex-col gap-5 p-6 sm:p-8" : "hidden"}>
          <div>
            <h1 className="text-xl font-bold sm:text-2xl">Que voulez-vous gérer en premier ?</h1>
            <p className="mt-1.5 text-sm text-muted-foreground">
              Le module sélectionné sera activé immédiatement. Vous pourrez toujours en activer
              d&apos;autres plus tard dans les paramètres.
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {FOCUS_OPTIONS.map((option) => {
              const Icon = option.icon
              const selected = focus === option.value
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setFocus(option.value)}
                  className={`flex flex-col items-start gap-2 rounded-2xl border p-4 text-left transition-all ${
                    selected
                      ? "border-amber-500 bg-amber-50 ring-2 ring-amber-500/30 dark:bg-amber-500/10"
                      : "border-border bg-background hover:border-amber-400/60 hover:bg-muted"
                  }`}
                >
                  <Icon className={`size-5 ${selected ? "text-amber-600" : "text-muted-foreground"}`} />
                  <span className="text-sm font-semibold">{option.title}</span>
                  <span className="text-xs leading-snug text-muted-foreground">{option.description}</span>
                </button>
              )
            })}
          </div>

          <input type="hidden" name="orgFocus" value={focus} />

          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => goTo(1)}
              className="inline-flex h-10 items-center gap-2 rounded-xl border border-border px-4 text-sm font-semibold transition-colors hover:bg-muted"
            >
              <ArrowLeft className="size-4" /> Retour
            </button>
            <button
              type="button"
              onClick={() => goTo(3)}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90"
            >
              Continuer <ArrowRight className="size-4" />
            </button>
          </div>
        </div>

        {/* Étape 3 : récapitulatif */}
        <div className={step === 3 ? "flex flex-col gap-5 p-6 sm:p-8" : "hidden"}>
          <div>
            <h1 className="text-xl font-bold sm:text-2xl">Tout est prêt, {ownerName.split(" ")[0]}</h1>
            <p className="mt-1.5 text-sm text-muted-foreground">
              Vérifiez le récapitulatif puis créez votre espace de travail OVYXORA.
            </p>
          </div>

          <div className="flex flex-col gap-3 rounded-2xl border border-border bg-muted/50 p-5">
            <div className="flex items-center gap-3">
              <span className="flex size-11 items-center justify-center rounded-xl bg-primary text-lg font-bold text-primary-foreground">
                {orgName.slice(0, 1).toUpperCase() || "?"}
              </span>
              <div>
                <p className="font-semibold">{orgName || "Votre organisation"}</p>
                <p className="text-xs text-muted-foreground">Plan Freemium — 0 FCFA / mois</p>
              </div>
            </div>
            <div className="flex items-start gap-2 border-t border-border pt-3 text-sm">
              <Rocket className="mt-0.5 size-4 shrink-0 text-amber-600" />
              <p>
                Module activé : <strong>{selectedFocus?.title ?? "Suite complète"}</strong>
                <span className="block text-xs text-muted-foreground">{selectedFocus?.description}</span>
              </p>
            </div>
            <p className="border-t border-border pt-3 text-xs text-muted-foreground">
              Vous serez propriétaire (rôle Propriétaire) avec toutes les autorisations, dont
              l&apos;invitation de votre équipe et la gestion des rôles.
            </p>
          </div>

          {state.error ? (
            <p role="alert" className="rounded-lg bg-destructive/10 px-3.5 py-2.5 text-sm font-medium text-destructive">
              {state.error}
            </p>
          ) : null}

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <button
              type="button"
              onClick={() => goTo(2)}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-border px-4 text-sm font-semibold transition-colors hover:bg-muted"
            >
              <ArrowLeft className="size-4" /> Retour
            </button>
            <div className="sm:w-56">
              <SubmitButton pendingLabel="Création de l'espace…" className="rounded-xl">
                Créer mon espace
              </SubmitButton>
            </div>
          </div>
        </div>

        {/* Les champs des étapes masquées restent dans le DOM :
            leurs valeurs sont incluses dans la soumission finale. */}
      </form>
    </div>
  )
}
