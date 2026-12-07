import type { SchemaObject } from '@nestjs/swagger';
import { z } from 'zod';

/**
 * Convertit un schéma Zod en schéma OpenAPI 3.0 pour @nestjs/swagger.
 * Le format est écrit une seule fois, en Zod (règle d'or n° 8, DAT §8).
 */
export function zodToOpenApi(schema: z.ZodType): SchemaObject {
  const { $schema: _, ...openApi } = z.toJSONSchema(schema, { target: 'openapi-3.0', io: 'output' });
  return openApi as SchemaObject;
}
