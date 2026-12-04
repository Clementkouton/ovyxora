import { prisma } from '@/lib/prisma'

/**
 * OVYXORA — Accès base de données.
 * Le singleton canonique vit dans src/lib/prisma.ts ; ce module conserve
 * l'alias historique `db` pour l'ensemble du code métier.
 */
export const db = prisma

export default prisma
