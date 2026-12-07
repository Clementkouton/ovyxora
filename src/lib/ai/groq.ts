/**
 * ===========================================================================
 * OVYXORA — Client IA centralisé Groq
 * ---------------------------------------------------------------------------
 * Point d'entrée UNIQUE de toute l'intelligence artificielle de la
 * plateforme (Talent AI, CashFlow AI, Copilote OVYXORA AI). Implémentation
 * par `fetch` sécurisé vers l'API Groq (https://api.groq.com/openai/v1) :
 * aucun SDK tiers n'est nécessaire, le transport reste maîtrisé.
 *
 * Modèles :
 *   - llama-3.3-70b-versatile  : génération et raisonnement (défaut) ;
 *   - llama-3.1-8b-instant     : classifications rapides et cheap.
 *
 * Garanties :
 *   - timeout strict (AbortController) ;
 *   - retry borné avec backoff sur les erreurs transitoires (429 / 5xx / réseau) ;
 *   - mode JSON structuré (response_format: { type: "json_object" }) ;
 *   - clé API jamais exposée côté client (import "server-only").
 * ===========================================================================
 */

import "server-only"

const GROQ_API_BASE = "https://api.groq.com/openai/v1"
const DEFAULT_TIMEOUT_MS = 25_000
const MAX_RETRIES = 2

export const GROQ_MODELS = {
  /** Génération de contenu, réponses conversationnelles, analyses complexes. */
  primary: "llama-3.3-70b-versatile",
  /** Classifications rapides, détections d'intention, routage léger. */
  fast: "llama-3.1-8b-instant",
} as const

export type GroqModel = (typeof GROQ_MODELS)[keyof typeof GROQ_MODELS]

export class GroqError extends Error {
  readonly code: string
  readonly status?: number

  constructor(code: string, message: string, status?: number) {
    super(message)
    this.name = "GroqError"
    this.code = code
    this.status = status
  }
}

export function isGroqConfigured(): boolean {
  return Boolean(process.env.GROQ_API_KEY?.trim())
}

// ---------------------------------------------------------------------------
// Types compatibles OpenAI Chat Completions
// ---------------------------------------------------------------------------

export interface GroqMessage {
  role: "system" | "user" | "assistant"
  content: string
}

export interface GroqChatOptions {
  model?: GroqModel
  temperature?: number
  maxTokens?: number
  /** Force le mode JSON structuré (response_format json_object). */
  jsonMode?: boolean
  timeoutMs?: number
  signal?: AbortSignal
}

interface GroqApiResponse {
  choices?: Array<{ message?: { content?: string | null } }>
  usage?: { total_tokens?: number }
}

// ---------------------------------------------------------------------------
// Transport (timeout + retry borné)
// ---------------------------------------------------------------------------

async function groqFetch(path: string, body: Record<string, unknown>, timeoutMs: number): Promise<unknown> {
  const apiKey = process.env.GROQ_API_KEY?.trim()
  if (!apiKey) {
    throw new GroqError("GROQ_NOT_CONFIGURED", "GROQ_API_KEY n'est pas configurée sur le serveur.")
  }

  let lastError: unknown = null
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt += 1) {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), timeoutMs)
    try {
      const response = await fetch(`${GROQ_API_BASE}${path}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify(body),
        signal: controller.signal,
        cache: "no-store",
      })

      if (response.status === 429 || response.status >= 500) {
        const detail = await response.text().catch(() => "")
        lastError = new GroqError(
          "GROQ_TRANSIENT_ERROR",
          `Groq est momentanément indisponible (${response.status}). ${detail.slice(0, 200)}`,
          response.status
        )
        if (attempt === MAX_RETRIES) throw lastError
        // Backoff : 500 ms puis 1 s.
        await new Promise((resolve) => setTimeout(resolve, 500 * 2 ** attempt))
        continue
      }

      if (response.status >= 400) {
        const detail = await response.text().catch(() => "")
        throw new GroqError(
          "GROQ_REQUEST_ERROR",
          `Groq a rejeté la requête (${response.status}) : ${detail.slice(0, 200)}`,
          response.status
        )
      }

      return (await response.json()) as GroqApiResponse
    } catch (error) {
      if (error instanceof GroqError && error.code !== "GROQ_TRANSIENT_ERROR") {
        throw error
      }
      lastError = error
      if (attempt === MAX_RETRIES) break
      await new Promise((resolve) => setTimeout(resolve, 500 * 2 ** attempt))
    } finally {
      clearTimeout(timeout)
    }
  }

  if (lastError instanceof GroqError) throw lastError
  throw new GroqError(
    "GROQ_NETWORK_ERROR",
    lastError instanceof Error ? `Impossible de joindre Groq : ${lastError.message}` : "Impossible de joindre Groq."
  )
}

// ---------------------------------------------------------------------------
// Appels publics
// ---------------------------------------------------------------------------

/** Complétion texte simple (copilote, rédaction d'e-mails, résumés). */
export async function groqChat(
  messages: GroqMessage[],
  options: GroqChatOptions = {}
): Promise<string> {
  const response = (await groqFetch(
    "/chat/completions",
    {
      model: options.model ?? GROQ_MODELS.primary,
      messages,
      temperature: options.temperature ?? 0.4,
      max_tokens: options.maxTokens ?? 2048,
      ...(options.jsonMode ? { response_format: { type: "json_object" } } : {}),
    },
    options.timeoutMs ?? DEFAULT_TIMEOUT_MS
  )) as GroqApiResponse

  const content = response.choices?.[0]?.message?.content
  if (typeof content !== "string" || content.length === 0) {
    throw new GroqError("GROQ_EMPTY_RESPONSE", "Groq a retourné une réponse vide.")
  }
  return content
}

/** Complétion avec sortie JSON structurée, parsée et typée. */
export async function groqChatJson<T>(
  messages: GroqMessage[],
  options: GroqChatOptions = {}
): Promise<T> {
  const raw = await groqChat(messages, { ...options, jsonMode: true })
  try {
    return JSON.parse(raw) as T
  } catch {
    // Certains modèles encapsulent le JSON dans un bloc de code markdown.
    const match = raw.match(/\{[\s\S]*\}/)
    if (match) {
      try {
        return JSON.parse(match[0]) as T
      } catch {
        /* ignore */
      }
    }
    throw new GroqError("GROQ_INVALID_JSON", "La réponse Groq n'est pas un JSON exploitable.")
  }
}
