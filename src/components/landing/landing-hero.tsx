"use client"

import Link from "next/link"
import { useState } from "react"
import {
  IconArrowRight,
  IconBolt,
  IconCalendarMonth,
  IconCash,
  IconChartLine,
  IconCircleCheckFilled,
  IconClock,
  IconLayoutDashboard,
  IconMailForward,
  IconShieldCheck,
  IconSparkles,
  IconUsersGroup,
} from "@tabler/icons-react"
import { AnimatePresence, motion } from "framer-motion"

/* ------------------------------------------------------------------ */
/* Onglets du dashboard interactif (mockup navigateur)                 */
/* ------------------------------------------------------------------ */

const TABS = [
  { id: "globale", label: "Vue Globale", icon: IconLayoutDashboard },
  { id: "talent", label: "Talent AI", icon: IconUsersGroup },
  { id: "cashflow", label: "CashFlow AI", icon: IconChartLine },
  { id: "bookly", label: "BooklyPro", icon: IconCalendarMonth },
] as const

type TabId = (typeof TABS)[number]["id"]

type Kpi = { label: string; value: string; hint: string }

const KPIS: Record<TabId, Kpi[]> = {
  globale: [
    { label: "Revenus du mois", value: "4,2M FCFA", hint: "+18 % vs mois dernier" },
    { label: "Candidatures actives", value: "126", hint: "12 nouvelles aujourd’hui" },
    { label: "Rendez-vous à venir", value: "48", hint: "8 prévus aujourd’hui" },
  ],
  talent: [
    { label: "Pipeline actif", value: "126", hint: "3 offres publiées" },
    { label: "Score IA moyen", value: "92/100", hint: "Tri automatique des CV" },
    { label: "Time-to-hire", value: "12 j", hint: "-5 jours ce trimestre" },
  ],
  cashflow: [
    { label: "Encaissé ce mois", value: "2,8M FCFA", hint: "14 factures réglées" },
    { label: "En attente", value: "940 000 FCFA", hint: "3 relances programmées" },
    { label: "Marge nette", value: "+23 %", hint: "Objectif : +25 %" },
  ],
  bookly: [
    { label: "RDV aujourd’hui", value: "12", hint: "2 salles occupées" },
    { label: "Taux d’occupation", value: "86 %", hint: "Pic entre 9h et 12h" },
    { label: "Rappels envoyés", value: "34", hint: "Via Gmail automatique" },
  ],
}

const MOIS = ["Jan", "Fév", "Mar", "Avr", "Mai", "Jun", "Jul", "Aoû"]
const BARS_GLOBALE = [42, 55, 48, 63, 71, 66, 82, 94]

const KANBAN = [
  {
    col: "À évaluer",
    accent: "bg-slate-100 text-slate-600",
    cards: [
      { nom: "Moussa Traoré", poste: "Dev. Fullstack", score: "88/100" },
      { nom: "Bineta Fall", poste: "UX Designer", score: "85/100" },
    ],
  },
  {
    col: "Entretien",
    accent: "bg-sky-50 text-sky-700",
    cards: [{ nom: "Fatou Ndiaye", poste: "Comptable", score: "91/100" }],
  },
  {
    col: "Offre envoyée",
    accent: "bg-amber-50 text-amber-700",
    cards: [{ nom: "Awa Diop", poste: "Chef de projet", score: "94/100" }],
  },
]

const FACTURES = [
  { ref: "FAC-2026-042", client: "Sénégal Tech SARL", montant: "450 000 FCFA", eur: "≈ 686 €", statut: "Payée" },
  { ref: "FAC-2026-041", client: "Cabinet Ba & Associés", montant: "320 000 FCFA", eur: "≈ 488 €", statut: "En attente" },
  { ref: "FAC-2026-040", client: "Institut Lumière", montant: "1,2M FCFA", eur: "≈ 1 829 €", statut: "Payée" },
]

const SLOTS = [
  { heure: "09:00", label: "Réunion onboarding — Kër Group", statut: "Confirmé" },
  { heure: "11:30", label: "Consultation — Dr. Sow", statut: "En attente" },
  { heure: "14:00", label: "Entretien candidat — A. Diop", statut: "Confirmé" },
]

