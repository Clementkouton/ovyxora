import { NextResponse, type NextRequest } from "next/server"
import { z } from "zod"
import { prisma } from "@/lib/prisma"
import { authorizeRequest } from "@/lib/security/rbac"
import { RATE_LIMITS, buildRateLimitKey, checkRateLimit } from "@/lib/security/rate-limit"
import { getClientIp, AUDIT_ACTIONS, logAudit } from "@/lib/security/audit"
import { groqChat, isGroqConfigured, GROQ_MODELS, GroqError } from "@/lib/ai/groq"

/**
 * ===========================================================================
 * OVYXORA — Service BooklyPro AI sur Groq (/api/ai/bookly)
 * ---------------------------------------------------------------------------
 * Assistant IA de réservation (cahier des charges §8.4) :
 *   1. SLOT_SUGGESTIONS   : créneaux libres pour une prestation à une date,
 *      calculés depuis les horaires d'ouverture de l'organisation et les
 *      rendez-vous existants — aucun créneau en conflit n'est jamais proposé ;
 *   2. CONFLICT_SCAN      : détection des chevauchements de planning à venir
 *      (même prestataire double-réservé, même client double-réservé) ;
 *   3. CONFIRMATION_DRAFT : message de confirmation client prêt à relire et à
 *      envoyer — proposition uniquement, la validation humaine reste
 *      systématique (aucun envoi automatique n'est effectué ici) ;
 *   4. OCCUPANCY_REPORT   : taux d'occupation, volume d'annulations et
 *      suggestions d'amélioration du planning sur la période choisie.
 *
 * RBAC : membre actif, module BOOKLY_PRO activé, permission
 * booking_manage_all OU booking_manage_own (au moins une). Rate limit
 * AI_CALLS par utilisateur. Dégradation gracieuse : sans GROQ_API_KEY, les
 * calculs (créneaux, conflits, occupation) restent exacts côté données et la
 * rédaction naturelle est remplacée par des messages types déterministes.
 * ===========================================================================
 */

export const runtime = "nodejs"

const booklyAiSchema = z.discriminatedUnion("operation", [
  z.object({
    operation: z.literal("SLOT_SUGGESTIONS"),
    organizationId: z.string().min(1),
    serviceId: z.string().min(1, "Sélectionnez une prestation."),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choisissez une date valide (AAAA-MM-JJ)."),
    staffId: z.string().min(1).optional().or(z.literal("")),
  }),
  z.object({
    operation: z.literal("CONFLICT_SCAN"),
    organizationId: z.string().min(1),
    days: z.coerce.number().int().min(1).max(14).default(7),
  }),
  z.object({
    operation: z.literal("CONFIRMATION_DRAFT"),
    organizationId: z.string().min(1),
    bookingId: z.string().min(1, "Sélectionnez le rendez-vous à confirmer."),
  }),
  z.object({
    operation: z.literal("OCCUPANCY_REPORT"),
    organizationId: z.string().min(1),
    days: z.coerce.number().int().min(7).max(90).default(30),
  }),
])

// ---------------------------------------------------------------------------
// Utilitaires horaires (horaires d'ouverture stockés en JSON sérialisé)
// ---------------------------------------------------------------------------

/** Minutes depuis minuit d'une heure « HH:mm » (valeurs illisibles → 0). */
function minutesOf(time: string): number {
  const [hours, minutes] = time.split(":").map((part) => Number.parseInt(part, 10))
  return (Number.isFinite(hours) ? hours : 0) * 60 + (Number.isFinite(minutes) ? minutes : 0)
}

interface DayHours {
  enabled: boolean
  openTime: string
  closeTime: string
}

/** Ordre JS getDay() : 0 = dimanche. */
const WEEKDAY_KEYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"] as const

/** Fenêtre d'ouverture (minutes) pour le jour de la date donnée, ou null si fermé/non configuré. */
function openingWindow(businessHoursJson: string, date: Date): { start: number; end: number } | null {
  let config: Record<string, DayHours> = {}
  try {
    config = JSON.parse(businessHoursJson) as Record<string, DayHours>
  } catch {
    config = {}
  }
  const day = config[WEEKDAY_KEYS[date.getDay()]]
  if (!day || !day.enabled) return null
  const start = minutesOf(day.openTime)
  const end = minutesOf(day.closeTime)
  return end > start ? { start, end } : null
}

