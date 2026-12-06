import { prisma } from "@/lib/prisma"
import { getActiveWorkspace } from "@/lib/workspace-context"
import { requireBusinessMembership } from "@/lib/session"
import { hasPermission } from "@/lib/rbac-core"
import { BooklyView } from "@/app/business/bookly/bookly-client"

/**
 * ===========================================================================
 * OVYXORA — Page BooklyPro (LOT 6a)
 * ---------------------------------------------------------------------------
 * Catalogue de prestations, agenda de l'équipe (prochains rendez-vous avec
 * actions Confirmer / Terminer / Annuler et pont CashFlow AI), réservations
 * manuelles et historique. Consultation ouverte à tous les membres du module.
 * ===========================================================================
 */

export const metadata = { title: "BooklyPro" }

export default async function BooklyPage() {
  const workspace = await getActiveWorkspace({ redirectTo: "/business/bookly" })
  const guard = await requireBusinessMembership(workspace.organization.id, {
    module: "BOOKLY_PRO",
    permission: ["booking_manage_all", "booking_manage_own"],
  })

  const organizationId = workspace.organization.id
  const canManageAll = hasPermission(guard.membership.role, "booking_manage_all")

  const [services, members, upcoming, past] = await Promise.all([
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
  ])

  return (
    <BooklyView
      organizationId={organizationId}
      organizationSlug={workspace.organization.slug}
      currency={workspace.organization.currency}
      currentUserId={guard.user.id}
      canManageAll={canManageAll}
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
