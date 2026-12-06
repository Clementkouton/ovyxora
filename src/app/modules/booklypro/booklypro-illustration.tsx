"use client"

import { useState } from "react"
import {
  IconBellRinging,
  IconCalendarEvent,
  IconCircleCheck,
  IconClock,
  IconMail,
  IconReceipt2,
} from "@tabler/icons-react"
import { motion } from "framer-motion"

/**
 * OVYXORA — Illustration interactive du module BooklyPro.
 * Agenda hebdomadaire coloré par statut (confirmé / en attente / libre),
 * disponibilités du prestataire, badge « Rappel Gmail envoyé » et pont
 * facturation automatique vers CashFlow AI. 100 % React / Tailwind,
 * charte bleu nuit #172554 / ambre #F59E0B.
 */

type Statut = "confirme" | "attente" | "libre"

interface Creneau {
  id: string
  jour: string
  heure: string
  client: string
  statut: Statut
}

const JOURS = ["Lun 15", "Mar 16", "Mer 17", "Jeu 18", "Ven 19"]

const CRENEAUX_INITIAUX: Creneau[] = [
  { id: "lun-9", jour: "Lun 15", heure: "09:00", client: "Awa Diop", statut: "confirme" },
  { id: "lun-14", jour: "Lun 15", heure: "14:00", client: "Khady Sow", statut: "attente" },
  { id: "mar-10", jour: "Mar 16", heure: "10:30", client: "Mariam Bâ", statut: "confirme" },
  { id: "mer-9", jour: "Mer 17", heure: "09:00", client: "Cheikh Fall", statut: "attente" },
  { id: "mer-15", jour: "Mer 17", heure: "15:00", client: "Fatou Ka", statut: "confirme" },
  { id: "jeu-11", jour: "Jeu 18", heure: "11:00", client: "Awa Diop", statut: "confirme" },
  { id: "ven-9", jour: "Ven 19", heure: "09:30", client: "Créneau libre", statut: "libre" },
]

const SERVICES = [
  { nom: "Coiffure & soin", duree: "45 min", prix: "15 000 FCFA" },
  { nom: "Conseil image", duree: "30 min", prix: "25 000 FCFA" },
  { nom: "Formation express", duree: "90 min", prix: "50 000 FCFA" },
]

const STYLES_STATUT: Record<Statut, string> = {
  confirme: "border-[#172554]/30 bg-[#172554]/[0.06] text-[#172554]",
  attente: "border-[#F59E0B]/50 bg-[#F59E0B]/[0.10] text-[#92400E]",
  libre: "border-dashed border-slate-300 bg-white text-slate-400",
}

const LABEL_STATUT: Record<Statut, string> = {
  confirme: "Confirmé",
  attente: "En attente",
  libre: "Libre",
}

