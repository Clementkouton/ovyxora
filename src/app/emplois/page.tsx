import Link from "next/link"
import type { Metadata } from "next"
import { Briefcase, MapPin, SearchX } from "lucide-react"
import { prisma } from "@/lib/prisma"
import { formatCurrency, formatDate } from "@/lib/format"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"

/**
 * ===========================================================================
 * OVYXORA — Offres d'emploi publiques OVYXORA Connect (LOT 7)
 * ---------------------------------------------------------------------------
 * Toutes les offres PUBLISHED des organisations publiques avec Talent AI
 * activé. Chaque offre renvoie à sa page de candidature avec scoring IA.
 * ===========================================================================
 */

export const metadata = { title: "Offres d'emploi" }

// Les offres dépendent de la base : rendu à la demande (aucune requête Prisma
// au moment du build — indispensable sur Vercel où .env n'est pas committé).
export const dynamic = "force-dynamic"

export default async function EmploisPage() {
  const offers = await prisma.jobOffer.findMany({
    where: {
      status: "PUBLISHED",
      organization: { isPublic: true, activeModules: { contains: "TALENT_AI" } },
    },
    include: {
      organization: { select: { name: true, city: true, country: true, sector: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 60,
  })

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-10 sm:px-6">
      <div className="flex flex-col gap-2">
        <p className="text-xs font-bold uppercase tracking-[0.25em] text-amber-600">OVYXORA Connect</p>
        <h1 className="text-2xl font-bold sm:text-3xl">Offres d&apos;emploi</h1>
        <p className="text-sm text-muted-foreground">
          {offers.length} offre{offers.length > 1 ? "s" : ""} publiée{offers.length > 1 ? "s" : ""} par les
          organisations OVYXORA. Chaque CV déposé est analysé automatiquement par l&apos;IA.
        </p>
      </div>

      {offers.length === 0 ? (
        <Card className="mt-8">
          <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
            <span className="flex size-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
              <SearchX className="size-6" />
            </span>
            <p className="text-sm font-semibold">Aucune offre publiée pour le moment</p>
            <p className="max-w-md text-sm text-muted-foreground">
              Revenez bientôt : les organisations OVYXORA publient de nouvelles offres chaque semaine.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          {offers.map((offer) => (
            <Link key={offer.id} href={`/emplois/${offer.id}`} className="group">
              <Card className="h-full transition-all group-hover:border-amber-400/70 group-hover:shadow-sm">
                <CardHeader>
                  <CardTitle className="flex items-start justify-between gap-2 text-base leading-snug">
                    {offer.title}
                    <Badge variant="outline">{offer.contractType}</Badge>
                  </CardTitle>
                  <CardDescription>
                    {offer.organization.name}
                    {offer.organization.sector ? ` · ${offer.organization.sector}` : ""}
                  </CardDescription>
                </CardHeader>
                <CardContent className="flex flex-col gap-2 text-sm text-muted-foreground">
                  <p className="flex items-center gap-1.5">
                    <MapPin className="size-3.5" />
                    {offer.location ?? (offer.organization.city ? `${offer.organization.city}, ${offer.organization.country ?? ""}` : "À distance")}
                  </p>
                  {offer.salaryMin != null || offer.salaryMax != null ? (
                    <p className="flex items-center gap-1.5">
                      <Briefcase className="size-3.5" />
                      {offer.salaryMin != null ? formatCurrency(offer.salaryMin, "FCFA") : ""}
                      {offer.salaryMin != null && offer.salaryMax != null ? " – " : ""}
                      {offer.salaryMax != null ? formatCurrency(offer.salaryMax, "FCFA") : ""}
                    </p>
                  ) : null}
                  <p className="text-xs">Publiée le {formatDate(offer.createdAt)}</p>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
