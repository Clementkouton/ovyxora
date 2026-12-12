import Link from "next/link"
import { prisma } from "@/lib/prisma"
import { requireUser } from "@/lib/session"
import { createSupportTicketAction } from "@/lib/actions/support"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Select } from "@/components/ui/select"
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
import { formatDateTime } from "@/lib/format"
import {
  TICKET_CATEGORY_LABELS,
  TICKET_CATEGORY_VALUES,
  TICKET_PRIORITY_LABELS,
  TICKET_PRIORITY_VALUES,
  TICKET_STATUS_BADGE_VARIANTS,
  TICKET_STATUS_LABELS,
} from "@/lib/support-labels"

/**
 * ===========================================================================
 * OVYXORA — Centre de support utilisateur (Étape 2)
 * ---------------------------------------------------------------------------
 * Espace transverse ouvert aux comptes OVYXORA actifs (Business & Connect) :
 * ouverture de tickets et suivi de leurs propres demandes. L'interface est
 * volontairement simple et autonome : aucune modification des espaces
 * existants (/business, /connect). Les notes internes de l'équipe ne sont
 * JAMAIS exposées ici (filtrage isInternalNote).
 * ===========================================================================
 */

export default async function SupportPage() {
  const user = await requireUser("/support")

  const [tickets, memberships] = await Promise.all([
    prisma.supportTicket.findMany({
      where: { userId: user.id },
      orderBy: { updatedAt: "desc" },
      take: 50,
      include: {
        organization: { select: { name: true } },
        _count: { select: { messages: true } },
      },
    }),
    prisma.organizationMember.findMany({
      where: { userId: user.id, isActive: true, organization: { status: "ACTIVE" } },
      select: { organization: { select: { id: true, name: true } } },
      orderBy: { joinedAt: "asc" },
    }),
  ])

  return (
    <div className="min-h-screen bg-background">
      {/* En-tête léger autonome */}
      <header className="border-b bg-[#0f172a] px-4 py-3 sm:px-6">
        <div className="mx-auto flex max-w-5xl items-center gap-2">
          <span className="flex size-7 items-center justify-center rounded-lg bg-amber-500 text-xs font-extrabold text-[#0f172a]">
            O
          </span>
          <span className="text-sm font-extrabold tracking-widest text-white">
            OVY<span className="text-amber-400">XORA</span>
          </span>
          <span className="ml-1 text-xs text-slate-400">Support client</span>
          <Link
            href={user.globalRole === "BUSINESS_USER" ? "/business/dashboard" : "/connect"}
            className="ml-auto text-xs font-medium text-amber-400 hover:underline"
          >
            Retour à mon espace
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6">
        <div>
          <h1 className="text-xl font-bold">Centre de support OVYXORA</h1>
          <p className="text-sm text-muted-foreground">
            Bonjour {user.name} — décrivez votre demande : l&apos;équipe OVYXORA vous répond ici, et vous
            êtes notifié(e) à chaque réponse.
          </p>
        </div>

        {/* Nouveau ticket */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold">Ouvrir un nouveau ticket</CardTitle>
            <CardDescription>
              Réponse sous 24 à 48 heures ouvrées. Pour une urgence de paiement, choisissez la
              priorité « Urgente ».
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form action={createSupportTicketAction} className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label htmlFor="subject" className="text-xs font-medium text-muted-foreground">
                    Sujet
                  </label>
                  <Input id="subject" name="subject" required minLength={4} maxLength={150} placeholder="ex. Problème de réception de facture" />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="organizationId" className="text-xs font-medium text-muted-foreground">
                    Organisation concernée (optionnel)
                  </label>
                  <Select id="organizationId" name="organizationId" defaultValue="">
                    <option value="">Aucune — demande personnelle</option>
                    {memberships.map((membership) => (
                      <option key={membership.organization.id} value={membership.organization.id}>
                        {membership.organization.name}
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="category" className="text-xs font-medium text-muted-foreground">
                    Catégorie
                  </label>
                  <Select id="category" name="category" defaultValue="TECHNICAL">
                    {TICKET_CATEGORY_VALUES.map((category) => (
                      <option key={category} value={category}>
                        {TICKET_CATEGORY_LABELS[category]}
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="priority" className="text-xs font-medium text-muted-foreground">
                    Priorité
                  </label>
                  <Select id="priority" name="priority" defaultValue="MEDIUM">
                    {TICKET_PRIORITY_VALUES.map((priority) => (
                      <option key={priority} value={priority}>
                        {TICKET_PRIORITY_LABELS[priority]}
                      </option>
                    ))}
                  </Select>
                </div>
              </div>
              <div className="space-y-1.5">
                <label htmlFor="message" className="text-xs font-medium text-muted-foreground">
                  Description détaillée
                </label>
                <Textarea
                  id="message"
                  name="message"
                  required
                  minLength={10}
                  rows={4}
                  placeholder="Décrivez votre demande : contexte, étapes, message d'erreur éventuel…"
                />
              </div>
              <div className="flex justify-end">
                <FormButton pendingLabel="Envoi…">Envoyer le ticket</FormButton>
              </div>
            </form>
          </CardContent>
        </Card>

        {/* Mes tickets */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold">Mes demandes ({tickets.length})</CardTitle>
          </CardHeader>
          <CardContent className="px-0 pb-0">
            {tickets.length === 0 ? (
              <p className="px-6 pb-6 text-sm text-muted-foreground">
                Vous n&apos;avez encore ouvert aucun ticket. Utilisez le formulaire ci-dessus pour nous
                écrire.
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Sujet</TableHead>
                    <TableHead>Priorité</TableHead>
                    <TableHead>Statut</TableHead>
                    <TableHead>Depuis</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {tickets.map((ticket) => (
                    <TableRow key={ticket.id}>
                      <TableCell className="max-w-72">
                        <Link href={`/support/${ticket.id}`} className="block truncate font-medium hover:underline">
                          {ticket.subject}
                        </Link>
                        <p className="truncate text-xs text-muted-foreground">
                          {TICKET_CATEGORY_LABELS[ticket.category] ?? ticket.category}
                          {ticket.organization ? ` · ${ticket.organization.name}` : ""}
                          {` · ${ticket._count.messages} message(s)`}
                        </p>
                      </TableCell>
                      <TableCell className="text-sm">{TICKET_PRIORITY_LABELS[ticket.priority] ?? ticket.priority}</TableCell>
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
      </main>
    </div>
  )
}
