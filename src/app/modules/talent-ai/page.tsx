import Link from "next/link"
import type { Metadata } from "next"
import {
  IconArrowRight,
  IconFileAnalytics,
  IconLayoutKanban,
  IconMail,
  IconShieldCheck,
  IconSparkles,
  IconUserPlus,
  IconUsers,
  IconWorld,
} from "@tabler/icons-react"
import { Footer } from "@/components/marketing/footer"
import { ModuleSwitcher } from "@/components/marketing/module-switcher"
import { Navbar } from "@/components/marketing/navbar"
import { TalentAiIllustration } from "./talent-ai-illustration"

/**
 * OVYXORA — Page dédiée au module Talent AI.
 * Recrutement augmenté par l'IA : offres générées, scoring des CV, pipeline
 * Kanban, invitations d'entretien par Gmail et conversion en collaborateur.
 */
export const metadata: Metadata = {
  title: "Talent AI — Recrutement & scoring IA",
  description:
    "Recrutez 3x plus vite : offres d'emploi générées par l'IA, scoring automatique des CV, pipeline Kanban, invitations d'entretien par Gmail et passage au statut de collaborateur en un clic.",
}

const FONCTIONNALITES = [
  {
    icon: IconSparkles,
    titre: "Offres d'emploi générées par l'IA",
    texte:
      "Décrivez le poste en une phrase : OVYXORA AI rédige une annonce complète, structurée et adaptée à votre secteur, prête à être publiée.",
  },
  {
    icon: IconWorld,
    titre: "Publication synchronisée sur OVYXORA Connect",
    texte:
      "Chaque offre publiée dans Talent AI est instantanément visible sur votre vitrine Connect : les candidats postulent sans créer de compte.",
  },
  {
    icon: IconFileAnalytics,
    titre: "Analyse et scoring automatique des CV",
    texte:
      "Les CV PDF sont lus automatiquement, les compétences extraites et chaque candidature reçoit un score de compatibilité de 0 à 100.",
  },
  {
    icon: IconLayoutKanban,
    titre: "Pipeline Kanban personnalisable",
    texte:
      "Glissez les candidatures de « Nouveau » à « Embauché ». Chaque colonne reflète votre processus réel : présélection, entretien, test, offre.",
  },
  {
    icon: IconMail,
    titre: "Invitations d'entretien par Gmail",
    texte:
      "Envoyez les convocations directement depuis OVYXORA : e-mails professionnels, horaires proposés et confirmations enregistrées dans l'historique.",
  },
  {
    icon: IconUserPlus,
    titre: "« Convertir en Collaborateur »",
    texte:
      "À l'embauche, un clic transforme le candidat en collaborateur actif : accès à l'espace Business, rôles RBAC et agenda BooklyPro attribués.",
  },
]

const ROLES = [
  {
    nom: "Propriétaire",
    detail:
      "Vue consolidée de tous les recrutements, validation des embauches et affectation des budgets de recrutement.",
  },
  {
    nom: "Administrateur",
    detail:
      "Configuration du pipeline, gestion des utilisateurs et des permissions liées au vivier de talents.",
  },
  {
    nom: "Responsable RH",
    detail:
      "Pilotage quotidien : rédaction des offres, analyse des CV, planification des entretiens et suivi du vivier.",
  },
]

export default function TalentAiPage() {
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
            <IconSparkles className="h-3.5 w-3.5 text-[#F59E0B]" stroke={2} />
            Module Talent AI
          </span>
          <h1 className="mx-auto mt-5 max-w-3xl text-3xl font-bold tracking-tight sm:text-4xl lg:text-[2.75rem] lg:leading-tight">
            Recrutez{" "}
            <span className="text-[#F59E0B]">3x plus vite</span> grâce au
            scoring IA des CV et au pipeline automatisé.
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-slate-600 sm:text-lg">
            De la publication de l&apos;offre à l&apos;embauche, Talent AI
            analyse chaque candidature, hiérarchise votre vivier et transforme
            vos recrues en collaborateurs — sans quitter la plateforme.
          </p>
          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link
              href="/register"
              className="flex w-full items-center justify-center gap-2 rounded-full bg-[#F59E0B] px-8 py-3.5 text-sm font-bold text-white shadow-lg shadow-amber-500/30 transition-all hover:-translate-y-0.5 hover:bg-[#fbbf24] sm:w-auto"
            >
              Activer Talent AI gratuitement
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

        {/* Illustration interactive : pipeline Kanban */}
        <section className="mx-auto max-w-6xl px-4 pb-20 sm:px-6">
          <TalentAiIllustration />
        </section>

        {/* Fonctionnalités */}
        <section className="border-y border-slate-100 bg-slate-50/60 py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="mx-auto max-w-2xl text-center">
              <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
                Tout le recrutement,{" "}
                <span className="text-[#F59E0B]">sans friction</span>
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-slate-600 sm:text-base">
                Six mécaniques éprouvées qui remplacent les tableurs, les
                boîtes mail saturées et les CV perdus.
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
                Un module pensé pour les équipes RH
              </h2>
              <p className="mt-4 text-sm leading-relaxed text-slate-600 sm:text-base">
                Chaque rôle voit exactement ce dont il a besoin — ni plus, ni
                moins. Les CV, les scores et les notes d&apos;entretien restent
                confinés aux rôles autorisés, conformément à l&apos;isolation
                RBAC d&apos;OVYXORA.
              </p>
              <div className="mt-6 flex items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                <IconUsers className="h-5 w-5 shrink-0 text-[#F59E0B]" stroke={2} />
                Les collaborateurs recrutés rejoignent automatiquement l&apos;onglet
                Équipe avec leur rôle métier.
              </div>
            </div>
            <div className="flex flex-col gap-3">
              {ROLES.map((role) => (
                <div
                  key={role.nom}
                  className="flex items-start gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#172554] text-sm font-black text-[#F59E0B]">
                    {role.nom.charAt(0)}
                  </span>
                  <div>
                    <h3 className="text-sm font-bold text-[#172554]">
                      {role.nom}
                    </h3>
                    <p className="mt-1 text-sm leading-relaxed text-slate-600">
                      {role.detail}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* CTA final */}
        <section className="mx-auto max-w-6xl px-4 pb-20 sm:px-6">
          <div className="rounded-3xl bg-[#172554] px-6 py-12 text-center shadow-2xl shadow-slate-900/20 sm:px-12">
            <h2 className="text-2xl font-bold text-white sm:text-3xl">
              Votre prochaine recrue est déjà dans votre vivier
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-slate-300 sm:text-base">
              Publiez une offre en 2 minutes, laissez le scoring IA trier les
              candidatures et concentrez-vous sur les entretiens qui comptent.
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
