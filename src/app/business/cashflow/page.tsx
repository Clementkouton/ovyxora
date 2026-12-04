import { redirect } from "next/navigation"
import { Receipt } from "lucide-react"
import { getActiveWorkspace } from "@/lib/workspace-context"
import { requireBusinessMembership } from "@/lib/session"
import { ModulePlaceholder } from "@/components/business/module-placeholder"

export const metadata = { title: "CashFlow AI" }

/** OVYXORA — CashFlow AI (interface complète au LOT 5). Accès : Finance/Admin/Owner. */
export default async function CashflowPage() {
  const workspace = await getActiveWorkspace({ redirectTo: "/business/cashflow" })
  if (!workspace.organization.activeModules.includes("CASHFLOW_AI")) {
    redirect("/business/dashboard")
  }
  const guard = await requireBusinessMembership(workspace.organization.id, {
    module: "CASHFLOW_AI",
    permission: ["finance_read", "finance_write"],
  })
  if (!guard.ok) {
    redirect("/business/dashboard")
  }

  return (
    <ModulePlaceholder
      icon={Receipt}
      title="CashFlow AI"
      tagline="Facturation, dépenses et trésorerie intelligentes"
      lot="Interface complète au LOT 5"
      bulletPoints={[
        "Base clients et prospects avec coordonnées complètes",
        "Devis et factures numérotés automatiquement (DEV-2026-0001 / FAC-2026-0001)",
        "Export PDF aux couleurs de la charte et envoi par e-mail au client",
        "Suivi des paiements : espèces, virement, carte, Mobile Money",
        "Relances d'impayés rédigées par l'IA (ton courtois ou ferme)",
        "Prévision de trésorerie à 30, 60 et 90 jours",
      ]}
    />
  )
}
