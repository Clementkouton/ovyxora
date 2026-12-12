/**
 * ===========================================================================
 * OVYXORA — Utilitaires établissements (multi-Branch, Étape 3)
 * ---------------------------------------------------------------------------
 * Module pur (ni serveur ni « use server ») : parsing, validation et
 * affichage des horaires d'ouverture d'un établissement (champ JSON
 * sérialisé Branch.openingHours). Partagé entre les pages serveur et les
 * composants clients de /business/branches.
 * ===========================================================================
 */

/** Clés de jours, dans l'ordre d'affichage français (lundi → dimanche). */
export const BRANCH_DAY_KEYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const

export type BranchDayKey = (typeof BRANCH_DAY_KEYS)[number]

export const BRANCH_DAY_LABELS: Record<BranchDayKey, string> = {
  mon: "Lundi",
  tue: "Mardi",
  wed: "Mercredi",
  thu: "Jeudi",
  fri: "Vendredi",
  sat: "Samedi",
  sun: "Dimanche",
}

/** Horaires d'un établissement : un libellé libre par jour, ou null = fermé. */
export interface BranchOpeningHours {
  [day: string]: string | null
}

/**
 * Parse le champ Branch.openingHours (JSON sérialisé) en objet typé.
 * Tolérant : toute valeur non exploitable est ramenée à null (jour fermé).
 */
export function parseOpeningHours(value: string | null | undefined): BranchOpeningHours {
  const hours: BranchOpeningHours = {}
  try {
    const parsed: unknown = JSON.parse(value ?? "{}")
    const source = typeof parsed === "object" && parsed !== null ? (parsed as Record<string, unknown>) : {}
    for (const day of BRANCH_DAY_KEYS) {
      const raw = source[day]
      hours[day] = typeof raw === "string" && raw.trim().length > 0 ? raw.trim().slice(0, 40) : null
    }
  } catch {
    for (const day of BRANCH_DAY_KEYS) {
      hours[day] = null
    }
  }
  return hours
}

/** Normalise une saisie utilisateur : trim, 40 caractères max, vide = fermé. */
export function sanitizeOpeningHoursInput(raw: Record<string, unknown>): BranchOpeningHours {
  const hours: BranchOpeningHours = {}
  for (const day of BRANCH_DAY_KEYS) {
    const value = raw[day]
    hours[day] = typeof value === "string" && value.trim().length > 0 ? value.trim().slice(0, 40) : null
  }
  return hours
}

/** Sérialise les horaires pour le champ Branch.openingHours (JSON). */
export function serializeOpeningHours(hours: BranchOpeningHours): string {
  const clean = sanitizeOpeningHoursInput(hours)
  return JSON.stringify(clean)
}

/**
 * Rendu lisible d'une ligne d'horaire : « 09:00 – 18:00 » ou « Fermé ».
 * La valeur saisie reste libre (ex. « 9h-13h ») : elle est affichée telle
 * quelle, sans transformation intrusive.
 */
export function formatOpeningHours(value: string | null | undefined): string {
  const clean = typeof value === "string" ? value.trim() : ""
  return clean.length > 0 ? clean : "Fermé"
}
