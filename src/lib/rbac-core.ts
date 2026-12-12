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

// ---------------------------------------------------------------------------
// RBAC granulaire — format "ressource:action" (Étape 1)
// ---------------------------------------------------------------------------
// Le cœur historique ci-dessus (permissions grossières par MemberRole) reste
// inchangé et continue d'alimenter les server actions existantes. L'extension
// granulaire ci-dessous complète la matrice pour les rôles personnalisés
// (CustomRole) et les 15 profils métier du cahier des charges OVYXORA.

// Rôles plateforme (hors RBAC organisationnel) : administration du SaaS.
export type PlatformRole = "USER" | "SUPPORT_ADMIN" | "SUPER_ADMIN"
export const PLATFORM_ROLES: PlatformRole[] = ["USER", "SUPPORT_ADMIN", "SUPER_ADMIN"]

export const PLATFORM_ROLE_LABELS: Record<PlatformRole, string> = {
  USER: "Utilisateur",
  SUPPORT_ADMIN: "Administrateur support",
  SUPER_ADMIN: "Super administrateur",
}

export function isPlatformRole(value: unknown): value is PlatformRole {
  return typeof value === "string" && PLATFORM_ROLES.includes(value as PlatformRole)
}

/** Seul le SUPER_ADMIN dispose de l'accès global à la plateforme. */
export function isSuperAdmin(platformRole: string): boolean {
  return platformRole === "SUPER_ADMIN"
}

/** Membres de l'équipe plateforme (SUPER_ADMIN ou SUPPORT_ADMIN). */
export function isPlatformStaff(platformRole: string): boolean {
  return platformRole === "SUPER_ADMIN" || platformRole === "SUPPORT_ADMIN"
}

/** Actions canoniques de chaque ressource granulaire. */
export type GranularAction =
  | "view"
  | "create"
  | "update"
  | "delete"
  | "approve"
  | "export"
  | "manage"
  | "assign"
  | "share"

export const GRANULAR_ACTIONS: GranularAction[] = [
  "view",
  "create",
  "update",
  "delete",
  "approve",
  "export",
  "manage",
  "assign",
  "share",
]

export const GRANULAR_ACTION_LABELS: Record<GranularAction, string> = {
  view: "Consulter",
  create: "Créer",
  update: "Modifier",
  delete: "Supprimer",
  approve: "Valider",
  export: "Exporter",
  manage: "Administrer",
  assign: "Affecter",
  share: "Partager",
}

/** Format strict : "*" ou "ressource:action". Actions canoniques + actions
 *  héritées du planning BooklyPro (manage_all / manage_own). */
export const GRANULAR_PERMISSION_PATTERN =
  /^(\*|[a-z0-9_]+:(\*|view|create|update|delete|approve|export|manage|assign|share|manage_all|manage_own))$/

/** Actions héritées du module BooklyPro, reconnues au même titre que les 9
 *  canoniques pour préserver la compatibilité avec le copilote existant. */
export const BOOKING_LEGACY_ACTIONS = ["manage_all", "manage_own"] as const

export function isValidGranularPermission(value: unknown): value is string {
  return typeof value === "string" && GRANULAR_PERMISSION_PATTERN.test(value.trim())
}

/** Filtre et dédoublonne une liste de permissions saisies ou stockées en JSON. */
export function sanitizeGranularPermissions(values: unknown): string[] {
  if (!Array.isArray(values)) return []
  const seen = new Set<string>()
  for (const raw of values) {
    if (isValidGranularPermission(raw)) seen.add(raw.trim())
  }
  return [...seen]
}

/**
 * Correspondance d'une permission accordée vers une permission requise :
 *  - "*" accorde tout ;
 *  - "ressource:*" accorde toutes les actions de la ressource ;
 *  - "ressource:manage" accorde toutes les actions de la ressource SAUF
 *    "approve" — la séparation des tâches (préparer ≠ valider) est préservée ;
 *  - "bookings:manage_all" couvre "bookings:manage_own" et toutes les actions
 *    canoniques du planning ;
 *  - correspondance exacte sinon.
 */
