/**
 * ===========================================================================
 * OVYXORA — Cœur RBAC pur (sans dépendance serveur)
 * ---------------------------------------------------------------------------
 * Types, libellés et matrice ROLE_PERMISSIONS utilisables aussi bien côté
 * serveur que dans les composants clients (aucun import Prisma/Node).
 * ===========================================================================
 */

export type GlobalRole = "BUSINESS_USER" | "CONNECT_USER"
export const GLOBAL_ROLES: GlobalRole[] = ["BUSINESS_USER", "CONNECT_USER"]

export type MemberRole =
  | "OWNER"
  | "ADMIN"
  | "HR_MANAGER"
  | "FINANCE_MANAGER"
  | "ACCOUNTANT"
  | "SALES"
  | "PLANNING_MANAGER"
  | "STAFF"

export const MEMBER_ROLES: MemberRole[] = [
  "OWNER",
  "ADMIN",
  "HR_MANAGER",
  "FINANCE_MANAGER",
  "ACCOUNTANT",
  "SALES",
  "PLANNING_MANAGER",
  "STAFF",
]

export const MEMBER_ROLE_LABELS: Record<MemberRole, string> = {
  OWNER: "Propriétaire",
  ADMIN: "Administrateur",
  HR_MANAGER: "Responsable RH",
  FINANCE_MANAGER: "Responsable Finance",
  ACCOUNTANT: "Comptable",
  SALES: "Commercial(e)",
  PLANNING_MANAGER: "Responsable Planification",
  STAFF: "Collaborateur",
}

/** Couleurs de badge par rôle (variantes du composant Badge). */
export const MEMBER_ROLE_BADGE_VARIANTS: Record<MemberRole, "navy" | "amber" | "success" | "info" | "warning" | "danger" | "secondary" | "muted" | "outline"> = {
  OWNER: "navy",
  ADMIN: "amber",
  HR_MANAGER: "info",
  FINANCE_MANAGER: "success",
  ACCOUNTANT: "secondary",
  SALES: "warning",
  PLANNING_MANAGER: "muted",
  STAFF: "outline",
}

export type ModuleType = "TALENT_AI" | "CASHFLOW_AI" | "BOOKLY_PRO" | "OVYXORA_AI"

export const MODULE_TYPES: ModuleType[] = ["TALENT_AI", "CASHFLOW_AI", "BOOKLY_PRO", "OVYXORA_AI"]

export const MODULE_METADATA: Record<
  ModuleType,
  { label: string; tagline: string; description: string; gains: string[]; icon: string }
> = {
  TALENT_AI: {
    label: "Talent AI",
    tagline: "Recrutement augmenté par l'IA",
    description:
      "Publiez vos offres, analysez chaque CV automatiquement et pilotez votre pipeline de recrutement avec un scoring IA sur 100 points.",
    gains: [
      "Jusqu'à 70 % de temps gagné sur le tri des CV",
      "Scoring IA, points forts et points de vigilance par candidat",
      "Passerelle directe Recrutement vers votre équipe",
    ],
    icon: "users",
  },
  CASHFLOW_AI: {
    label: "CashFlow AI",
    tagline: "Facturation et trésorerie intelligentes",
    description:
      "CRM clients, devis et factures PDF professionnels, dépenses, relances IA et prévision de trésorerie à 30, 60 et 90 jours.",
    gains: [
      "Factures émises et relancées en quelques secondes",
      "Réduction du délai d'encaissement grâce aux relances IA",
      "Vision claire de votre cash à 90 jours",
    ],
    icon: "trending",
  },
  BOOKLY_PRO: {
    label: "BooklyPro",
    tagline: "Rendez-vous et planning d'équipe",
    description:
      "Catalogue de prestations, calendrier centralisé, réservation client en ligne et pont automatique vers la facturation CashFlow AI.",
    gains: [
      "Zéro créneau perdu : réservation en libre-service 24/7",
      "Rappels automatiques 24 h et 1 h avant chaque rendez-vous",
      "Facture générée dès la confirmation du rendez-vous",
    ],
    icon: "calendar",
  },
  OVYXORA_AI: {
    label: "OVYXORA AI",
    tagline: "Copilote transverse de votre organisation",
    description:
      "Un assistant conversationnel sécurisé qui exploite uniquement les données autorisées par votre rôle pour répondre à vos questions métier.",
    gains: [
      "Réponses instantanées contextualisées selon votre rôle",
      "Aucune fuite de données : permissions strictement respectées",
      "Prompts rapides pré-configurés par fonction",
    ],
    icon: "sparkles",
  },
}

