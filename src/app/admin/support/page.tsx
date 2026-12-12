import Link from "next/link"
import { Search } from "lucide-react"
import { prisma } from "@/lib/prisma"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select } from "@/components/ui/select"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { formatDateTime } from "@/lib/format"
import {
  TICKET_CATEGORY_LABELS,
  TICKET_PRIORITY_BADGE_VARIANTS,
  TICKET_PRIORITY_LABELS,
  TICKET_PRIORITY_VALUES,
  TICKET_STATUS_BADGE_VARIANTS,
  TICKET_STATUS_LABELS,
  TICKET_STATUS_VALUES,
} from "@/lib/support-labels"

/**
 * ===========================================================================
 * OVYXORA — Centre de support plateforme : liste des tickets (Étape 2)
 * ---------------------------------------------------------------------------
 * File de tickets ouverte par les utilisateurs OVYXORA (Business & Connect),
 * filtrable par statut, priorité et recherche texte. Accessible à tout le
 * staff plateforme ; les capacités fines (répondre, assigner) sont contrôlées
 * dans la page de détail et les actions serveur.
 * ===========================================================================
 */

const PAGE_SIZE = 25

interface AdminSupportPageProps {
  searchParams: Promise<{ q?: string; status?: string; priority?: string; page?: string }>
}

export default async function AdminSupportPage({ searchParams }: AdminSupportPageProps) {
  const params = await searchParams
  const q = (params.q ?? "").trim()
  const statusFilter = TICKET_STATUS_VALUES.includes(params.status as (typeof TICKET_STATUS_VALUES)[number])
    ? params.status!
    : ""
  const priorityFilter = TICKET_PRIORITY_VALUES.includes(
    params.priority as (typeof TICKET_PRIORITY_VALUES)[number]
  )
    ? params.priority!
    : ""
  const page = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1)

  const where = {
    AND: [
      q ? { subject: { contains: q, mode: "insensitive" as const } } : {},
      statusFilter ? { status: statusFilter } : {},
      priorityFilter ? { priority: priorityFilter } : {},
    ],
  }

  const [tickets, total, statusCounts] = await Promise.all([
    prisma.supportTicket.findMany({
      where,
      orderBy: [{ priority: "desc" }, { createdAt: "desc" }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: {
        creator: { select: { name: true, email: true } },
        organization: { select: { name: true } },
        assignee: { select: { name: true } },
        _count: { select: { messages: true } },
      },
    }),
    prisma.supportTicket.count({ where }),
    prisma.supportTicket.groupBy({ by: ["status"], _count: { _all: true } }),
  ])

  const countByStatus = new Map(statusCounts.map((row) => [row.status, row._count._all]))
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  function buildPageHref(nextPage: number): string {
    const search = new URLSearchParams()
    if (q) search.set("q", q)
    if (statusFilter) search.set("status", statusFilter)
    if (priorityFilter) search.set("priority", priorityFilter)
    search.set("page", String(nextPage))
    return `/admin/support?${search.toString()}`
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold">Centre de support</h1>
        <p className="text-sm text-muted-foreground">
          {TICKET_STATUS_VALUES.map(
            (status) => `${countByStatus.get(status) ?? 0} ${TICKET_STATUS_LABELS[status].toLowerCase()}`
          ).join(" · ")}
        </p>
      </div>

      {/* Filtres */}
      <Card>
        <CardContent className="pt-6">
          <form method="GET" className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="flex-1 space-y-1.5">
              <label htmlFor="q" className="text-xs font-medium text-muted-foreground">
                Recherche dans les sujets
              </label>
              <Input id="q" name="q" type="search" defaultValue={q} placeholder="ex. facture" />
            </div>
            <div className="space-y-1.5 sm:w-44">
              <label htmlFor="status" className="text-xs font-medium text-muted-foreground">
                Statut
              </label>
              <Select id="status" name="status" defaultValue={statusFilter}>
                <option value="">Tous</option>
                {TICKET_STATUS_VALUES.map((status) => (
                  <option key={status} value={status}>
                    {TICKET_STATUS_LABELS[status]}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1.5 sm:w-40">
              <label htmlFor="priority" className="text-xs font-medium text-muted-foreground">
                Priorité
              </label>
              <Select id="priority" name="priority" defaultValue={priorityFilter}>
                <option value="">Toutes</option>
                {TICKET_PRIORITY_VALUES.map((priority) => (
                  <option key={priority} value={priority}>
                    {TICKET_PRIORITY_LABELS[priority]}
                  </option>
                ))}
              </Select>
            </div>
            <Button type="submit" variant="outline" className="sm:w-auto">
              <Search className="size-4" /> Filtrer
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Tableau */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold">
            {total} ticket{total > 1 ? "s" : ""} — page {page} / {totalPages}
          </CardTitle>
        </CardHeader>
        <CardContent className="px-0 pb-0">
          {tickets.length === 0 ? (
            <p className="px-6 pb-6 text-sm text-muted-foreground">Aucun ticket ne correspond à ces critères.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Sujet</TableHead>
                  <TableHead>Catégorie</TableHead>
                  <TableHead>Priorité</TableHead>
                  <TableHead>Statut</TableHead>
                  <TableHead>Assigné à</TableHead>
                  <TableHead>Reçu le</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {tickets.map((ticket) => (
                  <TableRow key={ticket.id}>
                    <TableCell className="max-w-72">
                      <Link href={`/admin/support/${ticket.id}`} className="block truncate font-medium hover:underline">
                        {ticket.subject}
                      </Link>
                      <p className="truncate text-xs text-muted-foreground">
                        {ticket.creator.name} ({ticket.creator.email})
                        {ticket.organization ? ` · ${ticket.organization.name}` : ""}
                        {` · ${ticket._count.messages} message(s)`}
                      </p>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline">{TICKET_CATEGORY_LABELS[ticket.category] ?? ticket.category}</Badge>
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
                    <TableCell className="text-sm">
                      {ticket.assignee?.name ?? <span className="text-muted-foreground">Non assigné</span>}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                      {formatDateTime(ticket.createdAt)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Pagination */}
      {totalPages > 1 ? (
        <div className="flex items-center justify-between">
          {page > 1 ? (
            <Link href={buildPageHref(page - 1)} className="text-sm font-medium text-amber-600 hover:underline">
              ← Précédente
            </Link>
          ) : (
            <span />
          )}
          {page < totalPages ? (
            <Link href={buildPageHref(page + 1)} className="text-sm font-medium text-amber-600 hover:underline">
              Suivante →
            </Link>
          ) : (
            <span />
          )}
        </div>
      ) : null}
    </div>
  )
}
