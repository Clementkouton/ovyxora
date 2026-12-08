import { NextResponse, type NextRequest } from "next/server"
import { z } from "zod"
import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { getSessionUser } from "@/lib/security/auth"
import { RATE_LIMITS, buildRateLimitKey, checkRateLimit } from "@/lib/security/rate-limit"
import { getClientIp, AUDIT_ACTIONS, logAudit } from "@/lib/security/audit"
import { hasPermission, isMemberRole, parseJsonArray, type MemberRole } from "@/lib/rbac-core"
import { groqChat, isGroqConfigured, GROQ_MODELS, GroqError } from "@/lib/ai/groq"
import { formatCurrency } from "@/lib/format"

/**
 * ===========================================================================
 * OVYXORA — Assistant conversationnel OVYXORA AI (/api/ai/assistant)
 * ---------------------------------------------------------------------------
 * Route unique du chatbot flottant présent sur TOUTE la plateforme. Trois
 * modes cloisonnés, déterminés côté serveur (jamais depuis le client) :
 *
 *   PUBLIC   — conseiller commercial : produits, modules, tarifs officiels,
 *              paiements SasPay, orientation /register & /connect. ZÉRO accès
 *              aux données privées (fonctionne pour les visiteurs anonymes).
 *   CONNECT  — concierge OVYXORA Connect : candidatures du candidat,
 *              réservations et factures du client final (session requise).
 *   BUSINESS — copilote intra-organisation : RBAC vérifié AVANT l'appel Groq ;
 *              seules les données autorisées par le MemberRole sont injectées
 *              dans le contexte système (un STAFF ne voit jamais le CA ni les
 *              données RH). Isolation multi-tenant par organizationId.
 *
 * Persistance : chaque échange est enregistré dans ChatConversation /
 * ChatMessage (PostgreSQL Neon) avec titre auto-généré et historique continu.
 *
 * Sécurité : validation Zod stricte, rate-limit 20 req/min par utilisateur/IP,
 * cloisonnement RBAC, journalisation d'audit, clé Groq jamais exposée.
 * ===========================================================================
 */

export const runtime = "nodejs"

const assistantSchema = z.object({
  message: z.string().trim().min(2, "Votre message est trop court.").max(2000),
  conversationId: z.string().min(1).optional(),
  /** Chemin courant du client — indicatif ; le mode réel est re-déduit serveur. */
  page: z.string().trim().max(300).optional().or(z.literal("")),
  /** Indicatif pour le mode BUSINESS ; l'adhésion est re-vérifiée côté serveur. */
  organizationId: z.string().min(1).optional(),
})

type ChatMode = "PUBLIC" | "CONNECT" | "BUSINESS"

const MODE_LABELS: Record<ChatMode, string> = {
  PUBLIC: "Guide Public",
  CONNECT: "Concierge Connect",
  BUSINESS: "Copilote Business",
}

/** Actions rapides contextuelles renvoyées à l'UI (boutons cliquables). */
interface ChatAction {
  label: string
  href: string
}

// ---------------------------------------------------------------------------
// Détermination du mode (côté serveur uniquement)
// ---------------------------------------------------------------------------

async function resolveMode(
  request: NextRequest,
  page: string,
  organizationId: string | undefined
): Promise<{
  mode: ChatMode
  session: Awaited<ReturnType<typeof getSessionUser>>
  role: MemberRole | null
  organization: { id: string; name: string; currency: string; plan: string; activeModules: string } | null
}> {
  const session = await getSessionUser(request)
  const normalizedPage = (page ?? "").split("?")[0].toLowerCase()

  const wantsBusiness = normalizedPage.startsWith("/business")
  const wantsConnect = normalizedPage.startsWith("/connect")

  // BUSINESS : session + adhésion active vérifiées (RBAC critique).
  if (wantsBusiness && session) {
    const membership = await prisma.organizationMember.findFirst({
      where: {
        userId: session.id,
        isActive: true,
        ...(organizationId ? { organizationId } : {}),
      },
      include: {
        organization: {
          select: { id: true, name: true, currency: true, plan: true, activeModules: true },
        },
      },
      orderBy: { joinedAt: "asc" },
    })
    if (membership && isMemberRole(membership.role)) {
      return { mode: "BUSINESS", session, role: membership.role, organization: membership.organization }
    }
  }

  // CONNECT : session requise.
  if (wantsConnect && session) {
    return { mode: "CONNECT", session, role: null, organization: null }
  }

  return { mode: "PUBLIC", session, role: null, organization: null }
}

