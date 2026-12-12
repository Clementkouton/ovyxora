"use client"

import { useEffect, useMemo, useRef, useState, useActionState, useTransition } from "react"
import { useRouter } from "next/navigation"
import {
  ArrowRightLeft,
  BadgeDollarSign,
  Bot,
  CircleCheck,
  CircleAlert,
  CirclePlus,
  ClipboardCheck,
  Coins,
  Download,
  FileMinus,
  MailPlus,
  Receipt,
  Send,
  Trash2,
  TrendingUp,
  Wallet,
} from "lucide-react"
import {
  createCustomerAction,
  createInvoiceAction,
  updateInvoiceStatusAction,
  sendInvoiceToCustomerAction,
  registerPaymentAction,
  createExpenseAction,
  previewReminderAction,
  sendReminderAction,
  submitExpenseApprovalAction,
  decideExpenseApprovalAction,
  convertQuoteToInvoiceAction,
  createCreditNoteAction,
  recordPartialPaymentAction,
} from "@/lib/actions/cashflow"
import { INITIAL_CASHFLOW_STATE } from "@/lib/actions/types"
import { formatCurrency, formatDate, STATUS_LABELS } from "@/lib/format"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Dialog } from "@/components/ui/dialog"
import { FormButton } from "@/components/ui/form-button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { Tabs } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"

/**
 * OVYXORA — Interface client CashFlow AI : KPI de trésorerie, documents
 * (devis/factures) avec lignes dynamiques, encaissements, relances IA et
 * dépenses.
 */

interface CustomerItem {
  id: string
  name: string
  email: string | null
  phone: string | null
  companyName: string | null
  address: string | null
  isProspect: boolean
  invoicesCount: number
  createdAt: string
}

interface InvoiceItemLine {
  description: string
  quantity: number
  unitPrice: number
  taxRate: number
}

interface InvoiceItem {
  id: string
  number: string
  type: string
  status: string
  items: string
  subtotal: number
  taxTotal: number
  discount: number
  total: number
  paidAmount: number
  currency: string
  dueDate: string | null
  paidAt: string | null
  paymentMethod: string | null
  notes: string | null
  createdAt: string
  customerId: string
  customerName: string
  customerEmail: string | null
  viewToken: string
}

interface ExpenseItem {
  id: string
  title: string
  category: string
  amount: number
  currency: string
  date: string
  receiptUrl: string | null
  recordedById: string
  recordedByName: string
  approvalStatus: string
  submittedById: string | null
  approvedById: string | null
  approvalNote: string | null
}

interface CashFlowViewProps {
  organizationId: string
  currency: string
  currentUserId: string
  canSell: boolean
  canFinance: boolean
  canAccount: boolean
  canApproveExpenses: boolean
  kpis: {
    paidThisMonth: number
    unpaidTotal: number
    expensesThisMonth: number
    expenseMonthlyAverage: number
    expectedIn30: number
    expectedIn60: number
    expectedIn90: number
  }
  customers: CustomerItem[]
  invoices: InvoiceItem[]
  expenses: ExpenseItem[]
}

const INVOICE_BADGE_VARIANTS: Record<string, "muted" | "info" | "success" | "danger" | "warning" | "amber"> = {
  DRAFT: "muted",
  SENT: "info",
  PARTIAL: "amber",
  PAID: "success",
  OVERDUE: "danger",
  CANCELLED: "warning",
}

const EXPENSE_APPROVAL_VARIANTS: Record<string, "muted" | "info" | "success" | "danger"> = {
  PENDING: "info",
  APPROVED: "success",
  REJECTED: "danger",
}

const PAYMENT_METHOD_LABELS: Record<string, string> = {
  CASH: "Espèces",
  BANK_TRANSFER: "Virement bancaire",
  CARD: "Carte bancaire",
  MOBILE_MONEY: "Mobile Money",
}

const EXPENSE_CATEGORIES = ["Logiciels", "Salaires", "Loyer", "Marketing", "Matériel", "Autre"]

function parseLines(itemsJson: string): InvoiceItemLine[] {
  try {
    const parsed = JSON.parse(itemsJson)
    return Array.isArray(parsed) ? (parsed as InvoiceItemLine[]) : []
  } catch {
    return []
  }
}

