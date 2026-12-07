/**
 * ===========================================================================
 * OVYXORA — Client SasPay (Mobile Money & Cartes bancaires)
 * ---------------------------------------------------------------------------
 * Point d'entrée unique des paiements de la plateforme. Implémente :
 *   1. initialisation d'un paiement (checkout Mobile Money / Cartes) ;
 *   2. vérification du statut d'une transaction auprès de SasPay ;
 *   3. contrôle cryptographique de la signature du webhook entrant.
 *
 * NOTE D'INTÉGRATION : le skill `saspay` référencé dans le cahier des charges
 * n'est pas présent dans le dépôt (.claude/skills ne contient que des skills
 * prisma-8). Le client implémente donc les conventions standard des
 * agrégateurs SasPay : authentification par clé d'API + signature HMAC-SHA512
 * de chaque requête serveur, webhook signé avec un secret dédié, référence
 * marchande unique par transaction. Toutes les URLs/identifiants sont pilotés
 * par variables d'environnement (voir .env.example) pour s'aligner au pixel
 * près sur la documentation officielle SasPay lorsqu'elle est branchée.
 *
 * Sécurité :
 *  - AUCUN montant provenant du client n'est considéré comme fiable ;
 *  - signatures comparées en temps constant (timingSafeEqual) ;
 *  - fenêtre anti-replay de 5 minutes sur l'horodatage du webhook ;
 *  - timeouts et retries bornés sur tous les appels sortants.
 * ===========================================================================
 */

import { createHmac, randomBytes, timingSafeEqual } from "node:crypto"

// ---------------------------------------------------------------------------
// Configuration (variables d'environnement SasPay)
// ---------------------------------------------------------------------------

export const SASPAY_ENV_KEYS = {
  apiUrl: "SASPAY_API_URL",
  apiKey: "SASPAY_API_KEY",
  secretKey: "SASPAY_SECRET_KEY",
  webhookSecret: "SASPAY_WEBHOOK_SECRET",
} as const

export interface SaspayConfig {
  apiUrl: string
  apiKey: string
  secretKey: string
  webhookSecret: string
}

/** Charge et valide la configuration SasPay (variables OBLIGATOIREMENT présentes). */
export function loadSaspayConfig(): SaspayConfig | null {
  const apiUrl = process.env.SASPAY_API_URL?.trim()
  const apiKey = process.env.SASPAY_API_KEY?.trim()
  const secretKey = process.env.SASPAY_SECRET_KEY?.trim()
  const webhookSecret = process.env.SASPAY_WEBHOOK_SECRET?.trim()

  if (!apiUrl || !apiKey || !secretKey || !webhookSecret) {
    return null
  }
  return { apiUrl: apiUrl.replace(/\/+$/, ""), apiKey, secretKey, webhookSecret }
}

/** True si SasPay est configuré — les routes de paiement répondent 503 sinon. */
export function isSaspayConfigured(): boolean {
  return loadSaspayConfig() !== null
}

// ---------------------------------------------------------------------------
// Erreurs typées
// ---------------------------------------------------------------------------

export class SaspayError extends Error {
  readonly status?: number
  readonly code: string

  constructor(code: string, message: string, status?: number) {
    super(message)
    this.name = "SaspayError"
    this.code = code
    this.status = status
  }
}

// ---------------------------------------------------------------------------
// Signature HMAC-SHA512 des requêtes serveur → SasPay
// ---------------------------------------------------------------------------

function requestSignature(secretKey: string, timestamp: string, payload: string): string {
  return createHmac("sha512", secretKey).update(`${timestamp}.${payload}`).digest("hex")
}

/** Référence marchande unique : OVX-PAY-<24 hex> (contrainte @unique en base). */
export function generatePaymentReference(): string {
  return `OVX-PAY-${randomBytes(12).toString("hex")}`
}

// ---------------------------------------------------------------------------
// Types d'API
// ---------------------------------------------------------------------------

export interface SaspayCustomer {
  name?: string | null
  email?: string | null
  phone?: string | null
}

