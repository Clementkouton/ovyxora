/**
 * ===========================================================================
 * OVYXORA — Types partagés des Server Actions (client-safe)
 * ---------------------------------------------------------------------------
 * Un fichier « use server » ne peut exporter que des fonctions async : les
 * types d'état vivent ici et sont importés par les formulaires clients.
 * ===========================================================================
 */

export interface AuthActionState {
  /** Message d'erreur en français affiché sous le formulaire. */
  error?: string | null
  /** Message de succès (ex. e-mail de réinitialisation envoyé). */
  success?: string | null
  /** Champs rafraîchis à des fins d'affichage (ex. e-mail masqué). */
  email?: string | null
}

export const INITIAL_AUTH_STATE: AuthActionState = { error: null, success: null, email: null }
