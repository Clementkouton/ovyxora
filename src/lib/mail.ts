import { createTransport } from 'nodemailer'
import { prisma } from '@/lib/prisma'

/**
 * ===========================================================================
 * OVYXORA — Emails transactionnels (Nodemailer via Gmail SMTP)
 * ---------------------------------------------------------------------------
 * - 6 templates HTML responsives aux couleurs de la charte (#172554 / #F59E0B).
 * - Journalisation systématique de chaque envoi dans le modèle MailLog.
 * - Mode dégradé : si GMAIL_USER / GMAIL_APP_PASSWORD sont absents, le
 *   contenu de l'email est enregistré en base (status SIMULATED) au lieu
 *   d'être envoyé — aucun envoi n'est perdu silencieusement.
 * ===========================================================================
 */

const BRAND = {
  navy: '#172554',
  navyDark: '#0F172A',
  amber: '#F59E0B',
  amberLight: '#FEF3C7',
  background: '#F8FAFC',
  card: '#FFFFFF',
  border: '#E2E8F0',
  text: '#0F172A',
  textSoft: '#475569',
  textMuted: '#64748B',
  success: '#16A34A',
  danger: '#DC2626',
} as const

const FROM_NAME = 'OVYXORA'
const SUPPORT_EMAIL = 'support@ovyxora.com'

type MailDeliveryStatus = 'SENT' | 'SIMULATED' | 'FAILED'

export interface MailDeliveryResult {
  delivered: boolean
  status: MailDeliveryStatus
  error?: string
}

/** Échappe les données interpolées dans les templates HTML. */
function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/** Formate un montant selon la devise de l'organisation (FCFA, EUR, USD). */
export function formatAmount(amount: number, currency: string): string {
  const safeAmount = Number.isFinite(amount) ? amount : 0
  switch (currency.toUpperCase()) {
    case 'EUR':
      return `${new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(safeAmount)} €`
    case 'USD':
      return `$${new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(safeAmount)}`
    case 'FCFA':
    default:
      return `${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(safeAmount)} FCFA`
  }
}

const MAIL_TIMEZONE = process.env.OVYXORA_TIMEZONE || 'Africa/Lagos'

/** Formate une date/heure complète en français. */
export function formatMailDateTime(date: Date): string {
  return new Intl.DateTimeFormat('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: MAIL_TIMEZONE,
  }).format(date)
}

// ---------------------------------------------------------------------------
// Libellés métier partagés
// ---------------------------------------------------------------------------

export const MEMBER_ROLE_LABELS: Record<string, string> = {
  OWNER: 'Propriétaire',
  ADMIN: 'Administrateur',
  HR_MANAGER: 'Responsable RH',
  FINANCE_MANAGER: 'Responsable Finance',
  ACCOUNTANT: 'Comptable',
  SALES: 'Commercial(e)',
  PLANNING_MANAGER: 'Responsable Planification',
  STAFF: 'Collaborateur',
}

const APPLICATION_STATUS_LABELS: Record<string, string> = {
  NEW: 'Nouvelle candidature',
  SCREENING: 'Présélection',
  INTERVIEW: 'Entretien',
  OFFER: 'Offre',
  HIRED: 'Recrutement confirmé',
  REJECTED: 'Candidature non retenue',
}

const APPLICATION_STATUS_COLORS: Record<string, string> = {
  NEW: BRAND.navy,
  SCREENING: BRAND.textSoft,
  INTERVIEW: BRAND.amber,
  OFFER: BRAND.success,
  HIRED: BRAND.success,
  REJECTED: BRAND.danger,
}

// ---------------------------------------------------------------------------
// Transporteur SMTP
// ---------------------------------------------------------------------------

type MailTransporter = ReturnType<typeof createTransport>

let cachedTransporter: MailTransporter | null = null

