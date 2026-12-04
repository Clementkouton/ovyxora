import { NextResponse } from "next/server"
import { ZodError, type ZodType } from "zod"

/**
 * ===========================================================================
 * OVYXORA — Utilitaires de réponse et de validation pour les Route Handlers
 * ---------------------------------------------------------------------------
 * Réponses JSON normalisées : { ok: true, data } | { ok: false, error }.
 * ===========================================================================
 */

export function jsonOk<T>(data: T, status = 200): NextResponse {
  return NextResponse.json({ ok: true, data }, { status })
}

export function jsonError(error: string, status = 400): NextResponse {
  return NextResponse.json({ ok: false, error }, { status })
}

export interface ParsedBody<T> {
  success: true
  data: T
}

export interface FailedBody {
  success: false
  response: NextResponse
}

/** Valide le corps JSON d'une requête avec un schéma Zod (messages français). */
export async function parseJsonBody<T>(
  request: Request,
  schema: ZodType<T>
): Promise<ParsedBody<T> | FailedBody> {
  let raw: unknown
  try {
    raw = await request.json()
  } catch {
    return { success: false, response: jsonError("Corps de requête JSON invalide.", 400) }
  }
  try {
    const data = schema.parse(raw)
    return { success: true, data }
  } catch (error) {
    if (error instanceof ZodError) {
      const first = error.issues[0]
      const message = first ? `${first.path.join(".") || "champ"} : ${first.message}` : "Données invalides."
      return { success: false, response: jsonError(message, 422) }
    }
    return { success: false, response: jsonError("Validation des données impossible.", 422) }
  }
}

/** Traduit une erreur Prisma connue en message utilisateur explicite (français). */
export function prismaErrorMessage(error: unknown, fallback: string): string {
  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof (error as { code?: unknown }).code === "string"
  ) {
    const code = (error as { code: string }).code
    if (code === "P2002") return "Cette valeur existe déjà : un enregistrement unique est en conflit."
    if (code === "P2025") return "L'enregistrement demandé est introuvable."
  }
  return fallback
}
