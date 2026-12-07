import { NextResponse, type NextRequest } from "next/server"
import { prisma } from "@/lib/prisma"
import { getSessionUser } from "@/lib/security/auth"
import { authorizeRequest } from "@/lib/security/rbac"
import { hasPermission, isMemberRole } from "@/lib/rbac-core"
import { paymentInitializeSchema } from "@/lib/validations"
import { RATE_LIMITS, buildRateLimitKey, checkRateLimit } from "@/lib/security/rate-limit"
import { getClientIp, logAudit } from "@/lib/security/audit"
import {
  initializeSaspayPayment,
  generatePaymentReference,
  isSaspayConfigured,
  SaspayError,
} from "@/lib/payments/saspay"
import {
  resolvePlanPrice,
  resolveModulePrice,
  isOvyxoraCurrency,
  type BillingPeriod,
  type OvyxoraCurrency,
} from "@/lib/payments/pricing"
import { verifyInvoiceToken } from "@/lib/invoice-token"

/**
 * ===========================================================================
 * OVYXORA — Flux 1 & 2 : initialisation d'un paiement SasPay
 * ---------------------------------------------------------------------------
 * Point d'entrée unique des quatre intentions de paiement :
 *   - SUBSCRIPTION      : abonnement Business Pro (/pricing) — plan PRO.
 *   - MODULE_ACTIVATION : activation d'un module (Modules & Productivité).
 *   - INVOICE_PAYMENT   : règlement d'une facture CashFlow AI (session OU
 *                         lien public tokenisé — clients finaux sans compte).
 *   - BOOKING_PAYMENT   : règlement d'une réservation BooklyPro.
 *
 * SÉCURITÉ CRITIQUE : le montant est TOUJOURS recalculé côté serveur
 * (grille src/lib/payments/pricing.ts ou entité en base) — jamais lu depuis
 * la requête. Une PaymentTransaction PENDING est créée AVANT l'appel SasPay,
 * ce qui rend tout le flux traçable et réconciliable via le webhook signé.
 * ===========================================================================
 */

export const runtime = "nodejs"

export function appBaseUrl(): string {
  const raw = process.env.NEXT_PUBLIC_APP_URL ?? process.env.APP_URL ?? "http://localhost:3000"
  return raw.replace(/\/+$/, "")
}

export function saspayWebhookUrl(): string {
  return `${appBaseUrl()}/api/webhooks/saspay`
}

/**
 * Résout l'organisation de facturation par défaut d'un utilisateur authentifié
 * (première adhésion active). Utilisé lorsque le paiement d'abonnement part
 * d'une page publique (/pricing) sans organizationId explicite.
 */
async function resolveDefaultBillingOrg(userId: string) {
  const membership = await prisma.organizationMember.findFirst({
    where: { userId, isActive: true },
    include: { organization: true },
    orderBy: { joinedAt: "asc" },
  })
  return membership?.organization ?? null
}

/** URL de retour navigateur après le checkout SasPay (route callback interne). */
function returnUrlFor(
  purpose: string,
  reference: string,
  context: { invoiceId?: string; invoiceToken?: string; organizationId?: string }
): string {
  const params = new URLSearchParams({ reference })
  switch (purpose) {
    case "SUBSCRIPTION":
    case "MODULE_ACTIVATION":
      return `${appBaseUrl()}/business/settings?${params.toString()}`
    case "INVOICE_PAYMENT": {
      if (context.invoiceId) {
        if (context.invoiceToken) {
          params.set("token", context.invoiceToken)
        }
        return `${appBaseUrl()}/facture/${context.invoiceId}?${params.toString()}`
      }
      return `${appBaseUrl()}/business/cashflow?${params.toString()}`
    }
    default:
      return `${appBaseUrl()}/business/bookly?${params.toString()}`
  }
}

