"use client"

import { useActionState } from "react"
import { TriangleAlert } from "lucide-react"
import { cancelConnectBookingAction } from "@/lib/actions/connect"
import { INITIAL_AUTH_STATE } from "@/lib/actions/types"
import { FormButton } from "@/components/ui/form-button"

/**
 * OVYXORA — Annulation d'un rendez-vous par le client Connect (Étape 6).
 * La règle d'éligibilité (statut + délai de 2 h) est calculée côté serveur ;
 * ce bouton n'est affiché que si l'annulation est autorisée.
 */
export function BookingCancelButton({ bookingId }: { bookingId: string }) {
  const [state, formAction] = useActionState(cancelConnectBookingAction, INITIAL_AUTH_STATE)

  return (
    <form action={formAction} className="flex flex-col items-end gap-2">
      <input type="hidden" name="bookingId" value={bookingId} />
      {state.error ? (
        <p role="alert" className="max-w-64 text-right text-xs font-medium text-destructive">
          <TriangleAlert className="mr-1 inline size-3.5" />
          {state.error}
        </p>
      ) : null}
      {state.success ? (
        <p role="status" className="max-w-64 text-right text-xs font-medium text-emerald-700 dark:text-emerald-400">
          {state.success}
        </p>
      ) : null}
      <FormButton
        variant="outline"
        pendingLabel="Annulation…"
        className="border-red-200 text-red-600 hover:bg-red-50 dark:border-red-500/30 dark:text-red-400 dark:hover:bg-red-500/10"
      >
        Annuler ce rendez-vous
      </FormButton>
    </form>
  )
}
