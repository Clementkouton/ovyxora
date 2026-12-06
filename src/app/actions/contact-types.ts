/**
 * ===========================================================================
 * OVYXORA — Types partagés de l'action de contact (client-safe)
 * ---------------------------------------------------------------------------
 * Un fichier « use server » ne peut exporter que des fonctions async : les
 * types d'état du formulaire de contact vivent ici et sont importés à la
 * fois par l'action et par le formulaire client.
 * ===========================================================================
 */

export type ContactSubject = "demo" | "support" | "partenariat" | "devis" | "autre"

export type ContactFieldErrors = Partial<
  Record<"name" | "email" | "company" | "subject" | "message", string>
>

export interface ContactActionState {
  /** idle : formulaire vierge · success : message envoyé · error : à corriger. */
  status: "idle" | "success" | "error"
  /** Message global (succès ou erreur générique) affiché au visiteur. */
  message?: string
  /** Erreurs Zod par champ, en français. */
  errors?: ContactFieldErrors
}

export const CONTACT_INITIAL_STATE: ContactActionState = { status: "idle" }

/** Libellés lisibles des objets de demande (e-mails + formulaire). */
export const CONTACT_SUBJECT_LABELS: Record<ContactSubject, string> = {
  demo: "Demande de démonstration",
  support: "Support technique",
  partenariat: "Partenariat",
  devis: "Demande de devis",
  autre: "Autre demande",
}
