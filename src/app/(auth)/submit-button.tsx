"use client"

import { useFormStatus } from "react-dom"
import { LoaderCircle } from "lucide-react"
import { Button } from "@/components/ui/button"
import type { ComponentProps } from "react"

/**
 * OVYXORA — Bouton de soumission universel des formulaires d'authentification
 * avec état de chargement automatique (React useFormStatus).
 */

type SubmitButtonProps = ComponentProps<typeof Button> & {
  pendingLabel?: string
}

export function SubmitButton({ children, pendingLabel, className, ...props }: SubmitButtonProps) {
  const { pending } = useFormStatus()

  return (
    <Button
      type="submit"
      disabled={pending}
      className={`h-10 w-full rounded-xl text-sm font-semibold shadow-lg shadow-blue-950/20 transition-all ${className ?? ""}`}
      {...props}
    >
      {pending ? (
        <span className="flex items-center gap-2">
          <LoaderCircle className="size-4 animate-spin" />
          {pendingLabel ?? "Traitement en cours…"}
        </span>
      ) : (
        children
      )}
    </Button>
  )
}
