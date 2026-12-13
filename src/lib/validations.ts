import { z } from "zod"

/**
 * ===========================================================================
 * OVYXORA — Schémas de validation Zod (100 % des entrées serveur)
 * ===========================================================================
 */

// ---------------------------------------------------------------------------
// Authentification
// ---------------------------------------------------------------------------

export const passwordSchema = z
  .string()
  .min(8, "Le mot de passe doit contenir au moins 8 caractères.")
  .max(72, "Le mot de passe ne peut pas dépasser 72 caractères.")
  .regex(/[A-Za-z]/, "Le mot de passe doit contenir au moins une lettre.")
  .regex(/[0-9]/, "Le mot de passe doit contenir au moins un chiffre.")

export const registerSchema = z.object({
  accountType: z.enum(["BUSINESS_USER", "CONNECT_USER"]),
  name: z.string().trim().min(2, "Le nom complet est requis (2 caractères minimum).").max(80),
  email: z.string().trim().toLowerCase().email("Adresse e-mail invalide."),
  phone: z.string().trim().max(30).optional().or(z.literal("")),
  password: passwordSchema,
})
export type RegisterInput = z.infer<typeof registerSchema>

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Adresse e-mail invalide."),
  password: z.string().min(1, "Le mot de passe est requis."),
})
export type LoginInput = z.infer<typeof loginSchema>

export const otpSchema = z.object({
  email: z.string().trim().toLowerCase().email("Adresse e-mail invalide."),
  code: z.string().trim().regex(/^\d{6}$/, "Le code doit contenir exactement 6 chiffres."),
})

export const forgotPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().email("Adresse e-mail invalide."),
})

export const resetPasswordSchema = z.object({
  token: z.string().trim().min(10, "Jeton de réinitialisation invalide."),
  password: passwordSchema,
})

// ---------------------------------------------------------------------------
// Onboarding organisation
// ---------------------------------------------------------------------------

export const onboardingIdentitySchema = z.object({
  name: z.string().trim().min(2, "Le nom de la structure est requis.").max(100),
  sector: z.string().trim().min(2, "Le secteur d'activité est requis.").max(80),
  city: z.string().trim().min(2, "La ville est requise.").max(80),
  country: z.string().trim().min(2, "Le pays est requis.").max(80),
  teamSize: z.enum(["1", "2-10", "11-50", "50+"]),
  currency: z.enum(["FCFA", "EUR", "USD"]),
  description: z.string().trim().max(600).optional().or(z.literal("")),
})

export const onboardingNeedSchema = z.object({
  focus: z.enum(["TALENT", "CASHFLOW", "BOOKLY", "FULL_SUITE"]),
})

export const onboardingFinalizeSchema = z.object({
  identity: onboardingIdentitySchema,
  focus: onboardingNeedSchema,
  logoOption: z.object({
    mode: z.enum(["initials", "upload"]),
    initialsColor: z.enum(["navy", "amber"]).default("navy"),
    uploadDataUrl: z.string().max(1_600_000).optional().or(z.literal("")),
  }).default({ mode: "initials", initialsColor: "navy" }),
})

// ---------------------------------------------------------------------------
// Équipe & invitations
// ---------------------------------------------------------------------------

export const inviteSchema = z.object({
  organizationId: z.string().min(1),
  email: z.string().trim().toLowerCase().email("Adresse e-mail invalide."),
  role: z.enum([
    "OWNER",
    "ADMIN",
    "HR_MANAGER",
    "FINANCE_MANAGER",
    "ACCOUNTANT",
    "SALES",
    "PLANNING_MANAGER",
    "STAFF",
  ]),
  jobTitle: z.string().trim().max(80).optional().or(z.literal("")),
})

export const memberRoleUpdateSchema = z.object({
  organizationId: z.string().min(1),
  memberId: z.string().min(1),
  role: z.enum([
    "OWNER",
    "ADMIN",
    "HR_MANAGER",
    "FINANCE_MANAGER",
    "ACCOUNTANT",
    "SALES",
    "PLANNING_MANAGER",
    "STAFF",
  ]),
})

export const memberRevokeSchema = z.object({
  organizationId: z.string().min(1),
  memberId: z.string().min(1),
})

export const invitationCancelSchema = z.object({
  organizationId: z.string().min(1),
  invitationId: z.string().min(1),
})

// ---------------------------------------------------------------------------
// Paramètres organisation
// ---------------------------------------------------------------------------

