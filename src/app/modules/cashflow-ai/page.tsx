import Link from "next/link"
import type { Metadata } from "next"
import {
  IconAddressBook,
  IconArrowsRightLeft,
  IconArrowRight,
  IconBellRinging,
  IconCoins,
  IconPdf,
  IconReceipt2,
  IconShieldCheck,
  IconWallet,
  IconWorld,
} from "@tabler/icons-react"
import { Footer } from "@/components/marketing/footer"
import { ModuleSwitcher } from "@/components/marketing/module-switcher"
import { Navbar } from "@/components/marketing/navbar"
import { CashflowAiIllustration } from "./cashflow-ai-illustration"

/**
 * OVYXORA — Page dédiée au module CashFlow AI.
 * Trésorerie, devis et factures multi-devises, relances IA et suivi des
 * dépenses, sans effort comptable.
 */
export const metadata: Metadata = {
  title: "CashFlow AI — Facturation & trésorerie",
  description:
    "Maîtrisez votre trésorerie : devis et factures multi-devises (FCFA, EUR, USD), PDF envoyés par Gmail, relances rédigées par l'IA, suivi des dépenses et prévisions à 30 / 60 / 90 jours.",
}

const FONCTIONNALITES = [
  {
    icon: IconAddressBook,
    titre: "CRM client intégré",
    texte:
      "Clients, historique de facturation, encours et notes commerciaux regroupés sur une même fiche — partagée avec l'ensemble des modules.",
  },
  {
    icon: IconCoins,
    titre: "Devis et factures multi-devises",
    texte:
      "Travaillez en FCFA, en euros ou en dollars : taux affichés, montants cohérents et documents conformes, sans tableur parallèle.",
  },
  {
    icon: IconArrowsRightLeft,
    titre: "Devis converti en facture en un clic",
    texte:
      "Le devis accepté devient une facture numérotée automatiquement, avec les mêmes lignes et montants : zéro double saisie, zéro erreur.",
  },
  {
    icon: IconPdf,
    titre: "PDF générés et envoyés par Gmail",
    texte:
      "Chaque document se télécharge en PDF professionnel et part directement par e-mail depuis OVYXORA, avec accusé d'envoi journalisé.",
  },
  {
    icon: IconBellRinging,
    titre: "Relances de paiement rédigées par l'IA",
    texte:
      "Les factures en retard sont détectées automatiquement et OVYXORA AI propose une relance ferme mais courtoise, prête à être envoyée.",
  },
  {
    icon: IconWallet,
    titre: "Suivi des dépenses et prévisions",
    texte:
      "Charges catégorisées, balance entrées/sorties et projection de trésorerie à 30, 60 et 90 jours pour décider avant de dépenser.",
  },
]

const ROLES = [
  {
    nom: "Propriétaire",
    detail:
      "Vision globale : trésorerie consolidée, validation des devis majeurs et accès à tous les documents de toutes les organisations.",
  },
  {
    nom: "Responsable Finance",
    detail:
      "Pilote les encaissements, valide les relances IA et suit les prévisions de trésorerie semaine après semaine.",
  },
  {
    nom: "Comptable",
    detail:
      "Rapprochement des paiements, export des écritures et vérification des pièces : un accès complet aux documents, sans données RH.",
  },
  {
    nom: "Commercial(e)",
    detail:
      "Crée des devis et suit ses propres factures — sans jamais voir la trésorerie globale de l'organisation.",
  },
]

