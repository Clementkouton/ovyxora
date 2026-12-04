import Link from "next/link"
import { ResetPasswordForm } from "@/app/(auth)/reset-password/reset-password-form"

/**
 * OVYXORA — Choix du nouveau mot de passe à partir du jeton reçu par e-mail.
 */

interface ResetPasswordPageProps {
  searchParams: Promise<{ token?: string | string[] }>
}

export default async function ResetPasswordPage({ searchParams }: ResetPasswordPageProps) {
  const params = await searchParams
  const token = typeof params.token === "string" ? params.token : ""

  if (!token) {
    return (
      <div className="flex flex-col gap-5 text-center">
        <h1 className="text-xl font-bold sm:text-2xl">Lien invalide ou expiré</h1>
        <p className="text-sm text-muted-foreground">
          Ce lien de réinitialisation est incomplet ou n&apos;est plus valable (durée de vie : une heure).
          Demandez un nouvel e-mail de réinitialisation pour continuer.
        </p>
        <Link
          href="/forgot-password"
          className="mx-auto rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90"
        >
          Demander un nouveau lien
        </Link>
      </div>
    )
  }

  return <ResetPasswordForm token={token} />
}
