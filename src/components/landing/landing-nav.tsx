"use client"

import Link from "next/link"
import { useEffect, useState } from "react"
import { IconMenu2, IconOrbit, IconX } from "@tabler/icons-react"
import { AnimatePresence, motion } from "framer-motion"

const NAV_LINKS = [
  { label: "Fonctionnalités", href: "#fonctionnalites" },
  { label: "Les 4 Modules", href: "#modules" },
  { label: "Espace Connect", href: "#espaces" },
  { label: "Tarifs", href: "#tarifs" },
  { label: "FAQ", href: "#faq" },
]

/**
 * Section 1 — Navigation flottante glassmorphism (style Saazio).
 * Logo OVYXORA (orbite bleu nuit / ambre), liens d'ancrage, actions Business & Connect.
 */
export function LandingNav() {
  const [scrolled, setScrolled] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 16)
    onScroll()
    window.addEventListener("scroll", onScroll, { passive: true })
    return () => window.removeEventListener("scroll", onScroll)
  }, [])

  return (
    <header className="fixed inset-x-0 top-0 z-50 px-4 pt-4">
      <motion.nav
        initial={{ y: -64, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.6, ease: "easeOut" }}
        className={`mx-auto flex max-w-6xl items-center justify-between gap-4 rounded-2xl border px-4 py-3 transition-all duration-300 lg:px-6 ${
          scrolled
            ? "border-slate-200/80 bg-white/85 shadow-lg shadow-slate-900/5 backdrop-blur-xl"
            : "border-white/50 bg-white/60 shadow-sm backdrop-blur-md"
        }`}
      >
        {/* Logo */}
        <Link href="/" className="flex shrink-0 items-center gap-2.5" aria-label="OVYXORA — Accueil">
          <span className="relative flex h-9 w-9 items-center justify-center rounded-xl bg-[#172554] shadow-md shadow-slate-900/20">
            <IconOrbit className="h-5 w-5 text-[#F59E0B]" stroke={1.8} />
            <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-[#F59E0B]" />
          </span>
          <span className="flex flex-col leading-none">
            <span className="text-base font-bold tracking-tight text-[#172554]">OVYXORA</span>
            <span className="mt-0.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-500">
              Business Suite
            </span>
          </span>
        </Link>

        {/* Liens d'ancrage (desktop) */}
        <div className="hidden items-center gap-1 lg:flex">
          {NAV_LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="rounded-lg px-3 py-2 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-[#172554]"
            >
              {link.label}
            </Link>
          ))}
        </div>

        {/* Actions (desktop) */}
        <div className="hidden items-center gap-1.5 lg:flex">
          <Link
            href="/connect"
            className="rounded-lg px-3 py-2 text-sm font-medium text-slate-600 transition-colors hover:text-[#172554]"
          >
            Explorer les offres &amp; services
          </Link>
          <Link
            href="/login"
            className="rounded-lg px-3 py-2 text-sm font-semibold text-[#172554] transition-colors hover:bg-slate-100"
          >
            Se connecter
          </Link>
          <Link
            href="/register"
            className="rounded-full bg-[#F59E0B] px-4 py-2 text-sm font-semibold text-white shadow-md shadow-amber-500/30 transition-all hover:-translate-y-0.5 hover:bg-[#d97706] hover:shadow-lg hover:shadow-amber-500/40"
          >
            Démarrer gratuitement
          </Link>
        </div>

        {/* Bouton mobile */}
        <button
          type="button"
          onClick={() => setMobileOpen((v) => !v)}
          className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-[#172554] lg:hidden"
          aria-label={mobileOpen ? "Fermer le menu" : "Ouvrir le menu"}
        >
          {mobileOpen ? <IconX className="h-5 w-5" stroke={1.8} /> : <IconMenu2 className="h-5 w-5" stroke={1.8} />}
        </button>
      </motion.nav>

      {/* Menu mobile */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.25 }}
            className="mx-auto mt-2 max-w-6xl rounded-2xl border border-slate-200 bg-white/95 p-4 shadow-xl backdrop-blur-xl lg:hidden"
          >
            <div className="flex flex-col gap-1">
              {NAV_LINKS.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  onClick={() => setMobileOpen(false)}
                  className="rounded-lg px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-100 hover:text-[#172554]"
                >
                  {link.label}
                </Link>
              ))}
            </div>
            <div className="mt-3 flex flex-col gap-1.5 border-t border-slate-100 pt-3">
              <Link
                href="/connect"
                onClick={() => setMobileOpen(false)}
                className="rounded-lg px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-100"
              >
                Explorer les offres &amp; services
              </Link>
              <Link
                href="/login"
                onClick={() => setMobileOpen(false)}
                className="rounded-lg px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-100"
              >
                Se connecter
              </Link>
              <Link
                href="/register"
                onClick={() => setMobileOpen(false)}
                className="mt-1 rounded-full bg-[#F59E0B] px-4 py-2.5 text-center text-sm font-semibold text-white shadow-md shadow-amber-500/30"
              >
                Démarrer gratuitement
              </Link>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  )
}
