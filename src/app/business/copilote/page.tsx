import { getActiveWorkspace } from "@/lib/workspace-context"
import { requireBusinessMembership } from "@/lib/session"
import { COPILOT_QUICK_PROMPTS } from "@/lib/ai/engine"
import { CopilotChat } from "@/app/business/copilote/copilote-client"

/**
 * ===========================================================================
 * OVYXORA — Page Copilote OVYXORA AI (LOT 6b)
 * ---------------------------------------------------------------------------
 * Assistant conversationnel RBAC : chaque réponse est construite à partir des
 * seules données autorisées par le rôle du membre connecté.
 * ===========================================================================
 */

export const metadata = { title: "Copilote OVYXORA AI" }

export default async function CopilotePage() {
  const workspace = await getActiveWorkspace({ redirectTo: "/business/copilote" })
  const guard = await requireBusinessMembership(workspace.organization.id, {
    module: "OVYXORA_AI",
  })

  const prompts = COPILOT_QUICK_PROMPTS[guard.membership.role] ?? []

  return (
    <CopilotChat
      organizationId={workspace.organization.id}
      organizationName={workspace.organization.name}
      roleLabel={guard.membership.role}
      userName={guard.user.name}
      quickPrompts={prompts}
    />
  )
}
