"use client"

import Link from "next/link"
import { Fragment, useState } from "react"
import {
  IconCheck,
  IconCoins,
  IconMinus,
  IconRocket,
  IconSparkles,
  IconX,
} from "@tabler/icons-react"
import { motion } from "framer-motion"
import { SaspayCheckoutButton } from "@/components/payments/saspay-checkout-button"

/**
 * OVYXORA — Contenu interactif de la page Tarifs.
 * Contrôles (période + devise), cartes des 3 formules puis tableau
 * comparatif complet en 6 catégories. Les prix Business Pro sont alignés sur
 * la section tarifs de la landing (25 000 FCFA / 39 € / 42 $ en mensuel,
 * -20 % en annuel).
 */

type Devise = "FCFA" | "EUR" | "USD"
type Valeur = string | boolean | undefined

const DEVISES: Devise[] = ["FCFA", "EUR", "USD"]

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
    starter: true,
  },
  {
    id: "pro",
    nom: "Business Pro",
    slogan: "La suite complète pour scaler",
    icon: IconRocket,
    populaire: true,
    cta: "Passer en Business Pro",
    href: "/register",
    starter: false,
  },
  {
    id: "entreprise",
    nom: "Entreprise",
    slogan: "Pour les organisations multi-sites",
    icon: IconCoins,
    populaire: false,
    cta: "Contacter l'équipe",
    href: "/contact",
    starter: false,
  },
] as const

interface LigneComparatif {
  label: string
  starter: Valeur
  pro: Valeur
  entreprise: Valeur
}

const COMPARATIF: Array<{ categorie: string; lignes: LigneComparatif[] }> = [
  {
    categorie: "Socle & Sécurité",
    lignes: [
      { label: "Organisations incluses", starter: "1", pro: "1", entreprise: "Illimitées" },
      { label: "Collaborateurs", starter: "3", pro: "25", entreprise: "Illimités" },
      { label: "Modules actifs", starter: "1 au choix", pro: "Les 4 modules", entreprise: "Les 4 modules" },
      { label: "Chiffrement & isolation par organisation", starter: true, pro: true, entreprise: true },
      { label: "Journal d'audit", starter: "Basique", pro: "Complet", entreprise: "Complet + export" },
      { label: "Support", starter: "E-mail sous 48 h", pro: "Prioritaire sous 4 h", entreprise: "Gestionnaire dédié + SLA" },
    ],
  },
  {
    categorie: "Talent AI",
    lignes: [
      { label: "Offres d'emploi actives", starter: "2", pro: "Illimitées", entreprise: "Illimitées" },
      { label: "Candidatures par mois", starter: "100", pro: "Illimitées", entreprise: "Illimitées" },
      { label: "Scoring IA des CV (0–100)", starter: "Basique", pro: "Avancé", entreprise: "Avancé" },
      { label: "Invitations d'entretien par Gmail", starter: "10 / mois", pro: "Illimitées", entreprise: "Illimitées" },
      { label: "Pipeline Kanban personnalisable", starter: true, pro: true, entreprise: true },
      { label: "« Convertir en Collaborateur »", starter: false, pro: true, entreprise: true },
    ],
  },
  {
    categorie: "CashFlow AI",
    lignes: [
      { label: "Devis & factures par mois", starter: "20", pro: "Illimités", entreprise: "Illimités" },
      { label: "Devises (FCFA, EUR, USD)", starter: "FCFA uniquement", pro: "Les 3 devises", entreprise: "Les 3 devises" },
      { label: "Génération PDF & envoi Gmail", starter: true, pro: true, entreprise: true },
      { label: "Relances de paiement rédigées par l'IA", starter: false, pro: true, entreprise: true },
      { label: "Prévisions de trésorerie", starter: "30 jours", pro: "90 jours", entreprise: "90 jours + export comptable" },
      { label: "Suivi des dépenses catégorisées", starter: true, pro: true, entreprise: true },
    ],
  },
  {
    categorie: "BooklyPro",
    lignes: [
      { label: "Services au catalogue", starter: "5", pro: "Illimités", entreprise: "Illimités" },
      { label: "Collaborateurs planifiables", starter: "1", pro: "25", entreprise: "Illimités" },
      { label: "Réservations en ligne via OVYXORA Connect", starter: true, pro: true, entreprise: true },
      { label: "Rappels automatiques 24 h & 1 h", starter: true, pro: true, entreprise: true },
      { label: "Pont facturation vers CashFlow AI", starter: false, pro: true, entreprise: true },
    ],
  },
  {
    categorie: "OVYXORA AI",
    lignes: [
      { label: "Copilote contextuel", starter: false, pro: true, entreprise: true },
      { label: "Questions copilote par mois", starter: undefined, pro: "300", entreprise: "Illimitées" },
      { label: "Comparaison de candidats", starter: false, pro: true, entreprise: true },
      { label: "Détection des impayés + relances rédigées", starter: false, pro: true, entreprise: true },
      { label: "Résumé de l'agenda quotidien", starter: false, pro: true, entreprise: true },
    ],
  },
  {
    categorie: "OVYXORA Connect",
    lignes: [
      { label: "Vitrine publique", starter: true, pro: true, entreprise: true },
      { label: "Candidatures sans inscription", starter: true, pro: true, entreprise: true },
      { label: "Réservations sans inscription", starter: true, pro: true, entreprise: true },
      { label: "Personnalisation de la vitrine", starter: false, pro: "Couleurs & logo", entreprise: "Domaine dédié" },
    ],
  },
]

