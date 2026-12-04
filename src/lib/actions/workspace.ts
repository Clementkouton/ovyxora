"use server"

import { cookies } from "next/headers"
import { prisma } from "@/lib/prisma"
import { getCurrentUser } from "@/lib/session"
import { ACTIVE_ORG_COOKIE } from "@/lib/workspace-context"

/**
 * OVYXORA — Sélection de l'organisation active (sélecteur du shell Business).
 * L'organisation choisie est mémorisée dans un cookie httpOnly pour 30 jours.
 */

export async function setActiveOrganizationAction(organizationId: string): Promise<{ ok: boolean; error?: string }> {
  const user = await getCurrentUser()
  if (!user) {
    return { ok: false, error: "Session expirée ou absente. Veuillez vous reconnecter." }
  }

  const membership = await prisma.organizationMember.findUnique({
    where: { userId_organizationId: { userId: user.id, organizationId } },
    select: { id: true, isActive: true },
  })
  if (!membership || !membership.isActive) {
    return { ok: false, error: "Vous n'êtes pas membre actif de cette organisation." }
  }

  const cookieStore = await cookies()
  cookieStore.set({
    name: ACTIVE_ORG_COOKIE,
    value: organizationId,
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  })

  return { ok: true }
}
