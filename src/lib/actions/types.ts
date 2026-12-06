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

/** État générique des formulaires métier (modules, équipe, CashFlow…). */
export interface FormState {
  error?: string | null
  success?: string | null
}

export const INITIAL_FORM_STATE: FormState = { error: null, success: null }

/** Convertit une erreur Zod en premier message français exploitable. */
export function firstFormError(error: unknown): string {
  if (error && typeof error === "object" && "issues" in error) {
    const issues = (error as { issues: Array<{ message?: string }> }).issues
    return issues[0]?.message ?? "Les données saisies sont invalides."
  }
  return "Les données saisies sont invalides."
}
