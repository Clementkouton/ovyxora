import Link from "next/link"
import { Search } from "lucide-react"
import { prisma } from "@/lib/prisma"
import { getPlatformStaffUser } from "@/lib/admin-session"
import { hasPlatformCapability } from "@/lib/security/rbac"
import { setOrganizationStatusAction } from "@/lib/actions/admin"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select } from "@/components/ui/select"
import { FormButton } from "@/components/ui/form-button"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { formatDate } from "@/lib/format"
import { ORGANIZATION_STATUS_LABELS } from "@/lib/support-labels"

/**
 * ===========================================================================
 * OVYXORA — Gestion des espaces organisations (Étape 2)
 * ---------------------------------------------------------------------------
 * Liste des organisations avec propriétaire, formule, abonnement et statut.
 * Suspension / réactivation d'un espace : capacité platform_orgs
 * (SUPER_ADMIN). La suspension bloque l'accès Business de toute l'équipe de
 * l'organisation (contrôlé dans session.ts / rbac.ts) et est journalisée.
 * ===========================================================================
 */

const PAGE_SIZE = 25

interface AdminOrganizationsPageProps {
  searchParams: Promise<{ q?: string; status?: string; page?: string }>
}

export default async function AdminOrganizationsPage({ searchParams }: AdminOrganizationsPageProps) {
  const staff = await getPlatformStaffUser()
  const canManage = staff ? hasPlatformCapability(staff.platformRole, "platform_orgs") : false

  const params = await searchParams
  const q = (params.q ?? "").trim()
  const statusFilter = params.status === "ACTIVE" || params.status === "SUSPENDED" ? params.status : ""
  const page = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1)

  const where = {
    AND: [
      q
        ? {
            OR: [
              { name: { contains: q, mode: "insensitive" as const } },
              { slug: { contains: q, mode: "insensitive" as const } },
              { owner: { email: { contains: q, mode: "insensitive" as const } } },
            ],
          }
        : {},
      statusFilter ? { status: statusFilter } : {},
    ],
  }

  const [organizations, total] = await Promise.all([
    prisma.organization.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true,
        name: true,
        slug: true,
        plan: true,
        status: true,
        createdAt: true,
        owner: { select: { name: true, email: true } },
        subscription: { select: { status: true, billingPeriod: true } },
        _count: { select: { members: true, supportTickets: true } },
      },
    }),
    prisma.organization.count({ where }),
  ])

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  function buildPageHref(nextPage: number): string {
    const search = new URLSearchParams()
    if (q) search.set("q", q)
    if (statusFilter) search.set("status", statusFilter)
    search.set("page", String(nextPage))
    return `/admin/organizations?${search.toString()}`
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold">Organisations</h1>
        <p className="text-sm text-muted-foreground">
          {total} espace{total > 1 ? "s" : ""} organisation — suspension de l&apos;accès Business et supervision.
        </p>
      </div>

      {/* Filtres */}
      <Card>
        <CardContent className="pt-6">
          <form method="GET" className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="flex-1 space-y-1.5">
              <label htmlFor="q" className="text-xs font-medium text-muted-foreground">
                Recherche (nom, slug ou e-mail du propriétaire)
              </label>
              <Input id="q" name="q" type="search" defaultValue={q} placeholder="ex. clinique espoir" />
            </div>
            <div className="space-y-1.5 sm:w-48">
              <label htmlFor="status" className="text-xs font-medium text-muted-foreground">
                Statut
              </label>
              <Select id="status" name="status" defaultValue={statusFilter}>
                <option value="">Tous</option>
                <option value="ACTIVE">Actives</option>
                <option value="SUSPENDED">Suspendues</option>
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
            Page {page} / {totalPages}
          </CardTitle>
        </CardHeader>
        <CardContent className="px-0 pb-0">
          {organizations.length === 0 ? (
            <p className="px-6 pb-6 text-sm text-muted-foreground">
              Aucune organisation ne correspond à ces critères.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Organisation</TableHead>
                  <TableHead>Formule</TableHead>
                  <TableHead>Membres</TableHead>
                  <TableHead>Statut</TableHead>
                  <TableHead>Créée le</TableHead>
                  {canManage ? <TableHead>Actions</TableHead> : null}
                </TableRow>
              </TableHeader>
              <TableBody>
                {organizations.map((organization) => (
                  <TableRow key={organization.id}>
                    <TableCell className="max-w-64">
                      <Link
                        href={`/admin/organizations/${organization.id}`}
                        className="block truncate font-medium hover:underline"
                      >
                        {organization.name}
                      </Link>
                      <p className="truncate text-xs text-muted-foreground">
                        {organization.owner.email}
                      </p>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline">{organization.plan}</Badge>
                      {organization.subscription ? (
                        <span className="mt-1 block text-[11px] text-muted-foreground">
                          Abonnement {organization.subscription.status.toLowerCase()}
                        </span>
                      ) : null}
                    </TableCell>
                    <TableCell className="text-sm">
                      {organization._count.members}
                      {organization._count.supportTickets > 0 ? (
                        <span className="block text-[11px] text-muted-foreground">
                          {organization._count.supportTickets} ticket(s)
                        </span>
                      ) : null}
                    </TableCell>
                    <TableCell>
                      <Badge variant={organization.status === "ACTIVE" ? "success" : "danger"}>
                        {ORGANIZATION_STATUS_LABELS[organization.status] ?? organization.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                      {formatDate(organization.createdAt)}
                    </TableCell>
                    {canManage ? (
                      <TableCell>
                        <form action={setOrganizationStatusAction} className="flex items-center">
                          <input type="hidden" name="organizationId" value={organization.id} />
                          <input
                            type="hidden"
                            name="status"
                            value={organization.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE"}
                          />
                          <FormButton
                            variant={organization.status === "ACTIVE" ? "destructive" : "outline"}
                            size="sm"
                            pendingLabel="…"
                          >
                            {organization.status === "ACTIVE" ? "Suspendre" : "Réactiver"}
                          </FormButton>
                        </form>
                      </TableCell>
                    ) : null}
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
