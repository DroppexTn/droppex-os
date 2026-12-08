/** Niveaux de droit (DAT §10, §17.6), du plus faible au plus fort. */
export const PERMISSION_LEVELS = ['HIDDEN', 'READ', 'WRITE', 'APPROVE'] as const;
export type PermissionLevel = (typeof PERMISSION_LEVELS)[number];

/** Niveaux qu'une route peut exiger (HIDDEN n'a pas de sens comme exigence). */
export type RequiredLevel = Exclude<PermissionLevel, 'HIDDEN'>;

const RANK: Record<PermissionLevel, number> = { HIDDEN: 0, READ: 1, WRITE: 2, APPROVE: 3 };

/** `granted` suffit-il pour `required` ? Un niveau supérieur inclut les inférieurs. */
export function satisfies(granted: PermissionLevel | undefined, required: RequiredLevel): boolean {
  return RANK[granted ?? 'HIDDEN'] >= RANK[required];
}

/** Le plus fort de deux niveaux (fusion des droits de plusieurs rôles). */
export function strongest(a: PermissionLevel | undefined, b: PermissionLevel): PermissionLevel {
  return RANK[a ?? 'HIDDEN'] >= RANK[b] ? (a ?? 'HIDDEN') : b;
}

/** Droits effectifs d'un utilisateur : fonction (`module.fonction`) → niveau. Absente = HIDDEN. */
export type PermissionMap = Readonly<Record<string, PermissionLevel>>;
