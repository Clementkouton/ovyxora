import Link from "next/link"
import { notFound } from "next/navigation"
import { ArrowLeft } from "lucide-react"
import { prisma } from "@/lib/prisma"
import { getPlatformStaffUser } from "@/lib/admin-session"
import { hasPlatformCapability } from "@/lib/security/rbac"
import {
  assignSupportTicketAction,
  replySupportTicketAction,
  updateTicketStatusAction,
} from "@/lib/actions/admin"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { Select } from "@/components/ui/select"
import { FormButton } from "@/components/ui/form-button"
import { formatDateTime } from "@/lib/format"
import { PLATFORM_ROLE_LABELS, isPlatformRole } from "@/lib/rbac-core"
import {
  TICKET_CATEGORY_LABELS,
  TICKET_PRIORITY_BADGE_VARIANTS,
  TICKET_PRIORITY_LABELS,
  TICKET_STATUS_BADGE_VARIANTS,
  TICKET_STATUS_LABELS,
  TICKET_STATUS_VALUES,
} from "@/lib/support-labels"

/**
 * ===========================================================================
 * OVYXORA — Traitement d'un ticket support (Étape 2)
 * ---------------------------------------------------------------------------
 * Fil complet avec notes internes (visibles du staff uniquement), réponse
 * publique, assignation et changement de statut. Capacités appliquées :
 *   - support_reply : répondre et changer le statut ;
 *   - support_assign : assigner le ticket.
 * Auto-transitions : réponse staff sur ticket ouvert → « En cours ».
 * ===========================================================================
 */

interface AdminTicketDetailPageProps {
  params: Promise<{ id: string }>
}