/**
 * Normalise une credential Gmail lue depuis les variables d'environnement :
 * supprime les espaces, retours à la ligne et guillemets englobants souvent
 * introduits lors du collage dans Vercel. Un mot de passe d'application
 * Google compte 16 caractères alphanumériques — les espaces d'affichage
 * (« abcd efgh ijkl mnop ») ne font jamais partie de la valeur réelle, et
 * leur présence est la première cause d'échec SMTP 535-5.7.8 BadCredentials.
 */
export function normalizeGmailCredential(raw: string | undefined): string | undefined {
  if (!raw) return undefined
  return raw.trim().replace(/^["']+|["']+$/g, '').replace(/\s+/g, '')
}

function getGmailCredentials(): { user: string; pass: string } | null {
  const user = normalizeGmailCredential(process.env.GMAIL_USER)
  const pass = normalizeGmailCredential(process.env.GMAIL_APP_PASSWORD)
  if (!user || !pass) {
    return null
  }
  return { user, pass }
}

function getTransporter(): MailTransporter | null {
  const credentials = getGmailCredentials()
  if (!credentials) {
    return null
  }
  if (!cachedTransporter) {
    cachedTransporter = createTransport({
      host: 'smtp.gmail.com',
      port: 465,
      secure: true,
      auth: { user: credentials.user, pass: credentials.pass },
    })
  }
  return cachedTransporter
}

function buildFromHeader(): string {
  const user = normalizeGmailCredential(process.env.GMAIL_USER)
  return user ? `"${FROM_NAME}" <${user}>` : `"${FROM_NAME}" <no-reply@ovyxora.com>`
}

/**
 * Envoie l'email via Gmail SMTP ou, à défaut d'identifiants, le journalise
 * en base. Toute tentative est tracée dans MailLog.
 */
async function deliverMail(input: {
  to: string
  subject: string
  html: string
  template: string
}): Promise<MailDeliveryResult> {
  const transporter = getTransporter()
  let status: MailDeliveryStatus = 'SIMULATED'
  let error: string | undefined

  if (transporter) {
    try {
      await transporter.sendMail({
        from: buildFromHeader(),
        to: input.to,
        subject: input.subject,
        html: input.html,
      })
      status = 'SENT'
    } catch (smtpError) {
      status = 'FAILED'
      error = smtpError instanceof Error ? smtpError.message : 'Erreur SMTP inconnue'
      console.error(`[OVYXORA MAIL] Échec d'envoi SMTP vers ${input.to} : ${error}`)
    }
  } else {
    console.info(
      `[OVYXORA MAIL] Mode simulation (Gmail non configuré) — ${input.template} -> ${input.to} : ${input.subject}`
    )
  }

  try {
    await prisma.mailLog.create({
      data: {
        to: input.to,
        subject: input.subject,
        template: input.template,
        status,
        error: error ?? null,
      },
    })
  } catch (logError) {
    console.error('[OVYXORA MAIL] Impossible de journaliser l\'email :', logError)
  }

  return {
    delivered: status === 'SENT',
    status,
    error,
  }
}

// ---------------------------------------------------------------------------
// Gabarit commun (layout responsive)
// ---------------------------------------------------------------------------

interface EmailLayoutOptions {
  title: string
  preheader?: string
  bodyHtml: string
  cta?: { label: string; url: string }
  footerNote?: string
}

function emailLayout(options: EmailLayoutOptions): string {
  const ctaBlock = options.cta
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:28px 0 8px 0;">
        <tr>
          <td align="center">
            <a href="${escapeHtml(options.cta.url)}"
               style="display:inline-block;background-color:${BRAND.amber};color:${BRAND.navy};
                      font-family:'Segoe UI',Arial,sans-serif;font-size:15px;font-weight:700;
                      padding:14px 32px;border-radius:10px;text-decoration:none;letter-spacing:0.3px;">
              ${escapeHtml(options.cta.label)}
            </a>
          </td>
        </tr>
      </table>`
    : ''

  const preheaderBlock = options.preheader
    ? `<div style="display:none;max-height:0;overflow:hidden;">${escapeHtml(options.preheader)}</div>`
    : ''

  return `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(options.title)}</title>
</head>
<body style="margin:0;padding:0;background-color:${BRAND.background};font-family:'Segoe UI',Arial,sans-serif;">
  ${preheaderBlock}
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:${BRAND.background};padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellpadding="0" cellspacing="0"
               style="width:100%;max-width:600px;background-color:${BRAND.card};border-radius:16px;overflow:hidden;
                      border:1px solid ${BRAND.border};box-shadow:0 8px 24px rgba(15,23,42,0.08);">
          <!-- En-tête -->
          <tr>
            <td style="background-color:${BRAND.navy};padding:28px 32px 24px 32px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td>
                    <span style="font-size:20px;font-weight:800;color:#FFFFFF;letter-spacing:2px;">OVY<span style="color:${BRAND.amber};">XORA</span></span>
                    <div style="width:44px;height:4px;background-color:${BRAND.amber};border-radius:2px;margin-top:8px;"></div>
                  </td>
                </tr>
                <tr>
                  <td style="padding-top:16px;">
                    <span style="font-size:17px;font-weight:600;color:#FFFFFF;">${escapeHtml(options.title)}</span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <!-- Corps -->
          <tr>
            <td style="background-color:${BRAND.card};padding:32px;">
              <div style="font-size:14px;line-height:1.7;color:${BRAND.textSoft};">
                ${options.bodyHtml}
              </div>
              ${ctaBlock}
            </td>
          </tr>
          <!-- Pied de page -->
          <tr>
            <td style="background-color:${BRAND.navyDark};padding:24px 32px;">
              <p style="margin:0;font-size:12px;line-height:1.6;color:#94A3B8;text-align:center;">
                ${options.footerNote ? escapeHtml(options.footerNote) + '<br />' : ''}
                OVYXORA — La suite SaaS tout-en-un : <span style="color:${BRAND.amber};font-weight:600;">Business</span> &amp; <span style="color:${BRAND.amber};font-weight:600;">Connect</span>.<br />
                Talent AI · CashFlow AI · BooklyPro · OVYXORA AI
              </p>
              <p style="margin:12px 0 0 0;font-size:11px;color:#64748B;text-align:center;">
                Une question ? Contactez-nous : ${SUPPORT_EMAIL}
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`
}

/** Bloc de contenu mis en avant (encadré clair). */
function highlightBox(innerHtml: string, borderColor: string = BRAND.border, background: string = BRAND.background): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0"
            style="margin:16px 0;background-color:${background};border:1px solid ${borderColor};border-radius:12px;">
      <tr><td style="padding:18px 20px;">${innerHtml}</td></tr>
    </table>`
}

// ---------------------------------------------------------------------------
// 1. Code OTP de vérification de compte
// ---------------------------------------------------------------------------

export async function sendOtpEmail(to: string, name: string, code: string): Promise<MailDeliveryResult> {
  const html = emailLayout({
    title: 'Vérification de votre adresse e-mail',
    preheader: `Votre code de vérification OVYXORA : ${code}`,
    bodyHtml: `
      <p style="margin:0 0 12px 0;font-size:15px;color:${BRAND.text};">Bonjour <strong>${escapeHtml(name)}</strong>,</p>
      <p style="margin:0;">Merci d'avoir rejoint OVYXORA. Pour activer votre compte, saisissez le code de vérification ci-dessous dans l'interface de validation.</p>
      ${highlightBox(`
        <p style="margin:0 0 8px 0;font-size:12px;color:${BRAND.textMuted};text-transform:uppercase;letter-spacing:1px;">Code de vérification</p>
        <p style="margin:0;font-size:34px;font-weight:800;color:${BRAND.navy};letter-spacing:10px;text-align:center;">${escapeHtml(code)}</p>
      `, BRAND.amber, BRAND.amberLight)}
      <p style="margin:8px 0 0 0;font-size:13px;color:${BRAND.textMuted};">Ce code est valable <strong>15 minutes</strong>. Ne le partagez avec personne.</p>
      <p style="margin:16px 0 0 0;font-size:13px;color:${BRAND.textMuted};">Si vous n'êtes pas à l'origine de cette inscription, ignorez simplement cet e-mail.</p>
    `,
    footerNote: 'Cet e-mail a été envoyé automatiquement, merci de ne pas y répondre.',
  })

  return deliverMail({ to, subject: `OVYXORA — Votre code de vérification : ${code}`, html, template: 'OTP_VERIFICATION' })
}

// ---------------------------------------------------------------------------
// 2. Invitation à rejoindre une organisation
// ---------------------------------------------------------------------------

export async function sendInvitationEmail(
  to: string,
  orgName: string,
  role: string,
  inviteLink: string
): Promise<MailDeliveryResult> {
  const roleLabel = MEMBER_ROLE_LABELS[role] ?? role
  const html = emailLayout({
    title: `Vous êtes invité(e) à rejoindre ${orgName}`,
    preheader: `${orgName} vous invite à rejoindre son espace OVYXORA BUSINESS.`,
    bodyHtml: `
      <p style="margin:0 0 12px 0;font-size:15px;color:${BRAND.text};">Bonjour,</p>
      <p style="margin:0;">L'organisation <strong style="color:${BRAND.navy};">${escapeHtml(orgName)}</strong> vous invite à rejoindre son espace OVYXORA BUSINESS.</p>
      ${highlightBox(`
        <p style="margin:0 0 6px 0;font-size:12px;color:${BRAND.textMuted};text-transform:uppercase;letter-spacing:1px;">Rôle attribué</p>
        <p style="margin:0;font-size:18px;font-weight:700;color:${BRAND.navy};">${escapeHtml(roleLabel)}</p>
        <p style="margin:10px 0 0 0;font-size:13px;color:${BRAND.textMuted};">Vous bénéficierez des accès et autorisations correspondants à ce rôle dans les modules activés par l'organisation.</p>
      `)}
      <p style="margin:16px 0 0 0;font-size:13px;color:${BRAND.textMuted};">Cette invitation est personnelle et expire après 7 jours. Si vous ne possédez pas encore de compte OVYXORA, il sera créé automatiquement lors de votre acceptation.</p>
    `,
    cta: { label: 'Accepter l\'invitation', url: inviteLink },
    footerNote: 'Vous recevez cet e-mail parce que vous avez été invité(e) sur OVYXORA.',
  })

  return deliverMail({ to, subject: `OVYXORA — Invitation à rejoindre ${orgName}`, html, template: 'TEAM_INVITATION' })
}

// ---------------------------------------------------------------------------
// 3. Changement de statut d'une candidature
// ---------------------------------------------------------------------------

export async function sendApplicationStatusEmail(
  to: string,
  candidateName: string,
  jobTitle: string,
  orgName: string,
  status: string,
  interviewDetails?: { date: Date; link?: string }
): Promise<MailDeliveryResult> {
  const statusLabel = APPLICATION_STATUS_LABELS[status] ?? status
  const statusColor = APPLICATION_STATUS_COLORS[status] ?? BRAND.navy
  const isRejection = status === 'REJECTED'

  const interviewBlock = interviewDetails
    ? highlightBox(`
        <p style="margin:0 0 6px 0;font-size:12px;color:${BRAND.textMuted};text-transform:uppercase;letter-spacing:1px;">Détails de l'entretien</p>
        <p style="margin:0;font-size:14px;color:${BRAND.text};"><strong>Date :</strong> ${formatMailDateTime(interviewDetails.date)}</p>
        ${interviewDetails.link ? `<p style="margin:6px 0 0 0;font-size:14px;color:${BRAND.text};"><strong>Lien :</strong> <a href="${escapeHtml(interviewDetails.link)}" style="color:${BRAND.amber};font-weight:600;">Rejoindre la réunion</a></p>` : ''}
      `)
    : ''

  const html = emailLayout({
    title: `Candidature — ${jobTitle}`,
    preheader: `Mise à jour de votre candidature chez ${orgName} : ${statusLabel}.`,
    bodyHtml: `
      <p style="margin:0 0 12px 0;font-size:15px;color:${BRAND.text};">Bonjour <strong>${escapeHtml(candidateName)}</strong>,</p>
      <p style="margin:0;">Votre candidature pour le poste <strong style="color:${BRAND.navy};">${escapeHtml(jobTitle)}</strong> au sein de <strong>${escapeHtml(orgName)}</strong> a évolué.</p>
      ${highlightBox(`
        <p style="margin:0 0 6px 0;font-size:12px;color:${BRAND.textMuted};text-transform:uppercase;letter-spacing:1px;">Nouveau statut</p>
        <p style="margin:0;font-size:18px;font-weight:700;color:${statusColor};">${escapeHtml(statusLabel)}</p>
      `, statusColor)}
      ${
        isRejection
          ? `<p style="margin:16px 0 0 0;font-size:13px;color:${BRAND.textMuted};">Nous vous remercions pour votre intérêt et vous encourageons à poursuivre votre recherche parmi les nombreuses offres publiées sur OVYXORA Connect.</p>`
          : `<p style="margin:16px 0 0 0;font-size:13px;color:${BRAND.textMuted};">Suivez l'évolution de votre candidature en temps réel depuis votre espace candidat OVYXORA Connect.</p>`
      }
      ${interviewBlock}
    `,
    footerNote: 'OVYXORA Connect — Trouvez l\'emploi et les services qui vous correspondent.',
  })

  return deliverMail({
    to,
    subject: `OVYXORA — Candidature ${jobTitle} : ${statusLabel}`,
    html,
    template: 'APPLICATION_STATUS',
  })
}

// ---------------------------------------------------------------------------
// 4. Envoi de facture / devis au client
// ---------------------------------------------------------------------------

export async function sendInvoiceEmail(
  to: string,
  clientName: string,
  orgName: string,
  invoiceNumber: string,
  total: number,
  currency: string,
  pdfUrl: string
): Promise<MailDeliveryResult> {
  const html = emailLayout({
    title: `Votre document ${invoiceNumber}`,
    preheader: `${orgName} vous transmet le document ${invoiceNumber} d'un montant de ${formatAmount(total, currency)}.`,
    bodyHtml: `
      <p style="margin:0 0 12px 0;font-size:15px;color:${BRAND.text};">Bonjour <strong>${escapeHtml(clientName)}</strong>,</p>
      <p style="margin:0;">Veuillez trouver ci-dessous le document émis par <strong style="color:${BRAND.navy};">${escapeHtml(orgName)}</strong> via OVYXORA BUSINESS.</p>
      ${highlightBox(`
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
          <tr>
            <td>
              <p style="margin:0 0 6px 0;font-size:12px;color:${BRAND.textMuted};text-transform:uppercase;letter-spacing:1px;">Référence</p>
              <p style="margin:0;font-size:18px;font-weight:700;color:${BRAND.navy};">${escapeHtml(invoiceNumber)}</p>
            </td>
            <td align="right">
              <p style="margin:0 0 6px 0;font-size:12px;color:${BRAND.textMuted};text-transform:uppercase;letter-spacing:1px;">Montant total</p>
              <p style="margin:0;font-size:20px;font-weight:800;color:${BRAND.amber};">${escapeHtml(formatAmount(total, currency))}</p>
            </td>
          </tr>
        </table>
      `)}
      <p style="margin:16px 0 0 0;font-size:13px;color:${BRAND.textMuted};">Le document est également disponible en PDF aux couleurs officielles du document via le bouton ci-dessous.</p>
    `,
    cta: { label: 'Télécharger le PDF', url: pdfUrl },
    footerNote: 'OVYXORA CashFlow AI — Devis, factures et trésorerie simplifiés.',
  })

  return deliverMail({ to, subject: `OVYXORA — ${invoiceNumber} de ${orgName}`, html, template: 'INVOICE_DELIVERY' })
}

