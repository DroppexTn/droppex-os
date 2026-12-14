import { Body, Query } from '@nestjs/common';
import { ApiBody, ApiQuery } from '@nestjs/swagger';
import type { z } from 'zod';
import { zodToOpenApi } from '../docs/zod-to-openapi.js';
import { ZodValidationPipe } from './zod-validation.pipe.js';

/** Applique un décorateur de méthode Swagger depuis un décorateur de paramètre. */
function onMethod(
  decorator: MethodDecorator,
  target: object,
  key: string | symbol | undefined,
): void {
  if (key === undefined) throw new Error('ZodBody / ZodQuery : à placer sur une méthode');
  decorator(target, key, Object.getOwnPropertyDescriptor(target, key)!);
}

/**
 * Corps de la requête validé **et** décrit dans Swagger avec le même schéma Zod (règle d'or n° 8) :
 *
 *   signIn(@ZodBody(LoginBodySchema) body: LoginBody)
 *
 * Toujours préférer à `@Body(new ZodValidationPipe(...))`, qui n'apparaît pas dans /docs.
 */
export function ZodBody(schema: z.ZodType): ParameterDecorator {
  return (target, key, index) => {
    Body(new ZodValidationPipe(schema))(target, key, index);
    onMethod(
      ApiBody({
        // Un schéma qui accepte l'absence de corps (`.default({})`) le rend facultatif
        required: !schema.safeParse(undefined).success,
        schema: zodToOpenApi(schema, 'input'),
      }),
      target,
      key,
    );
  };
}

/**
 * Paramètres de requête (`?a=…&b=…`) validés et décrits un par un dans Swagger.
 * Le schéma est un objet Zod de champs simples.
 */
export function ZodQuery(schema: z.ZodType): ParameterDecorator {
  return (target, key, index) => {
    Query(new ZodValidationPipe(schema))(target, key, index);
    const openApi = zodToOpenApi(schema, 'input');
    const required = new Set(openApi.required ?? []);
    for (const [name, property] of Object.entries(openApi.properties ?? {})) {
      onMethod(ApiQuery({ name, required: required.has(name), schema: property }), target, key);
    }
  };
}
