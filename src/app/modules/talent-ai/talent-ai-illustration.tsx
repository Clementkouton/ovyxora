"use client"

import { useState } from "react"
import {
  IconArrowRight,
  IconBrain,
  IconCheck,
  IconCircleCheck,
  IconMail,
  IconSparkles,
  IconUserPlus,
} from "@tabler/icons-react"
import { motion } from "framer-motion"

/**
 * OVYXORA — Illustration interactive du module Talent AI.
 * Pipeline Kanban haute fidélité (Nouveau → Entretien → Embauché) avec
 * scoring IA des candidatures et conversion « en Collaborateur » cliquable.
 * Codée 100 % React / Tailwind aux couleurs de la charte (#172554 / #F59E0B).
 */

interface Candidat {
  id: string
  initiales: string
  nom: string
  poste: string
  score: number
  competences: string[]
  colonne: "nouveau" | "entretien" | "embauche"
}

const CANDIDATS: Candidat[] = [
  {
    id: "fatou-kane",
    initiales: "FK",
    nom: "Fatou Kane",
    poste: "Assistante administrative",
    score: 84,
    competences: ["Excel", "Accueil client", "Rédaction"],
    colonne: "nouveau",
  },
  {
    id: "ibrahim-ba",
    initiales: "IB",
    nom: "Ibrahim Bâ",
    poste: "Commercial terrain",
    score: 72,
    competences: ["Prospection", "CRM"],
    colonne: "nouveau",
  },
  {
    id: "moussa-traore",
    initiales: "MT",
    nom: "Moussa Traoré",
    poste: "Développeur front-end",
    score: 91,
    competences: ["React", "TypeScript", "Tailwind"],
    colonne: "entretien",
  },
  {
    id: "aicha-ndiaye",
    initiales: "AN",
    nom: "Aïcha Ndiaye",
    poste: "Chargée marketing digital",
    score: 96,
    competences: ["SEO", "Copywriting", "Analytics"],
    colonne: "embauche",
  },
]

const COLONNES: Array<{ id: Candidat["colonne"]; titre: string; accent?: boolean }> = [
  { id: "nouveau", titre: "Nouveau" },
  { id: "entretien", titre: "Entretien" },
  { id: "embauche", titre: "Embauché", accent: true },
]

function pastilleScore(score: number): string {
  if (score >= 90) return "bg-[#F59E0B] text-white"
  if (score >= 80) return "bg-[#172554] text-white"
  return "bg-slate-200 text-slate-600"
}

function carteScore(score: number): { largeur: string; couleur: string } {
  if (score >= 90) return { largeur: "w-[96%]", couleur: "bg-[#F59E0B]" }
  if (score >= 80) return { largeur: "w-[84%]", couleur: "bg-[#172554]" }
  return { largeur: "w-[72%]", couleur: "bg-slate-300" }
}

