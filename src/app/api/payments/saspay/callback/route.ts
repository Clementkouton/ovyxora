import { NextResponse, type NextRequest } from "next/server"
import { prisma } from "@/lib/prisma"
import { verifySaspayPayment } from "@/lib/payments/saspay"
import { fulfillCompletedPayment, markTransactionFailed } from "@/lib/payments/fulfillment"
import { sendPaymentReceiptEmail } from "@/lib/mail"

/**
 * ===========================================================================
 * OVYXORA — Callback navigateur après checkout SasPay
 * ---------------------------------------------------------------------------
 * SasPay redirige le payeur vers cette route avec sa référence marchande.
 * Le statut EST TOUJOURS re-vérifié côté serveur auprès de l'API SasPay
 * (l'URL de retour n'est jamais une source de vérité). Le webhook signé reste
 * le mécanisme principal : cette route agit en filet de réconciliation si le
 * webhook est retardé, avec la même idempotence atomique.
 * ===========================================================================
 */

export const runtime = "nodejs"

export async function GET(request: NextRequest) {
  const reference = request.nextUrl.searchParams.get("reference") ?? ""
  const appUrl = (process.env.NEXT_PUBLIC_APP_URL ?? process.env.APP_URL ?? new URL(request.url).origin).replace(
    /\/+$/,
    ""
  )

  if (!reference) {
    return NextResponse.redirect(`${appUrl}/business/settings?payment=unknown`)
  }

  const transaction = await prisma.paymentTransaction.findUnique({
    where: { reference },
  })
  if (!transaction) {
    return NextResponse.redirect(`${appUrl}/business/settings?payment=unknown`)
  }

  // Idempotence : transaction déjà finalisée → simple redirection d'état.
  if (transaction.status === "COMPLETED") {
    return NextResponse.redirect(`${appUrl}/business/settings?payment=success&reference=${encodeURIComponent(reference)}`)
  }
  if (transaction.status === "FAILED") {
    return NextResponse.redirect(`${appUrl}/business/settings?payment=failed&reference=${encodeURIComponent(reference)}`)
  }

  // Double vérification auprès de SasPay (l'URL de retour n'est pas fiable).
  try {
    const status = await verifySaspayPayment(reference)
    if (status.status === "COMPLETED") {
      const outcome = await fulfillCompletedPayment(transaction, status.providerStatus)
      if (outcome.executed && outcome.receipt) {
        try {
          await sendPaymentReceiptEmail({
            to: outcome.receipt.to,
            recipientName: outcome.receipt.recipientName,
            reference: transaction.reference,
            purposeLabel: outcome.receipt.purposeLabel,
            amountLabel: outcome.receipt.amountLabel,
            providerStatus: status.providerStatus ?? "COMPLETED",
            detailLines: outcome.receipt.detailLines,
            cta: outcome.receipt.cta,
          })
        } catch (error) {
          console.error("[OVYXORA SASPAY] Échec d'envoi du reçu (callback) :", error)
        }
      }
      return NextResponse.redirect(`${appUrl}/business/settings?payment=success&reference=${encodeURIComponent(reference)}`)
    }
    if (status.status === "FAILED") {
      await markTransactionFailed(transaction, status.providerStatus)
      return NextResponse.redirect(`${appUrl}/business/settings?payment=failed&reference=${encodeURIComponent(reference)}`)
    }
    return NextResponse.redirect(`${appUrl}/business/settings?payment=pending&reference=${encodeURIComponent(reference)}`)
  } catch (error) {
    console.error("[OVYXORA SASPAY] Callback : vérification impossible :", error)
    return NextResponse.redirect(`${appUrl}/business/settings?payment=pending&reference=${encodeURIComponent(reference)}`)
  }
}