export default async function AdminTicketDetailPage({ params }: AdminTicketDetailPageProps) {
  const { id } = await params
  const staff = await getPlatformStaffUser()
  const canReply = staff ? hasPlatformCapability(staff.platformRole, "support_reply") : false
  const canAssign = staff ? hasPlatformCapability(staff.platformRole, "support_assign") : false

  const ticket = await prisma.supportTicket.findUnique({
    where: { id },
    include: {
      creator: { select: { id: true, name: true, email: true } },
      organization: { select: { id: true, name: true, slug: true } },
      assignee: { select: { id: true, name: true } },
      messages: {
        orderBy: { createdAt: "asc" },
        include: { author: { select: { name: true, platformRole: true } } },
      },
    },
  })

  if (!ticket) {
    notFound()
  }

  const platformStaff = await prisma.user.findMany({
    where: { platformRole: { in: ["SUPER_ADMIN", "SUPPORT_ADMIN"] }, status: "ACTIVE" },
    select: { id: true, name: true, platformRole: true },
    orderBy: { name: "asc" },
  })

  const isClosed = ticket.status === "RESOLVED" || ticket.status === "CLOSED"

  return (
    <div className="space-y-6">
      <div>
        <Link href="/admin/support" className="mb-2 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" /> File de support
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-xl font-bold">{ticket.subject}</h1>
          <Badge variant={TICKET_STATUS_BADGE_VARIANTS[ticket.status] ?? "muted"}>
            {TICKET_STATUS_LABELS[ticket.status] ?? ticket.status}
          </Badge>
          <Badge variant={TICKET_PRIORITY_BADGE_VARIANTS[ticket.priority] ?? "muted"}>
            {TICKET_PRIORITY_LABELS[ticket.priority] ?? ticket.priority}
          </Badge>
          <Badge variant="outline">{TICKET_CATEGORY_LABELS[ticket.category] ?? ticket.category}</Badge>
        </div>
        <p className="text-sm text-muted-foreground">
          Ouvert par {ticket.creator.name} ({ticket.creator.email})
          {ticket.organization ? (
            <>
              {" — "}
              <Link href={`/admin/organizations/${ticket.organization.id}`} className="underline hover:no-underline">
                {ticket.organization.name}
              </Link>
            </>
          ) : (
            " — compte sans organisation"
          )}
          {" · "}le {formatDateTime(ticket.createdAt)}
          {ticket.resolvedAt ? ` · résolu le ${formatDateTime(ticket.resolvedAt)}` : ""}
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Fil de discussion */}
        <div className="space-y-4 lg:col-span-2">
          {ticket.messages.map((message) => {
            const isStaffAuthor = message.author && isPlatformRole(message.author.platformRole)
            return (
              <Card key={message.id} className={message.isInternalNote ? "border-amber-300 bg-amber-50/60" : ""}>
                <CardContent className="pt-4">
                  <div className="mb-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <span className="font-semibold text-foreground">{message.author?.name ?? "Compte supprimé"}</span>
                    {isStaffAuthor ? (
                      <Badge variant="navy" className="text-[10px]">
                        {isPlatformRole(message.author!.platformRole)
                          ? PLATFORM_ROLE_LABELS[message.author!.platformRole]
                          : "Équipe OVYXORA"}
                      </Badge>
                    ) : null}
                    <span>{formatDateTime(message.createdAt)}</span>
                    {message.isInternalNote ? (
                      <Badge variant="amber" className="text-[10px]">
                        Note interne — non visible du client
                      </Badge>
                    ) : null}
                  </div>
                  <p className="whitespace-pre-wrap text-sm leading-relaxed">{message.content}</p>
                </CardContent>
              </Card>
            )
          })}

          {/* Réponse */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold">Répondre au client</CardTitle>
              <CardDescription>
                La réponse publique est notifiée au demandeur ; la note interne reste entre membres de
                l&apos;équipe.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {canReply ? (
                <form action={replySupportTicketAction} className="space-y-3">
                  <input type="hidden" name="ticketId" value={ticket.id} />
                  <Textarea
                    name="content"
                    required
                    minLength={2}
                    rows={4}
                    placeholder="Votre réponse…"
                    disabled={false}
                  />
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <label className="flex items-center gap-2 text-sm text-muted-foreground">
                      <input type="checkbox" name="isInternalNote" className="size-4 rounded border-input" />
                      Note interne (non envoyée au client)
                    </label>
                    <FormButton pendingLabel="Envoi…">Envoyer la réponse</FormButton>
                  </div>
                </form>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Votre rôle plateforme ne couvre pas la réponse aux tickets (capacité support_reply).
                </p>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Panneau latéral : statut & assignation */}
        <div className="space-y-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold">Statut du ticket</CardTitle>
            </CardHeader>
            <CardContent>
              {canReply ? (
                <form action={updateTicketStatusAction} className="space-y-3">
                  <input type="hidden" name="ticketId" value={ticket.id} />
                  <Select name="status" defaultValue={ticket.status} aria-label="Nouveau statut">
                    {TICKET_STATUS_VALUES.map((status) => (
                      <option key={status} value={status}>
                        {TICKET_STATUS_LABELS[status]}
                      </option>
                    ))}
                  </Select>
                  <FormButton variant="outline" className="w-full" pendingLabel="Mise à jour…">
                    Mettre à jour le statut
                  </FormButton>
                </form>
              ) : (
                <p className="text-sm text-muted-foreground">Modification réservée (support_reply).</p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold">Assignation</CardTitle>
              <CardDescription>
                {ticket.assignee ? `Actuellement assigné à ${ticket.assignee.name}.` : "Ticket non assigné."}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {canAssign ? (
                <form action={assignSupportTicketAction} className="space-y-3">
                  <input type="hidden" name="ticketId" value={ticket.id} />
                  <Select name="assigneeId" defaultValue={ticket.assignedToId ?? ""} aria-label="Assigner à">
                    <option value="">Non assigné</option>
                    {platformStaff.map((member) => (
                      <option key={member.id} value={member.id}>
                        {member.name} ({PLATFORM_ROLE_LABELS[member.platformRole as keyof typeof PLATFORM_ROLE_LABELS] ?? member.platformRole})
                      </option>
                    ))}
                  </Select>
                  <FormButton variant="outline" className="w-full" pendingLabel="Assignation…">
                    Assigner
                  </FormButton>
                </form>
              ) : (
                <p className="text-sm text-muted-foreground">Assignation réservée (support_assign).</p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold">Demandeur</CardTitle>
            </CardHeader>
            <CardContent className="space-y-1 text-sm">
              <p className="font-medium">{ticket.creator.name}</p>
              <p className="text-xs text-muted-foreground">{ticket.creator.email}</p>
              {ticket.organization ? (
                <Link
                  href={`/admin/organizations/${ticket.organization.id}`}
                  className="mt-2 inline-block text-xs font-medium text-amber-600 hover:underline"
                >
                  Voir l&apos;organisation {ticket.organization.name} →
                </Link>
              ) : null}
              {isClosed ? (
                <p className="mt-2 text-xs text-muted-foreground">
                  Ticket clôturé — le client doit ouvrir un nouveau ticket si besoin.
                </p>
              ) : null}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
