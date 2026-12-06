import type { Metadata } from "next"
import { LegalLayout, type SectionLegale } from "../legal-layout"

/**
 * OVYXORA — Mentions légales du site public.
 * Éditeur : KOUTON Clément / OVYXORA — Hébergement : Vercel & Neon.
 */
export const metadata: Metadata = {
  title: "Mentions légales",
  description:
    "Mentions légales du site OVYXORA : éditeur, hébergement (Vercel & Neon), propriété intellectuelle et contact.",
}

const SECTIONS: SectionLegale[] = [
  {
    id: "editeur",
    titre: "Éditeur du site",
    contenu: (
      <>
        <p>
          Le site <strong>ovyxora.vercel.app</strong> est édité et exploité par{" "}
          <strong>KOUTON Clément</strong>, agissant sous la marque{" "}
          <strong>OVYXORA</strong>.
        </p>
        <p>
          Contact de l&apos;éditeur : <strong>contact@ovyxora.com</strong> —
          Présence : <strong>Dakar · Abidjan · Paris</strong>.
        </p>
        <p>
          Directeur de la publication : <strong>KOUTON Clément</strong>,
          fondateur d&apos;OVYXORA.
        </p>
      </>
    ),
  },
  {
    id: "hebergement",
    titre: "Hébergement",
    contenu: (
      <>
        <p>
          Le site est hébergé par <strong>Vercel Inc.</strong> (440 N Barranca
          Ave #4133, Covina, CA 91723, États-Unis — vercel.com), via son réseau
          mondial de diffusion (CDN).
        </p>
        <p>
          Les données de l&apos;application sont stockées sur une base de
          données PostgreSQL managée par <strong>Neon Inc.</strong> (neon.tech),
          avec chiffrement au repos et en transit.
        </p>
        <p>
          Les e-mails transactionnels (accusés de réception, invitations,
          relances) sont expédiés au moyen du service SMTP{" "}
          <strong>Gmail / Google Workspace</strong> de l&apos;éditeur.
        </p>
      </>
    ),
  },
  {
    id: "propriete-intellectuelle",
    titre: "Propriété intellectuelle",
    contenu: (
      <>
        <p>
          L&apos;ensemble des éléments du site — marque OVYXORA, logotype,
          textes, illustrations, interfaces, code source — est protégé par le
          droit d&apos;auteur et le droit des marques.
        </p>
        <p>
          Toute reproduction, adaptation ou exploitation, totale ou partielle,
          sans autorisation écrite préalable de l&apos;éditeur est interdite.
        </p>
        <p>
          Les libellés « Talent AI », « CashFlow AI », « BooklyPro » et
          « OVYXORA AI » désignent les modules de la plateforme OVYXORA.
        </p>
      </>
    ),
  },
  {
    id: "donnees-personnelles",
    titre: "Données personnelles",
    contenu: (
      <>
        <p>
          Les traitements de données personnelles réalisés dans le cadre du
          site sont détaillés dans notre{" "}
          <strong>Politique de confidentialité</strong> (page{" "}
          <strong>/legal/confidentialite</strong>).
        </p>
        <p>
          L&apos;utilisation des cookies est décrite dans la page{" "}
          <strong>Gestion des cookies</strong> (/legal/cookies).
        </p>
      </>
    ),
  },
  {
    id: "responsabilite",
    titre: "Responsabilité",
    contenu: (
      <>
        <p>
          L&apos;éditeur s&apos;efforce d&apos;assurer l&apos;exactitude des
          informations publiées mais ne peut garantir l&apos;absence d&apos;erreurs
          ou d&apos;omissions : les informations sont fournies à titre indicatif.
        </p>
        <p>
          L&apos;éditeur ne saurait être tenu responsable des interruptions
          temporaires du service dues à la maintenance, à la saturation des
          réseaux ou à des causes extérieures (défaillances d&apos;hébergeur,
          force majeure).
        </p>
      </>
    ),
  },
  {
    id: "droit-applicable",
    titre: "Droit applicable et contact",
    contenu: (
      <>
        <p>
          Les présentes mentions légales sont soumises au droit applicable au
          siège de l&apos;exploitant ; en cas de litige, une solution amiable
          sera recherchée en priorité avant toute action contentieuse.
        </p>
        <p>
          Pour toute question : <strong>contact@ovyxora.com</strong> ou via la
          page <strong>/contact</strong> — réponse sous 24 h ouvrées.
        </p>
      </>
    ),
  },
]

export default function MentionsLegalesPage() {
  return (
    <LegalLayout
      titre="Mentions légales"
      accroche="Informations légales relatives à l'édition, l'hébergement et l'exploitation du site public OVYXORA."
      majLe="5 décembre 2025"
      sections={SECTIONS}
    />
  )
}
