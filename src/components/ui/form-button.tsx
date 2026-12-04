"use client"

import { useFormStatus } from "react-dom"
import { LoaderCircle } from "lucide-react"
import { Button } from "@/components/ui/button"
import type { ComponentProps } from "react"

/**
 * OVYXORA — Bouton de soumission compact des formulaires métier (dialogs,
 * filtres, actions inline) avec état de chargement automatique.
 */

type FormButtonProps = ComponentProps<typeof Button> & {
  pendingLabel?: string
}

export function FormButton({ children, pendingLabel, className, ...props }: FormButtonProps) {
  const { pending } = useFormStatus()

  return (
    <Button type="submit" disabled={pending} className={className} {...props}>
      {pending ? (
        <span className="flex items-center gap-2">
          <LoaderCircle className="size-3.5 animate-spin" />
          {pendingLabel ?? "Traitement…"}
        </span>
      ) : (
        children
      )}
    </Button>
  )
}