export function BooklyproIllustration() {
  const [creneaux, setCreneaux] = useState<Creneau[]>(CRENEAUX_INITIAUX)
  const [rappelsEnvoyes, setRappelsEnvoyes] = useState<string[]>([])

  /** Confirme un créneau « en attente » et programme les rappels Gmail. */
  const confirmer = (id: string) => {
    setCreneaux((precedents) =>
      precedents.map((creneau) =>
        creneau.id === id ? { ...creneau, statut: "confirme" } : creneau
      )
    )
    setRappelsEnvoyes((precedents) =>
      precedents.includes(id) ? precedents : [...precedents, id]
    )
  }

  const confirmes = creneaux.filter((c) => c.statut === "confirme").length

  return (
    <div className="overflow-hidden rounded-[2rem] border border-slate-200 bg-gradient-to-b from-slate-50 to-white shadow-xl shadow-slate-900/10">
      {/* Barre supérieure */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-white/70 px-5 py-4 sm:px-7">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#172554]">
            <IconCalendarEvent className="h-4.5 w-4.5 text-[#F59E0B]" stroke={1.8} />
          </span>
          <div>
            <p className="text-sm font-bold text-[#172554]">
              Semaine du 15 au 19 — Ndeye F., prestataire
            </p>
            <p className="text-xs text-slate-500">
              {confirmes} rendez-vous confirmés · taux de remplissage{" "}
              {Math.round((confirmes / creneaux.length) * 100)} %
            </p>
          </div>
        </div>
        <span className="flex items-center gap-1.5 rounded-full bg-[#F59E0B]/10 px-3 py-1.5 text-xs font-bold text-[#d97706]">
          <IconBellRinging className="h-3.5 w-3.5" stroke={2} />
          Rappels automatiques 24 h &amp; 1 h
        </span>
      </div>

      <div className="grid gap-5 p-5 sm:p-7 lg:grid-cols-5">
        {/* Agenda hebdomadaire */}
        <div className="lg:col-span-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3">
            {JOURS.map((jour, indexJour) => {
              const creneauxJour = creneaux.filter((c) => c.jour === jour)
              return (
                <motion.div
                  key={jour}
                  initial={{ opacity: 0, y: 18 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.45, delay: indexJour * 0.08 }}
                  className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm"
                >
                  <p className="text-xs font-black uppercase tracking-wide text-slate-500">
                    {jour}
                  </p>
                  <div className="mt-2.5 flex flex-col gap-2">
                    {creneauxJour.length === 0 && (
                      <p className="rounded-lg border border-dashed border-slate-200 px-2.5 py-2 text-[11px] text-slate-400">
                        Journée bloquée (congés)
                      </p>
                    )}
                    {creneauxJour.map((creneau) => (
                      <button
                        key={creneau.id}
                        type="button"
                        disabled={creneau.statut !== "attente"}
                        onClick={() => confirmer(creneau.id)}
                        className={`rounded-xl border px-3 py-2.5 text-left transition-all ${
                          STYLES_STATUT[creneau.statut]
                        } ${
                          creneau.statut === "attente"
                            ? "cursor-pointer hover:-translate-y-0.5 hover:shadow-md"
                            : "cursor-default"
                        }`}
                      >
                        <span className="flex items-center justify-between gap-2">
                          <span className="flex items-center gap-1.5 text-xs font-black">
                            <IconClock className="h-3.5 w-3.5" stroke={2} />
                            {creneau.heure}
                          </span>
                          <span className="text-[10px] font-bold uppercase tracking-wide opacity-70">
                            {LABEL_STATUT[creneau.statut]}
                          </span>
                        </span>
                        <span className="mt-1 block truncate text-xs font-semibold">
                          {creneau.client}
                        </span>
                        {creneau.statut === "attente" && (
                          <span className="mt-1 block text-[10px] font-semibold text-[#d97706]">
                            Cliquez pour confirmer →
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                </motion.div>
              )
            })}
          </div>

          {rappelsEnvoyes.length > 0 && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="mt-4 flex flex-wrap items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700"
            >
              <IconMail className="h-4.5 w-4.5 text-emerald-500" stroke={2} />
              <span className="font-semibold">
                Rappel Gmail envoyé — programmé 24 h puis 1 h avant chaque
                nouveau rendez-vous confirmé ({rappelsEnvoyes.length}{" "}
                planifié{rappelsEnvoyes.length > 1 ? "s" : ""}).
              </span>
            </motion.div>
          )}
        </div>

        {/* Panneau prestataire */}
        <motion.div
          initial={{ opacity: 0, x: 24 }}
          whileInView={{ opacity: 1, x: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.55, delay: 0.15 }}
          className="lg:col-span-2"
        >
          <div className="flex h-full flex-col gap-4">
            {/* Catalogue de services */}
            <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="border-b border-slate-100 px-4 py-3">
                <p className="text-sm font-bold text-[#172554]">
                  Catalogue de services
                </p>
                <p className="text-[11px] text-slate-500">
                  Disponibles sur votre vitrine OVYXORA Connect
                </p>
              </div>
              <div className="space-y-2.5 px-4 py-3.5">
                {SERVICES.map((service) => (
                  <div
                    key={service.nom}
                    className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2.5 ring-1 ring-slate-100"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-[#172554]">
                        {service.nom}
                      </p>
                      <p className="flex items-center gap-1 text-[11px] text-slate-500">
                        <IconClock className="h-3 w-3" stroke={2} />
                        {service.duree}
                      </p>
                    </div>
                    <span className="shrink-0 text-xs font-black text-[#d97706]">
                      {service.prix}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Pont facturation */}
            <div className="rounded-2xl border border-[#F59E0B]/40 bg-[#FFF9EB] p-4">
              <p className="flex items-center gap-2 text-sm font-bold text-[#92400E]">
                <IconReceipt2 className="h-4.5 w-4.5 text-[#F59E0B]" stroke={2} />
                Pont CashFlow AI automatique
              </p>
              <p className="mt-2 text-xs leading-relaxed text-[#92400E]/90">
                Dès qu&apos;une prestation est confirmée, la facture est
                préparée dans CashFlow AI avec le client, le service et le
                tarif — prête à être envoyée en PDF.
              </p>
              <p className="mt-2.5 flex items-center gap-1.5 text-[11px] font-bold text-emerald-600">
                <IconCircleCheck className="h-3.5 w-3.5" stroke={2} />
                3 factures générées cette semaine sans saisie
              </p>
            </div>
          </div>
        </motion.div>
      </div>

      {/* Légende */}
      <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 border-t border-slate-100 bg-white/70 px-5 py-4 text-xs text-slate-500">
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-[#172554]/60" /> Confirmé
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-[#F59E0B]/60" /> En attente — cliquez
          pour confirmer
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm border border-dashed border-slate-300 bg-white" />
          Libre — réservable via Connect
        </span>
      </div>
    </div>
  )
}