// ---------------------------------------------------------------------------
// 5. Confirmation de réservation
// ---------------------------------------------------------------------------

export async function sendBookingConfirmationEmail(
  to: string,
  clientName: string,
  orgName: string,
  serviceTitle: string,
  dateTime: Date,
  staffName?: string
): Promise<MailDeliveryResult> {
  const staffLine = staffName
    ? `<p style="margin:6px 0 0 0;font-size:14px;color:${BRAND.text};"><strong>Prestataire :</strong> ${escapeHtml(staffName)}</p>`
    : ''
  const html = emailLayout({
    title: 'Réservation confirmée',
    preheader: `Votre réservation « ${serviceTitle} » chez ${orgName} est confirmée.`,
    bodyHtml: `
      <p style="margin:0 0 12px 0;font-size:15px;color:${BRAND.text};">Bonjour <strong>${escapeHtml(clientName)}</strong>,</p>
      <p style="margin:0;">Votre réservation chez <strong style="color:${BRAND.navy};">${escapeHtml(orgName)}</strong> est confirmée. Voici le récapitulatif :</p>
      ${highlightBox(`
        <p style="margin:0 0 6px 0;font-size:12px;color:${BRAND.textMuted};text-transform:uppercase;letter-spacing:1px;">Prestation</p>
        <p style="margin:0;font-size:18px;font-weight:700;color:${BRAND.navy};">${escapeHtml(serviceTitle)}</p>
        <p style="margin:10px 0 0 0;font-size:14px;color:${BRAND.text};"><strong>Date &amp; heure :</strong> ${formatMailDateTime(dateTime)}</p>
        ${staffLine}
        <p style="margin:10px 0 0 0;font-size:13px;color:${BRAND.textMuted};">Une facture a été générée automatiquement et reste disponible dans votre espace client.</p>
      `)}
      <p style="margin:16px 0 0 0;font-size:13px;color:${BRAND.textMuted};">Vous recevrez un rappel 24 heures puis 1 heure avant le rendez-vous. Vous pouvez reprogrammer ou annuler gratuitement jusqu'à 24 heures avant le début de la prestation.</p>
    `,
    footerNote: 'OVYXORA BooklyPro — Vos rendez-vous, parfaitement orchestrés.',
  })

  return deliverMail({
    to,
    subject: `OVYXORA — Confirmation : ${serviceTitle} chez ${orgName}`,
    html,
    template: 'BOOKING_CONFIRMATION',
  })
}