export type PlanType = "FREEMIUM" | "PRO" | "ENTERPRISE"
export const PLAN_TYPES: PlanType[] = ["FREEMIUM", "PRO", "ENTERPRISE"]

// ---------------------------------------------------------------------------
// Permissions
// ---------------------------------------------------------------------------

export type Permission =
  | "manage_org"
  | "manage_team"
  | "manage_billing"
  | "hr_read"
  | "hr_write"
  | "finance_read"
  | "finance_write"
  | "accounting_write"
  | "sales_write"
  | "booking_manage_all"
  | "booking_manage_own"

export const ALL_PERMISSIONS: Permission[] = [
  "manage_org",
  "manage_team",
  "manage_billing",
  "hr_read",
  "hr_write",
  "finance_read",
  "finance_write",
  "accounting_write",
  "sales_write",
  "booking_manage_all",
  "booking_manage_own",
]

/**
 * Matrice complète des permissions par rôle.
 * - OWNER : toutes les actions, y compris la facturation et la gestion des rôles sensibles.
 * - ADMIN : toutes les actions opérationnelles (la facturation d'abonnement reste OWNER).
 * - Les rôles métier disposent de périmètres ciblés.
 */
export const ROLE_PERMISSIONS: Record<MemberRole, Permission[]> = {
  OWNER: [...ALL_PERMISSIONS],
  ADMIN: [
    "manage_org",
    "manage_team",
    "hr_read",
    "hr_write",
    "finance_read",
    "finance_write",
    "accounting_write",
    "sales_write",
    "booking_manage_all",
    "booking_manage_own",
  ],
  HR_MANAGER: ["hr_read", "hr_write", "booking_manage_own"],
  FINANCE_MANAGER: ["finance_read", "finance_write", "accounting_write", "booking_manage_own"],
  ACCOUNTANT: ["finance_read", "accounting_write", "booking_manage_own"],
  SALES: ["finance_read", "sales_write", "booking_manage_own"],
  PLANNING_MANAGER: ["booking_manage_all", "booking_manage_own"],
  STAFF: ["booking_manage_own"],
}

export function isMemberRole(value: unknown): value is MemberRole {
  return typeof value === "string" && MEMBER_ROLES.includes(value as MemberRole)
}

export function isModuleType(value: unknown): value is ModuleType {
  return typeof value === "string" && MODULE_TYPES.includes(value as ModuleType)
}

export function isGlobalRole(value: unknown): value is GlobalRole {
  return typeof value === "string" && GLOBAL_ROLES.includes(value as GlobalRole)
}

/** Vérifie qu'un rôle dispose d'au moins une des permissions requises. */
export function hasPermission(role: MemberRole, required: Permission | Permission[]): boolean {
  const granted = ROLE_PERMISSIONS[role] ?? []
  const requiredList = Array.isArray(required) ? required : [required]
  return requiredList.some((permission) => granted.includes(permission))
}

/** Parse une chaîne JSON sérialisée en tableau de chaînes (champs JSON sérialisés). */
export function parseJsonArray(value: string | null | undefined): string[] {
  try {
    const parsed = JSON.parse(value ?? "[]")
    return Array.isArray(parsed) ? parsed.map((item) => String(item)) : []
  } catch {
    return []
  }
}

/** Vérifie qu'un module est activé sur l'organisation (données sérialisées). */
export function organizationHasModuleData(activeModules: string, moduleType: ModuleType): boolean {
  return parseJsonArray(activeModules).includes(moduleType)
}

/**
 * Seul le OWNER peut nommer un autre OWNER ou un ADMIN, et transférer la
 * propriété. Un ADMIN peut attribuer les rôles métier inférieurs.
 */
export function canAssignRole(actorRole: MemberRole, targetRole: MemberRole): boolean {
  if (actorRole === "OWNER") return true
  if (actorRole === "ADMIN") return targetRole !== "OWNER" && targetRole !== "ADMIN"
  return false
}