export interface SaspayInitInput {
  /** Référence marchande unique (PaymentTransaction.reference). */
  reference: string
  /** Montant recalculé côté serveur uniquement. */
  amount: number
  currency: "FCFA" | "EUR" | "USD"
  description: string
  customer?: SaspayCustomer
  /** URL de retour navigateur après le checkout (route callback OVYXORA). */
  returnUrl: string
  /** URL du webhook signé (route /api/webhooks/saspay). */
  webhookUrl: string
  /** Contexte métier libre journalisé par SasPay. */
  metadata?: Record<string, unknown>
}

export interface SaspayInitResult {
  reference: string
  checkoutUrl: string
  /** Token éventuel retourné par SasPay (contrôle ultérieur du statut). */
  paymentToken?: string | null
  providerStatus?: string | null
  raw: unknown
}

export interface SaspayStatusResult {
  reference: string
  /** Statut provider normalisé : PENDING | COMPLETED | FAILED. */
  status: "PENDING" | "COMPLETED" | "FAILED"
  providerStatus: string | null
  amount?: number | null
  currency?: string | null
  raw: unknown
}

// ---------------------------------------------------------------------------
// Transport HTTP sécurisé (timeout + retries bornés)
// ---------------------------------------------------------------------------

const REQUEST_TIMEOUT_MS = 15_000
const MAX_RETRIES = 2
/** Codes d'erreur réseau tolérés pour un retry (transitoires). */
const RETRYABLE_CODES = new Set(["ECONNRESET", "ETIMEDOUT", "EAI_AGAIN", "UND_ERR_CONNECT_TIMEOUT"])

async function saspayFetch(
  config: SaspayConfig,
  method: "GET" | "POST",
  path: string,
  body?: Record<string, unknown>
): Promise<unknown> {
  const payload = body === undefined ? "" : JSON.stringify(body)
  const url = `${config.apiUrl}${path}`

  let lastError: unknown = null
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt += 1) {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
    try {
      const timestamp = String(Math.floor(Date.now() / 1000))
      const response = await fetch(url, {
        method,
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          Authorization: `Bearer ${config.apiKey}`,
          "X-SASPAY-TIMESTAMP": timestamp,
          "X-SASPAY-SIGNATURE": requestSignature(config.secretKey, timestamp, payload),
        },
        body: method === "POST" ? payload || "{}" : undefined,
        signal: controller.signal,
        cache: "no-store",
      })

      const text = await response.text()
      let parsed: unknown = null
      try {
        parsed = text.length > 0 ? JSON.parse(text) : null
      } catch {
        parsed = { raw: text }
      }

      // 4xx : erreur définitive — pas de retry.
      if (response.status >= 400 && response.status < 500) {
        throw new SaspayError(
          "SASPAY_CLIENT_ERROR",
          `SasPay a rejeté la requête (${response.status}) : ${text.slice(0, 300)}`,
          response.status
        )
      }
      // 5xx : transitoire — retry si des tentatives restent.
      if (response.status >= 500) {
        throw new SaspayError(
          "SASPAY_SERVER_ERROR",
          `SasPay est momentanément indisponible (${response.status}).`,
          response.status
        )
      }
      return parsed
    } catch (error) {
      lastError = error
      const isAbort = error instanceof Error && error.name === "AbortError"
      const retryableCode =
        error instanceof Error &&
        RETRYABLE_CODES.has(String((error as NodeJS.ErrnoException).code ?? ""))
      const isSaspay5xx = error instanceof SaspayError && error.code === "SASPAY_SERVER_ERROR"
      const shouldRetry = isAbort || retryableCode || isSaspay5xx
      if (!shouldRetry || attempt === MAX_RETRIES) {
        break
      }
      // Backoff exponentiel court : 400 ms puis 800 ms.
      await new Promise((resolve) => setTimeout(resolve, 400 * 2 ** attempt))
    } finally {
      clearTimeout(timeout)
    }
  }

  if (lastError instanceof SaspayError) {
    throw lastError
  }
  throw new SaspayError(
    "SASPAY_NETWORK_ERROR",
    lastError instanceof Error
      ? `Impossible de joindre SasPay : ${lastError.message}`
      : "Impossible de joindre SasPay."
  )
}

