"use client"

import { useActionState, useState, useTransition } from "react"
import { LoaderCircle, MailCheck } from "lucide-react"
import { resendOtpAction, verifyOtpAction } from "@/lib/actions/auth"
import { INITIAL_AUTH_STATE } from "@/lib/actions/types"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { SubmitButton } from "@/app/(auth)/submit-button"

/**
 * OVYXORA — Formulaire de vérification OTP + renvoi de code.
 * Six champs isolés pour une saisie fluide (collage et navigation automatiques).
 */

interface VerifyOtpFormProps {
  email: string
}

function maskEmail(email: string): string {
  const [localPart = "", domain = ""] = email.split("@")
  if (localPart.length <= 2) return `${localPart}@${domain}`
  return `${localPart.slice(0, 2)}${"*".repeat(Math.min(4, localPart.length - 2))}@${domain}`
}

export function VerifyOtpForm({ email }: VerifyOtpFormProps) {
  const [state, formAction] = useActionState(verifyOtpAction, INITIAL_AUTH_STATE)
  const [digits, setDigits] = useState<string[]>(Array<string>(6).fill(""))
  const [resendState, setResendState] = useState<{ error?: string; success?: string }>({})
  const [resending, startResend] = useTransition()

  function setDigit(index: number, value: string) {
    const cleaned = value.replace(/\D/g, "")
    setDigits((previous) => {
      const next = [...previous]
      if (cleaned.length > 1) {
        // Collage d'un code complet à 6 chiffres.
        const merged = (next.slice(0, index).join("") + cleaned).slice(0, 6).padEnd(6, " ").split("")
        return merged.map((char) => (/\d/.test(char) ? char : ""))
      }
      next[index] = cleaned.slice(-1)
      return next
    })
    if (cleaned.length === 1 && index < 5) {
      const nextField = document.getElementById(`otp-${index + 1}`)
      nextField?.focus()
    }
  }

  function handleKeyDown(index: number, key: string) {
    if (key === "Backspace" && !digits[index] && index > 0) {
      document.getElementById(`otp-${index - 1}`)?.focus()
    }
  }

  function handleResend() {
    startResend(async () => {
      const result = await resendOtpAction(email)
      setResendState(result)
    })
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="text-center">
        <span className="mx-auto mb-3 flex size-12 items-center justify-center rounded-2xl bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400">
          <MailCheck className="size-6" />
        </span>
        <h1 className="text-xl font-bold sm:text-2xl">Vérifiez votre adresse e-mail</h1>
        <p className="mt-1.5 text-sm text-muted-foreground">
          Saisissez le code à 6 chiffres envoyé à <strong className="text-foreground">{maskEmail(email)}</strong>.
          Le code est valable 15 minutes.
        </p>
      </div>

      <form action={formAction} className="flex flex-col gap-5">
        <input type="hidden" name="email" value={email} />
        <input type="hidden" name="code" value={digits.join("")} />

        <div className="flex justify-center gap-2">
          {digits.map((digit, index) => (
            <Input
              key={index}
              id={`otp-${index}`}
              name={`otp-${index}`}
              inputMode="numeric"
              autoComplete={index === 0 ? "one-time-code" : "off"}
              maxLength={6}
              value={digit}
              onChange={(event) => setDigit(index, event.target.value)}
              onKeyDown={(event) => handleKeyDown(index, event.key)}
              aria-label={`Chiffre ${index + 1} du code`}
              className="h-12 w-11 rounded-xl text-center text-lg font-bold"
            />
          ))}
        </div>

        {state.error ? (
          <p role="alert" className="rounded-lg bg-destructive/10 px-3.5 py-2.5 text-sm font-medium text-destructive">
            {state.error}
          </p>
        ) : null}
        {resendState.error ? (
          <p role="alert" className="rounded-lg bg-destructive/10 px-3.5 py-2.5 text-sm font-medium text-destructive">
            {resendState.error}
          </p>
        ) : null}
        {resendState.success ? (
          <p role="status" className="rounded-lg bg-emerald-500/10 px-3.5 py-2.5 text-sm font-medium text-emerald-700 dark:text-emerald-400">
            {resendState.success}
          </p>
        ) : null}

        <SubmitButton pendingLabel="Vérification en cours…">Activer mon compte</SubmitButton>
      </form>

      <p className="text-center text-sm text-muted-foreground">
        Vous n&apos;avez rien reçu ?{" "}
        {resending ? (
          <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
            <LoaderCircle className="size-3.5 animate-spin" /> Envoi en cours…
          </span>
        ) : (
          <button
            type="button"
            onClick={handleResend}
            className="font-semibold text-primary underline-offset-4 hover:underline"
          >
            Renvoyer un nouveau code
          </button>
        )}
      </p>
    </div>
  )
}