export const organizationUpdateSchema = z.object({
  organizationId: z.string().min(1),
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(600).optional().or(z.literal("")),
  sector: z.string().trim().min(2).max(80),
  city: z.string().trim().min(2).max(80),
  country: z.string().trim().min(2).max(80),
  currency: z.enum(["FCFA", "EUR", "USD"]),
  businessHours: z.array(
    z.object({
      day: z.enum(["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"]),
      enabled: z.boolean(),
      openTime: z.string().regex(/^\d{2}:\d{2}$/),
      closeTime: z.string().regex(/^\d{2}:\d{2}$/),
    })
  ),
})

export const organizationVisibilitySchema = z.object({
  organizationId: z.string().min(1),
  isPublic: z.boolean(),
})

export const modulesUpdateSchema = z.object({
  organizationId: z.string().min(1),
  module: z.enum(["TALENT_AI", "CASHFLOW_AI", "BOOKLY_PRO", "OVYXORA_AI"]),
  enabled: z.boolean(),
})

// ---------------------------------------------------------------------------
// Talent AI
// ---------------------------------------------------------------------------

export const jobOfferSchema = z.object({
  organizationId: z.string().min(1),
  title: z.string().trim().min(3, "L'intitulé du poste est requis.").max(120),
  department: z.string().trim().max(80).optional().or(z.literal("")),
  location: z.string().trim().max(120).optional().or(z.literal("")),
  contractType: z.enum(["CDI", "CDD", "Stage", "Freelance"]),
  salaryMin: z.coerce.number().min(0).optional(),
  salaryMax: z.coerce.number().min(0).optional(),
  description: z.string().trim().min(20, "La description doit contenir au moins 20 caractères.").max(8000),
  requirements: z.string().trim().max(8000).optional().or(z.literal("")),
  status: z.enum(["DRAFT", "PUBLISHED", "CLOSED"]).default("DRAFT"),
})

export const jobOfferStatusSchema = z.object({
  organizationId: z.string().min(1),
  jobOfferId: z.string().min(1),
  status: z.enum(["DRAFT", "PUBLISHED", "CLOSED"]),
})

export const applicationStatusSchema = z.object({
  organizationId: z.string().min(1),
  applicationId: z.string().min(1),
  status: z.enum(["NEW", "SCREENING", "INTERVIEW", "OFFER", "HIRED", "REJECTED"]),
  notes: z.string().trim().max(4000).optional().or(z.literal("")),
})

export const interviewSchema = z.object({
  organizationId: z.string().min(1),
  applicationId: z.string().min(1),
  interviewDate: z.string().min(10, "La date de l'entretien est requise."),
  interviewLink: z.string().trim().url("Le lien de visioconférence est invalide.").or(z.literal("")),
})

export const jobGenerationSchema = z.object({
  organizationId: z.string().min(1),
  title: z.string().trim().min(3, "Indiquez l'intitulé du poste.").max(120),
  keywords: z.string().trim().max(300).optional().or(z.literal("")),
  contractType: z.enum(["CDI", "CDD", "Stage", "Freelance"]).default("CDI"),
})

// ---------------------------------------------------------------------------
// CashFlow AI
// ---------------------------------------------------------------------------

export const invoiceItemSchema = z.object({
  description: z.string().trim().min(1, "Chaque ligne requiert une désignation.").max(200),
  quantity: z.coerce.number().min(0.01, "La quantité doit être supérieure à 0."),
  unitPrice: z.coerce.number().min(0, "Le prix unitaire ne peut pas être négatif."),
  taxRate: z.coerce.number().min(0).max(100, "Le taux de TVA doit être entre 0 et 100."),
})

export const invoiceSchema = z
  .object({
    organizationId: z.string().min(1),
    customerId: z.string().min(1, "Sélectionnez un client."),
    type: z.enum(["QUOTE", "INVOICE"]),
    items: z.array(invoiceItemSchema).min(1, "Ajoutez au moins une ligne."),
    discount: z.coerce.number().min(0).default(0),
    dueDate: z.string().optional().or(z.literal("")),
    notes: z.string().trim().max(2000).optional().or(z.literal("")),
    status: z.enum(["DRAFT", "SENT"]).default("DRAFT"),
  })
  .refine(
    (data) => {
      const subtotal = data.items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0)
      return data.discount <= subtotal
    },
    { message: "La remise ne peut pas dépasser le sous-total.", path: ["discount"] }
  )

