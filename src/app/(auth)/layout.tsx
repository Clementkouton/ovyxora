import Image from "next/image"
import Link from "next/link"
import type { ReactNode } from "react"

/**
 * ===========================================================================
 * OVYXORA — Coquille « Nexus » des pages d'authentification
 * ---------------------------------------------------------------------------
 * Fond bleu nuit profond, orbes flottants ambrés, panneau de verre centré.
 * Chaque page (register, login, verify-email…) se rend à l'intérieur.
 * ===========================================================================
 */

function NexusOrb({ className }: { className: string }) {
  return <div aria-hidden className={`pointer-events-none absolute rounded-full blur-3xl ${className}`} />
}

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-[#0f172a] text-white">
      {/* Orbes d'ambiance */}
      <NexusOrb className="-top-32 -left-24 size-96 bg-blue-800/40" />
      <NexusOrb className="top-1/3 -right-28 size-[28rem] bg-amber-500/20" />
      <NexusOrb className="bottom-0 left-1/4 size-80 bg-blue-600/20" />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-[0.12]"
        style={{
          backgroundImage:
            "linear-gradient(rgba(226,232,240,0.35) 1px, transparent 1px), linear-gradient(90deg, rgba(226,232,240,0.35) 1px, transparent 1px)",
          backgroundSize: "56px 56px",
        }}
      />

      {/* En-tête */}
      <header className="relative z-10 flex items-center justify-between px-6 py-5 sm:px-10">
        <Link href="/" className="group flex items-center gap-2.5">
          {/* Logo officiel OVYXORA — icône sur pastille blanche (fond sombre),
              les arcs bleu nuit du logo restent lisibles. */}
          <span className="flex size-9 items-center justify-center overflow-hidden rounded-xl bg-white p-1 shadow-lg shadow-white/10 transition-transform group-hover:scale-105">
            <Image
              src="/logo-ovyxora-icon.png"
              alt=""
              width={384}
              height={384}
              priority
              className="h-full w-full object-contain"
            />
          </span>
          <span className="text-lg font-extrabold tracking-widest">
            OVY<span className="text-amber-400">XORA</span>
          </span>
        </Link>
        <span className="hidden rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-medium text-slate-300 backdrop-blur sm:block">
          La suite SaaS tout-en-un
        </span>
      </header>

      {/* Contenu central */}
      <main className="relative z-10 flex flex-1 items-center justify-center px-4 py-8 sm:px-6">
        <div className="glass-card w-full max-w-md rounded-3xl p-7 text-[#0f172a] shadow-2xl shadow-black/40 sm:p-9 dark:text-white">
          {children}
        </div>
      </main>

      {/* Pied de page */}
      <footer className="relative z-10 pb-6 text-center text-xs text-slate-400">
        © {new Date().getFullYear()} OVYXORA — Talent AI · CashFlow AI · BooklyPro · OVYXORA AI
      </footer>
    </div>
  )
}
