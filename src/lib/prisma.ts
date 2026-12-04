import { PrismaClient } from '@prisma/client'

/**
 * OVYXORA — Instance singleton PrismaClient partagée entre tous les modules.
 *
 * Optimisée pour l'exécution du sandbox (SQLite). Lors de la migration vers
 * PostgreSQL Neon Serverless (@neondatabase/serverless), cette même instance
 * sera reconstruite via le driver Neon sans modifier les appels métier.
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
