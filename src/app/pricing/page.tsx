import Link from "next/link"
import type { Metadata } from "next"
import { IconArrowRight, IconCoins } from "@tabler/icons-react"
import { Footer } from "@/components/marketing/footer"
import { Navbar } from "@/components/marketing/navbar"
import { PricingContent } from "./pricing-content"

/**
 * OVYXORA — Page Tarifs détaillée.
 * Bascule mensuel / annuel (-20 %) et sélecteur de devise (FCFA / EUR / USD),
 * 3 formules et tableau comparatif complet organisé en 6 catégories :
 * Socle & Sécurité, Talent AI, CashFlow AI, BooklyPro, OVYXORA AI et
 * OVYXORA Connect.
 */
export const metadata: Metadata = {
  title: "Tarifs",
  description:
    "Comparez les formules OVYXORA : Starter gratuit, Business Pro et Entreprise. Tableau comparatif détaillé sur le socle, Talent AI, CashFlow AI, BooklyPro, OVYXORA AI et OVYXORA Connect.",
}

export default function PricingPage() {
  return (
    <div className="min-h-screen bg-white text-[#172554] antialiased">
      <Navbar />

      <main className="pt-28">
        {/* Hero */}
        <section className="mx-auto max-w-6xl px-4 pb-12 pt-12 text-center sm:px-6">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#172554]/[0.06] px-3.5 py-1.5 text-xs font-bold uppercase tracking-wide text-[#172554]">
            <IconCoins className="h-3.5 w-3.5 text-[#F59E0B]" stroke={2} />
            Tarifs & formules
          </span>
          <h1 className="mx-auto mt-5 max-w-3xl text-3xl font-bold tracking-tight sm:text-4xl lg:text-[2.75rem] lg:leading-tight">
            Une tarification{" "}
            <span className="text-[#F59E0B]">modulaire</span>, sans surprise
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-slate-600 sm:text-lg">
            Commencez gratuitement, activez les modules dont vous avez besoin
            et basculez de devise quand votre activité change de cap. Le
            comparatif complet est en bas de page.
          </p>
        </section>

        {/* Contenu interactif : contrôles, plans, comparatif */}
        <section className="mx-auto max-w-6xl px-4 pb-16 sm:px-6">
          <PricingContent />
        </section>

        {/* CTA final */}
        <section className="mx-auto max-w-6xl px-4 pb-20 sm:px-6">
          <div className="rounded-3xl bg-[#172554] px-6 py-12 text-center shadow-2xl shadow-slate-900/20 sm:px-12">
            <h2 className="text-2xl font-bold text-white sm:text-3xl">
              Un doute sur la formule adaptée à votre organisation ?
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-slate-300 sm:text-base">
              Notre équipe vous aide à choisir — et la migration entre plans
              prend moins de 5 minutes, sans perte de données.
            </p>
            <div className="mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link
                href="/contact"
                className="flex w-full items-center justify-center gap-2 rounded-full bg-[#F59E0B] px-8 py-3.5 text-sm font-bold text-white shadow-lg shadow-amber-500/30 transition-all hover:-translate-y-0.5 hover:bg-[#fbbf24] sm:w-auto"
              >
                Parler à l&apos;équipe
                <IconArrowRight className="h-4 w-4" stroke={2} />
              </Link>
              <Link
                href="/register"
                className="flex w-full items-center justify-center gap-2 rounded-full border border-white/20 bg-white/[0.06] px-8 py-3.5 text-sm font-bold text-white transition-all hover:-translate-y-0.5 hover:bg-white/10 sm:w-auto"
              >
                Tester gratuitement
              </Link>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  )
}
