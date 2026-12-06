import { NextResponse, type NextRequest } from "next/server"
import { readFile, stat } from "node:fs/promises"
import { prisma } from "@/lib/prisma"
import { getCurrentUser } from "@/lib/session"
import { hasPermission, isMemberRole } from "@/lib/rbac-core"
import { UPLOAD_BUCKETS, resolveUploadPath, type UploadBucket } from "@/lib/storage"

/**
 * ===========================================================================
 * OVYXORA — Service des fichiers stockés (CV, justificatifs, logos)
 * ---------------------------------------------------------------------------
 * Règles d'accès :
 *   - logos : public (identité visible des organisations) ;
 *   - receipts : utilisateur connecté ;
 *   - cv : propriétaire du CV, ou membre RH/Admin/Owner d'une organisation
 *     recevant une candidature liée à ce CV.
 * ===========================================================================
 */

const MIME_BY_EXTENSION: Record<string, string> = {
  ".pdf": "application/pdf",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
}

const CONTENT_DISPOSITION_INLINE = "inline"

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ bucket: string; file: string }> }
) {
  const { bucket, file } = await context.params

  if (!UPLOAD_BUCKETS.includes(bucket as UploadBucket)) {
    return NextResponse.json({ error: "Type de fichier inconnu." }, { status: 404 })
  }
  const uploadBucket = bucket as UploadBucket

  // Nom strictement sûr (anti-traversée).
  const safeName = file.replace(/[^a-zA-Z0-9._-]/g, "")
  if (!safeName || safeName.startsWith(".")) {
    return NextResponse.json({ error: "Nom de fichier invalide." }, { status: 400 })
  }

  const user = await getCurrentUser()

  if (uploadBucket === "receipts" && !user) {
    return NextResponse.json({ error: "Accès réservé aux utilisateurs connectés." }, { status: 401 })
  }

  if (uploadBucket === "cv") {
    let allowed = false
    if (user) {
      // Propriétaire du CV (profil) ?
      const owner = await prisma.user.findFirst({
        where: { cvUrl: `/api/files/cv/${safeName}`, id: user.id },
        select: { id: true },
      })
      if (owner) {
        allowed = true
      } else {
        // Membre avec hr_read dans une organisation ayant reçu ce CV ?
        const application = await prisma.application.findFirst({
          where: { cvUrl: `/api/files/cv/${safeName}` },
          select: { organizationId: true },
        })
        if (application) {
          const membership = await prisma.organizationMember.findUnique({
            where: { userId_organizationId: { userId: user.id, organizationId: application.organizationId } },
            select: { role: true, isActive: true },
          })
          allowed = Boolean(
            membership?.isActive && isMemberRole(membership.role) && hasPermission(membership.role, "hr_read")
          )
        }
      }
    }
    if (!allowed) {
      return NextResponse.json({ error: "Accès au CV non autorisé." }, { status: 403 })
    }
  }

  const filePath = resolveUploadPath(uploadBucket, safeName)
  try {
    await stat(filePath)
  } catch {
    return NextResponse.json({ error: "Fichier introuvable." }, { status: 404 })
  }

  const buffer = await readFile(filePath)
  const extension = safeName.slice(safeName.lastIndexOf(".")).toLowerCase()
  const contentType = MIME_BY_EXTENSION[extension] ?? "application/octet-stream"

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Content-Disposition": `${CONTENT_DISPOSITION_INLINE}; filename="${safeName}"`,
      "Cache-Control": "private, max-age=300",
    },
  })
}
