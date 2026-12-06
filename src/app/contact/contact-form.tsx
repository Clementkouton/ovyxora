"use client"

import Link from "next/link"
import { useActionState } from "react"
import {
  IconCircleCheck,
  IconMail,
  IconSend,
} from "@tabler/icons-react"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { SubmitButton } from "@/app/(auth)/submit-button"
import { sendContactMessageAction } from "@/app/actions/contact"
import {
  CONTACT_INITIAL_STATE,
  type ContactActionState,
} from "@/app/actions/contact-types"

/**
 * OVYXORA — Formulaire de contact public (client).
 * Validation Zod côté serveur avec erreurs par champ affichées en français,
 * honeypot « website », piège temporel (startedAt) et état de succès
 * remplaçant le formulaire après l'envoi.
 */

const OBJETS = [
  { value: "demo", label: "Demande de démonstration" },
  { value: "support", label: "Support technique" },
  { value: "partenariat", label: "Partenariat" },
  { value: "devis", label: "Demande de devis" },
  { value: "autre", label: "Autre demande" },
] as const

function ChampsFormulaire({ state }: { state: ContactActionState }) {
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="name">Nom complet</Label>
          <Input
            id="name"
            name="name"
            type="text"
            required
            placeholder="Ex. : Awa Diop"
            autoComplete="name"
            aria-invalid={Boolean(state.errors?.name)}
          />
          {state.errors?.name && (
            <p className="text-xs font-medium text-red-600">{state.errors.name}</p>
          )}
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="email">E-mail professionnel</Label>
          <Input
            id="email"
            name="email"
            type="email"
            required
            placeholder="vous@entreprise.com"
            autoComplete="email"
            aria-invalid={Boolean(state.errors?.email)}
          />
          {state.errors?.email && (
            <p className="text-xs font-medium text-red-600">{state.errors.email}</p>
          )}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="company">Entreprise / agence</Label>
          <Input
            id="company"
            name="company"
            type="text"
            required
            placeholder="Ex. : Teranga Studio"
            autoComplete="organization"
            aria-invalid={Boolean(state.errors?.company)}
          />
          {state.errors?.company && (
            <p className="text-xs font-medium text-red-600">{state.errors.company}</p>
          )}
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="subject">Objet de la demande</Label>
          <Select
            id="subject"
            name="subject"
            required
            defaultValue=""
            aria-invalid={Boolean(state.errors?.subject)}
          >
            <option value="" disabled>
              Sélectionnez un objet…
            </option>
            {OBJETS.map((objet) => (
              <option key={objet.value} value={objet.value}>
                {objet.label}
              </option>
            ))}
          </Select>
          {state.errors?.subject && (
            <p className="text-xs font-medium text-red-600">{state.errors.subject}</p>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="message">Message</Label>
        <Textarea
          id="message"
          name="message"
          required
          rows={6}
          placeholder="Décrivez votre besoin : modules concernés, taille de l'équipe, échéances…"
          aria-invalid={Boolean(state.errors?.message)}
        />
        {state.errors?.message && (
          <p className="text-xs font-medium text-red-600">{state.errors.message}</p>
        )}
        <p className="text-[11px] text-slate-500">
          20 à 2 000 caractères — toutes les données sont chiffrées et jamais
          partagées.
        </p>
      </div>
    </>
  )
}

function FormulaireInterne() {
  const [state, formAction] = useActionState(
    sendContactMessageAction,
    CONTACT_INITIAL_STATE
  )

  if (state.status === "success") {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-10 text-center">
        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100">
          <IconCircleCheck className="h-8 w-8 text-emerald-600" stroke={1.8} />
        </span>
        <h3 className="text-lg font-bold text-[#172554]">Message envoyé</h3>
        <p className="max-w-md text-sm leading-relaxed text-slate-600">
          {state.message}
        </p>
        <Link
          href="/modules"
          className="mt-2 rounded-full bg-[#172554] px-6 py-2.5 text-sm font-bold text-white transition-all hover:bg-[#0F172A]"
        >
          Découvrir les modules en attendant
        </Link>
      </div>
    )
  }

  return (
    <form action={formAction} className="flex flex-col gap-5">
      {/* Honeypot anti-spam : invisible pour l'humain, rempli par les robots. */}
      <input
        type="text"
        name="website"
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
        className="hidden"
      />
      {/* Piège temporel : horodatage posé côté client uniquement. */}
      <input
        type="hidden"
        name="startedAt"
        ref={(element) => {
          if (element && !element.value) {
            element.value = String(Date.now())
          }
        }}
      />

      <ChampsFormulaire state={state} />

      {state.status === "error" && state.message && (
        <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
          {state.message}
        </p>
      )}

      <SubmitButton
        pendingLabel="Envoi en cours…"
        className="rounded-full bg-[#F59E0B] shadow-lg shadow-amber-500/30 hover:bg-[#d97706]"
      >
        <span className="flex items-center justify-center gap-2">
          <IconSend className="h-4 w-4" stroke={2} />
          Envoyer le message
        </span>
      </SubmitButton>

      <p className="flex items-center justify-center gap-1.5 text-center text-[11px] text-slate-500">
        <IconMail className="h-3.5 w-3.5 text-[#F59E0B]" stroke={2} />
        Un accusé de réception vous est envoyé automatiquement à chaque demande.
      </p>
    </form>
  )
}

export function ContactForm() {
  return <FormulaireInterne />
}
