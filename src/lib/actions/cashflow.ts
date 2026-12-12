"use server"

import { revalidatePath } from "next/cache"
import { prisma } from "@/lib/prisma"
import { authorizeAction, getAppUrl } from "@/lib/session"
import {
  hasPermission,
  hasGranularPermissionFor,
  parseCustomRolePermissions,
} from "@/lib/rbac-core"
import { AUDIT_ACTIONS, logAudit } from "@/lib/security/audit"
import { canApproveExpense } from "@/lib/security/rbac"
import { dispatchAutomationTrigger } from "@/lib/ai/automations"
import {
  customerSchema,
  invoiceSchema,
  invoiceStatusSchema,
  paymentSchema,
  expenseSchema,
  reminderPreviewSchema,
  reminderSendSchema,
  expenseDecisionSchema,
  quoteConvertSchema,
  creditNoteSchema,
  partialPaymentSchema,
} from "@/lib/validations"
import { formatSequentialNumber, formatCurrency, formatDate } from "@/lib/format"
import { generateInvoiceReminder } from "@/lib/ai/engine"
import { sendInvoiceEmail, deliverReminderEmail } from "@/lib/mail"
import { signInvoiceToken } from "@/lib/invoice-token"
import type { CashFlowActionState } from "@/lib/actions/types"

/**
 * ===========================================================================
 * OVYXORA — Server Actions CashFlow AI (LOT 5 + Étape 4)
 * ---------------------------------------------------------------------------
 * CRM clients, devis et factures multi-devises avec numérotation séquentielle
 * (DEV-/FAC-), envoi au client avec lien de document sécurisé, encaissements,
 * dépenses, relances IA (courtois / ferme) avec envoi Nodemailer.
 * Permissions : ventes (sales_write) pour devis/clients, finance
 * (finance_write) pour facturation et relances, comptabilité (accounting_write)
 * pour dépenses et encaissements.
 * Étape 4 (incréments) : circuit de validation des dépenses (soumission puis
 * décision avec permission granulaire « expenses:approve » et interdiction
 * stricte d'auto-validation), conversion devis → facture, émission d'avoirs
 * (AVO-) rattachés à la facture d'origine et encaissements partiels tracés
 * dans PaymentRecord (caissier, mode, référence, reçu).
 * ===========================================================================
 */

const DAY_MS = 24 * 3600 * 1000

function firstZodError(error: { issues: Array<{ message: string }> }): string {
  return error.issues[0]?.message ?? "Les informations transmises sont incomplètes."
}

function parseItemsField(raw: FormDataEntryValue | null): unknown {
  try {
    return JSON.parse(raw?.toString() ?? "[]")
  } catch {
    return []
  }
}

/**
 * Crée un document numéroté séquentiellement (DEV-/FAC-/AVO-) avec reprise
 * sur collision de la contrainte unique (helper interne partagé Étape 4).
 */
async function createNumberedDocument(input: {
  organizationId: string
  customerId: string
  prefix: string
  type: string
  status: string
  items: string
  subtotal: number
  taxTotal: number
  discount: number
  total: number
  currency: string
  dueDate: Date | null
  notes: string | null
  parentInvoiceId?: string
}) {
  const year = new Date().getFullYear()
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const existing = await prisma.invoice.count({
      where: { organizationId: input.organizationId, number: { startsWith: `${input.prefix}-${year}-` } },
    })
    const number = formatSequentialNumber(input.prefix as "DEV" | "FAC" | "AVO", year, existing + 1 + attempt)
    try {
      return await prisma.invoice.create({
        data: {
          organizationId: input.organizationId,
          customerId: input.customerId,
          number,
          type: input.type,
          status: input.status,
          items: input.items,
          subtotal: input.subtotal,
          taxTotal: input.taxTotal,
          discount: input.discount,
          total: input.total,
          currency: input.currency,
          dueDate: input.dueDate,
          notes: input.notes,
          ...(input.parentInvoiceId ? { parentInvoiceId: input.parentInvoiceId } : {}),
        },
      })
    } catch (error) {
      const code = (error as { code?: string })?.code
      if (code !== "P2002") {
        throw error
      }
    }
  }
  return null
}

/**
 * Habilitation « expenses:approve » (Étape 4) : construit le contexte RBAC
 * granulaire du membre (rôle natif + CustomRole éventuel) et exige la
 * permission de validation des dépenses.
 */
async function requireExpenseApprover(organizationId: string) {
  const auth = await authorizeAction(organizationId, { module: "CASHFLOW_AI" })
  if (!auth.ok) {
    return auth
  }
  const membership = await prisma.organizationMember.findUnique({
    where: { userId_organizationId: { userId: auth.user.id, organizationId } },
    include: { customRole: { select: { permissions: true } } },
  })
  const allowed = hasGranularPermissionFor(
    {
      role: auth.role,
      customPermissions: membership?.customRole
        ? parseCustomRolePermissions(membership.customRole.permissions)
        : null,
    },
    "expenses:approve"
  )
  if (!allowed) {
    return {
      ok: false as const,
      error: "Action refusée : seul un profil habilité à valider les dépenses (RBAC granulaire) peut décider de leur approbation.",
    }
  }
  return { ok: true as const, user: auth.user, role: auth.role, organization: auth.organization }
}

// ---------------------------------------------------------------------------
// 1. Création d'un client (CRM)
// ---------------------------------------------------------------------------

