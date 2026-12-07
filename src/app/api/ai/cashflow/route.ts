import { NextResponse, type NextRequest } from "next/server"
import { z } from "zod"
import { prisma } from "@/lib/prisma"
import { authorizeRequest } from "@/lib/security/rbac"
import { RATE_LIMITS, buildRateLimitKey, checkRateLimit } from "@/lib/security/rate-limit"
import { getClientIp, AUDIT_ACTIONS, logAudit } from "@/lib/security/audit"
import { groqChat, isGroqConfigured, GROQ_MODELS, GroqError } from "@/lib/ai/groq"
import { generateInvoiceReminder } from "@/lib/ai/engine"
import { formatCurrency } from "@/lib/format"

/**
 * ===========================================================================
 * OVYXORA — Service CashFlow AI sur Groq (/api/ai/cashflow)
 * ---------------------------------------------------------------------------
 * 1. OVERDUE_SCAN  : détection des factures en retard (OVERDUE) avec
 *    synthèse prévisionnelle de trésorerie 30 / 60 / 90 jours.
 * 2. REMINDER_DRAFT: e-mail de relance personnalisé prêt à envoyer via Gmail
 *    (ton courtois ou ferme), rédigé par Groq — repli sur le moteur
 *    déterministe embarqué sans clé API.
 *
 * RBAC : membre actif, module CASHFLOW_AI activé, permission finance_read
 * (Finance / Comptable / Commercial / Admin / Owner).
 * ===========================================================================
 */

export const runtime = "nodejs"

const cashflowAiSchema = z.discriminatedUnion("operation", [
  z.object({
    operation: z.literal("OVERDUE_SCAN"),
    organizationId: z.string().min(1),
  }),
  z.object({
    operation: z.literal("REMINDER_DRAFT"),
    organizationId: z.string().min(1),
    invoiceId: z.string().min(1, "Sélectionnez la facture à relancer."),
    tone: z.enum(["courtois", "ferme"]).default("courtois"),
  }),
])

/** Tranche de trésorerie agrégée sur une fenêtre de jours. */
interface ForecastSlice {
  horizon: "30" | "60" | "90"
  expectedIn: number
  plannedOut: number
  net: number
}

async function computeForecast(organizationId: string, currency: string): Promise<ForecastSlice[]> {
  const now = new Date()
  const horizons: Array<{ horizon: "30" | "60" | "90"; days: number }> = [
    { horizon: "30", days: 30 },
    { horizon: "60", days: 60 },
    { horizon: "90", days: 90 },
  ]

  const slices: ForecastSlice[] = []
  for (const { horizon, days } of horizons) {
    const until = new Date(now.getTime() + days * 24 * 3600 * 1000)
    const [expected, planned] = await Promise.all([
      prisma.invoice.aggregate({
        where: { organizationId, status: { in: ["SENT", "OVERDUE"] }, type: "INVOICE", dueDate: { lte: until, gte: now } },
        _sum: { total: true },
      }),
      prisma.expense.aggregate({
        where: { organizationId, date: { lte: until, gte: now } },
        _sum: { amount: true },
      }),
    ])
    const expectedIn = expected._sum?.total ?? 0
    const plannedOut = planned._sum?.amount ?? 0
    slices.push({ horizon, expectedIn, plannedOut, net: expectedIn - plannedOut })
  }
  void currency
  return slices
}

