import { SignJWT, jwtVerify } from "jose"

/**
 * ===========================================================================
 * OVYXORA — Jetons de session JWT (compatible Edge & Node)
 * ---------------------------------------------------------------------------
 * Module volontairement isolé de Prisma et de Node :crypto afin de pouvoir
 * être importé par le middleware Edge (src/middleware.ts) comme par le
 * serveur applicatif. Les helpers bcrypt/OTP/DB restent dans auth.ts.
 * ===========================================================================
 */

export const AUTH_COOKIE_NAME = "ovyxora_token"
export const SESSION_DURATION_SECONDS = 60 * 60 * 24 * 7 // 7 jours

const JWT_ISSUER = "ovyxora"
const JWT_AUDIENCE = "ovyxora-app"

let secretWarningEmitted = false

function getJwtSecretKey(): Uint8Array {
  const secret = process.env.JWT_SECRET
  if (!secret) {
    // Production (Vercel) : échec EXPLICITE et documenté. Un secret manquant
    // ne doit jamais être remplacé silencieusement par une clé connue — les
    // sessions seraient signées avec une clé publique et donc falsifiables.
    // Le message guide l'opérateur dans les logs runtime de Vercel.
    if (process.env.NODE_ENV === "production" || process.env.VERCEL === "1") {
      const explicitError =
        "[OVYXORA AUTH] JWT_SECRET est manquant dans l'environnement — signature et vérification des sessions impossibles. " +
        "Correz-le : Vercel → Settings → Environment Variables, ajoutez JWT_SECRET (Production, Preview, Development) " +
        "avec une valeur aléatoire longue (ex. `openssl rand -base64 48`), puis redéployez l'application."
      console.error(explicitError)
      throw new Error(explicitError)
    }
    // Développement local : clé temporaire pour ne pas bloquer `npm run dev`.
    if (!secretWarningEmitted) {
      console.warn(
        "[OVYXORA] JWT_SECRET non défini dans l'environnement — une clé de développement temporaire est utilisée. Définissez JWT_SECRET en production."
      )
      secretWarningEmitted = true
    }
    return new TextEncoder().encode(
      "ovyxora-development-secret-key-2026-change-me-in-production"
    )
  }
  return new TextEncoder().encode(secret)
}

export interface SessionTokenPayload {
  userId: string
  email: string
  globalRole: string
}

export async function signSessionToken(payload: SessionTokenPayload): Promise<string> {
  return new SignJWT({ email: payload.email, globalRole: payload.globalRole })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setSubject(payload.userId)
    .setIssuer(JWT_ISSUER)
    .setAudience(JWT_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_DURATION_SECONDS}s`)
    .sign(getJwtSecretKey())
}

/**
 * Vérifie la signature, l'émetteur, l'audience et l'expiration du jeton.
 * Retourne null en cas d'invalidité — ne lève jamais d'exception.
 */
export async function verifySessionToken(token: string): Promise<SessionTokenPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecretKey(), {
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
    })
    if (!payload.sub || typeof payload.email !== "string") {
      return null
    }
    return {
      userId: payload.sub,
      email: payload.email,
      globalRole: typeof payload.globalRole === "string" ? payload.globalRole : "CONNECT_USER",
    }
  } catch {
    return null
  }
}