export async function createCustomerAction(
  _prevState: CashFlowActionState,
  formData: FormData
): Promise<CashFlowActionState> {
  const parsed = customerSchema.safeParse({
    organizationId: formData.get("organizationId"),
    name: formData.get("name"),
    email: formData.get("email") ?? "",
    phone: formData.get("phone") ?? "",
    companyName: formData.get("companyName") ?? "",
    address: formData.get("address") ?? "",
    isProspect: formData.get("isProspect") === "true",
  })
  if (!parsed.success) {
    return { error: firstZodError(parsed.error) }
  }

  const auth = await authorizeAction(parsed.data.organizationId, {
    module: "CASHFLOW_AI",
    permission: ["sales_write", "finance_write"],
  })
  if (!auth.ok) {
    return { error: auth.error }
  }

  const customer = await prisma.customer.create({
    data: {
      organizationId: auth.organization.id,
      name: parsed.data.name,
      email: parsed.data.email && parsed.data.email.length > 0 ? parsed.data.email : null,
      phone: parsed.data.phone && parsed.data.phone.length > 0 ? parsed.data.phone : null,
      companyName:
        parsed.data.companyName && parsed.data.companyName.length > 0 ? parsed.data.companyName : null,
      address: parsed.data.address && parsed.data.address.length > 0 ? parsed.data.address : null,
      isProspect: parsed.data.isProspect,
    },
  })

  await logAudit({
    userId: auth.user.id,
    organizationId: auth.organization.id,
    action: AUDIT_ACTIONS.CUSTOMER_CREATED,
    entityType: "Customer",
    entityId: customer.id,
    details: { name: parsed.data.name, isProspect: parsed.data.isProspect },
  })

  revalidatePath("/business/cashflow")

  return { success: `Client « ${parsed.data.name} » ajouté au CRM.` }
}

// ---------------------------------------------------------------------------
// 2. Création d'un devis ou d'une facture (numérotation séquentielle)
// ---------------------------------------------------------------------------

export async function createInvoiceAction(
  _prevState: CashFlowActionState,
  formData: FormData
): Promise<CashFlowActionState> {
  const parsed = invoiceSchema.safeParse({
    organizationId: formData.get("organizationId"),
    customerId: formData.get("customerId"),
    type: formData.get("type"),
    items: parseItemsField(formData.get("items")),
    discount: formData.get("discount") === "" ? 0 : formData.get("discount"),
    dueDate: formData.get("dueDate") ?? "",
    notes: formData.get("notes") ?? "",
    status: formData.get("status") ?? "DRAFT",
  })
  if (!parsed.success) {
    return { error: firstZodError(parsed.error) }
  }

  const auth = await authorizeAction(parsed.data.organizationId, {
    module: "CASHFLOW_AI",
    permission: ["finance_write", "sales_write"],
  })
  if (!auth.ok) {
    return { error: auth.error }
  }

  const customer = await prisma.customer.findUnique({
    where: { id: parsed.data.customerId },
    select: { id: true, name: true, email: true, organizationId: true },
  })
  if (!customer || customer.organizationId !== auth.organization.id) {
    return { error: "Client introuvable dans votre organisation." }
  }

  // Calculs serveur — les montants ne sont jamais acceptés du client.
  const items = parsed.data.items
  const subtotal = items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0)
  const taxTotal = items.reduce(
    (sum, item) => sum + item.quantity * item.unitPrice * (item.taxRate / 100),
    0
  )
  const total = Math.max(subtotal - parsed.data.discount, 0) + taxTotal

  const currency = auth.organization.currency
  const prefix = parsed.data.type === "QUOTE" ? "DEV" : "FAC"
  const year = new Date().getFullYear()

  // Numérotation séquentielle avec reprise sur collision (contrainte unique).
  let created = null
  for (let attempt = 0; attempt < 6 && !created; attempt += 1) {
    const existing = await prisma.invoice.count({
      where: { organizationId: auth.organization.id, number: { startsWith: `${prefix}-${year}-` } },
    })
    const number = formatSequentialNumber(prefix, year, existing + 1 + attempt)
    try {
      created = await prisma.invoice.create({
        data: {
          organizationId: auth.organization.id,
          customerId: customer.id,
          number,
          type: parsed.data.type,
          status: parsed.data.status,
          items: JSON.stringify(items),
          subtotal,
          taxTotal,
          discount: parsed.data.discount,
          total,
          currency,
          dueDate:
            parsed.data.dueDate && parsed.data.dueDate.length > 0 ? new Date(parsed.data.dueDate) : null,
          notes:
            parsed.data.notes && parsed.data.notes.length > 0 ? parsed.data.notes : null,
        },
      })
    } catch (error) {
      const code = (error as { code?: string })?.code
      if (code !== "P2002") {
        console.error("[OVYXORA CASHFLOW] Échec de création du document :", error)
        return { error: "La création du document a échoué. Veuillez réessayer dans quelques instants." }
      }
    }
  }

  if (!created) {
    return { error: "Impossible d'attribuer un numéro de document. Réessayez dans quelques instants." }
  }

  await logAudit({
    userId: auth.user.id,
    organizationId: auth.organization.id,
    action: parsed.data.status === "SENT" ? AUDIT_ACTIONS.INVOICE_SENT : AUDIT_ACTIONS.INVOICE_CREATED,
    entityType: "Invoice",
    entityId: created.id,
    details: { number: created.number, type: created.type, total, currency },
  })

  // Envoi immédiat si demandé et e-mail disponible.
  if (parsed.data.status === "SENT") {
    if (customer.email) {
      const appUrl = await getAppUrl()
      const documentUrl = `${appUrl}/facture/${created.id}?token=${signInvoiceToken(created.id)}`
      const delivery = await sendInvoiceEmail(
        customer.email,
        customer.name,
        auth.organization.name,
        created.number,
        total,
        currency,
        documentUrl
      )
      await logAudit({
        userId: auth.user.id,
        organizationId: auth.organization.id,
        action: AUDIT_ACTIONS.INVOICE_SENT,
        entityType: "Invoice",
        entityId: created.id,
        details: { number: created.number, mailStatus: delivery.status },
      })
    }
  }

  revalidatePath("/business/cashflow")
  revalidatePath("/business/dashboard")

  return {
    success: `${parsed.data.type === "QUOTE" ? "Devis" : "Facture"} ${created.number} créé(e) : ${formatCurrency(total, currency)}.`,
  }
}

