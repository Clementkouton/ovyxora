import { redirect } from "next/navigation"
import { prisma } from "@/lib/prisma"
import { requireUser } from "@/lib/session"
import { OnboardingWizard } from "@/app/onboarding/onboarding-wizard"

/**
 * OVYXORA — Tunnel d'onboarding en 3 étapes.
 * Réservé aux comptes Business vérifiés sans organisation existante
 * (le middleware garantit déjà la session BUSINESS_USER).
 */

export const metadata = { title: "Créer votre organisation" }

export default async function OnboardingPage() {
  const user = await requireUser("/onboarding")

  if (!user.emailVerified) {
    redirect(`/verify-email?email=${encodeURIComponent(user.email)}`)
  }

  const membershipCount = await prisma.organizationMember.count({
    where: { userId: user.id, isActive: true },
  })
  if (membershipCount > 0) {
    redirect("/business/dashboard")
  }

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <header className="border-b bg-white px-6 py-4 dark:bg-[#1e293b]">
        <div className="mx-auto flex w-full max-w-3xl items-center gap-2">
          <span className="flex size-8 items-center justify-center rounded-lg bg-amber-500 text-sm font-extrabold text-[#0f172a]">
            O
          </span>
          <span className="text-base font-extrabold tracking-widest">
            OVY<span className="text-amber-500">XORA</span>
          </span>
          <span className="ml-auto text-xs text-muted-foreground">Bienvenue, {user.name}</span>
        </div>
      </header>
      <main className="flex flex-1 items-start justify-center px-4 py-10 sm:items-center">
        <OnboardingWizard ownerName={user.name} />
      </main>
    </div>
  )
}
