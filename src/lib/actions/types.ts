/**
 * ===========================================================================
 * OVYXORA — Types partagés des Server Actions (client-safe)
 * ---------------------------------------------------------------------------
 * Un fichier « use server » ne peut exporter que des fonctions async : les
 * types d'état vivent ici et sont importés par les formulaires clients.
 * ===========================================================================
 */

import type { AutomationActionSpec, AutomationConditionSpec } from "@/lib/ai/automations"

export interface AuthActionState {
  /** Message d'erreur en français affiché sous le formulaire. */
  error?: string | null
  /** Message de succès (ex. e-mail de réinitialisation envoyé). */
  success?: string | null
  /** Champs rafraîchis à des fins d'affichage (ex. e-mail masqué). */
  email?: string | null
}

export const INITIAL_AUTH_STATE: AuthActionState = { error: null, success: null, email: null }

/** Aperçu public d'une invitation en attente (formulaire d'inscription). */
export interface InvitationPreview {
  token: string
  organizationName: string
  roleLabel: string
  email: string
}

/** Propriété transmise au formulaire d'inscription via le lien d'invitation. */
export interface InvitationProps {
  token: string
  organizationName: string
  roleLabel: string
  email: string
}

/** État des actions Talent AI (génération IA de fiche de poste incluse). */
export interface TalentActionState {
  error?: string | null
  success?: string | null
  /** Fiche de poste générée par le moteur IA (description). */
  generatedDescription?: string | null
  /** Fiche de poste générée par le moteur IA (prérequis). */
  generatedRequirements?: string | null
}

export const INITIAL_TALENT_STATE: TalentActionState = {
  error: null,
  success: null,
  generatedDescription: null,
  generatedRequirements: null,
}

/** État des actions CashFlow AI (brouillon de relance IA inclus). */
export interface CashFlowActionState {
  error?: string | null
  success?: string | null
  /** Objet du brouillon de relance généré par l'IA. */
  reminderSubject?: string | null
  /** Corps du brouillon de relance généré par l'IA. */
  reminderBody?: string | null
}

export const INITIAL_CASHFLOW_STATE: CashFlowActionState = {
  error: null,
  success: null,
  reminderSubject: null,
  reminderBody: null,
}

/** État du copilote OVYXORA AI. */
export interface CopilotActionState {
  error?: string | null
  /** Réponse du copilote (texte structuré, lignes courtes). */
  answer?: string | null
}

/** État des actions d'automatisation OVYXORA AI (Étape 5). */
export interface AutomationActionState {
  error?: string | null
  success?: string | null
}

// ---------------------------------------------------------------------------
// OVYXORA AI — Centre d'automatisations (Étape 5) : formes sérialisées
// renvoyées au client par les server actions et la page serveur.
// ---------------------------------------------------------------------------

export interface AutomationListItem {
  id: string
  name: string
  description: string
  trigger: string
  triggerLabel: string
  conditions: AutomationConditionSpec[]
  actions: AutomationActionSpec[]
  isActive: boolean
  runCount: number
  lastRunAt: string | null
  createdAt: string
}

export interface AutomationPendingItem {
  id: string
  automationName: string
  actionType: string
  triggerLabel: string
  createdAt: string
  summary: string
}

export interface AutomationLogItem {
  id: string
  automationName: string
  status: string
  summary: string
  error: string | null
  createdAt: string
}

export interface AutomationsData {
  automations: AutomationListItem[]
  pending: AutomationPendingItem[]
  logs: AutomationLogItem[]
}
