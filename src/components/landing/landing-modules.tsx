"use client"

import {
  IconCalendarMonth,
  IconCash,
  IconCheck,
  IconCircleCheckFilled,
  IconClock,
  IconMailForward,
  IconMessageChatbot,
  IconRobot,
  IconSend,
  IconUsersGroup,
} from "@tabler/icons-react"
import { motion } from "framer-motion"
import { Reveal } from "@/components/landing/reveal"

/* ------------------------------------------------------------------ */
/* Widgets mini-UI embarqués                                           */
/* ------------------------------------------------------------------ */

function WidgetKanban() {
  return (
    <div className="mt-5 grid grid-cols-3 gap-2">
      {[
        { col: "Évaluation", cards: ["Moussa T. · 88/100", "Bineta F. · 85/100"], tone: "bg-slate-100 text-slate-600" },
        { col: "Entretien", cards: ["Fatou N. · 91/100"], tone: "bg-sky-50 text-sky-700" },
        { col: "Offre", cards: ["Awa D. · 94/100"], tone: "bg-amber-50 text-amber-700" },
      ].map((col) => (
        <div key={col.col} className="rounded-xl border border-slate-200/70 bg-white/80 p-2">
          <span className={`mb-1.5 inline-block rounded-full px-2 py-0.5 text-[9px] font-bold ${col.tone}`}>
            {col.col}
          </span>
          <div className="space-y-1.5">
            {col.cards.map((c) => (
              <div key={c} className="rounded-md bg-slate-50 px-2 py-1.5">
                <p className="truncate text-[10px] font-semibold text-[#172554]">{c}</p>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

function WidgetCashCurve() {
  return (
    <svg viewBox="0 0 260 64" className="mt-4 h-16 w-full" preserveAspectRatio="none" aria-hidden>
      <defs>
        <linearGradient id="bentoGradient" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#172554" stopOpacity="0.25" />
          <stop offset="100%" stopColor="#172554" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d="M0,50 C30,46 50,36 80,34 C110,32 130,24 160,20 C190,16 210,12 240,9 L260,7 L260,64 L0,64 Z" fill="url(#bentoGradient)" />
      <path
        d="M0,50 C30,46 50,36 80,34 C110,32 130,24 160,20 C190,16 210,12 240,9 L260,7"
        fill="none"
        stroke="#172554"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <circle cx="260" cy="7" r="3.5" fill="#F59E0B" />
    </svg>
  )
}

function WidgetSlots() {
  return (
    <div className="mt-4 space-y-2">
      {[
        { h: "09:00", label: "Consultation client", ok: true },
        { h: "11:30", label: "Réunion d’équipe", ok: true },
        { h: "14:00", label: "Entretien candidat", ok: false },
      ].map((s) => (
        <div key={s.h} className="flex items-center gap-2.5 rounded-lg border border-slate-200/70 bg-white/80 px-3 py-2">
          <IconClock className="h-3.5 w-3.5 text-[#F59E0B]" stroke={2} />
          <span className="text-xs font-bold text-[#172554]">{s.h}</span>
          <span className="min-w-0 flex-1 truncate text-[11px] text-slate-500">{s.label}</span>
          {s.ok && <IconCircleCheckFilled className="h-3.5 w-3.5 text-emerald-500" />}
        </div>
      ))}
    </div>
  )
}

function WidgetCopilot() {
  return (
    <div className="mt-4 space-y-2.5">
      <div className="ml-auto max-w-[85%] rounded-2xl rounded-br-md bg-[#172554] px-3.5 py-2.5">
        <p className="text-xs leading-relaxed text-slate-100">
          Combien de factures sont en retard ce mois ?
        </p>
      </div>
      <div className="max-w-[88%] rounded-2xl rounded-bl-md border border-slate-200/70 bg-white/90 px-3.5 py-2.5">
        <p className="text-xs leading-relaxed text-slate-700">
          <span className="font-bold text-[#172554]">3 factures</span> — 940 000 FCFA en attente. Réponse sécurisée selon
          votre rôle <span className="font-semibold text-[#d97706]">Financier</span>. Voulez-vous programmer les relances ?
        </p>
      </div>
      <div className="flex items-center gap-2 rounded-full border border-slate-200/70 bg-white/80 px-3 py-2">
        <IconRobot className="h-3.5 w-3.5 text-[#F59E0B]" stroke={1.8} />
        <span className="flex-1 text-[11px] text-slate-400">Posez votre question…</span>
        <IconSend className="h-3.5 w-3.5 text-[#172554]" stroke={2} />
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Section 5 — Bento grid des 4 modules                                */
/* ------------------------------------------------------------------ */

export function LandingModules() {
  return (
    <section id="modules" className="border-y border-slate-100 bg-slate-50/60 py-20 lg:py-28">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        {/* En-tête */}
        <Reveal className="mx-auto max-w-3xl text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#172554]/[0.06] px-3 py-1 text-xs font-bold uppercase tracking-wide text-[#172554]">
            <IconMessageChatbot className="h-3.5 w-3.5 text-[#F59E0B]" stroke={2} />
            Les 4 Modules
          </span>
          <h2 className="mt-4 text-3xl font-bold tracking-tight text-[#172554] sm:text-4xl lg:text-[2.75rem] lg:leading-tight">
            Quatre modules, <span className="text-[#F59E0B]">une suite cohérente</span>
          </h2>
          <p className="mt-4 text-base leading-relaxed text-slate-600 sm:text-lg">
            Activez ce dont vous avez besoin aujourd’hui, ajoutez le reste en un clic demain. Chaque module embarque
            l’intelligence OVYXORA et se synchronise avec les autres.
          </p>
        </Reveal>

        {/* Grille bento */}
        <div className="mt-14 grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Carte 1 — Talent AI (large) */}
          <Reveal className="lg:col-span-7">
            <div className="h-full rounded-3xl border border-slate-200 bg-gradient-to-br from-white to-slate-50 p-6 shadow-sm transition-shadow duration-300 hover:shadow-xl hover:shadow-slate-900/[0.07] sm:p-7">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#172554] shadow-md shadow-slate-900/20">
                    <IconUsersGroup className="h-5.5 w-5.5 text-[#F59E0B]" stroke={1.7} />
                  </span>
                  <div>
                    <h3 className="text-lg font-bold text-[#172554]">Talent AI</h3>
                    <p className="text-xs font-medium text-slate-500">Recrutement assisté par IA</p>
                  </div>
                </div>
                <span className="rounded-full bg-[#F59E0B]/10 px-2.5 py-1 text-[10px] font-bold text-[#d97706]">
                  Pipeline IA
                </span>
              </div>
              <p className="mt-4 text-sm leading-relaxed text-slate-600">
                Publiez vos offres, laissez l’IA trier les CV et attribuer un score de correspondance, puis déplacez les
                candidats dans votre pipeline visuel.
              </p>
              <WidgetKanban />
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <span className="flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1.5 text-[11px] font-bold text-[#d97706] ring-1 ring-[#F59E0B]/30">
                  <IconCircleCheckFilled className="h-3.5 w-3.5" />
                  94/100 Match — Awa Diop
                </span>
                <span className="flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1.5 text-[11px] font-semibold text-slate-600">
                  <IconCheck className="h-3 w-3 text-emerald-500" stroke={2.5} />
                  CV pré-triés automatiquement
                </span>
              </div>
            </div>
          </Reveal>

          {/* Carte 2 — CashFlow AI (large) */}
          <Reveal className="lg:col-span-5" delay={0.08}>
            <div className="h-full rounded-3xl border border-slate-200 bg-white p-6 shadow-sm transition-shadow duration-300 hover:shadow-xl hover:shadow-slate-900/[0.07] sm:p-7">
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#F59E0B] shadow-md shadow-amber-500/25">
                  <IconCash className="h-5.5 w-5.5 text-white" stroke={1.7} />
                </span>
                <div>
                  <h3 className="text-lg font-bold text-[#172554]">CashFlow AI</h3>
                  <p className="text-xs font-medium text-slate-500">Facturation & trésorerie</p>
                </div>
              </div>
              <p className="mt-4 text-sm leading-relaxed text-slate-600">
                Devis, factures multi-devises (FCFA / EUR / USD) et projection de trésorerie — relances automatiques incluses.
              </p>
              <div className="mt-4 rounded-xl border border-slate-200/70 bg-slate-50/70 p-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-bold text-[#172554]">FAC-2026-042</p>
                    <p className="text-[11px] text-slate-500">450 000 FCFA · ≈ 686 €</p>
                  </div>
                  <span className="flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-1 text-[10px] font-bold text-emerald-600">
                    <IconCheck className="h-3 w-3" stroke={2.5} />
                    Payée
                  </span>
                </div>
              </div>
              <WidgetCashCurve />
              <p className="mt-3 flex items-center gap-1.5 text-[11px] font-semibold text-emerald-600">
                <IconCircleCheckFilled className="h-3.5 w-3.5" />
                Trésorerie projetée : +23 % sur 8 semaines
              </p>
            </div>
          </Reveal>

          {/* Carte 3 — BooklyPro */}
          <Reveal className="lg:col-span-5" delay={0.05}>
            <div className="h-full rounded-3xl border border-slate-200 bg-white p-6 shadow-sm transition-shadow duration-300 hover:shadow-xl hover:shadow-slate-900/[0.07] sm:p-7">
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#172554] shadow-md shadow-slate-900/20">
                  <IconCalendarMonth className="h-5.5 w-5.5 text-[#F59E0B]" stroke={1.7} />
                </span>
                <div>
                  <h3 className="text-lg font-bold text-[#172554]">BooklyPro</h3>
                  <p className="text-xs font-medium text-slate-500">Réservations & agenda</p>
                </div>
              </div>
              <p className="mt-4 text-sm leading-relaxed text-slate-600">
                Vos clients réservent 24 h/24 depuis Connect. Vous validez, l’agenda se met à jour et les rappels partent seuls.
              </p>
              <WidgetSlots />
              <div className="mt-4">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#172554]/[0.06] px-3 py-1.5 text-[11px] font-bold text-[#172554]">
                  <IconMailForward className="h-3.5 w-3.5 text-[#F59E0B]" stroke={2} />
                  Rappel Gmail envoyé automatiquement
                </span>
              </div>
            </div>
          </Reveal>

          {/* Carte 4 — OVYXORA AI */}
          <Reveal className="lg:col-span-7" delay={0.1}>
            <div className="relative h-full overflow-hidden rounded-3xl bg-gradient-to-br from-[#172554] via-[#1e3a8a] to-[#172554] p-6 text-white shadow-xl shadow-slate-900/15 transition-transform duration-300 hover:-translate-y-0.5 sm:p-7">
              <div className="pointer-events-none absolute -right-14 -top-14 h-48 w-48 rounded-full bg-[#F59E0B]/20 blur-2xl" />
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#F59E0B] shadow-md shadow-amber-500/30">
                  <IconRobot className="h-5.5 w-5.5 text-white" stroke={1.7} />
                </span>
                <div>
                  <h3 className="text-lg font-bold">OVYXORA AI</h3>
                  <p className="text-xs font-medium text-slate-300">Copilote métier, réponses par rôle</p>
                </div>
                <motion.span
                  className="ml-auto flex h-2.5 w-2.5 rounded-full bg-[#F59E0B]"
                  animate={{ scale: [1, 1.5, 1], opacity: [1, 0.6, 1] }}
                  transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }}
                />
              </div>
              <p className="mt-4 text-sm leading-relaxed text-slate-200">
                Interrogez vos données en langage naturel : le copilote répond selon votre rôle — un Commercial ne voit
                jamais les marges, un Comptable ne modifie pas le pipeline RH.
              </p>
              <WidgetCopilot />
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  )
}
