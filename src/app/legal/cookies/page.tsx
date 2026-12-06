import type { Metadata } from "next"
import { LegalLayout, type SectionLegale } from "../legal-layout"

/**
 * OVYXORA — Politique de gestion des cookies.
 */
export const metadata: Metadata = {
  title: "Gestion des cookies",
  description:
    "Politique de cookies OVYXORA : cookies strictement nécessaires (session, organisation active), préférences (thème) et absence de traceurs publicitaires.",
}

const SECTIONS: SectionLegale[] = [
  {
    id: "qu'est-ce-qu'un-cookie",
    titre: "Qu'est-ce qu'un cookie ?",
    contenu: (
      <>
        <p>
          Un cookie est un petit fichier déposé par votre navigateur lors de la
          visite d&apos;un site. Il permet de conserver des informations
          techniques ou de préférence pendant la session ou entre les visites.
        </p>
      </>
    ),
  },
  {
    id: "cookies-necessaires",
    titre: "Cookies strictement nécessaires",
    contenu: (
      <>
        <p>
          OVYXORA utilise uniquement des cookies <strong>strictement
          nécessaires</strong> au fonctionnement du service :
        </p>
        <p>
          <strong>Cookie de session</strong> : contient le jeton de session
          signé (JWT) permettant de rester connecté. Il est <strong>httpOnly</strong>{" "}
          (inaccessible au JavaScript), sécurisé en production et lié au domaine
          du site.
        </p>
        <p>
          <strong>Cookie d&apos;organisation active</strong> : mémorise
          l&apos;organisation sélectionnée pour les utilisateurs
          multi-organisations, afin d&apos;afficher le bon espace de travail.
          Durée maximale : 30 jours, révocable à tout moment depuis le
          sélecteur d&apos;organisations.
        </p>
      </>
    ),
  },
  {
    id: "preferences",
    titre: "Préférences d'affichage",
    contenu: (
      <>
        <p>
          Le thème choisi (clair ou sombre) est mémorisé localement dans votre
          navigateur via le stockage local (localStorage), et non via un cookie
          tiers. Ces préférences ne quittent jamais votre appareil.
        </p>
      </>
    ),
  },
  {
    id: "aucun-traceur",
    titre: "Aucun cookie publicitaire ni traceur tiers",
    contenu: (
      <>
        <p>
          OVYXORA n&apos;utilise <strong>aucun</strong> cookie publicitaire,
          aucun traceur de réseau social et aucune solution de mesure
          d&apos;audience tierce déposant des cookies. Aucun consentement
          publicitaire n&apos;est donc requis pour naviguer sur le site.
        </p>
      </>
    ),
  },
  {
    id: "gestion",
    titre: "Gestion des cookies",
    contenu: (
      <>
        <p>
          Vous pouvez à tout moment supprimer les cookies existants ou bloquer
          leur dépôt depuis les paramètres de votre navigateur. Attention :
          bloquer le cookie de session empêche la connexion aux espaces
          Business et Connect.
        </p>
        <p>
          Pour toute question relative aux cookies :{" "}
          <strong>contact@ovyxora.com</strong> ou page <strong>/contact</strong>.
        </p>
      </>
    ),
  },
]

export default function CookiesPage() {
  return (
    <LegalLayout
      titre="Gestion des cookies"
      accroche="La liste exhaustive des cookies utilisés par OVYXORA — volontairement courte et sans traceurs publicitaires."
      majLe="5 décembre 2025"
      sections={SECTIONS}
    />
  )
}
