import Link from "next/link"
import type { Metadata } from "next"
import {
  IconArrowRight,
  IconBrain,
  IconCode,
  IconCoins,
  IconLayoutDashboard,
  IconRocket,
  IconShieldCheck,
  IconSparkles,
  IconWand,
  IconWorld,
} from "@tabler/icons-react"
import { Footer } from "@/components/marketing/footer"
import { Navbar } from "@/components/marketing/navbar"
import { OVYXORA_MODULES } from "@/lib/modules"

/**
 * OVYXORA — Page À propos.
 * La vision : un écosystème modulaire intelligent qui unifie la gestion
 * interne (espace Business) et les interactions clients / candidats (espace
 * Connect). Section dédiée au fondateur : KOUTON Clément.
 */
export const metadata: Metadata = {
  title: "À propos",
  description:
    "La vision d'OVYXORA : unifier la gestion d'entreprise et l'espace client dans un écosystème modulaire intelligent. Fondée par KOUTON Clément, Ingénieur Logiciel, Développeur d'Automatisation & d'Assistants IA.",
}

const PRINCIPES = [
  {
    icon: IconSparkles,
    titre: "L'IA utile, jamais gadget",
    texte:
      "Chaque fonction IA répond à une douleur réelle : trier des CV, rédiger une relance, résumer une journée. Pas de chatbot décoratif.",
  },
  {
    icon: IconShieldCheck,
    titre: "La sécurité par défaut",
    texte:
      "8 rôles RBAC, isolation stricte par organisation, journalisation des actions sensibles : les permissions ne sont pas une option, c'est le socle.",
  },
  {
    icon: IconWorld,
    titre: "Pensé ici, utile partout",
    texte:
      "FCFA, EUR, USD, horaires GMT, mobilité d'abord : OVYXORA part des réalités africaines et sert les organisations du monde entier.",
  },
  {
    icon: IconWand,
    titre: "Un seul outil au lieu de cinq",
    texte:
      "Recrutement, facturation, réservations et copilote partagent les mêmes données : plus de double saisie, plus d'outils qui ne se parlent pas.",
  },
]

const EXPERTISES_FONDATEUR = [
  {
    icon: IconLayoutDashboard,
    titre: "Architecture SaaS",
    texte:
      "Conception de plateformes multi-tenant : Next.js, TypeScript strict, Prisma, déploiement continu sur Vercel.",
  },
  {
    icon: IconCode,
    titre: "Automatisation des processus métier",
    texte:
      "E-mails transactionnels, ponts entre modules, facturation et planification automatisées : le logiciel travaille pendant que l'équipe avance.",
  },
  {
    icon: IconBrain,
    titre: "Assistants IA sur mesure",
    texte:
      "Intégration de copilotes contextuels et sécurisés, qui comprennent le métier de l'organisation et respectent ses permissions.",
  },
]

const CHIFFRES = [
  { valeur: "4", label: "modules experts interconnectés" },
  { valeur: "8", label: "rôles RBAC strictement cloisonnés" },
  { valeur: "2", label: "espaces connectés : Business & Connect" },
  { valeur: "3", label: "devises natives : FCFA, EUR, USD" },
]

