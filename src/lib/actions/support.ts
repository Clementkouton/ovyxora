"use server"

import { revalidatePath } from "next/cache"
import { prisma } from "@/lib/prisma"
import { getCurrentUser } from "@/lib/session"
import { logAudit } from "@/lib/security/audit"
import {
  isTicketCategory,
  isTicketPriority,
  isTicketStatus,
} from "@/lib/support-labels"

/**
 * ===========================================================================
 * OVYXORA — Server Actions du centre de support utilisateur (Étape 2)
 * ---------------------------------------------------------------------------
 * Accessibles à tout utilisateur connecté et actif (Business ou Connect) :
 * création de tickets, réponses et clôture. Chaque action re-vérifie la
 * session et l'appartenance du ticket : un utilisateur ne voit et ne
 * manipule JAMAIS que ses propres tickets (isolation stricte).
 * ===========================================================================
 */

const SUPPORT_TICKET_CREATED = "SUPPORT_TICKET_CREATED"
const SUPPORT_TICKET_CUSTOMER_REPLY = "SUPPORT_TICKET_CUSTOMER_REPLY"
const SUPPORT_TICKET_CUSTOMER_CLOSED = "SUPPORT_TICKET_CUSTOMER_CLOSED"

/** Session utilisateur valide pour les actions support. */
async function requireActiveUser() {
  const user = await getCurrentUser()
  if (!user || user.status !== "ACTIVE") {
    throw new Error("Session expirée ou compte suspendu. Veuillez vous reconnecter.")
  }
  return user
}

// ---------------------------------------------------------------------------
// 1. Création d'un ticket (le premier message accompagne l'ouverture)
// ---------------------------------------------------------------------------

export async function createSupportTicketAction(formData: FormData): Promise<void> {
  const user = await requireActiveUser()

  const subject = formData.get("subject")?.toString().trim() ?? ""
  const message = formData.get("message")?.toString().trim() ?? ""
  const category = formData.get("category")?.toString() ?? "TECHNICAL"
  const priority = formData.get("priority")?.toString() ?? "MEDIUM"
  const organizationIdRaw = formData.get("organizationId")?.toString() ?? ""

  if (subject.length < 4 || subject.length > 150) {
    throw new Error("Le sujet doit contenir entre 4 et 150 caractères.")
  }
  if (message.length < 10) {
    throw new Error("Décrivez votre demande en quelques mots (10 caractères minimum).")
  }
  if (!isTicketCategory(category) || !isTicketPriority(priority)) {
    throw new Error("Catégorie ou priorité invalide.")
  }

  // Rattachement optionnel à une organisation DONT l'utilisateur est membre actif.
  let organizationId: string | null = null
  if (organizationIdRaw) {
    const membership = await prisma.organizationMember.findUnique({
      where: {
        userId_organizationId: { userId: user.id, organizationId: organizationIdRaw },
      },
      select: { isActive: true, organization: { select: { status: true } } },
    })
    if (membership?.isActive && membership.organization.status === "ACTIVE") {
      organizationId = organizationIdRaw
    }
  }

  const ticket = await prisma.supportTicket.create({
    data: {
      userId: user.id,
      organizationId,
      subject,
      category,
      priority,
      status: "OPEN",
      messages: {
        create: {
          authorId: user.id,
          content: message,
          isInternalNote: false,
        },
      },
    },
    select: { id: true },
  })

  await logAudit({
    userId: user.id,
    organizationId,
    action: SUPPORT_TICKET_CREATED,
    entityType: "SupportTicket",
    entityId: ticket.id,
    details: { subject, category, priority },
  })

  revalidatePath("/support")
}

// ---------------------------------------------------------------------------
// 2. Réponse du client à son propre ticket
// ---------------------------------------------------------------------------

export async function replyOwnTicketAction(formData: FormData): Promise<void> {
  const user = await requireActiveUser()

  const ticketId = formData.get("ticketId")?.toString() ?? ""
  const content = formData.get("content")?.toString().trim() ?? ""
  if (!ticketId || content.length < 2) {
    throw new Error("Message vide ou ticket invalide.")
  }

  const ticket = await prisma.supportTicket.findUnique({
    where: { id: ticketId },
    select: { id: true, userId: true, subject: true, status: true },
  })
  // Isolation stricte : le ticket doit appartenir à l'utilisateur courant.
  if (!ticket || ticket.userId !== user.id) {
    throw new Error("Ticket introuvable.")
  }
  if (ticket.status === "CLOSED" || ticket.status === "RESOLVED") {
    throw new Error("Ce ticket est clôturé : ouvrez un nouveau ticket si le problème persiste.")
  }

  await prisma.ticketMessage.create({
    data: {
      ticketId,
      authorId: user.id,
      content,
      isInternalNote: false,
    },
  })

  // Réponse client : un ticket en attente client repasse dans la file active.
  if (ticket.status === "WAITING_CUSTOMER") {
    await prisma.supportTicket.update({
      where: { id: ticketId },
      data: { status: "OPEN" },
    })
  }

  await logAudit({
    userId: user.id,
    action: SUPPORT_TICKET_CUSTOMER_REPLY,
    entityType: "SupportTicket",
    entityId: ticketId,
    details: { previousStatus: ticket.status },
  })

  revalidatePath(`/support/${ticketId}`)
  revalidatePath("/support")
}

// ---------------------------------------------------------------------------
// 3. Clôture par le client (le problème est résolu)
// ---------------------------------------------------------------------------

export async function closeOwnTicketAction(formData: FormData): Promise<void> {
  const user = await requireActiveUser()

  const ticketId = formData.get("ticketId")?.toString() ?? ""
  if (!ticketId) throw new Error("Ticket invalide.")

  const ticket = await prisma.supportTicket.findUnique({
    where: { id: ticketId },
    select: { id: true, userId: true, subject: true, status: true },
  })
  if (!ticket || ticket.userId !== user.id) {
    throw new Error("Ticket introuvable.")
  }
  if (ticket.status === "CLOSED" || ticket.status === "RESOLVED") return

  await prisma.supportTicket.update({
    where: { id: ticketId },
    data: { status: "RESOLVED", resolvedAt: new Date() },
  })

  await logAudit({
    userId: user.id,
    action: SUPPORT_TICKET_CUSTOMER_CLOSED,
    entityType: "SupportTicket",
    entityId: ticketId,
    details: { previousStatus: ticket.status },
  })

  revalidatePath(`/support/${ticketId}`)
  revalidatePath("/support")
}
