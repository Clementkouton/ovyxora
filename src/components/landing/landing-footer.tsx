"use client"

import Link from "next/link"
import {
  IconArrowRight,
  IconMail,
  IconMapPin,
  IconOrbit,
  IconRocket,
  IconWorld,
} from "@tabler/icons-react"
import { motion } from "framer-motion"
import { Reveal } from "@/components/landing/reveal"

const COLONNES = [
  {
    titre: "Produit",
    liens: [
      { label: "Fonctionnalités", href: "#fonctionnalites" },
      { label: "Tarifs détaillés", href: "/pricing" },
      { label: "FAQ", href: "#faq" },
      { label: "Se connecter", href: "/login" },
    ],
  },
  {
    titre: "Modules",
    liens: [
      { label: "Talent AI", href: "/modules/talent-ai" },
      { label: "CashFlow AI", href: "/modules/cashflow-ai" },
      { label: "BooklyPro", href: "/modules/booklypro" },
      { label: "OVYXORA AI", href: "/modules/ovyxora-ai" },
    ],
  },
  {
    titre: "Espace Connect",
    liens: [
      { label: "Explorer les offres & services", href: "/connect" },
      { label: "Réserver un rendez-vous", href: "/connect" },
      { label: "Postuler à une offre", href: "/connect" },
      { label: "Trouver un prestataire", href: "/connect" },
    ],
  },
  {
    titre: "Entreprise & Légal",
    liens: [
      { label: "À propos", href: "/about" },
      { label: "Contact", href: "/contact" },
      { label: "Mentions légales", href: "/legal/mentions-legales" },
      { label: "Politique de confidentialité", href: "/legal/confidentialite" },
    ],
  },
]

/**
 * Section 9 — CTA final (bannière bleu nuit + motif géométrique ambre) et footer 4 colonnes.
 */
export function LandingFooter() {
  return (
    <footer className="relative">
      {/* CTA final */}
      <div className="mx-auto max-w-6xl px-4 pb-20 sm:px-6 lg:pb-24">
        <Reveal>
          <div className="relative overflow-hidden rounded-[2rem] bg-[#172554] px-6 py-14 text-center shadow-2xl shadow-slate-900/25 sm:px-12 sm:py-16">
            {/* Motif géométrique ambre */}
            <div className="pointer-events-none absolute inset-0" aria-hidden>
              <svg className="absolute inset-0 h-full w-full opacity-[0.12]" xmlns="http://www.w3.org/2000/svg">
                <defs>
                  <pattern id="ovyGrid" width="44" height="44" patternUnits="userSpaceOnUse">
                    <circle cx="22" cy="22" r="1.6" fill="#F59E0B" />
                    <circle cx="22" cy="22" r="10" fill="none" stroke="#F59E0B" strokeWidth="0.6" />
                  </pattern>
                </defs>
                <rect width="100%" height="100%" fill="url(#ovyGrid)" />
              </svg>
              <motion.div
                className="absolute -left-20 -top-24 h-72 w-72 rounded-full bg-[#F59E0B]/20 blur-3xl"
                animate={{ scale: [1, 1.15, 1] }}
                transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }}
              />
              <motion.div
                className="absolute -bottom-28 -right-16 h-80 w-80 rounded-full bg-[#F59E0B]/15 blur-3xl"
                animate={{ scale: [1.1, 1, 1.1] }}
                transition={{ duration: 7, repeat: Infinity, ease: "easeInOut" }}
              />
            </div>

            <div className="relative">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.08] px-3.5 py-1.5 text-xs font-bold uppercase tracking-wide text-[#F59E0B]">
                <IconRocket className="h-3.5 w-3.5" stroke={2} />
                Prêt au décollage
              </span>
              <h2 className="mx-auto mt-5 max-w-2xl text-3xl font-bold leading-tight tracking-tight text-white sm:text-4xl lg:text-[2.75rem]">
                Lancez votre organisation sur OVYXORA{" "}
                <span className="text-[#F59E0B]">aujourd’hui</span>
              </h2>
              <p className="mx-auto mt-4 max-w-xl text-base leading-relaxed text-slate-300">
                0 FCFA pour démarrer, 2 minutes pour configurer. Vos talents, vos finances et vos rendez-vous — enfin au
                même endroit.
              </p>
              <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
                <Link
                  href="/register"
                  className="flex w-full items-center justify-center gap-2 rounded-full bg-[#F59E0B] px-8 py-3.5 text-sm font-bold text-white shadow-lg shadow-amber-500/30 transition-all hover:-translate-y-0.5 hover:bg-[#fbbf24] sm:w-auto"
                >
                  Lancer OVYXORA gratuitement
                  <IconArrowRight className="h-4 w-4" stroke={2} />
                </Link>
                <Link
                  href="/connect"
                  className="flex w-full items-center justify-center gap-2 rounded-full border border-white/20 bg-white/[0.06] px-8 py-3.5 text-sm font-bold text-white transition-all hover:-translate-y-0.5 hover:bg-white/10 sm:w-auto"
                >
                  <IconWorld className="h-4 w-4 text-[#F59E0B]" stroke={2} />
                  Voir l’espace Connect
                </Link>
              </div>
              <p className="mt-5 text-xs font-medium text-slate-400">Sans carte bancaire · Sans engagement</p>
            </div>
          </div>
        </Reveal>
      </div>

      {/* Footer */}
      <div className="border-t border-slate-100 bg-slate-50/70">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
          <div className="grid gap-10 lg:grid-cols-6">
            {/* Marque */}
            <div className="lg:col-span-2">
              <Link href="/" className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#172554]">
                  <IconOrbit className="h-5 w-5 text-[#F59E0B]" stroke={1.8} />
                </span>
                <span className="text-base font-bold tracking-tight text-[#172554]">OVYXORA</span>
              </Link>
              <p className="mt-4 max-w-xs text-sm leading-relaxed text-slate-500">
                La suite SaaS tout-en-un propulsée par l’IA : recrutement, facturation et réservations pour les
                organisations ambitieuses — et une vitrine sans inscription pour leurs clients.
              </p>
              <div className="mt-4 space-y-1.5 text-xs text-slate-500">
                <p className="flex items-center gap-1.5">
                  <IconMail className="h-3.5 w-3.5 text-[#F59E0B]" stroke={2} />
                  contact@ovyxora.com
                </p>
                <p className="flex items-center gap-1.5">
                  <IconMapPin className="h-3.5 w-3.5 text-[#F59E0B]" stroke={2} />
                  Dakar · Abidjan · Paris
                </p>
              </div>
            </div>

            {/* Colonnes de liens */}
            {COLONNES.map((col) => (
              <div key={col.titre}>
                <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#172554]">{col.titre}</p>
                <ul className="mt-4 space-y-2.5">
                  {col.liens.map((lien) => (
                    <li key={lien.label}>
                      <Link
                        href={lien.href}
                        className="text-sm text-slate-500 transition-colors hover:text-[#d97706]"
                      >
                        {lien.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          <div className="mt-12 flex flex-col items-center justify-between gap-3 border-t border-slate-200/80 pt-6 sm:flex-row">
            <p className="text-xs font-medium text-slate-400">© 2026 OVYXORA. Tous droits réservés.</p>
            <p className="text-xs font-medium text-slate-400">
              Conçu pour les organisations ambitieuses — propulsé par l’IA.
            </p>
          </div>
        </div>
      </div>
    </footer>
  )
}
