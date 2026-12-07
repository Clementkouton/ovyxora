import { NextResponse, type NextRequest } from "next/server"
import { z } from "zod"
import { prisma } from "@/lib/prisma"
import { authorizeRequest } from "@/lib/security/rbac"
import { RATE_LIMITS, buildRateLimitKey, checkRateLimit } from "@/lib/security/rate-limit"
import { getClientIp, AUDIT_ACTIONS, logAudit } from "@/lib/security/audit"
import { groqChat, groqChatJson, isGroqConfigured, GROQ_MODELS, GroqError } from "@/lib/ai/groq"
import { analyzeCv, generateJobOfferDraft } from "@/lib/ai/engine"

/**
 * ===========================================================================
 * OVYXORA — Service Talent AI sur Groq (/api/ai/talent)
 * ---------------------------------------------------------------------------
 * 1. JOB_OFFER  : génération d'une fiche de poste complète (description +
 *    prérequis) à partir d'un intitulé, d'un type de contrat et de mots-clés.
 * 2. CV_ANALYSIS: analyse et scoring JSON d'un CV sur 100 (aiScore,
 *    aiStrengths, aiWeaknesses, aiSummary) face à une offre.
 *
 * RBAC : membre actif, module TALENT_AI activé, permission hr_write
 * (RH / Admin / Owner). Rate limit 30 appels / 5 min par utilisateur.
 *
 * Dégradation gracieuse : sans GROQ_API_KEY, le moteur déterministe embarqué
 * (src/lib/ai/engine.ts) prend le relais — le service ne tombe jamais en
 * panne, il perd simplement la qualité rédactionnelle du LLM.
 * ===========================================================================
 */

export const runtime = "nodejs"

const talentAiSchema = z.discriminatedUnion("operation", [
  z.object({
    operation: z.literal("JOB_OFFER"),
    organizationId: z.string().min(1),
    title: z.string().trim().min(3, "Indiquez l'intitulé du poste.").max(120),
    keywords: z.string().trim().max(300).optional().or(z.literal("")),
    contractType: z.enum(["CDI", "CDD", "Stage", "Freelance"]).default("CDI"),
    companyContext: z.string().trim().max(400).optional().or(z.literal("")),
  }),
  z.object({
    operation: z.literal("CV_ANALYSIS"),
    organizationId: z.string().min(1),
    jobOfferId: z.string().min(1, "Sélectionnez l'offre d'emploi concernée."),
    applicationId: z.string().min(1),
  }),
])

// ---------------------------------------------------------------- Job offer

function jobOfferPrompt(input: {
  title: string
  keywords: string
  contractType: string
  companyContext: string
}): { system: string; user: string } {
  return {
    system: [
      "Tu es l'expert recrutement d'OVYXORA, suite SaaS pour PME africaines et internationales.",
      "Rédige des fiches de poste professionnelles, inclusives et concrètes, en français.",
      "Structure : une accroche, « Missions principales » (4 à 6 puces numérotées),",
      "« Profil recherché » (diplômes, compétences, qualités), et une note « Notre offre ».",
      "Jamais de promesse salariale chiffrée. Pas de markdown : texte brut avec retours à la ligne.",
    ].join(" "),
    user: [
      `Poste : ${input.title}`,
      `Type de contrat : ${input.contractType}`,
      input.keywords ? `Mots-clés / compétences visées : ${input.keywords}` : "",
      input.companyContext ? `Contexte entreprise : ${input.companyContext}` : "",
    ]
      .filter(Boolean)
      .join("\n"),
  }
}

interface CvAnalysisJson {
  aiScore: number
  aiStrengths: string[]
  aiWeaknesses: string[]
  aiSummary: string
}

