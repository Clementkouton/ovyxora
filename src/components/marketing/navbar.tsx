"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { useEffect, useState } from "react"
import {
  IconArrowRight,
  IconChevronDown,
  IconGridDots,
  IconLayoutGrid,
  IconMenu2,
  IconOrbit,
} from "@tabler/icons-react"
import { AnimatePresence, motion } from "framer-motion"
import { Sheet } from "@/components/ui/sheet"
import { OVYXORA_MODULES } from "@/lib/modules"

const NAV_LINKS = [
  { label: "Accueil", href: "/" },
  { label: "Tarifs", href: "/pricing" },
  { label: "À propos", href: "/about" },
  { label: "Contact", href: "/contact" },
] as const

/**
 * OVYXORA — Barre de navigation publique principale.
 *
 * Alignement garanti sur une seule ligne (whitespace-nowrap) :
 *  - gauche : logo OVYXORA (orbite bleu nuit / ambre) ;
 *  - centre : Accueil, Modules (menu déroulant 2 colonnes avec icônes et
 *    accroches), Tarifs, À propos, Contact ;
 *  - droite : Espace Connect, Se connecter (contour), Démarrer gratuitement
 *    (bouton ambre principal) ;
 *  - mobile : tiroir latéral (Sheet) avec sous-menu déroulant des modules.
 */
