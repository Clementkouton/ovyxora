import { compare, hash } from "bcryptjs"
import { randomBytes, randomInt } from "node:crypto"
import type { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import {
  AUTH_COOKIE_NAME,
  SESSION_DURATION_SECONDS,
  signSessionToken,
  verifySessionToken,
  type SessionTokenPayload,
} from "@/lib/security/token"

/**
 * ===========================================================================
 * OVYXORA — Couche d'authentification serveur (Node)
 * ---------------------------------------------------------------------------
 * - Hachage bcryptjs (salt rounds : 12).
 * - Jetons de session signés JWT HS256 via `jose` (implémentation dans
 *   token.ts, réutilisée par le middleware Edge).
 * - Cookie de session httpOnly, sameSite 'lax', secure en production.
 * - OTP à 6 chiffres valable 15 minutes, jetons de réinitialisation 32 octets.
 * ===========================================================================
 */

export {
  AUTH_COOKIE_NAME,
  SESSION_DURATION_SECONDS,
  signSessionToken,
  verifySessionToken,
  type SessionTokenPayload,
} from "@/lib/security/token"

const SALT_ROUNDS = 12
const OTP_DURATION_MS = 15 * 60 * 1000 // 15 minutes
const RESET_TOKEN_DURATION_MS = 60 * 60 * 1000 // 1 heure

// ---------------------------------------------------------------------------
// Mots de passe
// ---------------------------------------------------------------------------

export async function hashPassword(plainPassword: string): Promise<string> {
  return hash(plainPassword, SALT_ROUNDS)
}

export async function verifyPassword(
  plainPassword: string,
  passwordHash: string
): Promise<boolean> {
  return compare(plainPassword, passwordHash)
}

// ---------------------------------------------------------------------------
// OTP & jetons aléatoires
// ---------------------------------------------------------------------------

/** Génère un code OTP à 6 chiffres et sa date d'expiration (15 minutes). */
export function generateOtpData(): { otpCode: string; otpExpiresAt: Date } {
  const otpCode = String(randomInt(0, 1_000_000)).padStart(6, "0")
  return { otpCode, otpExpiresAt: new Date(Date.now() + OTP_DURATION_MS) }
}

/** Indique si un code OTP enregistré est encore valide. */
export function isOtpValid(
  otpCode: string | null,
  otpExpiresAt: Date | null,
  candidate: string
): boolean {
  if (!otpCode || !otpExpiresAt) return false
  if (otpCode !== candidate) return false
  return otpExpiresAt.getTime() > Date.now()
}

/** Génère un jeton sécurisé (réinitialisation de mot de passe, invitations). */
export function generateSecureToken(): string {
  return randomBytes(32).toString("hex")
}

export function generateResetTokenData(): { resetToken: string; resetExpiresAt: Date } {
  return {
    resetToken: generateSecureToken(),
    resetExpiresAt: new Date(Date.now() + RESET_TOKEN_DURATION_MS),
  }
}

// ---------------------------------------------------------------------------
// Cookies de session (route handlers / responses)
// ---------------------------------------------------------------------------

export function setAuthCookie(response: NextResponse, token: string): void {
  response.cookies.set({
    name: AUTH_COOKIE_NAME,
    value: token,
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_DURATION_SECONDS,
  })
}

export function clearAuthCookie(response: NextResponse): void {
  response.cookies.set({
    name: AUTH_COOKIE_NAME,
    value: "",
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  })
}

export function getAuthCookieToken(request: NextRequest): string | null {
  return request.cookies.get(AUTH_COOKIE_NAME)?.value ?? null
}

// ---------------------------------------------------------------------------
// Utilisateur de session (données sûres, jamais de hash exposé)
// ---------------------------------------------------------------------------

export interface SessionUser {
  id: string
  email: string
  name: string
  phone: string | null
  avatarUrl: string | null
  globalRole: string
  // PlatformRole : USER | SUPPORT_ADMIN | SUPER_ADMIN (administration du SaaS)
  platformRole: string
  // UserStatus : ACTIVE | SUSPENDED (suspension plateforme)
  status: string
  emailVerified: boolean
  createdAt: Date
}

const SAFE_USER_SELECT = {
  id: true,
  email: true,
  name: true,
  phone: true,
  avatarUrl: true,
  globalRole: true,
  platformRole: true,
  status: true,
  emailVerified: true,
  createdAt: true,
} as const

/**
 * Résout l'utilisateur courant à partir du cookie de session de la requête.
 * Retourne null si la session est absente, invalide ou si le compte n'existe plus.
 */
export async function getSessionUser(request: NextRequest): Promise<SessionUser | null> {
  const token = getAuthCookieToken(request)
  if (!token) {
    return null
  }
  const payload = await verifySessionToken(token)
  if (!payload) {
    return null
  }
  const user = await prisma.user.findUnique({
    where: { id: payload.userId },
    select: SAFE_USER_SELECT,
  })
  return user
}

/** Charge un utilisateur par e-mail avec les champs sûrs uniquement. */
export async function findSafeUserByEmail(email: string): Promise<SessionUser | null> {
  const user = await prisma.user.findUnique({
    where: { email: email.toLowerCase().trim() },
    select: SAFE_USER_SELECT,
  })
  return user
}
