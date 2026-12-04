import Link from "next/link"
import { VerifyOtpForm } from "@/app/(auth)/verify-email/verify-otp-form"

/**
 * OVYXORA — Vérification de l'adresse e-mail par code OTP à 6 chiffres.
 * La page reçoit l'e-mail en paramètre d'URL (jamais de données sensibles).
 */

interface VerifyEmailPageProps {
  searchParams: Promise<{ email?: string | string[] }>
}

export default async function VerifyEmailPage({ searchParams }: VerifyEmailPageProps) {
  const params = await searchParams
  const rawEmail = typeof params.email === "string" ? params.email : ""

  if (!rawEmail) {
    return (
      <div className="flex flex-col gap-5 text-center">
        <h1 className="text-xl font-bold sm:text-2xl">Lien de vérification incomplet</h1>
        <p className="text-sm text-muted-foreground">
          Cette page doit être ouverte depuis votre inscription. Connectez-vous pour que nous
          renvoyions automatiquement un nouveau code de vérification.
        </p>
        <Link
          href="/login"
          className="mx-auto rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90"
        >
          Aller à la connexion
        </Link>
      </div>
    )
  }

  return <VerifyOtpForm email={rawEmail} />
}
