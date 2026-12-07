"use client"

import {
  IconBriefcase,
  IconBuildingStore,
  IconCalendarEvent,
  IconDeviceLaptop,
  IconRocket,
  IconSchool,
  IconUsersGroup,
} from "@tabler/icons-react"
import { motion } from "framer-motion"
import { Reveal } from "@/components/landing/reveal"

const SECTEURS = [
  { label: "Agences Digitales", icon: IconDeviceLaptop },
  { label: "Cabinets de Recrutement", icon: IconUsersGroup },
  { label: "Salons & Instituts", icon: IconCalendarEvent },
  { label: "Cabinets de Conseil", icon: IconBriefcase },
  { label: "PME & Startups", icon: IconRocket },
  { label: "Centres de Formation", icon: IconSchool },
]

/**
 * Section 3 — Bandeau de confiance + secteurs cibles (défilement continu).
 */
export function LandingTrust() {
  const piste = [...SECTEURS, ...SECTEURS]

  return (
    <section id="fonctionnalites" className="border-y border-slate-100 bg-slate-50/70 py-12">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <Reveal className="text-center">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-slate-400">Conçu pour les équipes qui livrent vite</p>
        </Reveal>
      </div>

      {/* Défilement des secteurs — piste w-max clippée dans un rail w-full overflow-hidden :
          sans ce rail, la piste (12 pilules) pousse la largeur de la page horizontalement. */}
      <Reveal className="relative mt-8 w-full max-w-full overflow-hidden" y={16}>
        <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-16 bg-gradient-to-r from-[#f8fafc] to-transparent sm:w-28" />
        <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-16 bg-gradient-to-l from-[#f8fafc] to-transparent sm:w-28" />
        <motion.div
          className="flex w-max gap-3 sm:gap-4"
          animate={{ x: ["0%", "-50%"] }}
          transition={{ duration: 28, repeat: Infinity, ease: "linear" }}
        >
          {piste.map((s, i) => {
            const Icon = s.icon
            return (
              <div
                key={`${s.label}-${i}`}
                aria-hidden={i >= SECTEURS.length}
                className="flex shrink-0 items-center gap-2.5 rounded-full border border-slate-200 bg-white px-4 py-2.5 shadow-sm"
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#172554]/[0.07]">
                  <Icon className="h-4 w-4 text-[#172554]" stroke={1.8} />
                </span>
                <span className="whitespace-nowrap text-sm font-semibold text-[#172554]">{s.label}</span>
                <IconBuildingStore className="hidden h-3 w-3 text-[#F59E0B]" stroke={2} />
              </div>
            )
          })}
        </motion.div>
      </Reveal>
    </section>
  )
}
