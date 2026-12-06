import type { Metadata } from "next"
import { LegalLayout, type SectionLegale } from "../legal-layout"

/**
 * OVYXORA — Conditions générales d'utilisation (CGU).
 */
export const metadata: Metadata = {
  title: "Conditions générales d'utilisation",
  description:
    "Conditions générales d'utilisation de la plateforme OVYXORA : comptes, abonnements, utilisation acceptable, résiliation et droit applicable.",
}

const SECTIONS: SectionLegale[] = [
  {
    id: "objet",
    titre: "Objet et acceptation",
    contenu: (
      <>
        <p>
          Les présentes Conditions générales d&apos;utilisation (« CGU »)
          régissent l&apos;accès et l&apos;usage de la plateforme{" "}
          <strong>OVYXORA</strong> : suite SaaS composée des modules Talent AI,
          CashFlow AI, BooklyPro et OVYXORA AI, et de l&apos;espace public
          OVYXORA Connect.
        </p>
        <p>
          La création d&apos;un compte ou la simple navigation dans l&apos;espace
          Connect vaut acceptation pleine et entière des présentes CGU.
        </p>
      </>
    ),
  },
  {
    id: "description-service",
    titre: "Description du service",
    contenu: (
      <>
        <p>
          OVYXORA met à la disposition des organisations une console de gestion
          (espace <strong>Business</strong>) : recrutement assisté par IA,
          facturation multi-devises (FCFA, EUR, USD), réservations en ligne et
          copilote conversationnel.
        </p>
        <p>
          OVYXORA met à la disposition des candidats et des clients finaux un
          espace public (espace <strong>Connect</strong>) permettant de postuler
          aux offres et de réserver des prestations sans créer de compte.
        </p>
      </>
    ),
  },
  {
    id: "comptes",
    titre: "Comptes utilisateurs",
    contenu: (
      <>
        <p>
          Les comptes Business exigent une adresse e-mail valide, un mot de
          passe conforme à la politique de robustesse (8 caractères minimum,
          lettres et chiffres) et une vérification par code à usage unique
          (OTP) envoyé par e-mail.
        </p>
        <p>
          Le titulaire d&apos;un compte est responsable de la confidentialité de
          ses identifiants et de l&apos;activité réalisée depuis son compte.
          Toute suspicion de compromission doit être signalée immédiatement à{" "}
          <strong>contact@ovyxora.com</strong>.
        </p>
        <p>
          Les rôles au sein d&apos;une organisation (Propriétaire,
          Administrateur, Responsable RH, Responsable Finance, Comptable,
          Commercial, Responsable Planification, Collaborateur) déterminent les
          données et actions accessibles, selon la matrice de permissions RBAC.
        </p>
      </>
    ),
  },
  {
    id: "abonnements",
    titre: "Abonnements et tarification",
    contenu: (
      <>
        <p>
          La formule <strong>Starter</strong> est gratuite et limitée à un
          module actif au choix. La formule <strong>Business Pro</strong> est
          proposée sur abonnement mensuel ou annuel (remise de 20 %), payable
          en FCFA, en euros ou en dollars. La formule <strong>Entreprise</strong>{" "}
          fait l&apos;objet d&apos;un devis personnalisé.
        </p>
        <p>
          Les tarifs affichés sur la page <strong>/pricing</strong> sont
          indicatifs et peuvent évoluer ; toute modification est communiquée
          avant renouvellement. Sans engagement : l&apos;abonnement peut être
          résilié à tout moment et prend fin à l&apos;échéance de la période en
          cours.
        </p>
      </>
    ),
  },
  {
    id: "utilisation-acceptable",
    titre: "Utilisation acceptable",
    contenu: (
      <>
        <p>
          Il est interdit d&apos;utiliser OVYXORA pour : publier des offres
          discriminatoires ou illégales, émettre des factures fictives,
          contourner les mécanismes de sécurité ou de facturation, tenter
          d&apos;accéder aux données d&apos;une autre organisation, ou surcharger
          le service (spams, automatisation abusive, tests de charge non
          autorisés).
        </p>
        <p>
          Le non-respect de ces règles peut entraîner la suspension immédiate
          du compte, sans préjudice des actions en responsabilité.
        </p>
      </>
    ),
  },
  {
    id: "disponibilite",
    titre: "Disponibilité et support",
    contenu: (
      <>
        <p>
          OVYXORA vise une disponibilité maximale du service ; des
          interruptions pour maintenance peuvent toutefois survenir. Les
          incidents sont traités selon le niveau de support de la formule
          souscrite (e-mail sous 48 h, prioritaire sous 4 h ou gestionnaire
          dédié avec SLA).
        </p>
      </>
    ),
  },
  {
    id: "propriete",
    titre: "Propriété intellectuelle et données",
    contenu: (
      <>
        <p>
          Le logiciel, la marque et les contenus de la plateforme demeurent la
          propriété exclusive de l&apos;éditeur. L&apos;organisation reste
          propriétaire des données qu&apos;elle saisit (offres, contacts,
          factures, documents) et peut les exporter à tout moment.
        </p>
      </>
    ),
  },
  {
    id: "resiliation",
    titre: "Résiliation",
    contenu: (
      <>
        <p>
          L&apos;utilisateur peut clôturer son compte à tout moment depuis
          l&apos;espace Business ou par demande écrite. Les données associées
          sont supprimées conformément à la politique de conservation décrite
          dans la Politique de confidentialité, sous réserve des obligations
          légales de conservation.
        </p>
        <p>
          En cas de violation des CGU, l&apos;éditeur peut suspendre ou résilier
          le compte après notification, sans préjudice des sommes dues pour la
          période en cours.
        </p>
      </>
    ),
  },
  {
    id: "modifications",
    titre: "Modification des CGU",
    contenu: (
      <>
        <p>
          L&apos;éditeur peut faire évoluer les présentes CGU pour refléter
          l&apos;évolution du service ou de la réglementation. Les utilisateurs
          sont informés de toute modification substantielle par e-mail ou par
          notification dans l&apos;application, avec un préavis raisonnable.
        </p>
      </>
    ),
  },
  {
    id: "droit-applicable",
    titre: "Droit applicable",
    contenu: (
      <>
        <p>
          Les CGU sont soumises au droit applicable au siège de
          l&apos;exploitant. Les litiges seront d&apos;abord traités via le
          support et la médiation ; à défaut, les tribunaux compétents du
          ressort du siège de l&apos;exploitant sont saisis.
        </p>
      </>
    ),
  },
]

export default function CguPage() {
  return (
    <LegalLayout
      titre="Conditions générales d'utilisation"
      accroche="Les règles qui encadrent l'accès et l'usage de la plateforme OVYXORA et de l'espace OVYXORA Connect."
      majLe="5 décembre 2025"
      sections={SECTIONS}
    />
  )
}
