"use client"

import { useEffect, useRef, useState, useActionState, useTransition } from "react"
import { useRouter } from "next/navigation"
import {
  Building2,
  CalendarDays,
  CircleAlert,
  CircleCheck,
  Clock,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Power,
  Star,
  Trash2,
  UsersRound,
} from "lucide-react"
import {
  assignMemberBranchAction,
  deleteBranchAction,
  saveBranchAction,
  setBranchStatusAction,
} from "@/lib/actions/branches"
import { INITIAL_AUTH_STATE } from "@/lib/actions/types"
import { MEMBER_ROLE_BADGE_VARIANTS, MEMBER_ROLE_LABELS, type MemberRole } from "@/lib/rbac-core"
import {
  BRANCH_DAY_KEYS,
  BRANCH_DAY_LABELS,
  formatOpeningHours,
  parseOpeningHours,
  type BranchDayKey,
} from "@/lib/branch-utils"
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
 * OVYXORA — Interface client des Établissements (Étape 3) : portefeuille des
 * agences (siège, contact, horaires, indicateurs), dialog de création /
 * modification, activation, suppression d'établissement vide et tableau des
 * affectations du personnel. Les permissions sont revérifiées côté serveur
 * dans chaque action — l'interface ne fait que refléter les droits résolus.
 */

export interface BranchCardItem {
  id: string
  name: string
  address: string | null
  city: string | null
  phone: string | null
  email: string | null
  isMain: boolean
  isActive: boolean
  openingHours: string
  memberCount: number
  serviceCount: number
  upcomingCount: number
  managerName: string | null
}

export interface BranchMemberRow {
  id: string
  name: string
  email: string
  avatarUrl: string | null
  role: string
  customRoleName: string | null
  branchId: string | null
  isOwner: boolean
}

interface BranchesViewProps {
  organizationId: string
  organizationName: string
  currency: string
  currentUserId: string
  scopeKind: "ALL" | "BRANCH"
  canCreate: boolean
  canUpdate: boolean
  canDelete: boolean
  canAssignStaff: boolean
  branches: BranchCardItem[]
  members: BranchMemberRow[]
}