export async function POST(request: NextRequest) {
  const rate = checkRateLimit(buildRateLimitKey("ai-cashflow", [getClientIp(request)]), RATE_LIMITS.AI_CALLS)
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Trop de demandes IA. Réessayez dans quelques minutes." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds ?? 60) } }
    )
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: "Corps de requête JSON invalide." }, { status: 400 })
  }
  const parsed = cashflowAiSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Requête CashFlow AI invalide." },
      { status: 400 }
    )
  }
  const input = parsed.data

  // RBAC : module CASHFLOW_AI + permission finance_read.
  const auth = await authorizeRequest(request, {
    orgId: input.organizationId,
    permission: "finance_read",
    module: "CASHFLOW_AI",
  })
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  // ------------------------------------------------------- OVERDUE_SCAN
  if (input.operation === "OVERDUE_SCAN") {
    const now = new Date()
    const [overdue, forecast] = await Promise.all([
      prisma.invoice.findMany({
        where: { organizationId: auth.organization.id, status: "OVERDUE", type: "INVOICE" },
        select: {
          id: true,
          number: true,
          total: true,
          currency: true,
          dueDate: true,
          customer: { select: { name: true, email: true } },
        },
        orderBy: { dueDate: "asc" },
        take: 25,
      }),
      computeForecast(auth.organization.id, auth.organization.currency),
    ])

    const overdueTotal = overdue.reduce((sum, invoice) => sum + invoice.total, 0)
    const daysLate = (dueDate: Date | null): number =>
      dueDate ? Math.max(0, Math.floor((now.getTime() - new Date(dueDate).getTime()) / (24 * 3600 * 1000))) : 0

    let aiSynthesis: string | null = null
    if (isGroqConfigured() && (overdue.length > 0 || forecast.some((slice) => slice.net < 0))) {
      try {
        aiSynthesis = await groqChat(
          [
            {
              role: "system",
              content:
                "Tu es le conseiller trésorerie d'OVYXORA CashFlow AI. Rédige une synthèse de 4 à 6 phrases, " +
                "factuelle et orientée action (relances à prioriser, décaissements à surveiller), en français, sans markdown.",
            },
            {
              role: "user",
              content: [
                `Organisation : ${auth.organization.name}. Devise : ${auth.organization.currency}.`,
                `Factures en retard : ${overdue.length} pour un total de ${formatCurrency(overdueTotal, auth.organization.currency)}.`,
                ...overdue.slice(0, 10).map(
                  (invoice) => {
                    const invoiceDaysLate = daysLate(invoice.dueDate)
                    return `- ${invoice.number} : ${formatCurrency(invoice.total, invoice.currency)} — ${invoice.customer.name}, en retard de ${invoiceDaysLate} jour(s) (échéance ${invoice.dueDate ? new Date(invoice.dueDate).toLocaleDateString("fr-FR") : "—"})`
                  }
                ),
                "Prévisionnel :",
                ...forecast.map(
                  (slice) =>
                    `- ${slice.horizon} jours : encaissements attendus ${formatCurrency(slice.expectedIn, auth.organization.currency)}, décaissements prévus ${formatCurrency(slice.plannedOut, auth.organization.currency)}, solde net ${formatCurrency(slice.net, auth.organization.currency)}.`
                ),
              ].join("\n"),
            },
          ],
          { model: GROQ_MODELS.primary, temperature: 0.3, maxTokens: 700 }
        )
      } catch (error) {
        console.error("[OVYXORA CASHFLOW AI] Synthèse Groq indisponible :", error instanceof GroqError ? error.code : error)
        aiSynthesis = null
      }
    }

    await logAudit({
      organizationId: auth.organization.id,
      userId: auth.user.id,
      action: "AI_OVERDUE_SCAN",
      entityType: "Invoice",
      details: { overdueCount: overdue.length, overdueTotal, engine: aiSynthesis ? "groq" : "data-only" },
      ipAddress: getClientIp(request),
    })

    return NextResponse.json({
      ok: true,
      overdue: overdue.map((invoice) => ({
        id: invoice.id,
        number: invoice.number,
        customerName: invoice.customer.name,
        customerEmail: invoice.customer.email,
        amount: invoice.total,
        amountLabel: formatCurrency(invoice.total, invoice.currency),
        dueDate: invoice.dueDate,
        daysLate: daysLate(invoice.dueDate),
      })),
      overdueTotal,
      overdueTotalLabel: formatCurrency(overdueTotal, auth.organization.currency),
      forecast: forecast.map((slice) => ({
        horizonDays: Number(slice.horizon),
        expectedInLabel: formatCurrency(slice.expectedIn, auth.organization.currency),
        plannedOutLabel: formatCurrency(slice.plannedOut, auth.organization.currency),
        netLabel: formatCurrency(slice.net, auth.organization.currency),
      })),
      aiSynthesis,
      engine: aiSynthesis ? "groq" : "data",
    })
  }

  // ------------------------------------------------------ REMINDER_DRAFT
  const invoice = await prisma.invoice.findFirst({
    where: { id: input.invoiceId, organizationId: auth.organization.id },
    select: {
      id: true,
      number: true,
      total: true,
      currency: true,
      dueDate: true,
      status: true,
      customer: { select: { name: true, email: true } },
    },
  })
  if (!invoice) {
    return NextResponse.json({ error: "Facture introuvable dans votre organisation." }, { status: 404 })
  }

  const daysLate = invoice.dueDate
    ? Math.max(0, Math.floor((Date.now() - new Date(invoice.dueDate).getTime()) / (24 * 3600 * 1000)))
    : 0
  const amountLabel = formatCurrency(invoice.total, invoice.currency)
  const dueDateLabel = invoice.dueDate ? new Date(invoice.dueDate).toLocaleDateString("fr-FR") : "non précisée"

  try {
    if (isGroqConfigured()) {
      const draft = await groqChat(
        [
          {
            role: "system",
            content:
              "Tu es l'assistant recouvrement d'OVYXORA CashFlow AI. Rédige un e-mail de relance de facture, " +
              "personnalisé, professionnel et concis (140 à 220 mots). Format attendu STRICT : " +
              "première ligne « Objet : <objet de l'e-mail> », ligne vide, puis le corps de l'e-mail signé " +
              "« L'équipe <nom de l'organisation> ». Ton : courtois (rappel amiable) ou ferme (mise en demeure " +
              "légère avec délai de 5 jours ouvrés). Jamais de markdown, jamais de menaces hors cadre légal.",
          },
          {
            role: "user",
            content: [
              `Organisation émettrice : ${auth.organization.name}`,
              `Client : ${invoice.customer.name}`,
              `Facture : ${invoice.number}`,
              `Montant : ${amountLabel}`,
              `Échéance : ${dueDateLabel} — retard : ${daysLate} jour(s)`,
              `Statut actuel : ${invoice.status}`,
              `Ton demandé : ${input.tone}`,
            ].join("\n"),
          },
        ],
        { model: GROQ_MODELS.primary, temperature: 0.4, maxTokens: 700 }
      )

      const objectMatch = draft.match(/objet\s*:\s*(.+)/i)
      const subject = (objectMatch?.[1] ?? `Relance — Facture ${invoice.number} (${amountLabel})`).trim().slice(0, 190)
      const bodyStart = objectMatch ? draft.indexOf("\n", objectMatch.index ?? 0) : -1
      const body = (bodyStart > 0 ? draft.slice(bodyStart) : draft).trim()

      await logAudit({
        organizationId: auth.organization.id,
        userId: auth.user.id,
        action: AUDIT_ACTIONS.AI_REMINDER_DRAFTED,
        entityType: "Invoice",
        entityId: invoice.id,
        details: { tone: input.tone, engine: "groq", daysLate },
        ipAddress: getClientIp(request),
      })

      return NextResponse.json({ ok: true, engine: "groq", subject, body, daysLate, amountLabel })
    }

    // Moteur déterministe embarqué.
    const builtin = generateInvoiceReminder({
      orgName: auth.organization.name,
      customerName: invoice.customer.name,
      invoiceNumber: invoice.number,
      amountLabel,
      dueDateLabel,
      daysLate,
      tone: input.tone,
    })
    return NextResponse.json({ ok: true, engine: "builtin", ...builtin, daysLate, amountLabel })
  } catch (error) {
    console.error("[OVYXORA CASHFLOW AI] Repli relance :", error instanceof GroqError ? error.code : error)
    const builtin = generateInvoiceReminder({
      orgName: auth.organization.name,
      customerName: invoice.customer.name,
      invoiceNumber: invoice.number,
      amountLabel,
      dueDateLabel,
      daysLate,
      tone: input.tone,
    })
    return NextResponse.json({ ok: true, engine: "builtin-fallback", ...builtin, daysLate, amountLabel })
  }
}
