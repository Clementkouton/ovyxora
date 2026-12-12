import { prisma } from "@/lib/prisma"
import { authorizeAction } from "@/lib/session"
import { hasPermission, MODULE_METADATA, type MemberRole } from "@/lib/rbac-core"
import { AUDIT_ACTIONS, logAudit } from "@/lib/security/audit"
import { aiChatSchema } from "@/lib/validations"
import { detectCopilotIntent, COPILOT_QUICK_PROMPTS } from "@/lib/ai/engine"
import { formatCurrency, formatDate } from "@/lib/format"
import type { CopilotActionState } from "@/lib/actions/types"

/**
 * ===========================================================================
 * OVYXORA — Server Actions du copilote OVYXORA AI (LOT 6b)
 * ---------------------------------------------------------------------------
 * Assistant conversationnel transverse : chaque réponse est construite à
 * partir des seules données autorisées par le rôle de l'utilisateur
 * (cloisonnement RBAC strict). Module OVYXORA_AI requis.
 * ===========================================================================
 */

/** Collecte contextuelle filtrée par les permissions du rôle. */
async function buildRoleScopedAnswer(
  intent: ReturnType<typeof detectCopilotIntent>,
  context: {
    organizationId: string
    organizationName: string
    currency: string
    role: MemberRole
    userId: string
    canReadFinance: boolean
    canReadHr: boolean
    canWriteFinance: boolean
  }
): Promise<string> {
  const { organizationId, organizationName, currency, role, userId } = context
  const firstName = role === "OWNER" ? "Propriétaire" : "membre de l'équipe"

  switch (intent) {
    // ------------------------------------------- Bilan complet (8.1 — Owner)
    case "BILAN": {
      const now = new Date()
      const monthStart = new Date(now.getFullYear(), now.getMonth(), 1)
      const weekEnd = new Date(now.getTime() + 7 * 24 * 3600 * 1000)
      const [canSeeFinance, canSeeHr] = [context.canReadFinance, context.canReadHr]

      const financeStats = canSeeFinance
        ? await prisma.invoice.aggregate({
            where: { organizationId, status: "PAID", paidAt: { gte: monthStart } },
            _sum: { total: true },
          })
        : null
      const unpaidStats = canSeeFinance
        ? await prisma.invoice.aggregate({
            where: { organizationId, status: { in: ["SENT", "OVERDUE"] }, type: "INVOICE" },
            _sum: { total: true },
          })
        : null
      const [pendingBookings, teamSize, newApplications, interviewCount] = await Promise.all([
        prisma.booking.count({
          where: { organizationId, status: { in: ["PENDING", "CONFIRMED"] }, startTime: { gte: now, lte: weekEnd } },
        }),
        prisma.organizationMember.count({ where: { organizationId, isActive: true } }),
        canSeeHr
          ? prisma.application.count({ where: { organizationId, status: "NEW" } })
          : Promise.resolve(0),
        canSeeHr
          ? prisma.application.count({ where: { organizationId, status: "INTERVIEW" } })
          : Promise.resolve(0),
      ])

      const lines: string[] = [`Bilan de ${organizationName} :`]
      if (financeStats && unpaidStats) {
        lines.push(
          `- Finances : ${formatCurrency(financeStats._sum?.total ?? 0, currency)} encaissés ce mois, ${formatCurrency(unpaidStats._sum?.total ?? 0, currency)} encore en attente.`
        )
      }
      lines.push(`- Agenda : ${pendingBookings} rendez-vous confirmés ou en attente sur les 7 prochains jours.`)
      if (canSeeHr) {
        lines.push(
          `- Recrutement : ${newApplications} nouvelle(s) candidature(s) à trier, ${interviewCount} entretien(s) en cours.`
        )
      }
      lines.push(`- Équipe : ${teamSize} membre(s) actif(s).`)
      lines.push(
        "Précisez « finances », « agenda », « recrutement » ou « priorités » pour zoomer sur un périmètre."
      )
      return lines.join("\n")
    }

    // --------------------------------------- Priorités de la semaine (8.1)
    case "PRIORITES": {
      const now = new Date()
      const weekEnd = new Date(now.getTime() + 7 * 24 * 3600 * 1000)
      const priorities: string[] = []

      if (context.canReadFinance) {
        const [overdueCount, overdueFirst] = await Promise.all([
          prisma.invoice.count({ where: { organizationId, status: "OVERDUE", type: "INVOICE" } }),
          prisma.invoice.findFirst({
            where: { organizationId, status: "OVERDUE", type: "INVOICE" },
            select: { number: true, total: true },
            orderBy: { dueDate: "asc" },
          }),
        ])
        if (overdueCount > 0 && overdueFirst) {
          priorities.push(
            `1. Relancer les ${overdueCount} facture(s) en retard — dont ${overdueFirst.number} (${formatCurrency(overdueFirst.total, currency)}).`
          )
        }
        const unconfirmedQuotes = await prisma.invoice.count({
          where: { organizationId, status: "SENT", type: "QUOTE" },
        })
        if (unconfirmedQuotes > 0) {
          priorities.push(`2. Faire suivre les ${unconfirmedQuotes} devis envoyés sans réponse.`)
        }
      }
      if (context.canReadHr) {
        const [newApplications, upcomingInterviews] = await Promise.all([
          prisma.application.count({ where: { organizationId, status: "NEW" } }),
          prisma.application.count({
            where: { organizationId, status: "INTERVIEW", interviewDate: { gte: now, lte: weekEnd } },
          }),
        ])
        if (newApplications > 0) {
          priorities.push(
            `${priorities.length + 1}. Trier ${newApplications} nouvelle(s) candidature(s) dans Talent AI (scoring IA déjà calculé).`
          )
        }
        if (upcomingInterviews > 0) {
          priorities.push(`${priorities.length + 1}. Préparer les ${upcomingInterviews} entretien(s) de la semaine.`)
        }
      }
      const pendingBookings = await prisma.booking.count({
        where: { organizationId, status: "PENDING", startTime: { gte: now, lte: weekEnd } },
      })
      if (pendingBookings > 0) {
        priorities.push(
          `${priorities.length + 1}. Confirmer ${pendingBookings} rendez-vous en attente dans BooklyPro (les clients attendent).`
        )
      }
      const pendingValidations = await prisma.workflowLog.count({
        where: { status: "PENDING", automation: { organizationId } },
      })
      if (pendingValidations > 0) {
        priorities.push(
          `${priorities.length + 1}. Valider ${pendingValidations} action(s) d'automatisation en attente (centre OVYXORA AI).`
        )
      }

      if (priorities.length === 0) {
        return `Tout est à jour chez ${organizationName} : aucune relance financière, candidature ni réservation en attente dans votre périmètre. Profitez-en pour préparer la semaine suivante ou explorer les automatisations OVYXORA AI.`
      }
      return `Vos priorités de la semaine :\n${priorities.join("\n")}`
    }

    // ---------------------------------------------------------------- Agenda
    case "AGENDA": {
      const now = new Date()
      const weekEnd = new Date(now.getTime() + 7 * 24 * 3600 * 1000)
      const scope =
        hasPermission(role, "booking_manage_all") || hasPermission(role, "booking_manage_own")
          ? hasPermission(role, "booking_manage_all")
            ? { organizationId, status: { in: ["PENDING", "CONFIRMED"] }, startTime: { gte: now, lte: weekEnd } }
            : { organizationId, staffId: userId, status: { in: ["PENDING", "CONFIRMED"] }, startTime: { gte: now, lte: weekEnd } }
          : null

      if (!scope) {
        return "Votre rôle ne donne pas accès au planning BooklyPro. Contactez le responsable de planification pour toute question d'agenda."
      }

      const bookings = await prisma.booking.findMany({
        where: scope,
        include: {
          service: { select: { title: true } },
          client: { select: { name: true } },
          staff: { select: { name: true } },
        },
        orderBy: { startTime: "asc" },
        take: 6,
      })

      if (bookings.length === 0) {
        return `Aucun rendez-vous n'est prévu dans les 7 prochains jours chez ${organizationName}. Le planning est large ouvert : pensez à partager votre page de réservation publique.`
      }

      const lines = bookings.map((booking) => {
        const label = hasPermission(role, "booking_manage_all")
          ? `${booking.service.title} — ${booking.client.name} (${booking.staff?.name ?? "prestataire à assigner"})`
          : `${booking.service.title} — ${booking.client.name}`
        return `- ${formatDate(booking.startTime)} ${booking.startTime.toLocaleTimeString("fr-FR", { timeStyle: "short" })} : ${label}`
      })
      return `Voici vos ${bookings.length} prochains rendez-vous :\n${lines.join("\n")}`
    }

    // --------------------------------------------------------------- Finance
    case "FINANCE": {
      if (!context.canReadFinance) {
        return "Les données financières sont réservées aux rôles Finance, Comptabilité, Commercial(e), Administration et Propriétaire. Votre cloisonnement RBAC ne permet pas d'y accéder."
      }
      const now = new Date()
      const monthStart = new Date(now.getFullYear(), now.getMonth(), 1)
      const [paid, unpaid, overdue, expenses] = await Promise.all([
        prisma.invoice.aggregate({
          where: { organizationId, status: "PAID", paidAt: { gte: monthStart } },
          _sum: { total: true },
        }),
        prisma.invoice.aggregate({
          where: { organizationId, status: "SENT", type: "INVOICE" },
          _sum: { total: true },
        }),
        prisma.invoice.findMany({
          where: { organizationId, status: "OVERDUE" },
          select: { number: true, total: true, dueDate: true, customer: { select: { name: true } } },
          orderBy: { dueDate: "asc" },
          take: 4,
        }),
        prisma.expense.aggregate({
          where: { organizationId, date: { gte: monthStart } },
          _sum: { amount: true },
        }),
      ])

      const lines = [
        `- Encaissements du mois : ${formatCurrency(paid._sum?.total ?? 0, currency)}`,
        `- Impayés en cours : ${formatCurrency(unpaid._sum?.total ?? 0, currency)}`,
        `- Dépenses du mois : ${formatCurrency(expenses._sum?.amount ?? 0, currency)}`,
      ]
      if (overdue.length > 0) {
        lines.push(
          "- Factures en retard :",
          ...overdue.map(
            (invoice) =>
              `  · ${invoice.number} — ${formatCurrency(invoice.total, currency)} (${invoice.customer.name}, échéance ${formatDate(invoice.dueDate)})`
          ),
          "  Une relance IA (courtoise ou ferme) est disponible sur la page CashFlow AI."
        )
      }
      return `Situation financière de ${organizationName} :\n${lines.join("\n")}`
    }

    // --------------------------------------------------------------- Recrutement
    case "TALENT": {
      if (!context.canReadHr) {
        return "Les données de recrutement sont réservées aux rôles RH, Administration et Propriétaire. Votre cloisonnement RBAC ne permet pas d'y accéder."
      }
      const [publishedOffers, newApplications, interviews] = await Promise.all([
        prisma.jobOffer.count({ where: { organizationId, status: "PUBLISHED" } }),
        prisma.application.count({ where: { organizationId, status: "NEW" } }),
        prisma.application.count({ where: { organizationId, status: "INTERVIEW" } }),
      ])
      const topCandidates = await prisma.application.findMany({
        where: { organizationId, status: { in: ["NEW", "SCREENING"] } },
        include: { candidate: { select: { name: true } }, jobOffer: { select: { title: true } } },
        orderBy: { aiScore: "desc" },
        take: 3,
      })
      const lines = [
        `- Offres publiées : ${publishedOffers}`,
        `- Nouvelles candidatures à trier : ${newApplications}`,
        `- Entretiens en cours : ${interviews}`,
      ]
      if (topCandidates.length > 0) {
        lines.push(
          "- Meilleurs scores IA :",
          ...topCandidates.map(
            (application) => `  · ${application.candidate.name} — ${application.aiScore}/100 (${application.jobOffer.title})`
          )
        )
      }
      return `Pipeline Talent AI de ${organizationName} :\n${lines.join("\n")}`
    }

    // ------------------------------------------------------------------ Équipe
    case "TEAM": {
      const members = await prisma.organizationMember.findMany({
        where: { organizationId, isActive: true },
        select: { role: true, user: { select: { name: true } } },
        orderBy: { joinedAt: "asc" },
      })
      const pendingInvites = await prisma.invitation.count({
        where: { organizationId, accepted: false, expiresAt: { gt: new Date() } },
      })
      const lines = members.map((member) => `- ${member.user.name} (${member.role})`)
      if (pendingInvites > 0) {
        lines.push(`- ${pendingInvites} invitation(s) en attente d'acceptation`)
      }
      return `Équipe de ${organizationName} (${members.length} membre${members.length > 1 ? "s" : ""}) :\n${lines.join("\n")}`
    }

    // ------------------------------------------------------------ Organisation
    case "ORG": {
      const organization = await prisma.organization.findUnique({
        where: { id: organizationId },
        select: { name: true, plan: true, activeModules: true, currency: true, sector: true, city: true },
      })
      if (!organization) {
        return "Organisation introuvable."
      }
      const modules = organization.activeModules
        .replace(/[[\]"]/g, "")
        .split(",")
        .map((value) => value.trim())
        .filter(Boolean)
        .map((value) => MODULE_METADATA[value as keyof typeof MODULE_METADATA]?.label ?? value)
      return `Organisation ${organization.name} :\n- Secteur : ${organization.sector ?? "non renseigné"}\n- Ville : ${organization.city ?? "non renseignée"}\n- Formule : ${organization.plan}\n- Devise : ${organization.currency}\n- Modules actifs : ${modules.length > 0 ? modules.join(", ") : "aucun"}`
    }

    // ----------------------------------------------------------------- Salut
    case "GREETING":
      return `Bonjour ! Je suis le copilote OVYXORA AI de ${organizationName}. Je réponds uniquement avec les données que votre rôle (${role}) est autorisé à consulter. Posez une question sur l'agenda, la trésorerie, le recrutement, l'équipe ou l'organisation.`

    // --------------------------------------------------------------- Aide / inconnu
    default: {
      const prompts = COPILOT_QUICK_PROMPTS[role] ?? []
      const scopeLines: string[] = []
      if (context.canReadFinance) scopeLines.push("- Finances : encaissements, impayés, dépenses, relances")
      if (context.canReadHr) scopeLines.push("- Recrutement : offres, candidatures, scores IA, entretiens")
      scopeLines.push("- Agenda : rendez-vous à venir (dans le périmètre de votre rôle)")
      scopeLines.push("- Équipe : membres actifs et invitations")
      scopeLines.push("- Organisation : formule, modules actifs, paramètres")
      scopeLines.push("- Bilan & priorités : synthèse hebdomadaire de votre périmètre")
      return `Voici ce que je peux faire pour vous en tant que ${role} :\n${scopeLines.join("\n")}\n\n${prompts.length > 0 ? `Essayez par exemple :\n${prompts.slice(0, 3).map((prompt) => `- « ${prompt} »`).join("\n")}` : ""}`
    }
  }
}

export async function askCopilotAction(input: {
  organizationId: string
  message: string
}): Promise<CopilotActionState> {
  const parsed = aiChatSchema.safeParse(input)
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Message invalide." }
  }

  const auth = await authorizeAction(parsed.data.organizationId, { module: "OVYXORA_AI" })
  if (!auth.ok) {
    return { error: auth.error }
  }

  const intent = detectCopilotIntent(parsed.data.message)

  let answer: string
  try {
    answer = await buildRoleScopedAnswer(intent, {
      organizationId: auth.organization.id,
      organizationName: auth.organization.name,
      currency: auth.organization.currency,
      role: auth.role,
      userId: auth.user.id,
      canReadFinance: hasPermission(auth.role, "finance_read"),
      canReadHr: hasPermission(auth.role, "hr_read"),
      canWriteFinance: hasPermission(auth.role, "finance_write"),
    })
  } catch (error) {
    console.error("[OVYXORA COPILOT] Échec de la réponse :", error)
    return {
      error: "Le copilote n'a pas pu consulter vos données. Réessayez dans quelques instants.",
    }
  }

  await logAudit({
    userId: auth.user.id,
    organizationId: auth.organization.id,
    action: AUDIT_ACTIONS.AI_CHAT,
    entityType: "Copilot",
    details: { intent, messageLength: parsed.data.message.length, role: auth.role },
  })

  return { answer }
}
