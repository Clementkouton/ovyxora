"use client"

import Link from "next/link"
import {
  IconArrowsExchange,
  IconBriefcase,
  IconCalendarMonth,
  IconCheck,
  IconDeviceLaptop,
  IconMail,
  IconUserPlus,
  IconWorld,
} from "@tabler/icons-react"
import { Reveal } from "@/components/landing/reveal"

const BUSINESS_POINTS = [
  "8 rôles métiers prêts à l’emploi : Propriétaire, RH, Financiers, Comptables, Commerciaux, Prestataires…",
  "Onboarding intelligent : chaque rôle voit le bon module dès la première connexion",
  "Pilotage centralisé du recrutement, de la trésorerie et de l’agenda",
]

const CONNECT_POINTS = [
  "Vitrine publique sans inscription pour vos clients et candidats",
  "Candidature en 1 clic depuis n’importe quelle offre",
  "Réservation de rendez-vous 24 h/24 avec confirmation instantanée",
]

/**
 * Section 4 — « Deux Espaces Connectés » : OVYXORA Business ↔ OVYXORA Connect.
 */
export function LandingEspaces() {
  return (
    <section id="espaces" className="py-20 lg:py-28">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        {/* En-tête */}
        <Reveal className="mx-auto max-w-3xl text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#172554]/[0.06] px-3 py-1 text-xs font-bold uppercase tracking-wide text-[#172554]">
            <IconWorld className="h-3.5 w-3.5 text-[#F59E0B]" stroke={2} />
            Architecture à deux espaces
          </span>
          <h2 className="mt-4 text-3xl font-bold tracking-tight text-[#172554] sm:text-4xl lg:text-[2.75rem] lg:leading-tight">
            Deux Espaces Connectés,{" "}
            <span className="text-[#F59E0B]">une seule puissance</span>
          </h2>
          <p className="mt-4 text-base leading-relaxed text-slate-600 sm:text-lg">
            Votre équipe pilote tout depuis OVYXORA Business. Vos clients et candidats interagissent librement sur
            OVYXORA Connect — sans créer de compte. Chaque action côté Connect alimente automatiquement votre back-office.
          </p>
        </Reveal>

        {/* Cartes + connecteur */}
        <div className="relative mt-14 grid gap-6 lg:grid-cols-2 lg:gap-10">
          {/* Connecteur central (desktop) */}
          <div className="pointer-events-none absolute left-1/2 top-1/2 z-10 hidden -translate-x-1/2 -translate-y-1/2 lg:block">
            <Reveal y={0}>
              <span className="flex h-16 w-16 items-center justify-center rounded-full border-2 border-[#F59E0B]/30 bg-white shadow-xl shadow-amber-500/10">
                <IconArrowsExchange className="h-7 w-7 text-[#F59E0B]" stroke={1.8} />
              </span>
            </Reveal>
          </div>

          {/* Carte OVYXORA BUSINESS */}
          <Reveal>
            <div className="group relative h-full overflow-hidden rounded-3xl bg-gradient-to-br from-[#172554] to-[#0f172a] p-7 text-white shadow-xl shadow-slate-900/20 transition-transform duration-300 hover:-translate-y-1 sm:p-9">
              <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-[#F59E0B]/15 blur-2xl" />
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/10 ring-1 ring-white/20">
                  <IconBriefcase className="h-5.5 w-5.5 text-[#F59E0B]" stroke={1.8} />
                </span>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#F59E0B]">Pour votre organisation</p>
                  <h3 className="text-xl font-bold sm:text-2xl">OVYXORA Business</h3>
                </div>
              </div>
              <p className="mt-4 text-sm leading-relaxed text-slate-300">
                Le cockpit de vos équipes : gestion des talents, des finances et des rendez-vous dans une interface unique.
              </p>
              <ul className="mt-5 space-y-3">
                {BUSINESS_POINTS.map((point) => (
                  <li key={point} className="flex items-start gap-2.5 text-sm text-slate-200">
                    <IconCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#F59E0B]" stroke={2.2} />
                    {point}
                  </li>
                ))}
              </ul>
              <div className="mt-6 flex flex-wrap gap-1.5">
                {["Propriétaire", "RH", "Financiers", "Comptables", "Commerciaux", "Prestataires"].map((role) => (
                  <span
                    key={role}
                    className="rounded-full border border-white/15 bg-white/[0.07] px-2.5 py-1 text-[11px] font-medium text-slate-200"
                  >
                    {role}
                  </span>
                ))}
              </div>
              <Link
                href="/register"
                className="mt-7 inline-flex items-center gap-1.5 text-sm font-semibold text-[#F59E0B] transition-colors hover:text-amber-300"
              >
                Ouvrir mon espace Business
                <IconArrowsExchange className="h-4 w-4" stroke={2} />
              </Link>
            </div>
          </Reveal>

          {/* Carte OVYXORA CONNECT */}
          <Reveal delay={0.12}>
            <div className="group relative h-full overflow-hidden rounded-3xl border-2 border-[#F59E0B]/25 bg-white p-7 shadow-xl shadow-slate-900/[0.06] transition-transform duration-300 hover:-translate-y-1 sm:p-9">
              <div className="pointer-events-none absolute -left-16 -top-16 h-56 w-56 rounded-full bg-[#F59E0B]/10 blur-2xl" />
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#F59E0B]/10 ring-1 ring-[#F59E0B]/25">
                  <IconWorld className="h-5.5 w-5.5 text-[#F59E0B]" stroke={1.8} />
                </span>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#d97706]">Pour vos clients & candidats</p>
                  <h3 className="text-xl font-bold text-[#172554] sm:text-2xl">OVYXORA Connect</h3>
                </div>
              </div>
              <p className="mt-4 text-sm leading-relaxed text-slate-600">
                La vitrine publique de votre organisation : aucune inscription requise pour réserver ou postuler.
              </p>
              <ul className="mt-5 space-y-3">
                {CONNECT_POINTS.map((point) => (
                  <li key={point} className="flex items-start gap-2.5 text-sm text-slate-700">
                    <IconCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#F59E0B]" stroke={2.2} />
                    {point}
                  </li>
                ))}
              </ul>
              <div className="mt-6 grid grid-cols-3 gap-2">
                {[
                  { icon: IconUserPlus, label: "Candidater" },
                  { icon: IconCalendarMonth, label: "Réserver" },
                  { icon: IconMail, label: "Contacter" },
                ].map((a) => (
                  <div
                    key={a.label}
                    className="flex flex-col items-center gap-1.5 rounded-xl border border-slate-100 bg-slate-50/70 px-2 py-3 text-center"
                  >
                    <a.icon className="h-4.5 w-4.5 text-[#172554]" stroke={1.8} />
                    <span className="text-[11px] font-semibold text-slate-600">{a.label}</span>
                  </div>
                ))}
              </div>
              <Link
                href="/connect"
                className="mt-7 inline-flex items-center gap-1.5 text-sm font-semibold text-[#172554] transition-colors hover:text-[#d97706]"
              >
                Explorer l’espace Connect
                <IconDeviceLaptop className="h-4 w-4" stroke={2} />
              </Link>
            </div>
          </Reveal>
        </div>

        {/* Synchronisation automatique */}
        <Reveal className="mt-10" delay={0.15}>
          <div className="mx-auto flex max-w-3xl flex-col items-center gap-3 rounded-2xl border border-dashed border-[#F59E0B]/40 bg-amber-50/50 px-6 py-5 text-center sm:flex-row sm:gap-4 sm:text-left">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F59E0B] shadow-md shadow-amber-500/30">
              <IconArrowsExchange className="h-5 w-5 text-white" stroke={1.8} />
            </span>
            <p className="text-sm leading-relaxed text-slate-700">
              <span className="font-bold text-[#172554]">Synchronisation automatique :</span> une réservation ou une
              candidature effectuée sur Connect génère instantanément la facture, le dossier candidat et le créneau
              d’agenda côté Business — sans double saisie.
            </p>
          </div>
        </Reveal>
      </div>
    </section>
  )
}
