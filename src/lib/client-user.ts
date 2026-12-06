import "server-only"

import { prisma } from "@/lib/prisma"
import { hashPassword, generateSecureToken } from "@/lib/security/auth"

/**
 * ===========================================================================
 * OVYXORA — Compte client OVYXORA Connect réutilisable
 * ---------------------------------------------------------------------------
 * Retrouve ou crée le compte Connect associé à un e-mail (réservation
 * BooklyPro, candidature Talent AI). Le mot de passe est généré aléatoirement :
 * le client le définit via « Mot de passe oublié » puis vérifie son e-mail
 * par code OTP (flux d'authentification standard).
 * ===========================================================================
 */

export interface ClientUserResult {
  id: string
  name: string
  email: string
  /** True si le compte vient d'être créé (utile pour les messages). */
  created: boolean
}

export async function findOrCreateClientUser(input: {
  email: string
  name: string
  phone?: string | null
}): Promise<ClientUserResult> {
  const existing = await prisma.user.findUnique({
    where: { email: input.email },
    select: { id: true, name: true, email: true },
  })
  if (existing) {
    return { ...existing, created: false }
  }

  const temporaryPassword = generateSecureToken()
  const passwordHash = await hashPassword(temporaryPassword)

  const created = await prisma.user.create({
    data: {
      email: input.email,
      name: input.name,
      phone: input.phone && input.phone.length > 0 ? input.phone : null,
      globalRole: "CONNECT_USER",
      passwordHash,
      emailVerified: false,
      skills: "[]",
    },
    select: { id: true, name: true, email: true },
  })

  return { ...created, created: true }
}
