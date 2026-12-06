import Link from "next/link"
import type { Metadata } from "next"
import {
  IconArrowRight,
  IconBellRinging,
  IconCalendarCheck,
  IconCalendarEvent,
  IconClock,
  IconShieldCheck,
  IconWallet,
  IconWorld,
} from "@tabler/icons-react"
import { Footer } from "@/components/marketing/footer"
import { ModuleSwitcher } from "@/components/marketing/module-switcher"
import { Navbar } from "@/components/marketing/navbar"
import { BooklyproIllustration } from "./booklypro-illustration"

/**
 * OVYXORA — Page dédiée au module BooklyPro.
 * Agenda rempli 24 h/24 : réservations en ligne via OVYXORA Connect,
 * planification par collaborateur, rappels automatiques et pont facturation.
 */
export const metadata: Metadata = {
  title: "BooklyPro — Réservations & planning",
  description:
    "Remplissez votre agenda 24 h/24 : réservations en ligne sans inscription, planning par collaborateur, rappels automatiques 24 h et 1 h avant, et factures générées automatiquement.",
}

const FONCTIONNALITES = [
  {
    icon: IconWallet,
    titre: "Catalogue de services tarifé",
    texte:
      "Chaque prestation a sa durée, son prix et sa devise : le client choisit, le planning se remplit et le montant est déjà connu.",
  },
  {
    icon: IconCalendarCheck,
    titre: "Planification par collaborateur",
    texte:
      "Chaque prestataire dispose de son agenda, de ses horaires et de ses jours d'ouverture — le moteur d'availabilités évite les doubles réservations.",
  },
  {
    icon: IconWorld,
    titre: "Réservations OVYXORA Connect sans friction",
    texte:
      "Vos clients réservent depuis votre vitrine publique, sans créer de compte : trois clics et le créneau est bloqué.",
  },
  {
    icon: IconBellRinging,
    titre: "Rappels automatiques 24 h et 1 h avant",
    texte:
      "Les e-mails de rappel partent tout seuls depuis Gmail : les rendez-vous manqués chutent et votre journée reste remplie.",
  },
  {
    icon: IconCalendarEvent,
    titre: "Horaires et jours d'ouverture configurables",
    texte:
      "Vacances, mi-temps, créneaux spéciaux : le calendrier respecte les règles de chaque organisation et de chaque collaborateur.",
  },
  {
    icon: IconClock,
    titre: "Pont automatique vers CashFlow AI",
    texte:
      "Dès la prestation confirmée, une facture est préparée dans CashFlow AI avec le client, le service et le tarif — prête à être envoyée.",
  },
]

const ROLES = [
  {
    nom: "Propriétaire",
    detail:
      "Vue de tous les agendas, configuration globale des services et contrôle du taux de remplissage de l'organisation.",
  },
  {
    nom: "Responsable Planification",
    detail:
      "Répartit les prestations, gère les indisponibilités et arbitre les demandes de créneaux en conflit.",
  },
  {
    nom: "Collaborateur-Prestataire",
    detail:
      "Consulte son propre agenda, confirme ses rendez-vous et laisse le pont facturation travailler pour lui.",
  },
]

export default function BooklyproPage() {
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
            <IconCalendarEvent className="h-3.5 w-3.5 text-[#F59E0B]" stroke={2} />
            Module BooklyPro
          </span>
          <h1 className="mx-auto mt-5 max-w-3xl text-3xl font-bold tracking-tight sm:text-4xl lg:text-[2.75rem] lg:leading-tight">
            Remplissez votre agenda{" "}
            <span className="text-[#F59E0B]">24 h/24</span> et éliminez les
            rendez-vous manqués.
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-slate-600 sm:text-lg">
            Réservations en ligne, planning par collaborateur et rappels
            automatiques : vos clients réservent pendant que vous travaillez —
            et personne n&apos;oublie plus un rendez-vous.
          </p>
          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link
              href="/register"
              className="flex w-full items-center justify-center gap-2 rounded-full bg-[#F59E0B] px-8 py-3.5 text-sm font-bold text-white shadow-lg shadow-amber-500/30 transition-all hover:-translate-y-0.5 hover:bg-[#fbbf24] sm:w-auto"
            >
              Activer BooklyPro gratuitement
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

        {/* Illustration interactive : agenda hebdomadaire */}
        <section className="mx-auto max-w-6xl px-4 pb-20 sm:px-6">
          <BooklyproIllustration />
        </section>

        {/* Fonctionnalités */}
        <section className="border-y border-slate-100 bg-slate-50/60 py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="mx-auto max-w-2xl text-center">
              <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
                Un agenda qui <span className="text-[#F59E0B]">travaille la nuit</span>
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-slate-600 sm:text-base">
                Tant que vous dormez, votre vitrine Connect prend les
                réservations, envoie les confirmations et programme les rappels.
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
                Chaque prestataire ne voit que son agenda
              </h2>
              <p className="mt-4 text-sm leading-relaxed text-slate-600 sm:text-base">
                Un salon de coiffure, une clinique ou un cabinet de conseil :
                chaque collaborateur-prestataire gère ses créneaux sans jamais
                accéder aux agendas — ni aux finances — de ses collègues.
              </p>
              <div className="mt-6 flex items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                <IconWallet className="h-5 w-5 shrink-0 text-[#F59E0B]" stroke={2} />
                Pont BooklyPro → CashFlow AI : la facture de chaque prestation
                est préparée automatiquement.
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
              Vos clients réservent en 3 clics, vous ne perdez plus un créneau
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-slate-300 sm:text-base">
              BooklyPro connecte votre vitrine Connect à vos agendas : zéro
              téléphone, zéro allers-retours de messages.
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
