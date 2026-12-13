"use client"

import { useActionState, useState } from "react"
import { CircleCheck, FileUp, ImagePlus, KeyRound, Lock, Plus, Send, TriangleAlert, X } from "lucide-react"
import {
  changeConnectPasswordAction,
  updateCommunicationPrefsAction,
  updateConnectProfileAction,
  updateConnectSkillsAction,
  uploadConnectAvatarAction,
  uploadConnectCvAction,
} from "@/lib/actions/connect"
import { INITIAL_AUTH_STATE, type AuthActionState } from "@/lib/actions/types"
import { FormButton } from "@/components/ui/form-button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"

/**
 * OVYXORA — Éditeur du profil Connect (Étape 6) : identité, photo, CV,
 * compétences, mot de passe et préférences de communication. Chaque section
 * est un formulaire autonome avec retour visuel immédiat (succès / erreur).
 */

function Alert({ state }: { state: AuthActionState }) {
  if (state.error) {
    return (
      <p
        role="alert"
        className="flex items-start gap-2 rounded-lg bg-destructive/10 px-3.5 py-2.5 text-sm font-medium text-destructive"
      >
        <TriangleAlert className="mt-0.5 size-4 shrink-0" />
        {state.error}
      </p>
    )
  }
  if (state.success) {
    return (
      <p
        role="status"
        className="flex items-start gap-2 rounded-lg bg-emerald-50 px-3.5 py-2.5 text-sm font-medium text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400"
      >
        <CircleCheck className="mt-0.5 size-4 shrink-0" />
        {state.success}
      </p>
    )
  }
  return null
}

// ---------------------------------------------------------------------------
// 1. Identité : nom complet et téléphone
// ---------------------------------------------------------------------------

export function ProfileIdentityForm({ name, phone }: { name: string; phone: string }) {
  const [state, formAction] = useActionState(updateConnectProfileAction, INITIAL_AUTH_STATE)

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="profile-name">Nom complet</Label>
          <Input
            id="profile-name"
            name="name"
            defaultValue={name}
            required
            minLength={2}
            maxLength={80}
            autoComplete="name"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="profile-phone">
            Téléphone <span className="text-xs font-normal text-muted-foreground">(optionnel)</span>
          </Label>
          <Input id="profile-phone" name="phone" type="tel" defaultValue={phone} maxLength={30} autoComplete="tel" />
        </div>
      </div>
      <Alert state={state} />
      <div className="flex justify-end">
        <FormButton pendingLabel="Enregistrement…" className="gap-2">
          <Send className="size-4" />
          Enregistrer mes informations
        </FormButton>
      </div>
    </form>
  )
}

// ---------------------------------------------------------------------------
// 2. Photo de profil (facultative)
// ---------------------------------------------------------------------------

export function ProfileAvatarForm({ name, avatarUrl }: { name: string; avatarUrl: string | null }) {
  const [state, formAction] = useActionState(uploadConnectAvatarAction, INITIAL_AUTH_STATE)
  const [fileName, setFileName] = useState("")

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-4">
        {avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={avatarUrl}
            alt=""
            className="size-14 rounded-full border border-border object-cover"
          />
        ) : (
          <span className="flex size-14 items-center justify-center rounded-full bg-muted text-sm font-semibold text-muted-foreground">
            {name.slice(0, 2).toUpperCase()}
          </span>
        )}
        <label
          htmlFor="profile-avatar"
          className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-dashed border-border bg-muted/40 px-3.5 py-3 text-sm text-muted-foreground transition-colors hover:border-amber-400/70 hover:text-foreground"
        >
          <ImagePlus className="size-4 text-amber-600" />
          {fileName || "Choisir une photo (PNG, JPEG ou WebP, 2 Mo max)…"}
          <Input
            id="profile-avatar"
            name="avatar"
            type="file"
            accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
            className="sr-only w-auto"
            onChange={(event) => {
              const file = event.target.files?.[0]
              setFileName(file ? `${file.name} (${Math.round(file.size / 1024)} Ko)` : "")
            }}
          />
        </label>
      </div>
      <Alert state={state} />
      <div className="flex justify-end">
        <FormButton pendingLabel="Téléversement…" className="gap-2" variant="outline">
          <ImagePlus className="size-4" />
          Mettre à jour la photo
        </FormButton>
      </div>
    </form>
  )
}