export function permissionSatisfies(granted: string, required: string): boolean {
  if (granted === "*") return true
  if (granted === required) return true
  if (granted === "bookings:manage_all" && required === "bookings:manage_own") return true
  if (granted === "bookings:manage_all" && required.startsWith("bookings:")) return true
  if (granted.endsWith(":*")) {
    return required.startsWith(granted.slice(0, -1))
  }
  const [grantedResource, grantedAction] = granted.split(":")
  const [requiredResource, requiredAction] = required.split(":")
  return (
    grantedResource === requiredResource &&
    grantedAction === "manage" &&
    requiredAction !== "approve"
  )
}

/** Vérifie qu'au moins une permission accordée couvre chaque permission requise. */
export function hasGranularPermission(
  permissions: string[],
  required: string | string[]
): boolean {
  const requiredList = Array.isArray(required) ? required : [required]
  return requiredList.every((required) =>
    permissions.some((granted) => permissionSatisfies(granted, required))
  )
}

// ---------------------------------------------------------------------------
// Les 15 profils métier prédéfinis (cahier des charges OVYXORA)
// ---------------------------------------------------------------------------
// 8 profils correspondent aux MemberRole natifs ; les 7 autres (Resp.
// Département, Recruteur, Évaluateur, Caissier, Gestionnaire de Dépenses,
// Prestataire, Resp. Établissement) sont instanciés comme CustomRole
// isSystem=true lors du provisionnement d'une organisation.

export type GranularPresetId =
  | "OWNER"
  | "ADMIN"
  | "DEPT_MANAGER"
  | "HR_MANAGER"
  | "RECRUITER"
  | "EVALUATOR"
  | "EMPLOYEE"
  | "FINANCE_MANAGER"
  | "ACCOUNTANT"
  | "CASHIER"
  | "SALES"
  | "EXPENSE_MANAGER"
  | "PLANNING_MANAGER"
  | "SERVICE_PROVIDER"
  | "BRANCH_MANAGER"

export interface GranularPreset {
  /** Libellé FR affiché dans l'interface. */
  label: string
  /** Périmètre du profil. */
  description: string
  /** MemberRole natif équivalent (null = rôle personnalisé à créer). */
  memberRole: MemberRole | null
  /** Permissions granulaires du profil. */
  permissions: string[]
}

