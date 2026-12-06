"use client"

import { useActionState, useState } from "react"
import Link from "next/link"
import { CircleCheck, FileUp, Send } from "lucide-react"
import { publicApplyAction } from "@/lib/actions/public-offers"
import { INITIAL_AUTH_STATE } from "@/lib/actions/types"
import { FormButton } from "@/components/ui/form-button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"

/**
 * OVYXORA — Formulaire de candidature publique : coordonnées + CV PDF
 * obligatoire (5 Mo max), lettre de motivation optionnelle, score IA immédiat.
 */
export function ApplyForm({ offerId }: { offerId: string }) {
  const [state, formAction] = useActionState(publicApplyAction, INITIAL_AUTH_STATE)
  const [fileName, setFileName] = useState("")

  if (state.success) {
    return (
      <div className="flex flex-col items-center gap-4 py-6 text-center">
        <span className="flex size-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400">
          <CircleCheck className="size-6" />
        </span>
        <p className="max-w-md text-sm leading-relaxed font-medium">{state.success}</p>
        <Link
          href="/emplois"
          className="text-sm font-semibold text-primary underline underline-offset-4 hover:underline"
        >
          Voir les autres offres disponibles
        </Link>
      </div>
    )
  }

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <input type="hidden" name="offerId" value={offerId} />

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="apply-name">Nom complet *</Label>
          <Input id="apply-name" name="name" required minLength={2} maxLength={80} autoComplete="name" />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="apply-email">Adresse e-mail *</Label>
          <Input id="apply-email" name="email" type="email" required autoComplete="email" />
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="apply-phone">
          Téléphone <span className="text-xs font-normal text-muted-foreground">(optionnel)</span>
        </Label>
        <Input id="apply-phone" name="phone" type="tel" maxLength={30} autoComplete="tel" />
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="apply-cv">CV au format PDF * (5 Mo maximum)</Label>
        <label
          htmlFor="apply-cv"
          className="flex cursor-pointer items-center gap-3 rounded-xl border border-dashed border-border bg-muted/40 px-3.5 py-3.5 text-sm text-muted-foreground transition-colors hover:border-amber-400/70 hover:text-foreground"
        >
          <FileUp className="size-4 text-amber-600" />
          {fileName || "Choisir mon CV (PDF)…"}
          <Input
            id="apply-cv"
            name="cv"
            type="file"
            accept=".pdf,application/pdf"
            required
            className="sr-only w-auto"
            onChange={(event) => {
              const file = event.target.files?.[0]
              setFileName(file ? `${file.name} (${Math.round(file.size / 1024)} Ko)` : "")
            }}
          />
        </label>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="apply-letter">
          Lettre de motivation{" "}
          <span className="text-xs font-normal text-muted-foreground">(optionnelle)</span>
        </Label>
        <Textarea
          id="apply-letter"
          name="coverLetter"
          rows={5}
          maxLength={4000}
          placeholder="Présentez votre parcours et votre motivation pour ce poste…"
        />
      </div>

      {state.error ? (
        <p role="alert" className="rounded-lg bg-destructive/10 px-3.5 py-2.5 text-sm font-medium text-destructive">
          {state.error}
        </p>
      ) : null}

      <div className="flex items-center justify-end">
        <FormButton pendingLabel="Analyse IA de votre CV…" className="gap-2">
          <Send className="size-4" />
          Envoyer ma candidature
        </FormButton>
      </div>
    </form>
  )
}
