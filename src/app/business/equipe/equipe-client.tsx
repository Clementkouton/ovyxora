"use client"

import { useEffect, useRef, useState, useActionState, useTransition } from "react"
import { useRouter } from "next/navigation"
import {
  CircleCheck,
  CircleAlert,
  Clock,
  MailPlus,
  ShieldX,
  UserMinus,
  UserRoundPlus,
} from "lucide-react"
import {
  inviteMemberAction,
  updateMemberRoleAction,
  revokeMemberAction,
  cancelInvitationAction,
} from "@/lib/actions/team"
import { INITIAL_AUTH_STATE } from "@/lib/actions/types"
import { MEMBER_ROLE_BADGE_VARIANTS, MEMBER_ROLE_LABELS, type MemberRole } from "@/lib/rbac-core"
import { formatDate } from "@/lib/format"
import { Avatar } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Dialog } from "@/components/ui/dialog"
import { FormButton } from "@/components/ui/form-button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select } from "@/components/ui/select"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"

/**
 * OVYXORA — Interface client de la page Équipe : annuaire, invitations en
 * attente, dialog d'invitation et actions de gestion (rôles, révocation).
 */

export interface EquipeMember {
  id: string
  userId: string
  role: string
  jobTitle: string | null
  joinedAt: string
  name: string
  email: string
  avatarUrl: string | null
}

export interface EquipeInvitation {
  id: string
  email: string
  role: string
  expiresAt: string
}

interface EquipeViewProps {
  organizationId: string
  organizationName: string
  currentUserId: string
  canManage: boolean
  assignableRoles: MemberRole[]
  members: EquipeMember[]
  invitations: EquipeInvitation[]
}

