"use client"

import { IconPlus, IconRocket, IconSettings, IconUsersGroup } from "@tabler/icons-react"
import { Reveal } from "@/components/landing/reveal"

const ETAPES = [
  {
    numero: "01",
    icon: IconRocket,
    titre: "Créez votre organisation",
    description:
      "Ouvrez votre espace en 2 minutes et choisissez vos priorités : Recrutement, Finance ou Réservation. Votre tableau de bord s’adapte immédiatement.",
    detail: "Priorités : Recrutement · Finance · Réservation",
  },
  {
    numero: "02",
    icon: IconUsersGroup,
    titre: "Invitez votre équipe",
    description:
      "Personnalisez les rôles parmi 8 profils métiers — Propriétaire, RH, Financiers, Comptables, Commerciaux, Prestataires — chacun accède uniquement à ses modules.",
    detail: "8 profils métiers · permissions granulaires",
  },
  {
    numero: "03",
    icon: IconSettings,
    titre: "Activez au fil de l’eau",
    description:
      "Publiez votre vitrine Connect puis, quand vous grandissez, activez d’autres modules en un clic depuis l’onglet « Modules & Productivité ».",
    detail: "Onglet « Modules & Productivité » · activation instantanée",
  },
]

/**
 * Section 6 — « Comment ça marche » en 3 étapes.
 */
export function LandingSteps() {
  return (
    <section className="py-20 lg:py-28">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        {/* En-tête */}
        <Reveal className="mx-auto max-w-3xl text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#172554]/[0.06] px-3 py-1 text-xs font-bold uppercase tracking-wide text-[#172554]">
            <IconPlus className="h-3.5 w-3.5 text-[#F59E0B]" stroke={2} />
            Comment ça marche
          </span>
          <h2 className="mt-4 text-3xl font-bold tracking-tight text-[#172554] sm:text-4xl lg:text-[2.75rem] lg:leading-tight">
            Opérationnel en <span className="text-[#F59E0B]">3 étapes</span>, sans formation
          </h2>
          <p className="mt-4 text-base leading-relaxed text-slate-600 sm:text-lg">
            Pas de migration complexe ni d’onboarding interminable : OVYXORA se calque sur votre organisation réelle dès
            la première minute.
          </p>
        </Reveal>

        {/* Étapes */}
        <div className="relative mt-14 grid gap-6 lg:grid-cols-3 lg:gap-8">
          {/* Ligne de connexion (desktop) */}
          <div className="pointer-events-none absolute left-[16%] right-[16%] top-14 hidden border-t-2 border-dashed border-[#172554]/15 lg:block" />

          {ETAPES.map((etape, i) => {
            const Icon = etape.icon
            return (
              <Reveal key={etape.numero} delay={i * 0.12}>
                <div className="group relative h-full rounded-3xl border border-slate-200 bg-white p-7 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-[#F59E0B]/40 hover:shadow-xl hover:shadow-amber-500/[0.08]">
                  <div className="flex items-center justify-between">
                    <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#172554] shadow-md shadow-slate-900/20 transition-colors group-hover:bg-[#F59E0B]">
                      <Icon className="h-6 w-6 text-[#F59E0B] transition-colors group-hover:text-white" stroke={1.7} />
                    </span>
                    <span className="text-4xl font-black tracking-tight text-slate-100 transition-colors group-hover:text-amber-100">
                      {etape.numero}
                    </span>
                  </div>
                  <h3 className="mt-5 text-lg font-bold text-[#172554]">{etape.titre}</h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-slate-600">{etape.description}</p>
                  <p className="mt-4 inline-flex rounded-full bg-slate-50 px-3 py-1.5 text-[11px] font-semibold text-slate-500 ring-1 ring-slate-200/80">
                    {etape.detail}
                  </p>
                </div>
              </Reveal>
            )
          })}
        </div>
      </div>
    </section>
  )
}
