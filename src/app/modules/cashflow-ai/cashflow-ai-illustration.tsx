"use client"

import { useState } from "react"
import {
  IconBellRinging,
  IconChartLine,
  IconPdf,
  IconReceipt2,
  IconSend,
  IconWallet,
} from "@tabler/icons-react"
import { motion } from "framer-motion"

/**
 * OVYXORA — Illustration interactive du module CashFlow AI.
 * Cartes KPI (CA encaissé, impayés, trésorerie nette), sélecteur d'horizon
 * 30 / 60 / 90 jours qui anime le graphique de prévisions et aperçu de
 * facture FAC-2026-084 au statut « Payée ». 100 % React / Tailwind, charte
 * bleu nuit #172554 / ambre #F59E0B.
 */

type Horizon = "30" | "60" | "90"

const PREVISIONS: Record<
  Horizon,
  { entrees: string; sorties: string; solde: string; barres: { entrees: number; sorties: number; solde: number } }
> = {
  "30": {
    entrees: "2,45 M FCFA",
    sorties: "1,52 M FCFA",
    solde: "+0,93 M FCFA",
    barres: { entrees: 62, sorties: 38, solde: 24 },
  },
  "60": {
    entrees: "5,10 M FCFA",
    sorties: "3,35 M FCFA",
    solde: "+1,75 M FCFA",
    barres: { entrees: 88, sorties: 58, solde: 45 },
  },
  "90": {
    entrees: "7,85 M FCFA",
    sorties: "5,42 M FCFA",
    solde: "+2,43 M FCFA",
    barres: { entrees: 100, sorties: 72, solde: 62 },
  },
}

const HORIZONS: Horizon[] = ["30", "60", "90"]

const KPIS = [
  {
    label: "CA encaissé (30 j)",
    valeur: "4 850 000 FCFA",
    note: "+12 % vs mois précédent",
    icon: IconChartLine,
  },
  {
    label: "Impayés",
    valeur: "620 000 FCFA",
    note: "3 factures en retard",
    icon: IconBellRinging,
  },
  {
    label: "Trésorerie nette",
    valeur: "3 975 000 FCFA",
    note: "Projection à 90 jours positive",
    icon: IconWallet,
  },
]