// ---------------------------------------------------------------------------
// 6. Rappel de rendez-vous (24h / 1h avant)
// ---------------------------------------------------------------------------

export async function sendBookingReminderEmail(
  to: string,
  clientName: string,
  orgName: string,
  serviceTitle: string,
  dateTime: Date
): Promise<MailDeliveryResult> {
  const html = emailLayout({
    title: 'Rappel de votre rendez-vous',
    preheader: `N'oubliez pas votre rendez-vous « ${serviceTitle} » chez ${orgName}.`,
    bodyHtml: `
      <p style="margin:0 0 12px 0;font-size:15px;color:${BRAND.text};">Bonjour <strong>${escapeHtml(clientName)}</strong>,</p>
      <p style="margin:0;">C'est un rappel concernant votre prochain rendez-vous chez <strong style="color:${BRAND.navy};">${escapeHtml(orgName)}</strong> :</p>
      ${highlightBox(`
        <p style="margin:0 0 6px 0;font-size:12px;color:${BRAND.textMuted};text-transform:uppercase;letter-spacing:1px;">Rendez-vous à venir</p>
        <p style="margin:0;font-size:18px;font-weight:700;color:${BRAND.navy};">${escapeHtml(serviceTitle)}</p>
        <p style="margin:10px 0 0 0;font-size:15px;font-weight:600;color:${BRAND.amber};">${formatMailDateTime(dateTime)}</p>
      `, BRAND.amber, BRAND.amberLight)}
      <p style="margin:16px 0 0 0;font-size:13px;color:${BRAND.textMuted};">Pensez à vous présenter quelques minutes en avance. En cas d'empêchement, contactez l'organisation le plus tôt possible.</p>
    `,
    footerNote: 'OVYXORA BooklyPro — Nous prenons soin de votre temps.',
  })

  return deliverMail({
    to,
    subject: `OVYXORA — Rappel : ${serviceTitle} chez ${orgName}`,
    html,
    template: 'BOOKING_REMINDER',
  })
}