async function analyzeCvWithGroq(input: {
  cvText: string
  coverLetter: string
  jobTitle: string
  jobDescription: string
  jobRequirements: string
}): Promise<CvAnalysisJson> {
  const result = await groqChatJson<CvAnalysisJson>(
    [
      {
        role: "system",
        content: [
          "Tu es le moteur Talent AI d'OVYXORA : recruteur senior exigeant et bienveillant.",
          "Analyse le CV fourni (texte extrait du PDF) face à l'offre et répond STRICTEMENT en JSON :",
          '{"aiScore": <0-100>, "aiStrengths": [<3 forces concrètes>], "aiWeaknesses": [<2 points de vigilance>], "aiSummary": "<résumé exécutif de 2 phrases + recommandation>"}',
          "Barème : adéquation compétences/offre (55 pts), expérience (15), formation (10),",
          "richesse du dossier (10), complétude du profil (10). Sois cohérent : le score",
          "doit refléter les forces et faiblesses listées. Réponds en français.",
        ].join(" "),
      },
      {
        role: "user",
        content: [
          `OFFRE — ${input.jobTitle}`,
          input.jobDescription.slice(0, 1500),
          input.jobRequirements ? `Prérequis : ${input.jobRequirements.slice(0, 800)}` : "",
          "",
          "CV DU CANDIDAT :",
          input.cvText.slice(0, 9000),
          input.coverLetter ? `\nLETTRE DE MOTIVATION : ${input.coverLetter.slice(0, 1500)}` : "",
        ]
          .filter(Boolean)
          .join("\n"),
      },
    ],
    { model: GROQ_MODELS.primary, temperature: 0.2, maxTokens: 900 }
  )

  return {
    aiScore: Math.max(0, Math.min(100, Math.round(Number(result.aiScore) || 0))),
    aiStrengths: Array.isArray(result.aiStrengths) ? result.aiStrengths.map(String).slice(0, 4) : [],
    aiWeaknesses: Array.isArray(result.aiWeaknesses) ? result.aiWeaknesses.map(String).slice(0, 3) : [],
    aiSummary: typeof result.aiSummary === "string" ? result.aiSummary.slice(0, 1200) : "",
  }
}