export default function CashflowAiPage() {
  return (
    <div className="min-h-screen bg-white text-[#172554] antialiased">
      <Navbar />

      <main className="pt-28">
        <div className="px-4 sm:px-6">
          <ModuleSwitcher />
        </div>

        {/* Hero */}
        <section className="mx-auto max-w-6xl px-4 pb-14 pt-12 text-center sm:px-6">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#172554]/[0.06] px-3.5 py-1.5 text-xs font-bold uppercase tracking-wide text-[#172554]">
            <IconReceipt2 className="h-3.5 w-3.5 text-[#F59E0B]" stroke={2} />
            Module CashFlow AI
          </span>
          <h1 className="mx-auto mt-5 max-w-3xl text-3xl font-bold tracking-tight sm:text-4xl lg:text-[2.75rem] lg:leading-tight">
            Maîtrisez votre <span className="text-[#F59E0B]">trésorerie</span>,
            vos devis et vos factures sans effort comptable.
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-slate-600 sm:text-lg">
            Devis, factures PDF, dépenses et prévisions IA : CashFlow AI
            transforme votre gestion financière en une routine de quelques
            clics, en FCFA comme en euros ou en dollars.
          </p>
          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link
              href="/register"
              className="flex w-full items-center justify-center gap-2 rounded-full bg-[#F59E0B] px-8 py-3.5 text-sm font-bold text-white shadow-lg shadow-amber-500/30 transition-all hover:-translate-y-0.5 hover:bg-[#fbbf24] sm:w-auto"
            >
              Activer CashFlow AI gratuitement
              <IconArrowRight className="h-4 w-4" stroke={2} />
            </Link>
            <Link
              href="/contact"
              className="flex w-full items-center justify-center gap-2 rounded-full border border-[#172554]/15 bg-white px-8 py-3.5 text-sm font-bold text-[#172554] transition-all hover:-translate-y-0.5 hover:border-[#172554]/40 sm:w-auto"
            >
              Demander une démonstration
            </Link>
          </div>
        </section>

        {/* Illustration interactive : KPI, prévisions, facture */}
        <section className="mx-auto max-w-6xl px-4 pb-20 sm:px-6">
          <CashflowAiIllustration />
        </section>

        {/* Fonctionnalités */}
        <section className="border-y border-slate-100 bg-slate-50/60 py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="mx-auto max-w-2xl text-center">
              <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
                Votre comptabilité,{" "}
                <span className="text-[#F59E0B]">en pilotage automatique</span>
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-slate-600 sm:text-base">
                Du premier devis au dernier encaissement, tout est relié — et
                l&apos;IA s&apos;occupe des relances.
              </p>
            </div>
            <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {FONCTIONNALITES.map((fonctionnalite) => {
                const Icon = fonctionnalite.icon
                return (
                  <div
                    key={fonctionnalite.titre}
                    className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition-all hover:-translate-y-1 hover:shadow-lg"
                  >
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#172554]">
                      <Icon className="h-5.5 w-5.5 text-[#F59E0B]" stroke={1.8} />
                    </span>
                    <h3 className="mt-4 text-base font-bold text-[#172554]">
                      {fonctionnalite.titre}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-slate-600">
                      {fonctionnalite.texte}
                    </p>
                  </div>
                )
              })}
            </div>
          </div>
        </section>

        {/* Rôles RBAC */}
        <section className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
          <div className="grid items-center gap-10 lg:grid-cols-2">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#172554]/[0.06] px-3 py-1 text-xs font-bold uppercase tracking-wide text-[#172554]">
                <IconShieldCheck className="h-3.5 w-3.5 text-[#F59E0B]" stroke={2} />
                Permissions dédiées
              </span>
              <h2 className="mt-4 text-2xl font-bold tracking-tight sm:text-3xl">
                Des chiffres visibles par les bonnes personnes
              </h2>
              <p className="mt-4 text-sm leading-relaxed text-slate-600 sm:text-base">
                La trésorerie est un secret d&apos;entreprise. Le cloisonnement
                RBAC d&apos;OVYXORA sépare nettement les données commerciales
                des données financières : un commercial voit ses devis, pas la
                balance globale.
              </p>
              <div className="mt-6 flex items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                <IconWorld className="h-5 w-5 shrink-0 text-[#F59E0B]" stroke={2} />
                Multi-devises natif : FCFA, EUR et USD cohabitent dans la même
                organisation.
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {ROLES.map((role) => (
                <div
                  key={role.nom}
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
                >
                  <h3 className="text-sm font-bold text-[#172554]">
                    {role.nom}
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                    {role.detail}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* CTA final */}
        <section className="mx-auto max-w-6xl px-4 pb-20 sm:px-6">
          <div className="rounded-3xl bg-[#172554] px-6 py-12 text-center shadow-2xl shadow-slate-900/20 sm:px-12">
            <h2 className="text-2xl font-bold text-white sm:text-3xl">
              Ne laissez plus un impayé passer inaperçu
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-slate-300 sm:text-base">
              Factures, relances et prévisions au même endroit : sachez
              toujours où en est votre trésorerie, à 90 jours près.
            </p>
            <div className="mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link
                href="/register"
                className="flex w-full items-center justify-center gap-2 rounded-full bg-[#F59E0B] px-8 py-3.5 text-sm font-bold text-white shadow-lg shadow-amber-500/30 transition-all hover:-translate-y-0.5 hover:bg-[#fbbf24] sm:w-auto"
              >
                Démarrer gratuitement
                <IconArrowRight className="h-4 w-4" stroke={2} />
              </Link>
              <Link
                href="/modules"
                className="flex w-full items-center justify-center gap-2 rounded-full border border-white/20 bg-white/[0.06] px-8 py-3.5 text-sm font-bold text-white transition-all hover:-translate-y-0.5 hover:bg-white/10 sm:w-auto"
              >
                Voir tous les modules
              </Link>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  )
}
