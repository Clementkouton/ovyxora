/**
 * ===========================================================================
 * OVYXORA — Protection anti-brute-force (rate limiting)
 * ---------------------------------------------------------------------------
 * Limiteur en mémoire (compteur glissant par fenêtre), adapté aux routes
 * sensibles : connexion, inscription, envoi d'OTP, réinitialisation de
 * mot de passe, appels IA.
 * ===========================================================================
 */

export interface RateLimitConfig {
  /** Nombre maximal de tentatives par fenêtre. */
  limit: number
  /** Durée de la fenêtre en millisecondes. */
  windowMs: number
}

/** Configurations officielles des routes sensibles OVYXORA. */
export const RATE_LIMITS = {
  /** Connexion : max 5 tentatives par 15 minutes. */
  LOGIN: { limit: 5, windowMs: 15 * 60 * 1000 },
  /** Envoi de code OTP : max 3 envois par 15 minutes. */
  OTP_SEND: { limit: 3, windowMs: 15 * 60 * 1000 },
  /** Inscription : max 10 comptes par heure et par origine. */
  REGISTER: { limit: 10, windowMs: 60 * 60 * 1000 },
  /** Réinitialisation de mot de passe : max 5 demandes par heure. */
  PASSWORD_RESET: { limit: 5, windowMs: 60 * 60 * 1000 },
  /** Changement de mot de passe depuis l'espace connecté (Étape 6) : max 5 par heure. */
  PASSWORD_CHANGE: { limit: 5, windowMs: 60 * 60 * 1000 },
  /** Appels IA (copilote OVYXORA AI, génération de contenu) : max 30 par 5 minutes. */
  AI_CALLS: { limit: 30, windowMs: 5 * 60 * 1000 },
  /** Assistant conversationnel OVYXORA AI : max 20 requêtes par minute et par utilisateur/IP. */
  AI_ASSISTANT: { limit: 20, windowMs: 60 * 1000 },
  /** Endpoints sensibles génériques : max 60 par minute. */
  SENSITIVE_API: { limit: 60, windowMs: 60 * 1000 },
} as const satisfies Record<string, RateLimitConfig>

interface RateLimitBucket {
  count: number
  resetAt: number
}

const store = new Map<string, RateLimitBucket>()

/** Nettoyage paresseux des entrées expirées. */
function cleanupExpiredBuckets(now: number): void {
  if (store.size < 5000) {
    return
  }
  for (const [key, bucket] of store.entries()) {
    if (bucket.resetAt <= now) {
      store.delete(key)
    }
  }
}

export interface RateLimitResult {
  allowed: boolean
  remaining: number
  /** Secondes avant la prochaine tentative autorisée (si bloqué). */
  retryAfterSeconds?: number
}

/**
 * Consomme une tentative dans la fenêtre courante pour la clé donnée.
 * La clé combine généralement l'adresse IP et/ou l'identifiant concerné,
 * ex. `login:ip=1.2.3.4:email=user@ovyxora.com`.
 */
export function checkRateLimit(key: string, config: RateLimitConfig): RateLimitResult {
  const now = Date.now()
  cleanupExpiredBuckets(now)

  const bucket = store.get(key)

  if (!bucket || bucket.resetAt <= now) {
    store.set(key, { count: 1, resetAt: now + config.windowMs })
    return { allowed: true, remaining: config.limit - 1 }
  }

  if (bucket.count >= config.limit) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)),
    }
  }

  bucket.count += 1
  return {
    allowed: true,
    remaining: Math.max(0, config.limit - bucket.count),
    retryAfterSeconds: undefined,
  }
}

/** Réinitialise un compteur (ex. après une connexion réussie). */
export function resetRateLimit(key: string): void {
  store.delete(key)
}

/** Construit une clé de limitation normalisée. */
export function buildRateLimitKey(scope: string, parts: Array<string | null | undefined>): string {
  return `${scope}:${parts.filter((part) => part && part.length > 0).join(':')}`
}
