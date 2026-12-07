import { PrismaClient } from '@prisma/client'

/**
 * OVYXORA — Instance singleton PrismaClient partagée entre tous les modules.
 *
 * Connectée exclusivement à PostgreSQL (Neon) via process.env.DATABASE_URL
 * (voir prisma/schema.prisma : provider = "postgresql"). Aucun adaptateur
 * SQLite n'est chargé — aucun driver better-sqlite3 / libsql n'est importé.
 *
 * Bonnes pratiques appliquées :
 *  - une seule instance réutilisée en développement (hot reload) ;
 *  - journalisation limitée aux avertissements et erreurs SQL ;
 *  - aucune fuite de connexion entre les requêtes.
 */
const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined
}

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log:
      process.env.NODE_ENV === 'development'
        ? ['warn', 'error']
        : ['error'],
  })

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma
}

export default prisma
