import { describe, expect, it } from 'vitest';
import { passwordHints } from './password-hints';

const RULE = { recommendedLength: 12 };

describe('Décision 60 : indications sur un mot de passe faible', () => {
  it('Décision 60 : court et trop simple', () => {
    expect(passwordHints('123456', RULE)).toEqual(['TOO_SHORT', 'TOO_COMMON']);
    expect(passwordHints('azerty', RULE)).toEqual(['TOO_SHORT', 'TOO_COMMON']);
    expect(passwordHints('aaaaaaaaaaaaaa', RULE)).toEqual(['TOO_COMMON']);
    expect(passwordHints('654321', RULE)).toEqual(['TOO_SHORT', 'TOO_COMMON']);
  });

  it('Décision 60 : identifiant contenu', () => {
    expect(
      passwordHints('karim-2026-quai!', { ...RULE, identifiers: ['karim@droppex.com'] }),
    ).toEqual(['CONTAINS_IDENTIFIER']);
  });

  it('Décision 60 : rien à signaler pour un mot de passe solide ou vide', () => {
    expect(passwordHints('Quai-Sousse-Tri-2026!', RULE)).toEqual([]);
    expect(passwordHints('', RULE)).toEqual([]);
  });
});