export function TalentAiIllustration() {
  const [converti, setConverti] = useState(false)

  return (
    <div className="overflow-hidden rounded-[2rem] border border-slate-200 bg-gradient-to-b from-slate-50 to-white shadow-xl shadow-slate-900/10">
      {/* Barre supérieure */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-white/70 px-5 py-4 sm:px-7">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#172554]">
            <IconBrain className="h-4.5 w-4.5 text-[#F59E0B]" stroke={1.8} />
          </span>
          <div>
            <p className="text-sm font-bold text-[#172554]">
              Pipeline — Chargée marketing digital
            </p>
            <p className="text-xs text-slate-500">
              23 CV analysés cette semaine · score moyen 81/100
            </p>
          </div>
        </div>
        <span className="flex items-center gap-1.5 rounded-full bg-[#F59E0B]/10 px-3 py-1.5 text-xs font-bold text-[#d97706]">
          <IconSparkles className="h-3.5 w-3.5" stroke={2} />
          Scoring IA actif
        </span>
      </div>

      {/* Kanban */}
      <div className="grid gap-4 p-5 sm:grid-cols-3 sm:p-7">
        {COLONNES.map((colonne, indexColonne) => {
          const candidats = CANDIDATS.filter((c) => c.colonne === colonne.id)
          return (
            <motion.div
              key={colonne.id}
              initial={{ opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5, delay: indexColonne * 0.12 }}
              className={`rounded-2xl border p-4 ${
                colonne.accent
                  ? "border-[#F59E0B]/40 bg-[#FFF9EB]"
                  : "border-slate-200 bg-white"
              }`}
            >
              <div className="flex items-center justify-between">
                <p
                  className={`text-xs font-black uppercase tracking-wide ${
                    colonne.accent ? "text-[#d97706]" : "text-slate-500"
                  }`}
                >
                  {colonne.titre}
                </p>
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                    colonne.accent ? "bg-[#F59E0B] text-white" : "bg-slate-100 text-slate-500"
                  }`}
                >
                  {candidats.length}
                </span>
              </div>

              <div className="mt-3 flex flex-col gap-3">
                {candidats.map((candidat) => {
                  const barre = carteScore(candidat.score)
                  const cible = candidat.id === "aicha-ndiaye"
                  return (
                    <div
                      key={candidat.id}
                      className={`rounded-xl border bg-white p-3.5 shadow-sm transition-shadow hover:shadow-md ${
                        cible && converti
                          ? "border-emerald-300 ring-1 ring-emerald-200"
                          : "border-slate-200"
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#172554] text-[11px] font-black text-[#F59E0B]">
                          {candidat.initiales}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-[#172554]">
                            {candidat.nom}
                          </p>
                          <p className="truncate text-[11px] text-slate-500">
                            {candidat.poste}
                          </p>
                        </div>
                        <span
                          className={`ml-auto shrink-0 rounded-full px-2 py-0.5 text-[11px] font-black ${pastilleScore(candidat.score)}`}
                        >
                          {candidat.score}/100
                        </span>
                      </div>

                      <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                        <motion.div
                          initial={{ width: 0 }}
                          whileInView={{ width: barre.largeur }}
                          viewport={{ once: true }}
                          transition={{ duration: 0.9, delay: 0.3 }}
                          className={`h-full rounded-full ${barre.couleur}`}
                        />
                      </div>

                      <div className="mt-2.5 flex flex-wrap gap-1">
                        {candidat.competences.map((competence) => (
                          <span
                            key={competence}
                            className="rounded-md bg-slate-50 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 ring-1 ring-slate-200"
                          >
                            {competence}
                          </span>
                        ))}
                      </div>

                      {cible && (
                        <div className="mt-3 border-t border-slate-100 pt-3">
                          {converti ? (
                            <motion.div
                              initial={{ opacity: 0, scale: 0.92 }}
                              animate={{ opacity: 1, scale: 1 }}
                              transition={{ duration: 0.3 }}
                              className="flex flex-col gap-2"
                            >
                              <p className="flex items-center gap-1.5 text-xs font-bold text-emerald-600">
                                <IconCircleCheck className="h-4 w-4" stroke={2} />
                                Collaborateur créé
                              </p>
                              <p className="text-[11px] leading-snug text-slate-500">
                                Aïcha Ndiaye est maintenant visible dans
                                l&apos;onglet Équipe du shell Business.
                              </p>
                            </motion.div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConverti(true)}
                              className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#172554] px-3 py-2 text-xs font-bold text-white transition-all hover:bg-[#0F172A] hover:shadow-md"
                            >
                              <IconUserPlus className="h-3.5 w-3.5 text-[#F59E0B]" stroke={2} />
                              Convertir en Collaborateur
                              <IconArrowRight className="h-3.5 w-3.5 text-[#F59E0B]" stroke={2} />
                            </button>
                          )}
                        </div>
                      )}

                      {candidat.colonne === "entretien" && (
                        <p className="mt-2.5 flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
                          <IconMail className="h-3.5 w-3.5 text-[#F59E0B]" stroke={2} />
                          Invitation Gmail envoyée · jeudi 14 h
                        </p>
                      )}
                    </div>
                  )
                })}
              </div>
            </motion.div>
          )
        })}
      </div>

      {/* Légende */}
      <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 border-t border-slate-100 bg-white/70 px-5 py-4 text-xs text-slate-500">
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-[#F59E0B]" />
          Compatibilité ≥ 90 : priorité haute
        </span>
        <span className="flex items-center gap-1.5">
          <IconCheck className="h-3.5 w-3.5 text-[#F59E0B]" stroke={2.5} />
          Compétences extraites automatiquement des CV PDF
        </span>
      </div>
    </div>
  )
}
