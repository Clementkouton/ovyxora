import Link from "next/link"
import type { Metadata } from "next"
import {
  IconArrowRight,
  IconClock,
  IconHeadset,
  IconMail,
  IconMapPin,
  IconWorld,
} from "@tabler/icons-react"
import { Footer } from "@/components/marketing/footer"
import { Navbar } from "@/components/marketing/navbar"
import { ContactForm } from "./contact-form"

/**
 * OVYXORA — Page Contact public.
 * Formulaire validé par Zod via la Server Action sendContactMessageAction
 * (Nodemailer / Gmail : notification à l'équipe + accusé de réception au
 * visiteur) et barre latérale : contact direct, horaires et raccourci vers
 * l'espace OVYXORA Connect.
 */
export const metadata: Metadata = {
  title: "Contact",
  description:
    "Contactez l'équipe OVYXORA : demande de démonstration, support technique, partenariat ou devis. Réponse garantie sous 24 h ouvrées.",
}

const HORAIRES = [
  { jour: "Lundi — Vendredi", heures: "09 h 00 — 18 h 00 (GMT)" },
  { jour: "Samedi", heures: "Sur rendez-vous" },
  { jour: "Dimanche", heures: "Fermé" },
]

export default function ContactPage() {
  return (
    <div className="min-h-screen bg-white text-[#172554] antialiased">
      <Navbar />

      <main className="pt-28">
        {/* Hero */}
        <section className="mx-auto max-w-6xl px-4 pb-12 pt-12 text-center sm:px-6">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#172554]/[0.06] px-3.5 py-1.5 text-xs font-bold uppercase tracking-wide text-[#172554]">
            <IconHeadset className="h-3.5 w-3.5 text-[#F59E0B]" stroke={2} />
            Nous sommes à votre écoute
          </span>
          <h1 className="mx-auto mt-5 max-w-3xl text-3xl font-bold tracking-tight sm:text-4xl lg:text-[2.75rem] lg:leading-tight">
            Parlons de votre organisation,{" "}
            <span className="text-[#F59E0B]">pas de nos logiciels</span>
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-slate-600 sm:text-lg">
            Démonstration, support, partenariat ou devis : décrivez votre
            contexte et notre équipe vous répond sous 24 h ouvrées.
          </p>
        </section>

        {/* Formulaire + barre latérale */}
        <section className="mx-auto max-w-6xl px-4 pb-20 sm:px-6">
          <div className="grid gap-8 lg:grid-cols-5">
            {/* Formulaire */}
            <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8 lg:col-span-3">
              <h2 className="text-lg font-bold text-[#172554]">
                Envoyer votre demande
              </h2>
              <p className="mt-1.5 text-sm text-slate-500">
                Tous les champs sont obligatoires — vos données restent
                confidentielles.
              </p>
              <div className="mt-6">
                <ContactForm />
              </div>
            </div>

            {/* Barre latérale */}
            <div className="flex flex-col gap-5 lg:col-span-2">
              {/* Contact direct */}
              <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
                <h2 className="text-sm font-black uppercase tracking-wide text-slate-500">
                  Contact direct
                </h2>
                <div className="mt-4 space-y-3 text-sm">
                  <p className="flex items-center gap-2.5">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#172554]">
                      <IconMail className="h-4.5 w-4.5 text-[#F59E0B]" stroke={1.8} />
                    </span>
                    <span>
                      <span className="block text-xs text-slate-500">E-mail</span>
                      <a
                        href="mailto:contact@ovyxora.com"
                        className="font-bold text-[#172554] hover:text-[#d97706]"
                      >
                        contact@ovyxora.com
                      </a>
                    </span>
                  </p>
                  <p className="flex items-center gap-2.5">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#172554]">
                      <IconMapPin className="h-4.5 w-4.5 text-[#F59E0B]" stroke={1.8} />
                    </span>
                    <span>
                      <span className="block text-xs text-slate-500">Présence</span>
                      <span className="font-bold text-[#172554]">
                        Dakar · Abidjan · Paris
                      </span>
                    </span>
                  </p>
                </div>
              </div>

              {/* Horaires */}
              <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
                <h2 className="flex items-center gap-2 text-sm font-black uppercase tracking-wide text-slate-500">
                  <IconClock className="h-4 w-4 text-[#F59E0B]" stroke={2} />
                  Horaires du support
                </h2>
                <ul className="mt-4 space-y-2.5">
                  {HORAIRES.map((ligne) => (
                    <li
                      key={ligne.jour}
                      className="flex items-center justify-between gap-2 text-sm"
                    >
                      <span className="font-semibold text-[#172554]">{ligne.jour}</span>
                      <span className="text-slate-500">{ligne.heures}</span>
                    </li>
                  ))}
                </ul>
                <p className="mt-4 rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs leading-relaxed text-slate-600 ring-1 ring-slate-100">
                  Réponse garantie sous 24 h ouvrées — prioritaire sous 4 h
                  pour les clients Business Pro et Entreprise.
                </p>
              </div>

              {/* Raccourci OVYXORA Connect */}
              <div className="rounded-3xl bg-[#172554] p-6 shadow-lg shadow-slate-900/15">
                <h2 className="flex items-center gap-2 text-sm font-black uppercase tracking-wide text-white">
                  <IconWorld className="h-4 w-4 text-[#F59E0B]" stroke={2} />
                  OVYXORA Connect
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-slate-300">
                  Client ou candidat ? Explorez les offres et services des
                  organisations OVYXORA et réservez sans créer de compte.
                </p>
                <Link
                  href="/connect"
                  className="mt-4 flex items-center justify-center gap-2 rounded-full bg-[#F59E0B] px-6 py-3 text-sm font-bold text-white transition-all hover:-translate-y-0.5 hover:bg-[#fbbf24]"
                >
                  Ouvrir l&apos;espace Connect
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