// ---------------------------------------------------------------------------
// 7. Réinitialisation de mot de passe (jeton sécurisé)
// ---------------------------------------------------------------------------

export async function sendPasswordResetEmail(
  to: string,
  name: string,
  resetLink: string
): Promise<MailDeliveryResult> {
  const html = emailLayout({
    title: 'Réinitialisation de votre mot de passe',
    preheader: `OVYXORA — réinitialisez votre mot de passe (lien valable 1 heure).`,
    bodyHtml: `
      <p style="margin:0 0 12px 0;font-size:15px;color:${BRAND.text};">Bonjour <strong>${escapeHtml(name)}</strong>,</p>
      <p style="margin:0;">Vous avez demandé la réinitialisation du mot de passe de votre compte OVYXORA. Cliquez sur le bouton ci-dessous pour choisir un nouveau mot de passe.</p>
      ${highlightBox(`
        <p style="margin:0 0 6px 0;font-size:12px;color:${BRAND.textMuted};text-transform:uppercase;letter-spacing:1px;">Sécurité</p>
        <p style="margin:0;font-size:14px;color:${BRAND.text};">Ce lien est <strong>personnel</strong> et <strong>valable 1 heure</strong>.<br />Si vous n'êtes pas à l'origine de cette demande, ignorez cet e-mail : votre mot de passe reste inchangé.</p>
      `, BRAND.amber, BRAND.amberLight)}
      <p style="margin:12px 0 0 0;font-size:13px;color:${BRAND.textMuted};">Si le bouton ne s'affiche pas, copiez ce lien dans votre navigateur :<br /><span style="color:${BRAND.navy};word-break:break-all;">${escapeHtml(resetLink)}</span></p>
    `,
    cta: { label: 'Choisir un nouveau mot de passe', url: resetLink },
    footerNote: 'Cet e-mail a été envoyé automatiquement, merci de ne pas y répondre.',
  })

  return deliverMail({
    to,
    subject: 'OVYXORA — Réinitialisation de votre mot de passe',
    html,
    template: 'PASSWORD_RESET',
  })
}