export const invoiceStatusSchema = z.object({
  organizationId: z.string().min(1),
  invoiceId: z.string().min(1),
  status: z.enum(["DRAFT", "SENT", "PAID", "OVERDUE", "CANCELLED"]),
})

export const paymentSchema = z.object({
  organizationId: z.string().min(1),
  invoiceId: z.string().min(1),
  paymentMethod: z.enum(["CASH", "BANK_TRANSFER", "CARD", "MOBILE_MONEY"]),
})

export const customerSchema = z.object({
  organizationId: z.string().min(1),
  name: z.string().trim().min(2, "Le nom du client est requis.").max(100),
  email: z.string().trim().toLowerCase().email("Adresse e-mail invalide.").or(z.literal("")),
  phone: z.string().trim().max(30).optional().or(z.literal("")),
  companyName: z.string().trim().max(120).optional().or(z.literal("")),
  address: z.string().trim().max(300).optional().or(z.literal("")),
  isProspect: z.boolean().default(false),
})

export const expenseSchema = z.object({
  organizationId: z.string().min(1),
  title: z.string().trim().min(2, "L'intitulé de la dépense est requis.").max(120),
  category: z.enum(["Logiciels", "Salaires", "Loyer", "Marketing", "Matériel", "Autre"]),
  amount: z.coerce.number().positive("Le montant doit être strictement positif."),
  date: z.string().min(10, "La date est requise."),
  receiptUrl: z.string().trim().max(500).optional().or(z.literal("")),
})

export const reminderPreviewSchema = z.object({
  organizationId: z.string().min(1),
  invoiceId: z.string().min(1),
  tone: z.enum(["courtois", "ferme"]).default("courtois"),
})

export const reminderSendSchema = z.object({
  organizationId: z.string().min(1),
  invoiceId: z.string().min(1),
  tone: z.enum(["courtois", "ferme"]).default("courtois"),
  subject: z.string().trim().min(3).max(200),
  body: z.string().trim().min(20).max(6000),
})

// ---------------------------------------------------------------------------
// BooklyPro
// ---------------------------------------------------------------------------

export const serviceSchema = z.object({
  organizationId: z.string().min(1),
  title: z.string().trim().min(2, "L'intitulé de la prestation est requis.").max(120),
  description: z.string().trim().max(2000).optional().or(z.literal("")),
  category: z.string().trim().max(80).optional().or(z.literal("")),
  durationMinutes: z.coerce.number().int().min(5, "Durée minimum : 5 minutes.").max(480),
  price: z.coerce.number().min(0, "Le tarif ne peut pas être négatif."),
  currency: z.enum(["FCFA", "EUR", "USD"]),
  isActive: z.boolean().default(true),
  assignedStaffIds: z.array(z.string().min(1)).default([]),
})

export const bookingStatusSchema = z.object({
  organizationId: z.string().min(1),
  bookingId: z.string().min(1),
  status: z.enum(["PENDING", "CONFIRMED", "COMPLETED", "CANCELLED"]),
})

export const publicBookingSchema = z.object({
  orgSlug: z.string().trim().min(1),
  serviceId: z.string().trim().min(1, "Choisissez une prestation."),
  staffId: z.string().trim().optional().or(z.literal("")),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date invalide."),
  slot: z.string().regex(/^\d{2}:\d{2}$/, "Créneau horaire invalide."),
  clientName: z.string().trim().min(2, "Votre nom complet est requis.").max(100),
  clientEmail: z.string().trim().toLowerCase().email("Adresse e-mail invalide."),
  clientPhone: z.string().trim().max(30).optional().or(z.literal("")),
  notes: z.string().trim().max(1000).optional().or(z.literal("")),
})

export const availabilitySlotSchema = z.object({
  orgSlug: z.string().trim().min(1),
  serviceId: z.string().trim().min(1),
  staffId: z.string().trim().optional().or(z.literal("")),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date invalide."),
})

/** Réservation saisie manuellement par l'équipe (agenda BooklyPro). */
export const manualBookingSchema = z.object({
  organizationId: z.string().min(1),
  serviceId: z.string().min(1, "Choisissez une prestation."),
  staffId: z.string().trim().optional().or(z.literal("")),
  clientName: z.string().trim().min(2, "Le nom du client est requis.").max(100),
  clientEmail: z.string().trim().toLowerCase().email("Adresse e-mail du client invalide."),
  clientPhone: z.string().trim().max(30).optional().or(z.literal("")),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date invalide."),
  slot: z.string().regex(/^\d{2}:\d{2}$/, "Créneau horaire invalide."),
  notes: z.string().trim().max(1000).optional().or(z.literal("")),
})

