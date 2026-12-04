"use client"

import Link from "next/link"
import { useState } from "react"
import { IconCheck, IconCoins, IconRocket, IconSparkles } from "@tabler/icons-react"
import { motion } from "framer-motion"
import { Reveal } from "@/components/landing/reveal"

type Devise = "FCFA" | "EUR" | "USD"

const DEVISES: Devise[] = ["FCFA", "EUR", "USD"]

/* Prix du plan Business Pro : mensuel / annuel (-20 %) */
const PRIX_PRO: Record<Devise, { mensuel: string; annuel: string }> = {
  FCFA: { mensuel: "25 000", annuel: "20 000" },
  EUR: { mensuel: "39", annuel: "31" },
  USD: { mensuel: "42", annuel: "34" },
}

const PLANS = [
  {
    id: "starter",
    nom: "Starter",
    slogan: "Pour tester sans engagement",
    icon: IconSparkles,
    populaire: false,
    cta: "Commencer gratuitement",
    href: "/register",
    prix: { starter: true },
    avantages: [
      "1 module au choix (Recrutement, Finance ou Réservation)",
      "3 collaborateurs inclus",
      "Vitrine OVYXORA Connect offerte",
      "100 candidatures & réservations par mois",
      "Support par e-mail sous 48 h",
    ],
  },
  {
    id: "pro",
    nom: "Business Pro",
    slogan: "La suite complète pour scaler",
    icon: IconRocket,
    populaire: true,
    cta: "Passer en Business Pro",
    href: "/register",
    prix: { pro: true },
    avantages: [
      "Les 4 modules débloqués (Talent AI, CashFlow AI, BooklyPro, OVYXORA AI)",
      "25 collaborateurs & rôles métiers illimités",
      "E-mails de suivi & rappels automatiques illimités",
      "Scoring IA avancé + relances intelligentes",
      "Facturation multi-devises (FCFA, EUR, USD)",
      "Support prioritaire sous 4 h",
    ],
  },
  {
    id: "entreprise",
    nom: "Entreprise",
    slogan: "Pour les organisations multi-sites",
    icon: IconCoins,
    populaire: false,
    cta: "Contacter l’équipe",
    href: "/register",
    prix: { entreprise: true },
    avantages: [
      "Collaborateurs & organisations illimités",
      "Multi-organisations sous un même compte",
      "Journaux d’audit avancés & export comptable",
      "Rôles personnalisés et intégrations sur-mesure",
      "Gestionnaire de compte dédié + SLA",
    ],
  },
]

function Prix({ plan, devise, annuel }: { plan: (typeof PLANS)[number]; devise: Devise; annuel: boolean }) {
  if (plan.prix.starter) {
    return (
      <p className="mt-5 flex items-baseline gap-1.5">
        <span className="text-4xl font-black tracking-tight text-[#172554]">0</span>
        <span className="text-sm font-bold text-[#F59E0B]">{devise}</span>
        <span className="text-sm font-medium text-slate-500">/ mois</span>
      </p>
    )
  }
  if (plan.prix.entreprise) {
    return (
      <p className="mt-5 flex items-baseline gap-1.5">
        <span className="text-4xl font-black tracking-tight text-[#172554]">Sur-mesure</span>
      </p>
    )
  }
  const prix = PRIX_PRO[devise]
  return (
    <p className="mt-5 flex items-baseline gap-1.5">
      <span className="text-4xl font-black tracking-tight text-[#172554]">{annuel ? prix.annuel : prix.mensuel}</span>
      <span className="text-sm font-bold text-[#F59E0B]">{devise}</span>
      <span className="text-sm font-medium text-slate-500">/ mois{annuel ? " · facturé annuellement" : ""}</span>
    </p>
  )
}

/**
 * Section 7 — Tarification modulaire : bascule mensuel/annuel (-20 %) + devises.
 */
