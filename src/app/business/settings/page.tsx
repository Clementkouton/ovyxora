import { getActiveWorkspace } from "@/lib/workspace-context"
import { requireBusinessMembership } from "@/lib/session"
import { SettingsView } from "@/app/business/settings/settings-client"

/**
 * ===========================================================================
 * OVYXORA — Page Paramètres de l'organisation (LOT 3)
 * ---------------------------------------------------------------------------
 * Identité de la structure, horaires d'ouverture (utilisés par BooklyPro),
 * devise de facturation, activation des modules et visibilité publique.
 * Réservée aux détenteurs de la permission `manage_org`.
 * ===========================================================================
 */

export const metadata = { title: "Paramètres" }

export default async function SettingsPage() {
  const workspace = await getActiveWorkspace({ redirectTo: "/business/settings" })
  const guard = await requireBusinessMembership(workspace.organization.id, {
    permission: "manage_org",
  })

  const organization = guard.membership.organization

  let hours: Array<{ day: string; enabled: boolean; openTime: string; closeTime: string }> = []
  try {
    const parsed = JSON.parse(organization.businessHours) as Record<
      string,
      { enabled?: boolean; openTime?: string; closeTime?: string }
    >
    hours = Object.entries(parsed).map(([day, value]) => ({
      day,
      enabled: Boolean(value?.enabled),
      openTime: value?.openTime ?? "09:00",
      closeTime: value?.closeTime ?? "18:00",
    }))
  } catch {
    hours = []
  }

  return <SettingsView
    organizationId={organization.id}
    organizationSlug={organization.slug}
    initialName={organization.name}
    initialDescription={organization.description ?? ""}
    initialSector={organization.sector ?? ""}
    initialCity={organization.city ?? ""}
    initialCountry={organization.country ?? ""}
    initialCurrency={organization.currency}
    initialHours={hours}
    activeModules={organization.activeModules}
    isPublic={organization.isPublic}
    plan={organization.plan}
  />
}
