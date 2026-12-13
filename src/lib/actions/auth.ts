"use server"

import { cookies, headers } from "next/headers"
import { redirect } from "next/navigation"
import { prisma } from "@/lib/prisma"
import {
  generateOtpData,
  generateResetTokenData,
  hashPassword,
  isOtpValid,
  verifyPassword,
  AUTH_COOKIE_NAME,
  SESSION_DURATION_SECONDS,
  signSessionToken,
} from "@/lib/security/auth"
import { AUDIT_ACTIONS, logAudit } from "@/lib/security/audit"
import { buildRateLimitKey, checkRateLimit, RATE_LIMITS, resetRateLimit } from "@/lib/security/rate-limit"
import { sendOtpEmail, sendPasswordResetEmail } from "@/lib/mail"
import {
  forgotPasswordSchema,
  loginSchema,
  otpSchema,
  registerSchema,
  resetPasswordSchema,
} from "@/lib/validations"
import type { AuthActionState } from "@/lib/actions/types"

/**
 * ===========================================================================
 * OVYXORA — Server Actions d'authentification
 * ---------------------------------------------------------------------------
 * Inscription, vérification OTP, connexion, déconnexion, mot de passe
 * oublié / réinitialisé. Toutes les entrées sont validées par Zod, toutes
 * les routes sensibles sont protégées par rate limiting, toutes les actions
 * sensibles sont journalisées dans AuditLog. Messages 100 % français.
 * ===========================================================================
 */

/** Adresse IP du client pour le rate limiting des Server Actions. */
async function getClientIpFromHeaders(): Promise<string> {
  try {
    const headerList = await headers()
    const forwarded = headerList.get("x-forwarded-for")
    if (forwarded) {
      const first = forwarded.split(",")[0]?.trim()
      if (first) return first
    }
    return headerList.get("x-real-ip")?.trim() || "unknown"
  } catch {
    return "unknown"
  }
}

/** Pose le cookie de session signé (exclusif aux Server Actions). */
async function createSession(userId: string, email: string, globalRole: string): Promise<void> {
  const token = await signSessionToken({ userId, email, globalRole })
  const cookieStore = await cookies()
  cookieStore.set({
    name: AUTH_COOKIE_NAME,
    value: token,
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_DURATION_SECONDS,
  })
}

/** Espace de destination selon le profil Business (avec ou sans organisation). */
async function resolveBusinessDestination(userId: string): Promise<string> {
  const membership = await prisma.organizationMember.findFirst({
    where: { userId, isActive: true },
    select: { id: true },
  })
  return membership ? "/business/dashboard" : "/onboarding"
}

/** Convertit une erreur Zod en premier message français exploitable. */
function firstZodError(error: unknown): string {
  if (error && typeof error === "object" && "issues" in error) {
    const issues = (error as { issues: Array<{ message?: string }> }).issues
    return issues[0]?.message ?? "Les données saisies sont invalides."
  }
  return "Les données saisies sont invalides."
}

// ---------------------------------------------------------------------------
// 1. Inscription (création de compte + envoi du code OTP)
// ---------------------------------------------------------------------------

