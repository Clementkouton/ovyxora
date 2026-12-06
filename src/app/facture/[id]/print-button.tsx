"use client"

import { Printer } from "lucide-react"

/**
 * OVYXORA — Bouton d'impression du document public (devis / facture).
 * Le navigateur génère le PDF via « Enregistrer au format PDF ».
 */
export function PrintButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#172554] px-3.5 text-sm font-semibold text-white transition-colors hover:bg-[#1e2f6e] dark:bg-[#172554] dark:hover:bg-[#24357a]"
    >
      <Printer className="size-4" />
      Imprimer / PDF
    </button>
  )
}
