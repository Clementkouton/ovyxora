import Link from "next/link"
import { notFound } from "next/navigation"
import { ArrowLeft, Lock } from "lucide-react"
import { prisma } from "@/lib/prisma"
import { getPlatformStaffUser } from "@/lib/admin-session"
import { assertSuperAdminAccess, hasPlatformCapability, isSuperAdmin } from "@/lib/security/rbac"
import { setOrganizationStatusAction } from "@/lib/actions/admin"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { FormButton } from "@/components/ui/form-button"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { formatDate, formatDateTime } from "@/lib/format"
import { MEMBER_ROLE_LABELS, isMemberRole } from "@/lib/rbac-core"
import {
  ORGANIZATION_STATUS_LABELS,
  TICKET_STATUS_BADGE_VARIANTS,
  TICKET_STATUS_LABELS,
} from "@/lib/support-labels"

/**
 * ===========================================================================
 * OVYXORA — Détail d'une organisation (Étape 2)
 * ---------------------------------------------------------------------------
 * Métadonnées générales visibles par tout le staff plateforme (nom, plan,
 * membres, tickets). Le journal d'audit interne de l'organisation est un
 * ACCÈS EXCEPTIONNEL : réservé au SUPER_ADMIN, exigeant un motif détaillé
 * (assertSuperAdminAccess) et systématiquement journalisé dans AuditLog.
 * ===========================================================================
 */

interface AdminOrganizationDetailPageProps {
  params: Promise<{ id: string }>
  searchParams: Promise<{ justification?: string }>
}

