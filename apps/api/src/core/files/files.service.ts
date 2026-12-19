import { createHash, randomUUID } from 'node:crypto';
import type { Readable } from 'node:stream';
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3';
import { Global, Inject, Injectable, Module } from '@nestjs/common';
import { z } from 'zod';
import type { FilePurpose } from '../../generated/prisma/client.js';
import { CLOCK, type Clock } from '../clock/clock.js';
import { TransactionHost, type PrismaTransactionHost } from '../database/transactions.js';
import { Errors } from '../errors/domain-error.js';
import { defineSetting, SettingsService } from '../settings/settings.service.js';
import { StorageService } from '../storage/storage.service.js';
import { cleanContent, type AcceptedMime } from './file-content.js';
import { FileErrors } from './file-errors.js';

export const FileSettings = {
  unclaimedHours: defineSetting({
    key: 'platform.files_unclaimed_hours',
    schema: z.number().int().min(1).max(720),
    defaultValue: 24,
    source: 'Décision n° 89 : fichiers envoyés mais jamais rattachés, retirés après ce délai',
  }),
};

export interface StoredFile {
  id: string;
  mime: string;
  size: number;
}

export interface FileMeta extends StoredFile {
  createdAt: Date;
}

/**
 * Fichiers du stockage S3 (DAT §5 « platform documents », §7 `files`, §11 ; décision n° 89) :
 * contenu contrôlé puis rangé dans le stockage privé, métadonnées dans `platform.files`. Un fichier
 * envoyé est d'abord libre ; l'action métier le rattache (`claim`) dans sa transaction.
 */
