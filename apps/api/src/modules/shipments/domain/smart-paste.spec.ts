import { describe, expect, it } from 'vitest';
import { parseClientMessage, type ReferentialNames } from './smart-paste.js';

const referential: ReferentialNames = {
  governorates: [
    { id: 'g-sousse', name: 'Sousse' },
    { id: 'g-tunis', name: 'Tunis' },
    { id: 'g-medenine', name: 'Médenine' },
  ],
  delegations: [
    { id: 'd-khezama', name: 'Khezama', governorateId: 'g-sousse' },
    { id: 'd-marsa', name: 'La Marsa', governorateId: 'g-tunis' },
    { id: 'd-djerba', name: 'Djerba Houmet Souk', governorateId: 'g-medenine' },
  ],
};

describe('DS-03 §4.1 : Collage Intelligent (Smart Paste)', () => {
  it('DS-03 §4.1 : l’exemple du cahier remplit téléphone, nom, gouvernorat, délégation et note', () => {
    const result = parseClientMessage(
      'Sami Ben Ali 22334455 Sousse Khezama rue des orangers',
      referential,
    );
    expect(result).toEqual({
      phone1: '22334455',
      phone2: null,
      recipientName: 'Sami Ben Ali',
      governorateId: 'g-sousse',
      delegationId: 'd-khezama',
      addressNote: 'rue des orangers',
    });
  });

  it('deux numéros : le second devient Mobile 2 ; +216 et espaces tolérés', () => {
    const result = parseClientMessage('Ali +216 22 334 455 / 98765432 Tunis', referential);
    expect(result.phone1).toBe('22334455');
    expect(result.phone2).toBe('98765432');
    expect(result.governorateId).toBe('g-tunis');
  });

  it('les noms se retrouvent sans tenir compte des accents ni de la casse', () => {
    const result = parseClientMessage('livrer a medenine, djerba houmet souk', referential);
    expect(result.governorateId).toBe('g-medenine');
    expect(result.delegationId).toBe('d-djerba');
  });

  it('une délégation trouvée seule donne aussi son gouvernorat', () => {
    const result = parseClientMessage('Mme Leila 55443322 Khezama', referential);
    expect(result.delegationId).toBe('d-khezama');
    expect(result.governorateId).toBe('g-sousse');
  });

  it('un texte sans rien de reconnu ne remplit rien (le Smart Paste ne crée jamais rien)', () => {
    const result = parseClientMessage('bonjour merci', referential);
    expect(result.phone1).toBeNull();
    expect(result.recipientName).toBeNull();
    expect(result.governorateId).toBeNull();
    expect(result.delegationId).toBeNull();
  });
});
