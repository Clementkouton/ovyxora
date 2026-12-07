import "server-only"

import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { MODULE_METADATA, MODULE_TYPES, type ModuleType } from "@/lib/rbac-core"
import { AUDIT_ACTIONS, logAudit } from "@/lib/security/audit"
import { formatCurrency } from "@/lib/format"
import {
  resolvePlanPrice,
  resolveModulePrice,
  moduleLabel,
  type BillingPeriod,
} from "@/lib/payments/pricing"

/**
 * ===========================================================================
 * OVYXORA — Exécution métier d'un paiement SasPay confirmé
 * ---------------------------------------------------------------------------
 * Seul point du codebase autorisé à transformer une PaymentTransaction en
 * droits réels (plan, module, facture payée, réservation confirmée). Appelé
 * par le webhook signé /api/webhooks/saspay — JAMAIS depuis une route client.
 *
 * Idempotence : la transaction est re-lue atomiquement avec updateMany
 * conditionnel (status: "PENDING") — un webhook rejoué ne réexécute rien.
 * ===========================================================================
 */

export type PaymentPurpose =
  | "SUBSCRIPTION"
  | "MODULE_ACTIVATION"
  | "INVOICE_PAYMENT"
  | "BOOKING_PAYMENT"

export const PAYMENT_PURPOSES: PaymentPurpose[] = [
  "SUBSCRIPTION",
  "MODULE_ACTIVATION",
  "INVOICE_PAYMENT",
  "BOOKING_PAYMENT",
]

export function isPaymentPurpose(value: unknown): value is PaymentPurpose {
  return typeof value === "string" && PAYMENT_PURPOSES.includes(value as PaymentPurpose)
}

export const PAYMENT_PURPOSE_LABELS: Record<PaymentPurpose, string> = {
  SUBSCRIPTION: "Abonnement OVYXORA Business Pro",
  MODULE_ACTIVATION: "Activation de module OVYXORA",
  INVOICE_PAYMENT: "Règlement de facture",
  BOOKING_PAYMENT: "Règlement de réservation",
}

export interface FulfillmentOutcome {
  /** True si le traitement a été exécuté par cet appel (false = déjà traité). */
  executed: boolean
  transactionId: string
  reference: string
  purpose: PaymentPurpose
  organizationId: string | null
  /** Destinataire du reçu : e-mail + nom, déterminés après exécution. */
  receipt?: {
    to: string
    recipientName: string
    purposeLabel: string
    amountLabel: string
    detailLines: Array<{ label: string; value: string }>
    cta?: { label: string; url: string }
  } | null
}

/** Basculer un module dans activeModules (JSON sérialisé, convention du schéma). */
function addModule(activeModules: string, module: ModuleType): string {
  const parsed = new Set<string>()
  try {
    const array = JSON.parse(activeModules || "[]")
    if (Array.isArray(array)) {
      for (const item of array) {
        if (typeof item === "string") parsed.add(item)
      }
    }
  } catch {
    // JSON corrompu : repart d'une liste vierge plutôt que de bloquer le paiement.
  }
  parsed.add(module)
  return JSON.stringify(Array.from(parsed))
}

/** Ajoute tous les modules du plan Business Pro (les 4) à activeModules. */
function allModulesJson(): string {
  return JSON.stringify([...MODULE_TYPES])
}

interface TransactionContext {
  id: string
  reference: string
  purpose: string
  amount: number
  currency: string
  status: string
  organizationId: string | null
  userId: string | null
  invoiceId: string | null
  bookingId: string | null
  metadata: unknown
}

