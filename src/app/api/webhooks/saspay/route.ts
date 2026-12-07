import { NextResponse, type NextRequest } from "next/server"
import { prisma } from "@/lib/prisma"
import {
  verifySaspayWebhookSignature,
  parseSaspayWebhookEvent,
} from "@/lib/payments/saspay"
import {
  fulfillCompletedPayment,
  markTransactionFailed,
  type PaymentPurpose,
} from "@/lib/payments/fulfillment"
import { sendPaymentReceiptEmail } from "@/lib/mail"
import { logAudit } from "@/lib/security/audit"

/**
 * ===========================================================================
 * OVYXORA — Webhook SasPay sécurisé & idempotent
 * ---------------------------------------------------------------------------
 * Sécurité :
 *  1. signature cryptographique HMAC-SHA512 vérifiée sur le CORPS BRUT avant
 *     tout traitement (en-têtes X-SASPAY-TIMESTAMP / X-SASPAY-SIGNATURE) ;
 *  2. fenêtre anti-replay de 5 minutes sur l'horodatage ;
 *  3. comparaison de signature en temps constant.
 *
 * Idempotence :
 *  - transaction déjà COMPLETED → 200 OK immédiat, aucune logique réexécutée ;
 *  - la bascule PENDING → COMPLETED est atomique (updateMany conditionnel),
 *    donc deux webhooks concurrents ne peuvent exécuter le fulfillment
 *    qu'une seule fois.
 *
 * Effets d'un paiement validé : activation du plan/module sur l'Organization,
 * facture à PAID, réservation à CONFIRMED, reçu e-mail Gmail (Nodemailer),
 * événement journalisé dans AuditLog.
 * ===========================================================================
 */

export const runtime = "nodejs"

// Les réponses sont volontairement génériques : un attaquant ne doit rien
// apprendre de l'état interne des transactions.

export async function POST(request: NextRequest) {
  const rawBody = await request.text()
  const timestamp = request.headers.get("x-saspay-timestamp") ?? request.headers.get("X-SASPAY-TIMESTAMP")
  const signature =
    request.headers.get("x-saspay-signature") ??
    request.headers.get("X-SASPAY-SIGNATURE") ??
    request.headers.get("x-saspay-signature-sha512")

  // --- 1. Authentification du webhook : signature obligatoire ---------------
  const signatureCheck = verifySaspayWebhookSignature(rawBody, timestamp, signature)
  if (!signatureCheck.valid) {
    await logAudit({
      action: "PAYMENT_WEBHOOK_REJECTED",
      entityType: "PaymentTransaction",
      details: { reason: signatureCheck.reason ?? "signature invalide", provider: "SASPAY" },
    })
    return NextResponse.json({ error: "Signature invalide." }, { status: 401 })
  }

  // --- 2. Analyse du payload ------------------------------------------------
  let payload: unknown = null
  try {
    payload = rawBody.length > 0 ? JSON.parse(rawBody) : null
  } catch {
    return NextResponse.json({ error: "Payload JSON invalide." }, { status: 400 })
  }
  const event = parseSaspayWebhookEvent(payload)
  if (!event) {
    return NextResponse.json({ error: "Payload webhook incomplet : référence absente." }, { status: 400 })
  }

  // --- 3. Reconciliation avec la transaction locale -------------------------
  const transaction = await prisma.paymentTransaction.findUnique({
    where: { reference: event.reference },
  })
  if (!transaction) {
    // Référence inconnue : réponse neutre 200 pour éviter l'énumération,
    // mais journalisée en audit pour investigation.
    await logAudit({
      action: "PAYMENT_WEBHOOK_UNKNOWN_REFERENCE",
      entityType: "PaymentTransaction",
      entityId: event.reference,
      details: { providerStatus: event.providerStatus, provider: "SASPAY" },
    })
    return NextResponse.json({ received: true }, { status: 200 })
  }

  // --- 4. Idempotence : transaction déjà traitée ----------------------------
  if (transaction.status === "COMPLETED") {
    return NextResponse.json({ received: true, status: "COMPLETED" }, { status: 200 })
  }
  if (transaction.status === "FAILED" && event.status === "FAILED") {
    return NextResponse.json({ received: true, status: "FAILED" }, { status: 200 })
  }

  // --- 5. Application du statut provider ------------------------------------
  if (event.status === "COMPLETED") {
    const outcome = await fulfillCompletedPayment(transaction, event.providerStatus)

    if (outcome.executed && outcome.receipt) {
      const receipt = outcome.receipt
      try {
        await sendPaymentReceiptEmail({
          to: receipt.to,
          recipientName: receipt.recipientName,
          reference: transaction.reference,
          purposeLabel: receipt.purposeLabel,
          amountLabel: receipt.amountLabel,
          providerStatus: event.providerStatus ?? "COMPLETED",
          detailLines: receipt.detailLines,
          cta: receipt.cta,
        })
      } catch (error) {
        // Le reçu ne doit jamais faire échouer le webhook : journalisé et retracé.
        console.error("[OVYXORA SASPAY] Échec d'envoi du reçu :", error)
      }
    }

    if (outcome.executed) {
      await logAudit({
        organizationId: outcome.organizationId,
        userId: transaction.userId,
        action: "PAYMENT_COMPLETED",
        entityType: "PaymentTransaction",
        entityId: transaction.id,
        details: {
          reference: transaction.reference,
          purpose: transaction.purpose as PaymentPurpose,
          amount: transaction.amount,
          currency: transaction.currency,
          providerStatus: event.providerStatus,
        },
      })
    }

    return NextResponse.json({ received: true, status: "COMPLETED" }, { status: 200 })
  }

  if (event.status === "FAILED") {
    await markTransactionFailed(transaction, event.providerStatus)
    return NextResponse.json({ received: true, status: "FAILED" }, { status: 200 })
  }

  // Statut provider toujours PENDING : rien à faire, accusé de réception.
  return NextResponse.json({ received: true, status: "PENDING" }, { status: 200 })
}

// SasPay n'utilise pas GET : toute méthode autre que POST est refusée.
export async function GET() {
  return NextResponse.json({ error: "Méthode non autorisée." }, { status: 405 })
}