export const GRANULAR_PRESETS: Record<GranularPresetId, GranularPreset> = {
  OWNER: {
    label: "Propriétaire",
    description: "Contrôle total de l'organisation, de l'abonnement et des accès.",
    memberRole: "OWNER",
    permissions: ["*"],
  },
  ADMIN: {
    label: "Administrateur",
    description: "Toutes les opérations courantes ; la facturation de l'abonnement reste au propriétaire.",
    memberRole: "ADMIN",
    permissions: [
      "settings:manage",
      "branches:*",
      "team:*",
      "roles:view",
      "roles:create",
      "roles:update",
      "subscription:view",
      "customers:*",
      "quotes:*",
      "invoices:*",
      "credit_notes:*",
      "payments:*",
      "expenses:*",
      "cashflow_reports:*",
      "job_offers:*",
      "applications:*",
      "cv:view",
      "interviews:*",
      "employees:*",
      "hr_reports:*",
      "services:*",
      "bookings:*",
      "ai_assistant:view",
      "automations:*",
      "audit:view",
      "documents:*",
    ],
  },
  DEPT_MANAGER: {
    label: "Responsable de département",
    description: "Pilote son service : collaborateurs, objectifs et rapports de son périmètre.",
    memberRole: null,
    permissions: [
      "settings:view",
      "team:view",
      "team:assign",
      "employees:view",
      "employees:update",
      "job_offers:view",
      "applications:view",
      "interviews:view",
      "hr_reports:view",
      "hr_reports:export",
      "bookings:view",
      "audit:view",
      "ai_assistant:view",
    ],
  },
  HR_MANAGER: {
    label: "Responsable RH",
    description: "Gestion complète du recrutement, des employés et des rapports RH.",
    memberRole: "HR_MANAGER",
    permissions: [
      "job_offers:*",
      "applications:*",
      "cv:view",
      "interviews:*",
      "employees:*",
      "hr_reports:view",
      "hr_reports:export",
      "bookings:manage_own",
      "documents:view",
      "ai_assistant:view",
    ],
  },
  RECRUITER: {
    label: "Recruteur",
    description: "Exécute le recrutement : offres affectées, CV, entretiens et suivi des candidatures.",
    memberRole: null,
    permissions: [
      "job_offers:view",
      "job_offers:update",
      "applications:view",
      "applications:create",
      "applications:update",
      "cv:view",
      "interviews:view",
      "interviews:create",
      "interviews:update",
      "hr_reports:view",
      "bookings:manage_own",
      "ai_assistant:view",
    ],
  },
  EVALUATOR: {
    label: "Évaluateur",
    description: "Participe aux entretiens qui lui sont attribués et soumet ses grilles d'évaluation.",
    memberRole: null,
    permissions: [
      "interviews:view",
      "interviews:update",
      "applications:view",
      "cv:view",
    ],
  },
  EMPLOYEE: {
    label: "Collaborateur",
    description: "Espace personnel : profil, agenda, documents et rendez-vous qui lui sont affectés.",
    memberRole: null,
    permissions: [
      "employees:view",
      "bookings:manage_own",
      "documents:view",
      "ai_assistant:view",
    ],
  },
  FINANCE_MANAGER: {
    label: "Responsable Financier",
    description: "Supervision financière : factures, avoirs, encaissements et validation des dépenses.",
    memberRole: "FINANCE_MANAGER",
    permissions: [
      "invoices:*",
      "credit_notes:*",
      "payments:*",
      "expenses:*",
      "cashflow_reports:*",
      "quotes:view",
      "quotes:approve",
      "customers:view",
      "bookings:manage_own",
      "audit:view",
      "ai_assistant:view",
    ],
  },
  ACCOUNTANT: {
    label: "Comptable",
    description: "Prépare devis, factures et règlements ; la validation reste au responsable financier.",
    memberRole: "ACCOUNTANT",
    permissions: [
      "invoices:view",
      "invoices:create",
      "invoices:update",
      "invoices:delete",
      "invoices:export",
      "credit_notes:view",
      "credit_notes:create",
      "credit_notes:export",
      "payments:view",
      "payments:create",
      "payments:export",
      "expenses:view",
      "expenses:create",
      "expenses:update",
      "expenses:export",
      "quotes:view",
      "quotes:create",
      "quotes:update",
      "quotes:export",
      "cashflow_reports:view",
      "cashflow_reports:export",
      "customers:view",
      "customers:create",
      "customers:update",
      "documents:view",
      "ai_assistant:view",
    ],
  },
  CASHIER: {
    label: "Caissier",
    description: "Encaisse les règlements avec référence et reçu ; aucune modification des tarifs.",
    memberRole: null,
    permissions: [
      "invoices:view",
      "payments:view",
      "payments:create",
      "cashflow_reports:view",
      "bookings:manage_own",
    ],
  },
  SALES: {
    label: "Commercial(e)",
    description: "Prospects, devis et suivi clientèle ; transforme un devis accepté en facture.",
    memberRole: "SALES",
    permissions: [
      "customers:view",
      "customers:create",
      "customers:update",
      "quotes:view",
      "quotes:create",
      "quotes:update",
      "quotes:export",
      "invoices:view",
      "invoices:create",
      "payments:view",
      "cashflow_reports:view",
      "bookings:manage_own",
      "ai_assistant:view",
    ],
  },
  EXPENSE_MANAGER: {
    label: "Gestionnaire de Dépenses",
    description: "Soumet et documente les dépenses ; ne peut jamais valider ses propres demandes.",
    memberRole: null,
    permissions: [
      "expenses:view",
      "expenses:create",
      "expenses:update",
      "expenses:export",
      "cashflow_reports:view",
      "documents:view",
    ],
  },
  PLANNING_MANAGER: {
    label: "Responsable Planification",
    description: "Pilote le calendrier global, les prestations et l'affectation des collaborateurs.",
    memberRole: "PLANNING_MANAGER",
    permissions: [
      "bookings:*",
      "bookings:manage_all",
      "bookings:manage_own",
      "services:*",
      "customers:view",
      "employees:view",
      "branches:view",
      "ai_assistant:view",
    ],
  },
  SERVICE_PROVIDER: {
    label: "Prestataire",
    description: "Son propre agenda : prestations assignées, disponibilités et notes clients.",
    memberRole: null,
    permissions: [
      "bookings:manage_own",
      "bookings:view",
      "services:view",
      "customers:view",
      "documents:view",
    ],
  },
  BRANCH_MANAGER: {
    label: "Responsable d'Établissement",
    description: "Pilote un établissement : planning local, services et revenus autorisés.",
    memberRole: null,
    permissions: [
      "branches:view",
      "bookings:*",
      "bookings:manage_all",
      "bookings:manage_own",
      "services:*",
      "team:view",
      "team:assign",
      "employees:view",
      "payments:view",
      "customers:view",
      "cashflow_reports:view",
      "cashflow_reports:export",
      "ai_assistant:view",
    ],
  },
}

