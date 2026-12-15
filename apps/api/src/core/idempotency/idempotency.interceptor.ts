import {
  type CallHandler,
  type ExecutionContext,
  Inject,
  Injectable,
  type NestInterceptor,
  StreamableFile,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request, Response } from 'express';
import { catchError, from, mergeMap, type Observable, of, throwError } from 'rxjs';
import type { Principal } from '../auth/principal.js';
import { DomainError } from '../errors/domain-error.js';
import { toProblem } from '../errors/problem-details.filter.js';
import { IdempotencyErrors } from './idempotency-errors.js';
import { type IdempotencyReservation, IdempotencyStore } from './idempotency.store.js';
import { IDEMPOTENT, type IdempotentOptions } from './idempotent.decorator.js';
import {
  IDEMPOTENCY_HEADER,
  IDEMPOTENT_REPLAYED_HEADER,
  idempotencyScope,
  isIdempotencyKey,
  requestHash,
} from './request-fingerprint.js';

/**
 * Refus métier enregistrés comme réponse : la même clé les renvoie (conflit, règle refusée).
 * Toute autre erreur (données invalides, droits, introuvable, 5xx) libère la clé : l'action n'a rien
 * changé et une nouvelle tentative la refera.
 */
const STORED_ERROR_STATUSES = new Set([409, 422]);

/**
 * Anti-doublon des routes `@Idempotent` (DAT §6 étape 4) : après le contrôle du droit, avant la
 * validation et l'action. Enregistré pour toute l'API (`APP_INTERCEPTOR`), sans effet ailleurs.
 */
@Injectable()
export class IdempotencyInterceptor implements NestInterceptor {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(IdempotencyStore) private readonly store: IdempotencyStore,
  ) {}

  async intercept(context: ExecutionContext, next: CallHandler): Promise<Observable<unknown>> {
    const options = this.reflector.get<IdempotentOptions | undefined>(
      IDEMPOTENT,
      context.getHandler(),
    );
    if (!options || context.getType() !== 'http') return next.handle();

    const http = context.switchToHttp();
    const request = http.getRequest<Request & { principal?: Principal }>();
    const response = http.getResponse<Response>();
    const key = request.header(IDEMPOTENCY_HEADER);
    if (key === undefined) {
      if (options.required) throw IdempotencyErrors.required();
      return next.handle();
    }
    if (!isIdempotencyKey(key)) throw IdempotencyErrors.invalid();
    // Portée par utilisateur : jamais la réponse d'un autre
    if (!request.principal) throw new Error('@Idempotent demande une route authentifiée');

    const route = (request.route as { path?: string } | undefined)?.path ?? request.path;
    const scope = idempotencyScope(request.principal.userId, request.method, route);
    const outcome = await this.store.reserve(
      scope,
      key.toLowerCase(),
      requestHash({ path: request.path, query: request.query, body: request.body as unknown }),
    );

    switch (outcome.kind) {
      case 'reused':
        throw IdempotencyErrors.reused();
      case 'in-progress':
        throw IdempotencyErrors.inProgress();
      case 'replay': {
        response.setHeader(IDEMPOTENT_REPLAYED_HEADER, 'true');
        const stored = outcome.response;
        if ('problem' in stored) {
          const { problem, headers } = stored;
          throw new DomainError(
            problem.code,
            problem.status,
            problem.title,
            problem.errors,
            headers,
          );
        }
        response.status(stored.status);
        return of(stored.body);
      }
      case 'reserved':
        return this.run(next, response, outcome.reservation);
    }
  }

  private run(
    next: CallHandler,
    response: Response,
    reservation: IdempotencyReservation,
  ): Observable<unknown> {
    return next.handle().pipe(
      mergeMap(async (body: unknown) => {
        if (body instanceof StreamableFile) {
          await this.store.release(reservation);
          return body;
        }
        // Statut de la route (@HttpCode ou 201 d'un POST), posé par Nest avant l'intercepteur
        await this.store.complete(reservation, { status: response.statusCode, body: body ?? null });
        return body;
      }),
      catchError((error: unknown) =>
        from(this.settleError(reservation, error)).pipe(mergeMap(() => throwError(() => error))),
      ),
    );
  }

  private async settleError(reservation: IdempotencyReservation, error: unknown): Promise<void> {
    const { problem, headers } = toProblem(error);
    if (STORED_ERROR_STATUSES.has(problem.status)) {
      await this.store.complete(reservation, { status: problem.status, problem, headers });
    } else {
      await this.store.release(reservation);
    }
  }
}