// ---------------------------------------------------------------------------
// 3. CV principal
// ---------------------------------------------------------------------------

export function ProfileCvForm({ cvUrl }: { cvUrl: string | null }) {
  const [state, formAction] = useActionState(uploadConnectCvAction, INITIAL_AUTH_STATE)
  const [fileName, setFileName] = useState("")

  return (
    <form action={formAction} className="flex flex-col gap-4">
      {cvUrl ? (
        <p className="flex flex-wrap items-center gap-2 text-sm">
          <CircleCheck className="size-4 text-emerald-600" />
          CV principal enregistré —
          <a
            href={cvUrl}
            target="_blank"
            rel="noreferrer"
            className="font-semibold text-primary underline underline-offset-4 hover:underline"
          >
            consulter le CV actuel
          </a>
          (visible uniquement par vous et les organisations qui reçoivent vos candidatures).
        </p>
      ) : (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <FileUp className="size-4 text-amber-600" />
          Aucun CV téléversé : sans CV, vos candidatures ne peuvent pas être déposées.
        </p>
      )}
      <label
        htmlFor="profile-cv"
        className="flex cursor-pointer items-center gap-3 rounded-xl border border-dashed border-border bg-muted/40 px-3.5 py-3.5 text-sm text-muted-foreground transition-colors hover:border-amber-400/70 hover:text-foreground"
      >
        <FileUp className="size-4 text-amber-600" />
        {fileName || "Choisir mon nouveau CV (PDF, 5 Mo max)…"}
        <Input
          id="profile-cv"
          name="cv"
          type="file"
          accept=".pdf,application/pdf"
          className="sr-only w-auto"
          onChange={(event) => {
            const file = event.target.files?.[0]
            setFileName(file ? `${file.name} (${Math.round(file.size / 1024)} Ko)` : "")
          }}
        />
      </label>
      <Alert state={state} />
      <div className="flex justify-end">
        <FormButton pendingLabel="Téléversement…" className="gap-2">
          <FileUp className="size-4" />
          {cvUrl ? "Remplacer mon CV" : "Téléverser mon CV"}
        </FormButton>
      </div>
    </form>
  )
}

// ---------------------------------------------------------------------------
// 4. Compétences du dossier candidat
// ---------------------------------------------------------------------------

export function ProfileSkillsEditor({ skills }: { skills: string[] }) {
  const [state, formAction] = useActionState(updateConnectSkillsAction, INITIAL_AUTH_STATE)
  const [list, setList] = useState<string[]>(skills)
  const [value, setValue] = useState("")
  const [localError, setLocalError] = useState<string | null>(null)

  function addSkill() {
    const trimmed = value.trim().slice(0, 40)
    if (trimmed.length === 0) {
      setLocalError("Saisissez une compétence avant de l'ajouter.")
      return
    }
    if (list.some((item) => item.toLowerCase() === trimmed.toLowerCase())) {
      setLocalError("Cette compétence figure déjà dans votre liste.")
      return
    }
    if (list.length >= 30) {
      setLocalError("Maximum 30 compétences : retirez-en une avant d'ajouter.")
      return
    }
    setLocalError(null)
    setList((current) => [...current, trimmed])
    setValue("")
  }

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <input type="hidden" name="skills" value={JSON.stringify(list)} />

      {list.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {list.map((skill, index) => (
            <span
              key={skill}
              className="flex items-center gap-1.5 rounded-full bg-primary/10 py-1 pl-3 pr-1.5 text-xs font-medium text-primary"
            >
              {skill}
              <button
                type="button"
                aria-label={`Retirer ${skill}`}
                onClick={() => setList((current) => current.filter((_, i) => i !== index))}
                className="rounded-full p-0.5 transition-colors hover:bg-primary/20"
              >
                <X className="size-3" />
              </button>
            </span>
          ))}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          Aucune compétence renseignée : elles aident les recruteurs à identifier votre profil.
        </p>
      )}

      <div className="flex items-end gap-2">
        <div className="flex flex-1 flex-col gap-1.5">
          <Label htmlFor="profile-skill-input">Ajouter une compétence</Label>
          <Input
            id="profile-skill-input"
            value={value}
            maxLength={40}
            placeholder="Ex. : Comptabilité, Recrutement, Excel…"
            onChange={(event) => {
              setValue(event.target.value)
              setLocalError(null)
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault()
                addSkill()
              }
            }}
          />
        </div>
        <button
          type="button"
          onClick={addSkill}
          className="flex h-9 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-sm font-medium transition-colors hover:bg-muted"
        >
          <Plus className="size-4" />
          Ajouter
        </button>
      </div>

      {localError ? (
        <p role="alert" className="text-sm font-medium text-destructive">
          {localError}
        </p>
      ) : null}

      <Alert state={state} />
      <div className="flex justify-end">
        <FormButton pendingLabel="Enregistrement…" className="gap-2">
          <Send className="size-4" />
          Enregistrer mes compétences
        </FormButton>
      </div>
    </form>
  )
}

