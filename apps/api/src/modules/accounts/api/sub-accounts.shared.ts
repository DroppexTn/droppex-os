import { Param, type StreamableFile } from '@nestjs/common';
import type { Response } from 'express';
import { ApiBody, ApiConsumes } from '@nestjs/swagger';
import { ZodValidationPipe } from '../../../core/validation/zod-validation.pipe.js';
import { SubAccountIdParamSchema } from './sub-accounts.schemas.js';

// Morceaux communs aux deux contrôleurs des boutiques (personnel et marchand), sans règle métier.

export const SubAccountIdParam = (name: string) =>
  Param(name, new ZodValidationPipe(SubAccountIdParamSchema));

/** Formulaire `multipart/form-data` d'un envoi de fichier (champ `file`), pour Swagger */
export const ApiFileUpload = (): MethodDecorator => (target, key, descriptor) => {
  ApiConsumes('multipart/form-data')(target, key, descriptor);
  ApiBody({
    required: true,
    schema: {
      type: 'object',
      required: ['file'],
      properties: { file: { type: 'string', format: 'binary' } },
    },
  })(target, key, descriptor);
};

/** En-têtes d'un contenu de fichier servi en ligne (DAT §11) */
export function inlineFileHeaders(response: Response): void {
  response.set({
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Content-Disposition': 'inline',
  });
}

export type FileStream = StreamableFile;
