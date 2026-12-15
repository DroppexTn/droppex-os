import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { DEFAULT_PAGE_SIZE, PageQueryShape, toSkipTake } from './pagination.js';

const Query = z.strictObject({ ...PageQueryShape });

describe('pagination numérotée (décision n° 96)', () => {
  it('Décision 96 : page 1 et 25 lignes par défaut', () => {
    expect(Query.parse({})).toEqual({ page: 1, pageSize: DEFAULT_PAGE_SIZE });
  });

  it('Décision 96 : lit les paramètres de l’adresse', () => {
    expect(Query.parse({ page: '3', pageSize: '50' })).toEqual({ page: 3, pageSize: 50 });
  });

  it('Décision 96 : refuse une taille hors liste et une page nulle', () => {
    expect(Query.safeParse({ pageSize: '7' }).success).toBe(false);
    expect(Query.safeParse({ pageSize: '10' }).success).toBe(false);
    expect(Query.safeParse({ page: '0' }).success).toBe(false);
    expect(Query.safeParse({ page: '1.5' }).success).toBe(false);
  });

  it('Décision 96 : lignes à sauter', () => {
    expect(toSkipTake({ page: 1, pageSize: 25 })).toEqual({ skip: 0, take: 25 });
    expect(toSkipTake({ page: 3, pageSize: 10 })).toEqual({ skip: 20, take: 10 });
  });
});
