import { prisma } from "@/lib/prisma"
import { getActiveWorkspace } from "@/lib/workspace-context"
import { requireBusinessMembership } from "@/lib/session"
import { hasPermission, hasGranularPermissionFor, parseCustomRolePermissions, resolveGranularPermissions } from "@/lib/rbac-core"
import { signInvoiceToken } from "@/lib/invoice-token"
import { CashFlowView } from "@/app/business/cashflow/cashflow-client"

/**
 * ===========================================================================
 * OVYXORA — Page CashFlow AI (LOT 5 + Étape 4)
 * ---------------------------------------------------------------------------
 * CRM clients, devis et factures, dépenses, relances IA et prévision de
 * trésorerie à 30 / 60 / 90 jours. Lecture : finance_read ; écriture :
 * finance_write / sales_write selon l'objet ; dépenses et encaissements :
 * accounting_write.
 * Étape 4 (incréments) : circuit de validation des dépenses (habilitation
 * granulaire « expenses:approve » calculée côté serveur), suivi des montants
 * déjà encaissés (paidAmount / statut PARTIAL). Aucune donnée existante
 * supprimée — uniquement des champs supplémentaires exposés à l'interface.
 * ===========================================================================
 */

export const metadata = { title: "CashFlow AI" }

const DAY_MS = 24 * 3600 * 1000

export default async function CashflowPage() {
  const workspace = await getActiveWorkspace({ redirectTo: "/business/cashflow" })
  const guard = await requireBusinessMembership(workspace.organization.id, {
    module: "CASHFLOW_AI",
    permission: ["finance_read", "sales_write"],
  })

  const organizationId = workspace.organization.id
  const role = guard.membership.role

  const canSell = hasPermission(role, "sales_write") || hasPermission(role, "finance_write")
  const canFinance = hasPermission(role, "finance_write")
  const canAccount = hasPermission(role, "accounting_write") || canFinance

  // Étape 4 — habilitation granulaire de validation des dépenses du membre courant.
  const membershipWithRole = await prisma.organizationMember.findUnique({
    where: { userId_organizationId: { userId: guard.user.id, organizationId } },
    include: { customRole: { select: { permissions: true } } },
  })
  const granularPermissions = resolveGranularPermissions({
    role,
    customPermissions: membershipWithRole?.customRole
      ? parseCustomRolePermissions(membershipWithRole.customRole.permissions)
      : null,
  })
  const canApproveExpenses = hasGranularPermissionFor({ role, customPermissions: granularPermissions }, "expenses:approve")

  const now = new Date()
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1)
  const threeMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 2, 1)
  const in30 = new Date(now.getTime() + 30 * DAY_MS)
  const in60 = new Date(now.getTime() + 60 * DAY_MS)
  const in90 = new Date(now.getTime() + 90 * DAY_MS)

  const [
    customers,
    invoices,
    expenses,
    paidThisMonth,
    unpaidAggregate,
    expensesThisMonth,
    expensesQuarter,
    due30,
    due60,
    due90,
  ] = await Promise.all([
    prisma.customer.findMany({
      where: { organizationId },
      include: { _count: { select: { invoices: true } } },
      orderBy: { createdAt: "desc" },
    }),
    prisma.invoice.findMany({
      where: { organizationId },
      include: { customer: { select: { id: true, name: true, email: true } } },
      orderBy: { createdAt: "desc" },
      take: 150,
    }),
    prisma.expense.findMany({
      where: { organizationId },
      include: { recordedBy: { select: { name: true } } },
      orderBy: { date: "desc" },
      take: 80,
    }),
    prisma.invoice.aggregate({
      where: { organizationId, status: "PAID", paidAt: { gte: monthStart } },
      _sum: { total: true },
    }),
    prisma.invoice.aggregate({
      where: { organizationId, status: { in: ["SENT", "OVERDUE", "PARTIAL"] }, type: "INVOICE" },
      _sum: { total: true },
    }),
    prisma.expense.aggregate({
      where: { organizationId, date: { gte: monthStart } },
      _sum: { amount: true },
    }),
    prisma.expense.aggregate({
      where: { organizationId, date: { gte: threeMonthsAgo } },
      _sum: { amount: true },
    }),
    prisma.invoice.aggregate({
      where: { organizationId, status: { in: ["SENT", "OVERDUE", "PARTIAL"] }, type: "INVOICE", dueDate: { gte: now, lte: in30 } },
      _sum: { total: true },
    }),
    prisma.invoice.aggregate({
      where: { organizationId, status: { in: ["SENT", "OVERDUE", "PARTIAL"] }, type: "INVOICE", dueDate: { gte: now, lte: in60 } },
      _sum: { total: true },
    }),
    prisma.invoice.aggregate({
      where: { organizationId, status: { in: ["SENT", "OVERDUE", "PARTIAL"] }, type: "INVOICE", dueDate: { gte: now, lte: in90 } },
      _sum: { total: true },
    }),
  ])

  const expenseMonthlyAverage = (expensesQuarter._sum?.amount ?? 0) / 3

  return (
    <CashFlowView
      organizationId={organizationId}
      currency={workspace.organization.currency}
      currentUserId={guard.user.id}
      canSell={canSell}
      canFinance={canFinance}
      canAccount={canAccount}
      canApproveExpenses={canApproveExpenses}
      kpis={{
        paidThisMonth: paidThisMonth._sum?.total ?? 0,
        unpaidTotal: unpaidAggregate._sum?.total ?? 0,
        expensesThisMonth: expensesThisMonth._sum?.amount ?? 0,
        expenseMonthlyAverage,
        expectedIn30: due30._sum?.total ?? 0,
        expectedIn60: due60._sum?.total ?? 0,
        expectedIn90: due90._sum?.total ?? 0,
      }}
      customers={customers.map((customer) => ({
        id: customer.id,
        name: customer.name,
        email: customer.email,
        phone: customer.phone,
        companyName: customer.companyName,
        address: customer.address,
        isProspect: customer.isProspect,
        invoicesCount: customer._count.invoices,
        createdAt: customer.createdAt.toISOString(),
      }))}
      invoices={invoices.map((invoice) => ({
        id: invoice.id,
        number: invoice.number,
        type: invoice.type,
        status: invoice.status,
        items: invoice.items,
        subtotal: invoice.subtotal,
        taxTotal: invoice.taxTotal,
        discount: invoice.discount,
        total: invoice.total,
        paidAmount: invoice.paidAmount,
        currency: invoice.currency,
        dueDate: invoice.dueDate ? invoice.dueDate.toISOString() : null,
        paidAt: invoice.paidAt ? invoice.paidAt.toISOString() : null,
        paymentMethod: invoice.paymentMethod,
        notes: invoice.notes,
        createdAt: invoice.createdAt.toISOString(),
        customerId: invoice.customer.id,
        customerName: invoice.customer.name,
        customerEmail: invoice.customer.email,
        viewToken: signInvoiceToken(invoice.id),
      }))}
      expenses={expenses.map((expense) => ({
        id: expense.id,
        title: expense.title,
        category: expense.category,
        amount: expense.amount,
        currency: expense.currency,
        date: expense.date.toISOString(),
        receiptUrl: expense.receiptUrl,
        recordedById: expense.recordedById,
        recordedByName: expense.recordedBy.name,
        approvalStatus: expense.approvalStatus,
        submittedById: expense.submittedById,
        approvedById: expense.approvedById,
        approvalNote: expense.approvalNote,
      }))}
    />
  )
}
