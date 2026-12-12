import { prisma } from "@/lib/prisma"
import { getActiveWorkspace } from "@/lib/workspace-context"
import { requireBusinessMembership } from "@/lib/session"
import { hasPermission } from "@/lib/rbac-core"
import { BooklyView } from "@/app/business/bookly/bookly-client"

/**
 * ===========================================================================
 * OVYXORA — Page BooklyPro (LOT 6a + Étape 4)
 * ---------------------------------------------------------------------------
 * Catalogue de prestations, agenda de l'équipe (prochains rendez-vous avec
 * actions Confirmer / Terminer / Annuler et pont CashFlow AI), réservations
 * manuelles et historique. Consultation ouverte à tous les membres du module.
 * Étape 4 (incréments) : statistiques sur 90 jours calculées côté serveur
 * (volume, taux d'annulation, taux de confirmation, chiffre d'affaires des
 * prestations réalisées, prestations les plus demandées, clients distincts).
 * Les données existantes restent inchangées.
 * ===========================================================================
 */

export const metadata = { title: "BooklyPro" }

const DAY_MS = 24 * 3600 * 1000

export default async function BooklyPage() {
  const workspace = await getActiveWorkspace({ redirectTo: "/business/bookly" })
  const guard = await requireBusinessMembership(workspace.organization.id, {
    module: "BOOKLY_PRO",
    permission: ["booking_manage_all", "booking_manage_own"],
  })

  const organizationId = workspace.organization.id
  const canManageAll = hasPermission(guard.membership.role, "booking_manage_all")
  const since = new Date(Date.now() - 90 * DAY_MS)

  const [services, members, upcoming, past, statusCounts, topServicesRaw, completedForRevenue, distinctClients] =
    await Promise.all([
      prisma.service.findMany({
        where: { organizationId },
        orderBy: { createdAt: "desc" },
      }),
      prisma.organizationMember.findMany({
        where: { organizationId, isActive: true },
        include: { user: { select: { id: true, name: true } } },
        orderBy: { joinedAt: "asc" },
      }),
      prisma.booking.findMany({
        where: { organizationId, status: { in: ["PENDING", "CONFIRMED"] } },
        include: {
          service: { select: { id: true, title: true, durationMinutes: true } },
          client: { select: { id: true, name: true, email: true, phone: true } },
          staff: { select: { id: true, name: true } },
        },
        orderBy: { startTime: "asc" },
        take: 60,
      }),
      prisma.booking.findMany({
        where: { organizationId, status: { in: ["COMPLETED", "CANCELLED"] } },
        include: {
          service: { select: { id: true, title: true, durationMinutes: true } },
          client: { select: { id: true, name: true, email: true, phone: true } },
          staff: { select: { id: true, name: true } },
        },
        orderBy: { startTime: "desc" },
        take: 40,
      }),
      prisma.booking.groupBy({
        by: ["status"],
        _count: { _all: true },
        where: { organizationId, startTime: { gte: since } },
      }),
      prisma.booking.groupBy({
        by: ["serviceId"],
        _count: { _all: true },
        where: { organizationId, startTime: { gte: since } },
        orderBy: { _count: { serviceId: "desc" } },
        take: 5,
      }),
      prisma.booking.findMany({
        where: { organizationId, status: "COMPLETED", startTime: { gte: since } },
        select: { service: { select: { price: true } } },
      }),
      prisma.booking.findMany({
        where: { organizationId, startTime: { gte: since } },
        select: { clientId: true },
        distinct: ["clientId"],
      }),
    ])

  // Résolution des titres des prestations les plus demandées.
  const serviceTitleById = new Map(services.map((service) => [service.id, service.title]))
  const topServices = topServicesRaw.map((row) => ({
    serviceId: row.serviceId,
    serviceTitle: serviceTitleById.get(row.serviceId) ?? "Prestation supprimée",
    bookingsCount: row._count._all,
  }))

  // Statistiques 90 jours (Étape 4) — agrégats serveur.
  const byStatus: Record<string, number> = {}
  for (const row of statusCounts) {
    byStatus[row.status] = row._count._all
  }
  const totalBookings = Object.values(byStatus).reduce((sum, count) => sum + count, 0)
  const completedCount = byStatus.COMPLETED ?? 0
  const cancelledCount = byStatus.CANCELLED ?? 0
  const confirmedCount = byStatus.CONFIRMED ?? 0
  const pendingCount = byStatus.PENDING ?? 0
  const completedRevenue = completedForRevenue.reduce((sum, booking) => sum + booking.service.price, 0)

  return (
    <BooklyView
      organizationId={organizationId}
      organizationSlug={workspace.organization.slug}
      currency={workspace.organization.currency}
      currentUserId={guard.user.id}
      canManageAll={canManageAll}
      stats={{
        windowDays: 90,
        totalBookings,
        pending: pendingCount,
        confirmed: confirmedCount,
        completed: completedCount,
        cancelled: cancelledCount,
        cancellationRate: totalBookings > 0 ? Math.round((cancelledCount / totalBookings) * 100) : 0,
        completionRate: totalBookings > 0 ? Math.round((completedCount / totalBookings) * 100) : 0,
        completedRevenue,
        distinctClients: distinctClients.length,
        topServices,
      }}
      services={services.map((service) => ({
        id: service.id,
        title: service.title,
        description: service.description,
        category: service.category,
        durationMinutes: service.durationMinutes,
        price: service.price,
        currency: service.currency,
        isActive: service.isActive,
        assignedStaffIds: service.assignedStaffIds,
      }))}
      members={members.map((member) => ({
        userId: member.user.id,
        name: member.user.name,
        role: member.role,
      }))}
      upcoming={upcoming.map((booking) => ({
        id: booking.id,
        status: booking.status,
        startTime: booking.startTime.toISOString(),
        endTime: booking.endTime.toISOString(),
        clientNotes: booking.clientNotes,
        invoiceId: booking.invoiceId,
        serviceId: booking.service.id,
        serviceTitle: booking.service.title,
        clientId: booking.client.id,
        clientName: booking.client.name,
        clientEmail: booking.client.email,
        clientPhone: booking.client.phone,
        staffId: booking.staff?.id ?? null,
        staffName: booking.staff?.name ?? null,
      }))}
      past={past.map((booking) => ({
        id: booking.id,
        status: booking.status,
        startTime: booking.startTime.toISOString(),
        endTime: booking.endTime.toISOString(),
        clientNotes: booking.clientNotes,
        invoiceId: booking.invoiceId,
        serviceId: booking.service.id,
        serviceTitle: booking.service.title,
        clientId: booking.client.id,
        clientName: booking.client.name,
        clientEmail: booking.client.email,
        clientPhone: booking.client.phone,
        staffId: booking.staff?.id ?? null,
        staffName: booking.staff?.name ?? null,
      }))}
    />
  )
}
