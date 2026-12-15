import { describe, expect, it } from 'vitest';
import { IdempotencyAttempt, idempotent, isOutcomeUnknown, newIdempotencyKey } from './idempotency';
import { ApiProblem } from './problem';

describe('DAT §12 anti-doublon côté client', () => {
  it('une clé est un UUID v4, différent à chaque appel', () => {
    const a = newIdempotencyKey();
    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(newIdempotencyKey()).not.toBe(a);
    expect(idempotent(a)).toEqual({ headers: { 'Idempotency-Key': a } });
  });

  it('la clé est gardée quand l’issue est inconnue, remplacée après une réponse', () => {
    expect(isOutcomeUnknown(ApiProblem.network())).toBe(true);
    expect(isOutcomeUnknown(new ApiProblem(503, 'SERVICE_UNAVAILABLE', ''))).toBe(true);
    expect(isOutcomeUnknown(new ApiProblem(409, 'IDEMPOTENCY_REQUEST_IN_PROGRESS', ''))).toBe(true);
    expect(isOutcomeUnknown(new ApiProblem(409, 'USER_IDENTIFIER_TAKEN', ''))).toBe(false);
    expect(isOutcomeUnknown(new ApiProblem(400, 'VALIDATION_FAILED', ''))).toBe(false);
    expect(isOutcomeUnknown(new Error('autre'))).toBe(false);
  });

  it('une tentative garde sa clé après une coupure, en change après une réponse', () => {
    const attempt = new IdempotencyAttempt();
    const first = attempt.key();
    expect(attempt.key()).toBe(first);
    attempt.settle(ApiProblem.network());
    expect(attempt.key()).toBe(first);
    attempt.settle(new ApiProblem(422, 'ACCOUNT_UNDERAGE', ''));
    const second = attempt.key();
    expect(second).not.toBe(first);
    attempt.settle();
    expect(attempt.key()).not.toBe(second);
  });
});
