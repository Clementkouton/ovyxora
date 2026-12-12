/**
 * ===========================================================================
 * OVYXORA — Moteur d'intelligence artificielle embarqué
 * ---------------------------------------------------------------------------
 * Moteur déterministe (règles, dictionnaires pondérés, templates) qui alimente
 * sans dépendance externe :
 *   - le scoring IA des CV (Talent AI) ;
 *   - la génération de fiches de poste ;
 *   - les relances financières personnalisées (CashFlow AI) ;
 *   - les réponses du copilote OVYXORA AI.
 *
 * Conçu pour être remplacé progressivement par un appel LLM distant : chaque
 * fonction reste pure, typée et testable, l'interface publique ne change pas.
 * ===========================================================================
 */

// ---------------------------------------------------------------------------
// Dictionnaire de compétences (fr / en, variantes acceptées)
// ---------------------------------------------------------------------------

const SKILL_DICTIONARY: Record<string, string[]> = {
  // Développement & IT
  JavaScript: ["javascript", "js", "ecmascript"],
  TypeScript: ["typescript", "ts"],
  React: ["react", "reactjs", "react.js"],
  "Next.js": ["next.js", "nextjs", "next js"],
  "Vue.js": ["vue", "vuejs", "vue.js"],
  "Node.js": ["node", "nodejs", "node.js"],
  Python: ["python", "py"],
  Java: ["java"],
  PHP: ["php", "laravel", "symfony"],
  SQL: ["sql", "postgresql", "mysql", "mariadb", "sqlite"],
  "NoSQL": ["mongodb", "redis", "nosql", "dynamodb"],
  DevOps: ["devops", "ci/cd", "jenkins", "github actions", "gitlab ci"],
  Docker: ["docker", "containerisation", "containers"],
  Kubernetes: ["kubernetes", "k8s"],
  Cloud: ["aws", "azure", "gcp", "cloud"],
  "Réseaux": ["réseaux", "reseau", "network", "tcp/ip", "vpn"],
  "Cybersécurité": ["cybersécurité", "cybersecurite", "sécurité informatique", "security", "pentest", "firewall"],
  "Data Science": ["data science", "machine learning", "ml", "ia", "intelligence artificielle", "deep learning"],
  "Analyse de données": ["analyse de données", "data analysis", "power bi", "tableau", "excel avancé", "reporting"],
  // Gestion & business
  "Gestion de projet": ["gestion de projet", "project management", "pmp", "scrum", "agile", "kanban"],
  Marketing: ["marketing", "growth", "seo", "sea", "content marketing", "community management"],
  Vente: ["vente", "sales", "négociation", "prospection", "crm", "closing"],
  "Service client": ["service client", "relation client", "support client", "satisfaction client"],
  Comptabilité: ["comptabilité", "comptable", "sage", "pcg", "liasse", "balance", "écritures comptables"],
  Finance: ["finance", "trésorerie", "cash-flow", "budget", "contrôle de gestion", "financier"],
  RH: ["rh", "ressources humaines", "recrutement", "talent", "paie", "onboarding"],
  "Gestion administrative": ["administration", "gestion administrative", "secrétariat", "dossiers"],
  Logistique: ["logistique", "supply chain", "stock", "approvisionnement", "inventaire"],
  // Santé & services
  Soin: ["soin", "soins", "infirmier", "infirmière", "nursing", "auxiliaire"],
  "Relation patient": ["patient", "patients", "accueil patient", "accompagnement"],
  Éducation: ["éducation", "enseignement", "pédagogie", "formation", "tutorat"],
  Juridique: ["juridique", "droit", "contrats", "légal", "conformité", "rgpd"],
  Design: ["design", "ui", "ux", "figma", "graphisme", "maquette"],
  Communication: ["communication", "relation publique", "rédaction", "veille"],
  // Langues
  Français: ["français", "francais"],
  Anglais: ["anglais", "english"],
}

/** Sigles et expressions de diplômes recherchés dans les CV. */
const EDUCATION_PATTERNS = [
  "doctorat", "phd", "mba", "master", "ingénieur", "ingenieur", "licence", "bachelor",
  "bts", "dut", "dut", "bac +5", "bac+5", "bac +3", "bac+3", "bac +2", "bac+2", "bac",
  "cap", "certification", "certifié", "certifie",
]

