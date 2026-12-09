import { Prisma } from '../../generated/prisma/client.js';

/** Contrainte d'unicité violée (code, e-mail ou téléphone déjà pris). */
export function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}