// ---------------------------------------------------------------------------
// 8. Relance d'impayé (texte rédigé par CashFlow AI, charte respectée)
// ---------------------------------------------------------------------------

/** Transforme un corps de relance en paragraphes HTML sûrs. */
function paragraphsToHtml(body: string): string {
  return body
    .split(/\n{2,}|\n/)
    .map((paragraph) => paragraph.trim())
    .filter((paragraph) => paragraph.length > 0)
    .map((paragraph) => `<p style="margin:0 0 12px 0;font-size:15px;color:${BRAND.text};">${escapeHtml(paragraph)}</p>`)
    .join('')
}

export async function deliverReminderEmail(
  to: string,
  clientName: string,
  orgName: string,
  invoiceNumber: string,
  subject: string,
  body: string
): Promise<MailDeliveryResult> {
  const html = emailLayout({
    title: `Relance — ${invoiceNumber}`,
    preheader: `${orgName} vous rappelle la facture ${invoiceNumber}.`,
    bodyHtml: paragraphsToHtml(body) || `<p style="margin:0;font-size:15px;color:${BRAND.text};">Bonjour ${escapeHtml(clientName)}, nous vous rappelons la facture ${escapeHtml(invoiceNumber)}.</p>`,
    footerNote: 'OVYXORA CashFlow AI — relance générée et validée par votre équipe finance.',
  })

  return deliverMail({
    to,
    subject: `${orgName} — ${subject}`,
    html,
    template: 'INVOICE_REMINDER',
  })
}

