import { NotFoundException } from '@nestjs/common';
import { z } from 'zod';
import { describe, expect, it } from 'vitest';
import { ZodValidationPipe } from '../validation/zod-validation.pipe.js';
import { DomainError, Errors } from './domain-error.js';
import { toProblem } from './problem-details.filter.js';

describe('DAT §6 problem+json', () => {
  it('garde le code stable d’une erreur métier et ses en-têtes', () => {
    const { problem, headers } = toProblem(Errors.rateLimited(30), '/api/v1/auth/login');
    expect(problem).toMatchObject({
      status: 429,
      code: 'RATE_LIMITED',
      instance: '/api/v1/auth/login',
    });
    expect(headers).toEqual({ 'Retry-After': '30' });
  });

  it('traduit une erreur HTTP de Nest en code stable', () => {
    expect(toProblem(new NotFoundException()).problem).toMatchObject({
      status: 404,
      code: 'NOT_FOUND',
    });
  });

  it('ne révèle jamais le détail d’une erreur inattendue', () => {
    const { problem } = toProblem(new Error('connexion postgres://user:secret@host refusée'));
    expect(problem).toEqual({
      type: 'about:blank',
      title: 'Erreur interne',
      status: 500,
      code: 'INTERNAL_ERROR',
      instance: undefined,
    });
  });
});

describe('DAT §6 validation Zod', () => {
  const pipe = new ZodValidationPipe(z.strictObject({ name: z.string().min(2) }));

  it('refuse un champ inconnu sans recopier la valeur reçue', () => {
    try {
      pipe.transform({ name: 'ok', role: 'SUPER_ADMIN' });
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(DomainError);
      expect((error as DomainError).errors).toEqual([
        { path: '', code: 'unrecognized_keys', message: 'champ inconnu' },
      ]);
      expect(JSON.stringify((error as DomainError).errors)).not.toContain('SUPER_ADMIN');
    }
  });

  it('renvoie la valeur validée', () => {
    expect(pipe.transform({ name: 'ok' })).toEqual({ name: 'ok' });
  });
});
