import { prisma } from "@/lib/prisma"

/**
 * ===========================================================================
 * OVYXORA — Préférences de communication des clients Connect (Étape 6)
 * ---------------------------------------------------------------------------
 * Chaque utilisateur contrôle les familles d'e-mails qu'il souhaite
 * recevoir (section 7.2 du cahier des charges : « gérer ses préférences de
 * communication ») :
 *   - booking     : confirmations et rappels de rendez-vous BooklyPro ;
 *   - application : mises à jour du statut des candidatures Talent AI.
 * Les préférences sont stockées sur User.notificationPrefs (JSON sérialisé).
 * Une valeur absente, corrompue ou une migration en attente équivaut à
 * « tout activé », ce qui reproduit exactement le comportement historique.
 * ===========================================================================
 */

export interface CommunicationPrefs {
  /** Confirmations et rappels de rendez-vous. */
  booking: boolean
  /** Mises à jour du statut des candidatures. */
  application: boolean
}

export const DEFAULT_COMMUNICATION_PREFS: CommunicationPrefs = {
  booking: true,
  application: true,
}

/** Analyse la valeur JSON sérialisée en base ; tolère toute valeur imprévue. */
export function parseCommunicationPrefs(raw: string | null | undefined): CommunicationPrefs {
  if (!raw) {
    return { ...DEFAULT_COMMUNICATION_PREFS }
  }
  try {
    const parsed = JSON.parse(raw) as Partial<CommunicationPrefs> | null
    return {
      booking: parsed?.booking !== false,
      application: parsed?.application !== false,
    }
  } catch {
    return { ...DEFAULT_COMMUNICATION_PREFS }
  }
}

/** true si l'erreur Prisma correspond à une colonne ou table absente (migration en attente). */
export function isMissingColumnError(error: unknown): boolean {
  const code = (error as { code?: string } | null)?.code
  return code === "P2022" || code === "P2021"
}

/**
 * Lit les préférences de communication d'un utilisateur.
 * Tolérante à la migration en attente (P2022) : retourne alors les
 * préférences par défaut sans jamais interrompre l'envoi d'e-mails métier.
 */
export async function getCommunicationPrefs(userId: string): Promise<CommunicationPrefs> {
  try {
    const row = await prisma.user.findUnique({
      where: { id: userId },
      select: { notificationPrefs: true },
    })
    return parseCommunicationPrefs(row?.notificationPrefs)
  } catch (error) {
    if (isMissingColumnError(error)) {
      return { ...DEFAULT_COMMUNICATION_PREFS }
    }
    throw error
  }
}
