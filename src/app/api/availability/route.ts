import type { NextRequest } from "next/server"
import { prisma } from "@/lib/prisma"
import { jsonOk, jsonError } from "@/lib/api"
import { computeAvailableSlots } from "@/lib/booking-availability"

/**
 * ===========================================================================
 * OVYXORA — API publique de disponibilités BooklyPro
 * ---------------------------------------------------------------------------
 * GET /api/availability?org=<slug>&service=<id>&staff=<id>&date=YYYY-MM-DD
 * Renvoie les créneaux libres pour une prestation à une date donnée, avec les
 * horaires d'ouverture de l'organisation. Aucune session requise.
 * ===========================================================================
 */

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url)
  const orgSlug = searchParams.get("org")?.trim() ?? ""
  const serviceId = searchParams.get("service")?.trim() ?? ""
  const staffId = searchParams.get("staff")?.trim() ?? ""
  const date = searchParams.get("date")?.trim() ?? ""

  if (!orgSlug || !serviceId || !DATE_PATTERN.test(date)) {
    return jsonError("Paramètres de disponibilité incomplets ou invalides.", 400)
  }

  const organization = await prisma.organization.findUnique({
    where: { slug: orgSlug },
    select: { id: true, isPublic: true, activeModules: true },
  })

  if (!organization || !organization.isPublic || !organization.activeModules.includes("BOOKLY_PRO")) {
    return jsonError("Réservation en ligne indisponible pour cette organisation.", 404)
  }

  const service = await prisma.service.findUnique({
    where: { id: serviceId },
    select: { id: true, organizationId: true, isActive: true },
  })
  if (!service || service.organizationId !== organization.id || !service.isActive) {
    return jsonError("Prestation indisponible.", 404)
  }

  const availability = await computeAvailableSlots({
    organizationId: organization.id,
    serviceId,
    staffId: staffId.length > 0 ? staffId : null,
    date,
  })

  return jsonOk(availability)
}