export async function registerAction(
  _prevState: AuthActionState,
  formData: FormData
): Promise<AuthActionState> {
  const ip = await getClientIpFromHeaders()
  const rate = checkRateLimit(buildRateLimitKey("register", [ip]), RATE_LIMITS.REGISTER)
  if (!rate.allowed) {
    return {
      error: `Trop de tentatives d'inscription depuis cette adresse. Réessayez dans ${Math.ceil((rate.retryAfterSeconds ?? 60) / 60)} minute(s).`,
    }
  }

  const parsed = registerSchema.safeParse({
    accountType: formData.get("accountType"),
    name: formData.get("name"),
    email: formData.get("email"),
    phone: formData.get("phone") ?? "",
    password: formData.get("password"),
  })
  if (!parsed.success) {
    return { error: firstZodError(parsed.error) }
  }

  const { accountType, name, email, phone, password } = parsed.data

  const existing = await prisma.user.findUnique({ where: { email }, select: { id: true } })
  if (existing) {
    return { error: "Un compte existe déjà avec cette adresse e-mail. Connectez-vous ou utilisez une autre adresse." }
  }

  const passwordHash = await hashPassword(password)
  const { otpCode, otpExpiresAt } = generateOtpData()
  const inviteTokenRaw = formData.get("invite")?.toString().trim() ?? ""

  let createdUserId: string
  try {
    const created = await prisma.user.create({
      data: {
        email,
        passwordHash,
        name,
        phone: phone && phone.length > 0 ? phone : null,
        globalRole: accountType,
        emailVerified: false,
        otpCode,
        otpExpiresAt,
      },
    })
    createdUserId = created.id
  } catch (error) {
    const code = (error as { code?: string })?.code
    if (code === "P2002") {
      return { error: "Un compte existe déjà avec cette adresse e-mail. Connectez-vous ou utilisez une autre adresse." }
    }
    console.error("[OVYXORA AUTH] Échec de création du compte :", error)
    return { error: "La création du compte a échoué. Veuillez réessayer dans quelques instants." }
  }

  // L'envoi de l'e-mail OTP est isolé : une erreur SMTP Gmail (identifiants
  // invalides, quota dépassé, réseau) est journalisée sans faire planter la
  // création du compte — l'utilisateur poursuit vers la page de vérification,
  // où il pourra demander un nouveau code.
  try {
    const delivery = await sendOtpEmail(email, name, otpCode)
    if (!delivery.delivered && delivery.error) {
      console.error(
        `[OVYXORA AUTH] Code OTP non délivré à ${email} (statut : ${delivery.status}) : ${delivery.error}`
      )
    }
  } catch (error) {
    console.error(
      `[OVYXORA AUTH] Envoi du code OTP impossible vers ${email} — le compte reste créé :`,
      error
    )
  }

  await logAudit({ userId: null, action: AUDIT_ACTIONS.AUTH_REGISTER, entityType: "User", details: { email, accountType }, ipAddress: ip })

  // Inscription via un lien d'invitation : rattachement immédiat à
  // l'organisation émettrice (le membership devient actif dès la vérification).
  if (inviteTokenRaw) {
    try {
      const invitation = await prisma.invitation.findUnique({ where: { token: inviteTokenRaw } })
      if (
        invitation &&
        !invitation.accepted &&
        invitation.expiresAt > new Date() &&
        invitation.email === email
      ) {
        await prisma.$transaction([
          prisma.organizationMember.create({
            data: {
              userId: createdUserId,
              organizationId: invitation.organizationId,
              role: invitation.role,
              invitedBy: invitation.invitedBy ?? null,
            },
          }),
          prisma.invitation.update({
            where: { id: invitation.id },
            data: { accepted: true },
          }),
        ])
        await logAudit({
          userId: createdUserId,
          organizationId: invitation.organizationId,
          action: AUDIT_ACTIONS.TEAM_MEMBER_JOINED,
          entityType: "OrganizationMember",
          details: { email, role: invitation.role, mode: "invitation" },
        })
      }
    } catch (error) {
      console.error("[OVYXORA AUTH] Rattachement d'invitation impossible :", error)
    }
  }

  // IMPORTANT : redirect() est volontairement en dehors de tout try/catch —
  // il lève NEXT_REDIRECT, une erreur de contrôle interceptée par Next.js ;
  // l'enfermer avalerait la redirection et ferait planter l'action.
  redirect(`/verify-email?email=${encodeURIComponent(email)}`)
}

// ---------------------------------------------------------------------------
// 2. Vérification du code OTP (activation du compte + première session)
// ---------------------------------------------------------------------------

export async function verifyOtpAction(
  _prevState: AuthActionState,
  formData: FormData
): Promise<AuthActionState> {
  const ip = await getClientIpFromHeaders()
  const parsed = otpSchema.safeParse({
    email: formData.get("email"),
    code: formData.get("code"),
  })
  if (!parsed.success) {
    return { error: firstZodError(parsed.error) }
  }
  const { email, code } = parsed.data

  const rate = checkRateLimit(buildRateLimitKey("otp-verify", [ip, email]), RATE_LIMITS.LOGIN)
  if (!rate.allowed) {
    return { error: `Trop de tentatives de vérification. Réessayez dans ${Math.ceil((rate.retryAfterSeconds ?? 60) / 60)} minute(s).` }
  }

  // Select explicite : ne charge que les champs utiles (robuste aux
  // migrations incrémentales — une colonne absente côté base ne peut pas
  // faire échouer la vérification OTP).
  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, email: true, globalRole: true, emailVerified: true, otpCode: true, otpExpiresAt: true },
  })
  if (!user) {
    return { error: "Aucun compte n'est associé à cette adresse e-mail." }
  }
  if (user.emailVerified) {
    redirect("/login")
  }
  if (!isOtpValid(user.otpCode, user.otpExpiresAt, code)) {
    return { error: "Code invalide ou expiré. Demandez un nouveau code ou vérifiez votre saisie." }
  }

  await prisma.user.update({
    where: { id: user.id },
    data: { emailVerified: true, otpCode: null, otpExpiresAt: null },
  })

  await createSession(user.id, user.email, user.globalRole)
  await logAudit({ userId: user.id, action: AUDIT_ACTIONS.AUTH_VERIFY_EMAIL, entityType: "User", entityId: user.id, ipAddress: ip })

  if (user.globalRole === "BUSINESS_USER") {
    const membershipCount = await prisma.organizationMember.count({
      where: { userId: user.id, isActive: true },
    })
    redirect(membershipCount > 0 ? "/business/dashboard" : "/onboarding")
  }
  redirect("/connect")
}