export default function AboutPage() {
  return (
    <div className="min-h-screen bg-white text-[#172554] antialiased">
      <Navbar />

      <main className="pt-28">
        {/* Hero — vision */}
        <section className="mx-auto max-w-6xl px-4 pb-16 pt-12 text-center sm:px-6">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#172554]/[0.06] px-3.5 py-1.5 text-xs font-bold uppercase tracking-wide text-[#172554]">
            <IconRocket className="h-3.5 w-3.5 text-[#F59E0B]" stroke={2} />
            Notre vision
          </span>
          <h1 className="mx-auto mt-5 max-w-3xl text-3xl font-bold tracking-tight sm:text-4xl lg:text-[2.75rem] lg:leading-tight">
            Unifier la gestion d&apos;entreprise et l&apos;espace client dans
            un <span className="text-[#F59E0B]">écosystème intelligent</span>
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-slate-600 sm:text-lg">
            OVYXORA est né d&apos;un constat simple : les organisations jonglent
            avec cinq outils qui ne se parlent pas, pendant que leurs clients et
            candidats attendent des réponses rapides. Notre réponse : un
            écosystème modulaire où chaque module excelle dans son métier — et
            où tout se parle.
          </p>
        </section>

        {/* Deux espaces, un écosystème */}
        <section className="mx-auto max-w-6xl px-4 pb-16 sm:px-6">
          <div className="grid gap-5 lg:grid-cols-2">
            <div className="rounded-3xl border border-slate-200 bg-white p-7 shadow-sm sm:p-8">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#172554]">
                <IconLayoutDashboard className="h-5.5 w-5.5 text-[#F59E0B]" stroke={1.8} />
              </span>
              <h2 className="mt-4 text-xl font-bold text-[#172554]">
                L&apos;espace Business — gérer
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-slate-600">
                Le quartier général interne : recrutement avec scoring IA,
                trésorerie et facturation multi-devises, planning des
                prestataires et copilote OVYXORA AI. Chaque rôle y voit
                exactement son périmètre, piloté par la matrice RBAC.
              </p>
              <div className="mt-4 flex flex-wrap gap-1.5">
                {OVYXORA_MODULES.map((module) => (
                  <span
                    key={module.slug}
                    className="rounded-full bg-slate-50 px-2.5 py-1 text-[11px] font-bold text-[#172554] ring-1 ring-slate-200"
                  >
                    {module.name}
                  </span>
                ))}
              </div>
            </div>
            <div className="rounded-3xl border border-[#F59E0B]/40 bg-[#FFF9EB] p-7 shadow-sm sm:p-8">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#F59E0B]">
                <IconWorld className="h-5.5 w-5.5 text-white" stroke={1.8} />
              </span>
              <h2 className="mt-4 text-xl font-bold text-[#172554]">
                L&apos;espace Connect — interagir
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-slate-600">
                La vitrine publique de chaque organisation : les candidats
                postulent sans inscription et se voient notifier de leur
                statut, les clients réservent en trois clics et reçoivent leurs
                rappels — pendant que les données remontent automatiquement
                dans les modules Business.
              </p>
              <div className="mt-4 flex flex-wrap gap-1.5">
                {["Candidatures sans compte", "Réservations en ligne", "Statuts notifiés", "Zéro friction"].map(
                  (chip) => (
                    <span
                      key={chip}
                      className="rounded-full bg-white px-2.5 py-1 text-[11px] font-bold text-[#d97706] ring-1 ring-[#F59E0B]/40"
                    >
                      {chip}
                    </span>
                  )
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Principes */}
        <section className="border-y border-slate-100 bg-slate-50/60 py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="mx-auto max-w-2xl text-center">
              <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
                Quatre principes qui{" "}
                <span className="text-[#F59E0B]">ne bougent pas</span>
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-slate-600 sm:text-base">
                Les fonctionnalités évoluent chaque semaine ; ces convictions
                structurent chaque décision depuis le premier jour.
              </p>
            </div>
            <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {PRINCIPES.map((principe) => {
                const Icon = principe.icon
                return (
                  <div
                    key={principe.titre}
                    className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition-all hover:-translate-y-1 hover:shadow-lg"
                  >
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#172554]">
                      <Icon className="h-5.5 w-5.5 text-[#F59E0B]" stroke={1.8} />
                    </span>
                    <h3 className="mt-4 text-base font-bold text-[#172554]">
                      {principe.titre}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-slate-600">
                      {principe.texte}
                    </p>
                  </div>
                )
              })}
            </div>
          </div>
        </section>

        {/* Chiffres produit factuels */}
        <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
          <div className="grid grid-cols-2 gap-5 lg:grid-cols-4">
            {CHIFFRES.map((chiffre) => (
              <div
                key={chiffre.label}
                className="rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm"
              >
                <p className="text-4xl font-black tracking-tight text-[#F59E0B]">
                  {chiffre.valeur}
                </p>
                <p className="mt-2 text-xs font-semibold leading-snug text-slate-600">
                  {chiffre.label}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Fondateur */}
        <section className="mx-auto max-w-6xl px-4 pb-20 sm:px-6">
          <div className="overflow-hidden rounded-[2rem] border border-slate-200 bg-gradient-to-br from-slate-50 to-white shadow-xl shadow-slate-900/10">
            <div className="grid gap-8 p-7 sm:p-10 lg:grid-cols-3">
              {/* Carte identité */}
              <div className="flex flex-col items-center text-center lg:items-start lg:text-left">
                <span className="flex h-24 w-24 items-center justify-center rounded-3xl bg-[#172554] shadow-lg shadow-slate-900/20">
                  <span className="text-2xl font-black text-[#F59E0B]">KC</span>
                </span>
                <h2 className="mt-5 text-xl font-bold text-[#172554]">
                  KOUTON Clément
                </h2>
                <p className="mt-1.5 text-sm font-semibold text-[#d97706]">
                  Ingénieur Logiciel, Développeur
                  <br className="hidden sm:block" /> d&apos;Automatisation &amp;
                  d&apos;Assistants IA
                </p>
                <p className="mt-3 text-xs font-medium uppercase tracking-[0.14em] text-slate-500">
                  Fondateur d&apos;OVYXORA
                </p>
              </div>

              {/* Récit + expertises */}
              <div className="lg:col-span-2">
                <blockquote className="rounded-2xl border-l-4 border-[#F59E0B] bg-white px-5 py-4 text-sm italic leading-relaxed text-slate-700 shadow-sm">
                  « J&apos;ai fondé OVYXORA parce que les outils que je voyais
                  partout forçaient un choix impossible : soit des logiciels
                  puissants mais inaccessibles, soit des outils simples mais
                  compartimentés. Un logiciel moderne doit faire les deux —
                  être profond pour l&apos;équipe, invisible pour le client. »
                </blockquote>
                <p className="mt-5 text-sm leading-relaxed text-slate-600">
                  Ingénieur logiciel passionné par les systèmes qui travaillent
                  pour les gens, KOUTON Clément a conçu OVYXORA comme un
                  produit complet : du schéma de base de données aux e-mails
                  transactionnels, de la matrice de permissions aux copilotes
                  IA contextuels.
                </p>
                <div className="mt-6 grid gap-4 sm:grid-cols-3">
                  {EXPERTISES_FONDATEUR.map((expertise) => {
                    const Icon = expertise.icon
                    return (
                      <div
                        key={expertise.titre}
                        className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
                      >
                        <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#172554]">
                          <Icon className="h-4.5 w-4.5 text-[#F59E0B]" stroke={1.8} />
                        </span>
                        <h3 className="mt-3 text-sm font-bold text-[#172554]">
                          {expertise.titre}
                        </h3>
                        <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                          {expertise.texte}
                        </p>
                      </div>
                    )
                  })}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-x-8 gap-y-2 border-t border-slate-100 bg-white/70 px-5 py-4 text-xs text-slate-500">
              <span className="flex items-center gap-1.5">
                <IconCoins className="h-3.5 w-3.5 text-[#F59E0B]" stroke={2} />
                SaaS multi-devises FCFA · EUR · USD
              </span>
              <span className="flex items-center gap-1.5">
                <IconShieldCheck className="h-3.5 w-3.5 text-[#F59E0B]" stroke={2} />
                Sécurité RBAC de conception
              </span>
              <span className="flex items-center gap-1.5">
                <IconBrain className="h-3.5 w-3.5 text-[#F59E0B]" stroke={2} />
                IA contextuelle intégrée
              </span>
            </div>
          </div>
        </section>

        {/* CTA */}
        <section className="mx-auto max-w-6xl px-4 pb-20 sm:px-6">
          <div className="rounded-3xl bg-[#172554] px-6 py-12 text-center shadow-2xl shadow-slate-900/20 sm:px-12">
            <h2 className="text-2xl font-bold text-white sm:text-3xl">
              Construisons ensemble la prochaine étape
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-slate-300 sm:text-base">
              Que vous soyez organisation en croissance, partenaire ou
              talent curieux : il y a une place pour vous dans
              l&apos;écosystème OVYXORA.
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
                href="/contact"
                className="flex w-full items-center justify-center gap-2 rounded-full border border-white/20 bg-white/[0.06] px-8 py-3.5 text-sm font-bold text-white transition-all hover:-translate-y-0.5 hover:bg-white/10 sm:w-auto"
              >
                Contacter l&apos;équipe
              </Link>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  )
}
