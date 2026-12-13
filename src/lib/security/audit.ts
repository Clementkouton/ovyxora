import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'

/**
 * ===========================================================================
 * OVYXORA — Journal d'audit (AuditLog)
 * ---------------------------------------------------------------------------
 * Toute action sensible est tracée : acteurs, entités, contexte JSON et
 * adresse IP. La journalisation ne doit jamais interrompre le flux métier.
 * ===========================================================================
 */

export interface AuditLogInput {
  organizationId?: string | null
  userId?: string | null
  action: string
  entityType?: string | null
  entityId?: string | null
  details?: Record<string, unknown>
  ipAddress?: string | null
}

/** Actions d'audit normalisées utilisées par les modules OVYXORA. */
export const AUDIT_ACTIONS = {
  // Authentification & compte
  AUTH_REGISTER: 'AUTH_REGISTER',
  AUTH_VERIFY_EMAIL: 'AUTH_VERIFY_EMAIL',
  AUTH_LOGIN: 'AUTH_LOGIN',
  AUTH_LOGOUT: 'AUTH_LOGOUT',
  AUTH_PASSWORD_RESET_REQUEST: 'AUTH_PASSWORD_RESET_REQUEST',
  AUTH_PASSWORD_RESET_DONE: 'AUTH_PASSWORD_RESET_DONE',
  // Onboarding & organisation
  ORG_CREATED: 'ORG_CREATED',
  ORG_UPDATED: 'ORG_UPDATED',
  ORG_MODULES_UPDATED: 'ORG_MODULES_UPDATED',
  ORG_VISIBILITY_UPDATED: 'ORG_VISIBILITY_UPDATED',
  // Équipe
  TEAM_MEMBER_INVITED: 'TEAM_MEMBER_INVITED',
  TEAM_MEMBER_JOINED: 'TEAM_MEMBER_JOINED',
  TEAM_MEMBER_ROLE_UPDATED: 'TEAM_MEMBER_ROLE_UPDATED',
  TEAM_MEMBER_REVOKED: 'TEAM_MEMBER_REVOKED',
  TEAM_MEMBER_CONVERTED: 'TEAM_MEMBER_CONVERTED',
  // Talent AI
  JOB_OFFER_CREATED: 'JOB_OFFER_CREATED',
  JOB_OFFER_UPDATED: 'JOB_OFFER_UPDATED',
  JOB_OFFER_STATUS_CHANGED: 'JOB_OFFER_STATUS_CHANGED',
  APPLICATION_RECEIVED: 'APPLICATION_RECEIVED',
  APPLICATION_STATUS_CHANGED: 'APPLICATION_STATUS_CHANGED',
  APPLICATION_ANALYZED: 'APPLICATION_ANALYZED',
  INTERVIEW_SCHEDULED: 'INTERVIEW_SCHEDULED',
  // CashFlow AI
  CUSTOMER_CREATED: 'CUSTOMER_CREATED',
  CUSTOMER_UPDATED: 'CUSTOMER_UPDATED',
  INVOICE_CREATED: 'INVOICE_CREATED',
  INVOICE_UPDATED: 'INVOICE_UPDATED',
  INVOICE_SENT: 'INVOICE_SENT',
  INVOICE_PAID: 'INVOICE_PAID',
  INVOICE_STATUS_CHANGED: 'INVOICE_STATUS_CHANGED',
  EXPENSE_RECORDED: 'EXPENSE_RECORDED',
  // BooklyPro
  SERVICE_CREATED: 'SERVICE_CREATED',
  SERVICE_UPDATED: 'SERVICE_UPDATED',
  BOOKING_CREATED: 'BOOKING_CREATED',
  BOOKING_STATUS_CHANGED: 'BOOKING_STATUS_CHANGED',
  BOOKING_CANCELLED: 'BOOKING_CANCELLED',
  BOOKING_RESCHEDULED: 'BOOKING_RESCHEDULED',
  // Copilote
  AI_CHAT: 'AI_CHAT',
  AI_JOB_GENERATED: 'AI_JOB_GENERATED',
  AI_REMINDER_DRAFTED: 'AI_REMINDER_DRAFTED',
  // Établissements — multi-Branch (Étape 3)
  BRANCH_CREATED: 'BRANCH_CREATED',
  BRANCH_UPDATED: 'BRANCH_UPDATED',
  BRANCH_STATUS_CHANGED: 'BRANCH_STATUS_CHANGED',
  BRANCH_DELETED: 'BRANCH_DELETED',
  BRANCH_MEMBER_ASSIGNED: 'BRANCH_MEMBER_ASSIGNED',
  BRANCH_MEMBER_UNASSIGNED: 'BRANCH_MEMBER_UNASSIGNED',
  BRANCH_MANAGER_SET: 'BRANCH_MANAGER_SET',
  BRANCH_MANAGER_REMOVED: 'BRANCH_MANAGER_REMOVED',
  // Amélioration des trois modules (Étape 4)
  INTERVIEW_CREATED: 'INTERVIEW_CREATED',
  INTERVIEW_STATUS_CHANGED: 'INTERVIEW_STATUS_CHANGED',
  INTERVIEW_EVALUATED: 'INTERVIEW_EVALUATED',
  APPLICATION_NOTE_ADDED: 'APPLICATION_NOTE_ADDED',
  EXPENSE_SUBMITTED: 'EXPENSE_SUBMITTED',
  EXPENSE_APPROVED: 'EXPENSE_APPROVED',
  EXPENSE_REJECTED: 'EXPENSE_REJECTED',
  QUOTE_CONVERTED: 'QUOTE_CONVERTED',
  CREDIT_NOTE_CREATED: 'CREDIT_NOTE_CREATED',
  PARTIAL_PAYMENT_RECORDED: 'PARTIAL_PAYMENT_RECORDED',
  BOOKING_STAFF_ASSIGNED: 'BOOKING_STAFF_ASSIGNED',
  // Automatisations intermodules OVYXORA AI (Étape 5)
  AUTOMATION_CREATED: 'AUTOMATION_CREATED',
  AUTOMATION_UPDATED: 'AUTOMATION_UPDATED',
  AUTOMATION_DELETED: 'AUTOMATION_DELETED',
  AUTOMATION_STATUS_CHANGED: 'AUTOMATION_STATUS_CHANGED',
  AUTOMATION_EXECUTED: 'AUTOMATION_EXECUTED',
  AUTOMATION_APPROVAL_DECIDED: 'AUTOMATION_APPROVAL_DECIDED',
  // Assistant réservation BooklyPro AI (Étape 5)
  AI_SLOT_SUGGESTIONS: 'AI_SLOT_SUGGESTIONS',
  AI_CONFLICT_SCAN: 'AI_CONFLICT_SCAN',
  AI_CONFIRMATION_DRAFTED: 'AI_CONFIRMATION_DRAFTED',
  AI_OCCUPANCY_REPORT: 'AI_OCCUPANCY_REPORT',
  // Espace Connect — profil & compte client (Étape 6)
  PROFILE_UPDATED: 'PROFILE_UPDATED',
  CV_UPDATED: 'CV_UPDATED',
  SKILLS_UPDATED: 'SKILLS_UPDATED',
  AVATAR_UPDATED: 'AVATAR_UPDATED',
  AUTH_PASSWORD_CHANGED: 'AUTH_PASSWORD_CHANGED',
  COMMUNICATION_PREFERENCES_UPDATED: 'COMMUNICATION_PREFERENCES_UPDATED',
  BOOKING_CLIENT_CANCELLED: 'BOOKING_CLIENT_CANCELLED',
} as const

/**
 * Journalise une action dans AuditLog. La fonction n'échoue jamais :
 * une erreur de journalisation est consignée sur la sortie d'erreur mais
 * laisse le flux métier se poursuivre.
 */
export async function logAudit(input: AuditLogInput): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        organizationId: input.organizationId ?? null,
        userId: input.userId ?? null,
        action: input.action,
        entityType: input.entityType ?? null,
        entityId: input.entityId ?? null,
        details: JSON.stringify(input.details ?? {}),
        ipAddress: input.ipAddress ?? null,
      },
    })
  } catch (error) {
    console.error("[OVYXORA AUDIT] Échec de journalisation de l'action :", input.action, error)
  }
}

/** Extrait l'adresse IP réelle du client depuis les en-têtes standard. */
export function getClientIp(request: NextRequest): string {
  const forwarded = request.headers.get('x-forwarded-for')
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim()
    if (first) return first
  }
  const realIp = request.headers.get('x-real-ip')
  if (realIp) return realIp.trim()
  return 'unknown'
}
