import type { SchemaObject } from '@nestjs/swagger';
import { z } from 'zod';

/**
 * Convertit un schéma Zod en schéma OpenAPI 3.0 pour @nestjs/swagger.
 * Le format est écrit une seule fois, en Zod (règle d'or n° 8, DAT §8).
 */
export function zodToOpenApi(
  schema: z.ZodType,
  /** `input` pour ce que le client envoie (corps, requête), `output` pour les réponses */
  io: 'input' | 'output' = 'output',
): SchemaObject {
  const { $schema: _, ...openApi } = z.toJSONSchema(schema, { target: 'openapi-3.0', io });
  return openApi as SchemaObject;
}