function Cellule({ valeur }: { valeur: Valeur }) {
  if (valeur === true) {
    return (
      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#172554]/[0.08]">
        <IconCheck className="h-3.5 w-3.5 text-[#172554]" stroke={2.5} />
      </span>
    )
  }
  if (valeur === false) {
    return (
      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-100">
        <IconX className="h-3.5 w-3.5 text-slate-400" stroke={2.5} />
      </span>
    )
  }
  if (valeur === undefined) {
    return (
      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-100">
        <IconMinus className="h-3.5 w-3.5 text-slate-400" stroke={2.5} />
      </span>
    )
  }
  return (
    <span className="text-xs font-semibold text-slate-700 sm:text-[13px]">
      {valeur}
    </span>
  )
}

export function PricingContent() {
  const [annuel, setAnnuel] = useState(true)
  const [devise, setDevise] = useState<Devise>("FCFA")

  return (
    <div>
      {/* Contrôles : période + devise */}
      <div className="flex flex-wrap items-center justify-center gap-3">
        <div className="flex items-center rounded-full border border-slate-200 bg-white p-1 shadow-sm">
          <button
            type="button"
            onClick={() => setAnnuel(false)}
            aria-pressed={!annuel}
            className={`rounded-full px-4 py-2 text-xs font-bold transition-all sm:text-sm ${
              !annuel ? "bg-[#172554] text-white shadow" : "text-slate-500 hover:text-[#172554]"
            }`}
          >
            Mensuel
          </button>
          <button
            type="button"
            onClick={() => setAnnuel(true)}
            aria-pressed={annuel}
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
              aria-pressed={devise === d}
              className={`rounded-full px-3 py-1.5 text-xs font-bold transition-all ${
                devise === d ? "bg-[#F59E0B] text-white shadow" : "text-slate-500 hover:text-[#172554]"
              }`}
            >
              {d}
            </button>
          ))}
        </div>
      </div>

      {/* Cartes des formules */}
      <div className="mt-12 grid gap-6 lg:grid-cols-3 lg:items-stretch">
        {PLANS.map((plan, index) => {
          const Icon = plan.icon
          return (
            <motion.div
              key={plan.id}
              initial={{ opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5, delay: index * 0.1 }}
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
                  <h2 className="text-lg font-bold text-[#172554]">{plan.nom}</h2>
                  <p className="text-xs font-medium text-slate-500">{plan.slogan}</p>
                </div>
              </div>

              {/* Prix */}
              <p className="mt-5 flex items-baseline gap-1.5">
                {plan.starter ? (
                  <>
                    <span className="text-4xl font-black tracking-tight text-[#172554]">0</span>
                    <span className="text-sm font-bold text-[#F59E0B]">{devise}</span>
                    <span className="text-sm font-medium text-slate-500">/ mois</span>
                  </>
                ) : plan.id === "entreprise" ? (
                  <span className="text-4xl font-black tracking-tight text-[#172554]">
                    Sur-mesure
                  </span>
                ) : (
                  <>
                    <span className="text-4xl font-black tracking-tight text-[#172554]">
                      {annuel ? PRIX_PRO[devise].annuel : PRIX_PRO[devise].mensuel}
                    </span>
                    <span className="text-sm font-bold text-[#F59E0B]">{devise}</span>
                    <span className="text-sm font-medium text-slate-500">
                      / mois{annuel ? " · facturé annuellement" : ""}
                    </span>
                  </>
                )}
              </p>

              {/* Résumé rapide */}
              <ul className="mt-6 flex-1 space-y-3 border-t border-slate-100 pt-6">
                {(plan.starter
                  ? ["1 module au choix", "3 collaborateurs", "Vitrine Connect offerte", "Support e-mail 48 h"]
                  : plan.id === "pro"
                    ? ["Les 4 modules débloqués", "25 collaborateurs & rôles métiers", "Copilote OVYXORA AI (300 questions/mois)", "Relances IA & rappels illimités"]
                    : ["Collaborateurs illimités", "Multi-organisations", "Journaux d'audit & export comptable", "Gestionnaire dédié + SLA"]
                ).map((avantage) => (
                  <li key={avantage} className="flex items-start gap-2.5 text-sm text-slate-700">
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
                    {avantage}
                  </li>
                ))}
              </ul>

              {plan.populaire ? (
                <SaspayCheckoutButton
                  payload={{
                    purpose: "SUBSCRIPTION",
                    plan: "PRO",
                    billingPeriod: annuel ? "ANNUAL" : "MONTHLY",
                  }}
                  label={`${plan.cta} — SasPay`}
                  redirectToRegisterWhenAnonymous
                />
              ) : (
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
              )}
            </motion.div>
          )
        })}
      </div>

      {/* Tableau comparatif */}
      <div className="mt-16">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
            Comparatif complet,{" "}
            <span className="text-[#F59E0B]">catégorie par catégorie</span>
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-slate-600 sm:text-base">
            Tout ce que chaque formule inclut, dans le détail — pour choisir
            sans ambiguïté.
          </p>
        </div>

        <div className="mt-10 overflow-x-auto rounded-3xl border border-slate-200 shadow-sm">
          <table className="w-full min-w-[42rem] border-collapse bg-white text-left">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50">
                <th className="sticky left-0 z-10 bg-slate-50 px-5 py-4 text-xs font-black uppercase tracking-wide text-slate-500">
                  Fonctionnalité
                </th>
                {PLANS.map((plan) => (
                  <th
                    key={plan.id}
                    className={`px-5 py-4 text-center text-sm font-black ${
                      plan.populaire ? "text-[#d97706]" : "text-[#172554]"
                    }`}
                  >
                    {plan.nom}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {COMPARATIF.map((section) => (
                <Fragment key={section.categorie}>
                  <tr className="border-b border-slate-100 bg-[#172554]/[0.04]">
                    <th
                      colSpan={4}
                      scope="colgroup"
                      className="sticky left-0 px-5 py-3 text-sm font-black text-[#172554]"
                    >
                      {section.categorie}
                    </th>
                  </tr>
                  {section.lignes.map((ligne) => (
                    <tr
                      key={`${section.categorie}-${ligne.label}`}
                      className="border-b border-slate-100 transition-colors hover:bg-slate-50/70"
                    >
                      <th
                        scope="row"
                        className="sticky left-0 z-10 bg-white px-5 py-3.5 text-sm font-medium text-slate-700"
                      >
                        {ligne.label}
                      </th>
                      <td className="px-5 py-3.5">
                        <div className="flex justify-center">
                          <Cellule valeur={ligne.starter} />
                        </div>
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex justify-center">
                          <Cellule valeur={ligne.pro} />
                        </div>
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex justify-center">
                          <Cellule valeur={ligne.entreprise} />
                        </div>
                      </td>
                    </tr>
                  ))}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>

        <p className="mt-4 text-center text-xs font-medium text-slate-500">
          Formule Starter : 1 module actif au choix (Recrutement, Finance ou
          Réservation) — les lignes « — » concernent les modules non activés.
          Tous les plans incluent la vitrine OVYXORA Connect, le chiffrement
          des données et l&apos;isolation par organisation.
        </p>
      </div>
    </div>
  )
}