export async function POST(request: NextRequest) {
  const rate = checkRateLimit(buildRateLimitKey("ai-talent", [getClientIp(request)]), RATE_LIMITS.AI_CALLS)
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Trop de demandes IA. Réessayez dans quelques minutes." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds ?? 60) } }
    )
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: "Corps de requête JSON invalide." }, { status: 400 })
  }
  const parsed = talentAiSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Requête Talent AI invalide." },
      { status: 400 }
    )
  }
  const input = parsed.data

  // RBAC : module TALENT_AI + permission hr_write.
  const auth = await authorizeRequest(request, {
    orgId: input.organizationId,
    permission: "hr_write",
    module: "TALENT_AI",
  })
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  // ------------------------------------------------------------ JOB_OFFER
  if (input.operation === "JOB_OFFER") {
    try {
      if (isGroqConfigured()) {
        const prompt = jobOfferPrompt({
          title: input.title,
          keywords: input.keywords ?? "",
          contractType: input.contractType,
          companyContext: input.companyContext ?? "",
        })
        const completion = await groqChat(
          [
            { role: "system", content: prompt.system },
            { role: "user", content: prompt.user },
          ],
          { model: GROQ_MODELS.primary, temperature: 0.5, maxTokens: 1600 }
        )

        // Sépare description et prérequis sur le marqueur « Profil recherché ».
        const marker = completion.search(/profil recherché/i)
        const description = marker > 80 ? completion.slice(0, marker).trim() : completion.trim()
        const requirements = marker > 80 ? completion.slice(marker).trim() : ""

        await logAudit({
          organizationId: auth.organization.id,
          userId: auth.user.id,
          action: AUDIT_ACTIONS.AI_JOB_GENERATED,
          entityType: "JobOfferDraft",
          details: { title: input.title, engine: "groq", model: GROQ_MODELS.primary },
          ipAddress: getClientIp(request),
        })

        return NextResponse.json({ ok: true, description, requirements, engine: "groq" })
      }

      // Dégradation : moteur déterministe embarqué.
      const draft = generateJobOfferDraft({
        title: input.title,
        keywords: input.keywords ?? null,
        contractType: input.contractType,
      })
      return NextResponse.json({ ok: true, ...draft, engine: "builtin" })
    } catch (error) {
      const draft = generateJobOfferDraft({
        title: input.title,
        keywords: input.keywords ?? null,
        contractType: input.contractType,
      })
      console.error("[OVYXORA TALENT AI] Repli sur moteur embarqué :", error instanceof GroqError ? error.code : error)
      return NextResponse.json({ ok: true, ...draft, engine: "builtin-fallback" })
    }
  }

  // ---------------------------------------------------------- CV_ANALYSIS
  const application = await prisma.application.findFirst({
    where: { id: input.applicationId, organizationId: auth.organization.id },
    include: {
      jobOffer: { select: { title: true, description: true, requirements: true } },
      candidate: { select: { name: true, skills: true } },
    },
  })
  if (!application) {
    return NextResponse.json({ error: "Candidature introuvable dans votre organisation." }, { status: 404 })
  }

  // Lettre de motivation (champ base) — le texte du CV vient du PDF extrait.
  const coverLetter = application.coverLetter ?? ""

  // Le CV complet est lu depuis le fichier PDF stocké localement si disponible.
  let extractedCv = ""
  if (application.cvUrl) {
    try {
      const [{ extractTextFromPdf }, { resolveUploadPath }, { readFile }] = await Promise.all([
        import("@/lib/ai/pdf-text"),
        import("@/lib/storage"),
        import("node:fs/promises"),
      ])
      // Format attendu du champ cvUrl : "/files/cv/<fichier>" (voir src/lib/storage.ts).
      const fileName = application.cvUrl.split("/").pop() ?? ""
      if (fileName) {
        const buffer = await readFile(resolveUploadPath("cv", fileName))
        extractedCv = await extractTextFromPdf(buffer)
      }
    } catch {
      extractedCv = ""
    }
  }

  const candidateSkills = (() => {
    try {
      const parsedSkills = JSON.parse(application.candidate.skills || "[]")
      return Array.isArray(parsedSkills) ? parsedSkills.map(String) : []
    } catch {
      return []
    }
  })()

  const builtin = analyzeCv({
    cvText: extractedCv,
    coverLetter,
    candidateSkills,
    jobOffer: application.jobOffer,
  })

  try {
    if (isGroqConfigured() && extractedCv.length > 40) {
      const analysis = await analyzeCvWithGroq({
        cvText: extractedCv,
        coverLetter,
        jobTitle: application.jobOffer.title,
        jobDescription: application.jobOffer.description ?? "",
        jobRequirements: application.jobOffer.requirements ?? "",
      })

      const updated = await prisma.application.update({
        where: { id: application.id },
        data: {
          aiScore: analysis.aiScore,
          aiStrengths: JSON.stringify(analysis.aiStrengths),
          aiWeaknesses: JSON.stringify(analysis.aiWeaknesses),
          aiSummary: analysis.aiSummary,
        },
      })

      await logAudit({
        organizationId: auth.organization.id,
        userId: auth.user.id,
        action: AUDIT_ACTIONS.APPLICATION_ANALYZED,
        entityType: "Application",
        entityId: application.id,
        details: { score: analysis.aiScore, engine: "groq" },
        ipAddress: getClientIp(request),
      })

      return NextResponse.json({
        ok: true,
        engine: "groq",
        aiScore: updated.aiScore,
        aiStrengths: analysis.aiStrengths,
        aiWeaknesses: analysis.aiWeaknesses,
        aiSummary: updated.aiSummary,
      })
    }

    // Moteur embarqué : persistance identique.
    const updated = await prisma.application.update({
      where: { id: application.id },
      data: {
        aiScore: builtin.score,
        aiStrengths: JSON.stringify(builtin.strengths),
        aiWeaknesses: JSON.stringify(builtin.weaknesses),
        aiSummary: builtin.summary,
      },
    })

    await logAudit({
      organizationId: auth.organization.id,
      userId: auth.user.id,
      action: AUDIT_ACTIONS.APPLICATION_ANALYZED,
      entityType: "Application",
      entityId: application.id,
      details: { score: builtin.score, engine: "builtin" },
      ipAddress: getClientIp(request),
    })

    return NextResponse.json({
      ok: true,
      engine: "builtin",
      aiScore: updated.aiScore,
      aiStrengths: builtin.strengths,
      aiWeaknesses: builtin.weaknesses,
      aiSummary: updated.aiSummary,
    })
  } catch (error) {
    console.error("[OVYXORA TALENT AI] Échec d'analyse CV :", error)
    return NextResponse.json(
      { error: "L'analyse du CV a échoué côté IA. Réessayez dans quelques instants." },
      { status: 502 }
    )
  }
}
