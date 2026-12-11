"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { IconGridDots } from "@tabler/icons-react"
import { OVYXORA_MODULES } from "@/lib/modules"

/**
 * OVYXORA — Sélecteur latéral de modules.
 * Bandeau collant affiché sous la navigation principale sur les 4 pages
 * modules dédiées : permet de basculer instantanément d'un module à l'autre.
 */
export function ModuleSwitcher() {
  const pathname = usePathname()

  return (
    <div className="sticky top-[4.75rem] z-30 mx-auto w-fit max-w-full">
      <nav
        aria-label="Basculer entre les modules"
        className="flex max-w-full items-center gap-1 overflow-x-auto rounded-2xl border border-slate-200/80 bg-white/90 p-1.5 shadow-lg shadow-slate-900/5 backdrop-blur-xl"
      >
        <Link
          href="/modules"
          className={`flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-semibold transition-colors ${
            pathname === "/modules"
              ? "bg-[#172554] text-white shadow"
              : "text-slate-500 hover:bg-slate-100 hover:text-[#172554]"
          }`}
        >
          <IconGridDots className="h-4 w-4 text-[#F59E0B]" stroke={2} />
          <span className="whitespace-nowrap">Tous</span>
        </Link>
        {OVYXORA_MODULES.map((module) => {
          const Icon = module.icon
          const active = pathname === module.href
          return (
            <Link
              key={module.slug}
              href={module.href}
              aria-current={active ? "page" : undefined}
              className={`flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-semibold transition-colors ${
                active
                  ? "bg-[#172554] text-white shadow"
                  : "text-slate-500 hover:bg-slate-100 hover:text-[#172554]"
              }`}
            >
              <Icon
                className={`h-4 w-4 ${active ? "text-[#F59E0B]" : "text-slate-400"}`}
                stroke={2}
              />
              <span className="whitespace-nowrap">{module.name}</span>
            </Link>
          )
        })}
      </nav>
    </div>
  )
}
