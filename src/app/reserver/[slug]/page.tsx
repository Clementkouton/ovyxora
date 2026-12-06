import { notFound } from "next/navigation"
import type { Metadata } from "next"
import { prisma } from "@/lib/prisma"
import { PublicBookingWizard } from "@/app/reserver/[slug]/reserver-client"

/**
 * ===========================================================================
 * OVYXORA — Page publique de réservation BooklyPro (/reserver/[slug])
 * ---------------------------------------------------------------------------
 * Tunnel client en 3 étapes : prestation → créneau (moteur de disponibilités)
 * → coordonnées. Aucune session requise : un compte OVYXORA Connect est créé
 * ou réutilisé pour l'e-mail fourni ; la confirmation par l'organisation
 * déclenche l'e-mail Gmail et la facture CashFlow AI.
 * ===========================================================================
 */

interface ReserverPageProps {
  params: Promise<{ slug: string }>
}

export async function generateMetadata({ params }: ReserverPageProps): Promise<Metadata> {
  const { slug } = await params
  const organization = await prisma.organization.findUnique({
    where: { slug },
    select: { name: true, isPublic: true },
  })
  if (!organization || !organization.isPublic) {
    return { title: "Réservation indisponible" }
  }
  return { title: `Réserver chez ${organization.name}` }
}

export default async function ReserverPage({ params }: ReserverPageProps) {
  const { slug } = await params

  const organization = await prisma.organization.findUnique({
    where: { slug },
    select: {
      id: true,
      name: true,
      slug: true,
      description: true,
      sector: true,
      city: true,
      country: true,
      currency: true,
      isPublic: true,
      activeModules: true,
    },
  })

  if (!organization || !organization.isPublic || !organization.activeModules.includes("BOOKLY_PRO")) {
    notFound()
  }

  const services = await prisma.service.findMany({
    where: { organizationId: organization.id, isActive: true },
    orderBy: { price: "asc" },
  })

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6">
      <PublicBookingWizard
        orgSlug={organization.slug}
        organizationName={organization.name}
        description={organization.description}
        sector={organization.sector}
        city={organization.city}
        country={organization.country}
        currency={organization.currency}
        services={services.map((service) => ({
          id: service.id,
          title: service.title,
          description: service.description,
          category: service.category,
          durationMinutes: service.durationMinutes,
          price: service.price,
          currency: service.currency,
        }))}
      />
    </div>
  )
}
