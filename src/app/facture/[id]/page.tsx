import { notFound } from "next/navigation"
import { prisma } from "@/lib/prisma"
import { verifyInvoiceToken } from "@/lib/invoice-token"
import { formatCurrency, formatDate, formatDateTime, STATUS_LABELS } from "@/lib/format"
import { parseJsonArray } from "@/lib/rbac-core"
import { PrintButton } from "@/app/facture/[id]/print-button"
import { SaspayCheckoutButton } from "@/components/payments/saspay-checkout-button"

/**
 * ===========================================================================
 * OVYXORA — Document public (devis / facture) imprimable
 * ---------------------------------------------------------------------------
 * Page accessible par lien sécurisé (jeton HMAC) : envoyée au client par
 * e-mail et utilisée comme version "PDF" du document (impression navigateur).
 * Aucune session requise, aucune donnée d'autres documents exposée.
 * ===========================================================================
 */

interface InvoicePageProps {
  params: Promise<{ id: string }>
  searchParams: Promise<{ token?: string | string[] }>
}

interface InvoiceLine {
  description: string
  quantity: number
  unitPrice: number
  taxRate: number
}

const PAYMENT_LABELS: Record<string, string> = {
  CASH: "Espèces",
  BANK_TRANSFER: "Virement bancaire",
  CARD: "Carte bancaire",
  MOBILE_MONEY: "Mobile Money",
}