// ---------------------------------------------------------------------------
// 3. Renvoi du code OTP (bouton de la page de vérification)
// ---------------------------------------------------------------------------

export async function resendOtpAction(email: string): Promise<{ error?: string; success?: string }> {
  const ip = await getClientIpFromHeaders()
  const normalizedEmail = email.trim().toLowerCase()

  const rate = checkRateLimit(buildRateLimitKey("otp-send", [ip, normalizedEmail]), RATE_LIMITS.OTP_SEND)
  if (!rate.allowed) {
    return { error: `Trop de demandes de code. Réessayez dans ${Math.ceil((rate.retryAfterSeconds ?? 60) / 60)} minute(s).` }
  }

  const user = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    select: { id: true, name: true, emailVerified: true },
  })
  if (!user) {
    return { error: "Aucun compte n'est associé à cette adresse e-mail." }
  }
  if (user.emailVerified) {
    return { success: "Votre compte est déjà vérifié. Vous pouvez vous connecter." }
  }

  const { otpCode, otpExpiresAt } = generateOtpData()
  await prisma.user.update({
    where: { id: user.id },
    data: { otpCode, otpExpiresAt },
  })
  try {
    await sendOtpEmail(normalizedEmail, user.name, otpCode)
  } catch (error) {
    console.error(
      `[OVYXORA AUTH] Renvoi du code OTP impossible vers ${normalizedEmail} :`,
      error
    )
    return {
      error:
        "Le code a été régénéré, mais l'e-mail n'a pas pu être envoyé. Veuillez réessayer dans quelques instants.",
    }
  }

  return { success: "Un nouveau code de vérification vient d'être envoyé par e-mail." }
}

// ---------------------------------------------------------------------------
// 4. Connexion
// ---------------------------------------------------------------------------

export async function loginAction(
  _prevState: AuthActionState,
  formData: FormData
): Promise<AuthActionState> {
  const ip = await getClientIpFromHeaders()
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  })
  if (!parsed.success) {
    return { error: firstZodError(parsed.error) }
  }
  const { email, password } = parsed.data

  const rate = checkRateLimit(buildRateLimitKey("login", [ip, email]), RATE_LIMITS.LOGIN)
  if (!rate.allowed) {
    return { error: `Trop de tentatives de connexion. Votre accès est temporairement bloqué (${Math.ceil((rate.retryAfterSeconds ?? 60) / 60)} minute(s)).` }
  }

  const user = await prisma.user.findUnique({
    where: { email },
    select: {
      id: true,
      email: true,
      name: true,
      passwordHash: true,
      globalRole: true,
      emailVerified: true,
    },
  })

  const passwordOk = user ? await verifyPassword(password, user.passwordHash) : false
  if (!user || !passwordOk) {
    return { error: "E-mail ou mot de passe incorrect. Veuillez vérifier vos identifiants." }
  }

  // Compte non vérifié : régénération et renvoi d'un code OTP frais.
  if (!user.emailVerified) {
    const { otpCode, otpExpiresAt } = generateOtpData()
    await prisma.user.update({
      where: { id: user.id },
      data: { otpCode, otpExpiresAt },
    })
    try {
      await sendOtpEmail(user.email, user.name, otpCode)
    } catch (error) {
      console.error(
        `[OVYXORA AUTH] Envoi du code OTP impossible vers ${user.email} — redirection vers la vérification maintenue :`,
        error
      )
    }
    // IMPORTANT : redirect() reste en dehors de tout bloc try/catch — il lève
    // une erreur de contrôle NEXT_REDIRECT que Next.js doit intercepter.
    redirect(`/verify-email?email=${encodeURIComponent(user.email)}`)
  }

  resetRateLimit(buildRateLimitKey("login", [ip, email]))
  await createSession(user.id, user.email, user.globalRole)
  await logAudit({ userId: user.id, action: AUDIT_ACTIONS.AUTH_LOGIN, entityType: "User", entityId: user.id, details: { email }, ipAddress: ip })

  // Retour « next » uniquement si le chemin est interne et sûr.
  const rawNext = formData.get("next")
  if (typeof rawNext === "string" && rawNext.startsWith("/") && !rawNext.startsWith("//")) {
    redirect(rawNext)
  }

  if (user.globalRole === "BUSINESS_USER") {
    redirect(await resolveBusinessDestination(user.id))
  }
  redirect("/connect")
}