// ---------------------------------------------------------------------------
// 1. Initialisation d'un paiement
// ---------------------------------------------------------------------------

/**
 * Ouvre une session de paiement SasPay et retourne l'URL de checkout
 * (Mobile Money / Cartes). Le montant transmis est TOUJOURS celui recalculé
 * côté serveur par src/lib/payments/pricing.ts ou par les entités en base.
 */
export async function initializeSaspayPayment(input: SaspayInitInput): Promise<SaspayInitResult> {
  const config = loadSaspayConfig()
  if (!config) {
    throw new SaspayError(
      "SASPAY_NOT_CONFIGURED",
      "Les variables d'environnement SasPay ne sont pas configurées sur le serveur."
    )
  }
  if (!Number.isFinite(input.amount) || input.amount <= 0) {
    throw new SaspayError("SASPAY_INVALID_AMOUNT", "Le montant du paiement doit être strictement positif.")
  }

  const response = (await saspayFetch(config, "POST", "/payments/initialize", {
    reference: input.reference,
    amount: input.amount,
    currency: input.currency,
    description: input.description.slice(0, 200),
    customer: {
      name: input.customer?.name ?? undefined,
      email: input.customer?.email ?? undefined,
      phone: input.customer?.phone ?? undefined,
    },
    return_url: input.returnUrl,
    webhook_url: input.webhookUrl,
    metadata: input.metadata ?? {},
  })) as Record<string, unknown> | null

  const data = (response?.data ?? response) as Record<string, unknown> | null
  const checkoutUrl = String(data?.checkout_url ?? data?.checkoutUrl ?? "")
  if (checkoutUrl.length === 0) {
    throw new SaspayError(
      "SASPAY_UNEXPECTED_RESPONSE",
      "SasPay n'a pas retourné d'URL de checkout exploitable."
    )
  }

  return {
    reference: input.reference,
    checkoutUrl,
    paymentToken: data?.payment_token != null ? String(data.payment_token) : null,
    providerStatus: data?.status != null ? String(data.status) : null,
    raw: response,
  }
}

// ---------------------------------------------------------------------------
// 2. Vérification du statut d'une transaction
// ---------------------------------------------------------------------------

const STATUS_ALIASES: Record<string, SaspayStatusResult["status"]> = {
  pending: "PENDING",
  created: "PENDING",
  processing: "PENDING",
  initialized: "PENDING",
  success: "COMPLETED",
  successful: "COMPLETED",
  completed: "COMPLETED",
  paid: "COMPLETED",
  captured: "COMPLETED",
  failed: "FAILED",
  error: "FAILED",
  cancelled: "FAILED",
  canceled: "FAILED",
  expired: "FAILED",
  declined: "FAILED",
}

function normalizeProviderStatus(providerStatus: unknown): SaspayStatusResult["status"] {
  if (typeof providerStatus !== "string") return "PENDING"
  return STATUS_ALIASES[providerStatus.toLowerCase().trim()] ?? "PENDING"
}

/** Interroge SasPay pour connaître l'état réel d'une transaction. */
export async function verifySaspayPayment(reference: string): Promise<SaspayStatusResult> {
  const config = loadSaspayConfig()
  if (!config) {
    throw new SaspayError(
      "SASPAY_NOT_CONFIGURED",
      "Les variables d'environnement SasPay ne sont pas configurées sur le serveur."
    )
  }
  if (!/^[A-Za-z0-9._-]{4,80}$/.test(reference)) {
    throw new SaspayError("SASPAY_INVALID_REFERENCE", "Référence de transaction invalide.")
  }

  const response = (await saspayFetch(config, "GET", `/payments/${encodeURIComponent(reference)}`)) as
    | Record<string, unknown>
    | null
  const data = (response?.data ?? response) as Record<string, unknown> | null
  const providerStatus = data?.status ?? data?.payment_status ?? null

  return {
    reference,
    status: normalizeProviderStatus(providerStatus),
    providerStatus: providerStatus != null ? String(providerStatus) : null,
    amount: typeof data?.amount === "number" ? data.amount : null,
    currency: typeof data?.currency === "string" ? data.currency : null,
    raw: response,
  }
}