@Injectable()
export class FilesService {
  constructor(
    @Inject(TransactionHost) private readonly txHost: PrismaTransactionHost,
    @Inject(StorageService) private readonly storage: StorageService,
    @Inject(SettingsService) private readonly settings: SettingsService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  private get db() {
    return this.txHost.tx;
  }

  async store(input: {
    buffer: Buffer;
    purpose: FilePurpose;
    createdBy: string;
    allowed: readonly AcceptedMime[];
    maxBytes: number;
  }): Promise<StoredFile> {
    const content = await cleanContent(input.buffer, input.allowed, input.maxBytes);
    const id = randomUUID();
    const objectKey = `files/${this.clock.now().getUTCFullYear()}/${id}`;
    await this.storage.client.send(
      new PutObjectCommand({
        Bucket: this.storage.bucket,
        Key: objectKey,
        Body: content.buffer,
        ContentType: content.mime,
      }),
    );
    const row = await this.db.file.create({
      data: {
        id,
        bucket: this.storage.bucket,
        objectKey,
        mime: content.mime,
        size: content.buffer.length,
        sha256: content.sha256,
        purpose: input.purpose,
        createdBy: input.createdBy,
      },
    });
    return { id: row.id, mime: row.mime, size: row.size };
  }

  /**
   * Fichier **produit par la plateforme** (PDF des documents, DAT §4) : rangé dans S3 et déjà
   * rattaché à son objet, jamais libre. Le contenu vient du serveur : seule sa signature est vérifiée.
   */
  async storeGenerated(input: {
    buffer: Buffer;
    mime: 'application/pdf';
    purpose: FilePurpose;
    createdBy: string;
    linkedType: string;
    linkedId: string;
  }): Promise<StoredFile> {
    if (input.buffer.subarray(0, 5).toString('latin1') !== '%PDF-') {
      throw new Error('Document produit invalide : signature PDF absente');
    }
    const id = randomUUID();
    const objectKey = `files/${this.clock.now().getUTCFullYear()}/${id}`;
    await this.storage.client.send(
      new PutObjectCommand({
        Bucket: this.storage.bucket,
        Key: objectKey,
        Body: input.buffer,
        ContentType: input.mime,
      }),
    );
    const row = await this.db.file.create({
      data: {
        id,
        bucket: this.storage.bucket,
        objectKey,
        mime: input.mime,
        size: input.buffer.length,
        sha256: createHash('sha256').update(input.buffer).digest('hex'),
        purpose: input.purpose,
        createdBy: input.createdBy,
        linkedType: input.linkedType,
        linkedId: input.linkedId,
      },
    });
    return { id: row.id, mime: row.mime, size: row.size };
  }

  /** Contenu entier d'un fichier (petites images insérées dans un document) ; droits de l'appelant */
  async readBuffer(fileId: string): Promise<{ buffer: Buffer; mime: string }> {
    const file = await this.open(fileId);
    const chunks: Buffer[] = [];
    for await (const chunk of file.stream) chunks.push(Buffer.from(chunk as Uint8Array));
    return { buffer: Buffer.concat(chunks), mime: file.mime };
  }

  /**
   * Rattache des fichiers libres à un objet, sous verrou : chacun doit exister, ne pas être
   * supprimé, venir du même auteur, servir au même usage et n'être rattaché à rien. Sinon
   * `422 FILE_NOT_FOUND` avec le chemin de chaque fichier refusé (`paths[i]`).
   */
  async claim(
    fileIds: readonly string[],
    paths: readonly string[],
    target: { purpose: FilePurpose; createdBy: string; linkedType: string; linkedId: string },
  ): Promise<void> {
    if (fileIds.length === 0) return;
    const rows = await this.db.$queryRaw<
      { id: string; purpose: string; created_by: string; linked_id: string | null }[]
    >`
      SELECT id, purpose::text, created_by, linked_id FROM platform.files
      WHERE id = ANY(${[...fileIds]}::uuid[]) AND deleted_at IS NULL
      FOR UPDATE`;
    const free = new Set(
      rows
        .filter(
          (r) =>
            r.purpose === target.purpose &&
            r.created_by === target.createdBy &&
            r.linked_id === null,
        )
        .map((r) => r.id),
    );
    const refused = fileIds.flatMap((id, i) => (free.has(id) ? [] : [paths[i]!]));
    if (refused.length > 0) throw FileErrors.notFound(refused);
    await this.db.file.updateMany({
      where: { id: { in: [...fileIds] } },
      data: { linkedType: target.linkedType, linkedId: target.linkedId },
    });
  }

  async describe(fileIds: readonly string[]): Promise<Map<string, FileMeta>> {
    if (fileIds.length === 0) return new Map();
    const rows = await this.db.file.findMany({
      where: { id: { in: [...fileIds] }, deletedAt: null },
      select: { id: true, mime: true, size: true, createdAt: true },
    });
    return new Map(rows.map((r) => [r.id, r]));
  }

  /** Contenu d'un fichier rattaché ; les droits sont vérifiés par l'appelant */
  async open(fileId: string): Promise<{ stream: Readable; mime: string; size: number }> {
    const row = await this.db.file.findFirst({ where: { id: fileId, deletedAt: null } });
    if (!row) throw Errors.notFound();
    const object = await this.storage.client.send(
      new GetObjectCommand({ Bucket: row.bucket, Key: row.objectKey }),
    );
    return { stream: object.Body as Readable, mime: row.mime, size: row.size };
  }

  /** Suppression douce (décision n° 67) : l'objet reste dans le stockage, la ligne est marquée */
  async softDelete(fileId: string): Promise<void> {
    await this.db.file.updateMany({
      where: { id: fileId, deletedAt: null },
      data: { deletedAt: this.clock.now() },
    });
  }

  /**
   * Fichiers envoyés mais jamais rattachés depuis `platform.files_unclaimed_hours` : objet retiré du
   * stockage, ligne marquée supprimée. Relançable sans effet double.
   */
  async purgeUnclaimed(): Promise<number> {
    const hours = await this.settings.get(FileSettings.unclaimedHours);
    const before = new Date(this.clock.now().getTime() - hours * 3_600_000);
    const rows = await this.db.file.findMany({
      where: { linkedId: null, deletedAt: null, createdAt: { lt: before } },
      select: { id: true, bucket: true, objectKey: true },
      take: 500,
    });
    for (const row of rows) {
      await this.storage.client.send(
        new DeleteObjectCommand({ Bucket: row.bucket, Key: row.objectKey }),
      );
      await this.db.file.updateMany({
        where: { id: row.id, linkedId: null, deletedAt: null },
        data: { deletedAt: this.clock.now() },
      });
    }
    return rows.length;
  }
}

@Global()
@Module({ providers: [FilesService], exports: [FilesService] })
export class FilesModule {}