// ---------------------------------------------------------------------------
// 3. Changement de statut d'un document
// ---------------------------------------------------------------------------

export async function updateInvoiceStatusAction(
  _prevState: CashFlowActionState,
  formData: FormData
): Promise<CashFlowActionState> {
  const parsed = invoiceStatusSchema.safeParse({
    organizationId: formData.get("organizationId"),
    invoiceId: formData.get("invoiceId"),
    status: formData.get("status"),
  })
  if (!parsed.success) {
    return { error: firstZodError(parsed.error) }
  }

  const auth = await authorizeAction(parsed.data.organizationId, {
    module: "CASHFLOW_AI",
    permission: "finance_write",
  })
  if (!auth.ok) {
    return { error: auth.error }
  }

  const invoice = await prisma.invoice.findUnique({
    where: { id: parsed.data.invoiceId },
    select: {
      id: true,
      number: true,
      status: true,
      organizationId: true,
      type: true,
      total: true,
      currency: true,
      dueDate: true,
      customer: { select: { name: true } },
    },
  })
  if (!invoice || invoice.organizationId !== auth.organization.id) {
    return { error: "Document introuvable dans votre organisation." }
  }
  if (invoice.status === parsed.data.status) {
    return { error: "Ce document possède déjà ce statut." }
  }

  await prisma.invoice.update({
    where: { id: invoice.id },
    data: {
      status: parsed.data.status,
      paidAt: parsed.data.status === "PAID" ? new Date() : invoice.status === "PAID" ? null : undefined,
    },
  })

  await logAudit({
    userId: auth.user.id,
    organizationId: auth.organization.id,
    action:
      parsed.data.status === "PAID" ? AUDIT_ACTIONS.INVOICE_PAID : AUDIT_ACTIONS.INVOICE_STATUS_CHANGED,
    entityType: "Invoice",
    entityId: invoice.id,
    details: { number: invoice.number, from: invoice.status, to: parsed.data.status },
  })

  // Automatisations intermodules (Étape 5) : déclencheur « Facture en retard ».
  if (parsed.data.status === "OVERDUE" && invoice.type === "INVOICE") {
    const dueDate = invoice.dueDate ? new Date(invoice.dueDate) : null
    const daysLate = dueDate
      ? Math.max(0, Math.floor((Date.now() - dueDate.getTime()) / (24 * 3600 * 1000)))
      : 0
    await dispatchAutomationTrigger(auth.organization.id, "INVOICE_OVERDUE", {
      invoiceNumber: invoice.number,
      customerName: invoice.customer?.name ?? "Client",
      amount: invoice.total,
      currency: invoice.currency,
      dueDate: dueDate ? dueDate.toLocaleDateString("fr-FR") : "—",
      daysLate,
    })
  }

  revalidatePath("/business/cashflow")
  revalidatePath("/business/dashboard")

  return { success: `Document ${invoice.number} mis à jour.` }
}

// ---------------------------------------------------------------------------
// 4. Envoi d'un document au client (lien sécurisé + e-mail)
// ---------------------------------------------------------------------------

export async function sendInvoiceToCustomerAction(
  _prevState: CashFlowActionState,
  formData: FormData
): Promise<CashFlowActionState> {
  const organizationId = formData.get("organizationId")?.toString() ?? ""
  const invoiceId = formData.get("invoiceId")?.toString() ?? ""
  if (!organizationId || !invoiceId) {
    return { error: "Les informations d'envoi sont incomplètes." }
  }

  const auth = await authorizeAction(organizationId, {
    module: "CASHFLOW_AI",
    permission: ["finance_write", "sales_write"],
  })
  if (!auth.ok) {
    return { error: auth.error }
  }

  const invoice = await prisma.invoice.findUnique({
    where: { id: invoiceId },
    include: { customer: { select: { name: true, email: true } } },
  })
  if (!invoice || invoice.organizationId !== auth.organization.id) {
    return { error: "Document introuvable dans votre organisation." }
  }
  if (!invoice.customer.email) {
    return { error: "Ce client n'a pas d'adresse e-mail : complétez sa fiche CRM avant l'envoi." }
  }

  const appUrl = await getAppUrl()
  const documentUrl = `${appUrl}/facture/${invoice.id}?token=${signInvoiceToken(invoice.id)}`
  const delivery = await sendInvoiceEmail(
    invoice.customer.email,
    invoice.customer.name,
    auth.organization.name,
    invoice.number,
    invoice.total,
    invoice.currency,
    documentUrl
  )

  if (invoice.status === "DRAFT") {
    await prisma.invoice.update({ where: { id: invoice.id }, data: { status: "SENT" } })
  }

  await logAudit({
    userId: auth.user.id,
    organizationId: auth.organization.id,
    action: AUDIT_ACTIONS.INVOICE_SENT,
    entityType: "Invoice",
    entityId: invoice.id,
    details: { number: invoice.number, to: invoice.customer.email, mailStatus: delivery.status },
  })

  revalidatePath("/business/cashflow")

  return {
    success:
      delivery.delivered
        ? `${invoice.number} envoyé(e) à ${invoice.customer.email} avec le lien du document sécurisé.`
        : `Envoi simulé (SMTP non configuré) : le lien sécurisé du document est prêt pour ${invoice.customer.email}.`,
  }
}

