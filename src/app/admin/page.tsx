import Link from "next/link"
import { Building2, LifeBuoy, ShieldAlert, TrendingUp, Users } from "lucide-react"
import { prisma } from "@/lib/prisma"
import { getPlatformStaffUser } from "@/lib/admin-session"
import { hasPlatformCapability } from "@/lib/security/rbac"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { formatCurrency, formatDateTime } from "@/lib/format"
import {
  ORGANIZATION_STATUS_LABELS,
  TICKET_PRIORITY_BADGE_VARIANTS,
  TICKET_PRIORITY_LABELS,
  TICKET_STATUS_BADGE_VARIANTS,
  TICKET_STATUS_LABELS,
} from "@/lib/support-labels"

/**
 * ===========================================================================
 * OVYXORA — Tableau de bord de l'administration plateforme (Étape 2)
 * ---------------------------------------------------------------------------
 * Vue d'ensemble : comptes utilisateurs, espaces organisations, centre de
 * support et revenus SasPay confirmés (cette dernière carte réservée au
 * SUPER_ADMIN via la capacité platform_plans).
 * ===========================================================================
 */

export default async function AdminDashboardPage() {
  const staff = await getPlatformStaffUser()
  const canSeeRevenue = staff ? hasPlatformCapability(staff.platformRole, "platform_plans") : false

  const [
    totalUsers,
    activeUsers,
    suspendedUsers,
    totalOrgs,
    suspendedOrgs,
    openTickets,
    urgentTickets,
    unassignedTickets,
    recentTickets,
    recentOrgs,
    recentAudit,
    completedByCurrency,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.user.count({ where: { status: "ACTIVE" } }),
    prisma.user.count({ where: { status: "SUSPENDED" } }),
    prisma.organization.count(),
    prisma.organization.count({ where: { status: "SUSPENDED" } }),
    prisma.supportTicket.count({ where: { status: { in: ["OPEN", "IN_PROGRESS", "WAITING_CUSTOMER"] } } }),
    prisma.supportTicket.count({ where: { priority: "URGENT", status: { in: ["OPEN", "IN_PROGRESS", "WAITING_CUSTOMER"] } } }),
    prisma.supportTicket.count({ where: { assignedToId: null, status: { in: ["OPEN", "IN_PROGRESS", "WAITING_CUSTOMER"] } } }),
    prisma.supportTicket.findMany({
      orderBy: { createdAt: "desc" },
      take: 6,
      include: { creator: { select: { name: true, email: true } }, organization: { select: { name: true } } },
    }),
    prisma.organization.findMany({
      orderBy: { createdAt: "desc" },
      take: 6,
      include: { owner: { select: { name: true, email: true } }, _count: { select: { members: true } } },
    }),
    prisma.auditLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 8,
      where: { action: { startsWith: "PLATFORM_" } },
      include: { user: { select: { name: true } } },
    }),
    canSeeRevenue
      ? prisma.paymentTransaction.groupBy({
          by: ["currency"],
          where: { status: "COMPLETED" },
          _sum: { amount: true },
          _count: { _all: true },
        })
      : Promise.resolve([]),
  ])

  const revenueByCurrency = new Map(
    completedByCurrency.map((row) => [
      row.currency,
      { amount: row._sum.amount ?? 0, count: row._count._all },
    ])
  )
  const revenueOrder = ["FCFA", "EUR", "USD"].filter((currency) => revenueByCurrency.has(currency))

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold">Tableau de bord plateforme</h1>
        <p className="text-sm text-muted-foreground">
          Vue d&apos;ensemble des comptes, des espaces organisations et du support OVYXORA.
        </p>
      </div>

      {/* Compteurs */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Utilisateurs</CardTitle>
            <Users className="size-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{totalUsers}</p>
            <p className="text-xs text-muted-foreground">
              {activeUsers} actifs · {suspendedUsers} suspendus
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Organisations</CardTitle>
            <Building2 className="size-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{totalOrgs}</p>
            <p className="text-xs text-muted-foreground">
              {suspendedOrgs} suspendue{suspendedOrgs > 1 ? "s" : ""} · {totalOrgs - suspendedOrgs} active
              {totalOrgs - suspendedOrgs > 1 ? "s" : ""}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Tickets actifs</CardTitle>
            <LifeBuoy className="size-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{openTickets}</p>
            <p className="text-xs text-muted-foreground">
              {urgentTickets} urgent{urgentTickets > 1 ? "s" : ""} · {unassignedTickets} non assigné
              {unassignedTickets > 1 ? "s" : ""}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Revenus SasPay</CardTitle>
            <TrendingUp className="size-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            {canSeeRevenue ? (
              <>
                <p className="text-2xl font-bold">
                  {revenueOrder.length > 0
                    ? formatCurrency(revenueByCurrency.get(revenueOrder[0])!.amount, revenueOrder[0])
                    : formatCurrency(0, "FCFA")}
                </p>
                <p className="text-xs text-muted-foreground">
                  {revenueOrder
                    .slice(1)
                    .map((currency) => `${formatCurrency(revenueByCurrency.get(currency)!.amount, currency)}`)
                    .join(" · ") || "Transactions confirmées uniquement"}
                </p>
              </>
            ) : (
              <>
                <p className="text-2xl font-bold text-muted-foreground">—</p>
                <p className="text-xs text-muted-foreground">Réservé au super administrateur</p>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        {/* Derniers tickets */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
            <CardTitle className="text-sm font-semibold">Derniers tickets support</CardTitle>
            <Link href="/admin/support" className="text-xs font-medium text-amber-600 hover:underline">
              Tout voir
            </Link>
          </CardHeader>
          <CardContent className="px-0 pb-0">
            {recentTickets.length === 0 ? (
              <p className="px-6 pb-6 text-sm text-muted-foreground">Aucun ticket pour le moment.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Sujet</TableHead>
                    <TableHead>Priorité</TableHead>
                    <TableHead>Statut</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {recentTickets.map((ticket) => (
                    <TableRow key={ticket.id}>
                      <TableCell className="max-w-56">
                        <Link
                          href={`/admin/support/${ticket.id}`}
                          className="block truncate font-medium hover:underline"
                        >
                          {ticket.subject}
                        </Link>
                        <p className="truncate text-xs text-muted-foreground">
                          {ticket.organization?.name ?? ticket.creator.name} · {formatDateTime(ticket.createdAt)}
                        </p>
                      </TableCell>
                      <TableCell>
                        <Badge variant={TICKET_PRIORITY_BADGE_VARIANTS[ticket.priority] ?? "muted"}>
                          {TICKET_PRIORITY_LABELS[ticket.priority] ?? ticket.priority}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Badge variant={TICKET_STATUS_BADGE_VARIANTS[ticket.status] ?? "muted"}>
                          {TICKET_STATUS_LABELS[ticket.status] ?? ticket.status}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        {/* Dernières organisations */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
            <CardTitle className="text-sm font-semibold">Dernières organisations</CardTitle>
            <Link href="/admin/organizations" className="text-xs font-medium text-amber-600 hover:underline">
              Tout voir
            </Link>
          </CardHeader>
          <CardContent className="px-0 pb-0">
            {recentOrgs.length === 0 ? (
              <p className="px-6 pb-6 text-sm text-muted-foreground">Aucune organisation pour le moment.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Organisation</TableHead>
                    <TableHead>Membres</TableHead>
                    <TableHead>Statut</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {recentOrgs.map((organization) => (
                    <TableRow key={organization.id}>
                      <TableCell className="max-w-56">
                        <Link
                          href={`/admin/organizations/${organization.id}`}
                          className="block truncate font-medium hover:underline"
                        >
                          {organization.name}
                        </Link>
                        <p className="truncate text-xs text-muted-foreground">
                          {organization.owner.email} · plan {organization.plan}
                        </p>
                      </TableCell>
                      <TableCell className="text-sm">{organization._count.members}</TableCell>
                      <TableCell>
                        <Badge variant={organization.status === "ACTIVE" ? "success" : "danger"}>
                          {ORGANIZATION_STATUS_LABELS[organization.status] ?? organization.status}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Journal plateforme récent */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
          <CardTitle className="flex items-center gap-2 text-sm font-semibold">
            <ShieldAlert className="size-4 text-amber-500" />
            Journal plateforme récent
          </CardTitle>
        </CardHeader>
        <CardContent className="px-0 pb-0">
          {recentAudit.length === 0 ? (
            <p className="px-6 pb-6 text-sm text-muted-foreground">
              Aucune opération plateforme enregistrée pour le moment.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Action</TableHead>
                  <TableHead>Acteur</TableHead>
                  <TableHead>Entité</TableHead>
                  <TableHead>Date</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {recentAudit.map((entry) => (
                  <TableRow key={entry.id}>
                    <TableCell className="max-w-72">
                      <Badge variant="navy" className="text-[10px]">
                        {entry.action}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-sm">{entry.user?.name ?? "—"}</TableCell>
                    <TableCell className="max-w-48 truncate text-xs text-muted-foreground">
                      {entry.entityType ?? "—"} {entry.entityId ? `· ${entry.entityId.slice(0, 12)}…` : ""}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                      {formatDateTime(entry.createdAt)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
