import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { DomainError, type FieldProblem } from './domain-error.js';

/** Corps `application/problem+json` (RFC 9457) avec un `code` stable (DAT §6, §8). */
export interface ProblemDetails {
  type: string;
  title: string;
  status: number;
  code: string;
  detail?: string;
  instance?: string;
  errors?: FieldProblem[];
}

const CODE_BY_STATUS: Record<number, string> = {
  400: 'BAD_REQUEST',
  401: 'AUTH_REQUIRED',
  403: 'PERMISSION_DENIED',
  404: 'NOT_FOUND',
  405: 'METHOD_NOT_ALLOWED',
  409: 'CONFLICT',
  413: 'PAYLOAD_TOO_LARGE',
  415: 'UNSUPPORTED_MEDIA_TYPE',
  422: 'BUSINESS_RULE_VIOLATED',
  429: 'RATE_LIMITED',
  503: 'SERVICE_UNAVAILABLE',
};

/** Transforme une erreur en problème, sans jamais exposer de détail technique. */
export function toProblem(
  error: unknown,
  instance?: string,
): {
  problem: ProblemDetails;
  headers: Record<string, string>;
} {
  if (error instanceof DomainError) {
    return {
      problem: {
        type: 'about:blank',
        title: error.message,
        status: error.status,
        code: error.code,
        instance,
        ...(error.errors ? { errors: error.errors } : {}),
      },
      headers: error.headers ?? {},
    };
  }
  if (error instanceof HttpException) {
    const status = error.getStatus();
    return {
      problem: {
        type: 'about:blank',
        title: HttpStatus[status]?.replaceAll('_', ' ').toLowerCase() ?? 'error',
        status,
        code: CODE_BY_STATUS[status] ?? (status >= 500 ? 'INTERNAL_ERROR' : 'BAD_REQUEST'),
        instance,
      },
      headers: {},
    };
  }
  return {
    problem: {
      type: 'about:blank',
      title: 'Erreur interne',
      status: 500,
      code: 'INTERNAL_ERROR',
      instance,
    },
    headers: {},
  };
}

/** Filtre global : toute erreur HTTP sort en `application/problem+json` (DAT §6). */
@Catch()
export class ProblemDetailsFilter implements ExceptionFilter {
  private readonly logger = new Logger(ProblemDetailsFilter.name);

  catch(error: unknown, host: ArgumentsHost): void {
    if (host.getType() !== 'http') throw error;
    const http = host.switchToHttp();
    const request = http.getRequest<Request>();
    const response = http.getResponse<Response>();
    if (error instanceof HttpException) {
      // Une route peut renvoyer un corps structuré à dessein (ex. /health en 503) : conservé tel quel
      const body = error.getResponse();
      if (typeof body === 'object' && body !== null && !('statusCode' in body)) {
        response.status(error.getStatus()).json(body);
        return;
      }
    }
    const { problem, headers } = toProblem(error, request.path);
    if (problem.status >= 500 && !(error instanceof HttpException)) {
      // Nom et pile seulement : jamais le corps de la requête (données personnelles)
      this.logger.error(
        `${request.method} ${request.path} : ${error instanceof Error ? error.name : 'erreur'}`,
        error instanceof Error ? error.stack : undefined,
      );
    }
    for (const [name, value] of Object.entries(headers)) response.setHeader(name, value);
    response.status(problem.status).type('application/problem+json').json(problem);
  }
}