// ---------------------------------------------------------------------------
// 5. Encaissement d'une facture
// ---------------------------------------------------------------------------

export async function registerPaymentAction(
  _prevState: CashFlowActionState,
  formData: FormData
): Promise<CashFlowActionState> {
  const parsed = paymentSchema.safeParse({
    organizationId: formData.get("organizationId"),
    invoiceId: formData.get("invoiceId"),
    paymentMethod: formData.get("paymentMethod"),
  })
  if (!parsed.success) {
    return { error: firstZodError(parsed.error) }
  }

  const auth = await authorizeAction(parsed.data.organizationId, {
    module: "CASHFLOW_AI",
    permission: ["accounting_write", "finance_write"],
  })
  if (!auth.ok) {
    return { error: auth.error }
  }

  const invoice = await prisma.invoice.findUnique({
    where: { id: parsed.data.invoiceId },
    include: { customer: { select: { name: true, userId: true } } },
  })
  if (!invoice || invoice.organizationId !== auth.organization.id) {
    return { error: "Document introuvable dans votre organisation." }
  }
  if (invoice.type === "QUOTE") {
    return { error: "Un devis ne peut pas être encaissé : convertissez-le en facture." }
  }
  if (invoice.status === "PAID") {
    return { error: "Cette facture est déjà marquée payée." }
  }

  await prisma.invoice.update({
    where: { id: invoice.id },
    data: {
      status: "PAID",
      paidAt: new Date(),
      paymentMethod: parsed.data.paymentMethod,
    },
  })

  if (invoice.customer.userId) {
    await prisma.notification.create({
      data: {
        userId: invoice.customer.userId,
        organizationId: auth.organization.id,
        title: `Paiement reçu : ${invoice.number}`,
        message: `${auth.organization.name} a enregistré votre paiement de ${formatCurrency(invoice.total, invoice.currency)}. Merci !`,
        type: "SUCCESS",
        actionUrl: "/connect",
      },
    })
  }

  await logAudit({
    userId: auth.user.id,
    organizationId: auth.organization.id,
    action: AUDIT_ACTIONS.INVOICE_PAID,
    entityType: "Invoice",
    entityId: invoice.id,
    details: {
      number: invoice.number,
      amount: invoice.total,
      currency: invoice.currency,
      method: parsed.data.paymentMethod,
    },
  })

  // Automatisations intermodules (Étape 5) : déclencheur « Paiement confirmé ».
  await dispatchAutomationTrigger(auth.organization.id, "PAYMENT_CONFIRMED", {
    invoiceNumber: invoice.number,
    customerName: invoice.customer.name,
    amount: invoice.total,
    currency: invoice.currency,
  })

  revalidatePath("/business/cashflow")
  revalidatePath("/business/dashboard")

  return {
    success: `Encaissement enregistré : ${formatCurrency(invoice.total, invoice.currency)} (${invoice.number}).`,
  }
}

// ---------------------------------------------------------------------------
// 6. Enregistrement d'une dépense
// ---------------------------------------------------------------------------

export async function createExpenseAction(
  _prevState: CashFlowActionState,
  formData: FormData
): Promise<CashFlowActionState> {
  const parsed = expenseSchema.safeParse({
    organizationId: formData.get("organizationId"),
    title: formData.get("title"),
    category: formData.get("category"),
    amount: formData.get("amount"),
    date: formData.get("date"),
    receiptUrl: formData.get("receiptUrl") ?? "",
  })
  if (!parsed.success) {
    return { error: firstZodError(parsed.error) }
  }

  const auth = await authorizeAction(parsed.data.organizationId, {
    module: "CASHFLOW_AI",
    permission: ["accounting_write", "finance_write"],
  })
  if (!auth.ok) {
    return { error: auth.error }
  }

  const expenseDate = new Date(parsed.data.date)
  if (Number.isNaN(expenseDate.getTime())) {
    return { error: "La date de la dépense est invalide." }
  }

  const expense = await prisma.expense.create({
    data: {
      organizationId: auth.organization.id,
      title: parsed.data.title,
      category: parsed.data.category,
      amount: parsed.data.amount,
      currency: auth.organization.currency,
      date: expenseDate,
      receiptUrl:
        parsed.data.receiptUrl && parsed.data.receiptUrl.length > 0 ? parsed.data.receiptUrl : null,
      recordedById: auth.user.id,
    },
  })

  await logAudit({
    userId: auth.user.id,
    organizationId: auth.organization.id,
    action: AUDIT_ACTIONS.EXPENSE_RECORDED,
    entityType: "Expense",
    entityId: expense.id,
    details: { title: parsed.data.title, amount: parsed.data.amount, category: parsed.data.category },
  })

  revalidatePath("/business/cashflow")
  revalidatePath("/business/dashboard")

  return {
    success: `Dépense « ${parsed.data.title} » enregistrée : ${formatCurrency(parsed.data.amount, auth.organization.currency)}.`,
  }
}

// ---------------------------------------------------------------------------
// 7. Brouillon de relance IA (aperçu éditable)
// ---------------------------------------------------------------------------

