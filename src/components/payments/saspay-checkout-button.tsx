"use client"

import { useState } from "react"
import { IconBrandCashapp, IconLoader2 } from "@tabler/icons-react"

/**
 * ===========================================================================
 * OVYXORA — Bouton de paiement SasPay (Mobile Money / Cartes)
 * ---------------------------------------------------------------------------
 * Ne transmet JAMAIS de montant : le serveur recalcule le prix exact à partir
 * du purpose + identifiant (plan, module, facture, réservation) et renvoie
 * l'URL de checkout SasPay vers laquelle le navigateur est redirigé.
 * ===========================================================================
 */

export interface SaspayCheckoutPayload {
  purpose: "SUBSCRIPTION" | "MODULE_ACTIVATION" | "INVOICE_PAYMENT" | "BOOKING_PAYMENT"
  organizationId?: string
  plan?: "PRO" | "ENTERPRISE"
  billingPeriod?: "MONTHLY" | "ANNUAL"
  module?: "TALENT_AI" | "CASHFLOW_AI" | "BOOKLY_PRO" | "OVYXORA_AI"
  invoiceId?: string
  invoiceToken?: string
  bookingId?: string
  clientEmail?: string
}

interface SaspayCheckoutButtonProps {
  payload: SaspayCheckoutPayload
  label?: string
  className?: string
  /** Rediriger vers /register si non authentifié (pages marketing publiques). */
  redirectToRegisterWhenAnonymous?: boolean
  /** Variante compacte (boutons d'action dans les cartes). */
  compact?: boolean
}

export function SaspayCheckoutButton({
  payload,
  label = "Payer avec SasPay",
  className,
  redirectToRegisterWhenAnonymous = false,
  compact = false,
}: SaspayCheckoutButtonProps) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function startCheckout() {
    if (pending) return
    setPending(true)
    setError(null)
    try {
      const response = await fetch("/api/payments/saspay/initialize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      const data = (await response.json().catch(() => null)) as {
        ok?: boolean
        checkoutUrl?: string
        error?: string
      } | null

      if (response.status === 401 && redirectToRegisterWhenAnonymous) {
        window.location.href = "/register"
        return
      }
      if (response.ok && data?.checkoutUrl) {
        window.location.href = data.checkoutUrl
        return
      }
      setError(data?.error ?? "Le paiement n'a pas pu démarrer. Réessayez.")
    } catch {
      setError("Connexion impossible. Vérifiez votre réseau et réessayez.")
    } finally {
      setPending(false)
    }
  }

  return (
    <div className={className}>
      <button
        type="button"
        onClick={startCheckout}
        disabled={pending}
        className={
          compact
            ? "flex items-center gap-1.5 rounded-full bg-[#F59E0B] px-3 py-1.5 text-xs font-bold text-white shadow-sm transition-all hover:bg-[#d97706] disabled:cursor-not-allowed disabled:opacity-70"
            : "flex w-full items-center justify-center gap-2 rounded-full bg-[#F59E0B] px-6 py-3 text-sm font-bold text-white shadow-lg shadow-amber-500/25 transition-all hover:-translate-y-0.5 hover:bg-[#d97706] disabled:cursor-not-allowed disabled:opacity-70"
        }
      >
        {pending ? (
          <IconLoader2 className="size-4 animate-spin" stroke={2} />
        ) : (
          <IconBrandCashapp className="size-4" stroke={2} />
        )}
        {pending ? "Connexion à SasPay…" : label}
      </button>
      {error ? (
        <p role="alert" className="mt-2 text-center text-xs font-medium text-red-600">
          {error}
        </p>
      ) : null}
    </div>
  )
}
