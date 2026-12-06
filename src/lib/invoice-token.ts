import "server-only"

import { createHmac, timingSafeEqual } from "node:crypto"

/**
 * ===========================================================================
 * OVYXORA — Jeton signé d'accès aux documents (factures / devis)
 * ---------------------------------------------------------------------------
 * La page publique /facture/[id] est protégée par un jeton HMAC dérivé du
 * JWT_SECRET : le lien transmis au client est infalsifiable mais ne nécessite
 * aucun compte. Aucune modification du schéma de données.
 * ===========================================================================
 */

function signingSecret(): string {
  return process.env.JWT_SECRET ?? "ovyxora-development-secret"
}

/** Signe l'identifiant d'un document (facture ou devis). */
export function signInvoiceToken(invoiceId: string): string {
  return createHmac("sha256", signingSecret()).update(`invoice:${invoiceId}`).digest("hex").slice(0, 32)
}

/** Vérifie un jeton de document en temps constant. */
export function verifyInvoiceToken(invoiceId: string, token: string): boolean {
  const expected = signInvoiceToken(invoiceId)
  const given = (token ?? "").trim()
  if (given.length !== expected.length) return false
  try {
    return timingSafeEqual(Buffer.from(given, "utf8"), Buffer.from(expected, "utf8"))
  } catch {
    return false
  }
}
