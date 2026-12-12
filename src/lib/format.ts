/**
 * ===========================================================================
 * OVYXORA — Utilitaires de formatage (devises, dates, slugs, initiales)
 * ---------------------------------------------------------------------------
 * Devises supportées : FCFA (XOF), EUR (€), USD ($).
 * Partagé entre composants serveur et client.
 * ===========================================================================
 */

export type CurrencyCode = "FCFA" | "EUR" | "USD"

export const CURRENCY_META: Record<CurrencyCode, { label: string; locale: string; symbol: string; decimals: number }> = {
  FCFA: { label: "FCFA (XOF)", locale: "fr-FR", symbol: "FCFA", decimals: 0 },
  EUR: { label: "Euro (€)", locale: "fr-FR", symbol: "€", decimals: 2 },
  USD: { label: "Dollar US ($)", locale: "en-US", symbol: "$", decimals: 2 },
}

export function isCurrencyCode(value: unknown): value is CurrencyCode {
  return value === "FCFA" || value === "EUR" || value === "USD"
}

export function toCurrencyCode(value: unknown): CurrencyCode {
  return isCurrencyCode(value) ? value : "FCFA"
}

export function formatCurrency(amount: number, currency: string): string {
  const code = toCurrencyCode(currency)
  const meta = CURRENCY_META[code]
  const safeAmount = Number.isFinite(amount) ? amount : 0
  const formatted = new Intl.NumberFormat(meta.locale, {
    minimumFractionDigits: meta.decimals,
    maximumFractionDigits: meta.decimals,
  }).format(safeAmount)
  return `${formatted} ${meta.symbol}`
}

export function formatDate(date: Date | string | null | undefined): string {
  if (!date) return "—"
  const value = typeof date === "string" ? new Date(date) : date
  if (Number.isNaN(value.getTime())) return "—"
  return new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium" }).format(value)
}

export function formatDateTime(date: Date | string | null | undefined): string {
  if (!date) return "—"
  const value = typeof date === "string" ? new Date(date) : date
  if (Number.isNaN(value.getTime())) return "—"
  return new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short" }).format(value)
}

export function formatTime(date: Date | string | null | undefined): string {
  if (!date) return "—"
  const value = typeof date === "string" ? new Date(date) : date
  if (Number.isNaN(value.getTime())) return "—"
  return new Intl.DateTimeFormat("fr-FR", { timeStyle: "short" }).format(value)
}

/** Slug lisible pour les organisations : "Clinique Espoir" -> "clinique-espoir". */
export function slugify(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
}

/** Complète un slug avec un suffixe court unique si nécessaire. */
export function uniqueSlug(base: string): string {
  const suffix = Math.random().toString(36).slice(2, 7)
  const clean = slugify(base) || "organisation"
  return `${clean}-${suffix}`
}

/** Numérotation séquentielle : DEV-2026-0001 (devis) / FAC-2026-0001 (facture) / AVO-2026-0001 (avoir, Étape 4). */
export function formatSequentialNumber(prefix: "DEV" | "FAC" | "AVO", year: number, sequence: number): string {
  return `${prefix}-${year}-${String(sequence).padStart(4, "0")}`
}

/** Libellés de statut en français pour toute la plateforme. */
export const STATUS_LABELS = {
  job: {
    DRAFT: "Brouillon",
    PUBLISHED: "Publiée",
    CLOSED: "Clôturée",
  } as Record<string, string>,
  application: {
    NEW: "Nouvelle",
    SCREENING: "Présélection",
    INTERVIEW: "Entretien",
    OFFER: "Offre",
    HIRED: "Recrutée",
    REJECTED: "Écartée",
  } as Record<string, string>,
  invoice: {
    DRAFT: "Brouillon",
    SENT: "Envoyée",
    PARTIAL: "Partiellement payée",
    PAID: "Payée",
    OVERDUE: "En retard",
    CANCELLED: "Annulée",
  } as Record<string, string>,
  invoiceType: {
    QUOTE: "Devis",
    INVOICE: "Facture",
    CREDIT_NOTE: "Avoir",
  } as Record<string, string>,
  booking: {
    PENDING: "En attente",
    CONFIRMED: "Confirmé",
    COMPLETED: "Terminé",
    CANCELLED: "Annulé",
  } as Record<string, string>,
  payment: {
    CASH: "Espèces",
    BANK_TRANSFER: "Virement bancaire",
    CARD: "Carte bancaire",
    MOBILE_MONEY: "Mobile Money",
  } as Record<string, string>,
  // Circuit de validation des dépenses (Étape 4)
  expenseApproval: {
    PENDING: "En attente de validation",
    APPROVED: "Validée",
    REJECTED: "Rejetée",
  } as Record<string, string>,
  // Cycle de vie des entretiens structurés (Étape 4)
  interview: {
    SCHEDULED: "Programmé",
    COMPLETED: "Terminé",
    CANCELLED: "Annulé",
    RESCHEDULED: "Reprogrammé",
  } as Record<string, string>,
  interviewFormat: {
    PRESENTIEL: "Présentiel",
    VISIO: "Visioconférence",
  } as Record<string, string>,
} as const
