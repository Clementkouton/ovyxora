"use client"

import { useEffect, useRef, useState, useActionState, useTransition } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  ArrowLeft,
  BadgeCheck,
  CalendarDays,
  CircleAlert,
  CircleCheck,
  Clock,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Power,
  ShieldCheck,
  Star,
  Trash2,
  UsersRound,
  Wallet,
} from "lucide-react"
import {
  assignMemberBranchAction,
  deleteBranchAction,
  saveBranchAction,
  setBranchManagerAction,
  setBranchStatusAction,
} from "@/lib/actions/branches"
import { INITIAL_AUTH_STATE } from "@/lib/actions/types"
import { MEMBER_ROLE_BADGE_VARIANTS, MEMBER_ROLE_LABELS, type MemberRole } from "@/lib/rbac-core"
import { STATUS_LABELS, formatCurrency, formatDateTime } from "@/lib/format"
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
 * OVYXORA — Interface client de la fiche établissement (Étape 3) : indicateurs
 * locaux, planning à venir, équipe affectée, prestations, désignation du
 * responsable d'établissement et paramètres (modification, activation,
 * suppression). Les permissions sont revérifiées dans chaque server action.
 */

export interface BranchDetail {
  id: string
  name: string
  address: string | null
  city: string | null
  phone: string | null
  email: string | null
  isMain: boolean
  isActive: boolean
  openingHours: string
}

export interface BranchStats {
  memberCount: number
  serviceCount: number
  upcomingCount: number
  monthBookingsCount: number
  revenueMonth: number
  revenueTotal: number
}

export interface BranchUpcomingItem {
  id: string
  serviceName: string
  clientName: string
  staffName: string | null
  startTime: string
  status: string
}

export interface BranchAssignedMember {
  id: string
  name: string
  email: string
  avatarUrl: string | null
  role: string
  customRoleName: string | null
}

export interface BranchServiceItem {
  id: string
  title: string
  price: number
  durationMinutes: number
  isActive: boolean
}

export interface BranchCandidate {
  id: string
  name: string
  email: string
  role: string
  customRoleName: string | null
  branchId: string | null
}

interface BranchDetailViewProps {
  organizationId: string
  organizationName: string
  currency: string
  scopeKind: "ALL" | "BRANCH"
  canUpdate: boolean
  canDelete: boolean
  canAssignStaff: boolean
  managerRoleName: string
  branch: BranchDetail
  stats: BranchStats
  upcoming: BranchUpcomingItem[]
  assignedMembers: BranchAssignedMember[]
  services: BranchServiceItem[]
  candidates: BranchCandidate[]
}

