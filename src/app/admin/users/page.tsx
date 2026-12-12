import Link from "next/link"
import { Search } from "lucide-react"
import { prisma } from "@/lib/prisma"
import { getPlatformStaffUser } from "@/lib/admin-session"
import { hasPlatformCapability } from "@/lib/security/rbac"
import { setUserStatusAction, setPlatformRoleAction } from "@/lib/actions/admin"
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
import { PLATFORM_ROLE_LABELS } from "@/lib/rbac-core"
import { PLATFORM_STATUS_LABELS } from "@/lib/support-labels"

/**
 * ===========================================================================
 * OVYXORA — Gestion des comptes utilisateurs plateforme (Étape 2)
 * ---------------------------------------------------------------------------
 * Liste filtrable des comptes OVYXORA avec :
 *   - suspension / réactivation (capacités platform_users OU account_recovery) ;
 *   - changement de rôle plateforme, réservé au SUPER_ADMIN (platform_users).
 * Chaque bouton est un formulaire serveur : l'autorisation est revérifiée
 * dans l'action (jamais seulement masquée côté interface).
 * ===========================================================================
 */

const PAGE_SIZE = 25
const PLATFORM_ROLE_OPTIONS = ["USER", "SUPPORT_ADMIN", "SUPER_ADMIN"] as const

interface AdminUsersPageProps {
  searchParams: Promise<{ q?: string; status?: string; page?: string }>
}

export default async function AdminUsersPage({ searchParams }: AdminUsersPageProps) {
  const staff = await getPlatformStaffUser()
  const canManage = staff
    ? hasPlatformCapability(staff.platformRole, "platform_users") ||
      hasPlatformCapability(staff.platformRole, "account_recovery")
    : false
  const canManageRoles = staff ? hasPlatformCapability(staff.platformRole, "platform_users") : false

  const params = await searchParams
  const q = (params.q ?? "").trim()
  const statusFilter = params.status === "ACTIVE" || params.status === "SUSPENDED" ? params.status : ""
  const page = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1)

  const where = {
    AND: [
      q
        ? {
            OR: [
              { email: { contains: q, mode: "insensitive" as const } },
              { name: { contains: q, mode: "insensitive" as const } },
            ],
          }
        : {},
      statusFilter ? { status: statusFilter } : {},
    ],
  }

  const [users, total] = await Promise.all([
    prisma.user.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true,
        name: true,
        email: true,
        platformRole: true,
        status: true,
        emailVerified: true,
        createdAt: true,
        _count: { select: { memberships: true } },
      },
    }),
    prisma.user.count({ where }),
  ])

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  function buildPageHref(nextPage: number): string {
    const search = new URLSearchParams()
    if (q) search.set("q", q)
    if (statusFilter) search.set("status", statusFilter)
    search.set("page", String(nextPage))
    return `/admin/users?${search.toString()}`
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold">Utilisateurs</h1>
        <p className="text-sm text-muted-foreground">
          {total} compte{total > 1 ? "s" : ""} OVYXORA — suspension, réactivation et rôles plateforme.
        </p>
      </div>

      {/* Filtres */}
      <Card>
        <CardContent className="pt-6">
          <form method="GET" className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="flex-1 space-y-1.5">
              <label htmlFor="q" className="text-xs font-medium text-muted-foreground">
                Recherche (nom ou e-mail)
              </label>
              <Input id="q" name="q" type="search" defaultValue={q} placeholder="ex. aminata@exemple.com" />
            </div>
            <div className="space-y-1.5 sm:w-48">
              <label htmlFor="status" className="text-xs font-medium text-muted-foreground">
                Statut
              </label>
              <Select id="status" name="status" defaultValue={statusFilter}>
                <option value="">Tous</option>
                <option value="ACTIVE">Actifs</option>
                <option value="SUSPENDED">Suspendus</option>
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
          {users.length === 0 ? (
            <p className="px-6 pb-6 text-sm text-muted-foreground">Aucun compte ne correspond à ces critères.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Compte</TableHead>
                  <TableHead>Rôle plateforme</TableHead>
                  <TableHead>Statut</TableHead>
                  <TableHead>Inscrit le</TableHead>
                  {canManage ? <TableHead>Actions</TableHead> : null}
                </TableRow>
              </TableHeader>
              <TableBody>
                {users.map((user) => {
                  const isSelf = staff?.id === user.id
                  const isPlatformTeamAccount = user.platformRole !== "USER"
                  const canEditThis =
                    canManage && !isSelf && (!isPlatformTeamAccount || staff?.platformRole === "SUPER_ADMIN")
                  return (
                    <TableRow key={user.id}>
                      <TableCell className="max-w-64">
                        <p className="truncate font-medium">{user.name}</p>
                        <p className="truncate text-xs text-muted-foreground">{user.email}</p>
                      </TableCell>
                      <TableCell>
                        <Badge variant={user.platformRole === "SUPER_ADMIN" ? "navy" : user.platformRole === "SUPPORT_ADMIN" ? "info" : "muted"}>
                          {PLATFORM_ROLE_LABELS[user.platformRole as keyof typeof PLATFORM_ROLE_LABELS] ?? user.platformRole}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Badge variant={user.status === "ACTIVE" ? "success" : "danger"}>
                          {PLATFORM_STATUS_LABELS[user.status] ?? user.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                        {formatDate(user.createdAt)}
                        <span className="block">{user._count.memberships} espace(s)</span>
                      </TableCell>
                      {canManage ? (
                        <TableCell>
                          {canEditThis ? (
                            <div className="flex flex-col gap-2">
                              <form action={setUserStatusAction} className="flex items-center gap-2">
                                <input type="hidden" name="userId" value={user.id} />
                                <input
                                  type="hidden"
                                  name="status"
                                  value={user.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE"}
                                />
                                <FormButton
                                  variant={user.status === "ACTIVE" ? "destructive" : "outline"}
                                  size="sm"
                                  pendingLabel="…"
                                >
                                  {user.status === "ACTIVE" ? "Suspendre" : "Réactiver"}
                                </FormButton>
                              </form>
                              {canManageRoles ? (
                                <form action={setPlatformRoleAction} className="flex items-center gap-1.5">
                                  <input type="hidden" name="userId" value={user.id} />
                                  <Select
                                    name="platformRole"
                                    defaultValue={user.platformRole}
                                    className="h-8 w-36 text-xs"
                                    aria-label="Rôle plateforme"
                                  >
                                    {PLATFORM_ROLE_OPTIONS.map((role) => (
                                      <option key={role} value={role}>
                                        {PLATFORM_ROLE_LABELS[role]}
                                      </option>
                                    ))}
                                  </Select>
                                  <FormButton variant="outline" size="sm" pendingLabel="…">
                                    OK
                                  </FormButton>
                                </form>
                              ) : null}
                            </div>
                          ) : (
                            <span className="text-xs text-muted-foreground">
                              {isSelf ? "Votre compte" : "—"}
                            </span>
                          )}
                        </TableCell>
                      ) : null}
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Pagination */}
      {totalPages > 1 ? (
        <div className="flex items-center justify-between">
          {page > 1 ? (
            <Link
              href={buildPageHref(page - 1)}
              className="text-sm font-medium text-amber-600 hover:underline"
            >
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