export function CashFlowView({
  organizationId,
  currency,
  currentUserId,
  canSell,
  canFinance,
  canAccount,
  canApproveExpenses,
  kpis,
  customers,
  invoices,
  expenses,
}: CashFlowViewProps) {
  const router = useRouter()
  const [tab, setTab] = useState("documents")
  const [feedback, setFeedback] = useState<{ kind: "success" | "error"; message: string } | null>(null)
  const [pendingAction, startAction] = useTransition()

  // Dialogs
  const [documentOpen, setDocumentOpen] = useState(false)
  const documentWasOpen = useRef(false)
  const [customerOpen, setCustomerOpen] = useState(false)
  const customerWasOpen = useRef(false)
  const [expenseOpen, setExpenseOpen] = useState(false)
  const expenseWasOpen = useRef(false)
  const [paymentTarget, setPaymentTarget] = useState<InvoiceItem | null>(null)
  const paymentWasOpen = useRef(false)
  const [reminderTarget, setReminderTarget] = useState<InvoiceItem | null>(null)
  const [reminderTone, setReminderTone] = useState<"courtois" | "ferme">("courtois")
  const [reminderSubject, setReminderSubject] = useState("")
  const [reminderBody, setReminderBody] = useState("")

  // Étape 4 — conversion devis, avoir, encaissement partiel, décision de dépense
  const [expenseDecisionTarget, setExpenseDecisionTarget] = useState<{ expense: ExpenseItem; decision: "APPROVED" | "REJECTED" } | null>(null)
  const [expenseDecisionNote, setExpenseDecisionNote] = useState("")
  const [creditNoteTarget, setCreditNoteTarget] = useState<InvoiceItem | null>(null)
  const [creditNoteAmount, setCreditNoteAmount] = useState("")
  const [creditNoteReason, setCreditNoteReason] = useState("")
  const [partialPaymentTarget, setPartialPaymentTarget] = useState<InvoiceItem | null>(null)
  const [partialAmount, setPartialAmount] = useState("")
  const [partialReference, setPartialReference] = useState("")
  const [partialNotes, setPartialNotes] = useState("")

  // Lignes dynamiques du document
  const [lines, setLines] = useState<InvoiceItemLine[]>([{ description: "", quantity: 1, unitPrice: 0, taxRate: 0 }])
  const [docDiscount, setDocDiscount] = useState("0")

  const lineTotals = useMemo(() => {
    const subtotal = lines.reduce((sum, line) => sum + (Number(line.quantity) || 0) * (Number(line.unitPrice) || 0), 0)
    const taxTotal = lines.reduce(
      (sum, line) => sum + (Number(line.quantity) || 0) * (Number(line.unitPrice) || 0) * ((Number(line.taxRate) || 0) / 100),
      0
    )
    const discount = Number(docDiscount) || 0
    return { subtotal, taxTotal, total: Math.max(subtotal - discount, 0) + taxTotal }
  }, [lines, docDiscount])

  // Actions (useActionState)
  const [createDocState, createDocAction] = useActionState(createInvoiceAction, INITIAL_CASHFLOW_STATE)
  useEffect(() => {
    if (createDocState.success && documentWasOpen.current) {
      documentWasOpen.current = false
      setDocumentOpen(false)
      setLines([{ description: "", quantity: 1, unitPrice: 0, taxRate: 0 }])
      setDocDiscount("0")
      setFeedback({ kind: "success", message: createDocState.success })
      router.refresh()
    }
  }, [createDocState, router])

  const [customerState, customerFormAction] = useActionState(createCustomerAction, INITIAL_CASHFLOW_STATE)
  useEffect(() => {
    if (customerState.success && customerWasOpen.current) {
      customerWasOpen.current = false
      setCustomerOpen(false)
      setFeedback({ kind: "success", message: customerState.success })
      router.refresh()
    }
  }, [customerState, router])

  const [expenseState, expenseFormAction] = useActionState(createExpenseAction, INITIAL_CASHFLOW_STATE)
  useEffect(() => {
    if (expenseState.success && expenseWasOpen.current) {
      expenseWasOpen.current = false
      setExpenseOpen(false)
      setFeedback({ kind: "success", message: expenseState.success })
      router.refresh()
    }
  }, [expenseState, router])

  const [paymentState, paymentFormAction] = useActionState(registerPaymentAction, INITIAL_CASHFLOW_STATE)
  useEffect(() => {
    if (paymentState.success && paymentWasOpen.current) {
      paymentWasOpen.current = false
      setPaymentTarget(null)
      setFeedback({ kind: "success", message: paymentState.success })
      router.refresh()
    }
    if (paymentState.error && paymentWasOpen.current) {
      setFeedback({ kind: "error", message: paymentState.error })
    }
  }, [paymentState, router])

  // Relance IA : aperçu puis envoi
  const [previewState, previewAction] = useActionState(previewReminderAction, INITIAL_CASHFLOW_STATE)
  const [sendState, sendFormAction] = useActionState(sendReminderAction, INITIAL_CASHFLOW_STATE)
  useEffect(() => {
    if (previewState.reminderSubject && previewState.reminderBody) {
      setReminderSubject(previewState.reminderSubject)
      setReminderBody(previewState.reminderBody)
      if (previewState.error) {
        setFeedback({ kind: "error", message: previewState.error })
      }
    } else if (previewState.error) {
      setFeedback({ kind: "error", message: previewState.error })
    }
  }, [previewState])
  useEffect(() => {
    if (sendState.success && reminderTarget) {
      setReminderTarget(null)
      setFeedback({ kind: "success", message: sendState.success })
      router.refresh()
    }
  }, [sendState, reminderTarget, router])

  function runAction(
    action: (
      prevState: typeof INITIAL_CASHFLOW_STATE,
      formData: FormData
    ) => Promise<{ error?: string | null; success?: string | null }>,
    payload: Record<string, string>
  ) {
    startAction(async () => {
      const formData = new FormData()
      for (const [key, value] of Object.entries(payload)) {
        formData.set(key, value)
      }
      const result = await action(INITIAL_CASHFLOW_STATE, formData)
      if (result.error) {
        setFeedback({ kind: "error", message: result.error })
      } else if (result.success) {
        setFeedback({ kind: "success", message: result.success })
      }
      router.refresh()
    })
  }

  const invoiceList = invoices
  const quoteCount = invoiceList.filter((doc) => doc.type === "QUOTE").length

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold sm:text-2xl">CashFlow AI</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {invoiceList.length - quoteCount} facture{invoiceList.length - quoteCount > 1 ? "s" : ""} · {quoteCount} devis ·{" "}
            {customers.length} client{customers.length > 1 ? "s" : ""} · devise {currency}
          </p>
        </div>
        <Tabs
          value={tab}
          onValueChange={setTab}
          items={[
            { value: "documents", label: `Documents (${invoiceList.length})` },
            { value: "customers", label: `Clients (${customers.length})` },
            { value: "expenses", label: `Dépenses (${expenses.length})` },
          ]}
        />
      </div>

      {feedback ? (
        <p
          role={feedback.kind === "error" ? "alert" : "status"}
          className={`flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-sm font-medium ${
            feedback.kind === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300"
              : "border-red-200 bg-red-50 text-red-800 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300"
          }`}
        >
          {feedback.kind === "success" ? (
            <CircleCheck className="mt-0.5 size-4 shrink-0" />
          ) : (
            <CircleAlert className="mt-0.5 size-4 shrink-0" />
          )}
          <span>{feedback.message}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="ml-auto text-xs underline underline-offset-2"
          >
            Fermer
          </button>
        </p>
      ) : null}

      {/* KPI + prévisions */}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1.5">
              <Wallet className="size-3.5" /> Encaissé ce mois
            </CardDescription>
            <CardTitle className="text-xl text-emerald-700 dark:text-emerald-400">
              {formatCurrency(kpis.paidThisMonth, currency)}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1.5">
              <Receipt className="size-3.5" /> Impayés clients
            </CardDescription>
            <CardTitle className="text-xl text-red-700 dark:text-red-400">
              {formatCurrency(kpis.unpaidTotal, currency)}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1.5">
              <BadgeDollarSign className="size-3.5" /> Dépenses ce mois
            </CardDescription>
            <CardTitle className="text-xl text-amber-700 dark:text-amber-400">
              {formatCurrency(kpis.expensesThisMonth, currency)}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1.5">
              <TrendingUp className="size-3.5" /> Trésorerie prévue à 30 j
            </CardDescription>
            <CardTitle
              className={`text-xl ${
                kpis.expectedIn30 - kpis.expenseMonthlyAverage >= 0
                  ? "text-emerald-700 dark:text-emerald-400"
                  : "text-red-700 dark:text-red-400"
              }`}
            >
              {formatCurrency(kpis.expectedIn30 - kpis.expenseMonthlyAverage, currency)}
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0 text-xs text-muted-foreground">
            60 j : {formatCurrency(kpis.expectedIn60 - kpis.expenseMonthlyAverage, currency)} · 90 j :{" "}
            {formatCurrency(kpis.expectedIn90 - kpis.expenseMonthlyAverage, currency)}
          </CardContent>
        </Card>
      </div>

      {/* ------------------------------------------------------ Onglet Documents */}
      {tab === "documents" ? (
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle>Devis & factures</CardTitle>
              <CardDescription>
                Numérotation automatique DEV-/FAC-, envoi client avec lien sécurisé, encaissements et relances IA.
              </CardDescription>
            </div>
            {canSell ? (
              <Button
                onClick={() => {
                  documentWasOpen.current = true
                  setDocumentOpen(true)
                }}
                className="gap-2"
              >
                <CirclePlus className="size-4" />
                Nouveau document
              </Button>
            ) : null}
          </CardHeader>
          <CardContent className="overflow-x-auto">
            {invoiceList.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                Aucun document : créez votre premier devis ou facture.
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Numéro</TableHead>
                    <TableHead>Client</TableHead>
                    <TableHead>Montant</TableHead>
                    <TableHead>Échéance</TableHead>
                    <TableHead>Statut</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {invoiceList.map((doc) => {
                    const isQuote = doc.type === "QUOTE"
                    return (
                      <TableRow key={doc.id}>
                        <TableCell>
                          <p className="text-sm font-semibold">{doc.number}</p>
                          <p className="text-xs text-muted-foreground">
                            {STATUS_LABELS.invoiceType[doc.type] ?? doc.type} · {formatDate(doc.createdAt)}
                          </p>
                        </TableCell>
                        <TableCell className="text-sm">
                          {doc.customerName}
                          {doc.customerEmail ? (
                            <p className="text-xs text-muted-foreground">{doc.customerEmail}</p>
                          ) : null}
                        </TableCell>
                        <TableCell className="text-sm font-semibold">
                          {formatCurrency(doc.total, doc.currency)}
                          {doc.type === "INVOICE" && doc.paidAmount > 0 && doc.status !== "PAID" ? (
                            <p className="text-xs font-normal text-emerald-700 dark:text-emerald-400">
                              Encaissé : {formatCurrency(doc.paidAmount, doc.currency)} sur {formatCurrency(doc.total, doc.currency)}
                            </p>
                          ) : null}
                          {doc.type === "QUOTE" && doc.notes?.includes("[Converti en ") ? (
                            <p className="text-xs font-normal text-muted-foreground">
                              {doc.notes.match(/\[Converti en [A-Z0-9-]+\]/)?.[0]?.replace(/[[\]]/g, "") ?? "Devis converti"}
                            </p>
                          ) : null}
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          {doc.dueDate ? formatDate(doc.dueDate) : "—"}
                        </TableCell>
                        <TableCell>
                          <Badge variant={INVOICE_BADGE_VARIANTS[doc.status] ?? "muted"}>
                            {STATUS_LABELS.invoice[doc.status] ?? doc.status}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap items-center justify-end gap-1.5">
                            <a
                              href={`/facture/${doc.id}?token=${doc.viewToken}`}
                              target="_blank"
                              rel="noreferrer"
                              title="Ouvrir le document imprimable (PDF navigateur)"
                              className="inline-flex h-6 items-center gap-1 rounded-lg border border-border bg-background px-2 text-[0.8rem] font-medium transition-colors hover:bg-muted"
                            >
                              <Download className="size-3" />
                              Document
                            </a>
                            {canSell && doc.status === "DRAFT" ? (
                              <Button
                                size="xs"
                                variant="outline"
                                disabled={pendingAction}
                                onClick={() =>
                                  runAction(sendInvoiceToCustomerAction, {
                                    organizationId,
                                    invoiceId: doc.id,
                                  })
                                }
                              >
                                <Send className="size-3" />
                                Envoyer
                              </Button>
                            ) : null}
                            {canSell && isQuote && doc.status !== "CANCELLED" && !doc.notes?.includes("[Converti en ") ? (
                              <Button
                                size="xs"
                                variant="outline"
                                disabled={pendingAction}
                                onClick={() =>
                                  runAction(convertQuoteToInvoiceAction, {
                                    organizationId,
                                    invoiceId: doc.id,
                                  })
                                }
                                className="gap-1"
                              >
                                <ArrowRightLeft className="size-3" />
                                Convertir en facture
                              </Button>
                            ) : null}
                            {canAccount && !isQuote && (doc.status === "SENT" || doc.status === "OVERDUE") ? (
                              <Button
                                size="xs"
                                variant="outline"
                                onClick={() => {
                                  paymentWasOpen.current = true
                                  setPaymentTarget(doc)
                                }}
                              >
                                <Wallet className="size-3" />
                                Encaisser
                              </Button>
                            ) : null}
                            {canAccount && !isQuote && doc.status === "PARTIAL" ? (
                              <Button
                                size="xs"
                                variant="outline"
                                onClick={() => {
                                  setPartialPaymentTarget(doc)
                                  setPartialAmount("")
                                  setPartialReference("")
                                  setPartialNotes("")
                                }}
                                className="gap-1"
                              >
                                <Coins className="size-3" />
                                Encaisser un acompte
                              </Button>
                            ) : null}
                            {canFinance && !isQuote && doc.type === "INVOICE" && (doc.status === "SENT" || doc.status === "PARTIAL" || doc.status === "OVERDUE" || doc.status === "PAID") ? (
                              <Button
                                size="xs"
                                variant="ghost"
                                onClick={() => {
                                  setCreditNoteTarget(doc)
                                  setCreditNoteAmount("")
                                  setCreditNoteReason("")
                                }}
                                className="gap-1"
                              >
                                <FileMinus className="size-3" />
                                Émettre un avoir
                              </Button>
                            ) : null}
                            {canFinance && !isQuote && (doc.status === "SENT" || doc.status === "OVERDUE") ? (
                              <Button
                                size="xs"
                                variant="ghost"
                                disabled={pendingAction}
                                onClick={() => {
                                  setReminderTone("courtois")
                                  setReminderSubject("")
                                  setReminderBody("")
                                  setReminderTarget(doc)
                                }}
                              >
                                <Bot className="size-3" />
                                Relancer (IA)
                              </Button>
                            ) : null}
                            {canFinance && doc.status !== "PAID" && doc.status !== "CANCELLED" ? (
                              <Button
                                size="xs"
                                variant="ghost"
                                className="text-destructive hover:text-destructive"
                                disabled={pendingAction}
                                onClick={() =>
                                  runAction(updateInvoiceStatusAction, {
                                    organizationId,
                                    invoiceId: doc.id,
                                    status: "CANCELLED",
                                  })
                                }
                              >
                                <Trash2 className="size-3" />
                                Annuler
                              </Button>
                            ) : null}
                          </div>
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      ) : null}

      {/* ------------------------------------------------------ Onglet Clients */}
      {tab === "customers" ? (
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle>Clients & prospects</CardTitle>
              <CardDescription>Le CRM alimente directement vos devis, factures et relances.</CardDescription>
            </div>
            {canSell ? (
              <Button
                onClick={() => {
                  customerWasOpen.current = true
                  setCustomerOpen(true)
                }}
                className="gap-2"
              >
                <CirclePlus className="size-4" />
                Nouveau client
              </Button>
            ) : null}
          </CardHeader>
          <CardContent className="overflow-x-auto">
            {customers.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">Aucun client enregistré.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Client</TableHead>
                    <TableHead>Contact</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Documents</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {customers.map((customer) => (
                    <TableRow key={customer.id}>
                      <TableCell>
                        <p className="text-sm font-semibold">{customer.name}</p>
                        {customer.companyName ? (
                          <p className="text-xs text-muted-foreground">{customer.companyName}</p>
                        ) : null}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        <p>{customer.email ?? "—"}</p>
                        <p>{customer.phone ?? ""}</p>
                      </TableCell>
                      <TableCell>
                        <Badge variant={customer.isProspect ? "warning" : "info"}>
                          {customer.isProspect ? "Prospect" : "Client"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {customer.invoicesCount} document{customer.invoicesCount > 1 ? "s" : ""}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      ) : null}

      {/* ------------------------------------------------------ Onglet Dépenses */}
      {tab === "expenses" ? (
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle>Dépenses</CardTitle>
              <CardDescription>
                Moyenne mensuelle sur 3 mois : {formatCurrency(kpis.expenseMonthlyAverage, currency)} — utilisée par les prévisions.
                Circuit de validation : {expenses.filter((expense) => expense.approvalStatus === "PENDING").length} en attente
                {canApproveExpenses ? " · vous pouvez valider (hors dépenses que vous avez soumises)" : ""}.
              </CardDescription>
            </div>
            {canAccount ? (
              <Button
                onClick={() => {
                  expenseWasOpen.current = true
                  setExpenseOpen(true)
                }}
                className="gap-2"
              >
                <CirclePlus className="size-4" />
                Nouvelle dépense
              </Button>
            ) : null}
          </CardHeader>
          <CardContent className="overflow-x-auto">
            {expenses.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">Aucune dépense enregistrée.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Intitulé</TableHead>
                    <TableHead>Catégorie</TableHead>
                    <TableHead>Montant</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Saisie par</TableHead>
                    <TableHead>Validation</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {expenses.map((expense) => {
                    const effectiveSubmitterId = expense.submittedById ?? expense.recordedById
                    const canDecide =
                      canApproveExpenses &&
                      expense.approvalStatus === "PENDING" &&
                      effectiveSubmitterId !== currentUserId
                    const canSubmit =
                      (expense.recordedById === currentUserId || canAccount) &&
                      expense.approvalStatus === "PENDING" &&
                      !expense.submittedById
                    return (
                      <TableRow key={expense.id}>
                        <TableCell className="text-sm font-medium">
                          {expense.title}
                          {expense.approvalNote && expense.approvalStatus !== "PENDING" ? (
                            <p className="text-xs font-normal text-muted-foreground">Note : {expense.approvalNote}</p>
                          ) : null}
                        </TableCell>
                        <TableCell>
                          <Badge variant="muted">{expense.category}</Badge>
                        </TableCell>
                        <TableCell className="text-sm font-semibold text-amber-700 dark:text-amber-400">
                          {formatCurrency(expense.amount, expense.currency)}
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground">{formatDate(expense.date)}</TableCell>
                        <TableCell className="text-sm text-muted-foreground">{expense.recordedByName}</TableCell>
                        <TableCell>
                          <Badge variant={EXPENSE_APPROVAL_VARIANTS[expense.approvalStatus] ?? "muted"}>
                            {STATUS_LABELS.expenseApproval[expense.approvalStatus] ?? expense.approvalStatus}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap items-center justify-end gap-1.5">
                            {canSubmit ? (
                              <Button
                                size="xs"
                                variant="outline"
                                disabled={pendingAction}
                                onClick={() =>
                                  runAction(submitExpenseApprovalAction, {
                                    organizationId,
                                    expenseId: expense.id,
                                  })
                                }
                              >
                                <ClipboardCheck className="size-3" />
                                Soumettre à validation
                              </Button>
                            ) : null}
                            {canDecide ? (
                              <>
                                <Button
                                  size="xs"
                                  variant="outline"
                                  disabled={pendingAction}
                                  onClick={() => {
                                    setExpenseDecisionTarget({ expense, decision: "APPROVED" })
                                    setExpenseDecisionNote("")
                                  }}
                                >
                                  Valider
                                </Button>
                                <Button
                                  size="xs"
                                  variant="ghost"
                                  className="text-destructive hover:text-destructive"
                                  disabled={pendingAction}
                                  onClick={() => {
                                    setExpenseDecisionTarget({ expense, decision: "REJECTED" })
                                    setExpenseDecisionNote("")
                                  }}
                                >
                                  Rejeter
                                </Button>
                              </>
                            ) : null}
                          </div>
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      ) : null}

      {/* ----------------------------------------------- Dialog : nouveau document */}
      <Dialog
        open={documentOpen}
        onClose={() => setDocumentOpen(false)}
        title="Nouveau devis ou facture"
        description="Les montants sont recalculés côté serveur : les lignes ci-dessous servent d'aperçu."
        className="max-w-2xl"
      >
        <form action={createDocAction} className="flex flex-col gap-4">
          <input type="hidden" name="organizationId" value={organizationId} />
          <input type="hidden" name="items" value={JSON.stringify(lines.map((line) => ({ ...line, quantity: Number(line.quantity), unitPrice: Number(line.unitPrice), taxRate: Number(line.taxRate) })))} />

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="doc-type">Type</Label>
              <Select id="doc-type" name="type" defaultValue="INVOICE">
                <option value="INVOICE">Facture</option>
                <option value="QUOTE">Devis</option>
              </Select>
            </div>
            <div className="flex flex-col gap-1.5 sm:col-span-2">
              <Label htmlFor="doc-customer">Client *</Label>
              <Select id="doc-customer" name="customerId" required defaultValue="">
                <option value="" disabled>
                  Sélectionner un client…
                </option>
                {customers.map((customer) => (
                  <option key={customer.id} value={customer.id}>
                    {customer.name}
                    {customer.companyName ? ` — ${customer.companyName}` : ""}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <Label>Lignes du document *</Label>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  setLines((current) => [...current, { description: "", quantity: 1, unitPrice: 0, taxRate: 0 }])
                }
              >
                <CirclePlus className="size-3.5" />
                Ajouter une ligne
              </Button>
            </div>
            <div className="flex flex-col gap-2">
              {lines.map((line, index) => (
                <div key={index} className="grid grid-cols-12 items-end gap-2 rounded-xl border border-border p-2.5">
                  <div className="col-span-12 sm:col-span-5">
                    <Label htmlFor={`line-desc-${index}`} className="sr-only">
                      Désignation
                    </Label>
                    <Input
                      id={`line-desc-${index}`}
                      placeholder="Désignation *"
                      value={line.description}
                      onChange={(event) =>
                        setLines((current) =>
                          current.map((row, rowIndex) =>
                            rowIndex === index ? { ...row, description: event.target.value } : row
                          )
                        )
                      }
                    />
                  </div>
                  <div className="col-span-4 sm:col-span-2">
                    <Input
                      type="number"
                      min={0.01}
                      step="0.01"
                      aria-label="Quantité"
                      value={line.quantity}
                      onChange={(event) =>
                        setLines((current) =>
                          current.map((row, rowIndex) =>
                            rowIndex === index ? { ...row, quantity: Number(event.target.value) } : row
                          )
                        )
                      }
                    />
                  </div>
                  <div className="col-span-4 sm:col-span-2">
                    <Input
                      type="number"
                      min={0}
                      step="0.01"
                      aria-label="Prix unitaire"
                      value={line.unitPrice}
                      onChange={(event) =>
                        setLines((current) =>
                          current.map((row, rowIndex) =>
                            rowIndex === index ? { ...row, unitPrice: Number(event.target.value) } : row
                          )
                        )
                      }
                    />
                  </div>
                  <div className="col-span-3 sm:col-span-2">
                    <Input
                      type="number"
                      min={0}
                      max={100}
                      aria-label="TVA (%)"
                      value={line.taxRate}
                      onChange={(event) =>
                        setLines((current) =>
                          current.map((row, rowIndex) =>
                            rowIndex === index ? { ...row, taxRate: Number(event.target.value) } : row
                          )
                        )
                      }
                    />
                  </div>
                  <div className="col-span-1 flex justify-end">
                    <Button
                      type="button"
                      size="icon-xs"
                      variant="ghost"
                      aria-label="Supprimer la ligne"
                      disabled={lines.length <= 1}
                      onClick={() => setLines((current) => current.filter((_, rowIndex) => rowIndex !== index))}
                    >
                      <Trash2 className="size-3" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="doc-discount">Remise ({currency})</Label>
              <Input
                id="doc-discount"
                type="number"
                min={0}
                step="0.01"
                value={docDiscount}
                onChange={(event) => setDocDiscount(event.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="doc-due">Échéance</Label>
              <Input id="doc-due" name="dueDate" type="date" />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="doc-status">Statut</Label>
              <Select id="doc-status" name="status" defaultValue="DRAFT">
                <option value="DRAFT">Brouillon</option>
                <option value="SENT">Envoyer au client</option>
              </Select>
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="doc-notes">Notes</Label>
            <Textarea id="doc-notes" name="notes" rows={2} maxLength={2000} placeholder="Conditions, référence, mention… (optionnel)" />
          </div>

          <div className="rounded-xl border border-border bg-muted/60 px-3.5 py-2.5 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Sous-total</span>
              <span className="font-medium">{formatCurrency(lineTotals.subtotal, currency)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">TVA</span>
              <span className="font-medium">{formatCurrency(lineTotals.taxTotal, currency)}</span>
            </div>
            <div className="mt-1 flex justify-between border-t border-border pt-1.5 text-base">
              <span className="font-semibold">Total</span>
              <span className="font-bold text-primary">{formatCurrency(lineTotals.total, currency)}</span>
            </div>
          </div>

          {createDocState.error ? (
            <p role="alert" className="rounded-lg bg-destructive/10 px-3.5 py-2.5 text-sm font-medium text-destructive">
              {createDocState.error}
            </p>
          ) : null}

          <div className="flex items-center justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setDocumentOpen(false)}>
              Annuler
            </Button>
            <FormButton pendingLabel="Création du document…">Créer le document</FormButton>
          </div>
        </form>
      </Dialog>

      {/* --------------------------------------------------- Dialog : nouveau client */}
      <Dialog
        open={customerOpen}
        onClose={() => setCustomerOpen(false)}
        title="Nouveau client"
        description="L'e-mail est utilisé pour l'envoi des documents et des relances."
      >
        <form action={customerFormAction} className="flex flex-col gap-4">
          <input type="hidden" name="organizationId" value={organizationId} />
          <input type="hidden" name="isProspect" value="false" />

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="customer-name">Nom du contact *</Label>
            <Input id="customer-name" name="name" required minLength={2} maxLength={100} placeholder="Ex. Fatou Ndiaye" />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="customer-company">Entreprise</Label>
            <Input id="customer-company" name="companyName" maxLength={120} placeholder="Optionnel" />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="customer-email">E-mail</Label>
              <Input id="customer-email" name="email" type="email" placeholder="client@exemple.com" />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="customer-phone">Téléphone</Label>
              <Input id="customer-phone" name="phone" type="tel" maxLength={30} />
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="customer-address">Adresse</Label>
            <Input id="customer-address" name="address" maxLength={300} placeholder="Optionnel" />
          </div>
          <label className="flex items-center gap-2 text-sm">
            <Switch
              checked={false}
              onCheckedChange={(checked) => {
                const hidden = document.querySelector<HTMLInputElement>('input[name="isProspect"]')
                if (hidden) hidden.value = String(checked)
              }}
              ariaLabel="Marquer comme prospect"
            />
            Marquer comme prospect (pas encore client facturé)
          </label>

          {customerState.error ? (
            <p role="alert" className="rounded-lg bg-destructive/10 px-3.5 py-2.5 text-sm font-medium text-destructive">
              {customerState.error}
            </p>
          ) : null}

          <div className="flex items-center justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setCustomerOpen(false)}>
              Annuler
            </Button>
            <FormButton pendingLabel="Enregistrement…">Ajouter au CRM</FormButton>
          </div>
        </form>
      </Dialog>

      {/* -------------------------------------------------- Dialog : nouvelle dépense */}
      <Dialog
        open={expenseOpen}
        onClose={() => setExpenseOpen(false)}
        title="Nouvelle dépense"
        description="Les dépenses alimentent la prévision de trésorerie."
      >
        <form action={expenseFormAction} className="flex flex-col gap-4">
          <input type="hidden" name="organizationId" value={organizationId} />

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="expense-title">Intitulé *</Label>
            <Input id="expense-title" name="title" required minLength={2} maxLength={120} placeholder="Ex. Abonnement serveur" />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="expense-category">Catégorie</Label>
              <Select id="expense-category" name="category" defaultValue="Autre">
                {EXPENSE_CATEGORIES.map((category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="expense-amount">Montant ({currency}) *</Label>
              <Input id="expense-amount" name="amount" type="number" min={0.01} step="0.01" required />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="expense-date">Date *</Label>
              <Input
                id="expense-date"
                name="date"
                type="date"
                required
                defaultValue={new Date().toISOString().slice(0, 10)}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="expense-receipt">Lien du justificatif</Label>
              <Input id="expense-receipt" name="receiptUrl" type="url" placeholder="Optionnel" />
            </div>
          </div>

          {expenseState.error ? (
            <p role="alert" className="rounded-lg bg-destructive/10 px-3.5 py-2.5 text-sm font-medium text-destructive">
              {expenseState.error}
            </p>
          ) : null}

          <div className="flex items-center justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setExpenseOpen(false)}>
              Annuler
            </Button>
            <FormButton pendingLabel="Enregistrement…">Enregistrer la dépense</FormButton>
          </div>
        </form>
      </Dialog>

      {/* --------------------------------------------------- Dialog : encaissement */}
      <Dialog
        open={paymentTarget !== null}
        onClose={() => setPaymentTarget(null)}
        title={paymentTarget ? `Encaisser ${paymentTarget.number}` : "Encaissement"}
        description={`Montant attendu : ${paymentTarget ? formatCurrency(paymentTarget.total, paymentTarget.currency) : ""}`}
      >
        {paymentTarget ? (
          <form action={paymentFormAction} className="flex flex-col gap-4">
            <input type="hidden" name="organizationId" value={organizationId} />
            <input type="hidden" name="invoiceId" value={paymentTarget.id} />

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="payment-method">Mode de paiement</Label>
              <Select id="payment-method" name="paymentMethod" defaultValue="BANK_TRANSFER">
                <option value="CASH">Espèces</option>
                <option value="BANK_TRANSFER">Virement bancaire</option>
                <option value="CARD">Carte bancaire</option>
                <option value="MOBILE_MONEY">Mobile Money</option>
              </Select>
            </div>

            <div className="flex items-center justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setPaymentTarget(null)}>
                Annuler
              </Button>
              <FormButton pendingLabel="Enregistrement…">Confirmer l&apos;encaissement</FormButton>
            </div>
          </form>
        ) : null}
      </Dialog>

      {/* --------------------------------------------------- Dialog : relance IA */}
      <Dialog
        open={reminderTarget !== null}
        onClose={() => setReminderTarget(null)}
        title={reminderTarget ? `Relance — ${reminderTarget.number}` : "Relance IA"}
        description="OVYXORA AI rédige la relance : ajustez le ton puis envoyez."
        className="max-w-2xl"
      >
        {reminderTarget ? (
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant={reminderTone === "courtois" ? "default" : "outline"}
                disabled={pendingAction}
                onClick={() => {
                  const formData = new FormData()
                  formData.set("organizationId", organizationId)
                  formData.set("invoiceId", reminderTarget.id)
                  formData.set("tone", "courtois")
                  setReminderTone("courtois")
                  previewAction(formData)
                }}
              >
                <Bot className="size-3.5" />
                Ton courtois
              </Button>
              <Button
                type="button"
                size="sm"
                variant={reminderTone === "ferme" ? "default" : "outline"}
                disabled={pendingAction}
                onClick={() => {
                  const formData = new FormData()
                  formData.set("organizationId", organizationId)
                  formData.set("invoiceId", reminderTarget.id)
                  formData.set("tone", "ferme")
                  setReminderTone("ferme")
                  previewAction(formData)
                }}
              >
                <Bot className="size-3.5" />
                Ton ferme
              </Button>
              {reminderSubject ? (
                <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                  Brouillon prêt : relisez et adaptez avant envoi.
                </span>
              ) : null}
            </div>

            <form action={sendFormAction} className="flex flex-col gap-4">
              <input type="hidden" name="organizationId" value={organizationId} />
              <input type="hidden" name="invoiceId" value={reminderTarget.id} />
              <input type="hidden" name="tone" value={reminderTone} />

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="reminder-subject">Objet *</Label>
                <Input
                  id="reminder-subject"
                  name="subject"
                  required
                  minLength={3}
                  maxLength={200}
                  value={reminderSubject}
                  onChange={(event) => setReminderSubject(event.target.value)}
                  placeholder="Générez d'abord le brouillon IA"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="reminder-body">Message *</Label>
                <Textarea
                  id="reminder-body"
                  name="body"
                  required
                  minLength={20}
                  rows={9}
                  maxLength={6000}
                  value={reminderBody}
                  onChange={(event) => setReminderBody(event.target.value)}
                  placeholder="Générez d'abord le brouillon IA"
                />
              </div>

              {sendState.error ? (
                <p role="alert" className="rounded-lg bg-destructive/10 px-3.5 py-2.5 text-sm font-medium text-destructive">
                  {sendState.error}
                </p>
              ) : null}

              <div className="flex items-center justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setReminderTarget(null)}>
                  Annuler
                </Button>
                <FormButton pendingLabel="Envoi de la relance…" className="gap-2">
                  <MailPlus className="size-4" />
                  Envoyer la relance
                </FormButton>
              </div>
            </form>
          </div>
        ) : null}
      </Dialog>

      {/* ------------------------------- Dialog : décision de dépense (Étape 4) */}
      <Dialog
        open={expenseDecisionTarget !== null}
        onClose={() => setExpenseDecisionTarget(null)}
        title={
          expenseDecisionTarget
            ? expenseDecisionTarget.decision === "APPROVED"
              ? `Valider — ${expenseDecisionTarget.expense.title}`
              : `Rejeter — ${expenseDecisionTarget.expense.title}`
            : "Décision de validation"
        }
        description={
          expenseDecisionTarget
            ? `${formatCurrency(expenseDecisionTarget.expense.amount, expenseDecisionTarget.expense.currency)} · soumise par ${expenseDecisionTarget.expense.recordedByName} — l'auto-validation est interdite.`
            : ""
        }
      >
        {expenseDecisionTarget ? (
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault()
              startAction(async () => {
                const formData = new FormData()
                formData.set("organizationId", organizationId)
                formData.set("expenseId", expenseDecisionTarget.expense.id)
                formData.set("decision", expenseDecisionTarget.decision)
                formData.set("note", expenseDecisionNote)
                const result = await decideExpenseApprovalAction(INITIAL_CASHFLOW_STATE, formData)
                if (result.error) {
                  setFeedback({ kind: "error", message: result.error })
                } else if (result.success) {
                  setExpenseDecisionTarget(null)
                  setExpenseDecisionNote("")
                  setFeedback({ kind: "success", message: result.success })
                  router.refresh()
                }
              })
            }}
          >
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="expense-decision-note">Note de décision (optionnelle)</Label>
              <Textarea
                id="expense-decision-note"
                rows={3}
                maxLength={500}
                value={expenseDecisionNote}
                onChange={(event) => setExpenseDecisionNote(event.target.value)}
                placeholder="Justification, référence budgétaire, motif de rejet…"
              />
            </div>

            <div className="flex items-center justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setExpenseDecisionTarget(null)}>
                Annuler
              </Button>
              <FormButton
                pendingLabel="Enregistrement de la décision…"
                className={expenseDecisionTarget.decision === "REJECTED" ? "bg-destructive text-white hover:bg-destructive/90" : ""}
              >
                {expenseDecisionTarget.decision === "APPROVED" ? "Confirmer la validation" : "Confirmer le rejet"}
              </FormButton>
            </div>
          </form>
        ) : null}
      </Dialog>

      {/* ------------------------------------- Dialog : émission d'un avoir (Étape 4) */}
      <Dialog
        open={creditNoteTarget !== null}
        onClose={() => setCreditNoteTarget(null)}
        title={creditNoteTarget ? `Émettre un avoir — ${creditNoteTarget.number}` : "Émettre un avoir"}
        description={
          creditNoteTarget
            ? `Total de la facture : ${formatCurrency(creditNoteTarget.total, creditNoteTarget.currency)} — un document AVO- sera numéroté et rattaché à cette facture.`
            : ""
        }
      >
        {creditNoteTarget ? (
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault()
              startAction(async () => {
                const formData = new FormData()
                formData.set("organizationId", organizationId)
                formData.set("invoiceId", creditNoteTarget.id)
                formData.set("amount", creditNoteAmount)
                formData.set("reason", creditNoteReason)
                const result = await createCreditNoteAction(INITIAL_CASHFLOW_STATE, formData)
                if (result.error) {
                  setFeedback({ kind: "error", message: result.error })
                } else if (result.success) {
                  setCreditNoteTarget(null)
                  setCreditNoteAmount("")
                  setCreditNoteReason("")
                  setFeedback({ kind: "success", message: result.success })
                  router.refresh()
                }
              })
            }}
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="credit-note-amount">Montant de l&apos;avoir *</Label>
                <Input
                  id="credit-note-amount"
                  type="number"
                  min={0.01}
                  max={creditNoteTarget.total}
                  step="0.01"
                  required
                  value={creditNoteAmount}
                  onChange={(event) => setCreditNoteAmount(event.target.value)}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="credit-note-reason">Motif *</Label>
                <Input
                  id="credit-note-reason"
                  required
                  minLength={3}
                  maxLength={200}
                  value={creditNoteReason}
                  onChange={(event) => setCreditNoteReason(event.target.value)}
                  placeholder="Ex. Annulation prestation, remise commerciale…"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setCreditNoteTarget(null)}>
                Annuler
              </Button>
              <FormButton pendingLabel="Émission de l'avoir…">Émettre l&apos;avoir</FormButton>
            </div>
          </form>
        ) : null}
      </Dialog>

      {/* ------------------------------ Dialog : encaissement partiel (Étape 4) */}
      <Dialog
        open={partialPaymentTarget !== null}
        onClose={() => setPartialPaymentTarget(null)}
        title={partialPaymentTarget ? `Encaissement partiel — ${partialPaymentTarget.number}` : "Encaissement partiel"}
        description={
          partialPaymentTarget
            ? `Solde restant : ${formatCurrency(partialPaymentTarget.total - partialPaymentTarget.paidAmount, partialPaymentTarget.currency)} — un reçu numéroté est émis pour chaque règlement.`
            : ""
        }
      >
        {partialPaymentTarget ? (
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault()
              // Valeur lue de manière synchrone : event.currentTarget n'est plus
              // disponible dans la closure asynchrone de la transition.
              const methodValue =
                (event.currentTarget.elements.namedItem("method") as HTMLInputElement | null)?.value ?? "BANK_TRANSFER"
              startAction(async () => {
                const formData = new FormData()
                formData.set("organizationId", organizationId)
                formData.set("invoiceId", partialPaymentTarget.id)
                formData.set("amount", partialAmount)
                formData.set("method", methodValue)
                formData.set("reference", partialReference)
                formData.set("notes", partialNotes)
                const result = await recordPartialPaymentAction(INITIAL_CASHFLOW_STATE, formData)
                if (result.error) {
                  setFeedback({ kind: "error", message: result.error })
                } else if (result.success) {
                  setPartialPaymentTarget(null)
                  setPartialAmount("")
                  setPartialReference("")
                  setPartialNotes("")
                  setFeedback({ kind: "success", message: result.success })
                  router.refresh()
                }
              })
            }}
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="partial-amount">Montant encaissé *</Label>
                <Input
                  id="partial-amount"
                  type="number"
                  min={0.01}
                  max={partialPaymentTarget.total - partialPaymentTarget.paidAmount}
                  step="0.01"
                  required
                  value={partialAmount}
                  onChange={(event) => setPartialAmount(event.target.value)}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="partial-method">Mode de règlement</Label>
                <Select id="partial-method" name="method" defaultValue="BANK_TRANSFER">
                  <option value="CASH">Espèces</option>
                  <option value="BANK_TRANSFER">Virement bancaire</option>
                  <option value="CARD">Carte bancaire</option>
                  <option value="MOBILE_MONEY">Mobile Money</option>
                </Select>
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="partial-reference">
                Référence de transaction <span className="text-xs font-normal text-muted-foreground">(optionnelle)</span>
              </Label>
              <Input
                id="partial-reference"
                maxLength={120}
                value={partialReference}
                onChange={(event) => setPartialReference(event.target.value)}
                placeholder="Mobile Money, chèque, virement…"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="partial-notes">Note interne (optionnelle)</Label>
              <Textarea
                id="partial-notes"
                rows={2}
                maxLength={500}
                value={partialNotes}
                onChange={(event) => setPartialNotes(event.target.value)}
              />
            </div>

            <div className="flex items-center justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setPartialPaymentTarget(null)}>
                Annuler
              </Button>
              <FormButton pendingLabel="Enregistrement du règlement…">Enregistrer le règlement</FormButton>
            </div>
          </form>
        ) : null}
      </Dialog>
    </div>
  )
}