// ---------------------------------------------------------------------------
// 9. Reçu de paiement SasPay
// ---------------------------------------------------------------------------
// Envoyé automatiquement par le webhook sécurisé dès qu'une PaymentTransaction
// passe en COMPLETED (abonnement, activation de module, facture, réservation).

export interface PaymentReceiptInput {
  to: string
  recipientName: string
  reference: string
  purposeLabel: string
  amountLabel: string
  providerStatus: string
  detailLines?: Array<{ label: string; value: string }>
  cta?: { label: string; url: string }
}

export async function sendPaymentReceiptEmail(input: PaymentReceiptInput): Promise<MailDeliveryResult> {
  const detailRows = (input.detailLines ?? [])
    .map(
      (line) =>
        `<tr>
          <td style="padding:6px 0;font-size:13px;color:${BRAND.textMuted};">${escapeHtml(line.label)}</td>
          <td style="padding:6px 0;font-size:13px;font-weight:600;color:${BRAND.text};text-align:right;">${escapeHtml(line.value)}</td>
        </tr>`
    )
    .join('')

  const html = emailLayout({
    title: 'Paiement confirmé — Merci !',
    preheader: `Votre paiement ${input.amountLabel} (réf. ${input.reference}) a été confirmé.`,
    bodyHtml: `
      <p style="margin:0 0 12px 0;font-size:15px;color:${BRAND.text};">Bonjour <strong>${escapeHtml(input.recipientName)}</strong>,</p>
      <p style="margin:0;">Nous confirmons la réception de votre paiement réglé via <strong style="color:${BRAND.navy};">SasPay</strong>. Votre service OVYXORA est déjà actif.</p>
      ${highlightBox(`
        <p style="margin:0 0 8px 0;font-size:12px;color:${BRAND.textMuted};text-transform:uppercase;letter-spacing:1px;">Récapitulatif du paiement</p>
        <p style="margin:0;font-size:26px;font-weight:800;color:${BRAND.navy};">${escapeHtml(input.amountLabel)}</p>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:12px;">
          <tr>
            <td style="padding:6px 0;font-size:13px;color:${BRAND.textMuted};">Objet</td>
            <td style="padding:6px 0;font-size:13px;font-weight:600;color:${BRAND.text};text-align:right;">${escapeHtml(input.purposeLabel)}</td>
          </tr>
          <tr>
            <td style="padding:6px 0;font-size:13px;color:${BRAND.textMuted};">Référence</td>
            <td style="padding:6px 0;font-size:13px;font-weight:600;color:${BRAND.text};text-align:right;">${escapeHtml(input.reference)}</td>
          </tr>
          <tr>
            <td style="padding:6px 0;font-size:13px;color:${BRAND.textMuted};">Statut</td>
            <td style="padding:6px 0;font-size:13px;font-weight:700;color:${BRAND.success};text-align:right;">Confirmé</td>
          </tr>
          ${detailRows}
        </table>
      `, BRAND.amber, BRAND.amberLight)}
      <p style="margin:12px 0 0 0;font-size:13px;color:${BRAND.textMuted};">Ce reçu fait foi de votre règlement. Il est également enregistré dans votre espace OVYXORA et dans le journal d'audit de votre organisation.</p>
    `,
    footerNote: 'OVYXORA — paiements sécurisés SasPay (Mobile Money & cartes bancaires).',
  })

  let cta: { label: string; url: string } | undefined
  if (input.cta) {
    cta = { label: input.cta.label, url: input.cta.url }
  }

  return deliverMail({
    to: input.to,
    subject: `OVYXORA — Reçu de paiement ${input.amountLabel} (réf. ${input.reference})`,
    html,
    template: 'PAYMENT_RECEIPT',
  })
}
