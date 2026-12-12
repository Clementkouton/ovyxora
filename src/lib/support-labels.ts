/**
 * ===========================================================================
 * OVYXORA — Libellés du centre de support & de l'administration plateforme
 * ---------------------------------------------------------------------------
 * Module pur (sans accès base ni serveur) partagé entre l'espace /admin
 * (équipe plateforme) et /support (utilisateurs). Aucune logique métier :
 * uniquement des libellés et variantes d'affichage, alignés sur les valeurs
 * stockées en base (SupportTicket.category / priority / status).
 * ===========================================================================
 */

export const TICKET_STATUS_LABELS: Record<string, string> = {
  OPEN: "Ouvert",
  IN_PROGRESS: "En cours",
  WAITING_CUSTOMER: "En attente client",
  RESOLVED: "Résolu",
  CLOSED: "Fermé",
}

export const TICKET_STATUS_BADGE_VARIANTS: Record<string, "warning" | "info" | "amber" | "success" | "muted"> = {
  OPEN: "warning",
  IN_PROGRESS: "info",
  WAITING_CUSTOMER: "amber",
  RESOLVED: "success",
  CLOSED: "muted",
}

export const TICKET_CATEGORY_LABELS: Record<string, string> = {
  TECHNICAL: "Technique",
  BILLING: "Facturation",
  ACCOUNT: "Compte",
  FEATURE: "Fonctionnalité",
  OTHER: "Autre",
}

export const TICKET_PRIORITY_LABELS: Record<string, string> = {
  LOW: "Basse",
  MEDIUM: "Normale",
  HIGH: "Haute",
  URGENT: "Urgente",
}

export const TICKET_PRIORITY_BADGE_VARIANTS: Record<string, "muted" | "info" | "warning" | "danger"> = {
  LOW: "muted",
  MEDIUM: "info",
  HIGH: "warning",
  URGENT: "danger",
}

export const PLATFORM_STATUS_LABELS: Record<string, string> = {
  ACTIVE: "Actif",
  SUSPENDED: "Suspendu",
}

export const ORGANIZATION_STATUS_LABELS: Record<string, string> = {
  ACTIVE: "Active",
  SUSPENDED: "Suspendue",
}

export const TICKET_STATUS_VALUES = [
  "OPEN",
  "IN_PROGRESS",
  "WAITING_CUSTOMER",
  "RESOLVED",
  "CLOSED",
] as const

export const TICKET_CATEGORY_VALUES = [
  "TECHNICAL",
  "BILLING",
  "ACCOUNT",
  "FEATURE",
  "OTHER",
] as const

export const TICKET_PRIORITY_VALUES = ["LOW", "MEDIUM", "HIGH", "URGENT"] as const

export type TicketStatus = (typeof TICKET_STATUS_VALUES)[number]
export type TicketCategory = (typeof TICKET_CATEGORY_VALUES)[number]
export type TicketPriority = (typeof TICKET_PRIORITY_VALUES)[number]

export function isTicketStatus(value: unknown): value is TicketStatus {
  return typeof value === "string" && TICKET_STATUS_VALUES.includes(value as TicketStatus)
}

export function isTicketCategory(value: unknown): value is TicketCategory {
  return typeof value === "string" && TICKET_CATEGORY_VALUES.includes(value as TicketCategory)
}

export function isTicketPriority(value: unknown): value is TicketPriority {
  return typeof value === "string" && TICKET_PRIORITY_VALUES.includes(value as TicketPriority)
}
