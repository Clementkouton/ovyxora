import { LandingFaq } from "@/components/landing/landing-faq"
import { LandingEspaces } from "@/components/landing/landing-espaces"
import { LandingFooter } from "@/components/landing/landing-footer"
import { LandingHero } from "@/components/landing/landing-hero"
import { LandingModules } from "@/components/landing/landing-modules"
import { LandingPricing } from "@/components/landing/landing-pricing"
import { LandingSteps } from "@/components/landing/landing-steps"
import { LandingTrust } from "@/components/landing/landing-trust"
import { Navbar } from "@/components/marketing/navbar"

/**
 * OVYXORA — Landing Page SaaS haute conversion (style Saazio / Shadcn SaaS).
 *
 * 9 sections complètes :
 *   1. Navigation principale publique          (components/marketing/navbar.tsx)
 *   2. Hero + Dashboard interactif 4 onglets   (components/landing/landing-hero.tsx)
 *   3. Confiance & secteurs cibles             (components/landing/landing-trust.tsx)
 *   4. Deux Espaces Connectés Business/Connect (components/landing/landing-espaces.tsx)
 *   5. Bento grid des 4 modules + widgets      (components/landing/landing-modules.tsx)
 *   6. Comment ça marche — 3 étapes            (components/landing/landing-steps.tsx)
 *   7. Tarification modulaire multi-devises    (components/landing/landing-pricing.tsx)
 *   8. FAQ en accordéon animé                  (components/landing/landing-faq.tsx)
 *   9. CTA final + Footer                      (components/landing/landing-footer.tsx)
 */
export default function HomePage() {
  return (
    <div className="min-h-screen w-full max-w-full overflow-x-hidden bg-white text-[#172554] antialiased">
      {/* 1 — Navigation principale publique */}
      <Navbar />

      {/* Verrou anti-débordement horizontal : aucune section ne peut pousser la largeur de la page. */}
      <main className="w-full max-w-full overflow-x-hidden">
        {/* 2 — Hero + mockup Dashboard interactif */}
        <LandingHero />

        {/* 3 — Bandeau de confiance & secteurs */}
        <LandingTrust />

        {/* 4 — Deux Espaces Connectés */}
        <LandingEspaces />

        {/* 5 — Bento grid : Talent AI, CashFlow AI, BooklyPro, OVYXORA AI */}
        <LandingModules />

        {/* 6 — Comment ça marche (3 étapes) */}
        <LandingSteps />

        {/* 7 — Tarifs modulaires */}
        <LandingPricing />

        {/* 8 — FAQ */}
        <LandingFaq />
      </main>

      {/* 9 — CTA final + Footer */}
      <LandingFooter />
    </div>
  )
}
