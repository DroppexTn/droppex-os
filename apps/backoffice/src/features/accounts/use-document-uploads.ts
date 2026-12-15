import { accountsUploadFile, type DocumentKind } from '@droppex/api-client';
import { useEffect, useRef, useState } from 'react';
import { fileProblem } from '@/shared/files';

export type UploadStatus = 'uploading' | 'done' | 'error';

export interface Upload {
  key: string;
  kind: DocumentKind;
  file: File;
  status: UploadStatus;
  /** Fichier gardé par le serveur (`POST /accounts/files`), à citer dans `documents` */
  fileId?: string;
  /** Refus avant envoi (`TYPE`, `SIZE`) ou erreur du serveur */
  error?: unknown;
}

let sequence = 0;

/**
 * Images des pièces légales en cours d'envoi (décisions n° 88 et 89) : chaque fichier choisi part
 * aussitôt par `POST /accounts/files` ; le formulaire cite ensuite les `fileId` reçus. Un fichier
 * jamais cité est retiré par le serveur au bout de 24 h. `onChange` reçoit la liste à chaque
 * changement (appelé hors du rendu).
 */
export function useDocumentUploads(onChange?: (uploads: Upload[]) => void) {
  const [uploads, setUploads] = useState<Upload[]>([]);
  // Source de vérité hors du rendu : les envois se terminent après le clic qui les a lancés
  const current = useRef<Upload[]>([]);
  const listener = useRef(onChange);
  useEffect(() => {
    listener.current = onChange;
  }, [onChange]);

  const commit = (next: Upload[]) => {
    current.current = next;
    setUploads(next);
    listener.current?.(next);
  };
  const patch = (key: string, change: Partial<Upload>) =>
    commit(current.current.map((u) => (u.key === key ? { ...u, ...change } : u)));

  const add = (kind: DocumentKind, files: File[], room: number) => {
    const accepted = files.slice(0, Math.max(room, 0));
    const added: Upload[] = accepted.map((file) => {
      const problem = fileProblem(file);
      sequence += 1;
      return problem
        ? { key: `u${sequence}`, kind, file, status: 'error', error: problem }
        : { key: `u${sequence}`, kind, file, status: 'uploading' };
    });
    commit([...current.current, ...added]);
    for (const upload of added.filter((u) => u.status === 'uploading')) {
      accountsUploadFile({ file: upload.file }).then(
        (stored) => patch(upload.key, { status: 'done', fileId: stored.fileId }),
        (error: unknown) => patch(upload.key, { status: 'error', error }),
      );
    }
    return files.length - accepted.length;
  };

  return {
    uploads,
    add,
    remove: (key: string) => commit(current.current.filter((u) => u.key !== key)),
    clear: () => commit([]),
    busy: uploads.some((u) => u.status === 'uploading'),
  };
}

/** Fichiers envoyés, par catégorie, pour le champ `documents` */
export function fileIdsByKind(uploads: Upload[]): Record<DocumentKind, string[]> {
  const ids = (kind: DocumentKind) =>
    uploads.filter((u) => u.kind === kind && u.fileId).map((u) => u.fileId!);
  return { CIN: ids('CIN'), PATENTE_RNE: ids('PATENTE_RNE'), RIB: ids('RIB') };
}