/** Motifs d'expérience professionnelle. */
const EXPERIENCE_PATTERNS = [/\b(\d{1,2})\s*(ans?|années?|annees?|years?)\b/i, /\b\d{4}\s*[-–—à]\s*(\d{4}|aujourd'hui|present|présent)\b/i, /stage|alternance|apprenti/i, /freelance|consultant|indépendant/i]

export interface CvAnalysisInput {
  cvText: string
  coverLetter?: string | null
  candidateSkills?: string[]
  jobOffer: { title: string; description?: string | null; requirements?: string | null }
}

export interface CvAnalysis {
  score: number
  skills: string[]
  strengths: string[]
  weaknesses: string[]
  summary: string
}

function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
}

/** Extrait les compétences reconnues depuis un texte libre. */
export function extractSkillsFromText(text: string): string[] {
  const haystack = normalizeText(text)
  const found: string[] = []
  for (const [skill, variants] of Object.entries(SKILL_DICTIONARY)) {
    if (variants.some((variant) => haystack.includes(normalizeText(variant)))) {
      found.push(skill)
    }
  }
  return found
}

/** Mots-clés dominants d'une offre d'emploi (titre + description + prérequis). */
function jobKeywords(offer: CvAnalysisInput["jobOffer"]): string[] {
  const fromTitle = extractSkillsFromText(offer.title)
  const fromBody = extractSkillsFromText(`${offer.description ?? ""} ${offer.requirements ?? ""}`)
  return Array.from(new Set([...fromTitle, ...fromBody]))
}

/**
 * Analyse et scoring IA d'un CV (0 à 100) avec points forts, points de
 * vigilance et résumé exécutif.
 */
export function analyzeCv(input: CvAnalysisInput): CvAnalysis {
  const cvText = input.cvText ?? ""
  const haystack = normalizeText(`${cvText} ${input.coverLetter ?? ""} ${input.candidateSkills?.join(" ") ?? ""}`)
  const offerSkills = jobKeywords(input.jobOffer)
  const candidateSkills = Array.from(
    new Set([...(input.candidateSkills ?? []), ...extractSkillsFromText(cvText)])
  )

  // 1. Correspondance compétences / offre (55 pts)
  const matchedSkills = offerSkills.filter((skill) => candidateSkills.includes(skill))
  const skillScore = offerSkills.length === 0
    ? Math.min(30, Math.round(candidateSkills.length * 4))
    : Math.round((matchedSkills.length / offerSkills.length) * 55)

  // 2. Expérience professionnelle (15 pts)
  const yearsMatch = haystack.match(/\b(\d{1,2})\s*(ans|annees|years)\b/)
  const hasExperiencePattern = EXPERIENCE_PATTERNS.some((pattern) => pattern.test(haystack))
  let experienceScore = 0
  if (yearsMatch) {
    const years = Number.parseInt(yearsMatch[1] ?? "0", 10)
    experienceScore = Math.min(15, 5 + years * 2)
  } else if (hasExperiencePattern) {
    experienceScore = 8
  }

  // 3. Formation (10 pts)
  const educationScore = EDUCATION_PATTERNS.some((pattern) => haystack.includes(pattern)) ? 10 : 4

  // 4. Lettre de motivation / richesse du dossier (10 pts)
  const letterLength = (input.coverLetter ?? "").trim().length
  const letterScore = letterLength > 400 ? 10 : letterLength > 120 ? 7 : letterLength > 0 ? 4 : 0

  // 5. Complétude du profil (10 pts)
  const completenessScore =
    (/[\w.+-]+@[\w-]+\.[\w.]+/.test(cvText) ? 4 : input.candidateSkills?.length ? 4 : 0) +
    (/(\+?\d[\d\s().-]{7,})/.test(cvText) ? 3 : 0) +
    (cvText.length > 800 ? 3 : cvText.length > 300 ? 2 : 0)

  const rawScore = skillScore + experienceScore + educationScore + letterScore + completenessScore
  const score = Math.max(5, Math.min(100, rawScore))

  // Points forts (3)
  const strengths: string[] = []
  if (matchedSkills.length > 0) {
    strengths.push(`Compétences alignées avec l'offre : ${matchedSkills.slice(0, 4).join(", ")}.`)
  }
  if (candidateSkills.length >= 5) {
    strengths.push(`Profil polyvalent avec ${candidateSkills.length} compétences identifiées.`)
  }
  if (yearsMatch) {
    strengths.push(`Expérience professionnelle revendiquée : ${yearsMatch[0].trim()}.`)
  } else if (hasExperiencePattern) {
    strengths.push("Des expériences pratiques (stages, missions, freelance) sont mentionnées.")
  }
  if (educationScore >= 10) {
    strengths.push("Formation solide : diplôme ou certification détecté.")
  }
  if (letterScore >= 7) {
    strengths.push("Lettre de motivation détaillée et personnalisée.")
  }
  while (strengths.length < 3) {
    strengths.push(
      strengths.length === 1
        ? "Dossier lisible : le CV expose un parcours structuré."
        : strengths.length === 2
          ? "Candidature complète, prête pour une première évaluation humaine."
          : "Profil exploitable pour un vivier de talents interne."
    )
  }

  // Points de vigilance (2)
  const weaknesses: string[] = []
  if (offerSkills.length > 0) {
    const missing = offerSkills.filter((skill) => !candidateSkills.includes(skill))
    if (missing.length > 0) {
      weaknesses.push(`Compétences attendues non détectées : ${missing.slice(0, 3).join(", ")}.`)
    }
  }
  if (!yearsMatch && !hasExperiencePattern) {
    weaknesses.push("Aucune durée d'expérience professionnelle clairement identifiée.")
  }
  if (educationScore < 10) {
    weaknesses.push("Diplôme ou certification non clairement renseigné.")
  }
  if (letterScore <= 4) {
    weaknesses.push("Lettre de motivation absente ou trop succincte.")
  }
  if (completenessScore <= 5) {
    weaknesses.push("Profil incomplet : coordonnées ou détails de parcours à vérifier.")
  }
  while (weaknesses.length < 2) {
    weaknesses.push(
      weaknesses.length === 0
        ? "Vérifier les prétentions salariales et la disponibilité lors de l'entretien."
        : "Contrôler les références et la véracité des périodes d'emploi."
    )
  }

  const summary = `Le moteur Talent AI attribue un score de ${score}/100 à cette candidature pour le poste « ${input.jobOffer.title} ». ${
    matchedSkills.length > 0
      ? `${matchedSkills.length} compétence(s) correspondent directement aux besoins du poste.`
      : "Aucune correspondance directe n'a été détectée avec les mots-clés de l'offre."
  } ${experienceScore >= 10 ? "L'expérience professionnelle est un point d'appui." : "L'expérience reste à approfondir en entretien."} Recommandation : ${
    score >= 75
      ? "candidature prioritaire — planifier un entretien sans délai."
      : score >= 50
        ? "candidature pertinente — présélection téléphonique recommandée."
        : "candidature à garder en réserve — utile pour un vivier ou un autre poste."
  }`

  return { score, skills: candidateSkills, strengths, weaknesses, summary }
}

// ---------------------------------------------------------------------------
// Génération de fiche de poste (Talent AI)
// ---------------------------------------------------------------------------

export interface JobOfferDraft {
  description: string
  requirements: string
}

export function generateJobOfferDraft(input: {
  title: string
  keywords?: string | null
  contractType: string
}): JobOfferDraft {
  const title = input.title.trim()
  const keywords = (input.keywords ?? "")
    .split(/[,;\n]/)
    .map((keyword) => keyword.trim())
    .filter((keyword) => keyword.length > 0)
  const relatedSkills = extractSkillsFromText(`${title} ${keywords.join(" ")}`)

  const missionBase = relatedSkills.length
    ? `Vous travaillez au quotidien avec des outils et méthodes liés à ${relatedSkills.slice(0, 4).join(", ")}.`
    : "Vous intervenez sur des missions variées en lien avec votre domaine d'expertise."

  const description = [
    `À propos du poste — ${title}`,
    `OVYXORA accompagne le recrutement d'un(e) ${title} (${input.contractType}) appelé(e) à contribuer directement aux objectifs de la structure. Le ou la titulaire du poste rejoint une équipe exigeante et bienveillante, avec des responsabilités concrètes dès les premières semaines.`,
    "",
    "Missions principales :",
    `1. Porter les activités principales du poste : ${title.toLowerCase()} au service des objectifs opérationnels de l'organisation.`,
    "2. Assurer le suivi qualité des livrables et rendre compte régulièrement au responsable hiérarchique.",
    "3. Collaborer avec les équipes transverses (opérations, administration, direction) pour fluidifier les processus.",
    "4. Proposer des améliorations continues et documenter les bonnes pratiques.",
    `5. ${missionBase}`,
    keywords.length > 0
      ? `6. Exploiter au quotidien : ${keywords.slice(0, 8).join(", ")}.`
      : "6. Développer une expertise approfondie sur le périmètre confié.",
    "",
    "Environnement de travail :",
    "Poste basé au siège de la structure avec des modalités hybrides possibles selon les périodes. L'intégration est accompagnée par un référent dédié et un plan de montée en compétences sur les 90 premiers jours.",
  ].join("\n")

  const requirements = [
    "Profil recherché :",
    "1. Formation en lien avec le domaine du poste (bac +2 minimum ou équivalent expérience).",
    relatedSkills.length
      ? `2. Maîtrise opérationnelle de : ${relatedSkills.slice(0, 5).join(", ")}.`
      : "2. Maîtrise des outils informatiques usuels et d'une spécialisation métier.",
    `3. ${keywords.length ? `Compétences complémentaires appréciées : ${keywords.slice(0, 5).join(", ")}.` : "Rigueur, autonomie et sens de l'organisation."}`,
    "4. Excellentes aptitudes relationnelles et rédactionnelles en français ; l'anglais technique est un plus.",
    `5. ${input.contractType === "Stage" ? "Conformément à la réglementation, convention de stage obligatoire." : "Expérience significative sur un poste similaire appréciée (2 à 5 ans)."}`,
    "",
    "Qualités personnelles : fiabilité, curiosité, esprit d'équipe et orientation résultats.",
  ].join("\n")

  return { description, requirements }
}

// ---------------------------------------------------------------------------
// Relance de facture impayée (CashFlow AI)
// ---------------------------------------------------------------------------

export interface InvoiceReminderDraft {
  subject: string
  body: string
}

export function generateInvoiceReminder(input: {
  orgName: string
  customerName: string
  invoiceNumber: string
  amountLabel: string
  dueDateLabel: string
  daysLate: number
  tone: "courtois" | "ferme"
}): InvoiceReminderDraft {
  const { orgName, customerName, invoiceNumber, amountLabel, dueDateLabel, daysLate, tone } = input

  if (tone === "ferme") {
    return {
      subject: `Relance ferme — Facture ${invoiceNumber} échue depuis ${daysLate} jour(s)`,
      body: [
        `Bonjour ${customerName},`,
        "",
        `Malgré une première relance, la facture ${invoiceNumber} d'un montant de ${amountLabel}, échue le ${dueDateLabel}, demeure impayée à ce jour (${daysLate} jour(s) de retard).`,
        "",
        "Nous vous demandons de procéder au règlement dans les 5 jours ouvrés suivant la réception du présent message. À défaut, nous devrons appliquer les conditions prévues au contrat (pénalités de retard et suspension éventuelle des prestations).",
        "",
        "Si un règlement a été effectué entre-temps, merci de nous transmettre le justificatif afin que nous mettions à jour nos enregistrements.",
        "",
        "Nous restons disponibles pour toute question relative à cette facture.",
        "",
        "Cordialement,",
        `L'équipe ${orgName}`,
      ].join("\n"),
    }
  }

  return {
    subject: `Rappel amiable — Facture ${invoiceNumber} (${amountLabel})`,
    body: [
      `Bonjour ${customerName},`,
      "",
      `Nous espérons que vous vous portez bien. Nous vous rappelons avec bienveillance que la facture ${invoiceNumber} d'un montant de ${amountLabel}, émise par ${orgName}, était prévue pour échéance le ${dueDateLabel} et demeure en attente de règlement (${daysLate} jour(s)).`,
      "",
      "Si le règlement a déjà été effectué, ignorez ce message et acceptez nos remerciements. Dans le cas contraire, nous vous saurions gré de procéder au paiement à votre convenance dans les prochains jours.",
      "",
      "Une question sur la facture, un besoin d'échéancier ? Répondez simplement à cet e-mail : nous trouverons ensemble une solution adaptée.",
      "",
      "Avec nos remerciements,",
      `L'équipe ${orgName}`,
    ].join("\n"),
  }
}

// ---------------------------------------------------------------------------
// Copilote OVYXORA AI — détection d'intention & réponses guidées
// ---------------------------------------------------------------------------

export type CopilotIntent =
  | "GREETING"
  | "BILAN"
  | "PRIORITES"
  | "AGENDA"
  | "FINANCE"
  | "TALENT"
  | "TEAM"
  | "ORG"
  | "HELP"
  | "UNKNOWN"

const INTENT_KEYWORDS: Array<{ intent: CopilotIntent; keywords: string[] }> = [
  // Bilan et priorités (8.1) : placés en tête pour prévaloir sur AGENDA/FINANCE
  // dont les mots-clés génériques (« semaine », « chiffre ») les recouvrent.
  {
    intent: "BILAN",
    keywords: [
      "bilan",
      "bilan complet",
      "performance",
      "rapport de performance",
      "vue d'ensemble",
      "synthèse",
      "synthese",
      "état des lieux",
      "etat des lieux",
    ],
  },
  {
    intent: "PRIORITES",
    keywords: ["priorités", "priorites", "priorité", "priorite", "quoi faire", "sur quoi me concentrer"],
  },
  { intent: "AGENDA", keywords: ["rendez-vous", "rdv", "agenda", "planning", "réservation", "reservation", "créneau", "creneau", "aujourd'hui", "demain", "semaine"] },
  { intent: "FINANCE", keywords: ["facture", "factures", "trésorerie", "tresorerie", "paiement", "encaissement", "dépense", "depense", "chiffre d'affaires", "chiffre", "impayé", "impaye", "retard", "cash", "devis", "client"] },
  { intent: "TALENT", keywords: ["candidat", "candidats", "candidature", "recrutement", "cv", "offre", "poste", "entretien", "talent"] },
  { intent: "TEAM", keywords: ["équipe", "equipe", "collaborateur", "membre", "rôle", "role", "invitation", "permissions"] },
  { intent: "ORG", keywords: ["organisation", "entreprise", "modules", "abonnement", "paramètres", "parametres", "profil", "plan"] },
  { intent: "HELP", keywords: ["aide", "help", "que peux-tu", "comment ça marche", "capacités"] },
]

export function detectCopilotIntent(message: string): CopilotIntent {
  const haystack = normalizeText(message)
  for (const entry of INTENT_KEYWORDS) {
    if (entry.keywords.some((keyword) => haystack.includes(normalizeText(keyword)))) {
      return entry.intent
    }
  }
  if (/^(bonjour|salut|bonsoir|hello|coucou|salutations)\b/.test(haystack)) {
    return "GREETING"
  }
  return "UNKNOWN"
}

export const COPILOT_QUICK_PROMPTS: Record<string, string[]> = {
  OWNER: [
    "Quels sont mes encaissements et impayés du moment ?",
    "Combien de rendez-vous sont prévus cette semaine ?",
    "Où en sont mes recrutements en cours ?",
    "Quels modules sont actifs dans mon organisation ?",
    "Fais-moi un bilan complet de mon entreprise.",
    "Quelles sont mes priorités cette semaine ?",
  ],
  ADMIN: [
    "Donne-moi l'état des factures en attente de paiement.",
    "Combien de candidatures sont en entretien ?",
    "Quels membres ont rejoint l'équipe ce mois-ci ?",
  ],
  HR_MANAGER: [
    "Quelles offres d'emploi sont publiées ?",
    "Montre-moi les candidatures les mieux notées par l'IA.",
    "Combien d'entretiens sont programmés ?",
  ],
  FINANCE_MANAGER: [
    "Quelles factures sont en retard de paiement ?",
    "Quelle est ma trésorerie prévisionnelle à 30 jours ?",
    "Quelles dépenses ont été enregistrées récemment ?",
  ],
  ACCOUNTANT: [
    "Liste les factures payées ce mois-ci.",
    "Quelles dépenses par catégorie ce trimestre ?",
  ],
  SALES: [
    "Combien de prospects et clients avons-nous ?",
    "Quels devis attendent une réponse ?",
  ],
  PLANNING_MANAGER: [
    "Quels rendez-vous sont prévus aujourd'hui ?",
    "Quelles réservations attendent une confirmation ?",
  ],
  STAFF: [
    "Quels sont mes rendez-vous à venir ?",
    "Quelles prestations me sont assignées ?",
  ],
}