export function Navbar() {
  const pathname = usePathname()
  const [scrolled, setScrolled] = useState(false)
  const [modulesOpen, setModulesOpen] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [mobileModulesOpen, setMobileModulesOpen] = useState(true)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 16)
    onScroll()
    window.addEventListener("scroll", onScroll, { passive: true })
    return () => window.removeEventListener("scroll", onScroll)
  }, [])

  // Fermeture du menu déroulant avec la touche Échap.
  useEffect(() => {
    if (!modulesOpen) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setModulesOpen(false)
    }
    document.addEventListener("keydown", onKeyDown)
    return () => document.removeEventListener("keydown", onKeyDown)
  }, [modulesOpen])

  // Ferme les menus à chaque changement de page.
  useEffect(() => {
    setModulesOpen(false)
    setMobileOpen(false)
  }, [pathname])

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname.startsWith(href)

  return (
    <header className="fixed inset-x-0 top-0 z-50 px-4 pt-4">
      <motion.nav
        initial={{ y: -64, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.6, ease: "easeOut" }}
        className={`mx-auto flex max-w-6xl items-center justify-between gap-3 whitespace-nowrap rounded-2xl border px-3 py-2.5 transition-all duration-300 sm:px-4 lg:px-5 ${
          scrolled
            ? "border-slate-200/80 bg-white/85 shadow-lg shadow-slate-900/5 backdrop-blur-xl"
            : "border-white/50 bg-white/60 shadow-sm backdrop-blur-md"
        }`}
      >
        {/* Logo */}
        <Link
          href="/"
          className="flex shrink-0 items-center gap-2.5"
          aria-label="OVYXORA — Accueil"
        >
          <span className="relative flex h-9 w-9 items-center justify-center rounded-xl bg-[#172554] shadow-md shadow-slate-900/20">
            <IconOrbit className="h-5 w-5 text-[#F59E0B]" stroke={1.8} />
            <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-[#F59E0B]" />
          </span>
          <span className="flex flex-col leading-none">
            <span className="text-base font-bold tracking-tight text-[#172554]">
              OVYXORA
            </span>
            <span className="mt-0.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-500">
              Business Suite
            </span>
          </span>
        </Link>

        {/* Liens centraux (desktop) */}
        <div className="hidden min-w-0 items-center lg:flex">
          <Link
            href="/"
            aria-current={isActive("/") ? "page" : undefined}
            className={`rounded-lg px-3 py-2 text-sm font-medium transition-colors hover:bg-slate-100 hover:text-[#172554] ${
              isActive("/") ? "text-[#172554]" : "text-slate-600"
            }`}
          >
            Accueil
          </Link>

          {/* Menu déroulant Modules */}
          <div
            className="relative"
            onMouseEnter={() => setModulesOpen(true)}
            onMouseLeave={() => setModulesOpen(false)}
          >
            <button
              type="button"
              onClick={() => setModulesOpen((open) => !open)}
              aria-expanded={modulesOpen}
              aria-haspopup="true"
              className={`flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors hover:bg-slate-100 hover:text-[#172554] ${
                modulesOpen || pathname.startsWith("/modules")
                  ? "text-[#172554]"
                  : "text-slate-600"
              }`}
            >
              Modules
              <IconChevronDown
                className={`h-3.5 w-3.5 text-[#F59E0B] transition-transform duration-200 ${
                  modulesOpen ? "rotate-180" : ""
                }`}
                stroke={2.2}
              />
            </button>

            <AnimatePresence>
              {modulesOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 8, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 8, scale: 0.98 }}
                  transition={{ duration: 0.18, ease: "easeOut" }}
                  className="absolute left-1/2 top-full z-50 w-[560px] -translate-x-1/2 pt-2"
                >
                  <div className="whitespace-normal rounded-2xl border border-slate-200/80 bg-white shadow-xl shadow-slate-900/10">
                    <div className="grid grid-cols-2 gap-3 p-4">
                      {OVYXORA_MODULES.map((module) => {
                        const Icon = module.icon
                        return (
                          <Link
                            key={module.slug}
                            href={module.href}
                            className="group flex min-w-0 items-start gap-3 rounded-xl p-3 transition-colors hover:bg-slate-50"
                          >
                            <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#172554] transition-colors group-hover:bg-[#F59E0B]">
                              <Icon
                                className="h-4.5 w-4.5 text-[#F59E0B] transition-colors group-hover:text-white"
                                stroke={1.8}
                              />
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block text-sm font-bold text-[#172554]">
                                {module.name}
                              </span>
                              <span className="mt-0.5 block line-clamp-2 text-xs leading-relaxed text-slate-500">
                                {module.tagline}
                              </span>
                            </span>
                          </Link>
                        )
                      })}
                    </div>
                    <Link
                      href="/modules"
                      className="mx-4 mb-4 flex items-center justify-center gap-1.5 rounded-xl bg-slate-50 px-3 py-2.5 text-sm font-semibold text-[#172554] transition-colors hover:bg-[#172554] hover:text-white"
                    >
                      Voir tous les modules
                      <IconArrowRight className="h-4 w-4 text-[#F59E0B]" stroke={2} />
                    </Link>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {NAV_LINKS.slice(1).map((link) => (
            <Link
              key={link.href}
              href={link.href}
              aria-current={isActive(link.href) ? "page" : undefined}
              className={`rounded-lg px-3 py-2 text-sm font-medium transition-colors hover:bg-slate-100 hover:text-[#172554] ${
                isActive(link.href) ? "text-[#172554]" : "text-slate-600"
              }`}
            >
              {link.label}
            </Link>
          ))}
        </div>

        {/* Actions (desktop) */}
        <div className="hidden shrink-0 items-center gap-1 lg:flex">
          <Link
            href="/connect"
            className="rounded-lg px-3 py-2 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-[#172554]"
          >
            Espace Connect
          </Link>
          <Link
            href="/login"
            className="rounded-full border border-[#172554]/20 px-4 py-2 text-sm font-semibold text-[#172554] transition-colors hover:border-[#172554]/50 hover:bg-slate-50"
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
          onClick={() => setMobileOpen(true)}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-[#172554] lg:hidden"
          aria-label="Ouvrir le menu"
        >
          <IconMenu2 className="h-5 w-5" stroke={1.8} />
        </button>
      </motion.nav>

      {/* Tiroir mobile (Sheet) */}
      <Sheet
        open={mobileOpen}
        onClose={() => setMobileOpen(false)}
        title="Menu OVYXORA"
        description="Naviguez entre les modules et les pages essentielles."
      >
        <div className="flex-1 overflow-y-auto px-5 py-4">
          <nav className="flex flex-col gap-1" aria-label="Navigation mobile">
            <Link
              href="/"
              onClick={() => setMobileOpen(false)}
              className="rounded-lg px-3 py-2.5 text-sm font-semibold text-[#172554] hover:bg-slate-100"
            >
              Accueil
            </Link>

            {/* Sous-menu Modules (accordéon) */}
            <div>
              <button
                type="button"
                onClick={() => setMobileModulesOpen((open) => !open)}
                aria-expanded={mobileModulesOpen}
                className="flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-sm font-semibold text-[#172554] hover:bg-slate-100"
              >
                <span className="flex items-center gap-2">
                  <IconLayoutGrid className="h-4.5 w-4.5 text-[#F59E0B]" stroke={2} />
                  Modules
                </span>
                <IconChevronDown
                  className={`h-4 w-4 text-slate-400 transition-transform duration-200 ${
                    mobileModulesOpen ? "rotate-180" : ""
                  }`}
                  stroke={2}
                />
              </button>
              <AnimatePresence initial={false}>
                {mobileModulesOpen && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.2 }}
                    className="overflow-hidden"
                  >
                    <div className="ml-3 flex flex-col gap-0.5 border-l border-slate-200 pl-3">
                      {OVYXORA_MODULES.map((module) => {
                        const Icon = module.icon
                        return (
                          <Link
                            key={module.slug}
                            href={module.href}
                            onClick={() => setMobileOpen(false)}
                            className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-slate-600 hover:bg-slate-100 hover:text-[#172554]"
                          >
                            <Icon className="h-4 w-4 shrink-0 text-[#F59E0B]" stroke={1.8} />
                            <span className="min-w-0 flex-1">
                              <span className="block font-semibold text-[#172554]">
                                {module.name}
                              </span>
                              <span className="block line-clamp-2 text-xs leading-relaxed text-slate-500">
                                {module.tagline}
                              </span>
                            </span>
                          </Link>
                        )
                      })}
                      <Link
                        href="/modules"
                        onClick={() => setMobileOpen(false)}
                        className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold text-[#d97706] hover:bg-amber-50"
                      >
                        <IconGridDots className="h-4 w-4" stroke={2} />
                        Voir tous les modules
                      </Link>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {NAV_LINKS.slice(1).map((link) => (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setMobileOpen(false)}
                className="rounded-lg px-3 py-2.5 text-sm font-semibold text-[#172554] hover:bg-slate-100"
              >
                {link.label}
              </Link>
            ))}
          </nav>

          <div className="mt-4 flex flex-col gap-1.5 border-t border-slate-100 pt-4">
            <Link
              href="/connect"
              onClick={() => setMobileOpen(false)}
              className="rounded-lg px-3 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-100"
            >
              Espace Connect
            </Link>
            <Link
              href="/login"
              onClick={() => setMobileOpen(false)}
              className="rounded-full border border-[#172554]/20 px-4 py-2.5 text-center text-sm font-semibold text-[#172554] hover:bg-slate-50"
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
        </div>
      </Sheet>
    </header>
  )
}