// ---------------------------------------------------------------------------
// 5. Sécurité : changement de mot de passe
// ---------------------------------------------------------------------------

export function ProfilePasswordForm() {
  const [state, formAction] = useActionState(changeConnectPasswordAction, INITIAL_AUTH_STATE)

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="profile-current-password">Mot de passe actuel</Label>
        <Input
          id="profile-current-password"
          name="currentPassword"
          type="password"
          required
          autoComplete="current-password"
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="profile-new-password">Nouveau mot de passe</Label>
          <Input
            id="profile-new-password"
            name="newPassword"
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
          />
          <p className="text-xs text-muted-foreground">8 caractères minimum, avec au moins une lettre et un chiffre.</p>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="profile-confirm-password">Confirmer le nouveau mot de passe</Label>
          <Input
            id="profile-confirm-password"
            name="confirmPassword"
            type="password"
            required
            autoComplete="new-password"
          />
        </div>
      </div>
      <Alert state={state} />
      <div className="flex justify-end">
        <FormButton pendingLabel="Vérification…" className="gap-2">
          <KeyRound className="size-4" />
          Changer mon mot de passe
        </FormButton>
      </div>
    </form>
  )
}

// ---------------------------------------------------------------------------
// 6. Préférences de communication
// ---------------------------------------------------------------------------

export function ProfilePrefsForm({
  booking,
  application,
}: {
  booking: boolean
  application: boolean
}) {
  const [state, formAction] = useActionState(updateCommunicationPrefsAction, INITIAL_AUTH_STATE)
  const [bookingEnabled, setBookingEnabled] = useState(booking)
  const [applicationEnabled, setApplicationEnabled] = useState(application)

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <input type="hidden" name="booking" value={bookingEnabled ? "true" : "false"} />
      <input type="hidden" name="application" value={applicationEnabled ? "true" : "false"} />

      <div className="flex items-center justify-between gap-4 rounded-lg border border-border px-4 py-3">
        <div>
          <p className="flex items-center gap-2 text-sm font-medium">
            <Lock className="size-4 text-muted-foreground" />
            Confirmations et rappels de rendez-vous
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            E-mails de confirmation, modification et rappels 24 h / 1 h avant vos rendez-vous.
          </p>
        </div>
        <Switch
          checked={bookingEnabled}
          onCheckedChange={setBookingEnabled}
          ariaLabel="Activer les e-mails de rendez-vous"
        />
      </div>

      <div className="flex items-center justify-between gap-4 rounded-lg border border-border px-4 py-3">
        <div>
          <p className="flex items-center gap-2 text-sm font-medium">
            <CircleCheck className="size-4 text-muted-foreground" />
            Mises à jour de mes candidatures
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            E-mails à chaque évolution du statut : présélection, entretien, décision.
          </p>
        </div>
        <Switch
          checked={applicationEnabled}
          onCheckedChange={setApplicationEnabled}
          ariaLabel="Activer les e-mails de candidature"
        />
      </div>

      <Alert state={state} />
      <div className="flex justify-end">
        <FormButton pendingLabel="Enregistrement…" className="gap-2">
          <Send className="size-4" />
          Enregistrer mes préférences
        </FormButton>
      </div>
    </form>
  )
}
