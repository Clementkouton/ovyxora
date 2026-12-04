import Link from "next/link"
import { redirect } from "next/navigation"
import {
  ArrowRight,
  CalendarCheck,
  CircleAlert,
  FileText,
  MessageCircle,
  Receipt,
  TrendingUp,
  UsersRound,
} from "lucide-react"
import { prisma } from "@/lib/prisma"
import { getActiveWorkspace } from "@/lib/workspace-context"
import { isModuleType, parseJsonArray, type ModuleType } from "@/lib/rbac-core"
import { formatCurrency, formatDateTime } from "@/lib/format"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"

/**
 * ===========================================================================
 * OVYXORA — Tableau de bord Business
 * ---------------------------------------------------------------------------
 * KPI temps réel des modules activés de l'organisation active : offres et
 * candidatures (Talent AI), encaissements et impayés (CashFlow AI), rendez-
 * vous à venir (BooklyPro). Chaque carte renvoie vers l'espace du module.
 * ===========================================================================
 */

export const metadata = { title: "Tableau de bord" }

export default async function BusinessDashboardPage() {
  const workspace = await getActiveWorkspace({ redirectTo: "/business/dashboard" })
  const { user, organization } = workspace

  if (!user.emailVerified) {
    redirect(`/verify-email?email=${encodeURIComponent(user.email)}`)
  }

  const activeModules = parseJsonArray(organization.activeModules).filter(isModuleType)
  const has = (moduleType: ModuleType) => activeModules.includes(moduleType)
  const currency = organization.currency
  const organizationId = organization.id

  const [publishedOffers, newApplications, interviews] = await Promise.all([
    has("TALENT_AI")
      ? prisma.jobOffer.count({ where: { organizationId, status: "PUBLISHED" } })
      : Promise.resolve(0),
    has("TALENT_AI")
      ? prisma.application.count({ where: { organizationId, status: "NEW" } })
      : Promise.resolve(0),
    has("TALENT_AI")
      ? prisma.application.count({ where: { organizationId, status: "INTERVIEW" } })
      : Promise.resolve(0),
  ])

  let unpaidInvoices: Array<{ number: string; type: string; total: number; dueDate: Date | null }> = []
  let paidAmount = 0
  let expenseAmount = 0
  let upcomingBookings: Array<{
    id: string
    status: string
    startTime: Date
    service: { title: string }
    client: { name: string }
  }> = []
  let latestApplications: Array<{
    id: string
    aiScore: number
    createdAt: Date
    jobOffer: { title: string }
    candidate: { name: string }
  }> = []

  if (has("CASHFLOW_AI")) {
    const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1)
    const [invoices, paid, expenses] = await Promise.all([
      prisma.invoice.findMany({
        where: { organizationId, status: { in: ["SENT", "OVERDUE"] } },
        select: { total: true, dueDate: true, number: true, type: true },
        orderBy: { createdAt: "desc" },
        take: 5,
      }),
      prisma.invoice.aggregate({
        where: { organizationId, status: "PAID", paidAt: { gte: monthStart } },
        _sum: { total: true },
      }),
      prisma.expense.aggregate({
        where: { organizationId, date: { gte: monthStart } },
        _sum: { amount: true },
      }),
    ])
    unpaidInvoices = invoices
    paidAmount = paid._sum?.total ?? 0
    expenseAmount = expenses._sum?.amount ?? 0
  }

  if (has("BOOKLY_PRO")) {
    upcomingBookings = await prisma.booking.findMany({
      where: {
        organizationId,
        status: { in: ["PENDING", "CONFIRMED"] },
        startTime: { gte: new Date() },
      },
      include: {
        service: { select: { title: true } },
        client: { select: { name: true } },
      },
      orderBy: { startTime: "asc" },
      take: 5,
    })
  }

  if (has("TALENT_AI")) {
    latestApplications = await prisma.application.findMany({
      where: { organizationId },
      include: {
        jobOffer: { select: { title: true } },
        candidate: { select: { name: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 4,
    })
  }

  const unpaidTotal = unpaidInvoices.reduce((sum, invoice) => sum + invoice.total, 0)

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <div>
        <h1 className="text-xl font-bold sm:text-2xl">Bonjour {user.name.split(" ")[0]}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Voici l&apos;activité de {organization.name} aujourd&apos;hui.
        </p>
      </div>

      {/* KPI par modules */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {has("TALENT_AI") ? (
          <Card>
            <CardHeader className="flex-row items-center justify-between">
              <CardTitle className="text-sm text-muted-foreground">Offres publiées</CardTitle>
              <UsersRound className="size-4 text-primary" />
            </CardHeader>
            <CardContent className="flex items-end justify-between">
              <span className="text-3xl font-extrabold">{publishedOffers}</span>
              <Badge variant="amber">{newApplications} nouvelle(s) candidature(s)</Badge>
            </CardContent>
          </Card>
        ) : null}

        {has("TALENT_AI") ? (
          <Card>
            <CardHeader className="flex-row items-center justify-between">
              <CardTitle className="text-sm text-muted-foreground">Entretiens en cours</CardTitle>
              <FileText className="size-4 text-primary" />
            </CardHeader>
            <CardContent>
              <span className="text-3xl font-extrabold">{interviews}</span>
              <p className="mt-1 text-xs text-muted-foreground">candidatures au stade entretien</p>
            </CardContent>
          </Card>
        ) : null}

        {has("CASHFLOW_AI") ? (
          <Card>
            <CardHeader className="flex-row items-center justify-between">
              <CardTitle className="text-sm text-muted-foreground">Encaissé ce mois</CardTitle>
              <TrendingUp className="size-4 text-emerald-600" />
            </CardHeader>
            <CardContent>
              <span className="text-3xl font-extrabold">{formatCurrency(paidAmount, currency)}</span>
              <p className="mt-1 text-xs text-muted-foreground">
                Dépenses du mois : {formatCurrency(expenseAmount, currency)}
              </p>
            </CardContent>
          </Card>
        ) : null}

        {has("CASHFLOW_AI") ? (
          <Card>
            <CardHeader className="flex-row items-center justify-between">
              <CardTitle className="text-sm text-muted-foreground">Impayés</CardTitle>
              <CircleAlert className="size-4 text-destructive" />
            </CardHeader>
            <CardContent>
              <span className="text-3xl font-extrabold">{formatCurrency(unpaidTotal, currency)}</span>
              <p className="mt-1 text-xs text-muted-foreground">{unpaidInvoices.length} document(s) en attente</p>
            </CardContent>
          </Card>
        ) : null}

        {has("BOOKLY_PRO") ? (
          <Card>
            <CardHeader className="flex-row items-center justify-between">
              <CardTitle className="text-sm text-muted-foreground">Prochains rendez-vous</CardTitle>
              <CalendarCheck className="size-4 text-sky-600" />
            </CardHeader>
            <CardContent>
              <span className="text-3xl font-extrabold">{upcomingBookings.length}</span>
              <p className="mt-1 text-xs text-muted-foreground">à venir (confirmés ou en attente)</p>
            </CardContent>
          </Card>
        ) : null}

        <Card className="border-amber-200 bg-amber-50/60 dark:border-amber-500/30 dark:bg-amber-500/10">
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle className="text-sm text-muted-foreground">Copilote OVYXORA AI</CardTitle>
            <MessageCircle className="size-4 text-amber-600" />
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <p className="text-sm leading-relaxed text-foreground/80">
              Posez vos questions métier : recrutement, finance ou planning, selon vos permissions.
            </p>
            <Button asChild size="sm" className="self-start bg-amber-500 text-[#0f172a] hover:bg-amber-400">
              <Link href="/business/copilote">
                Ouvrir le copilote <ArrowRight className="size-3.5" />
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>

      {/* Impayés détaillés */}
      {has("CASHFLOW_AI") && unpaidInvoices.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>Documents à encaisser</CardTitle>
            <CardDescription>Devis et factures envoyés, en attente de paiement.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            {unpaidInvoices.map((invoice) => (
              <div key={invoice.number} className="flex items-center justify-between rounded-lg border border-border px-4 py-2.5">
                <div className="flex min-w-0 items-center gap-3">
                  <Badge variant={invoice.type === "QUOTE" ? "info" : "navy"}>
                    {invoice.type === "QUOTE" ? "Devis" : "Facture"}
                  </Badge>
                  <span className="truncate text-sm font-medium">{invoice.number}</span>
                </div>
                <div className="text-right">
                  <p className="text-sm font-semibold">{formatCurrency(invoice.total, currency)}</p>
                  <p className="text-[11px] text-muted-foreground">
                    Échéance : {formatDateTime(invoice.dueDate)}
                  </p>
                </div>
              </div>
            ))}
            <Button asChild size="sm" variant="ghost" className="self-start text-primary">
              <Link href="/business/cashflow">
                Voir CashFlow AI <ArrowRight className="size-3.5" />
              </Link>
            </Button>
          </CardContent>
        </Card>
      ) : null}

      {/* Prochains rendez-vous détaillés */}
      {has("BOOKLY_PRO") && upcomingBookings.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>Agenda à venir</CardTitle>
            <CardDescription>Les cinq prochains rendez-vous de votre organisation.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            {upcomingBookings.map((booking) => (
              <div key={booking.id} className="flex items-center justify-between rounded-lg border border-border px-4 py-2.5">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{booking.service.title}</p>
                  <p className="text-xs text-muted-foreground">Client : {booking.client.name}</p>
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  <span className="text-xs text-muted-foreground">{formatDateTime(booking.startTime)}</span>
                  <Badge variant={booking.status === "CONFIRMED" ? "success" : "warning"}>
                    {booking.status === "CONFIRMED" ? "Confirmé" : "En attente"}
                  </Badge>
                </div>
              </div>
            ))}
            <Button asChild size="sm" variant="ghost" className="self-start text-primary">
              <Link href="/business/bookly">
                Voir BooklyPro <ArrowRight className="size-3.5" />
              </Link>
            </Button>
          </CardContent>
        </Card>
      ) : null}

      {/* Dernières candidatures */}
      {has("TALENT_AI") && latestApplications.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>Dernières candidatures reçues</CardTitle>
            <CardDescription>Le scoring IA facilite votre présélection.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            {latestApplications.map((application) => (
              <div key={application.id} className="flex items-center justify-between rounded-lg border border-border px-4 py-2.5">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{application.candidate.name}</p>
                  <p className="truncate text-xs text-muted-foreground">Poste : {application.jobOffer.title}</p>
                </div>
                <Badge variant={application.aiScore >= 70 ? "success" : application.aiScore >= 40 ? "amber" : "muted"}>
                  Score IA : {application.aiScore}/100
                </Badge>
              </div>
            ))}
            <Button asChild size="sm" variant="ghost" className="self-start text-primary">
              <Link href="/business/talent">
                Voir Talent AI <ArrowRight className="size-3.5" />
              </Link>
            </Button>
          </CardContent>
        </Card>
      ) : null}

      {/* Modules non activés */}
      {activeModules.length < 4 ? (
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center gap-3 py-6 text-center">
            <Receipt className="size-5 text-muted-foreground" />
            <p className="text-sm text-muted-foreground">
              Des modules supplémentaires peuvent être activés à tout moment depuis les paramètres :
              Talent AI, CashFlow AI, BooklyPro et le copilote OVYXORA AI.
            </p>
            <Button asChild size="sm" variant="outline">
              <Link href="/business/settings">Gérer les modules</Link>
            </Button>
          </CardContent>
        </Card>
      ) : null}
    </div>
  )
}