export async function previewReminderAction(
  _prevState: CashFlowActionState,
  formData: FormData
): Promise<CashFlowActionState> {
  const parsed = reminderPreviewSchema.safeParse({
    organizationId: formData.get("organizationId"),
    invoiceId: formData.get("invoiceId"),
    tone: formData.get("tone") ?? "courtois",
  })
  if (!parsed.success) {
    return { error: firstZodError(parsed.error) }
  }

  const auth = await authorizeAction(parsed.data.organizationId, {
    module: "CASHFLOW_AI",
    permission: "finance_read",
  })
  if (!auth.ok) {
    return { error: auth.error }
  }

  const invoice = await prisma.invoice.findUnique({
    where: { id: parsed.data.invoiceId },
    include: { customer: { select: { name: true, email: true } } },
  })
  if (!invoice || invoice.organizationId !== auth.organization.id) {
    return { error: "Document introuvable dans votre organisation." }
  }
  if (invoice.type === "QUOTE") {
    return { error: "Les relances concernent uniquement les factures." }
  }
  if (invoice.status === "PAID" || invoice.status === "CANCELLED") {
    return { error: "Cette facture ne nécessite pas de relance." }
  }
  if (!invoice.customer.email) {
    return { error: "Ce client n'a pas d'adresse e-mail : complétez sa fiche CRM avant la relance." }
  }

  const reference = invoice.dueDate ?? invoice.createdAt
  const rawDaysLate = Math.floor((Date.now() - reference.getTime()) / DAY_MS)
  const daysLate = Math.max(rawDaysLate, 0)

  const draft = generateInvoiceReminder({
    orgName: auth.organization.name,
    customerName: invoice.customer.name,
    invoiceNumber: invoice.number,
    amountLabel: formatCurrency(invoice.total, invoice.currency),
    dueDateLabel: formatDate(invoice.dueDate ?? invoice.createdAt),
    daysLate,
    tone: parsed.data.tone,
  })

  await logAudit({
    userId: auth.user.id,
    organizationId: auth.organization.id,
    action: AUDIT_ACTIONS.AI_REMINDER_DRAFTED,
    entityType: "Invoice",
    entityId: invoice.id,
    details: { number: invoice.number, tone: parsed.data.tone, daysLate },
  })

  return {
    reminderSubject: draft.subject,
    reminderBody: draft.body,
  }
}

// ---------------------------------------------------------------------------
// 8. Envoi d'une relance au client
// ---------------------------------------------------------------------------

export async function sendReminderAction(
  _prevState: CashFlowActionState,
  formData: FormData
): Promise<CashFlowActionState> {
  const parsed = reminderSendSchema.safeParse({
    organizationId: formData.get("organizationId"),
    invoiceId: formData.get("invoiceId"),
    tone: formData.get("tone") ?? "courtois",
    subject: formData.get("subject"),
    body: formData.get("body"),
  })
  if (!parsed.success) {
    return { error: firstZodError(parsed.error) }
  }

  const auth = await authorizeAction(parsed.data.organizationId, {
    module: "CASHFLOW_AI",
    permission: "finance_write",
  })
  if (!auth.ok) {
    return { error: auth.error }
  }

  const invoice = await prisma.invoice.findUnique({
    where: { id: parsed.data.invoiceId },
    include: { customer: { select: { name: true, email: true, userId: true } } },
  })
  if (!invoice || invoice.organizationId !== auth.organization.id) {
    return { error: "Document introuvable dans votre organisation." }
  }
  if (!invoice.customer.email) {
    return { error: "Ce client n'a pas d'adresse e-mail : complétez sa fiche CRM avant la relance." }
  }

  const delivery = await deliverReminderEmail(
    invoice.customer.email,
    invoice.customer.name,
    auth.organization.name,
    invoice.number,
    parsed.data.subject,
    parsed.data.body
  )

  if (invoice.status === "SENT" && delivery.delivered) {
    await prisma.invoice.update({ where: { id: invoice.id }, data: { status: "OVERDUE" } })
  }

  if (invoice.customer.userId) {
    await prisma.notification.create({
      data: {
        userId: invoice.customer.userId,
        organizationId: auth.organization.id,
        title: `Relance : ${invoice.number}`,
        message: `${auth.organization.name} vous a adressé une relance concernant la facture ${invoice.number}.`,
        type: "WARNING",
        actionUrl: "/connect",
      },
    })
  }

  await logAudit({
    userId: auth.user.id,
    organizationId: auth.organization.id,
    action: AUDIT_ACTIONS.AI_REMINDER_DRAFTED,
    entityType: "Invoice",
    entityId: invoice.id,
    details: { number: invoice.number, tone: parsed.data.tone, mailStatus: delivery.status, sent: true },
  })

  revalidatePath("/business/cashflow")

  return {
    success:
      delivery.delivered
        ? `Relance envoyée à ${invoice.customer.email} pour ${invoice.number}.`
        : `Envoi simulé (SMTP non configuré) : la relance pour ${invoice.number} est journalisée dans MailLog.`,
  }
}

// ---------------------------------------------------------------------------
// 9. Soumission d'une dépense au circuit de validation (Étape 4)
// ---------------------------------------------------------------------------

