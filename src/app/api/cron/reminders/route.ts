import type { NextRequest } from "next/server"
import { prisma } from "@/lib/prisma"
import { jsonOk, jsonError } from "@/lib/api"
import { sendBookingReminderEmail } from "@/lib/mail"

/**
 * ===========================================================================
 * OVYXORA — Planificateur des rappels BooklyPro (LOT 7)
 * ---------------------------------------------------------------------------
 * Exécuté quotidiennement par Vercel Cron (vercel.json, 08:00 UTC) et
 * interrogeable manuellement avec le jeton CRON_SECRET :
 *   1. rappels 24 h avant les rendez-vous du lendemain (drapeau reminder24hSent) ;
 *   2. rappels 1 h avant les rendez-vous de l'heure suivante (reminder1hSent) ;
 *   3. bascule automatique des factures SENT échues en OVERDUE.
 * Chaque envoi est journalisé dans MailLog par le transporteur Nodemailer.
 * ===========================================================================
 */

const WINDOW_MS = 60 * 60 * 1000
const BATCH_LIMIT = 100

export async function GET(request: NextRequest) {
  const authorization = request.headers.get("authorization") ?? ""
  const secret = process.env.CRON_SECRET ?? ""
  if (!secret || authorization !== `Bearer ${secret}`) {
    return jsonError("Accès refusé : jeton de planificateur manquant ou invalide.", 401)
  }

  const now = new Date()

  // 1. Rappels 24 h : rendez-vous dans la fenêtre [23 h, 25 h] à venir.
  const in23h = new Date(now.getTime() + 23 * WINDOW_MS)
  const in25h = new Date(now.getTime() + 25 * WINDOW_MS)
  const bookings24h = await prisma.booking.findMany({
    where: {
      status: { in: ["PENDING", "CONFIRMED"] },
      startTime: { gte: in23h, lte: in25h },
      reminder24hSent: false,
    },
    include: {
      service: { select: { title: true } },
      client: { select: { email: true, name: true } },
      organization: { select: { name: true } },
    },
    take: BATCH_LIMIT,
  })

  let reminder24hCount = 0
  for (const booking of bookings24h) {
    const delivery = await sendBookingReminderEmail(
      booking.client.email,
      booking.client.name,
      booking.organization.name,
      booking.service.title,
      booking.startTime
    )
    if (delivery.status !== "FAILED") {
      await prisma.booking.update({
        where: { id: booking.id },
        data: { reminder24hSent: true },
      })
      reminder24hCount += 1
    }
  }

  // 2. Rappels 1 h : rendez-vous dans la fenêtre [55 min, 65 min] à venir.
  const in55min = new Date(now.getTime() + 55 * 60 * 1000)
  const in65min = new Date(now.getTime() + 65 * 60 * 1000)
  const bookings1h = await prisma.booking.findMany({
    where: {
      status: { in: ["PENDING", "CONFIRMED"] },
      startTime: { gte: in55min, lte: in65min },
      reminder1hSent: false,
    },
    include: {
      service: { select: { title: true } },
      client: { select: { email: true, name: true } },
      organization: { select: { name: true } },
    },
    take: BATCH_LIMIT,
  })

  let reminder1hCount = 0
  for (const booking of bookings1h) {
    const delivery = await sendBookingReminderEmail(
      booking.client.email,
      booking.client.name,
      booking.organization.name,
      booking.service.title,
      booking.startTime
    )
    if (delivery.status !== "FAILED") {
      await prisma.booking.update({
        where: { id: booking.id },
        data: { reminder1hSent: true },
      })
      reminder1hCount += 1
    }
  }

  // 3. Factures échues : SENT dont l'échéance est dépassée → OVERDUE.
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const overdueResult = await prisma.invoice.updateMany({
    where: {
      status: "SENT",
      type: "INVOICE",
      dueDate: { lt: startOfToday },
    },
    data: { status: "OVERDUE" },
  })

  return jsonOk({
    runAt: now.toISOString(),
    reminder24h: reminder24hCount,
    reminder1h: reminder1hCount,
    invoicesMarkedOverdue: overdueResult.count,
  })
}
