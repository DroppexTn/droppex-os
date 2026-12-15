import type { PermissionFeature, PermissionLevel, PermissionMap } from '@droppex/api-client';
import { PERMISSION_LEVELS } from '@droppex/api-client';
import { Input } from '@droppex/ui/components/input';
import { ToggleGroup, ToggleGroupItem } from '@droppex/ui/components/toggle-group';
import { Tooltip, TooltipContent, TooltipTrigger } from '@droppex/ui/components/tooltip';
import { cn } from '@droppex/ui/lib/utils';
import { SearchIcon } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CodeText } from '@/shared/components/code-text';
import { StatusPill, type PillTone } from '@/shared/components/status-pill';
import { compareLevels, featureLabelKey, levelOf } from '@/shared/permissions/permissions';

/** Groupes d'affichage des fonctions, d'après le préfixe de leur code (catalogue DAT §10) */
const GROUP_OF: Record<string, string> = {
  ops: 'ops',
  geo: 'geo',
  finance: 'finance',
  fleet: 'fleet',
  care: 'care',
  hr: 'administration',
  access: 'administration',
  pro: 'pro',
  office: 'office',
};
const GROUP_ORDER = [
  'administration',
  'geo',
  'ops',
  'finance',
  'fleet',
  'care',
  'pro',
  'office',
  'portal',
];

function featureGroup(key: string): string {
  return GROUP_OF[key.split('.')[0] ?? ''] ?? 'portal';
}

const LEVEL_TONE: Record<PermissionLevel, PillTone> = {
  HIDDEN: 'neutral',
  READ: 'info',
  WRITE: 'brand',
  APPROVE: 'success',
};

export function LevelPill({ level }: { level: PermissionLevel }) {
  const { t } = useTranslation('access');
  return <StatusPill tone={LEVEL_TONE[level]}>{t(`levels.${level}`)}</StatusPill>;
}

interface PermissionMatrixProps {
  catalogue: PermissionFeature[];
  value: PermissionMap;
  /** Absent : lecture seule */
  onChange?: (feature: string, level: PermissionLevel) => void;
  /** Droits de l'utilisateur : les niveaux supérieurs sont verrouillés (décision n° 50, garde-fou n° 1) */
  ownPermissions?: PermissionMap;
  /** Fonctions modifiées et non enregistrées */
  changed?: ReadonlySet<string>;
  /** Masquer les fonctions au niveau Masqué (vue des droits effectifs) */
  hideHidden?: boolean;
}

/**
 * Matrice des droits (DAT §10, DS-04 §3) : une ligne par fonction, quatre niveaux Masqué,
 * Lecture, Édition, Validation.
 */
export function PermissionMatrix({
  catalogue,
  value,
  onChange,
  ownPermissions,
  changed,
  hideHidden,
}: PermissionMatrixProps) {
  const { t } = useTranslation('access');
  const [search, setSearch] = useState('');
  const label = (key: string, description: string) =>
    t(featureLabelKey(key), { defaultValue: description });

  const groups = useMemo(() => {
    const labelOf = (key: string, description: string) =>
      t(featureLabelKey(key), { defaultValue: description });
    const needle = search.trim().toLowerCase();
    const visible = catalogue.filter((feature) => {
      if (hideHidden && levelOf(value, feature.key) === 'HIDDEN') return false;
      if (!needle) return true;
      return (
        feature.key.toLowerCase().includes(needle) ||
        labelOf(feature.key, feature.description).toLowerCase().includes(needle)
      );
    });
    const byGroup = new Map<string, PermissionFeature[]>();
    for (const feature of visible) {
      const group = featureGroup(feature.key);
      byGroup.set(group, [...(byGroup.get(group) ?? []), feature]);
    }
    return GROUP_ORDER.filter((g) => byGroup.has(g)).map((g) => ({
      group: g,
      features: byGroup.get(g)!,
    }));
  }, [catalogue, search, hideHidden, value, t]);

  return (
    <div className="space-y-4">
      <div className="relative sm:w-80">
        <SearchIcon
          className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden
        />
        <Input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder={t('matrix.search')}
          aria-label={t('matrix.search')}
          className="ps-9"
        />
      </div>
      {groups.length === 0 && (
        <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
          {hideHidden && !search ? t('matrix.noRights') : t('ui:noResults')}
        </p>
      )}
      {groups.map(({ group, features }) => (
        <section
          key={group}
          aria-labelledby={`matrix-${group}`}
          className="overflow-hidden rounded-2xl border bg-card"
        >
          <h3
            id={`matrix-${group}`}
            className="border-b bg-muted/60 px-4 py-2.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase"
          >
            {t(`featureGroups.${group}`)}
          </h3>
          <ul className="divide-y">
            {features.map((feature) => {
              const level = levelOf(value, feature.key);
              const isChanged = changed?.has(feature.key);
              return (
                <li
                  key={feature.key}
                  className={cn(
                    'flex flex-col gap-3 px-4 py-3 md:flex-row md:items-center md:justify-between',
                    isChanged && 'bg-brand-50/60 dark:bg-brand-500/10',
                  )}
                >
                  <div className="min-w-0 space-y-0.5">
                    <p className="flex items-center gap-2 text-sm font-medium">
                      {label(feature.key, feature.description)}
                      {isChanged && (
                        <span className="text-xs font-semibold text-brand-700 dark:text-brand-300">
                          {t('matrix.changed')}
                        </span>
                      )}
                    </p>
                    <CodeText className="text-xs text-muted-foreground">{feature.key}</CodeText>
                  </div>
                  {onChange ? (
                    <ToggleGroup
                      type="single"
                      variant="outline"
                      size="sm"
                      value={level}
                      onValueChange={(next) =>
                        next && onChange(feature.key, next as PermissionLevel)
                      }
                      aria-label={t('matrix.levelFor', {
                        feature: label(feature.key, feature.description),
                      })}
                      className="w-full shrink-0 md:w-auto"
                    >
                      {PERMISSION_LEVELS.map((candidate) => {
                        const locked =
                          ownPermissions !== undefined &&
                          compareLevels(candidate, levelOf(ownPermissions, feature.key)) > 0 &&
                          candidate !== level;
                        const item = (
                          <ToggleGroupItem
                            key={candidate}
                            value={candidate}
                            disabled={locked}
                            className="h-11 flex-1 px-2.5 text-xs md:h-8 md:flex-none"
                          >
                            {t(`levels.${candidate}`)}
                          </ToggleGroupItem>
                        );
                        return locked ? (
                          <Tooltip key={candidate}>
                            <TooltipTrigger asChild>
                              <span className="flex flex-1 md:flex-none">{item}</span>
                            </TooltipTrigger>
                            <TooltipContent>{t('matrix.aboveOwnLevel')}</TooltipContent>
                          </Tooltip>
                        ) : (
                          item
                        );
                      })}
                    </ToggleGroup>
                  ) : (
                    <LevelPill level={level} />
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