/** Chevauchement de deux intervalles [début, fin) exprimés en minutes. */
function overlaps(aStart: number, aEnd: number, bStart: number, bEnd: number): boolean {
  return aStart < bEnd && bStart < aEnd
}

/** Liste d'identifiants depuis le JSON sérialisé assignedStaffIds. */
function parseStaffIds(value: string): string[] {
  try {
    const parsed = JSON.parse(value) as unknown
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string") : []
  } catch {
    return []
  }
}

/** Date → libellé long français (« vendredi 20 février 2026 à 14:30 »). */
function longDateLabel(date: Date): string {
  return `${date.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" })} à ${date.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}`
}

interface StaffRef {
  id: string
  name: string
}

async function resolveStaffNames(ids: string[]): Promise<StaffRef[]> {
  if (ids.length === 0) return []
  const users = await prisma.user.findMany({
    where: { id: { in: ids } },
    select: { id: true, name: true },
  })
  const byId = new Map(users.map((user) => [user.id, user.name]))
  return ids.map((id) => ({ id, name: byId.get(id) ?? "Prestataire" }))
}

/** Synthèse rédactionnelle Groq — retourne null si indisponible (repli silencieux). */
async function groqSynthesis(systemPrompt: string, userPrompt: string): Promise<string | null> {
  if (!isGroqConfigured()) return null
  try {
    return await groqChat(
      [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      { model: GROQ_MODELS.primary, temperature: 0.4, maxTokens: 600 }
    )
  } catch (error) {
    console.error("[OVYXORA BOOKLY AI] Synthèse Groq indisponible :", error instanceof GroqError ? error.code : error)
    return null
  }
}

export async function POST(request: NextRequest) {
  const rate = checkRateLimit(buildRateLimitKey("ai-bookly", [getClientIp(request)]), RATE_LIMITS.AI_CALLS)
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Trop de demandes IA. Réessayez dans quelques minutes." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds ?? 60) } }
    )
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: "Corps de requête JSON invalide." }, { status: 400 })
  }
  const parsed = booklyAiSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Requête BooklyPro AI invalide." },
      { status: 400 }
    )
  }
  const input = parsed.data

  // RBAC : module BOOKLY_PRO + permission booking_manage_all OU booking_manage_own.
  const auth = await authorizeRequest(request, {
    orgId: input.organizationId,
    permission: ["booking_manage_all", "booking_manage_own"],
    module: "BOOKLY_PRO",
  })
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }
  const organizationId = auth.organization.id

  // ======================================================== SLOT_SUGGESTIONS
  if (input.operation === "SLOT_SUGGESTIONS") {
    const service = await prisma.service.findFirst({
      where: { id: input.serviceId, organizationId },
      select: { id: true, title: true, durationMinutes: true, isActive: true, assignedStaffIds: true },
    })
    if (!service) {
      return NextResponse.json({ error: "Prestation introuvable dans votre organisation." }, { status: 404 })
    }

    const [year, month, day] = input.date.split("-").map((part) => Number.parseInt(part, 10))
    const dayStart = new Date(Date.UTC(year, month - 1, day))
    const dayEnd = new Date(dayStart.getTime() + 24 * 3600 * 1000)
    const window = openingWindow(auth.organization.businessHours, dayStart)
    if (!window) {
      return NextResponse.json({
        ok: true,
        engine: "data",
        closed: true,
        message: "L'établissement est fermé ce jour-là (ou les horaires d'ouverture ne sont pas configurés).",
        slots: [],
      })
    }

    // Vivier de prestataires : celui choisi, sinon les affectés à la prestation,
    // sinon l'ensemble des membres actifs.
    let poolIds: string[]
    if (input.staffId) {
      poolIds = [input.staffId]
    } else {
      const assigned = parseStaffIds(service.assignedStaffIds)
      if (assigned.length > 0) {
        poolIds = assigned
      } else {
        const members = await prisma.organizationMember.findMany({
          where: { organizationId, isActive: true },
          select: { userId: true },
          take: 50,
        })
        poolIds = members.map((member) => member.userId)
      }
    }
    if (poolIds.length === 0) {
      return NextResponse.json({
        ok: true,
        engine: "data",
        closed: false,
        message: "Aucun prestataire actif n'est disponible pour cette prestation.",
        slots: [],
      })
    }
    const pool = await resolveStaffNames(poolIds)

    const booked = await prisma.booking.findMany({
      where: {
        organizationId,
        status: { in: ["PENDING", "CONFIRMED"] },
        startTime: { lt: dayEnd },
        endTime: { gt: dayStart },
        staffId: { in: poolIds },
      },
      select: { staffId: true, startTime: true, endTime: true },
    })

    // Intervalles occupés par prestataire, en minutes écoulées depuis le début du jour.
    const busyByStaff = new Map<string, Array<{ start: number; end: number }>>()
    for (const booking of booked) {
      if (!booking.staffId) continue
      const list = busyByStaff.get(booking.staffId) ?? []
      list.push({
        start: Math.max(0, Math.floor((new Date(booking.startTime).getTime() - dayStart.getTime()) / 60_000)),
        end: Math.max(0, Math.floor((new Date(booking.endTime).getTime() - dayStart.getTime()) / 60_000)),
      })
      busyByStaff.set(booking.staffId, list)
    }

    const duration = Math.max(5, service.durationMinutes)
    const STEP_MINUTES = 30
    const slots: Array<{ startISO: string; label: string; staffNames: string[]; extraStaff: number }> = []
    for (let start = window.start; start + duration <= window.end; start += STEP_MINUTES) {
      const slotStart = new Date(dayStart.getTime() + start * 60_000)
      const freeStaff = pool.filter((staff) => {
        const busy = busyByStaff.get(staff.id) ?? []
        return !busy.some((interval) => overlaps(start, start + duration, interval.start, interval.end))
      })
      if (freeStaff.length > 0) {
        slots.push({
          startISO: slotStart.toISOString(),
          label: slotStart.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }),
          staffNames: freeStaff.slice(0, 3).map((staff) => staff.name),
          extraStaff: Math.max(0, freeStaff.length - 3),
        })
      }
      if (slots.length >= 24) break
    }

    const synthesis = await groqSynthesis(
      "Tu es l'assistant de planning d'OVYXORA BooklyPro AI. À partir de la liste des créneaux libres, " +
        "recommande en 2 à 3 phrases les meilleurs moments et une stratégie simple (français, sans markdown, sans inventer de données).",
      [
        `Prestation : ${service.title} (${duration} min). Date : ${longDateLabel(dayStart)}.`,
        slots.length > 0
          ? `Créneaux libres : ${slots.map((slot) => slot.label).join(", ")}.`
          : "Aucun créneau libre ce jour-là.",
      ].join("\n")
    )

    await logAudit({
      organizationId,
      userId: auth.user.id,
      action: AUDIT_ACTIONS.AI_SLOT_SUGGESTIONS,
      entityType: "Booking",
      details: { serviceId: service.id, date: input.date, slots: slots.length, engine: synthesis ? "groq" : "data" },
      ipAddress: getClientIp(request),
    })

    return NextResponse.json({
      ok: true,
      engine: synthesis ? "groq" : "data",
      closed: false,
      slots,
      synthesis,
      openLabel: `${String(Math.floor(window.start / 60)).padStart(2, "0")}:${String(window.start % 60).padStart(2, "0")} — ${String(Math.floor(window.end / 60)).padStart(2, "0")}:${String(window.end % 60).padStart(2, "0")}`,
    })
  }

  // ============================================================ CONFLICT_SCAN
  if (input.operation === "CONFLICT_SCAN") {
    const now = new Date()
    const until = new Date(now.getTime() + input.days * 24 * 3600 * 1000)
    const bookings = await prisma.booking.findMany({
      where: {
        organizationId,
        status: { in: ["PENDING", "CONFIRMED"] },
        startTime: { lt: until },
        endTime: { gt: now },
      },
      include: {
        service: { select: { title: true } },
        client: { select: { name: true } },
        staff: { select: { name: true } },
      },
      orderBy: { startTime: "asc" },
      take: 200,
    })

    interface BookingRow {
      id: string
      start: number
      end: number
      label: string
      staffId: string | null
      clientId: string
    }
    const rows: BookingRow[] = bookings.map((booking) => ({
      id: booking.id,
      start: new Date(booking.startTime).getTime(),
      end: new Date(booking.endTime).getTime(),
      label: `${longDateLabel(new Date(booking.startTime))} — ${booking.service.title} (${booking.client.name}${booking.staff?.name ? `, avec ${booking.staff.name}` : ""})`,
      staffId: booking.staffId,
      clientId: booking.clientId,
    }))

    const conflicts: Array<{ kind: "staff" | "client"; labelA: string; labelB: string }> = []
    for (let i = 0; i < rows.length && conflicts.length < 20; i += 1) {
      for (let j = i + 1; j < rows.length && conflicts.length < 20; j += 1) {
        const a = rows[i]
        const b = rows[j]
        if (!overlaps(a.start, a.end, b.start, b.end)) continue
        if (a.staffId && b.staffId && a.staffId === b.staffId) {
          conflicts.push({ kind: "staff", labelA: a.label, labelB: b.label })
        } else if (a.clientId === b.clientId) {
          conflicts.push({ kind: "client", labelA: a.label, labelB: b.label })
        }
      }
    }

    const synthesis =
      conflicts.length > 0
        ? await groqSynthesis(
            "Tu es l'assistant de planning d'OVYXORA BooklyPro AI. Explique brièvement (2 à 3 phrases, français, sans markdown) " +
              "les risques des conflits détectés et comment les résoudre (replanifier, réaffecter un prestataire).",
            conflicts
              .map((conflict, index) => `${index + 1}. [${conflict.kind === "staff" ? "prestataire" : "client"}] ${conflict.labelA} ⨯ ${conflict.labelB}`)
              .join("\n")
          )
        : null

    await logAudit({
      organizationId,
      userId: auth.user.id,
      action: AUDIT_ACTIONS.AI_CONFLICT_SCAN,
      entityType: "Booking",
      details: { days: input.days, scanned: rows.length, conflicts: conflicts.length, engine: synthesis ? "groq" : "data" },
      ipAddress: getClientIp(request),
    })

    return NextResponse.json({
      ok: true,
      engine: synthesis ? "groq" : "data",
      scanned: rows.length,
      conflicts,
      synthesis,
    })
  }

  // ======================================================== CONFIRMATION_DRAFT
  if (input.operation === "CONFIRMATION_DRAFT") {
    const booking = await prisma.booking.findFirst({
      where: { id: input.bookingId, organizationId },
      include: {
        service: { select: { title: true, price: true, currency: true, depositRequired: true, depositAmount: true } },
        client: { select: { name: true, email: true } },
        staff: { select: { name: true } },
      },
    })
    if (!booking) {
      return NextResponse.json({ error: "Rendez-vous introuvable dans votre organisation." }, { status: 404 })
    }

    const dateLabel = longDateLabel(new Date(booking.startTime))
    const priceLabel = `${booking.service.price} ${booking.service.currency}`
    const depositLabel = booking.service.depositRequired
      ? ` Acompte : ${booking.service.depositAmount} ${booking.service.currency}${booking.depositPaid ? " (déjà réglé)" : " à régler avant la prestation"}.`
      : ""

    const subject = `Confirmation de votre rendez-vous — ${booking.service.title}`
    const fallbackBody = [
      `Bonjour ${booking.client.name},`,
      "",
      `Nous vous confirmons votre rendez-vous « ${booking.service.title} » le ${dateLabel}${booking.staff?.name ? `, assuré par ${booking.staff.name}` : ""}.`,
      `Tarif de la prestation : ${priceLabel}.${depositLabel}`,
      "",
      "En cas d'empêchement, merci de nous prévenir au plus tôt afin de libérer le créneau pour d'autres clients.",
      "",
      "À très bientôt,",
      `L'équipe ${auth.organization.name}`,
    ].join("\n")

    let body = fallbackBody
    let engine: "groq" | "builtin" = "builtin"
    let finalSubject = subject

    if (isGroqConfigured()) {
      try {
        const draft = await groqChat(
          [
            {
              role: "system",
              content:
                "Tu es l'assistant de réservation d'OVYXORA BooklyPro AI. Rédige un message de confirmation de rendez-vous " +
                "destiné au client : chaleureux, professionnel, concis (90 à 150 mots). Format STRICT : première ligne " +
                "« Objet : <objet du message> », ligne vide, puis le corps signé « L'équipe <nom de l'organisation> ». " +
                "Jamais de markdown. N'invente aucune information qui n'est pas fournie.",
            },
            {
              role: "user",
              content: [
                `Organisation : ${auth.organization.name}`,
                `Client : ${booking.client.name}`,
                `Prestation : ${booking.service.title} — tarif ${priceLabel}`,
                `Date et heure : ${dateLabel}`,
                booking.staff?.name ? `Prestataire : ${booking.staff.name}` : "Prestataire : non encore affecté",
                depositLabel ? `Acompte : ${depositLabel.trim()}` : "Aucun acompte requis",
                `Statut actuel du rendez-vous : ${booking.status}`,
              ].join("\n"),
            },
          ],
          { model: GROQ_MODELS.primary, temperature: 0.4, maxTokens: 700 }
        )
        const objectMatch = draft.match(/objet\s*:\s*(.+)/i)
        finalSubject = (objectMatch?.[1] ?? subject).trim().slice(0, 190)
        const bodyStart = objectMatch ? draft.indexOf("\n", objectMatch.index ?? 0) : -1
        body = (bodyStart > 0 ? draft.slice(bodyStart) : draft).trim()
        engine = "groq"
      } catch (error) {
        console.error("[OVYXORA BOOKLY AI] Repli confirmation :", error instanceof GroqError ? error.code : error)
      }
    }

    await logAudit({
      organizationId,
      userId: auth.user.id,
      action: AUDIT_ACTIONS.AI_CONFIRMATION_DRAFTED,
      entityType: "Booking",
      entityId: booking.id,
      details: { engine, clientName: booking.client.name },
      ipAddress: getClientIp(request),
    })

    return NextResponse.json({ ok: true, engine, subject: finalSubject, body, dateLabel })
  }

  // ========================================================= OCCUPANCY_REPORT
  const now = new Date()
  const since = new Date(now.getTime() - input.days * 24 * 3600 * 1000)
  const rows = await prisma.booking.findMany({
    where: { organizationId, startTime: { gte: since, lte: now } },
    include: {
      service: { select: { title: true } },
      client: { select: { name: true } },
    },
    orderBy: { startTime: "desc" },
    take: 800,
  })

  let bookedMinutes = 0
  const counts: Record<string, number> = {}
  const minutesByService = new Map<string, number>()
  const clients = new Set<string>()
  const cancellations: Array<{ label: string; when: string }> = []
  for (const booking of rows) {
    const duration = Math.max(
      0,
      Math.floor((new Date(booking.endTime).getTime() - new Date(booking.startTime).getTime()) / 60_000)
    )
    counts[booking.status] = (counts[booking.status] ?? 0) + 1
    clients.add(booking.clientId)
    minutesByService.set(booking.service.title, (minutesByService.get(booking.service.title) ?? 0) + duration)
    if (booking.status === "CANCELLED" && cancellations.length < 5) {
      cancellations.push({
        label: `${booking.service.title} — ${booking.client.name}`,
        when: longDateLabel(new Date(booking.startTime)),
      })
    }
    if (booking.status !== "CANCELLED") {
      bookedMinutes += duration
    }
  }
  void clients

  // Capacité théorique : horaires d'ouverture × jours de la période (config parsée une seule fois).
  let capacityMinutes = 0
  const parsedHours: Record<string, DayHours> = (() => {
    try {
      return JSON.parse(auth.organization.businessHours) as Record<string, DayHours>
    } catch {
      return {}
    }
  })()
  for (let offset = 0; offset < input.days; offset += 1) {
    const day = new Date(now.getTime() - offset * 24 * 3600 * 1000)
    const dayConfig = parsedHours[WEEKDAY_KEYS[day.getDay()]]
    if (dayConfig?.enabled) {
      const span = minutesOf(dayConfig.closeTime) - minutesOf(dayConfig.openTime)
      capacityMinutes += span > 0 ? span : 0
    }
  }
  const occupancyRate = capacityMinutes > 0 ? Math.round((bookedMinutes / capacityMinutes) * 100) : null
  const total = rows.length
  const cancelled = counts["CANCELLED"] ?? 0
  const cancellationRate = total > 0 ? Math.round((cancelled / total) * 100) : 0

  const topServices = Array.from(minutesByService.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([title, minutes]) => ({ title, minutesLabel: `${Math.round(minutes / 60)} h` }))

  const suggestions: string[] = []
  if (occupancyRate !== null && occupancyRate < 40) {
    suggestions.push(
      "Occupation faible : mettez en avant les créneaux creux (page de réservation publique, réseaux sociaux) pour remplir les heures mortes."
    )
  }
  if (occupancyRate !== null && occupancyRate > 85) {
    suggestions.push(
      "Occupation élevée : ouvrez des créneaux supplémentaires, affectez un second prestataire ou allongez les horaires du jour le plus demandé."
    )
  }
  if (cancellationRate >= 25) {
    suggestions.push(
      "Annulations fréquentes : conservez les rappels automatiques 24 h et 1 h avant la prestation et envisagez un acompte sur les prestations les plus annulées."
    )
  }
  if (topServices.length > 1) {
    suggestions.push(
      `« ${topServices[0].title} » concentre le plus de temps passé : gardez des créneaux tampons autour de cette prestation pour absorber les retards.`
    )
  }
  if (suggestions.length === 0) {
    suggestions.push("Planning équilibré sur la période : poursuivez le suivi via l'onglet Statistiques.")
  }

  const synthesis = await groqSynthesis(
    "Tu es l'assistant de planning d'OVYXORA BooklyPro AI. Rédige une analyse d'occupation en 4 à 6 phrases, " +
      "factuelle et orientée action, en français, sans markdown. N'invente aucune donnée.",
    [
      `Organisation : ${auth.organization.name}. Période : ${input.days} jours.`,
      `Rendez-vous : ${total} (en attente ${counts["PENDING"] ?? 0}, confirmés ${counts["CONFIRMED"] ?? 0}, terminés ${counts["COMPLETED"] ?? 0}, annulés ${cancelled}).`,
      `Temps booké : ${Math.round(bookedMinutes / 60)} h — capacité d'ouverture : ${Math.round(capacityMinutes / 60)} h.`,
      `Taux d'occupation : ${occupancyRate === null ? "non calculable (horaires non configurés)" : `${occupancyRate}%`} — annulations : ${cancellationRate}%.`,
      `Prestations les plus demandées : ${topServices.map((service) => `${service.title} (${service.minutesLabel})`).join(", ") || "aucune"}.`,
    ].join("\n")
  )

  await logAudit({
    organizationId,
    userId: auth.user.id,
    action: AUDIT_ACTIONS.AI_OCCUPANCY_REPORT,
    entityType: "Booking",
    details: { days: input.days, total, cancellationRate, occupancyRate, engine: synthesis ? "groq" : "data" },
    ipAddress: getClientIp(request),
  })

  return NextResponse.json({
    ok: true,
    engine: synthesis ? "groq" : "data",
    windowDays: input.days,
    total,
    counts,
    bookedHoursLabel: `${Math.round(bookedMinutes / 60)} h`,
    capacityHoursLabel: capacityMinutes > 0 ? `${Math.round(capacityMinutes / 60)} h` : null,
    occupancyRate,
    cancellationRate,
    cancellations,
    topServices,
    suggestions,
    synthesis,
  })
}
