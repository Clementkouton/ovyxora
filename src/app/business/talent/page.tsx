import { redirect } from "next/navigation"
import { UsersRound } from "lucide-react"
import { getActiveWorkspace } from "@/lib/workspace-context"
import { requireBusinessMembership } from "@/lib/session"
import { ModulePlaceholder } from "@/components/business/module-placeholder"

export const metadata = { title: "Talent AI" }

/** OVYXORA — Talent AI (interface complète au LOT 4). Accès : RH/Admin/Owner. */
export default async function TalentPage() {
  const workspace = await getActiveWorkspace({ redirectTo: "/business/talent" })
  if (!workspace.organization.activeModules.includes("TALENT_AI")) {
    redirect("/business/dashboard")
  }
  const guard = await requireBusinessMembership(workspace.organization.id, {
    module: "TALENT_AI",
    permission: ["hr_read", "hr_write"],
  })
  if (!guard.ok) {
    redirect("/business/dashboard")
  }

  return (
    <ModulePlaceholder
      icon={UsersRound}
      title="Talent AI"
      tagline="Recrutement augmenté par l'intelligence artificielle"
      lot="Interface complète au LOT 4"
      bulletPoints={[
        "Création et publication d'offres d'emploi (brouillon, publication, clôture)",
        "Réception des candidatures avec extraction automatique du CV en PDF",
        "Scoring IA de chaque candidature sur 100 points, forces et points de vigilance",
        "Pipeline visuel : Nouvelle → Présélection → Entretien → Offre → Recrutement",
        "E-mails automatiques aux candidats à chaque changement de statut",
      ]}
    />
  )
}