// ---------------------------------------------------------------------------
// Paiements SasPay
// ---------------------------------------------------------------------------

/** Intention de paiement envoyée au serveur — le montant est TOUJOURS recalculé côté backend. */
export const paymentInitializeSchema = z
  .object({
    purpose: z.enum(["SUBSCRIPTION", "MODULE_ACTIVATION", "INVOICE_PAYMENT", "BOOKING_PAYMENT"]),
    /** Requis pour SUBSCRIPTION et MODULE_ACTIVATION (espace Business). */
    organizationId: z.string().min(1).optional(),
    plan: z.enum(["PRO", "ENTERPRISE"]).optional(),
    billingPeriod: z.enum(["MONTHLY", "ANNUAL"]).default("MONTHLY"),
    /** Requis pour MODULE_ACTIVATION. */
    module: z.enum(["TALENT_AI", "CASHFLOW_AI", "BOOKLY_PRO", "OVYXORA_AI"]).optional(),
    /** Requis pour INVOICE_PAYMENT (payable aussi depuis le lien public tokenisé). */
    invoiceId: z.string().min(1).optional(),
    invoiceToken: z.string().min(8).optional(),
    /** Requis pour BOOKING_PAYMENT. */
    bookingId: z.string().min(1).optional(),
    /** Vérification légère d'identité pour un client Connect sans session. */
    clientEmail: z.string().trim().toLowerCase().email("Adresse e-mail invalide.").optional(),
    /** Devise du paiement (défaut : devise de l'organisation). */
    currency: z.enum(["FCFA", "EUR", "USD"]).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.purpose === "SUBSCRIPTION") {
      // Sans organizationId, le serveur résout l'organisation active de la session.
      if (!data.plan) {
        ctx.addIssue({ code: "custom", message: "Formule requise pour un abonnement.", path: ["plan"] })
      }
      if (data.plan === "ENTERPRISE") {
        ctx.addIssue({
          code: "custom",
          message: "La formule Entreprise est sur-mesure : contactez l'équipe OVYXORA.",
          path: ["plan"],
        })
      }
    }
    if (data.purpose === "MODULE_ACTIVATION") {
      if (!data.organizationId) {
        ctx.addIssue({ code: "custom", message: "Organisation requise pour activer un module.", path: ["organizationId"] })
      }
      if (!data.module) {
        ctx.addIssue({ code: "custom", message: "Module à activer requis.", path: ["module"] })
      }
    }
    if (data.purpose === "INVOICE_PAYMENT" && !data.invoiceId) {
      ctx.addIssue({ code: "custom", message: "Facture à régler requise.", path: ["invoiceId"] })
    }
    if (data.purpose === "BOOKING_PAYMENT" && !data.bookingId) {
      ctx.addIssue({ code: "custom", message: "Réservation à régler requise.", path: ["bookingId"] })
    }
  })

// ---------------------------------------------------------------------------
// Copilote OVYXORA AI & profil
// ---------------------------------------------------------------------------

export const aiChatSchema = z.object({
  organizationId: z.string().min(1),
  message: z.string().trim().min(2, "Posez votre question au copilote.").max(2000),
})

export const candidateProfileSchema = z.object({
  name: z.string().trim().min(2, "Le nom complet est requis.").max(100),
  phone: z.string().trim().max(30).optional().or(z.literal("")),
  skills: z.array(z.string().trim().min(1).max(50)).max(30).default([]),
})

// ---------------------------------------------------------------------------
// Établissements — multi-Branch (Étape 3)
// ---------------------------------------------------------------------------

export const branchFormSchema = z.object({
  organizationId: z.string().min(1),
  // Présent = modification ; vide = création.
  branchId: z.string().optional().or(z.literal("")),
  name: z.string().trim().min(2, "Le nom de l'établissement est requis (2 caractères minimum).").max(80),
  address: z.string().trim().max(160).optional().or(z.literal("")),
  city: z.string().trim().max(80).optional().or(z.literal("")),
  phone: z.string().trim().max(30).optional().or(z.literal("")),
  email: z
    .string()
    .trim()
    .max(120)
    .optional()
    .or(z.literal(""))
    .refine(
      (value) => !value || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value),
      "Adresse e-mail de l'établissement invalide."
    ),
})

