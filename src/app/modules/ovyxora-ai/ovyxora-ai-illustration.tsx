"use client"

import { useState } from "react"
import {
  IconBellRinging,
  IconCalendarEvent,
  IconLock,
  IconRobot,
  IconSend,
  IconUserStar,
} from "@tabler/icons-react"
import { AnimatePresence, motion } from "framer-motion"

/**
 * OVYXORA — Illustration interactive du module OVYXORA AI.
 * Simulateur de copilote : sélectionnez un rôle (Responsable RH, Responsable
 * Finance, Collaborateur-Prestataire) et observez les réponses contextuelles
 * — y compris les questions bloquées par l'isolation RBAC. 100 % React /
 * Tailwind, charte bleu nuit #172554 / ambre #F59E0B.
 */

interface Reponse {
  /** Question posée par l'utilisateur simulé. */
  question: string
  /** Réponse du copilote si la question est autorisée. */
  reponse?: string
  /** Données sourcées affichées sous la réponse. */
  sources?: string[]
  /** Question bloquée par le RBAC (motif de refus). */
  bloque?: string
}

interface RoleSimule {
  id: "rh" | "finance" | "prestataire"
  label: string
  apercu: string
  icon: typeof IconUserStar
  echanges: Reponse[]
}

const ROLES: RoleSimule[] = [
  {
    id: "rh",
    label: "Responsable RH",
    apercu: "Candidatures & entretiens",
    icon: IconUserStar,
    echanges: [
      {
        question: "Compare les meilleurs candidats pour le poste de développeur front-end.",
        reponse:
          "Sur les 14 CV analysés, deux profils dépassent 89/100 de compatibilité. Moussa Traoré domine sur React et TypeScript ; Omar Sy est plus solide en intégration CSS mais moins autonome sur les tests.",
        sources: [
          "Moussa Traoré — 91/100 — React · TypeScript · Tailwind",
          "Omar Sy — 89/100 — Vue · CSS · Figma",
        ],
      },
      {
        question: "Quels entretiens sont planifiés cette semaine ?",
        reponse:
          "2 entretiens prévus : Moussa Traoré (jeudi 14 h, visio) et Awa Diop (vendredi 10 h, présentiel). Les convocations Gmail ont été envoyées.",
      },
      {
        question: "Quel est le solde de trésorerie de l'organisation ?",
        bloque:
          "Accès refusé : votre rôle Responsable RH ne couvre pas les données financières du module CashFlow AI.",
      },
    ],
  },
  {
    id: "finance",
    label: "Responsable Finance",
    apercu: "Trésorerie & relances",
    icon: IconBellRinging,
    echanges: [
      {
        question: "Qui n'a pas payé depuis plus de 30 jours ?",
        reponse:
          "Une seule facture dépasse 30 jours de retard. J'ai préparé un brouillon de relance courtois mentionnant l'échéance du 15/11/2025 — prêt à être envoyé après votre validation.",
        sources: [
          "FAC-2026-071 · Studio Ndar · 320 000 FCFA · 34 jours de retard",
        ],
      },
      {
        question: "Résume ma trésorerie du mois.",
        reponse:
          "CA encaissé de 4,85 M FCFA (+12 % sur un mois), 620 000 FCFA d'impayés sur 3 factures et un solde prévisionnel positif de +2,43 M FCFA à 90 jours.",
      },
      {
        question: "Montre-moi les CV reçus cette semaine.",
        bloque:
          "Accès refusé : les candidatures relèvent du module Talent AI, réservé aux rôles Propriétaire, Administrateur et Responsable RH.",
      },
    ],
  },
  {
    id: "prestataire",
    label: "Collaborateur-Prestataire",
    apercu: "Son propre agenda",
    icon: IconCalendarEvent,
    echanges: [
      {
        question: "Quels sont mes rendez-vous de demain ?",
        reponse:
          "Mardi 16 : un seul rendez-vous — Mariam Bâ, conseil image, 10 h 30 (45 min · 25 000 FCFA). Rappel programmé à 10 h 30 la veille et 1 h avant.",
      },
      {
        question: "Fais un résumé de mon agenda de la semaine.",
        reponse:
          "Semaine du 15 au 19 : 4 rendez-vous confirmés et 1 en attente de confirmation client. Mercredi est votre journée la plus chargée avec 2 prestations.",
      },
      {
        question: "Combien de salariés compte l'organisation ?",
        bloque:
          "Accès refusé : la liste des collaborateurs est réservée aux rôles Propriétaire et Administrateur.",
      },
    ],
  },
]