export async function POST(request: NextRequest) {
  // --- Rate limiting (anti-abus du endpoint transactionnel) -----------------
  const user = await getSessionUser(request)
  const rateKey = buildRateLimitKey("saspay-init", [user?.id ?? getClientIp(request)])
  const rate = checkRateLimit(rateKey, RATE_LIMITS.SENSITIVE_API)
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Trop de tentatives de paiement. Réessayez dans quelques instants." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds ?? 60) } }
    )
  }

  // --- SasPay doit être configuré ------------------------------------------
  if (!isSaspayConfigured()) {
    return NextResponse.json(
      { error: "Le service de paiement SasPay n'est pas encore configuré sur la plateforme." },
      { status: 503 }
    )
  }

  // --- Validation stricte Zod ----------------------------------------------
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: "Corps de requête JSON invalide." }, { status: 400 })
  }
  const parsed = paymentInitializeSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Requête de paiement invalide." },
      { status: 400 }
    )
  }
  const input = parsed.data
  const billingPeriod: BillingPeriod = input.billingPeriod

  // ======================================================================
  // Flux 1 — Abonnements & activation de modules (OVYXORA BUSINESS)
  // ======================================================================
  if (input.purpose === "SUBSCRIPTION" || input.purpose === "MODULE_ACTIVATION") {
    // Abonnement lancé depuis /pricing : l'organisation est résolue côté serveur.
    let organizationId = input.organizationId ?? null
    if (!organizationId && input.purpose === "SUBSCRIPTION") {
      if (!user) {
        return NextResponse.json(
          { error: "Connectez-vous à votre espace Business pour souscrire, puis réessayez." },
          { status: 401 }
        )
      }
      const defaultOrg = await resolveDefaultBillingOrg(user.id)
      if (!defaultOrg) {
        return NextResponse.json(
          { error: "Aucune organisation active sur votre compte : terminez d'abord l'onboarding." },
          { status: 403 }
        )
      }
      organizationId = defaultOrg.id
    }
    if (!organizationId) {
      return NextResponse.json({ error: "Organisation requise." }, { status: 400 })
    }

    // RBAC : la facturation d'abonnement est réservée au OWNER (manage_billing).
    const auth = await authorizeRequest(request, {
      orgId: organizationId,
      permission: "manage_billing",
    })
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status })
    }

    const currency: OvyxoraCurrency = isOvyxoraCurrency(input.currency)
      ? input.currency
      : (auth.organization.currency as OvyxoraCurrency)

    let price
    if (input.purpose === "SUBSCRIPTION") {
      price = resolvePlanPrice(input.plan ?? "PRO", billingPeriod, currency)
      if (!price) {
        return NextResponse.json(
          { error: "La formule Entreprise est sur-mesure : contactez l'équipe OVYXORA via /contact." },
          { status: 422 }
        )
      }
    } else {
      if (!input.module) {
        return NextResponse.json({ error: "Module à activer requis." }, { status: 400 })
      }
      price = resolveModulePrice(input.module, billingPeriod, currency)
      if (!price) {
        return NextResponse.json({ error: "Module inconnu." }, { status: 400 })
      }
    }

    const reference = generatePaymentReference()
    const transaction = await prisma.paymentTransaction.create({
      data: {
        reference,
        provider: "SASPAY",
        purpose: input.purpose,
        amount: price.amount,
        currency: price.currency,
        status: "PENDING",
        userId: auth.user.id,
        organizationId: auth.organization.id,
        metadata: {
          plan: input.plan ?? null,
          module: input.module ?? null,
          billingPeriod,
          description: price.label,
          requestedCurrency: currency,
        },
      },
    })

    try {
      const checkout = await initializeSaspayPayment({
        reference,
        amount: price.amount,
        currency: price.currency,
        description: price.label,
        customer: {
          name: auth.user.name,
          email: auth.user.email,
          phone: auth.user.phone,
        },
        returnUrl: returnUrlFor(input.purpose, reference, {
          organizationId: auth.organization.id,
        }),
        webhookUrl: saspayWebhookUrl(),
        metadata: {
          transactionId: transaction.id,
          organizationId: auth.organization.id,
          organizationName: auth.organization.name,
          purpose: input.purpose,
        },
      })

      await logAudit({
        organizationId: auth.organization.id,
        userId: auth.user.id,
        action: "PAYMENT_INITIALIZED",
        entityType: "PaymentTransaction",
        entityId: transaction.id,
        details: {
          reference,
          purpose: input.purpose,
          amount: price.amount,
          currency: price.currency,
          plan: input.plan ?? null,
          module: input.module ?? null,
        },
        ipAddress: getClientIp(request),
      })

      return NextResponse.json({ ok: true, reference, checkoutUrl: checkout.checkoutUrl }, { status: 201 })
    } catch (error) {
      // SasPay injoignable : la transaction PENDING reste traçable, on la bascule FAILED.
      await prisma.paymentTransaction.update({
        where: { id: transaction.id },
        data: {
          status: "FAILED",
          metadata: { error: error instanceof Error ? error.message : "unknown" },
        },
      })
      const message =
        error instanceof SaspayError
          ? error.message
          : "Le paiement SasPay n'a pas pu être initialisé. Réessayez dans quelques instants."
      return NextResponse.json({ error: message }, { status: 502 })
    }
  }

  // ======================================================================
  // Flux 2 — Règlement des factures & réservations (OVYXORA CONNECT)
  // ======================================================================

  // ------------------------------------------------------------- Factures
  if (input.purpose === "INVOICE_PAYMENT") {
    const invoice = await prisma.invoice.findUnique({
      where: { id: input.invoiceId ?? "" },
      select: {
        id: true,
        number: true,
        type: true,
        status: true,
        total: true,
        currency: true,
        organizationId: true,
        organization: { select: { name: true, slug: true } },
        customer: { select: { name: true, email: true, phone: true } },
      },
    })
    if (!invoice) {
      return NextResponse.json({ error: "Facture introuvable." }, { status: 404 })
    }
    if (invoice.type !== "INVOICE") {
      return NextResponse.json(
        { error: "Seules les factures sont réglables en ligne — les devis doivent d'abord être acceptés." },
        { status: 422 }
      )
    }
    if (invoice.status === "PAID" || invoice.status === "CANCELLED") {
      return NextResponse.json({ error: "Cette facture est déjà réglée ou annulée." }, { status: 409 })
    }

    // Autorisation : membre de l'organisation OU porteur du lien tokenisé public.
    let payerEmail: string | null = null
    let payerName: string | null = null
    let payerPhone: string | null = null
    let payerUserId: string | null = null
    if (user) {
      const membership = await prisma.organizationMember.findUnique({
        where: { userId_organizationId: { userId: user.id, organizationId: invoice.organizationId } },
        select: { role: true, isActive: true },
      })
      const isMember =
        membership?.isActive === true && isMemberRole(membership.role) && hasPermission(membership.role, "finance_read")
      const isOrgCustomer = await prisma.customer.findFirst({
        where: { organizationId: invoice.organizationId, userId: user.id },
        select: { id: true },
      })
      if (!isMember && !isOrgCustomer) {
        return NextResponse.json({ error: "Vous n'êtes pas autorisé à régler cette facture." }, { status: 403 })
      }
      payerUserId = user.id
      payerEmail = user.email
      payerName = user.name
      payerPhone = user.phone
    } else {
      // Client final sans compte : le jeton HMAC du lien e-mail fait foi.
      if (!input.invoiceToken || !verifyInvoiceToken(invoice.id, input.invoiceToken)) {
        return NextResponse.json(
          { error: "Lien de paiement invalide ou expiré. Utilisez le lien reçu par e-mail." },
          { status: 403 }
        )
      }
      payerEmail = invoice.customer.email
      payerName = invoice.customer.name
      payerPhone = invoice.customer.phone
    }

    const reference = generatePaymentReference()
    const transaction = await prisma.paymentTransaction.create({
      data: {
        reference,
        provider: "SASPAY",
        purpose: "INVOICE_PAYMENT",
        amount: invoice.total,
        currency: invoice.currency,
        status: "PENDING",
        userId: payerUserId,
        organizationId: invoice.organizationId,
        invoiceId: invoice.id,
        metadata: { invoiceNumber: invoice.number, description: `Facture ${invoice.number}` },
      },
    })

    try {
      const checkout = await initializeSaspayPayment({
        reference,
        amount: invoice.total,
        currency: invoice.currency as OvyxoraCurrency,
        description: `Facture ${invoice.number} — ${invoice.organization.name}`,
        customer: { name: payerName, email: payerEmail, phone: payerPhone },
        returnUrl: returnUrlFor("INVOICE_PAYMENT", reference, {
          invoiceId: invoice.id,
          invoiceToken: input.invoiceToken,
        }),
        webhookUrl: saspayWebhookUrl(),
        metadata: {
          transactionId: transaction.id,
          invoiceId: invoice.id,
          invoiceNumber: invoice.number,
          organizationId: invoice.organizationId,
        },
      })

      await logAudit({
        organizationId: invoice.organizationId,
        userId: payerUserId,
        action: "PAYMENT_INITIALIZED",
        entityType: "Invoice",
        entityId: invoice.id,
        details: {
          reference,
          purpose: "INVOICE_PAYMENT",
          amount: invoice.total,
          currency: invoice.currency,
        },
        ipAddress: getClientIp(request),
      })

      return NextResponse.json({ ok: true, reference, checkoutUrl: checkout.checkoutUrl }, { status: 201 })
    } catch (error) {
      await prisma.paymentTransaction.update({
        where: { id: transaction.id },
        data: {
          status: "FAILED",
          metadata: { error: error instanceof Error ? error.message : "unknown" },
        },
      })
      const message =
        error instanceof SaspayError
          ? error.message
          : "Le paiement SasPay n'a pas pu être initialisé. Réessayez dans quelques instants."
      return NextResponse.json({ error: message }, { status: 502 })
    }
  }

  // ---------------------------------------------------------- Réservations
  if (input.purpose === "BOOKING_PAYMENT") {
    const booking = await prisma.booking.findUnique({
      where: { id: input.bookingId ?? "" },
      select: {
        id: true,
        status: true,
        clientId: true,
        organizationId: true,
        service: { select: { title: true, price: true, currency: true } },
        client: { select: { name: true, email: true, phone: true } },
        organization: { select: { name: true } },
      },
    })
    if (!booking) {
      return NextResponse.json({ error: "Réservation introuvable." }, { status: 404 })
    }
    if (booking.status === "CANCELLED" || booking.status === "COMPLETED") {
      return NextResponse.json({ error: "Cette réservation ne peut plus être réglée." }, { status: 409 })
    }
    if (booking.service.price <= 0) {
      return NextResponse.json(
        { error: "Cette prestation est gratuite — aucun paiement requis." },
        { status: 422 }
      )
    }

    // Autorisation : client propriétaire de la réservation, membre planification,
    // ou client Connect sans session prouvant l'e-mail utilisé à la réservation.
    let payerUserId: string | null = null
    if (user) {
      const isOwnerClient = booking.clientId === user.id
      const membership = await prisma.organizationMember.findUnique({
        where: { userId_organizationId: { userId: user.id, organizationId: booking.organizationId } },
        select: { role: true, isActive: true },
      })
      const canManage =
        membership?.isActive === true &&
        isMemberRole(membership.role) &&
        hasPermission(membership.role, "booking_manage_all")
      if (!isOwnerClient && !canManage) {
        return NextResponse.json(
          { error: "Vous n'êtes pas autorisé à régler cette réservation." },
          { status: 403 }
        )
      }
      payerUserId = user.id
    } else {
      if (!input.clientEmail || input.clientEmail !== booking.client.email?.toLowerCase()) {
        return NextResponse.json(
          { error: "Confirmez l'adresse e-mail utilisée lors de la réservation pour payer." },
          { status: 403 }
        )
      }
    }

    const reference = generatePaymentReference()
    const transaction = await prisma.paymentTransaction.create({
      data: {
        reference,
        provider: "SASPAY",
        purpose: "BOOKING_PAYMENT",
        amount: booking.service.price,
        currency: booking.service.currency,
        status: "PENDING",
        userId: payerUserId,
        organizationId: booking.organizationId,
        bookingId: booking.id,
        metadata: {
          serviceTitle: booking.service.title,
          description: `Réservation ${booking.service.title}`,
        },
      },
    })

    try {
      const checkout = await initializeSaspayPayment({
        reference,
        amount: booking.service.price,
        currency: booking.service.currency as OvyxoraCurrency,
        description: `Réservation ${booking.service.title} — ${booking.organization.name}`,
        customer: {
          name: booking.client.name,
          email: booking.client.email,
          phone: booking.client.phone,
        },
        returnUrl: returnUrlFor("BOOKING_PAYMENT", reference, {}),
        webhookUrl: saspayWebhookUrl(),
        metadata: {
          transactionId: transaction.id,
          bookingId: booking.id,
          organizationId: booking.organizationId,
        },
      })

      await logAudit({
        organizationId: booking.organizationId,
        userId: payerUserId,
        action: "PAYMENT_INITIALIZED",
        entityType: "Booking",
        entityId: booking.id,
        details: {
          reference,
          purpose: "BOOKING_PAYMENT",
          amount: booking.service.price,
          currency: booking.service.currency,
        },
        ipAddress: getClientIp(request),
      })

      return NextResponse.json({ ok: true, reference, checkoutUrl: checkout.checkoutUrl }, { status: 201 })
    } catch (error) {
      await prisma.paymentTransaction.update({
        where: { id: transaction.id },
        data: {
          status: "FAILED",
          metadata: { error: error instanceof Error ? error.message : "unknown" },
        },
      })
      const message =
        error instanceof SaspayError
          ? error.message
          : "Le paiement SasPay n'a pas pu être initialisé. Réessayez dans quelques instants."
      return NextResponse.json({ error: message }, { status: 502 })
    }
  }

  return NextResponse.json({ error: "Intention de paiement inconnue." }, { status: 400 })
}