export async function submitExpenseApprovalAction(
  _prevState: CashFlowActionState,
  formData: FormData
): Promise<CashFlowActionState> {
  const organizationId = formData.get("organizationId")?.toString() ?? ""
  const expenseId = formData.get("expenseId")?.toString() ?? ""
  if (!organizationId || !expenseId) {
    return { error: "Les informations de soumission sont incomplètes." }
  }

  const auth = await authorizeAction(organizationId, {
    module: "CASHFLOW_AI",
    permission: ["accounting_write", "finance_write"],
  })
  if (!auth.ok) {
    return { error: auth.error }
  }

  const expense = await prisma.expense.findUnique({ where: { id: expenseId } })
  if (!expense || expense.organizationId !== auth.organization.id) {
    return { error: "Dépense introuvable dans votre organisation." }
  }
  if (expense.approvalStatus !== "PENDING") {
    return { error: "Cette dépense a déjà été traitée : son circuit de validation est clos." }
  }
  if (expense.submittedById) {
    return { error: "Cette dépense est déjà en attente de validation." }
  }

  await prisma.expense.update({
    where: { id: expense.id },
    data: {
      submittedById: auth.user.id,
      submittedAt: new Date(),
      approvalStatus: "PENDING",
    },
  })

  await logAudit({
    userId: auth.user.id,
    organizationId: auth.organization.id,
    action: AUDIT_ACTIONS.EXPENSE_SUBMITTED,
    entityType: "Expense",
    entityId: expense.id,
    details: { title: expense.title, amount: expense.amount, currency: expense.currency },
  })

  revalidatePath("/business/cashflow")
  revalidatePath("/business/dashboard")

  return {
    success: `Dépense « ${expense.title} » soumise à validation : elle attend la décision d'un profil habilité (hors soumissionnaire).`,
  }
}

// ---------------------------------------------------------------------------
// 10. Décision d'approbation d'une dépense (Étape 4) — séparation des tâches
// ---------------------------------------------------------------------------

export async function decideExpenseApprovalAction(
  _prevState: CashFlowActionState,
  formData: FormData
): Promise<CashFlowActionState> {
  const parsed = expenseDecisionSchema.safeParse({
    organizationId: formData.get("organizationId"),
    expenseId: formData.get("expenseId"),
    decision: formData.get("decision"),
    note: formData.get("note") ?? "",
  })
  if (!parsed.success) {
    return { error: firstZodError(parsed.error) }
  }

  const approver = await requireExpenseApprover(parsed.data.organizationId)
  if (!approver.ok) {
    return { error: approver.error }
  }

  const expense = await prisma.expense.findUnique({
    where: { id: parsed.data.expenseId },
    include: { recordedBy: { select: { id: true, name: true } } },
  })
  if (!expense || expense.organizationId !== approver.organization.id) {
    return { error: "Dépense introuvable dans votre organisation." }
  }
  if (expense.approvalStatus !== "PENDING") {
    return { error: "Cette dépense a déjà été validée ou rejetée." }
  }

  // Règle OVYXORA : interdiction stricte d'auto-validation (séparation des tâches).
  const effectiveSubmitterId = expense.submittedById ?? expense.recordedById
  if (!canApproveExpense(effectiveSubmitterId, approver.user.id)) {
    return {
      error:
        "Interdiction d'auto-validation : une dépense ne peut pas être approuvée par la personne qui l'a soumise.",
    }
  }

  await prisma.expense.update({
    where: { id: expense.id },
    data: {
      approvalStatus: parsed.data.decision,
      approvedById: approver.user.id,
      approvalNote:
        parsed.data.note && parsed.data.note.length > 0 ? parsed.data.note : null,
      approvedAt: new Date(),
    },
  })

  await prisma.notification.create({
    data: {
      userId: effectiveSubmitterId,
      organizationId: approver.organization.id,
      title: parsed.data.decision === "APPROVED" ? "Dépense validée" : "Dépense rejetée",
      message: `La dépense « ${expense.title} » (${formatCurrency(expense.amount, expense.currency)}) a été ${parsed.data.decision === "APPROVED" ? "validée" : "rejetée"} par ${approver.user.name ?? "un responsable"}${parsed.data.note ? ` — note : ${parsed.data.note}` : "."}`,
      type: parsed.data.decision === "APPROVED" ? "SUCCESS" : "WARNING",
      actionUrl: "/business/cashflow",
    },
  })

  await logAudit({
    userId: approver.user.id,
    organizationId: approver.organization.id,
    action: parsed.data.decision === "APPROVED" ? AUDIT_ACTIONS.EXPENSE_APPROVED : AUDIT_ACTIONS.EXPENSE_REJECTED,
    entityType: "Expense",
    entityId: expense.id,
    details: {
      title: expense.title,
      amount: expense.amount,
      currency: expense.currency,
      submittedBy: effectiveSubmitterId,
      note: parsed.data.note ?? null,
    },
  })

  revalidatePath("/business/cashflow")
  revalidatePath("/business/dashboard")

  return {
    success: `Dépense « ${expense.title} » ${parsed.data.decision === "APPROVED" ? "validée" : "rejetée"} : le soumissionnaire est notifié et l'action est journalisée.`,
  }
}

// ---------------------------------------------------------------------------
// 11. Conversion d'un devis accepté en facture (Étape 4)
// ---------------------------------------------------------------------------

