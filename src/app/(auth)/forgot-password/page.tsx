"use client"

import { useActionState } from "react"
import { forgotPasswordAction } from "@/lib/actions/auth"
import { INITIAL_AUTH_STATE } from "@/lib/actions/types"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { SubmitButton } from "@/app/(auth)/submit-button"

/**
 * OVYXORA — Demande de réinitialisation de mot de passe.
 * La réponse ne révèle jamais si le compte existe (protection contre l'énumération).
 */

export default function ForgotPasswordPage() {
  const [state, formAction] = useActionState(forgotPasswordAction, INITIAL_AUTH_STATE)

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-xl font-bold sm:text-2xl">Mot de passe oublié</h1>
        <p className="mt-1.5 text-sm text-muted-foreground">
          Indiquez votre adresse e-mail : nous vous enverrons un lien sécurisé valable une heure.
        </p>
      </div>

      <form action={formAction} className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="email">Adresse e-mail</Label>
          <Input id="email" name="email" type="email" required placeholder="vous@entreprise.com" autoComplete="email" />
        </div>

        {state.error ? (
          <p role="alert" className="rounded-lg bg-destructive/10 px-3.5 py-2.5 text-sm font-medium text-destructive">
            {state.error}
          </p>
        ) : null}
        {state.success ? (
          <p role="status" className="rounded-lg bg-emerald-500/10 px-3.5 py-2.5 text-sm font-medium text-emerald-700 dark:text-emerald-400">
            {state.success}
          </p>
        ) : null}

        <SubmitButton pendingLabel="Envoi du lien…">Envoyer le lien de réinitialisation</SubmitButton>
      </form>

      <p className="text-center text-sm text-muted-foreground">
        Mot de passe retrouvé ?{" "}
        <a href="/login" className="font-semibold text-primary underline-offset-4 hover:underline">
          Retour à la connexion
        </a>
      </p>
    </div>
  )
}
