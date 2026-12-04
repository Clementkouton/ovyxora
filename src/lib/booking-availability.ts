import { prisma } from "@/lib/prisma"

/**
 * ===========================================================================
 * OVYXORA — Moteur de disponibilités BooklyPro
 * ---------------------------------------------------------------------------
 * Calcule les créneaux réellement libres pour une prestation à une date
 * donnée : horaires hebdomadaires de l'organisation, durée de la prestation
 * et chevauchements avec les réservations existantes. Utilisé par le tunnel
 * public et le calendrier.
 * ===========================================================================
 */

export interface DayHours {
  enabled: boolean
  openTime: string
  closeTime: string
}

export interface BusinessHoursConfig {
  [day: string]: DayHours
}

const DAY_KEYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"] as const
const DEFAULT_HOURS: BusinessHoursConfig = Object.fromEntries(
  DAY_KEYS.map((day) => [day, { enabled: day !== "sunday" && day !== "saturday", openTime: "09:00", closeTime: "18:00" }])
) as BusinessHoursConfig

const SLOT_STEP_MINUTES = 30

export function parseHoursConfig(businessHoursJson: string): BusinessHoursConfig {
  try {
    const parsed = JSON.parse(businessHoursJson) as Partial<BusinessHoursConfig>
    const merged: BusinessHoursConfig = { ...DEFAULT_HOURS }
    for (const day of DAY_KEYS) {
      const value = parsed[day]
      if (value) merged[day] = value
    }
    return merged
  } catch {
    return DEFAULT_HOURS
  }
}

function timeToMinutes(time: string): number {
  const [hours = "0", minutes = "0"] = time.split(":")
  return Number.parseInt(hours, 10) * 60 + Number.parseInt(minutes, 10)
}

export interface AvailabilityInput {
  organizationId: string
  serviceId: string
  staffId?: string | null
  /** Date ISO (YYYY-MM-DD) en fuseau local du serveur. */
  date: string
}

export interface AvailabilityResult {
  slots: string[]
  message?: string
}

export async function computeAvailableSlots(input: AvailabilityInput): Promise<AvailabilityResult> {
  const [service, organization] = await Promise.all([
    prisma.service.findUnique({ where: { id: input.serviceId } }),
    prisma.organization.findUnique({
      where: { id: input.organizationId },
      select: { businessHours: true },
    }),
  ])
  if (!service || !service.isActive || !organization) {
    return { slots: [], message: "Prestation indisponible." }
  }

  // Les prestataires assignés : si aucun choix, tous les prestataires sont candidats.
  const assignedStaffIds: string[] = JSON.parse(service.assignedStaffIds || "[]")
  if (input.staffId && assignedStaffIds.length > 0 && !assignedStaffIds.includes(input.staffId)) {
    return { slots: [], message: "Ce prestataire n'assure pas cette prestation." }
  }

  const hours = parseHoursConfig(organization.businessHours)
  const dateObj = new Date(`${input.date}T00:00:00`)
  if (Number.isNaN(dateObj.getTime())) {
    return { slots: [], message: "Date invalide." }
  }
  const dayKey = DAY_KEYS[dateObj.getDay()]
  const dayHours = hours[dayKey]
  if (!dayHours || !dayHours.enabled) {
    return { slots: [], message: "L'organisation est fermée à cette date." }
  }

  // Réservations existantes ce jour-là (prestataire ciblé ou sans préférence : tous prestataires).
  const dayStart = new Date(`${input.date}T00:00:00`)
  const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000)
  const existingBookings = await prisma.booking.findMany({
    where: {
      organizationId: input.organizationId,
      serviceId: input.serviceId,
      status: { in: ["PENDING", "CONFIRMED"] },
      startTime: { gte: dayStart, lt: dayEnd },
      ...(input.staffId ? { staffId: input.staffId } : {}),
    },
    select: { startTime: true, endTime: true },
  })

  const openMinutes = timeToMinutes(dayHours.openTime)
  const closeMinutes = timeToMinutes(dayHours.closeTime)
  const durationMinutes = Math.max(5, service.durationMinutes)
  const now = new Date()
  const slots: string[] = []

  for (let start = openMinutes; start + durationMinutes <= closeMinutes; start += SLOT_STEP_MINUTES) {
    const slotStart = new Date(dayStart.getTime() + start * 60 * 1000)
    const slotEnd = new Date(slotStart.getTime() + durationMinutes * 60 * 1000)

    // Passé : créneau déjà dépassé aujourd'hui.
    if (slotStart.getTime() <= now.getTime()) continue

    // Chevauchement avec les réservations existantes.
    const overlaps = existingBookings.some(
      (booking: { startTime: Date; endTime: Date }) =>
        booking.startTime < slotEnd && booking.endTime > slotStart
    )
    if (overlaps) continue

    const hh = String(Math.floor(start / 60)).padStart(2, "0")
    const mm = String(start % 60).padStart(2, "0")
    slots.push(`${hh}:${mm}`)
  }

  if (slots.length === 0) {
    return { slots: [], message: "Aucun créneau libre à cette date — essayez un autre jour." }
  }
  return { slots }
}
