import { compare, hash } from 'bcryptjs'
import { SignJWT, jwtVerify } from 'jose'
import { randomBytes, randomInt } from 'node:crypto'
import type { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

/**
 * ===========================================================================
 * OVYXORA — Couche d'authentification
 * ---------------------------------------------------------------------------
 * - Hachage bcryptjs (salt rounds : 12).
 * - Jetons de session signés JWT HS256 via `jose`.
 * - Cookie de session httpOnly, sameSite 'lax', secure en production.
 * - OTP à 6 chiffres valable 15 minutes, jetons de réinitialisation 32 octets.
 * ===========================================================================
 */

export const AUTH_COOKIE_NAME = 'ovyxora_token'
const SALT_ROUNDS = 12
const SESSION_DURATION_SECONDS = 60 * 60 * 24 * 7 // 7 jours
const OTP_DURATION_MS = 15 * 60 * 1000 // 15 minutes
const RESET_TOKEN_DURATION_MS = 60 * 60 * 1000 // 1 heure
const JWT_ISSUER = 'ovyxora'
const JWT_AUDIENCE = 'ovyxora-app'

let secretWarningEmitted = false

function getJwtSecretKey(): Uint8Array {
  const secret = process.env.JWT_SECRET
  if (!secret) {
    if (!secretWarningEmitted) {
      console.warn(
        '[OVYXORA] JWT_SECRET non défini dans l\'environnement — une clé de développement temporaire est utilisée. Définissez JWT_SECRET en production.'
      )
      secretWarningEmitted = true
    }
    return new TextEncoder().encode(
      'ovyxora-development-secret-key-2026-change-me-in-production'
    )
  }
  return new TextEncoder().encode(secret)
}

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
  const otpCode = String(randomInt(0, 1_000_000)).padStart(6, '0')
  return { otpCode, otpExpiresAt: new Date(Date.now() + OTP_DURATION_MS) }
}

/** Indique si un code OTP enregistré est encore valide. */
export function isOtpValid(otpCode: string | null, otpExpiresAt: Date | null, candidate: string): boolean {
  if (!otpCode || !otpExpiresAt) return false
  if (otpCode !== candidate) return false
  return otpExpiresAt.getTime() > Date.now()
}

/** Génère un jeton sécurisé (réinitialisation de mot de passe, invitations). */
export function generateSecureToken(): string {
  return randomBytes(32).toString('hex')
}

export function generateResetTokenData(): { resetToken: string; resetExpiresAt: Date } {
  return {
    resetToken: generateSecureToken(),
    resetExpiresAt: new Date(Date.now() + RESET_TOKEN_DURATION_MS),
  }
}

// ---------------------------------------------------------------------------
// Jetons de session JWT
// ---------------------------------------------------------------------------

export interface SessionTokenPayload {
  userId: string
  email: string
  globalRole: string
}

export async function signSessionToken(payload: SessionTokenPayload): Promise<string> {
  return new SignJWT({ email: payload.email, globalRole: payload.globalRole })
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setSubject(payload.userId)
    .setIssuer(JWT_ISSUER)
    .setAudience(JWT_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_DURATION_SECONDS}s`)
    .sign(getJwtSecretKey())
}

export async function verifySessionToken(token: string): Promise<SessionTokenPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecretKey(), {
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
    })
    if (!payload.sub || typeof payload.email !== 'string') {
      return null
    }
    return {
      userId: payload.sub,
      email: payload.email,
      globalRole: typeof payload.globalRole === 'string' ? payload.globalRole : 'CONNECT_USER',
    }
  } catch {
    return null
  }
}

// ---------------------------------------------------------------------------
// Cookies de session
// ---------------------------------------------------------------------------

export function setAuthCookie(response: NextResponse, token: string): void {
  response.cookies.set({
    name: AUTH_COOKIE_NAME,
    value: token,
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: SESSION_DURATION_SECONDS,
  })
}

export function clearAuthCookie(response: NextResponse): void {
  response.cookies.set({
    name: AUTH_COOKIE_NAME,
    value: '',
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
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