// ---------------------------------------------------------------------------
// 5. Déconnexion
// ---------------------------------------------------------------------------

export async function logoutAction(): Promise<void> {
  const cookieStore = await cookies()
  const token = cookieStore.get(AUTH_COOKIE_NAME)?.value ?? null

  if (token) {
    const payload = await import("@/lib/security/token").then((mod) => mod.verifySessionToken(token))
    if (payload) {
      await logAudit({ userId: payload.userId, action: AUDIT_ACTIONS.AUTH_LOGOUT, entityType: "User", entityId: payload.userId })
    }
  }

  cookieStore.set({
    name: AUTH_COOKIE_NAME,
    value: "",
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  })

  redirect("/login")
}

// ---------------------------------------------------------------------------
// 6. Mot de passe oublié (demande de jeton)
// ---------------------------------------------------------------------------

export async function forgotPasswordAction(
  _prevState: AuthActionState,
  formData: FormData
): Promise<AuthActionState> {
  const ip = await getClientIpFromHeaders()
  const parsed = forgotPasswordSchema.safeParse({ email: formData.get("email") })
  if (!parsed.success) {
    return { error: firstZodError(parsed.error) }
  }
  const { email } = parsed.data

  const rate = checkRateLimit(buildRateLimitKey("password-reset", [ip, email]), RATE_LIMITS.PASSWORD_RESET)
  if (!rate.allowed) {
    return { error: `Trop de demandes de réinitialisation. Réessayez dans ${Math.ceil((rate.retryAfterSeconds ?? 60) / 60)} minute(s).` }
  }

  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, name: true },
  })

  // Réponse identique que le compte existe ou non (aucune fuite d'information).
  if (user) {
    const { resetToken, resetExpiresAt } = generateResetTokenData()
    await prisma.user.update({
      where: { id: user.id },
      data: { resetToken, resetExpiresAt },
    })
    const appUrl = process.env.APP_URL ?? "http://localhost:3000"
    const resetLink = `${appUrl}/reset-password?token=${resetToken}`
    await sendPasswordResetEmail(email, user.name, resetLink)
    await logAudit({ userId: user.id, action: AUDIT_ACTIONS.AUTH_PASSWORD_RESET_REQUEST, entityType: "User", entityId: user.id, ipAddress: ip })
  }

  return {
    success:
      "Si un compte existe pour cette adresse, un e-mail de réinitialisation vient d'être envoyé. Consultez votre boîte de réception (et vos indésirables).",
  }
}

// ---------------------------------------------------------------------------
// 7. Réinitialisation du mot de passe (jeton du lien e-mail)
// ---------------------------------------------------------------------------

export async function resetPasswordAction(
  _prevState: AuthActionState,
  formData: FormData
): Promise<AuthActionState> {
  const ip = await getClientIpFromHeaders()
  const parsed = resetPasswordSchema.safeParse({
    token: formData.get("token"),
    password: formData.get("password"),
  })
  if (!parsed.success) {
    return { error: firstZodError(parsed.error) }
  }
  const { token, password } = parsed.data

  const user = await prisma.user.findFirst({
    where: { resetToken: token },
    select: { id: true, name: true, email: true, resetExpiresAt: true },
  })

  if (!user || !user.resetExpiresAt || user.resetExpiresAt.getTime() <= Date.now()) {
    return { error: "Ce lien de réinitialisation est invalide ou a expiré. Demandez un nouvel e-mail de réinitialisation." }
  }

  const passwordHash = await hashPassword(password)
  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash, resetToken: null, resetExpiresAt: null },
  })

  await logAudit({ userId: user.id, action: AUDIT_ACTIONS.AUTH_PASSWORD_RESET_DONE, entityType: "User", entityId: user.id, ipAddress: ip })

  return { success: "Votre mot de passe a été réinitialisé avec succès. Vous pouvez dès à présent vous connecter avec votre nouveau mot de passe." }
}