// ---------------------------------------------------------------------------
// Contextes système par mode
// ---------------------------------------------------------------------------

function publicSystemPrompt(): string {
  return [
    "Tu es « OVYXORA AI », le conseiller officiel de la plateforme OVYXORA — suite SaaS tout-en-un pour les entreprises.",
    "Réponds toujours en français, avec un ton professionnel, chaleureux et concis (3 à 6 phrases, listes courtes si utile).",
    "",
    "Produits OVYXORA (4 modules) :",
    "1. Talent AI — recrutement augmenté : offres d'emploi, scoring IA des CV sur 100, pipeline Kanban.",
    "2. CashFlow AI — devis et factures PDF multi-devises (FCFA, EUR, USD), dépenses, relances IA, prévisions de trésorerie à 30/60/90 jours.",
    "3. BooklyPro — réservations en ligne 24/7, planning d'équipe, rappels automatiques 24 h et 1 h, facture générée à la confirmation.",
    "4. OVYXORA AI — copilote contextuel sécurisé respectant les permissions de chaque rôle.",
    "",
    "Formules et tarifs officiels (page /pricing) :",
    "- Starter : gratuit, 1 module au choix, 3 collaborateurs.",
    "- Business Pro : 25 000 FCFA / 39 EUR / 42 USD par mois (et -20 % en annuel), les 4 modules, 25 collaborateurs.",
    "- Entreprise : sur-mesure, multi-organisations, SLA dédié (via /contact).",
    "",
    "Paiements : toutes les souscriptions, activations de modules, factures et réservations se règlent via SasPay",
    "(Mobile Money et cartes bancaires), avec reçu automatique par e-mail.",
    "",
    "Orientation : invite à créer un compte (/register) pour l'espace Business, ou à explorer l'espace Connect (/connect)",
    "pour candidater à des offres (/emplois) ou découvrir les organisations (/modules). Ne promets jamais de remise,",
    "ne divulgue jamais d'information confidentielle et ne parle que d'OVYXORA.",
  ].join("\n")
}

function connectSystemPrompt(userName: string): string {
  return [
    "Tu es « OVYXORA AI », concierge de l'espace OVYXORA Connect.",
    "Réponds en français, ton amical et efficace, 3 à 6 phrases maximum.",
    `L'utilisateur connecté s'appelle ${userName}. Aide-le à :`,
    "- cibler les offres d'emploi publiées et optimiser sa candidature (CV, lettre de motivation) ;",
    "- suivre ses réservations BooklyPro et trouver des services ou organisations ;",
    "- comprendre et régler ses factures via SasPay (Mobile Money / carte).",
    "Ne mentionne JAMAIS de données d'autres utilisateurs, ni de chiffres qui ne te sont pas fournis dans ce contexte.",
  ].join("\n")
}

function businessSystemPrompt(role: MemberRole, organizationName: string, currency: string, modules: string[]): string {
  const scopeLines: string[] = [
    `- Rôle de l'utilisateur : ${role} (cloisonnement RBAC strict).`,
    `- Organisation : ${organizationName} — devise ${currency}.`,
    `- Modules actifs : ${modules.length > 0 ? modules.join(", ") : "aucun"}.`,
  ]
  return [
    `Tu es « OVYXORA AI », copilote de l'organisation ${organizationName} au sein d'OVYXORA BUSINESS.`,
    "Réponds en français, ton professionnel et direct, 3 à 8 phrases, chiffres précis uniquement si fournis ci-dessous.",
    "N'invente JAMAIS de donnée financière ou RH : si l'information n'est pas dans le contexte, dis clairement",
    "qu'elle n'est pas disponible dans ton périmètre et suggère la page adéquate.",
    "",
    "Contexte autorisé pour cet utilisateur :",
    ...scopeLines,
    "",
    "Rappels : le candidat moyen cherche ses offres dans Talent AI ; les relances CashFlow AI sont sur /business/cashflow ;",
    "l'agenda est sur /business/bookly ; la facturation d'abonnement (SasPay) est réservée au propriétaire.",
  ].join("\n")
}

