import { describe, expect, it } from 'vitest';
import { effectiveScope, mergePermissions } from './effective-rights.js';
import { normalizePhone, parseIdentifier } from './identifiers.js';
import { checkPassword } from './password-policy.js';
import { decideRefresh } from './refresh-rotation.js';
import { base32Decode, base32Encode, hotp, verifyTotp } from './totp.js';

describe('DAT §10 droits effectifs', () => {
  it('garde le niveau le plus fort de tous les rôles et retire HIDDEN', () => {
    expect(
      mergePermissions([
        { featureKey: 'ops.dock', level: 'READ' },
        { featureKey: 'ops.dock', level: 'WRITE' },
        { featureKey: 'ops.pickup', level: 'APPROVE' },
        { featureKey: 'ops.pickup', level: 'READ' },
        { featureKey: 'ops.returns', level: 'HIDDEN' },
      ]),
    ).toEqual({ 'ops.dock': 'WRITE', 'ops.pickup': 'APPROVE' });
  });

  it('calcule le périmètre ; sans ligne, aucune donnée', () => {
    expect(effectiveScope([])).toMatchObject({ global: false, branchIds: [], self: false });
    expect(
      effectiveScope([
        { scopeType: 'BRANCH', scopeId: 'b2' },
        { scopeType: 'BRANCH', scopeId: 'b1' },
        { scopeType: 'BRANCH', scopeId: 'b1' },
        { scopeType: 'SELF', scopeId: null },
      ]),
    ).toMatchObject({ global: false, branchIds: ['b1', 'b2'], self: true });
    expect(effectiveScope([{ scopeType: 'GLOBAL', scopeId: null }]).global).toBe(true);
  });
});

describe('DAT §10 rotation du jeton de renouvellement', () => {
  const now = new Date('2026-12-08T10:00:00Z');
  const later = new Date('2026-12-09T10:00:00Z');
  it('échange un jeton valide', () => {
    expect(decideRefresh({ rotatedAt: null, revokedAt: null, expiresAt: later }, now)).toBe(
      'ROTATE',
    );
  });
  it('détecte la réutilisation d’un jeton déjà échangé', () => {
    expect(decideRefresh({ rotatedAt: now, revokedAt: null, expiresAt: later }, now)).toBe(
      'REUSE_DETECTED',
    );
  });
  it('refuse un jeton inconnu, révoqué ou expiré', () => {
    expect(decideRefresh(null, now)).toBe('REJECT');
    expect(decideRefresh({ rotatedAt: null, revokedAt: now, expiresAt: later }, now)).toBe(
      'REJECT',
    );
    expect(decideRefresh({ rotatedAt: null, revokedAt: null, expiresAt: now }, now)).toBe('REJECT');
  });
});

describe('DAT §10 politique de mot de passe', () => {
  it('accepte une phrase de passe longue', () => {
    expect(checkPassword('Une phrase de passe solide 2026', 12)).toEqual([]);
  });
  it('refuse trop court, trop courant, répétitif ou contenant l’identifiant', () => {
    expect(checkPassword('court', 12)).toContain('TOO_SHORT');
    expect(checkPassword('motdepasse123', 8)).toContain('TOO_COMMON');
    expect(checkPassword('aaaaaaaaaaaaaa', 12)).toContain('TOO_COMMON');
    expect(checkPassword('karim.ben-ali-2026!', 12, ['karim.ben-ali@droppex.tn'])).toContain(
      'CONTAINS_IDENTIFIER',
    );
  });
});

describe('identifiants de connexion', () => {
  it('normalise e-mail et téléphone tunisien', () => {
    expect(parseIdentifier('  Chef@Droppex.TN ')).toEqual({
      kind: 'email',
      value: 'chef@droppex.tn',
    });
    expect(parseIdentifier('98 123 456')).toEqual({ kind: 'phone', value: '+21698123456' });
    expect(normalizePhone('+216 98.123.456')).toBe('+21698123456');
    expect(normalizePhone('0021698123456')).toBe('+21698123456');
    expect(parseIdentifier('1234')).toBeNull();
  });
});

describe('TOTP (RFC 4226, RFC 6238)', () => {
  // Vecteurs officiels de la RFC 4226, annexe D (secret ASCII « 12345678901234567890 »)
  const secret = Buffer.from('12345678901234567890');
  it('reproduit les vecteurs HOTP de la RFC 4226', () => {
    expect([0, 1, 2, 3, 9].map((counter) => hotp(secret, counter))).toEqual([
      '755224',
      '287082',
      '359152',
      '969429',
      '520489',
    ]);
  });
  it('reproduit le vecteur TOTP SHA-1 de la RFC 6238 (59 s)', () => {
    // 94287082 sur 8 chiffres ; les 6 derniers
    expect(hotp(secret, Math.floor(59 / 30))).toBe('287082');
    expect(verifyTotp(secret, '287082', new Date(59_000))).toBe(1);
  });
  it('tolère un pas de décalage, pas deux', () => {
    const at = new Date(30_000 * 100);
    expect(verifyTotp(secret, hotp(secret, 99), at)).toBe(99);
    expect(verifyTotp(secret, hotp(secret, 98), at)).toBeNull();
    expect(verifyTotp(secret, 'abcdef', at)).toBeNull();
  });
  it('encode et décode le base32 sans perte', () => {
    expect(base32Encode(Buffer.from('foobar'))).toBe('MZXW6YTBOI');
    expect(base32Decode('MZXW6YTBOI').toString()).toBe('foobar');
  });
});