export function CashflowAiIllustration() {
  const [horizon, setHorizon] = useState<Horizon>("30")
  const previsions = PREVISIONS[horizon]

  return (
    <div className="overflow-hidden rounded-[2rem] border border-slate-200 bg-gradient-to-b from-slate-50 to-white shadow-xl shadow-slate-900/10">
      {/* Barre supérieure */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-white/70 px-5 py-4 sm:px-7">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#172554]">
            <IconReceipt2 className="h-4.5 w-4.5 text-[#F59E0B]" stroke={1.8} />
          </span>
          <div>
            <p className="text-sm font-bold text-[#172554]">
              Tableau de bord financier — Teranga Studio
            </p>
            <p className="text-xs text-slate-500">Devise principale : FCFA</p>
          </div>
        </div>
        <div className="flex items-center gap-1 rounded-full border border-slate-200 bg-white p-1">
          {HORIZONS.map((h) => (
            <button
              key={h}
              type="button"
              onClick={() => setHorizon(h)}
              aria-pressed={horizon === h}
              className={`rounded-full px-3 py-1 text-xs font-bold transition-all ${
                horizon === h
                  ? "bg-[#172554] text-white shadow"
                  : "text-slate-500 hover:text-[#172554]"
              }`}
            >
              {h} j
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-5 p-5 sm:p-7 lg:grid-cols-5">
        {/* Colonne gauche : KPI + prévisions */}
        <div className="flex flex-col gap-5 lg:col-span-3">
          {/* KPI */}
          <div className="grid gap-3 sm:grid-cols-3">
            {KPIS.map((kpi, index) => {
              const Icon = kpi.icon
              return (
                <motion.div
                  key={kpi.label}
                  initial={{ opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.45, delay: index * 0.1 }}
                  className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
                >
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#172554]/[0.08]">
                    <Icon className="h-4 w-4 text-[#172554]" stroke={2} />
                  </span>
                  <p className="mt-2.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    {kpi.label}
                  </p>
                  <p className="mt-1 text-base font-black tracking-tight text-[#172554] sm:text-lg">
                    {kpi.valeur}
                  </p>
                  <p className="mt-1 text-[11px] font-medium text-[#d97706]">
                    {kpi.note}
                  </p>
                </motion.div>
              )
            })}
          </div>

          {/* Prévisions de trésorerie */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-bold text-[#172554]">
                Prévisions de trésorerie — horizon {horizon} jours
              </p>
              <span className="rounded-full bg-[#F59E0B]/10 px-2.5 py-1 text-[11px] font-bold text-[#d97706]">
                Solde prévisionnel : {previsions.solde}
              </span>
            </div>

            <div className="mt-5 flex h-44 items-end justify-around gap-6 px-2 sm:gap-10">
              {[
                { label: "Entrées attendues", valeur: previsions.entrees, hauteur: previsions.barres.entrees, couleur: "bg-[#172554]" },
                { label: "Sorties prévues", valeur: previsions.sorties, hauteur: previsions.barres.sorties, couleur: "bg-slate-300" },
                { label: "Solde net", valeur: previsions.solde, hauteur: previsions.barres.solde, couleur: "bg-[#F59E0B]" },
              ].map((barre) => (
                <div
                  key={barre.label}
                  className="flex h-full w-20 flex-col items-center justify-end gap-2 sm:w-24"
                >
                  <span className="text-[11px] font-black text-[#172554]">
                    {barre.valeur}
                  </span>
                  <motion.div
                    key={`${horizon}-${barre.label}`}
                    initial={{ height: 0 }}
                    animate={{ height: `${barre.hauteur}%` }}
                    transition={{ duration: 0.6, ease: "easeOut" }}
                    className={`w-full rounded-t-xl ${barre.couleur}`}
                  />
                  <span className="text-center text-[10px] font-semibold leading-tight text-slate-500">
                    {barre.label}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Colonne droite : aperçu facture */}
        <motion.div
          initial={{ opacity: 0, x: 24 }}
          whileInView={{ opacity: 1, x: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.55, delay: 0.15 }}
          className="lg:col-span-2"
        >
          <div className="flex h-full flex-col rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3.5">
              <p className="text-sm font-bold text-[#172554]">FAC-2026-084</p>
              <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-black text-emerald-600 ring-1 ring-emerald-200">
                Payée
              </span>
            </div>
            <div className="flex-1 space-y-3 px-4 py-4 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-500">Client</span>
                <span className="font-semibold text-[#172554]">Studio Ndar</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-500">Montant TTC</span>
                <span className="font-black text-[#172554]">450 000 FCFA</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-500">Émise le</span>
                <span className="font-semibold text-[#172554]">12/12/2025</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-500">Encaissée le</span>
                <span className="font-semibold text-emerald-600">18/12/2025</span>
              </div>
              <div className="space-y-2 rounded-xl bg-slate-50 p-3 ring-1 ring-slate-100">
                <p className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600">
                  <IconPdf className="h-3.5 w-3.5 text-[#F59E0B]" stroke={2} />
                  PDF professionnel généré
                </p>
                <p className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600">
                  <IconSend className="h-3.5 w-3.5 text-[#F59E0B]" stroke={2} />
                  Envoyée par Gmail le jour de l&apos;émission
                </p>
                <p className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600">
                  <IconBellRinging className="h-3.5 w-3.5 text-[#F59E0B]" stroke={2} />
                  Relance IA armée si impayée à 15 jours
                </p>
              </div>
            </div>
            <div className="border-t border-slate-100 px-4 py-3">
              <p className="text-center text-[11px] font-medium text-slate-500">
                Chaque facture suit le même cycle : devis → facture → relance →
                encaissement.
              </p>
            </div>
          </div>
        </motion.div>
      </div>
    </div>
  )
}