/** Ordre d'affichage des profils dans l'interface (Sélection d'un rôle). */
export const PRESET_ORDER: GranularPresetId[] = [
  "OWNER",
  "ADMIN",
  "DEPT_MANAGER",
  "HR_MANAGER",
  "RECRUITER",
  "EVALUATOR",
  "EMPLOYEE",
  "FINANCE_MANAGER",
  "ACCOUNTANT",
  "CASHIER",
  "SALES",
  "EXPENSE_MANAGER",
  "PLANNING_MANAGER",
  "SERVICE_PROVIDER",
  "BRANCH_MANAGER",
]

/** Profil prédéfini équivalent à chaque MemberRole natif. */
export const NATIVE_ROLE_PRESET: Record<MemberRole, GranularPresetId> = {
  OWNER: "OWNER",
  ADMIN: "ADMIN",
  HR_MANAGER: "HR_MANAGER",
  FINANCE_MANAGER: "FINANCE_MANAGER",
  ACCOUNTANT: "ACCOUNTANT",
  SALES: "SALES",
  PLANNING_MANAGER: "PLANNING_MANAGER",
  STAFF: "EMPLOYEE",
}

export interface GranularMemberContext {
  role: MemberRole
  /** Permissions du CustomRole attaché au membre (JSON sérialisé ou parse). */
  customPermissions?: string[] | null
}

/** Union des permissions du rôle natif et du rôle personnalisé du membre. */
export function resolveGranularPermissions(member: GranularMemberContext): string[] {
  const preset = GRANULAR_PRESETS[NATIVE_ROLE_PRESET[member.role]]
  const base = preset?.permissions ?? []
  const extra = sanitizeGranularPermissions(member.customPermissions)
  return [...new Set([...base, ...extra])]
}

/** Autorise-t-il ce membre à effectuer l'action granulaire requise ? */
export function hasGranularPermissionFor(
  member: GranularMemberContext,
  required: string | string[]
): boolean {
  return hasGranularPermission(resolveGranularPermissions(member), required)
}

/**
 * Parse le champ CustomRole.permissions (String sérialisé JSON) en liste
 * de permissions granulaires validées.
 */
export function parseCustomRolePermissions(value: string | null | undefined): string[] {
  return sanitizeGranularPermissions(parseJsonArray(value))
}

// ---------------------------------------------------------------------------
// Helpers JSON & modules
// ---------------------------------------------------------------------------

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
