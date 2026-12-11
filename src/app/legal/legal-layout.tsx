import Link from "next/link"
import { IconArrowRight, IconFileText } from "@tabler/icons-react"
import { Footer } from "@/components/marketing/footer"
import { Navbar } from "@/components/marketing/navbar"

/**
 * OVYXORA — Mise en page partagée des pages légales.
 * Sommaire cliquable (ancres) fixé en colonne gauche + sections numérotées
 * à droite. Utilisé par les 4 pages : mentions légales, CGU,
 * confidentialité et cookies.
 */

export interface SectionLegale {
  /** Identifiant d'ancrage (sans #). */
  id: string
  titre: string
  contenu: React.ReactNode
}

interface LegalLayoutProps {
  titre: string
  accroche: string
  majLe: string
  sections: SectionLegale[]
}

export function LegalLayout({ titre, accroche, majLe, sections }: LegalLayoutProps) {
  return (
    <div className="min-h-screen bg-white text-[#172554] antialiased">
      <Navbar />

      <main className="pt-28">
        {/* Hero */}
        <section className="mx-auto max-w-6xl px-4 pb-12 pt-12 sm:px-6">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#172554]/[0.06] px-3.5 py-1.5 text-xs font-bold uppercase tracking-wide text-[#172554]">
            <IconFileText className="h-3.5 w-3.5 text-[#F59E0B]" stroke={2} />
            Documents légaux
          </span>
          <h1 className="mt-5 max-w-3xl text-3xl font-bold tracking-tight sm:text-4xl">
            {titre}
          </h1>
          <p className="mt-4 max-w-2xl text-sm leading-relaxed text-slate-600 sm:text-base">
            {accroche}
          </p>
          <p className="mt-3 text-xs font-medium text-slate-400">
            Dernière mise à jour : {majLe}
          </p>
        </section>

        {/* Sommaire + contenu */}
        <section className="mx-auto max-w-6xl px-4 pb-20 sm:px-6">
          <div className="grid gap-10 lg:grid-cols-3">
            {/* Sommaire cliquable */}
            <aside className="lg:col-span-1">
              <nav
                aria-label="Sommaire du document"
                className="sticky top-[5.5rem] rounded-2xl border border-slate-200 bg-slate-50/80 p-5"
              >
                <p className="text-xs font-black uppercase tracking-[0.14em] text-slate-500">
                  Sommaire
                </p>
                <ol className="mt-4 space-y-2.5">
                  {sections.map((section, index) => (
                    <li key={section.id}>
                      <a
                        href={`#${section.id}`}
                        className="flex items-start gap-2 text-sm font-medium text-slate-600 transition-colors hover:text-[#d97706]"
                      >
                        <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-[#172554]/[0.08] text-[10px] font-black text-[#172554]">
                          {index + 1}
                        </span>
                        {section.titre}
                      </a>
                    </li>
                  ))}
                </ol>
                <div className="mt-5 space-y-2 border-t border-slate-200 pt-4">
                  <p className="text-xs font-bold text-[#172554]">Autres documents</p>
                  <div className="flex flex-col gap-1.5">
                    <Link href="/legal/mentions-legales" className="text-xs font-medium text-slate-500 hover:text-[#d97706]">
                      Mentions légales
                    </Link>
                    <Link href="/legal/cgu" className="text-xs font-medium text-slate-500 hover:text-[#d97706]">
                      Conditions générales (CGU)
                    </Link>
                    <Link href="/legal/confidentialite" className="text-xs font-medium text-slate-500 hover:text-[#d97706]">
                      Politique de confidentialité
                    </Link>
                    <Link href="/legal/cookies" className="text-xs font-medium text-slate-500 hover:text-[#d97706]">
                      Gestion des cookies
                    </Link>
                  </div>
                </div>
              </nav>
            </aside>

            {/* Sections */}
            <div className="space-y-10 lg:col-span-2">
              {sections.map((section, index) => (
                <article
                  key={section.id}
                  id={section.id}
                  className="scroll-mt-32 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8"
                >
                  <h2 className="flex items-center gap-3 text-lg font-bold text-[#172554]">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#172554] text-sm font-black text-[#F59E0B]">
                      {index + 1}
                    </span>
                    {section.titre}
                  </h2>
                  <div className="mt-5 space-y-4 text-sm leading-relaxed text-slate-600 [&_strong]:text-[#172554]">
                    {section.contenu}
                  </div>
                </article>
              ))}

              {/* Contact */}
              <div className="rounded-2xl bg-[#172554] p-6 sm:p-8">
                <p className="text-base font-bold text-white">
                  Une question sur ce document ?
                </p>
                <p className="mt-2 text-sm leading-relaxed text-slate-300">
                  Notre équipe répond sous 24 h ouvrées à toute demande
                  relative à ce document légal.
                </p>
                <Link
                  href="/contact"
                  className="mt-4 inline-flex items-center gap-2 rounded-full bg-[#F59E0B] px-6 py-3 text-sm font-bold text-white transition-all hover:-translate-y-0.5 hover:bg-[#fbbf24]"
                >
                  Contacter l&apos;équipe
                  <IconArrowRight className="h-4 w-4" stroke={2} />
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  )
}
