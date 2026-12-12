import Link from "next/link"
import { notFound } from "next/navigation"
import { ArrowLeft } from "lucide-react"
import { prisma } from "@/lib/prisma"
import { requireUser } from "@/lib/session"
import { closeOwnTicketAction, replyOwnTicketAction } from "@/lib/actions/support"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Textarea } from "@/components/ui/textarea"
import { FormButton } from "@/components/ui/form-button"
import { formatDateTime } from "@/lib/format"
import { PLATFORM_ROLE_LABELS, isPlatformRole } from "@/lib/rbac-core"
import {
  TICKET_CATEGORY_LABELS,
  TICKET_PRIORITY_BADGE_VARIANTS,
  TICKET_PRIORITY_LABELS,
  TICKET_STATUS_BADGE_VARIANTS,
  TICKET_STATUS_LABELS,
} from "@/lib/support-labels"

/**
 * ===========================================================================
 * OVYXORA — Fil d'un ticket utilisateur (Étape 2)
 * ---------------------------------------------------------------------------
 * Le client suit ses échanges avec le support OVYXORA. Isolation stricte :
 * le ticket doit appartenir à l'utilisateur connecté, et seuls les messages
 * publics sont rendus (les notes internes de l'équipe restent dans /admin).
 * ===========================================================================
 */

interface SupportTicketPageProps {
  params: Promise<{ id: string }>
}

export default async function SupportTicketPage({ params }: SupportTicketPageProps) {
  const user = await requireUser("/support")
  const { id } = await params

  const ticket = await prisma.supportTicket.findUnique({
    where: { id },
    include: {
      organization: { select: { name: true } },
      assignee: { select: { name: true } },
    },
  })

  // Isolation stricte : le ticket doit appartenir à l'utilisateur courant.
  if (!ticket || ticket.userId !== user.id) {
    notFound()
  }

  const messages = await prisma.ticketMessage.findMany({
    where: { ticketId: ticket.id, isInternalNote: false },
    orderBy: { createdAt: "asc" },
    include: { author: { select: { name: true, platformRole: true } } },
  })

  const isClosed = ticket.status === "RESOLVED" || ticket.status === "CLOSED"

  return (
    <div className="min-h-screen bg-background">
      {/* En-tête léger autonome */}
      <header className="border-b bg-[#0f172a] px-4 py-3 sm:px-6">
        <div className="mx-auto flex max-w-4xl items-center gap-2">
          <span className="flex size-7 items-center justify-center rounded-lg bg-amber-500 text-xs font-extrabold text-[#0f172a]">
            O
          </span>
          <span className="text-sm font-extrabold tracking-widest text-white">
            OVY<span className="text-amber-400">XORA</span>
          </span>
          <span className="ml-1 text-xs text-slate-400">Support client</span>
          <Link href="/support" className="ml-auto text-xs font-medium text-amber-400 hover:underline">
            Tous mes tickets
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-6 px-4 py-6 sm:px-6">
        <div>
          <Link href="/support" className="mb-2 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeft className="size-4" /> Mes demandes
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
            Ouvert le {formatDateTime(ticket.createdAt)}
            {ticket.organization ? ` · organisation ${ticket.organization.name}` : ""}
            {ticket.assignee ? ` · suivi par ${ticket.assignee.name} (équipe OVYXORA)` : ""}
            {ticket.resolvedAt ? ` · résolu le ${formatDateTime(ticket.resolvedAt)}` : ""}
          </p>
        </div>

        {/* Fil de discussion */}
        <div className="space-y-4">
          {messages.map((message) => {
            const isStaffAuthor = message.author && isPlatformRole(message.author.platformRole)
            return (
              <Card
                key={message.id}
                className={isStaffAuthor ? "border-amber-300" : ""}
              >
                <CardContent className="pt-4">
                  <div className="mb-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <span className="font-semibold text-foreground">{message.author?.name ?? "Équipe OVYXORA"}</span>
                    {isStaffAuthor ? (
                      <Badge variant="navy" className="text-[10px]">
                        Équipe OVYXORA
                      </Badge>
                    ) : null}
                    <span>{formatDateTime(message.createdAt)}</span>
                  </div>
                  <p className="whitespace-pre-wrap text-sm leading-relaxed">{message.content}</p>
                </CardContent>
              </Card>
            )
          })}
        </div>

        {/* Répondre ou clôturer */}
        {isClosed ? (
          <Card>
            <CardContent className="pt-4">
              <p className="text-sm text-muted-foreground">
                Ce ticket est {TICKET_STATUS_LABELS[ticket.status]?.toLowerCase() ?? "clôturé"}. Si le
                problème persiste, ouvrez un nouveau ticket depuis la page Support.
              </p>
              <Link href="/support" className="mt-3 inline-block text-sm font-medium text-amber-600 hover:underline">
                Ouvrir un nouveau ticket →
              </Link>
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold">Répondre au support</CardTitle>
              <CardDescription>
                Ajoutez tout élément utile : captures, références, étapes exactes.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <form action={replyOwnTicketAction} className="space-y-3">
                <input type="hidden" name="ticketId" value={ticket.id} />
                <Textarea
                  name="content"
                  required
                  minLength={2}
                  rows={4}
                  placeholder="Votre réponse…"
                />
                <div className="flex justify-end">
                  <FormButton pendingLabel="Envoi…">Envoyer ma réponse</FormButton>
                </div>
              </form>
              <form action={closeOwnTicketAction} className="border-t pt-3">
                <input type="hidden" name="ticketId" value={ticket.id} />
                <FormButton variant="outline" size="sm" pendingLabel="Clôture…">
                  Marquer comme résolu
                </FormButton>
              </form>
            </CardContent>
          </Card>
        )}
      </main>
    </div>
  )
}
