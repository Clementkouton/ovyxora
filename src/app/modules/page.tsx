import Link from "next/link"
import type { Metadata } from "next"
import { IconArrowRight, IconCheck, IconRocket } from "@tabler/icons-react"
import { Footer } from "@/components/marketing/footer"
import { Navbar } from "@/components/marketing/navbar"
import { OVYXORA_MODULES } from "@/lib/modules"

/**
 * OVYXORA — Index des modules.
 * Vue d'ensemble des 4 modules de la suite : carte détaillée par module
 * (accroche, description, rôles métiers, points forts) avec liens vers les
 * pages dédiées.
 */
export const metadata: Metadata = {
  title: "Les modules",
  description:
    "Découvrez les 4 modules d'OVYXORA : Talent AI (recrutement), CashFlow AI (facturation), BooklyPro (réservations) et OVYXORA AI (copilote intelligent).",
}

const POINTS_FORTS: Record<string, string[]> = {
  "talent-ai": [
    "Scoring IA des CV 0–100",
    "Pipeline Kanban automatisé",
    "Invitations d'entretien par Gmail",
  ],
  "cashflow-ai": [
    "Factures & devis multi-devises",
    "Relances de paiement rédigées par l'IA",
    "Prévisions de trésorerie 30 / 60 / 90 j",
  ],
  booklypro: [
    "Réservations en ligne 24 h/24",
    "Rappels automatiques 24 h & 1 h",
    "Facturation pontée automatiquement",
  ],
  "ovyxora-ai": [
    "Copilote contextuel à vos données",
    "Réponses filtrées par permissions",
    "Comparaison de candidats en langage naturel",
  ],
}

export default function ModulesPage() {
  return (
    <div className="min-h-screen bg-white text-[#172554] antialiased">
      <Navbar />

      <main className="pt-32">
        {/* Hero */}
        <section className="mx-auto max-w-6xl px-4 pb-16 text-center sm:px-6">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#172554]/[0.06] px-3 py-1 text-xs font-bold uppercase tracking-wide text-[#172554]">
            <IconRocket className="h-3.5 w-3.5 text-[#F59E0B]" stroke={2} />
            Une suite modulaire
          </span>
          <h1 className="mx-auto mt-4 max-w-3xl text-3xl font-bold tracking-tight sm:text-4xl lg:text-[2.75rem] lg:leading-tight">
            Quatre modules experts,{" "}
            <span className="text-[#F59E0B]">une seule plateforme</span>
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-slate-600 sm:text-lg">
            Chaque module d&apos;OVYXORA couvre un métier précis — recrutement,
            finance, planification, pilotage par l&apos;IA — et tous partagent
            le même socle de données, la même sécurité et le même espace client
            OVYXORA Connect.
          </p>
        </section>

        {/* Cartes modules */}
        <section className="mx-auto max-w-6xl px-4 pb-20 sm:px-6">
          <div className="grid gap-6 lg:grid-cols-2">
            {OVYXORA_MODULES.map((module, index) => {
              const Icon = module.icon
              const points = POINTS_FORTS[module.slug] ?? []
              return (
                <article
                  key={module.slug}
                  className="group relative flex flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white p-7 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-[#172554]/30 hover:shadow-xl sm:p-8"
                >
                  {/* Numéro décoratif */}
                  <span
                    aria-hidden
                    className="pointer-events-none absolute -right-2 -top-6 select-none text-[6rem] font-black leading-none text-slate-100 transition-colors group-hover:text-[#F59E0B]/10"
                  >
                    0{index + 1}
                  </span>

                  <div className="flex items-center gap-3">
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#172554] shadow-md shadow-slate-900/15">
                      <Icon className="h-6 w-6 text-[#F59E0B]" stroke={1.7} />
                    </span>
                    <div>
                      <h2 className="text-xl font-bold text-[#172554]">
                        {module.name}
                      </h2>
                      <p className="text-sm font-medium text-[#d97706]">
                        {module.tagline}
                      </p>
                    </div>
                  </div>

                  <p className="mt-5 text-sm leading-relaxed text-slate-600 sm:text-[0.95rem]">
                    {module.description}
                  </p>

                  <ul className="mt-5 space-y-2">
                    {points.map((point) => (
                      <li
                        key={point}
                        className="flex items-start gap-2 text-sm text-slate-700"
                      >
                        <span className="mt-0.5 flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full bg-[#172554]/[0.08]">
                          <IconCheck
                            className="h-3 w-3 text-[#172554]"
                            stroke={2.5}
                          />
                        </span>
                        {point}
                      </li>
                    ))}
                  </ul>

                  <div className="mt-5 flex flex-wrap gap-1.5">
                    {module.roles.map((role) => (
                      <span
                        key={role}
                        className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-600"
                      >
                        {role}
                      </span>
                    ))}
                  </div>

                  <div className="mt-auto pt-6">
                    <Link
                      href={module.href}
                      className="inline-flex items-center gap-2 rounded-full bg-[#172554] px-5 py-2.5 text-sm font-bold text-white transition-all hover:-translate-y-0.5 hover:bg-[#0F172A] hover:shadow-lg"
                    >
                      Découvrir {module.name}
                      <IconArrowRight
                        className="h-4 w-4 text-[#F59E0B]"
                        stroke={2}
                      />
                    </Link>
                  </div>
                </article>
              )
            })}
          </div>

          {/* CTA */}
          <div className="mt-14 rounded-3xl bg-[#172554] px-6 py-12 text-center shadow-2xl shadow-slate-900/20 sm:px-12">
            <h2 className="text-2xl font-bold text-white sm:text-3xl">
              Combinez les modules selon vos priorités
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-slate-300 sm:text-base">
              Activez Talent AI dès aujourd&apos;hui, ajoutez CashFlow AI demain.
              Les données circulent automatiquement entre les modules, sans
              double saisie.
            </p>
            <div className="mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link
                href="/register"
                className="flex w-full items-center justify-center gap-2 rounded-full bg-[#F59E0B] px-8 py-3.5 text-sm font-bold text-white shadow-lg shadow-amber-500/30 transition-all hover:-translate-y-0.5 hover:bg-[#fbbf24] sm:w-auto"
              >
                Démarrer gratuitement
                <IconArrowRight className="h-4 w-4" stroke={2} />
              </Link>
              <Link
                href="/pricing"
                className="flex w-full items-center justify-center gap-2 rounded-full border border-white/20 bg-white/[0.06] px-8 py-3.5 text-sm font-bold text-white transition-all hover:-translate-y-0.5 hover:bg-white/10 sm:w-auto"
              >
                Comparer les formules
              </Link>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  )
}