export const branchAssignSchema = z.object({
  organizationId: z.string().min(1),
  memberId: z.string().min(1, "Collaborateur manquant."),
  // Vide = retrait de l'affectation (périmètre global).
  branchId: z.string().optional().or(z.literal("")),
})

export const branchManagerSchema = z.object({
  organizationId: z.string().min(1),
  branchId: z.string().min(1, "Établissement manquant."),
  memberId: z.string().min(1, "Collaborateur manquant."),
})

// ---------------------------------------------------------------------------
// Talent AI — Entretiens structurés & notes internes (Étape 4)
// ---------------------------------------------------------------------------

export const structuredInterviewSchema = z.object({
  organizationId: z.string().min(1),
  applicationId: z.string().min(1),
  // Format datetime-local : 2026-12-20T14:30
  scheduledAt: z.string().min(16, "La date et l'heure de l'entretien sont requises."),
  format: z.enum(["PRESENTIEL", "VISIO"]).default("VISIO"),
  location: z.string().trim().max(160).optional().or(z.literal("")),
  meetingLink: z.string().trim().url("Le lien de visioconférence est invalide.").or(z.literal("")),
  // Évaluateurs : identifiants User (6 maximum).
  evaluatorIds: z.array(z.string().min(1)).max(6, "Six évaluateurs maximum.").default([]),
  // Grille d'évaluation personnalisée : vide = grille standard OVYXORA.
  gridItems: z
    .array(
      z.object({
        label: z.string().trim().min(2, "Chaque critère requiert un libellé.").max(80),
        noteMax: z.coerce.number().int().min(1, "La note maximale doit être au moins 1.").max(100),
      })
    )
    .max(8, "Huit critères maximum.")
    .default([]),
})

export const interviewStatusSchema = z.object({
  organizationId: z.string().min(1),
  interviewId: z.string().min(1),
  status: z.enum(["SCHEDULED", "COMPLETED", "CANCELLED", "RESCHEDULED"]),
})

export const interviewEvaluationSchema = z.object({
  organizationId: z.string().min(1),
  interviewId: z.string().min(1),
  grid: z
    .array(
      z.object({
        label: z.string().trim().min(1).max(80),
        note: z.coerce.number().min(0, "Les notes ne peuvent pas être négatives."),
        noteMax: z.coerce.number().int().min(1).max(100),
        commentaire: z.string().trim().max(500).optional().or(z.literal("")),
      })
    )
    .min(1, "La grille d'évaluation est vide.")
    .max(8),
  scoreOverall: z.coerce
    .number()
    .int()
    .min(0, "Le score global est compris entre 0 et 100.")
    .max(100, "Le score global est compris entre 0 et 100."),
  notes: z.string().trim().max(4000).optional().or(z.literal("")),
})

export const applicationNoteSchema = z.object({
  organizationId: z.string().min(1),
  applicationId: z.string().min(1),
  note: z.string().trim().min(2, "La note interne est requise.").max(2000),
})

// ---------------------------------------------------------------------------
// CashFlow AI — Approbation des dépenses, devis, avoirs, encaissements (Étape 4)
// ---------------------------------------------------------------------------

export const expenseDecisionSchema = z.object({
  organizationId: z.string().min(1),
  expenseId: z.string().min(1),
  decision: z.enum(["APPROVED", "REJECTED"]),
  note: z.string().trim().max(500).optional().or(z.literal("")),
})

export const quoteConvertSchema = z.object({
  organizationId: z.string().min(1),
  invoiceId: z.string().min(1),
  dueDate: z.string().optional().or(z.literal("")),
  notes: z.string().trim().max(2000).optional().or(z.literal("")),
})

export const creditNoteSchema = z.object({
  organizationId: z.string().min(1),
  invoiceId: z.string().min(1),
  amount: z.coerce.number().positive("Le montant de l'avoir doit être strictement positif."),
  reason: z.string().trim().min(3, "Le motif de l'avoir est requis (3 caractères minimum).").max(200),
})

export const partialPaymentSchema = z.object({
  organizationId: z.string().min(1),
  invoiceId: z.string().min(1),
  amount: z.coerce.number().positive("Le montant encaissé doit être strictement positif."),
  method: z.enum(["CASH", "BANK_TRANSFER", "CARD", "MOBILE_MONEY"]),
  reference: z.string().trim().max(120).optional().or(z.literal("")),
  notes: z.string().trim().max(500).optional().or(z.literal("")),
})

// ---------------------------------------------------------------------------
// BooklyPro — Replanification & affectation de prestataire (Étape 4)
// ---------------------------------------------------------------------------