export function LandingPricing() {
  const [annuel, setAnnuel] = useState(true)
  const [devise, setDevise] = useState<Devise>("FCFA")

  return (
    <section id="tarifs" className="border-y border-slate-100 bg-slate-50/60 py-20 lg:py-28">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        {/* En-tête */}
        <Reveal className="mx-auto max-w-3xl text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#172554]/[0.06] px-3 py-1 text-xs font-bold uppercase tracking-wide text-[#172554]">
            <IconCoins className="h-3.5 w-3.5 text-[#F59E0B]" stroke={2} />
            Tarifs
          </span>
          <h2 className="mt-4 text-3xl font-bold tracking-tight text-[#172554] sm:text-4xl lg:text-[2.75rem] lg:leading-tight">
            Une tarification <span className="text-[#F59E0B]">modulaire</span> qui grandit avec vous
          </h2>
          <p className="mt-4 text-base leading-relaxed text-slate-600 sm:text-lg">
            Commencez gratuitement, payez uniquement pour la puissance dont vous avez besoin. Changez de plan ou de
            devise à tout moment.
          </p>
        </Reveal>

        {/* Contrôles : période + devise */}
        <Reveal className="mt-9 flex flex-wrap items-center justify-center gap-3" y={16}>
          <div className="flex items-center rounded-full border border-slate-200 bg-white p-1 shadow-sm">
            <button
              type="button"
              onClick={() => setAnnuel(false)}
              className={`rounded-full px-4 py-2 text-xs font-bold transition-all sm:text-sm ${
                !annuel ? "bg-[#172554] text-white shadow" : "text-slate-500 hover:text-[#172554]"
              }`}
            >
              Mensuel
            </button>
            <button
              type="button"
              onClick={() => setAnnuel(true)}
              className={`flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold transition-all sm:text-sm ${
                annuel ? "bg-[#172554] text-white shadow" : "text-slate-500 hover:text-[#172554]"
              }`}
            >
              Annuel
              <span className="rounded-full bg-[#F59E0B] px-1.5 py-0.5 text-[9px] font-black text-white sm:text-[10px]">
                -20 %
              </span>
            </button>
          </div>

          <div className="flex items-center gap-1 rounded-full border border-slate-200 bg-white p-1 shadow-sm">
            <IconCoins className="ml-2 h-3.5 w-3.5 text-[#F59E0B]" stroke={2} />
            {DEVISES.map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDevise(d)}
                className={`rounded-full px-3 py-1.5 text-xs font-bold transition-all ${
                  devise === d ? "bg-[#F59E0B] text-white shadow" : "text-slate-500 hover:text-[#172554]"
                }`}
              >
                {d}
              </button>
            ))}
          </div>
        </Reveal>

        {/* Plans */}
        <div className="mt-12 grid gap-6 lg:grid-cols-3 lg:items-stretch">
          {PLANS.map((plan, i) => {
            const Icon = plan.icon
            return (
              <Reveal key={plan.id} delay={i * 0.1} className="h-full">
                <div
                  className={`relative flex h-full flex-col rounded-3xl p-7 transition-all duration-300 sm:p-8 ${
                    plan.populaire
                      ? "border-2 border-[#F59E0B] bg-white shadow-xl shadow-amber-500/15 lg:-translate-y-3"
                      : "border border-slate-200 bg-white shadow-sm hover:-translate-y-1 hover:shadow-lg"
                  }`}
                >
                  {plan.populaire && (
                    <span className="absolute -top-3.5 left-1/2 -translate-x-1/2 rounded-full bg-[#F59E0B] px-4 py-1.5 text-[11px] font-black uppercase tracking-wide text-white shadow-md shadow-amber-500/40">
                      Populaire
                    </span>
                  )}
                  <div className="flex items-center gap-3">
                    <span
                      className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                        plan.populaire ? "bg-[#F59E0B]" : "bg-[#172554]"
                      }`}
                    >
                      <Icon className={`h-5 w-5 ${plan.populaire ? "text-white" : "text-[#F59E0B]"}`} stroke={1.8} />
                    </span>
                    <div>
                      <h3 className="text-lg font-bold text-[#172554]">{plan.nom}</h3>
                      <p className="text-xs font-medium text-slate-500">{plan.slogan}</p>
                    </div>
                  </div>

                  <Prix plan={plan} devise={devise} annuel={annuel} />

                  <ul className="mt-6 flex-1 space-y-3 border-t border-slate-100 pt-6">
                    {plan.avantages.map((av) => (
                      <li key={av} className="flex items-start gap-2.5 text-sm text-slate-700">
                        <span
                          className={`mt-0.5 flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full ${
                            plan.populaire ? "bg-[#F59E0B]/15" : "bg-[#172554]/[0.08]"
                          }`}
                        >
                          <IconCheck
                            className={`h-3 w-3 ${plan.populaire ? "text-[#d97706]" : "text-[#172554]"}`}
                            stroke={2.5}
                          />
                        </span>
                        {av}
                      </li>
                    ))}
                  </ul>

                  <Link
                    href={plan.href}
                    className={`mt-7 flex items-center justify-center rounded-full px-6 py-3 text-sm font-bold transition-all hover:-translate-y-0.5 ${
                      plan.populaire
                        ? "bg-[#F59E0B] text-white shadow-lg shadow-amber-500/30 hover:bg-[#d97706]"
                        : "border border-[#172554]/15 bg-white text-[#172554] hover:border-[#172554]/40 hover:bg-slate-50"
                    }`}
                  >
                    {plan.cta}
                  </Link>
                </div>
              </Reveal>
            )
          })}
        </div>

        {/* Note */}
        <Reveal className="mt-10" y={16}>
          <motion.p
            className="text-center text-xs font-medium text-slate-500"
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            viewport={{ once: true }}
          >
            Tous les plans incluent la vitrine OVYXORA Connect, le chiffrement des données et l’isolation par
            organisation. Sans engagement — annulez quand vous voulez.
          </motion.p>
        </Reveal>
      </div>
    </section>
  )
}
