import { notFound } from "next/navigation"
import type { Metadata } from "next"
import { Briefcase, Building2, MapPin } from "lucide-react"
import { prisma } from "@/lib/prisma"
import { formatCurrency, formatDate } from "@/lib/format"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { ApplyForm } from "@/app/emplois/[id]/apply-form"

/**
 * ===========================================================================
 * OVYXORA — Détail d'une offre + formulaire de candidature publique (LOT 7)
 * ---------------------------------------------------------------------------
 * Offre publiée par une organisation publique : description, prérequis,
 * rémunération et candidature avec CV PDF analysé par l'IA.
 * ===========================================================================
 */

interface OfferDetailPageProps {
  params: Promise<{ id: string }>
}

export async function generateMetadata({ params }: OfferDetailPageProps): Promise<Metadata> {
  const { id } = await params
  const offer = await prisma.jobOffer.findUnique({
    where: { id },
    select: { title: true, organization: { select: { name: true } } },
  })
  if (!offer) return { title: "Offre introuvable" }
  return { title: `${offer.title} — ${offer.organization.name}` }
}

export default async function OfferDetailPage({ params }: OfferDetailPageProps) {
  const { id } = await params

  const offer = await prisma.jobOffer.findUnique({
    where: { id },
    include: {
      organization: { select: { name: true, sector: true, city: true, country: true, isPublic: true, activeModules: true } },
    },
  })

  if (!offer || offer.status !== "PUBLISHED" || !offer.organization.isPublic || !offer.organization.activeModules.includes("TALENT_AI")) {
    notFound()
  }

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 px-4 py-10 sm:px-6">
      <div className="flex flex-col gap-2">
        <p className="text-xs font-bold uppercase tracking-[0.25em] text-amber-600">OVYXORA Connect — Talent AI</p>
        <h1 className="text-2xl font-bold sm:text-3xl">{offer.title}</h1>
        <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <Badge variant="outline">{offer.contractType}</Badge>
          <span className="flex items-center gap-1">
            <Building2 className="size-3.5" />
            {offer.organization.name}
            {offer.organization.sector ? ` · ${offer.organization.sector}` : ""}
          </span>
          <span className="flex items-center gap-1">
            <MapPin className="size-3.5" />
            {offer.location ?? (offer.organization.city ? `${offer.organization.city}, ${offer.organization.country ?? ""}` : "À distance")}
          </span>
          <span>· Publiée le {formatDate(offer.createdAt)}</span>
        </div>
        {offer.salaryMin != null || offer.salaryMax != null ? (
          <p className="flex items-center gap-1.5 text-sm font-semibold text-primary">
            <Briefcase className="size-4" />
            {offer.salaryMin != null ? formatCurrency(offer.salaryMin, "FCFA") : "Rémunération"}
            {offer.salaryMin != null && offer.salaryMax != null ? " – " : ""}
            {offer.salaryMax != null ? formatCurrency(offer.salaryMax, "FCFA") : ""}
          </p>
        ) : null}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Description du poste</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="whitespace-pre-line text-sm leading-relaxed">{offer.description}</p>
        </CardContent>
      </Card>

      {offer.requirements && offer.requirements.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Prérequis</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="whitespace-pre-line text-sm leading-relaxed">{offer.requirements}</p>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Postuler en 2 minutes</CardTitle>
          <CardDescription>
            Votre CV PDF est analysé automatiquement par l&apos;IA : score sur 100, points forts et
            points de vigilance transmis au recruteur.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ApplyForm offerId={offer.id} />
        </CardContent>
      </Card>
    </div>
  )
}
