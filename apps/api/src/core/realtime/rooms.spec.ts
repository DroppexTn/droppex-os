import { describe, expect, it } from 'vitest';
import { rooms } from './rooms.js';

describe('rooms (DAT §9)', () => {
  it('construit les noms de salle par identifiant', () => {
    expect(rooms.branch('42')).toBe('branch:42');
    expect(rooms.account('7')).toBe('account:7');
    expect(rooms.subaccount('8')).toBe('subaccount:8');
    expect(rooms.office('3')).toBe('office:3');
    expect(rooms.driver('9')).toBe('driver:9');
    expect(rooms.user('1')).toBe('user:1');
  });

  it('expose les salles fixes', () => {
    expect(rooms.careQueue).toBe('care:queue');
    expect(rooms.careConfidential).toBe('care:confidential');
    expect(rooms.direction).toBe('direction');
  });
});