/* Mini-graphique : barres animées */
function MiniBars({ values, color }: { values: number[]; color: string }) {
  const max = Math.max(...values)
  return (
    <div className="flex h-24 items-end gap-1.5 sm:gap-2">
      {values.map((v, i) => (
        <motion.div
          key={i}
          initial={{ height: 0 }}
          animate={{ height: `${Math.round((v / max) * 100)}%` }}
          transition={{ delay: 0.08 + i * 0.045, duration: 0.45, ease: "easeOut" }}
          className="w-full rounded-t-md"
          style={{ backgroundColor: color, opacity: i === values.length - 1 ? 1 : 0.35 + (i / values.length) * 0.5 }}
        />
      ))}
    </div>
  )
}

/* Mini-graphique : courbe de trésorerie (SVG) */
function MiniLine() {
  return (
    <svg viewBox="0 0 220 72" className="h-20 w-full" preserveAspectRatio="none" aria-hidden>
      <defs>
        <linearGradient id="cfGradient" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#F59E0B" stopOpacity="0.35" />
          <stop offset="100%" stopColor="#F59E0B" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d="M0,58 C25,54 40,44 65,42 C90,40 105,30 130,26 C155,22 170,16 195,10 L220,8 L220,72 L0,72 Z" fill="url(#cfGradient)" />
      <motion.path
        d="M0,58 C25,54 40,44 65,42 C90,40 105,30 130,26 C155,22 170,16 195,10 L220,8"
        fill="none"
        stroke="#F59E0B"
        strokeWidth="2.5"
        strokeLinecap="round"
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 1.1, ease: "easeOut" }}
      />
      <circle cx="220" cy="8" r="3.5" fill="#172554" />
    </svg>
  )
}

