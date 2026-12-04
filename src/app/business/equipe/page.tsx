import { redirect } from "next/navigation"
import { Users } from "lucide-react"
import { getActiveWorkspace } from "@/lib/workspace-context"
import { requireBusinessMembership } from "@/lib/session"
import { ModulePlaceholder } from "@/components/business/module-placeholder"

export const metadata = { title: "Équipe" }

/** OVYXORA — Équipe & invitations (interface complète au LOT 3). Accès : manage_team. */
export default async function EquipePage() {
  const workspace = await getActiveWorkspace({ redirectTo: "/business/equipe" })
  const guard = await requireBusinessMembership(workspace.organization.id, {
    permission: "manage_team",
  })
  if (!guard.ok) {
    redirect("/business/dashboard")
  }

  return (
    <ModulePlaceholder
      icon={Users}
      title="Équipe"
      tagline="Invitations, rôles et permissions de vos collaborateurs"
      lot="Interface complète au LOT 3"
      bulletPoints={[
        "Invitation par e-mail avec choix du rôle et envoi automatique du lien",
        "Attribution des 8 rôles OVYXORA (Propriétaire, Admin, RH, Finance…)",
        "Permissions par rôle appliquées strictement dans tous les modules",
        "Révocation d'accès et désactivation sans perte d'historique",
        "Journal d'audit des actions sensibles de chaque membre",
      ]}
    />
  )
}
