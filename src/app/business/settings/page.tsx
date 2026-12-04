import { redirect } from "next/navigation"
import { Settings } from "lucide-react"
import { getActiveWorkspace } from "@/lib/workspace-context"
import { requireBusinessMembership } from "@/lib/session"
import { ModulePlaceholder } from "@/components/business/module-placeholder"

export const metadata = { title: "Paramètres" }

/** OVYXORA — Paramètres de l'organisation (interface complète au LOT 3). Accès : manage_org. */
export default async function SettingsPage() {
  const workspace = await getActiveWorkspace({ redirectTo: "/business/settings" })
  const guard = await requireBusinessMembership(workspace.organization.id, {
    permission: "manage_org",
  })
  if (!guard.ok) {
    redirect("/business/dashboard")
  }

  return (
    <ModulePlaceholder
      icon={Settings}
      title="Paramètres"
      tagline="Identité, modules, horaires et visibilité publique"
      lot="Interface complète au LOT 3"
      bulletPoints={[
        "Identité : nom, description, secteur, ville, pays, logo",
        "Devise de facturation : FCFA, Euro ou Dollar US",
        "Activation / désactivation à chaud des quatre modules",
        "Horaires d'ouverture hebdomadaires utilisés par BooklyPro",
        "Visibilité publique de votre page et de la réservation en ligne",
      ]}
    />
  )
}