/** Applique les effets d'un paiement confirmé. Idempotent par construction. */
export async function fulfillCompletedPayment(
  transaction: TransactionContext,
  providerStatus: string | null
): Promise<FulfillmentOutcome> {
  const base: FulfillmentOutcome = {
    executed: false,
    transactionId: transaction.id,
    reference: transaction.reference,
    purpose: isPaymentPurpose(transaction.purpose) ? transaction.purpose : "SUBSCRIPTION",
    organizationId: transaction.organizationId,
    receipt: null,
  }

  // Verrou d'idempotence : un seul appel peut sortir la transaction de PENDING.
  const claimed = await prisma.paymentTransaction.updateMany({
    where: { id: transaction.id, status: "PENDING" },
    data: {
      status: "COMPLETED",
      metadata:
        (transaction.metadata as Prisma.InputJsonValue | null) ??
        ({
          providerStatus,
          completedAt: new Date().toISOString(),
        } as unknown as Prisma.InputJsonValue),
    },
  })
  if (claimed.count === 0) {
    // Déjà COMPLETED ou FAILED : webhook rejoué — aucune réexécution.
    return base
  }
  base.executed = true

  const amountLabel = formatCurrency(transaction.amount, transaction.currency)
  const metadata = (transaction.metadata ?? {}) as Record<string, unknown>
  const plan = typeof metadata.plan === "string" ? metadata.plan : null
  const billingPeriod: BillingPeriod =
    metadata.billingPeriod === "ANNUAL" ? "ANNUAL" : "MONTHLY"
  const targetModule = typeof metadata.module === "string" ? metadata.module : null

  switch (base.purpose) {
    // ---------------------------------------------------------------- Abonnement
    case "SUBSCRIPTION": {
      if (!transaction.organizationId) break
      const organization = await prisma.organization.findUnique({
        where: { id: transaction.organizationId },
        select: { id: true, name: true, plan: true, ownerId: true, currency: true },
      })
      if (!organization) break

      const owner = await prisma.user.findUnique({
        where: { id: organization.ownerId },
        select: { email: true, name: true },
      })

      await prisma.organization.update({
        where: { id: organization.id },
        data: { plan: "PRO", activeModules: allModulesJson() },
      })

      await logAudit({
        organizationId: organization.id,
        userId: transaction.userId ?? organization.ownerId,
        action: "PAYMENT_SUBSCRIPTION_COMPLETED",
        entityType: "Organization",
        entityId: organization.id,
        details: {
          reference: transaction.reference,
          plan: plan ?? "PRO",
          billingPeriod,
          amount: transaction.amount,
          currency: transaction.currency,
          provider: "SASPAY",
        },
      })

      if (owner) {
        const price = resolvePlanPrice("PRO", billingPeriod, organization.currency as "FCFA" | "EUR" | "USD")
        base.receipt = {
          to: owner.email,
          recipientName: owner.name,
          purposeLabel: PAYMENT_PURPOSE_LABELS.SUBSCRIPTION,
          amountLabel,
          detailLines: [
            { label: "Organisation", value: organization.name },
            { label: "Formule", value: price?.label ?? "Business Pro" },
            { label: "Modules débloqués", value: "Les 4 modules OVYXORA" },
          ],
          cta: { label: "Ouvrir mon espace Business", url: "/business/dashboard" },
        }
      }
      break
    }

    // ------------------------------------------------------------------- Module
    case "MODULE_ACTIVATION": {
      if (!transaction.organizationId || !targetModule) break
      const organization = await prisma.organization.findUnique({
        where: { id: transaction.organizationId },
        select: { id: true, name: true, activeModules: true, ownerId: true, currency: true },
      })
      if (!organization) break

      const owner = await prisma.user.findUnique({
        where: { id: organization.ownerId },
        select: { email: true, name: true },
      })

      await prisma.organization.update({
        where: { id: organization.id },
        data: { activeModules: addModule(organization.activeModules, targetModule as ModuleType) },
      })

      await logAudit({
        organizationId: organization.id,
        userId: transaction.userId ?? organization.ownerId,
        action: "PAYMENT_MODULE_ACTIVATED",
        entityType: "Organization",
        entityId: organization.id,
        details: {
          reference: transaction.reference,
          module: targetModule,
          billingPeriod,
          amount: transaction.amount,
          currency: transaction.currency,
          provider: "SASPAY",
        },
      })

      if (owner) {
        const price = resolveModulePrice(
          targetModule as Parameters<typeof resolveModulePrice>[0],
          billingPeriod,
          organization.currency as "FCFA" | "EUR" | "USD"
        )
        base.receipt = {
          to: owner.email,
          recipientName: owner.name,
          purposeLabel: `${PAYMENT_PURPOSE_LABELS.MODULE_ACTIVATION} — ${moduleLabel(targetModule as Parameters<typeof moduleLabel>[0])}`,
          amountLabel,
          detailLines: [
            { label: "Organisation", value: organization.name },
            { label: "Module", value: MODULE_METADATA[targetModule as ModuleType]?.label ?? targetModule },
            { label: "Période", value: billingPeriod === "ANNUAL" ? "12 mois" : "1 mois" },
          ],
          cta: { label: "Ouvrir mon espace Business", url: "/business/dashboard" },
        }
      }
      break
    }

    // ------------------------------------------------------------------ Facture
    case "INVOICE_PAYMENT": {
      if (!transaction.invoiceId) break
      const invoice = await prisma.invoice.findUnique({
        where: { id: transaction.invoiceId },
        select: {
          id: true,
          number: true,
          status: true,
          organizationId: true,
          organization: { select: { name: true, slug: true } },
          customer: { select: { name: true, email: true } },
        },
      })
      if (!invoice) break

      // Idempotence : une facture déjà payée n'est pas re-marquée.
      if (invoice.status !== "PAID") {
        await prisma.invoice.update({
          where: { id: invoice.id },
          data: {
            status: "PAID",
            paidAt: new Date(),
            paymentMethod: "MOBILE_MONEY",
          },
        })
      }

      await logAudit({
        organizationId: invoice.organizationId,
        userId: transaction.userId,
        action: AUDIT_ACTIONS.INVOICE_PAID,
        entityType: "Invoice",
        entityId: invoice.id,
        details: {
          reference: transaction.reference,
          number: invoice.number,
          amount: transaction.amount,
          currency: transaction.currency,
          provider: "SASPAY",
        },
      })

      if (invoice.customer.email) {
        base.receipt = {
          to: invoice.customer.email,
          recipientName: invoice.customer.name,
          purposeLabel: `${PAYMENT_PURPOSE_LABELS.INVOICE_PAYMENT} — ${invoice.number}`,
          amountLabel,
          detailLines: [
            { label: "Facture", value: invoice.number },
            { label: "Émetteur", value: invoice.organization.name },
          ],
          cta: { label: "Voir la facture réglée", url: `/facture/${invoice.id}` },
        }
      }
      break
    }

    // --------------------------------------------------------------- Réservation
    case "BOOKING_PAYMENT": {
      if (!transaction.bookingId) break
      const booking = await prisma.booking.findUnique({
        where: { id: transaction.bookingId },
        select: {
          id: true,
          status: true,
          invoiceId: true,
          organizationId: true,
          startTime: true,
          service: { select: { title: true } },
          organization: { select: { name: true } },
          client: { select: { name: true, email: true } },
        },
      })
      if (!booking) break

      if (booking.status !== "CONFIRMED" && booking.status !== "COMPLETED") {
        await prisma.booking.update({
          where: { id: booking.id },
          data: { status: "CONFIRMED" },
        })
      }
      // Pont CashFlow : si une facture est déjà adossée à la réservation, elle passe à PAID.
      if (booking.invoiceId) {
        const linkedInvoice = await prisma.invoice.findUnique({
          where: { id: booking.invoiceId },
          select: { id: true, status: true },
        })
        if (linkedInvoice && linkedInvoice.status !== "PAID") {
          await prisma.invoice.update({
            where: { id: linkedInvoice.id },
            data: { status: "PAID", paidAt: new Date(), paymentMethod: "MOBILE_MONEY" },
          })
        }
      }

      await logAudit({
        organizationId: booking.organizationId,
        userId: transaction.userId,
        action: AUDIT_ACTIONS.BOOKING_STATUS_CHANGED,
        entityType: "Booking",
        entityId: booking.id,
        details: {
          reference: transaction.reference,
          status: "CONFIRMED",
          paidVia: "SASPAY",
          amount: transaction.amount,
          currency: transaction.currency,
        },
      })

      if (booking.client.email) {
        base.receipt = {
          to: booking.client.email,
          recipientName: booking.client.name,
          purposeLabel: `${PAYMENT_PURPOSE_LABELS.BOOKING_PAYMENT} — ${booking.service.title}`,
          amountLabel,
          detailLines: [
            { label: "Prestation", value: booking.service.title },
            { label: "Organisation", value: booking.organization.name },
          ],
          cta: { label: "Voir mon espace Connect", url: "/connect" },
        }
      }
      break
    }
  }

  return base
}

/** Marque une transaction comme FAILED (webhook d'échec) et journalise. */
export async function markTransactionFailed(
  transaction: TransactionContext,
  providerStatus: string | null
): Promise<boolean> {
  const claimed = await prisma.paymentTransaction.updateMany({
    where: { id: transaction.id, status: "PENDING" },
    data: {
      status: "FAILED",
      metadata: (transaction.metadata as Prisma.InputJsonValue | null) ?? ({
        providerStatus,
        failedAt: new Date().toISOString(),
      } as unknown as Prisma.InputJsonValue),
    },
  })
  if (claimed.count === 0) {
    return false
  }
  await logAudit({
    organizationId: transaction.organizationId,
    userId: transaction.userId,
    action: "PAYMENT_FAILED",
    entityType: "PaymentTransaction",
    entityId: transaction.id,
    details: {
      reference: transaction.reference,
      purpose: transaction.purpose,
      providerStatus,
      provider: "SASPAY",
    },
  })
  return true
}