export function BranchDetailView({
  organizationId,
  organizationName,
  currency,
  scopeKind,
  canUpdate,
  canDelete,
  canAssignStaff,
  managerRoleName,
  branch,
  stats,
  upcoming,
  assignedMembers,
  services,
  candidates,
}: BranchDetailViewProps) {
  const router = useRouter()
  const [dialogOpen, setDialogOpen] = useState(false)
  const [feedback, setFeedback] = useState<{ kind: "success" | "error"; message: string } | null>(null)
  const [pendingAction, startAction] = useTransition()
  const [managerCandidateId, setManagerCandidateId] = useState("")
  const dialogWasOpen = useRef(false)

  const [saveState, saveFormAction] = useActionState(saveBranchAction, INITIAL_AUTH_STATE)
  const hours = parseOpeningHours(branch.openingHours)

  const currentManager = candidates.find(
    (candidate) =>
      candidate.customRoleName === managerRoleName && candidate.branchId === branch.id
  )
  const canDesignate = canUpdate && canAssignStaff

  useEffect(() => {
    if (saveState.success && dialogWasOpen.current) {
      dialogWasOpen.current = false
      setDialogOpen(false)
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

  // Candidats à la désignation : sans rôle personnalisé conflictuel, ou
  // déjà responsable de CET établissement (pour le retrait).
  const designableCandidates = candidates.filter(
    (candidate) => !candidate.customRoleName || candidate.customRoleName === managerRoleName
  )

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link
          href="/business/branches"
          className="mb-2 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" /> Tous les établissements
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-xl font-bold sm:text-2xl">{branch.name}</h1>
          {branch.isMain ? (
            <Badge variant="amber" className="gap-1">
              <Star className="size-3" /> Siège
            </Badge>
          ) : null}
          <Badge variant={branch.isActive ? "success" : "muted"}>
            {branch.isActive ? "Actif" : "Désactivé"}
          </Badge>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          Établissement de {organizationName}
          {currentManager ? ` · responsable : ${currentManager.name}` : " · aucun responsable désigné"}
        </p>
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

      {/* Indicateurs de l'établissement */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Équipe en poste</CardTitle>
            <UsersRound className="size-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{stats.memberCount}</p>
            <p className="text-xs text-muted-foreground">collaborateurs affectés</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Prestations</CardTitle>
            <BadgeCheck className="size-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{stats.serviceCount}</p>
            <p className="text-xs text-muted-foreground">
              {stats.serviceCount > 0 ? "au catalogue de cet établissement" : "aucune prestation locale"}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">RDV à venir</CardTitle>
            <CalendarDays className="size-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{stats.upcomingCount}</p>
            <p className="text-xs text-muted-foreground">
              {stats.monthBookingsCount} réservation{stats.monthBookingsCount > 1 ? "s" : ""} ce mois-ci
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Encaissements du mois</CardTitle>
            <Wallet className="size-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{formatCurrency(stats.revenueMonth, currency)}</p>
            <p className="text-xs text-muted-foreground">paiements confirmés depuis le 1er du mois</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Encaissements cumulés</CardTitle>
            <Wallet className="size-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{formatCurrency(stats.revenueTotal, currency)}</p>
            <p className="text-xs text-muted-foreground">depuis la création de l&apos;établissement</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Coordonnées</CardTitle>
            <MapPin className="size-4 text-muted-foreground" />
          </CardHeader>
          <CardContent className="space-y-1 text-sm text-muted-foreground">
            {branch.address || branch.city ? (
              <p className="flex items-start gap-2">
                <MapPin className="mt-0.5 size-3.5 shrink-0" />
                {[branch.address, branch.city].filter(Boolean).join(", ")}
              </p>
            ) : (
              <p>Adresse non renseignée</p>
            )}
            {branch.phone ? (
              <p className="flex items-center gap-2">
                <Phone className="size-3.5 shrink-0" /> {branch.phone}
              </p>
            ) : null}
            {branch.email ? (
              <p className="flex items-center gap-2">
                <Mail className="size-3.5 shrink-0" />
                <span className="truncate">{branch.email}</span>
              </p>
            ) : null}
          </CardContent>
        </Card>
      </div>

      {/* Planning local */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold">Planning à venir</CardTitle>
          <CardDescription>
            Les 10 prochaines réservations actives de cet établissement (BooklyPro).
          </CardDescription>
        </CardHeader>
        <CardContent className="px-0 pb-0">
          {upcoming.length === 0 ? (
            <p className="px-6 pb-6 text-sm text-muted-foreground">
              Aucun rendez-vous à venir pour cet établissement.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Prestation</TableHead>
                  <TableHead>Client</TableHead>
                  <TableHead>Collaborateur</TableHead>
                  <TableHead>Date & heure</TableHead>
                  <TableHead>Statut</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {upcoming.map((booking) => {
                  const label =
                    STATUS_LABELS.booking[booking.status] ?? booking.status
                  return (
                    <TableRow key={booking.id}>
                      <TableCell className="text-sm font-medium">{booking.serviceName}</TableCell>
                      <TableCell className="text-sm">{booking.clientName}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {booking.staffName ?? "—"}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-sm">
                        <span className="flex items-center gap-1.5">
                          <Clock className="size-3.5 text-muted-foreground" />
                          {formatDateTime(booking.startTime)}
                        </span>
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            booking.status === "CONFIRMED"
                              ? "success"
                              : booking.status === "PENDING"
                                ? "warning"
                                : "muted"
                          }
                        >
                          {label}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Équipe affectée */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold">Équipe affectée</CardTitle>
          <CardDescription>
            Collaborateurs rattachés à cet établissement
            {scopeKind === "ALL"
              ? " — le retrait d'affectation rend leur périmètre global."
              : " (votre périmètre local)."}
          </CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          {assignedMembers.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Aucun collaborateur affecté à cet établissement pour le moment.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Collaborateur</TableHead>
                  <TableHead>Rôle</TableHead>
                  {scopeKind === "ALL" && canAssignStaff ? (
                    <TableHead className="text-right">Action</TableHead>
                  ) : null}
                </TableRow>
              </TableHeader>
              <TableBody>
                {assignedMembers.map((member) => {
                  const role = member.role as MemberRole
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
                      {scopeKind === "ALL" && canAssignStaff ? (
                        <TableCell className="text-right">
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={pendingAction}
                            className="gap-1.5 text-destructive hover:text-destructive"
                            onClick={() =>
                              runAction(assignMemberBranchAction, {
                                organizationId,
                                memberId: member.id,
                                branchId: "",
                              })
                            }
                          >
                            Retirer de l&apos;établissement
                          </Button>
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

      {/* Prestations locales */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold">Prestations de l&apos;établissement</CardTitle>
          <CardDescription>
            Catalogue BooklyPro rattaché à cet établissement (la gestion des prestations reste dans le
            module BooklyPro).
          </CardDescription>
        </CardHeader>
        <CardContent className="px-0 pb-0">
          {services.length === 0 ? (
            <p className="px-6 pb-6 text-sm text-muted-foreground">
              Aucune prestation rattachée à cet établissement.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Prestation</TableHead>
                  <TableHead>Durée</TableHead>
                  <TableHead>Tarif</TableHead>
                  <TableHead>État</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {services.map((service) => (
                  <TableRow key={service.id}>
                    <TableCell className="text-sm font-medium">{service.title}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {service.durationMinutes} min
                    </TableCell>
                    <TableCell className="text-sm">{formatCurrency(service.price, currency)}</TableCell>
                    <TableCell>
                      <Badge variant={service.isActive ? "success" : "muted"}>
                        {service.isActive ? "Active" : "Inactive"}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Paramètres & désignation du responsable */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-sm font-semibold">
            <ShieldCheck className="size-4 text-amber-500" /> Paramètres de l&apos;établissement
          </CardTitle>
          <CardDescription>
            Modification, activation et désignation du responsable — chaque opération est vérifiée
            (RBAC granulaire) et journalisée dans l&apos;audit OVYXORA.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            {canUpdate ? (
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5"
                onClick={() => {
                  dialogWasOpen.current = true
                  setDialogOpen(true)
                }}
              >
                <Pencil className="size-3.5" /> Modifier la fiche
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
                    runAction(deleteBranchAction, { organizationId, branchId: branch.id }, () =>
                      router.push("/business/branches")
                    )
                  }
                }}
              >
                <Trash2 className="size-3.5" /> Supprimer
              </Button>
            ) : null}
            {!canUpdate && !canDelete ? (
              <p className="text-sm text-muted-foreground">
                Votre rôle couvre la consultation de cet établissement ; les modifications sont
                réservées au responsable général (RBAC granulaire).
              </p>
            ) : null}
          </div>

          {canDesignate ? (
            <div className="border-t pt-4">
              <p className="mb-1 text-sm font-semibold">Responsable d&apos;établissement</p>
              <p className="mb-3 text-xs text-muted-foreground">
                Le responsable reçoit le profil « {managerRoleName} » : planning local, équipe,
                prestations et revenus de cet établissement.
              </p>
              {currentManager ? (
                <div className="flex flex-wrap items-center gap-3">
                  <span className="flex items-center gap-2 text-sm">
                    <ShieldCheck className="size-4 text-amber-500" />
                    <span className="font-medium">{currentManager.name}</span>
                    <span className="text-xs text-muted-foreground">({currentManager.email})</span>
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={pendingAction}
                    onClick={() =>
                      runAction(setBranchManagerAction, {
                        organizationId,
                        branchId: branch.id,
                        memberId: currentManager.id,
                        remove: "true",
                      })
                    }
                  >
                    Retirer la désignation
                  </Button>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <Select
                    aria-label="Désigner un responsable"
                    value={managerCandidateId}
                    disabled={pendingAction || designableCandidates.length === 0}
                    className="h-9 w-72"
                    onChange={(event) => setManagerCandidateId(event.target.value)}
                  >
                    <option value="" disabled>
                      {designableCandidates.length === 0
                        ? "Aucun collaborateur éligible"
                        : "Choisir un collaborateur…"}
                    </option>
                    {designableCandidates.map((candidate) => (
                      <option key={candidate.id} value={candidate.id}>
                        {candidate.name} ({MEMBER_ROLE_LABELS[candidate.role as MemberRole] ?? candidate.role})
                        {candidate.branchId && candidate.branchId !== branch.id ? " — autre établissement" : ""}
                      </option>
                    ))}
                  </Select>
                  <Button
                    size="sm"
                    disabled={pendingAction || !managerCandidateId}
                    onClick={() => {
                      if (!managerCandidateId) return
                      runAction(setBranchManagerAction, {
                        organizationId,
                        branchId: branch.id,
                        memberId: managerCandidateId,
                      })
                    }}
                  >
                    Désigner responsable
                  </Button>
                </div>
              )}
            </div>
          ) : null}
        </CardContent>
      </Card>

      {/* Dialog de modification */}
      <Dialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        title={`Modifier « ${branch.name} »`}
        description="Mettez à jour les informations et les horaires de cet établissement."
      >
        <form action={saveFormAction} className="flex flex-col gap-4">
          <input type="hidden" name="organizationId" value={organizationId} />
          <input type="hidden" name="branchId" value={branch.id} />

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="detail-branch-name">Nom de l&apos;établissement</Label>
            <Input
              id="detail-branch-name"
              name="name"
              required
              maxLength={80}
              defaultValue={branch.name}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="detail-branch-address">Adresse</Label>
              <Input
                id="detail-branch-address"
                name="address"
                maxLength={160}
                defaultValue={branch.address ?? ""}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="detail-branch-city">Ville</Label>
              <Input
                id="detail-branch-city"
                name="city"
                maxLength={80}
                defaultValue={branch.city ?? ""}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="detail-branch-phone">Téléphone</Label>
              <Input
                id="detail-branch-phone"
                name="phone"
                type="tel"
                maxLength={30}
                defaultValue={branch.phone ?? ""}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="detail-branch-email">E-mail</Label>
              <Input
                id="detail-branch-email"
                name="email"
                type="email"
                maxLength={120}
                defaultValue={branch.email ?? ""}
              />
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <Label>Horaires d&apos;ouverture</Label>
            <p className="text-xs text-muted-foreground">
              Une ligne par jour — laissez vide pour un jour de fermeture (ex. « 09:00-18:00 »).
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
                    defaultValue={hours[day] ?? ""}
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
              <Pencil className="size-4" /> Enregistrer les modifications
            </FormButton>
          </div>
        </form>
      </Dialog>
    </div>
  )
}
