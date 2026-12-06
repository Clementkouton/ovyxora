import { RegisterForm } from "@/app/(auth)/register/register-form"
import { getInvitationPreview } from "@/lib/actions/team"
import type { InvitationProps } from "@/lib/actions/types"

/**
 * OVYXORA — Création de compte.
 * Paramètre d'URL `?invite=<jeton>` : l'invitation est vérifiée côté serveur
 * (valide, non acceptée, non expirée) puis le formulaire est pré-rempli et
 * verrouillé sur l'e-mail invité.
 */

interface RegisterPageProps {
  searchParams: Promise<{ invite?: string | string[] }>
}

export default async function RegisterPage({ searchParams }: RegisterPageProps) {
  const params = await searchParams
  const rawToken = typeof params.invite === "string" ? params.invite : ""

  let invite: InvitationProps | null = null
  if (rawToken) {
    try {
      const preview = await getInvitationPreview(rawToken)
      if (preview) {
        invite = {
          token: preview.token,
          organizationName: preview.organizationName,
          roleLabel: preview.roleLabel,
          email: preview.email,
        }
      }
    } catch {
      invite = null
    }
  }

  return <RegisterForm invite={invite} />
}
