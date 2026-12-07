import { describe, expect, it } from 'vitest';
import { checkDependencies } from './check-dependencies.js';

const up = () => Promise.resolve();

describe('checkDependencies', () => {
  it('répond ok quand tout répond', async () => {
    await expect(checkDependencies({ database: up, redis: up }, 50)).resolves.toEqual({
      status: 'ok',
      dependencies: { database: 'up', redis: 'up' },
    });
  });

  it('signale la dépendance en panne sans détail technique', async () => {
    const down = () => Promise.reject(new Error('password authentication failed'));
    await expect(checkDependencies({ database: down, redis: up }, 50)).resolves.toEqual({
      status: 'error',
      dependencies: { database: 'down', redis: 'up' },
    });
  });

  it('considère en panne une dépendance qui ne répond pas à temps', async () => {
    const hang = () => new Promise<void>(() => undefined);
    await expect(checkDependencies({ storage: hang }, 20)).resolves.toEqual({
      status: 'error',
      dependencies: { storage: 'down' },
    });
  });
});