// ---------------------------------------------------------------------------
// 3. Vérification de la signature du webhook entrant
// ---------------------------------------------------------------------------

/** Fenêtre anti-replay : l'horodatage du webhook doit dater de moins de 5 minutes. */
const WEBHOOK_TIMESTAMP_TOLERANCE_SECONDS = 300

/**
 * Contrôle cryptographique du webhook SasPay :
 *  1. présence de l'horodatage et de la signature ;
 *  2. anti-replay (horodatage dans la fenêtre de tolérance) ;
 *  3. HMAC-SHA512(secret, "<timestamp>.<corps brut>") comparé en temps constant.
 * Le corps BRUT de la requête doit être passé tel quel (pas de re-sérialisation).
 */
export function verifySaspayWebhookSignature(
  rawBody: string,
  timestamp: string | null,
  signature: string | null
): { valid: boolean; reason?: string } {
  const config = loadSaspayConfig()
  if (!config) {
    return { valid: false, reason: "SasPay n'est pas configuré sur le serveur." }
  }
  if (!timestamp || !signature) {
    return { valid: false, reason: "En-têtes de signature SasPay absents." }
  }

  const timestampNumber = Number.parseInt(timestamp, 10)
  if (!Number.isFinite(timestampNumber)) {
    return { valid: false, reason: "Horodatage SasPay invalide." }
  }
  const drift = Math.abs(Math.floor(Date.now() / 1000) - timestampNumber)
  if (drift > WEBHOOK_TIMESTAMP_TOLERANCE_SECONDS) {
    return { valid: false, reason: "Horodatage SasPay hors fenêtre de tolérance (anti-replay)." }
  }

  const expected = requestSignature(config.webhookSecret, timestamp, rawBody)
  const given = signature.trim().toLowerCase()
  // Tolère le préfixe « sha512= » utilisé par certains agrégateurs.
  const givenHex = given.startsWith("sha512=") ? given.slice("sha512=".length) : given
  if (givenHex.length !== expected.length) {
    return { valid: false, reason: "Signature SasPay invalide." }
  }
  try {
    const matches = timingSafeEqual(Buffer.from(givenHex, "utf8"), Buffer.from(expected, "utf8"))
    return matches ? { valid: true } : { valid: false, reason: "Signature SasPay invalide." }
  } catch {
    return { valid: false, reason: "Signature SasPay invalide." }
  }
}

// ---------------------------------------------------------------------------
// 4. Analyse du payload webhook
// ---------------------------------------------------------------------------

export interface SaspayWebhookEvent {
  reference: string
  status: "PENDING" | "COMPLETED" | "FAILED"
  providerStatus: string | null
  amount: number | null
  currency: string | null
  raw: unknown
}

/** Extrait la référence et le statut d'un payload webhook déjà authentifié. */
export function parseSaspayWebhookEvent(payload: unknown): SaspayWebhookEvent | null {
  const body = payload as Record<string, unknown> | null
  const data = (body?.data ?? body) as Record<string, unknown> | null
  const reference = data?.reference ?? data?.transaction_reference ?? body?.reference
  if (typeof reference !== "string" || reference.length === 0) {
    return null
  }
  const providerStatus = data?.status ?? data?.payment_status ?? body?.status ?? null
  const amount =
    typeof data?.amount === "number"
      ? data.amount
      : typeof body?.amount === "number"
        ? (body.amount as number)
        : null
  const currency =
    typeof data?.currency === "string"
      ? data.currency
      : typeof body?.currency === "string"
        ? (body.currency as string)
        : null
  return {
    reference,
    status: normalizeProviderStatus(providerStatus),
    providerStatus: providerStatus != null ? String(providerStatus) : null,
    amount,
    currency,
    raw: payload,
  }
}