export async function convertQuoteToInvoiceAction(
  _prevState: CashFlowActionState,
  formData: FormData
): Promise<CashFlowActionState> {
  const parsed = quoteConvertSchema.safeParse({
    organizationId: formData.get("organizationId"),
    invoiceId: formData.get("invoiceId"),
    dueDate: formData.get("dueDate") ?? "",
    notes: formData.get("notes") ?? "",
  })
  if (!parsed.success) {
    return { error: firstZodError(parsed.error) }
  }

  const auth = await authorizeAction(parsed.data.organizationId, {
    module: "CASHFLOW_AI",
    permission: ["finance_write", "sales_write"],
  })
  if (!auth.ok) {
    return { error: auth.error }
  }

  const quote = await prisma.invoice.findUnique({
    where: { id: parsed.data.invoiceId },
    include: { customer: { select: { id: true, name: true, email: true } } },
  })
  if (!quote || quote.organizationId !== auth.organization.id) {
    return { error: "Document introuvable dans votre organisation." }
  }
  if (quote.type !== "QUOTE") {
    return { error: "Seul un devis peut être converti en facture." }
  }
  if (quote.status === "CANCELLED") {
    return { error: "Ce devis est annulé : il ne peut pas être converti." }
  }
  if (quote.notes && quote.notes.includes("[Converti en FAC-")) {
    return { error: "Ce devis a déjà été converti en facture." }
  }

  const dueDate =
    parsed.data.dueDate && parsed.data.dueDate.length > 0 ? new Date(parsed.data.dueDate) : quote.dueDate
  if (dueDate && Number.isNaN(dueDate.getTime())) {
    return { error: "La date d'échéance saisie est invalide." }
  }

  const created = await createNumberedDocument({
    organizationId: auth.organization.id,
    customerId: quote.customerId,
    prefix: "FAC",
    type: "INVOICE",
    status: "DRAFT",
    items: quote.items,
    subtotal: quote.subtotal,
    taxTotal: quote.taxTotal,
    discount: quote.discount,
    total: quote.total,
    currency: quote.currency,
    dueDate: dueDate ?? null,
    notes:
      parsed.data.notes && parsed.data.notes.length > 0
        ? parsed.data.notes
        : `Émise à partir du devis ${quote.number}.`,
  })
  if (!created) {
    return { error: "Impossible d'attribuer un numéro de facture. Réessayez dans quelques instants." }
  }

  // Traçabilité de la conversion sur le devis (double conversion impossible).
  await prisma.invoice.update({
    where: { id: quote.id },
    data: {
      notes: [quote.notes, `[Converti en ${created.number}]`].filter(Boolean).join(" "),
    },
  })

  await logAudit({
    userId: auth.user.id,
    organizationId: auth.organization.id,
    action: AUDIT_ACTIONS.QUOTE_CONVERTED,
    entityType: "Invoice",
    entityId: created.id,
    details: { quote: quote.number, invoice: created.number, total: quote.total, currency: quote.currency },
  })

  revalidatePath("/business/cashflow")
  revalidatePath("/business/dashboard")

  return {
    success: `Devis ${quote.number} converti en facture ${created.number} (${formatCurrency(quote.total, quote.currency)}) : envoyez-la depuis la liste des documents.`,
  }
}

// ---------------------------------------------------------------------------
// 12. Émission d'un avoir (Étape 4) — rattaché à la facture d'origine
// ---------------------------------------------------------------------------

export async function createCreditNoteAction(
  _prevState: CashFlowActionState,
  formData: FormData
): Promise<CashFlowActionState> {
  const parsed = creditNoteSchema.safeParse({
    organizationId: formData.get("organizationId"),
    invoiceId: formData.get("invoiceId"),
    amount: formData.get("amount"),
    reason: formData.get("reason"),
  })
  if (!parsed.success) {
    return { error: firstZodError(parsed.error) }
  }

  const auth = await authorizeAction(parsed.data.organizationId, {
    module: "CASHFLOW_AI",
    permission: "finance_write",
  })
  if (!auth.ok) {
    return { error: auth.error }
  }

  const invoice = await prisma.invoice.findUnique({
    where: { id: parsed.data.invoiceId },
    include: { customer: { select: { id: true, name: true, email: true, userId: true } } },
  })
  if (!invoice || invoice.organizationId !== auth.organization.id) {
    return { error: "Facture introuvable dans votre organisation." }
  }
  if (invoice.type !== "INVOICE") {
    return { error: "Les avoirs se rattachent uniquement à des factures." }
  }
  if (invoice.status === "CANCELLED" || invoice.status === "DRAFT") {
    return { error: "Cette facture ne peut pas donner lieu à un avoir." }
  }
  if (parsed.data.amount > invoice.total) {
    return {
      error: `Le montant de l'avoir ne peut pas dépasser le total de la facture (${formatCurrency(invoice.total, invoice.currency)}).`,
    }
  }

  const created = await createNumberedDocument({
    organizationId: auth.organization.id,
    customerId: invoice.customerId,
    prefix: "AVO",
    type: "CREDIT_NOTE",
    status: "SENT",
    items: JSON.stringify([
      { description: `Avoir — ${parsed.data.reason}`, quantity: 1, unitPrice: parsed.data.amount, taxRate: 0 },
    ]),
    subtotal: parsed.data.amount,
    taxTotal: 0,
    discount: 0,
    total: parsed.data.amount,
    currency: invoice.currency,
    dueDate: null,
    notes: `Avoir relatif à la facture ${invoice.number} : ${parsed.data.reason}.`,
    parentInvoiceId: invoice.id,
  })
  if (!created) {
    return { error: "Impossible d'attribuer un numéro d'avoir. Réessayez dans quelques instants." }
  }

  // Envoi au client si une adresse e-mail est disponible.
  let deliveryNote = ""
  if (invoice.customer.email) {
    const appUrl = await getAppUrl()
    const documentUrl = `${appUrl}/facture/${created.id}?token=${signInvoiceToken(created.id)}`
    const delivery = await sendInvoiceEmail(
      invoice.customer.email,
      invoice.customer.name,
      auth.organization.name,
      created.number,
      parsed.data.amount,
      invoice.currency,
      documentUrl
    )
    deliveryNote = delivery.delivered
      ? " L'avoir a été envoyé au client."
      : " Envoi simulé (SMTP non configuré) : le lien sécurisé est prêt."
  }

  if (invoice.customer.userId) {
    await prisma.notification.create({
      data: {
        userId: invoice.customer.userId,
        organizationId: auth.organization.id,
        title: `Avoir émis : ${created.number}`,
        message: `${auth.organization.name} a émis un avoir de ${formatCurrency(parsed.data.amount, invoice.currency)} relatif à la facture ${invoice.number}.`,
        type: "INFO",
        actionUrl: "/connect",
      },
    })
  }

  await logAudit({
    userId: auth.user.id,
    organizationId: auth.organization.id,
    action: AUDIT_ACTIONS.CREDIT_NOTE_CREATED,
    entityType: "Invoice",
    entityId: created.id,
    details: {
      number: created.number,
      parentInvoice: invoice.number,
      amount: parsed.data.amount,
      currency: invoice.currency,
      reason: parsed.data.reason,
    },
  })

  revalidatePath("/business/cashflow")
  revalidatePath("/business/dashboard")

  return {
    success: `Avoir ${created.number} émis (${formatCurrency(parsed.data.amount, invoice.currency)}) rattaché à ${invoice.number}.${deliveryNote}`,
  }
}

