import type { Metadata } from "next"
import { LegalLayout, type SectionLegale } from "../legal-layout"

/**
 * OVYXORA — Politique de confidentialité.
 */
export const metadata: Metadata = {
  title: "Politique de confidentialité",
  description:
    "Politique de confidentialité OVYXORA : données collectées, finalités, bases légales, conservation, sous-traitants (Vercel, Neon, Gmail) et vos droits.",
}

const SECTIONS: SectionLegale[] = [
  {
    id: "responsable",
    titre: "Responsable du traitement",
    contenu: (
      <>
        <p>
          Les traitements de données personnelles de la plateforme OVYXORA sont
          mis en œuvre par <strong>KOUTON Clément</strong>, exploitant la marque{" "}
          <strong>OVYXORA</strong>, joignable à <strong>contact@ovyxora.com</strong>.
        </p>
        <p>
          Chaque organisation utilisant OVYXORA demeure responsable des données
          de ses propres clients, candidats et collaborateurs qu&apos;elle saisit
          dans la plateforme.
        </p>
      </>
    ),
  },
  {
    id: "donnees-collectees",
    titre: "Données collectées",
    contenu: (
      <>
        <p>
          Selon les services utilisés, OVYXORA traite les catégories de données
          suivantes :
        </p>
        <p>
          <strong>Comptes</strong> : nom complet, e-mail, numéro de téléphone
          (optionnel), type de compte (Business ou Connect), mot de passe haché
          (bcrypt), statut de vérification e-mail.
        </p>
        <p>
          <strong>Recrutement (Talent AI)</strong> : offres publiées, CV
          téléversés, compétences extraites automatiquement, scores de
          compatibilité calculés par le moteur IA, historique des candidatures.
        </p>
        <p>
          <strong>Finance (CashFlow AI)</strong> : clients, devis, factures,
          montants et devises, statuts de paiement, dépenses catégorisées.
        </p>
        <p>
          <strong>Réservations (BooklyPro)</strong> : services, prestataires,
          créneaux réservés, coordonnées des clients, historique des rappels.
        </p>
        <p>
          <strong>Sécurité</strong> : horodatages de connexion, adresses IP
          tronquées à des fins de limitation de fréquence, journaux d&apos;audit
          des actions sensibles, journal des envois d&apos;e-mails (MailLog).
        </p>
      </>
    ),
  },
  {
    id: "finalites",
    titre: "Finalités et bases légales",
    contenu: (
      <>
        <p>
          Les données sont traitées exclusivement pour : fournir le service
          demandé (exécution du contrat), communiquer avec les utilisateurs
          (OTP, accusés de réception, relances — intérêt légitime ou contrat),
          sécuriser la plateforme (intérêts légitimes : prévention des abus,
          limitation de fréquence, audit) et respecter les obligations
          comptables et légales éventuelles.
        </p>
        <p>
          Aucune donnée n&apos;est vendue, louée ou utilisée pour de la
          publicité comportementale.
        </p>
      </>
    ),
  },
  {
    id: "conservation",
    titre: "Conservation",
    contenu: (
      <>
        <p>
          Les données de compte sont conservées tant que le compte est actif,
          puis supprimées au plus tard 12 mois après la clôture. Les documents
          comptables (factures) sont conservés conformément aux obligations
          légales applicables à chaque organisation. Les journaux de sécurité
          sont conservés 12 mois maximum.
        </p>
      </>
    ),
  },
  {
    id: "sous-traitants",
    titre: "Destinataires et sous-traitants",
    contenu: (
      <>
        <p>
          OVYXORA s&apos;appuie sur des prestataires techniques strictement
          encadrés :
        </p>
        <p>
          <strong>Vercel Inc.</strong> — hébergement et diffusion de
          l&apos;application (CDN mondial) ; <strong>Neon Inc.</strong> — base de
          données PostgreSQL managée avec chiffrement au repos et en transit ;{" "}
          <strong>Gmail / Google Workspace</strong> — envoi des e-mails
          transactionnels (OTP, confirmations, rappels, relances).
        </p>
        <p>
          Aucun transfert de données à des fins commerciales n&apos;est réalisé
          vers des tiers.
        </p>
      </>
    ),
  },
  {
    id: "vos-droits",
    titre: "Vos droits",
    contenu: (
      <>
        <p>
          Vous disposez des droits d&apos;accès, de rectification,
          d&apos;effacement, de limitation, de portabilité et d&apos;opposition
          sur vos données personnelles.
        </p>
        <p>
          Pour les utilisateurs européens, ces droits s&apos;exercent
          conformément au <strong>RGPD</strong>. Pour les utilisateurs au
          Sénégal, ils s&apos;exercent conformément à la <strong>loi n° 2008-12</strong>{" "}
          sur la protection des données à caractère personnel (autorité : CDP —
          Commission de protection des Données Personnelles). Pour toute autre
          juridiction, les droits équivalents de la législation locale
          s&apos;appliquent.
        </p>
        <p>
          Les demandes s&apos;exercent à <strong>contact@ovyxora.com</strong> ou
          via la page <strong>/contact</strong> ; réponse sous 30 jours maximum.
        </p>
      </>
    ),
  },
  {
    id: "securite",
    titre: "Sécurité",
    contenu: (
      <>
        <p>
          OVYXORA met en œuvre : chiffrement des communications (HTTPS/TLS),
          hachage des mots de passe (bcrypt), sessions signées (JWT) avec
          cookies httpOnly, cloisonnement strict des rôles (RBAC à 8 rôles),
          journalisation des actions sensibles (audit), vérification e-mail par
          OTP et limitation de fréquence sur les routes sensibles.
        </p>
      </>
    ),
  },
]

export default function ConfidentialitePage() {
  return (
    <LegalLayout
      titre="Politique de confidentialité"
      accroche="Comment OVYXORA collecte, utilise et protège les données personnelles de ses utilisateurs — Business comme Connect."
      majLe="5 décembre 2025"
      sections={SECTIONS}
    />
  )
}
