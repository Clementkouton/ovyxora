import {
  IconCalendarEvent,
  IconReceipt2,
  IconRobot,
  IconUserStar,
} from "@tabler/icons-react"

/**
 * ===========================================================================
 * OVYXORA — Registre central des 4 modules
 * ---------------------------------------------------------------------------
 * Source de vérité partagée par le menu principal (dropdown Modules), le
 * footer global, l'index /modules, le sélecteur latéral des pages modules
 * et les pages dédiées elles-mêmes.
 * ===========================================================================
 */

export interface OvyxoraModule {
  /** Identifiant d'URL (ex. /modules/talent-ai). */
  slug: string
  /** Nom commercial affiché (navbar, footer, cartes). */
  name: string
  /** Accroche d'une ligne (menu déroulant, cartes). */
  tagline: string
  /** Paragraphe descriptif (index /modules, pages dédiées). */
  description: string
  href: string
  icon: typeof IconUserStar
  /** Rôles métiers RBAC qui exploitent le module au quotidien. */
  roles: string[]
}

export const OVYXORA_MODULES: OvyxoraModule[] = [
  {
    slug: "talent-ai",
    name: "Talent AI",
    tagline: "Recrutement, scoring IA des CV & Kanban",
    description:
      "Publiez vos offres, laissez l'IA analyser chaque CV, pilotez vos candidatures en pipeline Kanban et convertissez vos recrues en collaborateurs en un clic.",
    href: "/modules/talent-ai",
    icon: IconUserStar,
    roles: ["Propriétaire", "Administrateur", "Responsable RH"],
  },
  {
    slug: "cashflow-ai",
    name: "CashFlow AI",
    tagline: "Devis, factures PDF, dépenses & prévisions IA",
    description:
      "Devis et factures multi-devises (FCFA, EUR, USD), envoi PDF par Gmail, relances intelligentes, suivi des dépenses et prévisions de trésorerie à 30 / 60 / 90 jours.",
    href: "/modules/cashflow-ai",
    icon: IconReceipt2,
    roles: ["Propriétaire", "Responsable Finance", "Comptable", "Commercial(e)"],
  },
  {
    slug: "booklypro",
    name: "BooklyPro",
    tagline: "Réservations en ligne, planning & rappels auto",
    description:
      "Un agenda qui se remplit 24 h/24 grâce aux réservations OVYXORA Connect, des rappels automatiques 24 h et 1 h avant chaque rendez-vous et des factures générées sans effort.",
    href: "/modules/booklypro",
    icon: IconCalendarEvent,
    roles: ["Propriétaire", "Responsable Planification", "Collaborateur-Prestataire"],
  },
  {
    slug: "ovyxora-ai",
    name: "OVYXORA AI",
    tagline: "Assistant copilote contextuel sécurisé",
    description:
      "Un copilote qui connaît vos candidatures, vos impayés et votre agenda, répond en langage naturel et respecte strictement les permissions de chaque rôle.",
    href: "/modules/ovyxora-ai",
    icon: IconRobot,
    roles: ["Tous les rôles — réponses filtrées par permissions RBAC"],
  },
]

/** Retrouve un module par son identifiant d'URL (slug). */
export function getModuleBySlug(slug: string): OvyxoraModule | undefined {
  return OVYXORA_MODULES.find((module) => module.slug === slug)
}
