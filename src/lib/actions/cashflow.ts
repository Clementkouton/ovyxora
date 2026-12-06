"use server"

import { revalidatePath } from "next/cache"
import { prisma } from "@/lib/prisma"
import { authorizeAction, getAppUrl } from "@/lib/session"
import { AUDIT_ACTIONS, logAudit } from "@/lib/security/audit"
import {
  customerSchema,
  invoiceSchema,
  invoiceStatusSchema,
  paymentSchema,
  expenseSchema,
  reminderPreviewSchema,
  reminderSendSchema,
} from "@/lib/validations"
import { formatSequentialNumber, formatCurrency, formatDate } from "@/lib/format"
import { generateInvoiceReminder } from "@/lib/ai/engine"
import { sendInvoiceEmail, deliverReminderEmail } from "@/lib/mail"
import { signInvoiceToken } from "@/lib/invoice-token"
import type { CashFlowActionState } from "@/lib/actions/types"

/**
 * ===========================================================================
 * OVYXORA — Server Actions CashFlow AI (LOT 5)
 * ---------------------------------------------------------------------------
 * CRM clients, devis et factures multi-devises avec numérotation séquentielle
 * (DEV-/FAC-), envoi au client avec lien de document sécurisé, encaissements,
 * dépenses, relances IA (courtois / ferme) avec envoi Nodemailer.
 * Permissions : ventes (sales_write) pour devis/clients, finance
 * (finance_write) pour facturation et relances, comptabilité (accounting_write)
 * pour dépenses et encaissements.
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
    select: { id: true, number: true, status: true, organizationId: true },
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
