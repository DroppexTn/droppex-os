import { describe, expect, it } from 'vitest';
import {
  canonicalJson,
  idempotencyScope,
  isIdempotencyKey,
  requestHash,
} from './request-fingerprint.js';

describe('DAT §12 anti-doublon : empreinte de la requête', () => {
  it('le même contenu donne la même empreinte, quel que soit l’ordre des champs', () => {
    const a = requestHash({
      path: '/api/v1/accounts',
      query: {},
      body: { b: 1, a: { y: 2, x: [1, { d: 4, c: 3 }] } },
    });
    const b = requestHash({
      path: '/api/v1/accounts',
      query: {},
      body: { a: { x: [1, { c: 3, d: 4 }], y: 2 }, b: 1 },
    });
    expect(a).toBe(b);
    expect(a).toMatch(/^[0-9a-f]{64}$/);
  });

  it('un autre corps, un autre chemin ou d’autres paramètres changent l’empreinte', () => {
    const base = { path: '/api/v1/accounts/1/documents', query: {}, body: { a: 1 } };
    const hash = requestHash(base);
    expect(requestHash({ ...base, body: { a: 2 } })).not.toBe(hash);
    expect(requestHash({ ...base, path: '/api/v1/accounts/2/documents' })).not.toBe(hash);
    expect(requestHash({ ...base, query: { version: '3' } })).not.toBe(hash);
    // L'ordre d'un tableau compte
    expect(canonicalJson([1, 2])).not.toBe(canonicalJson([2, 1]));
  });

  it('un champ absent et un champ undefined sont le même contenu', () => {
    expect(canonicalJson({ a: 1, b: undefined })).toBe(canonicalJson({ a: 1 }));
    expect(canonicalJson(undefined)).toBe('null');
  });

  it('la clé est un UUID ; la portée nomme l’utilisateur, la méthode et la route', () => {
    expect(isIdempotencyKey('0193b7a2-4c1e-7d2a-9f00-1234567890ab')).toBe(true);
    expect(isIdempotencyKey('0193B7A2-4C1E-7D2A-9F00-1234567890AB')).toBe(true);
    expect(isIdempotencyKey('commande-42')).toBe(false);
    expect(isIdempotencyKey('')).toBe(false);
    expect(idempotencyScope('u1', 'post', '/api/v1/accounts')).toBe('u1:POST:/api/v1/accounts');
  });
});
