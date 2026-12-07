import "server-only"

/**
 * ===========================================================================
 * OVYXORA — Grille tarifaire officielle côté serveur
 * ---------------------------------------------------------------------------
 * SOURCE DE VÉRITÉ DES MONTANTS SASPAY. Le client ne transmet JAMAIS un
 * montant : il transmet un identifiant (plan, module, facture, réservation)
 * et le serveur recalcule ici le montant exact avant toute transaction.
 *
 * Montants alignés sur la page /pricing et la landing (Business Pro) :
 *   25 000 FCFA / 39 EUR / 42 USD en mensuel, -20 % en annuel.
 * L'activation unitaire d'un module supplémentaire (formule Starter déjà
 * pourvue de son module gratuit) est facturée à l'add-on mensuel ci-dessous.
 * ===========================================================================
 */

export type OvyxoraCurrency = "FCFA" | "EUR" | "USD"

export const OVYXORA_CURRENCIES: OvyxoraCurrency[] = ["FCFA", "EUR", "USD"]

export function isOvyxoraCurrency(value: unknown): value is OvyxoraCurrency {
  return typeof value === "string" && OVYXORA_CURRENCIES.includes(value as OvyxoraCurrency)
}

export type BillingPeriod = "MONTHLY" | "ANNUAL"

// ---------------------------------------------------------------------------
// Abonnement Business Pro (plan PRO)
// ---------------------------------------------------------------------------

export interface PlanPrice {
  amount: number
  currency: OvyxoraCurrency
  period: BillingPeriod
  label: string
}

/** Mensuel puis équivalent mensuel facturé annuellement (-20 %), par devise. */
const BUSINESS_PRO_MONTHLY: Record<OvyxoraCurrency, number> = {
  FCFA: 25_000,
  EUR: 39,
  USD: 42,
}

const BUSINESS_PRO_ANNUAL: Record<OvyxoraCurrency, number> = {
  FCFA: 20_000,
  EUR: 31,
  USD: 34,
}

/**
 * Calcule le montant officiel d'un abonnement Business Pro.
 * Le plan ENTERPRISE est « sur-mesure » : il ne passe pas par le checkout
 * en libre-service (renseigner via /contact) et renvoie null.
 */
export function resolvePlanPrice(
  plan: "PRO" | "ENTERPRISE",
  period: BillingPeriod,
  currency: OvyxoraCurrency
): PlanPrice | null {
  if (plan === "ENTERPRISE") {
    return null
  }
  const amount = period === "ANNUAL" ? BUSINESS_PRO_ANNUAL[currency] : BUSINESS_PRO_MONTHLY[currency]
  return {
    amount,
    currency,
    period,
    label: period === "ANNUAL" ? "Business Pro — annuel (-20 %)" : "Business Pro — mensuel",
  }
}

// ---------------------------------------------------------------------------
// Activation d'un module à l'unité (Modules & Productivité)
// ---------------------------------------------------------------------------

export type ActivableModule = "TALENT_AI" | "CASHFLOW_AI" | "BOOKLY_PRO" | "OVYXORA_AI"

const ACTIVABLE_MODULES: ActivableModule[] = ["TALENT_AI", "CASHFLOW_AI", "BOOKLY_PRO", "OVYXORA_AI"]

export function isActivableModule(value: unknown): value is ActivableModule {
  return typeof value === "string" && ACTIVABLE_MODULES.includes(value as ActivableModule)
}

const MODULE_LABELS: Record<ActivableModule, string> = {
  TALENT_AI: "Talent AI",
  CASHFLOW_AI: "CashFlow AI",
  BOOKLY_PRO: "BooklyPro",
  OVYXORA_AI: "OVYXORA AI",
}

/** Tarif add-on mensuel d'un module à l'unité (formule Starter). */
const MODULE_ADDON_MONTHLY: Record<OvyxoraCurrency, number> = {
  FCFA: 12_000,
  EUR: 19,
  USD: 21,
}

/** Tarif add-on annuel d'un module à l'unité (-20 %). */
const MODULE_ADDON_ANNUAL: Record<OvyxoraCurrency, number> = {
  FCFA: 9_600,
  EUR: 15,
  USD: 17,
}

export function resolveModulePrice(
  module: ActivableModule,
  period: BillingPeriod,
  currency: OvyxoraCurrency
): PlanPrice | null {
  const amount = period === "ANNUAL" ? MODULE_ADDON_ANNUAL[currency] : MODULE_ADDON_MONTHLY[currency]
  return {
    amount,
    currency,
    period,
    label: `Module ${MODULE_LABELS[module]} — ${period === "ANNUAL" ? "annuel (-20 %)" : "mensuel"}`,
  }
}

/** Libellé commercial d'un module (emails, descriptions SasPay). */
export function moduleLabel(module: ActivableModule): string {
  return MODULE_LABELS[module]
}
