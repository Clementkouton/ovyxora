"use server"

import { createTransport } from "nodemailer"
import { headers } from "next/headers"
import { z } from "zod"
import {
  checkRateLimit,
  buildRateLimitKey,
  type RateLimitConfig,
} from "@/lib/security/rate-limit"
import {
  CONTACT_SUBJECT_LABELS,
  type ContactActionState,
  type ContactFieldErrors,
  type ContactSubject,
} from "./contact-types"
import { normalizeGmailCredential } from "@/lib/mail"

/**
 * ===========================================================================
 * OVYXORA — Action de contact public (Nodemailer via Gmail SMTP)
 * ---------------------------------------------------------------------------
 * - Validation stricte Zod de 100 % des entrées ;
 * - protection anti-spam à 3 niveaux : honeypot (« website »), piège
 *   temporel (≥ 2,5 s de remplissage) et limite de 5 envois / 15 min / IP ;
 * - e-mail HTML complet de notification envoyé à l'équipe (GMAIL_USER) avec
 *   reply-to visiteur ;
 * - accusé de réception HTML automatique envoyé au visiteur ;
 * - mode dégradé : sans GMAIL_USER / GMAIL_APP_PASSWORD, la demande est
 *   journalisée côté serveur au lieu d'être envoyée — aucune demande n'est
 *   perdue silencieusement (même philosophie que lib/mail.ts).
 * ===========================================================================
 */

const CONTACT_RATE_LIMIT: RateLimitConfig = {
  limit: 5,
  windowMs: 15 * 60 * 1000,
}

/** Durée minimale de remplissage (ms) sous laquelle une soumission est jugée automatique. */
const MIN_FILL_DURATION_MS = 2500

const contactSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Le nom complet est requis (2 caractères minimum).")
    .max(80, "Le nom ne peut pas dépasser 80 caractères."),
  email: z.string().trim().toLowerCase().email("Adresse e-mail professionnelle invalide."),
  company: z
    .string()
    .trim()
    .min(2, "Le nom de l'entreprise ou de l'agence est requis.")
    .max(100, "Le nom d'entreprise ne peut pas dépasser 100 caractères."),
  subject: z.enum(["demo", "support", "partenariat", "devis", "autre"], {
    message: "Merci de sélectionner un objet de demande.",
  }),
  message: z
    .string()
    .trim()
    .min(20, "Décrivez votre demande en 20 caractères minimum.")
    .max(2000, "Le message ne peut pas dépasser 2 000 caractères."),
  // Champ piège à robots : doit rester vide.
  website: z.string().max(0).optional().or(z.literal("")),
  // Horodatage du début de remplissage (piège temporel).
  startedAt: z.coerce.number().int().positive().optional(),
})

/** Échappe les données interpolées dans les gabarits HTML. */
function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
}

const BRAND = {
  navy: "#172554",
  amber: "#F59E0B",
  background: "#F8FAFC",
  border: "#E2E8F0",
  text: "#0F172A",
  textSoft: "#475569",
} as const

/** Gabarit HTML partagé des deux e-mails (notification + accusé). */
function buildEmailShell(options: {
  titre: string
  intro: string
  corps: string
  pied: string
}): string {
  const { titre, intro, corps, pied } = options
  return `<!DOCTYPE html>
<html lang="fr">
  <body style="margin:0;padding:0;background-color:${BRAND.background};font-family:Arial,Helvetica,sans-serif;color:${BRAND.text};">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#FFFFFF;border:1px solid ${BRAND.border};border-radius:16px;overflow:hidden;">
            <tr>
              <td style="background-color:${BRAND.navy};padding:24px 28px;">
                <p style="margin:0;font-size:18px;font-weight:bold;color:#FFFFFF;">OVYXORA</p>
                <p style="margin:6px 0 0;font-size:13px;color:${BRAND.amber};font-weight:bold;">${titre}</p>
              </td>
            </tr>
            <tr>
              <td style="padding:28px;">
                <p style="margin:0 0 16px;font-size:14px;line-height:1.7;color:${BRAND.textSoft};">${intro}</p>
                ${corps}
              </td>
            </tr>
            <tr>
              <td style="background-color:${BRAND.background};padding:16px 28px;border-top:1px solid ${BRAND.border};">
                <p style="margin:0;font-size:11px;line-height:1.6;color:${BRAND.textSoft};">${pied}</p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`
}