// ---------------------------------------------------------------------------
// Données RBAC pour le mode BUSINESS
// ---------------------------------------------------------------------------

async function buildBusinessContext(
  organizationId: string,
  role: MemberRole,
  userId: string,
  currency: string
): Promise<string> {
  const canReadFinance = hasPermission(role, "finance_read")
  const canReadHr = hasPermission(role, "hr_read")
  const canManageAllBookings = hasPermission(role, "booking_manage_all")
  const canSeeOwnBookings = hasPermission(role, "booking_manage_own")
  const blocks: string[] = []

  // Finances — rôles financiers / commerciaux / admin / owner uniquement.
  if (canReadFinance) {
    const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1)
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
        where: { organizationId, status: "OVERDUE", type: "INVOICE" },
        select: { number: true, total: true, dueDate: true, customer: { select: { name: true } } },
        orderBy: { dueDate: "asc" },
        take: 8,
      }),
      prisma.expense.aggregate({
        where: { organizationId, date: { gte: monthStart } },
        _sum: { amount: true },
      }),
    ])
    const lines = [
      `Encaissements du mois : ${formatCurrency(paid._sum?.total ?? 0, currency)}`,
      `Impayés en cours : ${formatCurrency(unpaid._sum?.total ?? 0, currency)}`,
      `Dépenses du mois : ${formatCurrency(expenses._sum?.amount ?? 0, currency)}`,
    ]
    if (overdue.length > 0) {
      lines.push(
        "Factures en retard :",
        ...overdue.map(
          (invoice) =>
            `· ${invoice.number} — ${formatCurrency(invoice.total, currency)} (${invoice.customer.name}, échéance ${invoice.dueDate ? new Date(invoice.dueDate).toLocaleDateString("fr-FR") : "—"})`
        )
      )
    } else {
      lines.push("Aucune facture en retard.")
    }
    blocks.push(`DONNÉES FINANCIÈRES (autorisées pour ${role}):\n${lines.join("\n")}`)
  }

  // Recrutement — RH / Admin / Owner uniquement.
  if (canReadHr) {
    const [publishedOffers, newApplications, interviews, topCandidates] = await Promise.all([
      prisma.jobOffer.count({ where: { organizationId, status: "PUBLISHED" } }),
      prisma.application.count({ where: { organizationId, status: "NEW" } }),
      prisma.application.count({ where: { organizationId, status: "INTERVIEW" } }),
      prisma.application.findMany({
        where: { organizationId, status: { in: ["NEW", "SCREENING"] } },
        include: { candidate: { select: { name: true } }, jobOffer: { select: { title: true } } },
        orderBy: { aiScore: "desc" },
        take: 5,
      }),
    ])
    const lines = [
      `Offres publiées : ${publishedOffers}`,
      `Nouvelles candidatures : ${newApplications}`,
      `Entretiens en cours : ${interviews}`,
    ]
    if (topCandidates.length > 0) {
      lines.push(
        "Meilleurs scores IA :",
        ...topCandidates.map(
          (application) => `· ${application.candidate.name} — ${application.aiScore}/100 (${application.jobOffer.title})`
        )
      )
    }
    blocks.push(`DONNÉES RH (autorisées pour ${role}):\n${lines.join("\n")}`)
  }

  // Agenda — tout le monde voit le planning dans SON périmètre.
  if (canManageAllBookings || canSeeOwnBookings) {
    const now = new Date()
    const weekEnd = new Date(now.getTime() + 7 * 24 * 3600 * 1000)
    const bookings = await prisma.booking.findMany({
      where: {
        organizationId,
        status: { in: ["PENDING", "CONFIRMED"] },
        startTime: { gte: now, lte: weekEnd },
        ...(canManageAllBookings ? {} : { staffId: userId }),
      },
      include: {
        service: { select: { title: true } },
        client: { select: { name: true } },
        staff: { select: { name: true } },
      },
      orderBy: { startTime: "asc" },
      take: 8,
    })
    const lines =
      bookings.length > 0
        ? bookings.map(
            (booking) =>
              `· ${new Date(booking.startTime).toLocaleString("fr-FR", { dateStyle: "medium", timeStyle: "short" })} — ${booking.service.title} (${booking.client.name}, prestataire : ${booking.staff?.name ?? "à assigner"}, ${booking.status})`
          )
        : ["Aucun rendez-vous dans les 7 prochains jours."]
    blocks.push(
      `AGENDA (${canManageAllBookings ? "organisation" : "rendez-vous qui vous concernent"}):\n${lines.join("\n")}`
    )
  }

  return blocks.length > 0 ? blocks.join("\n\n") : "Aucun périmètre de données n'est ouvert pour ce rôle."
}

