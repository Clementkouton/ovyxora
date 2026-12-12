import { notFound, redirect } from "next/navigation"
import { prisma } from "@/lib/prisma"
import { getActiveWorkspace } from "@/lib/workspace-context"
import { requireBusinessMembership } from "@/lib/session"
import { BRANCH_MANAGER_ROLE_NAME, getBranchAccessContext } from "@/lib/branch-scope"
import { BranchDetailView } from "./branch-detail-client"

/**
 * ===========================================================================
 * OVYXORA — Fiche d'un établissement (multi-Branch, Étape 3)
 * ---------------------------------------------------------------------------
 * Vue locale d'une agence : indicateurs (effectifs, prestations, rendez-vous,
 * encaissements confirmés du mois et cumulés via PaymentRecord), planning à
 * venir, équipe affectée, prestations et paramètres. Un membre dont le
 * périmètre est limité à un établissement ne peut ouvrir que sa propre fiche.
 * ===========================================================================
 */

export const metadata = { title: "Fiche établissement" }

interface BranchDetailPageProps {
  params: Promise<{ id: string }>
}

export default async function BranchDetailPage({ params }: BranchDetailPageProps) {
  const { id } = await params
  const workspace = await getActiveWorkspace({ redirectTo: "/business/branches" })
  const guard = await requireBusinessMembership(workspace.organization.id)

  const organizationId = workspace.organization.id
  const access = await getBranchAccessContext(organizationId, guard.user.id)
  if (!access?.canView) {
    redirect("/business/dashboard")
  }
  if (access.scope.kind === "BRANCH" && access.scope.branchId !== id) {
    redirect("/business/branches")
  }

  const branch = await prisma.branch.findFirst({
    where: { id, organizationId },
  })
  if (!branch) {
    notFound()
  }

  const now = new Date()
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1)

  const [
    assignedMembers,
    services,
    upcomingBookings,
    monthBookingsCount,
    monthRevenue,
    totalRevenue,
    orgMembers,
  ] = await Promise.all([
    prisma.organizationMember.findMany({
      where: { organizationId, isActive: true, branchId: branch.id },
      include: {
        user: { select: { name: true, email: true, avatarUrl: true } },
        customRole: { select: { name: true } },
      },
      orderBy: { joinedAt: "asc" },
    }),
    prisma.service.findMany({
      where: { organizationId, branchId: branch.id },
      orderBy: { createdAt: "desc" },
      select: { id: true, title: true, price: true, durationMinutes: true, isActive: true },
    }),
    prisma.booking.findMany({
      where: {
        organizationId,
        branchId: branch.id,
        startTime: { gte: now },
        status: { in: ["PENDING", "CONFIRMED"] },
      },
      orderBy: { startTime: "asc" },
      take: 10,
      include: {
        service: { select: { title: true } },
        client: { select: { name: true } },
        staff: { select: { name: true } },
      },
    }),
    prisma.booking.count({
      where: { organizationId, branchId: branch.id, startTime: { gte: startOfMonth } },
    }),
    prisma.paymentRecord.aggregate({
      where: {
        organizationId,
        status: "CONFIRMED",
        booking: { branchId: branch.id },
        paidAt: { gte: startOfMonth },
      },
      _sum: { amount: true },
    }),
    prisma.paymentRecord.aggregate({
      where: {
        organizationId,
        status: "CONFIRMED",
        booking: { branchId: branch.id },
      },
      _sum: { amount: true },
    }),
    // Toute l'équipe active (candidats à la désignation de responsable /
    // à l'affectation — filtrés côté interface selon le périmètre).
    prisma.organizationMember.findMany({
      where: { organizationId, isActive: true },
      include: {
        user: { select: { name: true, email: true, avatarUrl: true } },
        customRole: { select: { name: true } },
      },
      orderBy: { joinedAt: "asc" },
    }),
  ])

  return (
    <BranchDetailView
      organizationId={organizationId}
      organizationName={workspace.organization.name}
      currency={workspace.organization.currency}
      scopeKind={access.scope.kind}
      canUpdate={access.canUpdate}
      canDelete={access.canDelete}
      canAssignStaff={access.canAssignStaff}
      managerRoleName={BRANCH_MANAGER_ROLE_NAME}
      branch={{
        id: branch.id,
        name: branch.name,
        address: branch.address,
        city: branch.city,
        phone: branch.phone,
        email: branch.email,
        isMain: branch.isMain,
        isActive: branch.isActive,
        openingHours: branch.openingHours,
      }}
      stats={{
        memberCount: assignedMembers.length,
        serviceCount: services.length,
        upcomingCount: upcomingBookings.length,
        monthBookingsCount,
        revenueMonth: monthRevenue._sum.amount ?? 0,
        revenueTotal: totalRevenue._sum.amount ?? 0,
      }}
      upcoming={upcomingBookings.map((booking) => ({
        id: booking.id,
        serviceName: booking.service.title,
        clientName: booking.client.name,
        staffName: booking.staff?.name ?? null,
        startTime: booking.startTime.toISOString(),
        status: booking.status,
      }))}
      assignedMembers={assignedMembers.map((member) => ({
        id: member.id,
        name: member.user.name,
        email: member.user.email,
        avatarUrl: member.user.avatarUrl,
        role: member.role,
        customRoleName: member.customRole?.name ?? null,
      }))}
      services={services.map((service) => ({
        id: service.id,
        title: service.title,
        price: service.price,
        durationMinutes: service.durationMinutes,
        isActive: service.isActive,
      }))}
      candidates={orgMembers
        .filter((member) => member.role !== "OWNER")
        .map((member) => ({
          id: member.id,
          name: member.user.name,
          email: member.user.email,
          role: member.role,
          customRoleName: member.customRole?.name ?? null,
          branchId: member.branchId,
        }))}
    />
  )
}
