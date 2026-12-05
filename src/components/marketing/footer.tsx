import Link from "next/link"
import { IconMail, IconMapPin, IconOrbit, IconWorld } from "@tabler/icons-react"
import { OVYXORA_MODULES } from "@/lib/modules"

const PRODUIT_LIENS = [
  { label: "Tous les modules", href: "/modules" },
  { label: "Tarifs", href: "/pricing" },
  { label: "À propos", href: "/about" },
  { label: "Contact", href: "/contact" },
]

const CONNECT_LIENS = [
  { label: "Explorer les offres & services", href: "/connect" },
  { label: "Postuler sans inscription", href: "/connect" },
  { label: "Réserver un rendez-vous en ligne", href: "/connect" },
  { label: "Trouver un prestataire", href: "/connect" },
]

const LEGAL_LIENS = [
  { label: "Mentions légales", href: "/legal/mentions-legales" },
  { label: "Conditions générales (CGU)", href: "/legal/cgu" },
  { label: "Politique de confidentialité", href: "/legal/confidentialite" },
  { label: "Gestion des cookies", href: "/legal/cookies" },
]

/**
 * OVYXORA — Footer global du site public.
 * Marque, liens produit, pages dédiées des 4 modules, espace Connect et
 * pages légales. Utilisé sur toutes les pages publiques hors landing
 * (celle-ci conserve sa bannière CTA finale via landing-footer).
 */
export function Footer() {
  return (
    <footer className="border-t border-slate-100 bg-slate-50/70">
      <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <div className="grid gap-10 lg:grid-cols-6">
          {/* Marque */}
          <div className="lg:col-span-2">
            <Link href="/" className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#172554]">
                <IconOrbit className="h-5 w-5 text-[#F59E0B]" stroke={1.8} />
              </span>
              <span className="text-base font-bold tracking-tight text-[#172554]">
                OVYXORA
              </span>
            </Link>
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-slate-500">
              La suite SaaS tout-en-un propulsée par l&apos;IA : recrutement,
              facturation et réservations pour les organisations ambitieuses —
              et une vitrine sans inscription pour leurs clients.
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

          {/* Produit */}
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#172554]">
              Produit
            </p>
            <ul className="mt-4 space-y-2.5">
              {PRODUIT_LIENS.map((lien) => (
                <li key={lien.href}>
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

          {/* Modules */}
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#172554]">
              Modules
            </p>
            <ul className="mt-4 space-y-2.5">
              {OVYXORA_MODULES.map((module) => (
                <li key={module.slug}>
                  <Link
                    href={module.href}
                    className="text-sm text-slate-500 transition-colors hover:text-[#d97706]"
                  >
                    {module.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Espace Connect */}
          <div>
            <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.14em] text-[#172554]">
              <IconWorld className="h-3.5 w-3.5 text-[#F59E0B]" stroke={2} />
              Espace Connect
            </p>
            <ul className="mt-4 space-y-2.5">
              {CONNECT_LIENS.map((lien) => (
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

          {/* Légal */}
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#172554]">
              Légal
            </p>
            <ul className="mt-4 space-y-2.5">
              {LEGAL_LIENS.map((lien) => (
                <li key={lien.href}>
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
        </div>

        <div className="mt-12 flex flex-col items-center justify-between gap-3 border-t border-slate-200/80 pt-6 sm:flex-row">
          <p className="text-xs font-medium text-slate-400">
            © 2026 OVYXORA. Tous droits réservés.
          </p>
          <p className="text-xs font-medium text-slate-400">
            Conçu pour les organisations ambitieuses — propulsé par l&apos;IA.
          </p>
        </div>
      </div>
    </footer>
  )
}
