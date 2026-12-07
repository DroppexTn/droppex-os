export interface DependencyReport {
  status: 'ok' | 'error';
  dependencies: Record<string, 'up' | 'down'>;
}

/** Interroge chaque dépendance. Aucun détail d'erreur n'est renvoyé. */
export async function checkDependencies(
  checks: Record<string, () => Promise<void>>,
  timeoutMs: number,
): Promise<DependencyReport> {
  const entries = await Promise.all(
    Object.entries(checks).map(async ([name, check]) => {
      let timer: NodeJS.Timeout | undefined;
      const timeout = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('timeout')), timeoutMs);
      });
      try {
        await Promise.race([check(), timeout]);
        return [name, 'up'] as const;
      } catch {
        return [name, 'down'] as const;
      } finally {
        clearTimeout(timer);
      }
    }),
  );
  return {
    status: entries.every(([, state]) => state === 'up') ? 'ok' : 'error',
    dependencies: Object.fromEntries(entries),
  };
}