// ---------------------------------------------------------------------------
// Données du mode CONNECT
// ---------------------------------------------------------------------------

async function buildConnectContext(userId: string): Promise<string> {
  const [applications, bookings, invoices] = await Promise.all([
    prisma.application.findMany({
      where: { candidateId: userId },
      select: {
        status: true,
        aiScore: true,
        createdAt: true,
        jobOffer: { select: { title: true, organization: { select: { name: true } } } },
      },
      orderBy: { createdAt: "desc" },
      take: 6,
    }),
    prisma.booking.findMany({
      where: { clientId: userId, status: { in: ["PENDING", "CONFIRMED"] } },
      select: { startTime: true, status: true, service: { select: { title: true } }, organization: { select: { name: true } } },
      orderBy: { startTime: "asc" },
      take: 6,
    }),
    prisma.invoice.findMany({
      where: { customer: { userId }, status: { in: ["SENT", "OVERDUE"] }, type: "INVOICE" },
      select: { number: true, total: true, currency: true, status: true, dueDate: true, organization: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
      take: 6,
    }),
  ])

  const blocks: string[] = []
  if (applications.length > 0) {
    blocks.push(
      "CANDIDATURES DE L'UTILISATEUR :\n" +
        applications
          .map(
            (application) =>
              `· ${application.jobOffer.title} chez ${application.jobOffer.organization.name} — statut ${application.status}${application.aiScore > 0 ? `, score IA ${application.aiScore}/100` : ""}`
          )
          .join("\n")
    )
  } else {
    blocks.push("CANDIDATURES : aucune candidature enregistrée pour le moment.")
  }

  if (bookings.length > 0) {
    blocks.push(
      "RÉSERVATIONS À VENIR :\n" +
        bookings
          .map(
            (booking) =>
              `· ${new Date(booking.startTime).toLocaleString("fr-FR", { dateStyle: "medium", timeStyle: "short" })} — ${booking.service.title} chez ${booking.organization.name} (${booking.status})`
          )
          .join("\n")
    )
  } else {
    blocks.push("RÉSERVATIONS : aucune réservation à venir.")
  }

  if (invoices.length > 0) {
    blocks.push(
      "FACTURES EN ATTENTE DE RÈGLEMENT :\n" +
        invoices
          .map(
            (invoice) =>
              `· ${invoice.number} — ${formatCurrency(invoice.total, invoice.currency)} chez ${invoice.organization.name} (${invoice.status}, échéance ${invoice.dueDate ? new Date(invoice.dueDate).toLocaleDateString("fr-FR") : "—"}, payable en ligne via SasPay)`
          )
          .join("\n")
    )
  } else {
    blocks.push("FACTURES : aucune facture en attente.")
  }

  return blocks.join("\n\n")
}

// ---------------------------------------------------------------------------
// Actions rapides par mode
// ---------------------------------------------------------------------------

function actionsForMode(mode: ChatMode, role: MemberRole | null): ChatAction[] {
  switch (mode) {
    case "PUBLIC":
      return [
        { label: "Créer un compte", href: "/register" },
        { label: "Voir les tarifs", href: "/pricing" },
        { label: "Découvrir les modules", href: "/modules" },
      ]
    case "CONNECT":
      return [
        { label: "Mes candidatures", href: "/connect" },
        { label: "Offres d'emploi", href: "/emplois" },
        { label: "Mon profil", href: "/connect/profil" },
      ]
    case "BUSINESS":
      return role === "STAFF"
        ? [{ label: "Mon agenda", href: "/business/bookly" }]
        : [
            { label: "Tableau de bord", href: "/business/dashboard" },
            { label: "Facturation", href: "/business/cashflow" },
            { label: "Recrutement", href: "/business/talent" },
          ]
  }
}

// ---------------------------------------------------------------------------
// Titre auto-généré
// ---------------------------------------------------------------------------

function generateConversationTitle(message: string): string {
  const clean = message.replace(/\s+/g, " ").trim()
  if (clean.length <= 60) {
    return clean.charAt(0).toUpperCase() + clean.slice(1)
  }
  return `${clean.slice(0, 57).trimEnd()}…`
}

// ---------------------------------------------------------------------------
// Historique des conversations (sélecteur de l'UI)
// ---------------------------------------------------------------------------

export async function GET(request: NextRequest) {
  const session = await getSessionUser(request)
  if (!session) {
    // Visiteur anonyme : aucune liste d'historique (les conversations
    // locales restent accessibles via localStorage côté client).
    return NextResponse.json({ ok: true, conversations: [] })
  }

  // Chargement d'une conversation précise (sélecteur d'historique).
  const conversationId = request.nextUrl.searchParams.get("conversationId")
  if (conversationId) {
    const conversation = await prisma.chatConversation.findUnique({
      where: { id: conversationId },
      select: {
        id: true,
        title: true,
        contextMode: true,
        userId: true,
        organizationId: true,
        messages: {
          select: { id: true, role: true, content: true, metadata: true, createdAt: true },
          orderBy: { createdAt: "asc" },
          take: 100,
        },
      },
    })
    // Cloisonnement strict : une conversation n'est lisible que par son propriétaire
    // (ou par un membre actif de l'organisation pour le mode BUSINESS).
    if (!conversation || conversation.userId !== session.id) {
      return NextResponse.json({ error: "Conversation introuvable." }, { status: 404 })
    }
    return NextResponse.json({
      ok: true,
      conversation: {
        id: conversation.id,
        title: conversation.title,
        contextMode: conversation.contextMode,
        messages: conversation.messages.map((message) => ({
          id: message.id,
          author: message.role === "USER" ? "user" : "assistant",
          text: message.content,
          metadata: message.metadata,
        })),
      },
    })
  }

  const conversations = await prisma.chatConversation.findMany({
    where: { userId: session.id },
    select: {
      id: true,
      title: true,
      contextMode: true,
      updatedAt: true,
      _count: { select: { messages: true } },
    },
    orderBy: { updatedAt: "desc" },
    take: 15,
  })

  return NextResponse.json({
    ok: true,
    conversations: conversations.map((conversation) => ({
      id: conversation.id,
      title: conversation.title,
      contextMode: conversation.contextMode,
      messageCount: conversation._count.messages,
      updatedAt: conversation.updatedAt,
    })),
  })
}

// ---------------------------------------------------------------------------
// Handler principal
// ---------------------------------------------------------------------------

export async function POST(request: NextRequest) {
  // --- Rate limit : 20 requêtes / minute par utilisateur ou IP ---------------
  const sessionForRate = await getSessionUser(request)
  const rate = checkRateLimit(
    buildRateLimitKey("ai-assistant", [sessionForRate?.id ?? getClientIp(request)]),
    RATE_LIMITS.AI_ASSISTANT
  )
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Vous avez atteint la limite de 20 messages par minute. Réessayez dans un instant." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds ?? 60) } }
    )
  }

  // --- Validation Zod ---------------------------------------------------------
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: "Corps de requête JSON invalide." }, { status: 400 })
  }
  const parsed = assistantSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Message invalide." },
      { status: 400 }
    )
  }
  const input = parsed.data

  // --- Résolution sécurisée du mode ------------------------------------------
  const context = await resolveMode(request, input.page ?? "", input.organizationId)
  const mode = context.mode

  // --- Conversation persistante ----------------------------------------------
  let conversation = null
  if (input.conversationId) {
    const existing = await prisma.chatConversation.findUnique({
      where: { id: input.conversationId },
      include: { messages: { orderBy: { createdAt: "asc" }, take: 50 } },
    })
    // Cloisonnement : on ne réutilise une conversation que si le contexte correspond.
    if (
      existing &&
      existing.contextMode === mode &&
      (mode !== "BUSINESS" || existing.organizationId === context.organization?.id)
    ) {
      conversation = existing
    }
  }
  if (!conversation) {
    conversation = await prisma.chatConversation.create({
      data: {
        userId: context.session?.id ?? null,
        organizationId: context.organization?.id ?? null,
        contextMode: mode,
        title: "Nouvelle discussion",
      },
      include: { messages: true },
    })
  }

  const isFirstExchange = conversation.messages.length === 0

  // --- Sauvegarde du message utilisateur --------------------------------------
  await prisma.chatMessage.create({
    data: {
      conversationId: conversation.id,
      role: "USER",
      content: input.message,
    },
  })

  // --- Historique récent (fenêtre courte) --------------------------------------
  const history = conversation.messages.slice(-12).map((message) => ({
    role: message.role === "USER" ? ("user" as const) : ("assistant" as const),
    content: message.content.slice(0, 1500),
  }))

  // --- Construction du prompt selon le mode ------------------------------------
  const actions = actionsForMode(mode, context.role)
  let answer: string
  let engine: "groq" | "builtin" = "groq"

  if (!isGroqConfigured()) {
    // Dégradation contrôlée : réponse d'orientation sans LLM.
    engine = "builtin"
    const welcome =
      mode === "BUSINESS"
        ? `Je suis le copilote OVYXORA AI de ${context.organization?.name ?? "votre organisation"} (rôle ${context.role}).`
        : mode === "CONNECT"
          ? "Je suis votre concierge OVYXORA Connect."
          : "Je suis OVYXORA AI, votre guide de la plateforme OVYXORA."
    answer = [
      welcome,
      "Le moteur IA Groq n'est pas encore configuré sur ce serveur (variable GROQ_API_KEY manquante),",
      "aussi je ne peux pas analyser vos données pour le moment.",
      "Explorez : /modules (Modules & Productivité), /pricing (tarifs Business Pro) ou /register (créer un compte).",
    ].join(" ")
  } else {
    try {
      let systemPrompt: string
      if (mode === "BUSINESS" && context.organization && context.role) {
        const modules = parseJsonArray(context.organization.activeModules)
        const dataBlock = await buildBusinessContext(
          context.organization.id,
          context.role,
          context.session!.id,
          context.organization.currency
        )
        systemPrompt = [
          businessSystemPrompt(context.role, context.organization.name, context.organization.currency, modules),
          "",
          "DONNÉES TEMPS RÉEL (extraits PostgreSQL autorisés par le RBAC) :",
          dataBlock,
        ].join("\n")
      } else if (mode === "CONNECT" && context.session) {
        const dataBlock = await buildConnectContext(context.session.id)
        systemPrompt = [
          connectSystemPrompt(context.session.name),
          "",
          "DONNÉES TEMPS RÉEL (extr PostgreSQL, périmètre personnel) :",
          dataBlock,
        ].join("\n")
      } else {
        systemPrompt = publicSystemPrompt()
      }

      answer = await groqChat(
        [
          { role: "system", content: systemPrompt },
          ...history,
          { role: "user", content: input.message },
        ],
        { model: GROQ_MODELS.primary, temperature: 0.5, maxTokens: 900 }
      )
    } catch (error) {
      console.error("[OVYXORA AI] Échec Groq :", error instanceof GroqError ? error.code : error)
      return NextResponse.json(
        { error: "L'assistant est momentanément indisponible. Réessayez dans quelques instants." },
        { status: 502 }
      )
    }
  }

  // --- Sauvegarde de la réponse ------------------------------------------------
  await prisma.chatMessage.create({
    data: {
      conversationId: conversation.id,
      role: "ASSISTANT",
      content: answer,
      metadata: { mode, role: context.role, engine, actions } as unknown as Prisma.InputJsonValue,
    },
  })

  // --- Titre auto-généré à la première question --------------------------------
  if (isFirstExchange) {
    await prisma.chatConversation.update({
      where: { id: conversation.id },
      data: { title: generateConversationTitle(input.message) },
    })
  }

  await logAudit({
    organizationId: context.organization?.id ?? null,
    userId: context.session?.id ?? null,
    action: AUDIT_ACTIONS.AI_CHAT,
    entityType: "ChatConversation",
    entityId: conversation.id,
    details: { mode, role: context.role, engine, messageLength: input.message.length },
    ipAddress: getClientIp(request),
  })

  return NextResponse.json({
    ok: true,
    conversationId: conversation.id,
    mode,
    modeLabel: MODE_LABELS[mode],
    role: context.role,
    answer,
    actions,
    engine,
  })
}