export default async function PublicInvoicePage({ params, searchParams }: InvoicePageProps) {
  const { id } = await params
  const { token } = await searchParams
  const tokenValue = typeof token === "string" ? token : ""

  if (!id || !tokenValue || !verifyInvoiceToken(id, tokenValue)) {
    notFound()
  }

  const invoice = await prisma.invoice.findUnique({
    where: { id },
    include: {
      organization: { select: { name: true, city: true, country: true, sector: true } },
      customer: { select: { name: true, email: true, companyName: true, address: true, phone: true } },
    },
  })

  if (!invoice) {
    notFound()
  }

  const lines = parseJsonArray(invoice.items) as unknown as InvoiceLine[]

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-8 bg-background px-4 py-10 sm:px-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.3em] text-amber-600">OVYXORA CashFlow AI</p>
          <h1 className="mt-2 text-2xl font-bold text-[#172554] dark:text-white">
            {STATUS_LABELS.invoiceType[invoice.type] ?? invoice.type} {invoice.number}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Émis le {formatDate(invoice.createdAt)}
            {invoice.dueDate ? ` · Échéance : ${formatDate(invoice.dueDate)}` : ""}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <span className="rounded-full border border-border px-3 py-1 text-xs font-semibold">
            {STATUS_LABELS.invoice[invoice.status] ?? invoice.status}
          </span>
          <PrintButton />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-border p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Émetteur</p>
          <p className="mt-2 text-sm font-bold">{invoice.organization.name}</p>
          <p className="text-sm text-muted-foreground">
            {invoice.organization.sector ?? ""}
            {invoice.organization.sector ? " · " : ""}
            {invoice.organization.city ?? ""}
            {invoice.organization.country ? `, ${invoice.organization.country}` : ""}
          </p>
        </div>
        <div className="rounded-xl border border-border p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Destinataire</p>
          <p className="mt-2 text-sm font-bold">
            {invoice.customer.name}
            {invoice.customer.companyName ? ` — ${invoice.customer.companyName}` : ""}
          </p>
          <p className="text-sm text-muted-foreground">
            {invoice.customer.address ?? invoice.customer.email ?? invoice.customer.phone ?? ""}
          </p>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-border">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-muted">
              <th className="px-4 py-2.5 text-left font-semibold">Désignation</th>
              <th className="px-4 py-2.5 text-right font-semibold">Qté</th>
              <th className="px-4 py-2.5 text-right font-semibold">P.U.</th>
              <th className="px-4 py-2.5 text-right font-semibold">TVA</th>
              <th className="px-4 py-2.5 text-right font-semibold">Montant</th>
            </tr>
          </thead>
          <tbody>
            {Array.isArray(lines) && lines.length > 0 ? (
              lines.map((line, index) => (
                <tr key={index} className="border-b border-border/60">
                  <td className="px-4 py-2.5">{line.description}</td>
                  <td className="px-4 py-2.5 text-right text-muted-foreground">{line.quantity}</td>
                  <td className="px-4 py-2.5 text-right text-muted-foreground">
                    {formatCurrency(line.unitPrice, invoice.currency)}
                  </td>
                  <td className="px-4 py-2.5 text-right text-muted-foreground">{line.taxRate}%</td>
                  <td className="px-4 py-2.5 text-right font-medium">
                    {formatCurrency(line.quantity * line.unitPrice, invoice.currency)}
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={5} className="px-4 py-4 text-center text-muted-foreground">
                  Aucune ligne détaillée.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="flex flex-col items-end gap-1.5">
        <div className="flex w-full max-w-xs justify-between text-sm">
          <span className="text-muted-foreground">Sous-total</span>
          <span className="font-medium">{formatCurrency(invoice.subtotal, invoice.currency)}</span>
        </div>
        {invoice.discount > 0 ? (
          <div className="flex w-full max-w-xs justify-between text-sm">
            <span className="text-muted-foreground">Remise</span>
            <span className="font-medium text-red-600">
              − {formatCurrency(invoice.discount, invoice.currency)}
            </span>
          </div>
        ) : null}
        <div className="flex w-full max-w-xs justify-between text-sm">
          <span className="text-muted-foreground">TVA</span>
          <span className="font-medium">{formatCurrency(invoice.taxTotal, invoice.currency)}</span>
        </div>
        <div className="mt-1 flex w-full max-w-xs justify-between border-t border-border pt-2 text-base">
          <span className="font-bold">Total</span>
          <span className="font-extrabold text-[#172554] dark:text-amber-400">
            {formatCurrency(invoice.total, invoice.currency)}
          </span>
        </div>
        {invoice.paidAt ? (
          <p className="mt-2 rounded-lg bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400">
            Payée le {formatDateTime(invoice.paidAt)}
            {invoice.paymentMethod ? ` — ${PAYMENT_LABELS[invoice.paymentMethod] ?? invoice.paymentMethod}` : ""}
          </p>
        ) : null}
      </div>

      {invoice.notes ? (
        <div className="rounded-xl border border-border bg-muted/50 p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Notes</p>
          <p className="mt-2 whitespace-pre-line text-sm">{invoice.notes}</p>
        </div>
      ) : null}

      {/* Règlement en ligne SasPay (Mobile Money / Cartes) — factures en attente uniquement */}
      {invoice.status === "SENT" || invoice.status === "OVERDUE" ? (
        <div className="rounded-2xl border-2 border-[#F59E0B]/60 bg-amber-50/60 p-5 dark:border-amber-500/40 dark:bg-amber-500/10 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-amber-600 dark:text-amber-400">
                Règlement sécurisé SasPay
              </p>
              <p className="mt-1.5 text-sm font-semibold text-[#172554] dark:text-white">
                Payez cette facture en ligne par Mobile Money ou carte bancaire.
              </p>
              <p className="text-xs text-muted-foreground">
                Montant dû : {formatCurrency(invoice.total, invoice.currency)} — confirmation et reçu automatiques par e-mail.
              </p>
            </div>
            <SaspayCheckoutButton
              className="w-full sm:w-64"
              payload={{
                purpose: "INVOICE_PAYMENT",
                invoiceId: invoice.id,
                invoiceToken: tokenValue,
              }}
              label={`Payer ${formatCurrency(invoice.total, invoice.currency)}`}
            />
          </div>
        </div>
      ) : null}

      <p className="text-center text-xs text-muted-foreground">
        Document généré automatiquement par OVYXORA — édité le {formatDateTime(new Date())}.
      </p>
    </div>
  )
}