// ---------------------------------------------------------------------------
// 13. Encaissement partiel (Étape 4) — PaymentRecord + suivi paidAmount
// ---------------------------------------------------------------------------

export async function recordPartialPaymentAction(
  _prevState: CashFlowActionState,
  formData: FormData
): Promise<CashFlowActionState> {
  const parsed = partialPaymentSchema.safeParse({
    organizationId: formData.get("organizationId"),
    invoiceId: formData.get("invoiceId"),
    amount: formData.get("amount"),
    method: formData.get("method"),
    reference: formData.get("reference") ?? "",
    notes: formData.get("notes") ?? "",
  })
  if (!parsed.success) {
    return { error: firstZodError(parsed.error) }
  }

  const auth = await authorizeAction(parsed.data.organizationId, {
    module: "CASHFLOW_AI",
    permission: ["accounting_write", "finance_write"],
  })
  if (!auth.ok) {
    return { error: auth.error }
  }

  const invoice = await prisma.invoice.findUnique({
    where: { id: parsed.data.invoiceId },
    include: { customer: { select: { id: true, name: true, userId: true } } },
  })
  if (!invoice || invoice.organizationId !== auth.organization.id) {
    return { error: "Facture introuvable dans votre organisation." }
  }
  if (invoice.type !== "INVOICE") {
    return { error: "Seules les factures peuvent être encaissées." }
  }
  if (invoice.status === "PAID") {
    return { error: "Cette facture est déjà entièrement payée." }
  }
  if (invoice.status === "DRAFT" || invoice.status === "CANCELLED") {
    return { error: "Cette facture n'est pas en attente de paiement." }
  }

  const alreadyPaid = invoice.paidAmount ?? 0
  const remaining = Math.round((invoice.total - alreadyPaid) * 100) / 100
  if (parsed.data.amount > remaining) {
    return {
      error: `Le montant encaissé dépasse le solde restant (${formatCurrency(remaining, invoice.currency)}).`,
    }
  }

  const year = new Date().getFullYear()
  const receiptCount = await prisma.paymentRecord.count({
    where: { organizationId: auth.organization.id },
  })
  const receiptNumber = `REC-${year}-${String(receiptCount + 1).padStart(5, "0")}`

  const record = await prisma.paymentRecord.create({
    data: {
      organizationId: auth.organization.id,
      invoiceId: invoice.id,
      cashierId: auth.user.id,
      amount: parsed.data.amount,
      currency: invoice.currency,
      method: parsed.data.method,
      reference:
        parsed.data.reference && parsed.data.reference.length > 0 ? parsed.data.reference : null,
      receiptNumber,
      status: "CONFIRMED",
      notes:
        parsed.data.notes && parsed.data.notes.length > 0 ? parsed.data.notes : null,
    },
  })

  const newPaidAmount = Math.round((alreadyPaid + parsed.data.amount) * 100) / 100
  const fullyPaid = newPaidAmount >= invoice.total

  await prisma.invoice.update({
    where: { id: invoice.id },
    data: {
      paidAmount: newPaidAmount,
      status: fullyPaid ? "PAID" : "PARTIAL",
      paidAt: fullyPaid ? new Date() : invoice.paidAt,
      paymentMethod: parsed.data.method,
    },
  })

  if (invoice.customer.userId) {
    await prisma.notification.create({
      data: {
        userId: invoice.customer.userId,
        organizationId: auth.organization.id,
        title: `Paiement enregistré : ${invoice.number}`,
        message: `${auth.organization.name} a enregistré un paiement de ${formatCurrency(parsed.data.amount, invoice.currency)} (reçu ${receiptNumber}). ${fullyPaid ? "La facture est réglée." : `Solde restant : ${formatCurrency(invoice.total - newPaidAmount, invoice.currency)}.`}`,
        type: "SUCCESS",
        actionUrl: "/connect",
      },
    })
  }

  await logAudit({
    userId: auth.user.id,
    organizationId: auth.organization.id,
    action: AUDIT_ACTIONS.PARTIAL_PAYMENT_RECORDED,
    entityType: "PaymentRecord",
    entityId: record.id,
    details: {
      invoice: invoice.number,
      amount: parsed.data.amount,
      currency: invoice.currency,
      method: parsed.data.method,
      reference: parsed.data.reference ?? null,
      receiptNumber,
      paidAmount: newPaidAmount,
      remaining: invoice.total - newPaidAmount,
      cashier: auth.user.id,
    },
  })

  revalidatePath("/business/cashflow")
  revalidatePath("/business/dashboard")

  return {
    success: `Encaissement de ${formatCurrency(parsed.data.amount, invoice.currency)} enregistré sur ${invoice.number} (reçu ${receiptNumber}). ${fullyPaid ? "Facture intégralement réglée." : `Solde restant : ${formatCurrency(invoice.total - newPaidAmount, invoice.currency)}.`}`,
  }
}
