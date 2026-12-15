import { applyDecorators, SetMetadata } from '@nestjs/common';
import { ApiHeader } from '@nestjs/swagger';
import { IDEMPOTENCY_HEADER } from './request-fingerprint.js';

export const IDEMPOTENT = 'droppex:idempotent';

export interface IdempotentOptions {
  /**
   * Clé obligatoire (400 `IDEMPOTENCY_KEY_REQUIRED` sans elle) : tous les `POST` de l'application
   * Livreur, des intégrations, des postes de scan et toute action financière (DAT §8).
   */
  required: boolean;
}

/**
 * Route anti-doublon (DAT §6 étape 4, §12) : une requête qui porte un `Idempotency-Key` déjà vu
 * reçoit la première réponse telle quelle, sans que l'action soit refaite. Déclare l'en-tête dans
 * OpenAPI. Route authentifiée et à corps JSON seulement.
 */
export const Idempotent = (options: IdempotentOptions) =>
  applyDecorators(
    SetMetadata(IDEMPOTENT, options),
    ApiHeader({
      name: IDEMPOTENCY_HEADER,
      required: options.required,
      description:
        'UUID créé par le client, un par tentative d’action : la même clé renvoie la première réponse',
      schema: { type: 'string', format: 'uuid' },
    }),
  );
