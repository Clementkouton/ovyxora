import type { ReactNode } from "react"
import { requirePlatformStaff } from "@/lib/admin-session"
import { AdminShell } from "@/components/admin/admin-shell"

/**
 * ===========================================================================
 * OVYXORA — Coquille de l'administration plateforme (Étape 2)
 * ---------------------------------------------------------------------------
 * Garde-fou unique des pages /admin/* : session staff plateforme valide
 * (SUPER_ADMIN ou SUPPORT_ADMIN, compte ACTIVE). Le middleware Edge ne
 * vérifie que la présence d'une session ; le rôle est contrôlé ici en base.
 * Les capacités fines sont revérifiées dans chaque page et chaque action.
 * ===========================================================================
 */

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const staff = await requirePlatformStaff()

  return (
    <AdminShell
      staff={{
        name: staff.name,
        email: staff.email,
        avatarUrl: staff.avatarUrl,
        roleLabel: staff.roleLabel,
        isSuperAdmin: staff.platformRole === "SUPER_ADMIN",
      }}
    >
      {children}
    </AdminShell>
  )
}
