import Link from "next/link"
import type { Metadata } from "next"
import {
  IconArrowRight,
  IconBellRinging,
  IconCalendarCheck,
  IconDatabase,
  IconMessageCircle,
  IconRobot,
  IconShieldCheck,
  IconUserStar,
} from "@tabler/icons-react"
import { Footer } from "@/components/marketing/footer"
import { ModuleSwitcher } from "@/components/marketing/module-switcher"
import { Navbar } from "@/components/marketing/navbar"
import { OvyxoraAiIllustration } from "./ovyxora-ai-illustration"

/**
 * OVYXORA — Page dédiée au module OVYXORA AI.
 * Copilote contextuel qui connaît les données de l'organisation (candidatures,
 * impayés, agenda) et respecte strictement les permissions RBAC de chaque rôle.
 */
export const metadata: Metadata = {
  title: "OVYXORA AI — Copilote intelligent",
  description:
    "Votre copilote IA connaît vos candidatures, vos impayés et votre agenda, répond en langage naturel et respecte strictement les permissions de chacun des 8 rôles RBAC.",
}

const FONCTIONNALITES = [
  {
    icon: IconMessageCircle,
    titre: "Assistant contextuel en langage naturel",
    texte:
      "Posez vos questions comme à un collègue expert : OVYXORA AI interroge vos données réelles — candidatures, factures, rendez-vous — et répond en une phrase actionnable.",
  },
  {
    icon: IconUserStar,
    titre: "Comparaison de candidats",
    texte:
      "« Compare les 3 meilleurs profils pour ce poste » : le copilote croise scores IA, compétences extraites et avancement du pipeline pour vous aider à trancher.",
  },
  {
    icon: IconBellRinging,
    titre: "Détection des impayés & relances rédigées",
    texte:
      "Les factures en retard sont repérées automatiquement et un brouillon de relance ferme mais courtois est prêt à être envoyé en un clic.",
  },
  {
    icon: IconCalendarCheck,
    titre: "Résumé de l'agenda",
    texte:
      "Chaque matin, recevez le point sur vos rendez-vous du jour : créneaux, clients, services — sans ouvrir le planning.",
  },
  {
    icon: IconShieldCheck,
    titre: "Isolation stricte par permissions RBAC",
    texte:
      "Chaque réponse est filtrée par les 8 rôles métiers d'OVYXORA : un prestataire ne verra jamais la trésorerie, un RH ne verra jamais les CV d'un autre service.",
  },
  {
    icon: IconDatabase,
    titre: "Réponses sourcées, jamais inventées",
    texte:
      "Le copilote ne s'appuie que sur les données de votre organisation : il cite la facture, la candidature ou le rendez-vous concerné, et avoue quand il ne sait pas.",
  },
]

const ROLES_COMPLETS = [
  { nom: "Propriétaire", acces: "Toutes les données, tous les modules" },
  { nom: "Administrateur", acces: "Configuration, utilisateurs, permissions" },
  { nom: "Responsable RH", acces: "Candidatures, vivier, entretiens" },
  { nom: "Responsable Finance", acces: "Trésorerie, factures, relances" },
  { nom: "Comptable", acces: "Documents, rapprochements, exports" },
  { nom: "Commercial(e)", acces: "Devis et clients personnels" },
  { nom: "Responsable Planification", acces: "Agendas, services, conflits" },
  { nom: "Collaborateur-Prestataire", acces: "Son propre agenda et ses prestations" },
]

export default function OvyxoraAiPage() {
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
            <IconRobot className="h-3.5 w-3.5 text-[#F59E0B]" stroke={2} />
            Module OVYXORA AI
          </span>
          <h1 className="mx-auto mt-5 max-w-3xl text-3xl font-bold tracking-tight sm:text-4xl lg:text-[2.75rem] lg:leading-tight">
            Votre{" "}
            <span className="text-[#F59E0B]">copilote intelligent</span> qui
            connaît votre activité et respecte vos permissions.
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-slate-600 sm:text-lg">
            OVYXORA AI traverse les modules pour répondre à vos questions
            métier — et applique à la lettre le cloisonnement des 8 rôles RBAC,
            pour que chacun ne voie que ses données.
          </p>
          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link
              href="/register"
              className="flex w-full items-center justify-center gap-2 rounded-full bg-[#F59E0B] px-8 py-3.5 text-sm font-bold text-white shadow-lg shadow-amber-500/30 transition-all hover:-translate-y-0.5 hover:bg-[#fbbf24] sm:w-auto"
            >
              Activer OVYXORA AI gratuitement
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

        {/* Illustration interactive : simulateur de rôles */}
        <section className="mx-auto max-w-6xl px-4 pb-20 sm:px-6">
          <OvyxoraAiIllustration />
        </section>

        {/* Fonctionnalités */}
        <section className="border-y border-slate-100 bg-slate-50/60 py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="mx-auto max-w-2xl text-center">
              <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
                Un copilote{" "}
                <span className="text-[#F59E0B]">utile et discipliné</span>
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-slate-600 sm:text-base">
                Pas un chatbot générique : un assistant connecté à vos données
                réelles et encadré par vos règles de sécurité.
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

        {/* Les 8 rôles RBAC */}
        <section className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
          <div className="mx-auto max-w-2xl text-center">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#172554]/[0.06] px-3 py-1 text-xs font-bold uppercase tracking-wide text-[#172554]">
              <IconShieldCheck className="h-3.5 w-3.5 text-[#F59E0B]" stroke={2} />
              Isolation RBAC
            </span>
            <h2 className="mt-4 text-2xl font-bold tracking-tight sm:text-3xl">
              8 rôles, 8 périmètres strictement cloisonnés
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-slate-600 sm:text-base">
              Le copilote hérite exactement des permissions de son
              interlocuteur : c&apos;est la même matrice qui protège vos pages,
              vos actions serveur et maintenant vos conversations IA.
            </p>
          </div>
          <div className="mt-12 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {ROLES_COMPLETS.map((role) => (
              <div
                key={role.nom}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-all hover:-translate-y-1 hover:shadow-lg"
              >
                <h3 className="text-sm font-bold text-[#172554]">{role.nom}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                  {role.acces}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* CTA final */}
        <section className="mx-auto max-w-6xl px-4 pb-20 sm:px-6">
          <div className="rounded-3xl bg-[#172554] px-6 py-12 text-center shadow-2xl shadow-slate-900/20 sm:px-12">
            <h2 className="text-2xl font-bold text-white sm:text-3xl">
              Posez la question, le copilote trouve la réponse
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-slate-300 sm:text-base">
              « Qui n&apos;a pas payé ce mois-ci ? » — « Compare mes meilleurs
              candidats » — « Résume mon agenda » : OVYXORA AI répond,
              respectueusement de vos permissions.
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
