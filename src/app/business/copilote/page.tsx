import { redirect } from "next/navigation"
import { MessageCircle } from "lucide-react"
import { getActiveWorkspace } from "@/lib/workspace-context"
import { requireBusinessMembership } from "@/lib/session"
import { ModulePlaceholder } from "@/components/business/module-placeholder"

export const metadata = { title: "Copilote OVYXORA AI" }

/** OVYXORA — Copilote OVYXORA AI (interface complète au LOT 6). Accès : tout membre actif. */
export default async function CopilotePage() {
  const workspace = await getActiveWorkspace({ redirectTo: "/business/copilote" })
  if (!workspace.organization.activeModules.includes("OVYXORA_AI")) {
    redirect("/business/dashboard")
  }
  const guard = await requireBusinessMembership(workspace.organization.id, {
    module: "OVYXORA_AI",
  })
  if (!guard.ok) {
    redirect("/business/dashboard")
  }

  return (
    <ModulePlaceholder
      icon={MessageCircle}
      title="Copilote OVYXORA AI"
      tagline="Un assistant qui connaît vos données, dans les limites de votre rôle"
      lot="Interface complète au LOT 6"
      bulletPoints={[
        "Chat sécurisé : le copilote ne consulte que les données que votre rôle autorise",
        "Questions RH : candidatures à présélectionner, offres à relancer",
        "Questions finance : impayés prioritaires, trésorerie à venir",
        "Questions planning : créneaux libres, rendez-vous du jour",
        "Prompts rapides pré-configurés selon votre fonction",
      ]}
    />
  )
}
