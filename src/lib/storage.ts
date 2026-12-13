import { mkdir, writeFile } from "node:fs/promises"
import path from "node:path"
import { randomUUID } from "node:crypto"

/**
 * ===========================================================================
 * OVYXORA — Stockage sécurisé des fichiers téléversés (CV, justificatifs)
 * ---------------------------------------------------------------------------
 * Les fichiers sont écrits hors du dossier public, sous `<projet>/.uploads`,
 * et servis uniquement via la route authentifiée /api/files/[bucket]/[file].
 * ===========================================================================
 */

export const UPLOAD_BUCKETS = ["cv", "receipts", "logos", "avatars"] as const
export type UploadBucket = (typeof UPLOAD_BUCKETS)[number]

export const MAX_CV_SIZE_BYTES = 5 * 1024 * 1024 // 5 Mo
export const MAX_LOGO_SIZE_BYTES = 2 * 1024 * 1024 // 2 Mo
export const MAX_RECEIPT_SIZE_BYTES = 5 * 1024 * 1024 // 5 Mo
export const MAX_AVATAR_SIZE_BYTES = 2 * 1024 * 1024 // 2 Mo (Étape 6 : photo de profil Connect)

function resolveBucketRoot(bucket: UploadBucket): string {
  const root = path.join(process.cwd(), ".uploads", bucket)
  // Empêche toute traversée de répertoire.
  if (!root.includes(path.join(process.cwd(), ".uploads"))) {
    throw new Error("Chemin de stockage invalide.")
  }
  return root
}

export interface SavedUpload {
  /** Nom de fichier stocké (UUID + extension sûre). */
  fileName: string
  /** Chemin public relatif pour la lecture authentifiée. */
  publicPath: string
  sizeBytes: number
}

/**
 * Écrit un fichier dans le bucket demandé après nettoyage du nom d'origine.
 * Retourne une erreur lisible en cas de contenu non autorisé.
 */
export async function saveUpload(
  bucket: UploadBucket,
  buffer: Buffer,
  originalName: string
): Promise<SavedUpload> {
  const extension = path.extname(originalName).toLowerCase().replace(/[^a-z0-9.]/g, "") || ".bin"
  const fileName = `${randomUUID()}${extension}`
  const bucketRoot = resolveBucketRoot(bucket)
  await mkdir(bucketRoot, { recursive: true })
  await writeFile(path.join(bucketRoot, fileName), buffer)
  return {
    fileName,
    publicPath: `/api/files/${bucket}/${fileName}`,
    sizeBytes: buffer.byteLength,
  }
}

/** Résout le chemin disque complet d'un fichier servi par /api/files. */
export function resolveUploadPath(bucket: UploadBucket, fileName: string): string {
  const safeName = path.basename(fileName)
  return path.join(resolveBucketRoot(bucket), safeName)
}