export default async function AdminOrganizationDetailPage({
  params,
  searchParams,
}: AdminOrganizationDetailPageProps) {
  const { id } = await params
  const { justification } = await searchParams
  const staff = await getPlatformStaffUser()
  const canManage = staff ? hasPlatformCapability(staff.platformRole, "platform_orgs") : false
  const isSuper = staff ? isSuperAdmin(staff.platformRole) : false

  const organization = await prisma.organization.findUnique({
    where: { id },
    include: {
      owner: { select: { id: true, name: true, email: true, status: true, createdAt: true } },
      subscription: { include: { plan: { select: { code: true, name: true } } } },
      branches: { orderBy: { createdAt: "asc" }, take: 10 },
      members: {
        where: { isActive: true },
        orderBy: { joinedAt: "asc" },
        take: 20,
        include: { user: { select: { name: true, email: true, status: true } } },
      },
      supportTickets: { orderBy: { createdAt: "desc" }, take: 10 },
      _count: { select: { members: true, invoices: true, bookings: true, jobOffers: true } },
    },
  })

  if (!organization) {
    notFound()
  }

  // Accès exceptionnel au journal d'audit : motif ≥ 10 caractères + journalisation.
  let auditRevealError: string | null = null
  // Requête factorisée : le type de auditEntries inclut le user (sinon TS écrase
  // le payload « include » et entry.user devient inconnu du type-check).
  const auditEntriesQuery = () =>
    prisma.auditLog.findMany({
      where: { organizationId: organization.id },
      orderBy: { createdAt: "desc" },
      take: 30,
      include: { user: { select: { name: true } } },
    })
  let auditEntries: Awaited<ReturnType<typeof auditEntriesQuery>> = []
  let auditRevealed = false
  if (isSuper && justification && justification.trim().length >= 10) {
    const access = await assertSuperAdminAccess({
      actorId: staff!.id,
      actorPlatformRole: staff!.platformRole,
      organizationId: organization.id,
      resource: "AuditLog",
      resourceId: organization.id,
      justification: justification.trim(),
    })
    if (access.ok) {
      auditRevealed = true
      auditEntries = await auditEntriesQuery()
    } else {
      auditRevealError = access.error
    }
  } else if (isSuper && justification !== undefined && (justification ?? "").trim().length > 0) {
    auditRevealError = "Un motif détaillé (10 caractères minimum) est requis."
  }

  return (
    <div className="space-y-6">
      <div>
        <Link href="/admin/organizations" className="mb-2 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" /> Toutes les organisations
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-xl font-bold">{organization.name}</h1>
          <Badge variant={organization.status === "ACTIVE" ? "success" : "danger"}>
            {ORGANIZATION_STATUS_LABELS[organization.status] ?? organization.status}
          </Badge>
          <Badge variant="outline">{organization.plan}</Badge>
        </div>
        <p className="text-sm text-muted-foreground">
          slug : {organization.slug} · créée le {formatDate(organization.createdAt)} · devise {organization.currency}
        </p>
      </div>

      {organization.status === "SUSPENDED" ? (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-400">
          Espace suspendu : toute l&apos;équipe de cette organisation est bloquée de l&apos;espace Business et
          de ses API (contrôle serveur session.ts / rbac.ts).
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Carte propriétaire + abonnement */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold">Propriétaire & abonnement</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div>
              <p className="font-medium">{organization.owner.name}</p>
              <p className="text-xs text-muted-foreground">{organization.owner.email}</p>
              <p className="text-xs text-muted-foreground">
                Compte {organization.owner.status === "ACTIVE" ? "actif" : "suspendu"} · inscrit le{" "}
                {formatDate(organization.owner.createdAt)}
              </p>
            </div>
            <div className="border-t pt-3">
              {organization.subscription ? (
                <>
                  <p className="font-medium">
                    Formule {organization.subscription.plan.name} ({organization.subscription.plan.code})
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Abonnement {organization.subscription.status.toLowerCase()} · facturation{" "}
                    {organization.subscription.billingPeriod === "ANNUAL" ? "annuelle" : "mensuelle"}
                    {organization.subscription.currentPeriodEnd
                      ? ` · période jusqu'au ${formatDate(organization.subscription.currentPeriodEnd)}`
                      : ""}
                  </p>
                </>
              ) : (
                <p className="text-muted-foreground">Aucun abonnement enregistré (formule héritée : {organization.plan}).</p>
              )}
            </div>
            {canManage ? (
              <form action={setOrganizationStatusAction} className="border-t pt-3">
                <input type="hidden" name="organizationId" value={organization.id} />
                <input
                  type="hidden"
                  name="status"
                  value={organization.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE"}
                />
                <FormButton
                  variant={organization.status === "ACTIVE" ? "destructive" : "outline"}
                  className="w-full"
                  pendingLabel="Traitement…"
                >
                  {organization.status === "ACTIVE" ? "Suspendre l'espace" : "Réactiver l'espace"}
                </FormButton>
              </form>
            ) : null}
          </CardContent>
        </Card>

        {/* Compteurs */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold">Activité</CardTitle>
            <CardDescription>Volume de données par module.</CardDescription>
          </CardHeader>
          <CardContent>
            <dl className="grid grid-cols-2 gap-3 text-sm">
              <div className="rounded-lg border p-3">
                <dt className="text-xs text-muted-foreground">Membres actifs</dt>
                <dd className="text-lg font-bold">{organization._count.members}</dd>
              </div>
              <div className="rounded-lg border p-3">
                <dt className="text-xs text-muted-foreground">Établissements</dt>
                <dd className="text-lg font-bold">{organization.branches.length}</dd>
              </div>
              <div className="rounded-lg border p-3">
                <dt className="text-xs text-muted-foreground">Factures</dt>
                <dd className="text-lg font-bold">{organization._count.invoices}</dd>
              </div>
              <div className="rounded-lg border p-3">
                <dt className="text-xs text-muted-foreground">Réservations</dt>
                <dd className="text-lg font-bold">{organization._count.bookings}</dd>
              </div>
              <div className="rounded-lg border p-3">
                <dt className="text-xs text-muted-foreground">Offres d&apos;emploi</dt>
                <dd className="text-lg font-bold">{organization._count.jobOffers}</dd>
              </div>
              <div className="rounded-lg border p-3">
                <dt className="text-xs text-muted-foreground">Tickets support</dt>
                <dd className="text-lg font-bold">{organization.supportTickets.length}</dd>
              </div>
            </dl>
          </CardContent>
        </Card>

        {/* Établissements */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold">Établissements</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {organization.branches.length === 0 ? (
              <p className="text-muted-foreground">Aucun établissement enregistré.</p>
            ) : (
              organization.branches.map((branch) => (
                <div key={branch.id} className="flex items-center justify-between gap-2 border-b pb-2 last:border-0 last:pb-0">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{branch.name}</p>
                    <p className="truncate text-xs text-muted-foreground">{branch.city ?? branch.address ?? "—"}</p>
                  </div>
                  {branch.isMain ? <Badge variant="amber">Principal</Badge> : null}
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Membres */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold">Membres actifs (20 premiers)</CardTitle>
        </CardHeader>
        <CardContent className="px-0 pb-0">
          {organization.members.length === 0 ? (
            <p className="px-6 pb-6 text-sm text-muted-foreground">Aucun membre actif.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Membre</TableHead>
                  <TableHead>Rôle</TableHead>
                  <TableHead>Statut compte</TableHead>
                  <TableHead>Depuis</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {organization.members.map((membership) => (
                  <TableRow key={membership.id}>
                    <TableCell className="max-w-56">
                      <p className="truncate font-medium">{membership.user.name}</p>
                      <p className="truncate text-xs text-muted-foreground">{membership.user.email}</p>
                    </TableCell>
                    <TableCell>
                      <Badge variant="muted">
                        {isMemberRole(membership.role) ? MEMBER_ROLE_LABELS[membership.role] : membership.role}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Badge variant={membership.user.status === "ACTIVE" ? "success" : "danger"}>
                        {membership.user.status === "ACTIVE" ? "Actif" : "Suspendu"}
                      </Badge>
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                      {formatDate(membership.joinedAt)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Tickets de l'organisation */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold">Tickets support récents</CardTitle>
        </CardHeader>
        <CardContent className="px-0 pb-0">
          {organization.supportTickets.length === 0 ? (
            <p className="px-6 pb-6 text-sm text-muted-foreground">Aucun ticket ouvert par cette organisation.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Sujet</TableHead>
                  <TableHead>Statut</TableHead>
                  <TableHead>Créé le</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {organization.supportTickets.map((ticket) => (
                  <TableRow key={ticket.id}>
                    <TableCell>
                      <Link href={`/admin/support/${ticket.id}`} className="font-medium hover:underline">
                        {ticket.subject}
                      </Link>
                    </TableCell>
                    <TableCell>
                      <Badge variant={TICKET_STATUS_BADGE_VARIANTS[ticket.status] ?? "muted"}>
                        {TICKET_STATUS_LABELS[ticket.status] ?? ticket.status}
                      </Badge>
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

      {/* Accès exceptionnel : journal d'audit de l'organisation */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-sm font-semibold">
            <Lock className="size-4 text-amber-500" /> Journal d&apos;audit de l&apos;organisation (accès exceptionnel)
          </CardTitle>
          <CardDescription>
            Réservé au super administrateur. Toute consultation exige un motif détaillé et est
            enregistrée dans AuditLog (action PLATFORM_ADMIN_EXCEPTIONAL_ACCESS).
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {isSuper ? (
            <>
              <form method="GET" className="flex flex-col gap-3">
                <Textarea
                  name="justification"
                  required
                  minLength={10}
                  rows={2}
                  placeholder="Motif détaillé de la consultation (ex. : investigation d'un incident de paiement signalé par le ticket #…)"
                  defaultValue={auditRevealed ? justification ?? "" : ""}
                />
                <div className="flex items-center gap-3">
                  <Button type="submit" variant="outline">
                    Déverrouiller le journal
                  </Button>
                  {auditRevealError ? <p className="text-sm text-red-600">{auditRevealError}</p> : null}
                </div>
              </form>

              {auditRevealed ? (
                auditEntries.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Aucune entrée d&apos;audit pour cette organisation.</p>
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
                      {auditEntries.map((entry) => (
                        <TableRow key={entry.id}>
                          <TableCell>
                            <Badge variant="navy" className="text-[10px]">
                              {entry.action}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-sm">{entry.user?.name ?? "—"}</TableCell>
                          <TableCell className="max-w-48 truncate text-xs text-muted-foreground">
                            {entry.entityType ?? "—"}
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                            {formatDateTime(entry.createdAt)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )
              ) : null}
            </>
          ) : (
            <p className="text-sm text-muted-foreground">
              Cette section est accessible uniquement au super administrateur OVYXORA.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