export function BranchesView({
  organizationId,
  organizationName,
  scopeKind,
  canCreate,
  canUpdate,
  canDelete,
  canAssignStaff,
  branches,
  members,
}: BranchesViewProps) {
  const router = useRouter()
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<BranchCardItem | null>(null)
  const [feedback, setFeedback] = useState<{ kind: "success" | "error"; message: string } | null>(null)
  const [pendingAction, startAction] = useTransition()
  const dialogWasOpen = useRef(false)

  const [saveState, saveFormAction] = useActionState(saveBranchAction, INITIAL_AUTH_STATE)
  const editingHours = editing ? parseOpeningHours(editing.openingHours) : null

  // Fermeture du dialog + rafraîchissement après un enregistrement réussi.
  useEffect(() => {
    if (saveState.success && dialogWasOpen.current) {
      dialogWasOpen.current = false
      setDialogOpen(false)
      setEditing(null)
      setFeedback({ kind: "success", message: saveState.success })
      router.refresh()
    }
  }, [saveState, router])

  function runAction(
    action: (
      prevState: typeof INITIAL_AUTH_STATE,
      formData: FormData
    ) => Promise<{ error?: string | null; success?: string | null }>,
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

  function openCreateDialog() {
    dialogWasOpen.current = true
    setEditing(null)
    setDialogOpen(true)
  }

  function openEditDialog(branch: BranchCardItem) {
    dialogWasOpen.current = true
    setEditing(branch)
    setDialogOpen(true)
  }

  const branchNameById = new Map(branches.map((branch) => [branch.id, branch.name]))

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold sm:text-2xl">Établissements</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {branches.length} établissement{branches.length > 1 ? "s" : ""} dans {organizationName}
            {scopeKind === "BRANCH" ? " — votre périmètre est limité à votre établissement d'affectation" : ""}
          </p>
        </div>
        {canCreate ? (
          <Button onClick={openCreateDialog} className="gap-2">
            <Plus className="size-4" />
            Nouvel établissement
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

      {/* Portefeuille des établissements */}
      {branches.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
            <Building2 className="size-8 text-muted-foreground" />
            <p className="text-sm font-medium">Aucun établissement enregistré</p>
            <p className="max-w-md text-sm text-muted-foreground">
              Créez votre premier établissement : il deviendra automatiquement le siège de
              l&apos;organisation. Vous pourrez ensuite y affecter vos collaborateurs et désigner un
              responsable d&apos;établissement.
            </p>
            {canCreate ? (
              <Button onClick={openCreateDialog} className="gap-2">
                <Plus className="size-4" /> Créer le premier établissement
              </Button>
            ) : null}
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {branches.map((branch) => {
            const hours = parseOpeningHours(branch.openingHours)
            return (
              <Card key={branch.id} className={branch.isActive ? "" : "opacity-75"}>
                <CardHeader className="pb-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <CardTitle className="text-base">{branch.name}</CardTitle>
                    {branch.isMain ? (
                      <Badge variant="amber" className="gap-1">
                        <Star className="size-3" /> Siège
                      </Badge>
                    ) : null}
                    <Badge variant={branch.isActive ? "success" : "muted"}>
                      {branch.isActive ? "Actif" : "Désactivé"}
                    </Badge>
                  </div>
                  <CardDescription>
                    {branch.managerName
                      ? `Responsable : ${branch.managerName}`
                      : "Aucun responsable désigné"}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="space-y-1.5 text-sm text-muted-foreground">
                    {branch.address || branch.city ? (
                      <p className="flex items-start gap-2">
                        <MapPin className="mt-0.5 size-3.5 shrink-0" />
                        <span>
                          {[branch.address, branch.city].filter(Boolean).join(", ")}
                        </span>
                      </p>
                    ) : null}
                    {branch.phone ? (
                      <p className="flex items-center gap-2">
                        <Phone className="size-3.5 shrink-0" />
                        {branch.phone}
                      </p>
                    ) : null}
                    {branch.email ? (
                      <p className="flex items-center gap-2">
                        <Mail className="size-3.5 shrink-0" />
                        <span className="truncate">{branch.email}</span>
                      </p>
                    ) : null}
                  </div>

                  <div className="rounded-xl border p-3">
                    <p className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold">
                      <Clock className="size-3.5" /> Horaires d&apos;ouverture
                    </p>
                    <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
                      {BRANCH_DAY_KEYS.map((day) => (
                        <div key={day} className="flex items-center justify-between gap-2">
                          <dt className="text-muted-foreground">{BRANCH_DAY_LABELS[day]}</dt>
                          <dd className={hours[day] ? "font-medium" : "text-muted-foreground"}>
                            {formatOpeningHours(hours[day])}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </div>

                  <div className="flex flex-wrap gap-2 text-xs">
                    <span className="flex items-center gap-1.5 rounded-lg border px-2 py-1">
                      <UsersRound className="size-3.5 text-muted-foreground" />
                      {branch.memberCount} en poste
                    </span>
                    <span className="flex items-center gap-1.5 rounded-lg border px-2 py-1">
                      <CalendarDays className="size-3.5 text-muted-foreground" />
                      {branch.serviceCount} prestation{branch.serviceCount > 1 ? "s" : ""}
                    </span>
                    <span className="flex items-center gap-1.5 rounded-lg border px-2 py-1">
                      <Clock className="size-3.5 text-muted-foreground" />
                      {branch.upcomingCount} RDV à venir
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 border-t pt-3">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => router.push(`/business/branches/${branch.id}`)}
                    >
                      Ouvrir la fiche
                    </Button>
                    {canUpdate ? (
                      <Button variant="ghost" size="sm" className="gap-1.5" onClick={() => openEditDialog(branch)}>
                        <Pencil className="size-3.5" /> Modifier
                      </Button>
                    ) : null}
                    {canUpdate && !branch.isMain ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="gap-1.5"
                        disabled={pendingAction}
                        onClick={() =>
                          runAction(setBranchStatusAction, {
                            organizationId,
                            branchId: branch.id,
                            nextActive: branch.isActive ? "false" : "true",
                          })
                        }
                      >
                        <Power className="size-3.5" />
                        {branch.isActive ? "Désactiver" : "Réactiver"}
                      </Button>
                    ) : null}
                    {canDelete && !branch.isMain ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={pendingAction}
                        className="gap-1.5 text-destructive hover:text-destructive"
                        onClick={() => {
                          if (
                            window.confirm(
                              `Supprimer définitivement l'établissement « ${branch.name} » ? Cette opération n'est possible que s'il ne contient plus aucune donnée.`
                            )
                          ) {
                            runAction(deleteBranchAction, {
                              organizationId,
                              branchId: branch.id,
                            })
                          }
                        }}
                      >
                        <Trash2 className="size-3.5" /> Supprimer
                      </Button>
                    ) : null}
                  </div>
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}

      {/* Affectation des collaborateurs */}
      <Card>
        <CardHeader>
          <CardTitle>Affectation des collaborateurs</CardTitle>
          <CardDescription>
            {scopeKind === "ALL"
              ? "Rattachez chaque membre à un établissement : son périmètre (planning local, équipe, revenus) suit son affectation. Les membres non affectés conservent un périmètre global."
              : "Vous gérez les collaborateurs de votre établissement : vous pouvez y affecter des membres sans établissement. Le retrait d'affectation est réservé au responsable général."}
          </CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          {members.length === 0 ? (
            <p className="text-sm text-muted-foreground">Aucun collaborateur dans votre périmètre.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Collaborateur</TableHead>
                  <TableHead>Rôle</TableHead>
                  <TableHead>Établissement</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {members.map((member) => {
                  const role = member.role as MemberRole
                  const canEditAssignment = canAssignStaff && !member.isOwner
                  const currentBranchName = member.branchId
                    ? branchNameById.get(member.branchId) ?? "Établissement"
                    : null
                  return (
                    <TableRow key={member.id}>
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <Avatar name={member.name} src={member.avatarUrl} />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold">{member.name}</p>
                            <p className="truncate text-xs text-muted-foreground">{member.email}</p>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap gap-1.5">
                          <Badge variant={MEMBER_ROLE_BADGE_VARIANTS[role] ?? "outline"}>
                            {MEMBER_ROLE_LABELS[role] ?? role}
                          </Badge>
                          {member.customRoleName ? (
                            <Badge variant="info">{member.customRoleName}</Badge>
                          ) : null}
                        </div>
                      </TableCell>
                      <TableCell>
                        {canEditAssignment ? (
                          <Select
                            aria-label={`Établissement de ${member.name}`}
                            defaultValue={member.branchId ?? ""}
                            disabled={pendingAction}
                            className="h-8 w-56"
                            onChange={(event) =>
                              runAction(assignMemberBranchAction, {
                                organizationId,
                                memberId: member.id,
                                branchId: event.target.value,
                              })
                            }
                          >
                            {scopeKind === "ALL" ? (
                              <option value="">Aucun — périmètre global</option>
                            ) : (
                              <option value="" disabled>
                                Périmètre global (réservé au responsable général)
                              </option>
                            )}
                            {(scopeKind === "ALL"
                              ? branches
                              : branches.filter((branch) => branch.id === member.branchId || member.branchId === null)
                            ).map((branch) => (
                              <option key={branch.id} value={branch.id}>
                                {branch.name}
                                {branch.isMain ? " — siège" : ""}
                                {!branch.isActive ? " — désactivé" : ""}
                              </option>
                            ))}
                          </Select>
                        ) : (
                          <Badge variant={member.branchId ? "muted" : "outline"}>
                            {member.isOwner
                              ? "Propriétaire — périmètre global"
                              : currentBranchName ?? "Global"}
                          </Badge>
                        )}
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Dialog création / modification d'établissement */}
      <Dialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        title={editing ? `Modifier « ${editing.name} »` : "Nouvel établissement"}
        description={
          editing
            ? "Mettez à jour les informations et les horaires de cet établissement."
            : "Le premier établissement créé devient automatiquement le siège de l'organisation."
        }
      >
        <form
          key={editing?.id ?? "create"}
          action={saveFormAction}
          className="flex flex-col gap-4"
        >
          <input type="hidden" name="organizationId" value={organizationId} />
          <input type="hidden" name="branchId" value={editing?.id ?? ""} />

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="branch-name">Nom de l&apos;établissement</Label>
            <Input
              id="branch-name"
              name="name"
              required
              maxLength={80}
              defaultValue={editing?.name ?? ""}
              placeholder="ex. Agence Plateau"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="branch-address">Adresse</Label>
              <Input
                id="branch-address"
                name="address"
                maxLength={160}
                defaultValue={editing?.address ?? ""}
                placeholder="ex. Rue des Jardins, Cocody"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="branch-city">Ville</Label>
              <Input
                id="branch-city"
                name="city"
                maxLength={80}
                defaultValue={editing?.city ?? ""}
                placeholder="ex. Abidjan"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="branch-phone">Téléphone</Label>
              <Input
                id="branch-phone"
                name="phone"
                type="tel"
                maxLength={30}
                defaultValue={editing?.phone ?? ""}
                placeholder="ex. +225 07 00 00 00 00"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="branch-email">E-mail</Label>
              <Input
                id="branch-email"
                name="email"
                type="email"
                maxLength={120}
                defaultValue={editing?.email ?? ""}
                placeholder="ex. plateau@entreprise.com"
              />
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <Label>Horaires d&apos;ouverture</Label>
            <p className="text-xs text-muted-foreground">
              Une ligne par jour — laissez vide pour un jour de fermeture (ex. « 09:00-18:00 », « 8h-12h »).
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              {BRANCH_DAY_KEYS.map((day: BranchDayKey) => (
                <div key={day} className="flex items-center gap-2">
                  <span className="w-20 shrink-0 text-xs font-medium text-muted-foreground">
                    {BRANCH_DAY_LABELS[day]}
                  </span>
                  <Input
                    name={`hours-${day}`}
                    maxLength={40}
                    defaultValue={editingHours?.[day] ?? ""}
                    placeholder="Fermé"
                    aria-label={`Horaires du ${BRANCH_DAY_LABELS[day]}`}
                  />
                </div>
              ))}
            </div>
          </div>

          {saveState.error ? (
            <p role="alert" className="rounded-lg bg-destructive/10 px-3.5 py-2.5 text-sm font-medium text-destructive">
              {saveState.error}
            </p>
          ) : null}

          <div className="mt-1 flex items-center justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
              Annuler
            </Button>
            <FormButton pendingLabel="Enregistrement…" className="gap-2">
              <Pencil className="size-4" />
              {editing ? "Enregistrer les modifications" : "Créer l'établissement"}
            </FormButton>
          </div>
        </form>
      </Dialog>
    </div>
  )
}