function KpiGrid({ tab }: { tab: TabId }) {
  return (
    <div className="grid grid-cols-3 gap-2 sm:gap-3">
      {KPIS[tab].map((kpi) => (
        <div key={kpi.label} className="rounded-xl border border-slate-100 bg-white p-2.5 sm:p-3.5">
          <p className="truncate text-[10px] font-medium uppercase tracking-wide text-slate-400 sm:text-[11px]">
            {kpi.label}
          </p>
          <p className="mt-1 truncate text-sm font-bold text-[#172554] sm:text-xl">{kpi.value}</p>
          <p className="mt-0.5 hidden truncate text-[11px] text-emerald-600 sm:block">{kpi.hint}</p>
        </div>
      ))}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Section 2 — Hero + mockup interactif                                */
/* ------------------------------------------------------------------ */

export function LandingHero() {
  const [tab, setTab] = useState<TabId>("globale")

  return (
    <section className="relative w-full max-w-full overflow-hidden pb-16 pt-32 sm:pt-40 lg:pb-24 lg:pt-44">
      {/* Fond décoratif */}
      <div className="pointer-events-none absolute inset-0 -z-10">
        <div className="absolute -top-32 left-1/2 h-[480px] w-[900px] -translate-x-1/2 rounded-full bg-[#172554]/[0.07] blur-3xl" />
        <div className="absolute right-[-160px] top-56 h-72 w-72 rounded-full bg-[#F59E0B]/10 blur-3xl" />
        <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#F59E0B]/40 to-transparent" />
      </div>

      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        {/* Badge capsule */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="flex justify-center"
        >
          <Link
            href="#modules"
            className="group flex items-center gap-2 rounded-full border border-[#172554]/10 bg-white/80 py-1.5 pl-2 pr-3.5 text-xs font-medium text-[#172554] shadow-sm backdrop-blur transition-colors hover:border-[#F59E0B]/40"
          >
            <span className="flex items-center gap-1 rounded-full bg-[#172554] px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-white">
              <IconSparkles className="h-3 w-3 text-[#F59E0B]" stroke={2} />
              Nouveau
            </span>
            Suite SaaS Tout-en-Un Propulsée par l’IA
            <IconArrowRight className="h-3.5 w-3.5 text-[#F59E0B] transition-transform group-hover:translate-x-0.5" stroke={2} />
          </Link>
        </motion.div>

        {/* Titre */}
        <motion.h1
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.65, delay: 0.08 }}
          className="mx-auto mt-6 max-w-4xl text-center text-4xl font-bold leading-[1.12] tracking-tight text-[#172554] sm:text-5xl lg:text-6xl"
        >
          Recrutez, facturez et orchestrez vos rendez-vous{" "}
          <span className="relative whitespace-nowrap text-[#F59E0B]">
            dans une seule plateforme.
            <svg className="absolute -bottom-2 left-0 w-full" viewBox="0 0 220 10" fill="none" aria-hidden>
              <path d="M3 7C60 2 160 2 217 6" stroke="#F59E0B" strokeWidth="3" strokeLinecap="round" opacity="0.4" />
            </svg>
          </span>
        </motion.h1>

        {/* Sous-titre */}
        <motion.p
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.65, delay: 0.16 }}
          className="mx-auto mt-6 max-w-2xl text-center text-base leading-relaxed text-slate-600 sm:text-lg"
        >
          <span className="font-semibold text-[#172554]">OVYXORA Business</span> orchestre vos équipes — recrutement,
          facturation, réservations. <span className="font-semibold text-[#172554]">OVYXORA Connect</span> offre à vos
          clients et candidats une vitrine sans inscription. Deux espaces, une seule chaîne de valeur, pilotée par l’IA.
        </motion.p>

        {/* CTA */}
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.65, delay: 0.24 }}
          className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row"
        >
          <Link
            href="/register"
            className="flex w-full items-center justify-center gap-2 rounded-full bg-[#F59E0B] px-7 py-3.5 text-sm font-semibold text-white shadow-lg shadow-amber-500/30 transition-all hover:-translate-y-0.5 hover:bg-[#d97706] sm:w-auto"
          >
            Créer mon espace pro gratuit
            <IconArrowRight className="h-4 w-4" stroke={2} />
          </Link>
          <Link
            href="/connect"
            className="flex w-full items-center justify-center gap-2 rounded-full border border-[#172554]/15 bg-white px-7 py-3.5 text-sm font-semibold text-[#172554] shadow-sm transition-all hover:-translate-y-0.5 hover:border-[#172554]/30 hover:bg-slate-50 sm:w-auto"
          >
            Découvrir OVYXORA Connect
          </Link>
        </motion.div>

        {/* Preuves sociales */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.7, delay: 0.34 }}
          className="mt-7 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs font-medium text-slate-500"
        >
          <span className="flex items-center gap-1.5">
            <IconBolt className="h-4 w-4 text-[#F59E0B]" stroke={1.8} />
            Configuration en 2 minutes
          </span>
          <span className="flex items-center gap-1.5">
            <IconSparkles className="h-4 w-4 text-[#F59E0B]" stroke={1.8} />
            0 FCFA pour démarrer
          </span>
          <span className="flex items-center gap-1.5">
            <IconShieldCheck className="h-4 w-4 text-[#F59E0B]" stroke={1.8} />
            Isolation sécurisée des données
          </span>
        </motion.div>

        {/* Mockup navigateur — Dashboard interactif
            Contention stricte : w-full + max-w-5xl + la carte interne en overflow-hidden,
            afin que la maquette ne pousse jamais la largeur de la page. */}
        <motion.div
          initial={{ opacity: 0, y: 48, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.85, delay: 0.4, ease: [0.21, 0.47, 0.32, 0.98] }}
          className="relative mx-auto mt-14 w-full max-w-5xl"
        >
          {/* Halo décoratif — strictement hors flux (absolute), clippé par la section parent
              (overflow-hidden) et par le verrou overflow-x-hidden de <main>. */}
          <div className="pointer-events-none absolute -inset-6 -z-10 rounded-[2.5rem] bg-gradient-to-br from-[#172554]/10 via-transparent to-[#F59E0B]/15 blur-2xl" />

          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl shadow-slate-900/15">
            {/* Barre navigateur */}
            <div className="flex items-center gap-3 border-b border-slate-100 bg-slate-50/80 px-4 py-3">
              <div className="flex gap-1.5">
                <span className="h-3 w-3 rounded-full bg-red-400" />
                <span className="h-3 w-3 rounded-full bg-amber-400" />
                <span className="h-3 w-3 rounded-full bg-emerald-400" />
              </div>
              <div className="flex flex-1 justify-center">
                <span className="flex items-center gap-1.5 rounded-full bg-white px-4 py-1 text-xs font-medium text-slate-500 ring-1 ring-slate-200">
                  <IconShieldCheck className="h-3 w-3 text-emerald-500" stroke={2} />
                  app.ovyxora.com
                </span>
              </div>
              <div className="hidden items-center gap-2 sm:flex">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#172554] text-[10px] font-bold text-white">
                  AD
                </span>
              </div>
            </div>

            {/* Barre d’onglets */}
            <div className="flex items-center gap-1 overflow-x-auto border-b border-slate-100 bg-white px-3 py-2.5">
              {TABS.map((t) => {
                const Icon = t.icon
                const active = tab === t.id
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTab(t.id)}
                    className={`relative flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors sm:text-sm ${
                      active ? "text-[#172554]" : "text-slate-400 hover:text-slate-600"
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="tabPill"
                        className="absolute inset-0 rounded-lg bg-[#172554]/[0.07] ring-1 ring-[#172554]/10"
                        transition={{ type: "spring", stiffness: 380, damping: 32 }}
                      />
                    )}
                    <Icon className="relative z-10 h-3.5 w-3.5" stroke={active ? 2 : 1.6} />
                    <span className="relative z-10">{t.label}</span>
                  </button>
                )
              })}
            </div>

            {/* Corps du dashboard */}
            <div className="bg-slate-50/60 p-3 sm:p-5">
              <AnimatePresence mode="wait">
                <motion.div
                  key={tab}
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.3, ease: "easeOut" }}
                  className="space-y-3 sm:space-y-4"
                >
                  <KpiGrid tab={tab} />

                  {tab === "globale" && (
                    <div className="grid gap-3 sm:grid-cols-5 sm:gap-4">
                      <div className="rounded-xl border border-slate-100 bg-white p-4 sm:col-span-3">
                        <div className="mb-3 flex items-center justify-between">
                          <p className="text-xs font-semibold text-[#172554]">Chiffre d’affaires — 8 derniers mois</p>
                          <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-600">
                            +18 %
                          </span>
                        </div>
                        <MiniBars values={BARS_GLOBALE} color="#172554" />
                        <div className="mt-2 flex justify-between text-[9px] font-medium text-slate-400">
                          {MOIS.map((m) => (
                            <span key={m}>{m}</span>
                          ))}
                        </div>
                      </div>
                      <div className="rounded-xl border border-slate-100 bg-white p-4 sm:col-span-2">
                        <p className="mb-2.5 text-xs font-semibold text-[#172554]">Activité récente</p>
                        <ul className="space-y-2.5">
                          {[
                            { icon: IconUsersGroup, texte: "Nouvelle candidature — Awa Diop", detail: "Chef de projet · 94/100" },
                            { icon: IconCash, texte: "FAC-2026-042 réglée", detail: "450 000 FCFA" },
                            { icon: IconCalendarMonth, texte: "Réservation confirmée", detail: "Réunion onboarding · 14:00" },
                          ].map((item) => (
                            <li key={item.texte} className="flex items-start gap-2.5">
                              <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#172554]/[0.06]">
                                <item.icon className="h-3.5 w-3.5 text-[#172554]" stroke={1.8} />
                              </span>
                              <div className="min-w-0">
                                <p className="truncate text-xs font-medium text-slate-700">{item.texte}</p>
                                <p className="text-[11px] text-slate-400">{item.detail}</p>
                              </div>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  )}

                  {tab === "talent" && (
                    <div className="grid gap-3 sm:grid-cols-3">
                      {KANBAN.map((col) => (
                        <div key={col.col} className="rounded-xl border border-slate-100 bg-white p-3">
                          <div className="mb-2.5 flex items-center justify-between">
                            <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${col.accent}`}>
                              {col.col}
                            </span>
                            <span className="text-[10px] font-semibold text-slate-400">{col.cards.length}</span>
                          </div>
                          <div className="space-y-2">
                            {col.cards.map((c) => (
                              <div key={c.nom} className="rounded-lg border border-slate-100 bg-slate-50/70 p-2.5">
                                <p className="text-xs font-semibold text-[#172554]">{c.nom}</p>
                                <p className="text-[11px] text-slate-500">{c.poste}</p>
                                <div className="mt-2 flex items-center justify-between">
                                  <span className="rounded-full bg-[#F59E0B]/10 px-2 py-0.5 text-[10px] font-bold text-[#d97706]">
                                    Match IA {c.score}
                                  </span>
                                  <IconCircleCheckFilled className="h-3.5 w-3.5 text-emerald-500" />
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {tab === "cashflow" && (
                    <div className="grid gap-3 sm:grid-cols-5 sm:gap-4">
                      <div className="rounded-xl border border-slate-100 bg-white p-4 sm:col-span-2">
                        <p className="mb-1 text-xs font-semibold text-[#172554]">Trésorerie prévisionnelle</p>
                        <p className="text-[11px] text-slate-400">Projection 60 jours · FCFA</p>
                        <div className="mt-3">
                          <MiniLine />
                        </div>
                        <div className="mt-2 flex items-center gap-1.5 text-[11px] font-semibold text-emerald-600">
                          <IconChartLine className="h-3.5 w-3.5" stroke={2} />
                          Tendance : +23 % sur 8 semaines
                        </div>
                      </div>
                      <div className="rounded-xl border border-slate-100 bg-white p-4 sm:col-span-3">
                        <p className="mb-2.5 text-xs font-semibold text-[#172554]">Dernières factures</p>
                        <ul className="divide-y divide-slate-100">
                          {FACTURES.map((f) => (
                            <li key={f.ref} className="flex items-center justify-between gap-2 py-2">
                              <div className="min-w-0">
                                <p className="truncate text-xs font-semibold text-[#172554]">
                                  {f.ref} · {f.client}
                                </p>
                                <p className="text-[11px] text-slate-500">
                                  {f.montant} <span className="text-slate-400">({f.eur})</span>
                                </p>
                              </div>
                              <span
                                className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                  f.statut === "Payée"
                                    ? "bg-emerald-50 text-emerald-600"
                                    : "bg-amber-50 text-amber-700"
                                }`}
                              >
                                {f.statut}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  )}

                  {tab === "bookly" && (
                    <div className="grid gap-3 sm:grid-cols-5 sm:gap-4">
                      <div className="rounded-xl border border-slate-100 bg-white p-4 sm:col-span-3">
                        <div className="mb-3 flex items-center justify-between">
                          <p className="text-xs font-semibold text-[#172554]">Créneaux du jour — jeudi 5 février</p>
                          <span className="flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-600">
                            <IconMailForward className="h-3 w-3" stroke={2} />
                            Rappel Gmail auto
                          </span>
                        </div>
                        <ul className="space-y-2">
                          {SLOTS.map((s) => (
                            <li
                              key={s.heure}
                              className="flex items-center gap-3 rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2.5"
                            >
                              <span className="flex items-center gap-1 text-xs font-bold text-[#172554]">
                                <IconClock className="h-3.5 w-3.5 text-[#F59E0B]" stroke={2} />
                                {s.heure}
                              </span>
                              <p className="min-w-0 flex-1 truncate text-xs text-slate-600">{s.label}</p>
                              <span
                                className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                  s.statut === "Confirmé" ? "bg-emerald-50 text-emerald-600" : "bg-amber-50 text-amber-700"
                                }`}
                              >
                                {s.statut}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                      <div className="rounded-xl border border-slate-100 bg-white p-4 sm:col-span-2">
                        <p className="mb-2.5 text-xs font-semibold text-[#172554]">Occupation de la semaine</p>
                        <MiniBars values={[55, 80, 70, 86, 62, 30]} color="#F59E0B" />
                        <div className="mt-2 flex justify-between text-[9px] font-medium text-slate-400">
                          {["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam"].map((d) => (
                            <span key={d}>{d}</span>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </motion.div>
              </AnimatePresence>
            </div>
          </div>

          {/* Légende */}
          <p className="mt-4 text-center text-xs font-medium text-slate-400">
            Aperçu interactif — cliquez sur les onglets pour explorer les 4 modules
          </p>
        </motion.div>
      </div>
    </section>
  )
}
