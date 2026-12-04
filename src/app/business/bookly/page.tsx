import { redirect } from "next/navigation"
import { CalendarCheck } from "lucide-react"
import { getActiveWorkspace } from "@/lib/workspace-context"
import { requireBusinessMembership } from "@/lib/session"
import { ModulePlaceholder } from "@/components/business/module-placeholder"

export const metadata = { title: "BooklyPro" }

/** OVYXORA — BooklyPro (interface complète au LOT 6). Accès : tous les rôles actifs. */
export default async function BooklyPage() {
  const workspace = await getActiveWorkspace({ redirectTo: "/business/bookly" })
  if (!workspace.organization.activeModules.includes("BOOKLY_PRO")) {
    redirect("/business/dashboard")
  }
  const guard = await requireBusinessMembership(workspace.organization.id, {
    module: "BOOKLY_PRO",
    permission: "booking_manage_own",
  })
  if (!guard.ok) {
    redirect("/business/dashboard")
  }

  return (
    <ModulePlaceholder
      icon={CalendarCheck}
      title="BooklyPro"
      tagline="Prestations, planning d'équipe et réservation en ligne"
      lot="Interface complète au LOT 6"
      bulletPoints={[
        "Catalogue de prestations : durée, tarif, prestataires assignés",
        "Calendrier centralisé avec validation des demandes de réservation",
        "Page publique de réservation 24h/24 basée sur vos horaires réels",
        "Pont automatique vers CashFlow AI : facture générée à la confirmation",
        "Rappels clients automatiques 24 h puis 1 h avant le rendez-vous",
      ]}
    />
  )
}
