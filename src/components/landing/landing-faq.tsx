"use client"

import { useState } from "react"
import { IconChevronDown, IconHelpCircle } from "@tabler/icons-react"
import { AnimatePresence, motion } from "framer-motion"
import { Reveal } from "@/components/landing/reveal"

const FAQ = [
  {
    q: "Puis-je n’utiliser que la facturation ou le recrutement ?",
    r: "Oui. OVYXORA est modulaire par conception : choisissez un seul module au plan Starter (facturation, recrutement ou réservations) et gardez les autres désactivés. Vous pouvez activer Talent AI, CashFlow AI, BooklyPro ou le copilote OVYXORA AI à tout moment depuis l’onglet « Modules & Productivité », sans perdre vos données.",
  },
  {
    q: "Mes clients doivent-ils créer un compte pour réserver ?",
    r: "Non — c’est la promesse d’OVYXORA Connect. Vos clients et candidats consultent votre vitrine publique, réservent un créneau ou postulent à une offre en 1 clic, sans inscription. Chaque action arrive directement dans votre espace Business, avec la facture et le dossier associés créés automatiquement.",
  },
  {
    q: "Comment mes données financières sont-elles sécurisées ?",
    r: "Chaque organisation est isolée : aucune requête ne franchit la frontière entre deux espaces, et les réponses de l’IA respectent strictement les permissions de votre rôle (un Commercial ne voit jamais vos marges). Les accès sont tracés, les sessions protégées et les données chiffrées en transit.",
  },
  {
    q: "Puis-je gérer plusieurs entreprises ?",
    r: "Oui. Le plan Entreprise permet de piloter plusieurs organisations depuis un même compte, avec des équipes, des vitrines Connect et des facturations séparées — et un basculement instantané entre entités. Idéal pour les groupes, cabinets multi-sites ou gestionnaires de plusieurs marques.",
  },
  {
    q: "Combien de temps prend la mise en place ?",
    r: "Environ 2 minutes. Vous créez votre organisation, choisissez vos priorités (Recrutement, Finance, Réservation), invitez votre équipe avec l’un des 8 profils métiers — et votre tableau de bord est prêt. Aucune installation, aucune formation obligatoire.",
  },
  {
    q: "Puis-je changer de plan ou de devise plus tard ?",
    r: "À tout moment. Montez ou descendez de plan sans interruption de service, basculez entre FCFA, EUR et USD pour vos factures, et passez de la facturation mensuelle à l’annuelle pour bénéficier de -20 %. Le prorata est calculé automatiquement.",
  },
]

/**
 * Section 8 — FAQ en accordéon animé (framer-motion).
 */
export function LandingFaq() {
  const [ouvert, setOuvert] = useState<number | null>(0)

  return (
    <section id="faq" className="py-20 lg:py-28">
      <div className="mx-auto max-w-4xl px-4 sm:px-6">
        {/* En-tête */}
        <Reveal className="text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#172554]/[0.06] px-3 py-1 text-xs font-bold uppercase tracking-wide text-[#172554]">
            <IconHelpCircle className="h-3.5 w-3.5 text-[#F59E0B]" stroke={2} />
            FAQ
          </span>
          <h2 className="mt-4 text-3xl font-bold tracking-tight text-[#172554] sm:text-4xl">
            Vos questions, <span className="text-[#F59E0B]">nos réponses</span>
          </h2>
          <p className="mt-4 text-base leading-relaxed text-slate-600">
            Tout ce qu’il faut savoir avant de lancer votre organisation sur OVYXORA.
          </p>
        </Reveal>

        {/* Accordéon */}
        <div className="mt-12 space-y-3">
          {FAQ.map((item, i) => {
            const actif = ouvert === i
            return (
              <Reveal key={item.q} delay={i * 0.05} y={16}>
                <div
                  className={`overflow-hidden rounded-2xl border transition-colors duration-200 ${
                    actif ? "border-[#F59E0B]/50 bg-white shadow-md shadow-amber-500/[0.06]" : "border-slate-200 bg-white"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setOuvert(actif ? null : i)}
                    className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left sm:px-6 sm:py-5"
                    aria-expanded={actif}
                  >
                    <span className="text-sm font-bold text-[#172554] sm:text-base">{item.q}</span>
                    <motion.span
                      animate={{ rotate: actif ? 180 : 0 }}
                      transition={{ duration: 0.25 }}
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${
                        actif ? "bg-[#F59E0B] text-white" : "bg-slate-100 text-slate-500"
                      }`}
                    >
                      <IconChevronDown className="h-4 w-4" stroke={2} />
                    </motion.span>
                  </button>
                  <AnimatePresence initial={false}>
                    {actif && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.3, ease: "easeInOut" }}
                        className="overflow-hidden"
                      >
                        <p className="px-5 pb-5 text-sm leading-relaxed text-slate-600 sm:px-6 sm:pb-6">{item.r}</p>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </Reveal>
            )
          })}
        </div>
      </div>
    </section>
  )
}