/** Ligne « libellé : valeur » du tableau de notification. */
function fieldRow(label: string, value: string): string {
  return `<tr>
    <td style="padding:8px 0;font-size:13px;color:${BRAND.textSoft};width:160px;">${label}</td>
    <td style="padding:8px 0;font-size:13px;color:${BRAND.text};font-weight:bold;">${value}</td>
  </tr>`
}

export async function sendContactMessageAction(
  _prevState: ContactActionState,
  formData: FormData
): Promise<ContactActionState> {
  // 1. Protection anti-spam — honeypot : les robots remplissent le champ
  //    caché « website ». On feinte le succès sans rien envoyer.
  const honeypot = String(formData.get("website") ?? "")
  if (honeypot.trim().length > 0) {
    return {
      status: "success",
      message: "Votre message a bien été envoyé. Notre équipe vous répondra sous 24 h ouvrées.",
    }
  }

  // 2. Piège temporel : une soumission en moins de 2,5 s est automatique.
  const startedAt = Number(formData.get("startedAt") ?? 0)
  if (startedAt > 0 && Date.now() - startedAt < MIN_FILL_DURATION_MS) {
    return {
      status: "success",
      message: "Votre message a bien été envoyé. Notre équipe vous répondra sous 24 h ouvrées.",
    }
  }

  // 3. Limite de fréquence : 5 demandes maximum par 15 minutes et par IP.
  const headerList = await headers()
  const ip =
    headerList.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    headerList.get("x-real-ip") ??
    null
  const limite = checkRateLimit(buildRateLimitKey("contact", [ip]), CONTACT_RATE_LIMIT)
  if (!limite.allowed) {
    return {
      status: "error",
      message: `Trop de demandes envoyées depuis votre connexion. Merci de réessayer dans ${Math.ceil((limite.retryAfterSeconds ?? 60) / 60)} minute(s).`,
    }
  }

  // 4. Validation Zod complète.
  const brut = {
    name: String(formData.get("name") ?? ""),
    email: String(formData.get("email") ?? ""),
    company: String(formData.get("company") ?? ""),
    subject: String(formData.get("subject") ?? ""),
    message: String(formData.get("message") ?? ""),
    website: honeypot,
    startedAt: formData.get("startedAt") ? Number(formData.get("startedAt")) : undefined,
  }
  const resultat = contactSchema.safeParse(brut)
  if (!resultat.success) {
    const erreurs: ContactFieldErrors = {}
    for (const probleme of resultat.error.issues) {
      const champ = probleme.path[0]
      if (
        typeof champ === "string" &&
        (champ === "name" || champ === "email" || champ === "company" || champ === "subject" || champ === "message") &&
        !erreurs[champ]
      ) {
        erreurs[champ] = probleme.message
      }
    }
    return {
      status: "error",
      message: "Certains champs doivent être corrigés avant l'envoi.",
      errors: erreurs,
    }
  }

  const donnees = resultat.data
  const objetLibelle = CONTACT_SUBJECT_LABELS[donnees.subject as ContactSubject]

  // 5. Transporteur Gmail — mode dégradé si les variables sont absentes.
  // Les identifiants sont normalisés (espaces/guillemets accidentels du
  // collage) — même défense anti-535-5.7.8 que lib/mail.ts.
  const gmailUser = normalizeGmailCredential(process.env.GMAIL_USER)
  const gmailPassword = normalizeGmailCredential(process.env.GMAIL_APP_PASSWORD)

  const htmlNotification = buildEmailShell({
    titre: objetLibelle,
    intro: `Nouvelle demande reçue depuis la page Contact du site public OVYXORA.`,
    corps: `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid ${BRAND.border};border-radius:12px;padding:16px 20px;">
        ${fieldRow("Nom complet", escapeHtml(donnees.name))}
        ${fieldRow("E-mail", escapeHtml(donnees.email))}
        ${fieldRow("Entreprise / agence", escapeHtml(donnees.company))}
        ${fieldRow("Objet", escapeHtml(objetLibelle))}
      </table>
      <p style="margin:20px 0 8px;font-size:13px;font-weight:bold;color:${BRAND.navy};">Message :</p>
      <p style="margin:0;font-size:13px;line-height:1.8;color:${BRAND.text};white-space:pre-line;">${escapeHtml(donnees.message)}</p>`,
    pied: "Message envoyé automatiquement par le formulaire de contact d'OVYXORA — répondez directement à ce message pour joindre le demandeur.",
  })

  const htmlAccuse = buildEmailShell({
    titre: "Nous avons bien reçu votre message",
    intro: `Bonjour ${escapeHtml(donnees.name)}, merci d'avoir contacté OVYXORA. Notre équipe revient vers vous sous 24 h ouvrées à l'adresse ${escapeHtml(donnees.email)}.`,
    corps: `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid ${BRAND.border};border-radius:12px;padding:16px 20px;">
        ${fieldRow("Objet", escapeHtml(objetLibelle))}
        ${fieldRow("Entreprise / agence", escapeHtml(donnees.company))}
      </table>
      <p style="margin:20px 0 8px;font-size:13px;font-weight:bold;color:${BRAND.navy};">En attendant, explorez OVYXORA :</p>
      <p style="margin:0;font-size:13px;line-height:1.8;color:${BRAND.text};">
        <a href="https://ovyxora.vercel.app/modules" style="color:${BRAND.amber};font-weight:bold;">Découvrir les 4 modules</a>
        &nbsp;·&nbsp;
        <a href="https://ovyxora.vercel.app/pricing" style="color:${BRAND.amber};font-weight:bold;">Comparer les formules</a>
      </p>`,
    pied: "OVYXORA — Dakar · Abidjan · Paris — contact@ovyxora.com",
  })

  if (!gmailUser || !gmailPassword) {
    // Mode dégradé : aucune credential Gmail configurée — la demande est
    // journalisée serveur et l'envoi réel sera actif dès la configuration.
    console.warn(
      `[contact] Mode dégradé (GMAIL_USER/GMAIL_APP_PASSWORD absents) — demande de ${donnees.email} (${objetLibelle}) journalisée sans envoi.`
    )
    return {
      status: "success",
      message: "Votre message a bien été enregistré. Notre équipe vous répondra sous 24 h ouvrées.",
    }
  }

  try {
    const transporteur = createTransport({
      host: "smtp.gmail.com",
      port: 465,
      secure: true,
      auth: { user: gmailUser, pass: gmailPassword },
    })

    await transporteur.sendMail({
      from: `"OVYXORA" <${gmailUser}>`,
      to: gmailUser,
      replyTo: donnees.email,
      subject: `[Site OVYXORA] ${objetLibelle} — ${donnees.company}`,
      html: htmlNotification,
    })

    await transporteur.sendMail({
      from: `"OVYXORA" <${gmailUser}>`,
      to: donnees.email,
      subject: "Nous avons bien reçu votre message — OVYXORA",
      html: htmlAccuse,
    })
  } catch (erreur) {
    console.error("[contact] Échec d'envoi Nodemailer :", erreur)
    return {
      status: "error",
      message:
        "L'envoi a échoué côté serveur. Merci de réessayer dans quelques instants ou d'écrire directement à contact@ovyxora.com.",
    }
  }

  return {
    status: "success",
    message: "Votre message a bien été envoyé. Un accusé de réception vous a été adressé par e-mail — notre équipe vous répond sous 24 h ouvrées.",
  }
}
