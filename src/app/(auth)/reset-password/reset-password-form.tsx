"use client"

import { useActionState, useState } from "react"
import Link from "next/link"
import { Eye, EyeOff } from "lucide-react"
import { resetPasswordAction } from "@/lib/actions/auth"
import { INITIAL_AUTH_STATE } from "@/lib/actions/types"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { SubmitButton } from "@/app/(auth)/submit-button"

/**
 * OVYXORA — Formulaire du nouveau mot de passe (jeton valide une heure).
 */

interface ResetPasswordFormProps {
  token: string
}

export function ResetPasswordForm({ token }: ResetPasswordFormProps) {
  const [state, formAction] = useActionState(resetPasswordAction, INITIAL_AUTH_STATE)
  const [showPassword, setShowPassword] = useState(false)

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-xl font-bold sm:text-2xl">Nouveau mot de passe</h1>
        <p className="mt-1.5 text-sm text-muted-foreground">
          Choisissez un mot de passe solide : au moins 8 caractères, avec une lettre et un chiffre.
        </p>
      </div>

      {state.success ? (
        <div className="flex flex-col gap-4">
          <p role="status" className="rounded-lg bg-emerald-500/10 px-3.5 py-2.5 text-sm font-medium text-emerald-700 dark:text-emerald-400">
            {state.success}
          </p>
          <Link
            href="/login"
            className="mx-auto rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90"
          >
            Se connecter maintenant
          </Link>
        </div>
      ) : (
        <form action={formAction} className="flex flex-col gap-4">
          <input type="hidden" name="token" value={token} />

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="password">Nouveau mot de passe</Label>
            <div className="relative">
              <Input
                id="password"
                name="password"
                type={showPassword ? "text" : "password"}
                required
                minLength={8}
                placeholder="8 caractères minimum, 1 lettre et 1 chiffre"
                autoComplete="new-password"
                className="pr-10"
              />
              <button
                type="button"
                onClick={() => setShowPassword((value) => !value)}
                aria-label={showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground transition-colors hover:text-foreground"
              >
                {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>
          </div>

          {state.error ? (
            <p role="alert" className="rounded-lg bg-destructive/10 px-3.5 py-2.5 text-sm font-medium text-destructive">
              {state.error}
            </p>
          ) : null}

          <SubmitButton pendingLabel="Enregistrement…">Enregistrer le nouveau mot de passe</SubmitButton>
        </form>
      )}
    </div>
  )
}