export const bookingRescheduleSchema = z.object({
  organizationId: z.string().min(1),
  bookingId: z.string().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date invalide."),
  slot: z.string().regex(/^\d{2}:\d{2}$/, "Créneau horaire invalide."),
})

export const bookingStaffAssignSchema = z.object({
  organizationId: z.string().min(1),
  bookingId: z.string().min(1),
  // Vide = désaffectation du prestataire.
  staffId: z.string().trim().optional().or(z.literal("")),
})

// ---------------------------------------------------------------------------
// OVYXORA AI — Automatisations intermodules (Étape 5 / cahier des charges 8.5)
// ---------------------------------------------------------------------------

export const automationTriggerValues = [
  "NEW_CANDIDATE",
  "INTERVIEW_SCHEDULED",
  "CANDIDATE_HIRED",
  "NEW_BOOKING",
  "BOOKING_CONFIRMED",
  "PAYMENT_CONFIRMED",
  "INVOICE_OVERDUE",
  "SERVICE_COMPLETED",
  "MONTH_END",
  "MANUAL",
] as const

export const automationActionTypeValues = [
  "NOTIFY",
  "CREATE_EMPLOYEE_DRAFT",
  "BOOKING_INVITE_MESSAGE",
  "REQUEST_DEPOSIT",
  "PREPARE_REMINDER",
  "PROPOSE_FINAL_INVOICE",
  "PREPARE_MONTHLY_REPORT",
] as const

export const automationConditionSchema = z.object({
  field: z.string().trim().min(1).max(40),
  operator: z.enum(["equals", "not_equals", "contains", "greater_than", "less_than"]),
  value: z.string().trim().min(1).max(120),
})

export const automationActionSchema = z.object({
  type: z.enum(automationActionTypeValues),
  params: z.record(z.string(), z.string().max(600)).default({}),
  requiresConfirmation: z.boolean().default(false),
})

export const automationSaveSchema = z.object({
  organizationId: z.string().min(1),
  // Identifiant présent = mise à jour d'une automatisation existante.
  id: z.string().min(1).optional().or(z.literal("")),
  name: z.string().trim().min(3, "Le nom doit contenir au moins 3 caractères.").max(80),
  description: z.string().trim().max(300).optional().or(z.literal("")),
  trigger: z.enum(automationTriggerValues),
  conditions: z.array(automationConditionSchema).max(5, "5 conditions maximum.").default([]),
  actions: z
    .array(automationActionSchema)
    .min(1, "Ajoutez au moins une action.")
    .max(6, "6 actions maximum."),
  isActive: z.boolean().default(true),
})

export const automationToggleSchema = z.object({
  organizationId: z.string().min(1),
  automationId: z.string().min(1),
})

export const automationRunNowSchema = z.object({
  organizationId: z.string().min(1),
  automationId: z.string().min(1),
})

export const automationDecisionSchema = z.object({
  organizationId: z.string().min(1),
  logId: z.string().min(1),
  // Motif du refus (optionnel pour l'approbation).
  reason: z.string().trim().max(300).optional().or(z.literal("")),
})

// ---------------------------------------------------------------------------
// Espace Connect — profil & compte client (Étape 6)
// ---------------------------------------------------------------------------

export const connectProfileSchema = z.object({
  name: z.string().trim().min(2, "Le nom complet est requis (2 caractères minimum).").max(80),
  phone: z
    .string()
    .trim()
    .max(30, "Le téléphone ne peut pas dépasser 30 caractères.")
    .optional()
    .or(z.literal("")),
})
export type ConnectProfileInput = z.infer<typeof connectProfileSchema>

export const connectPasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Votre mot de passe actuel est requis."),
    newPassword: passwordSchema,
    confirmPassword: z.string().min(1, "Veuillez confirmer le nouveau mot de passe."),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "Les deux mots de passe ne correspondent pas.",
    path: ["confirmPassword"],
  })
export type ConnectPasswordInput = z.infer<typeof connectPasswordSchema>

export const connectSkillsSchema = z
  .array(
    z
      .string()
      .trim()
      .min(1, "Les compétences vides ne sont pas autorisées.")
      .max(40, "Chaque compétence ne peut pas dépasser 40 caractères.")
  )
  .max(30, "Vous pouvez renseigner au maximum 30 compétences.")

export const communicationPrefsSchema = z.object({
  booking: z.boolean(),
  application: z.boolean(),
})
