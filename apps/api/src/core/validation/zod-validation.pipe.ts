import { type PipeTransform } from '@nestjs/common';
import type { z } from 'zod';
import { Errors } from '../errors/domain-error.js';

/**
 * Valide le corps, la requête ou un paramètre avec un schéma Zod (règle d'or n° 8).
 * Les schémas d'entrée sont des `z.strictObject` : un champ inconnu est refusé (DAT §6).
 * Le message ne recopie jamais la valeur reçue.
 *
 *   @Param('id', new ZodValidationPipe(IdParamSchema)) id: string
 *
 * Corps et requête : `@ZodBody(Schema)` et `@ZodQuery(Schema)` (`zod-params.ts`), qui valident et décrivent
 * aussi la route dans Swagger.
 */
export class ZodValidationPipe<T extends z.ZodType> implements PipeTransform<unknown, z.output<T>> {
  constructor(private readonly schema: T) {}

  transform(value: unknown): z.output<T> {
    const result = this.schema.safeParse(value);
    if (result.success) return result.data;
    throw Errors.validation(
      result.error.issues.map((issue) => ({
        path: issue.path.map(String).join('.'),
        // Code Zod stable (too_small, unrecognized_keys…), traduit par ProblemDetailsFilter et les applications
        code: issue.code,
        message: issue.code === 'unrecognized_keys' ? 'champ inconnu' : issue.message,
      })),
    );
  }
}