export function OvyxoraAiIllustration() {
  const [roleActif, setRoleActif] = useState<RoleSimule["id"]>("rh")
  const role = ROLES.find((r) => r.id === roleActif) as RoleSimule
  const IconeRole = role.icon

  return (
    <div className="overflow-hidden rounded-[2rem] border border-slate-200 bg-gradient-to-b from-slate-50 to-white shadow-xl shadow-slate-900/10">
      {/* Barre supérieure : sélecteur de rôle */}
      <div className="border-b border-slate-100 bg-white/70 px-5 py-4 sm:px-7">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#172554]">
              <IconRobot className="h-4.5 w-4.5 text-[#F59E0B]" stroke={1.8} />
            </span>
            <div>
              <p className="text-sm font-bold text-[#172554]">
                Copilote OVYXORA AI — simulateur de rôles
              </p>
              <p className="text-xs text-slate-500">
                Choisissez un rôle : les réponses et les blocages changent.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1 rounded-full border border-slate-200 bg-white p-1">
            {ROLES.map((r) => {
              const Icone = r.icon
              const actif = r.id === roleActif
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setRoleActif(r.id)}
                  aria-pressed={actif}
                  className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold transition-all ${
                    actif
                      ? "bg-[#172554] text-white shadow"
                      : "text-slate-500 hover:text-[#172554]"
                  }`}
                >
                  <Icone
                    className={`h-3.5 w-3.5 ${actif ? "text-[#F59E0B]" : "text-slate-400"}`}
                    stroke={2}
                  />
                  <span className="whitespace-nowrap">
                    {r.label === "Collaborateur-Prestataire" ? "Prestataire" : r.label}
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      </div>

      <div className="grid gap-5 p-5 sm:p-7 lg:grid-cols-4">
        {/* Conversation */}
        <div className="lg:col-span-3">
          <AnimatePresence mode="wait">
            <motion.div
              key={roleActif}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ duration: 0.3 }}
              className="space-y-4"
            >
              {role.echanges.map((echange, index) => (
                <div key={echange.question} className="space-y-2.5">
                  {/* Question */}
                  <div className="flex justify-end">
                    <div className="max-w-[85%] rounded-2xl rounded-br-md bg-[#172554] px-4 py-3 text-sm font-medium text-white shadow-md shadow-slate-900/10">
                      {echange.question}
                    </div>
                  </div>
                  {/* Réponse ou blocage */}
                  <div className="flex justify-start">
                    {echange.bloque ? (
                      <div className="max-w-[90%] rounded-2xl rounded-bl-md border border-red-200 bg-red-50 px-4 py-3 ring-1 ring-red-100">
                        <p className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wide text-red-600">
                          <IconLock className="h-3.5 w-3.5" stroke={2.2} />
                          Isolation RBAC
                        </p>
                        <p className="mt-1.5 text-sm leading-relaxed text-red-700">
                          {echange.bloque}
                        </p>
                      </div>
                    ) : (
                      <div className="max-w-[90%] rounded-2xl rounded-bl-md border border-slate-200 bg-white px-4 py-3 shadow-sm">
                        <p className="text-sm leading-relaxed text-slate-700">
                          {echange.reponse}
                        </p>
                        {echange.sources && (
                          <div className="mt-2.5 flex flex-col gap-1.5">
                            {echange.sources.map((source) => (
                              <p
                                key={source}
                                className="flex items-start gap-1.5 rounded-lg bg-slate-50 px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 ring-1 ring-slate-100"
                              >
                                <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-[#F59E0B]" />
                                {source}
                              </p>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                  {index === role.echanges.length - 1 && (
                    <p className="pt-1 text-center text-[11px] font-medium text-slate-400">
                      Fin de la démonstration pour le rôle « {role.label} »
                    </p>
                  )}
                </div>
              ))}
            </motion.div>
          </AnimatePresence>

          {/* Champ de saisie décoratif */}
          <div className="mt-6 flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2.5">
            <IconSend className="h-4 w-4 shrink-0 text-slate-400" stroke={2} />
            <p className="text-sm text-slate-400">
              Posez votre question à OVYXORA AI…
            </p>
            <span className="ml-auto rounded-full bg-[#F59E0B]/10 px-2.5 py-1 text-[10px] font-bold text-[#d97706]">
              Démo
            </span>
          </div>
        </div>

        {/* Panneau permissions */}
        <div className="lg:col-span-1">
          <div className="flex h-full flex-col gap-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#172554]">
                  <IconeRole className="h-4.5 w-4.5 text-[#F59E0B]" stroke={1.8} />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-[#172554]">
                    {role.label}
                  </p>
                  <p className="text-[11px] text-slate-500">{role.apercu}</p>
                </div>
              </div>
              <p className="mt-3 text-xs leading-relaxed text-slate-600">
                Le copilote hérite des permissions exactes de ce rôle : mêmes
                modules, mêmes cloisonnements, mêmes données visibles.
              </p>
            </div>

            <div className="rounded-2xl border border-[#F59E0B]/40 bg-[#FFF9EB] p-4">
              <p className="flex items-center gap-2 text-sm font-bold text-[#92400E]">
                <IconLock className="h-4 w-4 text-[#F59E0B]" stroke={2} />
                Ce rôle ne peut pas
              </p>
              <p className="mt-2 text-xs leading-relaxed text-[#92400E]/90">
                {roleActif === "rh" &&
                  "Consulter la trésorerie, les factures ou les relances du module CashFlow AI."}
                {roleActif === "finance" &&
                  "Accéder aux candidatures, aux CV et au pipeline de recrutement de Talent AI."}
                {roleActif === "prestataire" &&
                  "Voir la liste des collaborateurs ni la trésorerie de l'organisation."}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                Permissions en direct
              </p>
              <div className="mt-2.5 space-y-2 text-xs">
                <p className="flex items-center justify-between">
                  <span className="text-slate-600">Modules autorisés</span>
                  <span className="font-bold text-emerald-600">OK</span>
                </p>
                <p className="flex items-center justify-between">
                  <span className="text-slate-600">Données hors périmètre</span>
                  <span className="font-bold text-red-500">Bloqué</span>
                </p>
                <p className="flex items-center justify-between">
                  <span className="text-slate-600">Journalisation des accès</span>
                  <span className="font-bold text-emerald-600">Actif</span>
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