export function EquipeView({
  organizationId,
  organizationName,
  currentUserId,
  canManage,
  assignableRoles,
  members,
  invitations,
}: EquipeViewProps) {
  const router = useRouter()
  const [inviteOpen, setInviteOpen] = useState(false)
  const [feedback, setFeedback] = useState<{ kind: "success" | "error"; message: string } | null>(null)
  const [pendingAction, startAction] = useTransition()
  const dialogWasOpen = useRef(false)

  const [inviteState, inviteFormAction] = useActionState(inviteMemberAction, INITIAL_AUTH_STATE)

  // Fermeture du dialog + rafraîchissement après une invitation réussie.
  useEffect(() => {
    if (inviteState.success && dialogWasOpen.current) {
      dialogWasOpen.current = false
      setInviteOpen(false)
      setFeedback({ kind: "success", message: inviteState.success })
      router.refresh()
    }
  }, [inviteState, router])

  function runAction(
    action: (prevState: typeof INITIAL_AUTH_STATE, formData: FormData) => Promise<{ error?: string | null; success?: string | null }>,
    payload: Record<string, string>,
    onDone?: () => void
  ) {
    startAction(async () => {
      const formData = new FormData()
      for (const [key, value] of Object.entries(payload)) {
        formData.set(key, value)
      }
      const result = await action(INITIAL_AUTH_STATE, formData)
      if (result.error) {
        setFeedback({ kind: "error", message: result.error })
      } else if (result.success) {
        setFeedback({ kind: "success", message: result.success })
      }
      onDone?.()
      router.refresh()
    })
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold sm:text-2xl">Équipe</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {members.length} membre{members.length > 1 ? "s" : ""} actif{members.length > 1 ? "s" : ""}
            {invitations.length > 0 ? ` · ${invitations.length} invitation${invitations.length > 1 ? "s" : ""} en attente` : ""}
          </p>
        </div>
        {canManage ? (
          <Button
            onClick={() => {
              dialogWasOpen.current = true
              setInviteOpen(true)
            }}
            className="gap-2"
          >
            <UserRoundPlus className="size-4" />
            Inviter un membre
          </Button>
        ) : null}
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

      {/* Annuaire des membres */}
      <Card>
        <CardHeader>
          <CardTitle>Membres de {organizationName}</CardTitle>
          <CardDescription>
            Les rôles déterminent les modules et les actions accessibles dans l&apos;espace de travail.
          </CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Membre</TableHead>
                <TableHead>Fonction</TableHead>
                <TableHead>Rôle</TableHead>
                <TableHead>Depuis</TableHead>
                {canManage ? <TableHead className="text-right">Actions</TableHead> : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {members.map((member) => {
                const role = member.role as MemberRole
                const isSelf = member.userId === currentUserId
                const canEditRole =
                  canManage &&
                  !isSelf &&
                  assignableRoles.length > 0 &&
                  (role !== "OWNER" || assignableRoles.includes("OWNER"))
                const canRevoke =
                  canManage && !isSelf && (role !== "OWNER" || assignableRoles.includes("OWNER"))
                return (
                  <TableRow key={member.id}>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <Avatar name={member.name} src={member.avatarUrl} />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold">
                            {member.name}
                            {isSelf ? (
                              <span className="ml-1.5 text-xs font-normal text-muted-foreground">(vous)</span>
                            ) : null}
                          </p>
                          <p className="truncate text-xs text-muted-foreground">{member.email}</p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {member.jobTitle ?? "—"}
                    </TableCell>
                    <TableCell>
                      {canEditRole ? (
                        <Select
                          aria-label={`Rôle de ${member.name}`}
                          defaultValue={role}
                          disabled={pendingAction}
                          className="h-8 w-48"
                          onChange={(event) =>
                            runAction(updateMemberRoleAction, {
                              organizationId,
                              memberId: member.id,
                              role: event.target.value,
                            })
                          }
                        >
                          {assignableRoles.map((assignable) => (
                            <option key={assignable} value={assignable}>
                              {MEMBER_ROLE_LABELS[assignable]}
                            </option>
                          ))}
                          {/* Rôle actuel conservé s'il n'est plus attribuable */}
                          {!assignableRoles.includes(role) ? (
                            <option value={role}>{MEMBER_ROLE_LABELS[role]}</option>
                          ) : null}
                        </Select>
                      ) : (
                        <Badge variant={MEMBER_ROLE_BADGE_VARIANTS[role] ?? "outline"}>
                          {MEMBER_ROLE_LABELS[role] ?? role}
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {formatDate(member.joinedAt)}
                    </TableCell>
                    {canManage ? (
                      <TableCell className="text-right">
                        {canRevoke ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={pendingAction}
                            className="gap-1.5 text-destructive hover:text-destructive"
                            onClick={() => {
                              if (
                                window.confirm(
                                  `Révoquer l'accès de ${member.name} à ${organizationName} ? Le membre perdra immédiatement l'accès à l'espace de travail.`
                                )
                              ) {
                                runAction(revokeMemberAction, {
                                  organizationId,
                                  memberId: member.id,
                                })
                              }
                            }}
                          >
                            <UserMinus className="size-3.5" />
                            Révoquer
                          </Button>
                        ) : null}
                      </TableCell>
                    ) : null}
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Invitations en attente */}
      {canManage && invitations.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>Invitations en attente</CardTitle>
            <CardDescription>
              Les liens d&apos;invitation expirent automatiquement au bout de 7 jours.
            </CardDescription>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>E-mail invité</TableHead>
                  <TableHead>Rôle proposé</TableHead>
                  <TableHead>Expire le</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {invitations.map((invitation) => (
                  <TableRow key={invitation.id}>
                    <TableCell className="text-sm font-medium">{invitation.email}</TableCell>
                    <TableCell>
                      <Badge variant={MEMBER_ROLE_BADGE_VARIANTS[invitation.role as MemberRole] ?? "outline"}>
                        {MEMBER_ROLE_LABELS[invitation.role as MemberRole] ?? invitation.role}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      <span className="flex items-center gap-1.5">
                        <Clock className="size-3.5" />
                        {formatDate(invitation.expiresAt)}
                      </span>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={pendingAction}
                        className="gap-1.5 text-destructive hover:text-destructive"
                        onClick={() => {
                          if (
                            window.confirm(
                              `Annuler l'invitation destinée à ${invitation.email} ? Le lien reçu par e-mail cessera immédiatement de fonctionner.`
                            )
                          ) {
                            runAction(cancelInvitationAction, {
                              organizationId,
                              invitationId: invitation.id,
                            })
                          }
                        }}
                      >
                        <ShieldX className="size-3.5" />
                        Annuler
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      ) : null}

      {/* Dialog d'invitation */}
      <Dialog
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        title="Inviter un membre"
        description="Un e-mail contenant un lien d'acceptation sera envoyé à cette adresse."
      >
        <form action={inviteFormAction} className="flex flex-col gap-4">
          <input type="hidden" name="organizationId" value={organizationId} />

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="invite-email">Adresse e-mail professionnelle</Label>
            <Input
              id="invite-email"
              name="email"
              type="email"
              required
              placeholder="collaborateur@entreprise.com"
              autoComplete="email"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="invite-role">Rôle attribué</Label>
            <Select id="invite-role" name="role" defaultValue={assignableRoles[0] ?? "STAFF"}>
              {assignableRoles.map((role) => (
                <option key={role} value={role}>
                  {MEMBER_ROLE_LABELS[role]}
                </option>
              ))}
            </Select>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="invite-jobTitle">
              Fonction <span className="text-xs font-normal text-muted-foreground">(optionnel)</span>
            </Label>
            <Input id="invite-jobTitle" name="jobTitle" maxLength={80} placeholder="Ex. Chargée de clientèle" />
          </div>

          {inviteState.error ? (
            <p role="alert" className="rounded-lg bg-destructive/10 px-3.5 py-2.5 text-sm font-medium text-destructive">
              {inviteState.error}
            </p>
          ) : null}

          <div className="mt-1 flex items-center justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setInviteOpen(false)}>
              Annuler
            </Button>
            <FormButton pendingLabel="Envoi de l'invitation…" className="gap-2">
              <MailPlus className="size-4" />
              Envoyer l&apos;invitation
            </FormButton>
          </div>
        </form>
      </Dialog>
    </div>
  )
}
