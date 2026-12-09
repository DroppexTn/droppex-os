import type { Role } from '@droppex/api-client';
import { Badge } from '@droppex/ui/components/badge';
import { Checkbox } from '@droppex/ui/components/checkbox';
import { Skeleton } from '@droppex/ui/components/skeleton';
import { cn } from '@droppex/ui/lib/utils';
import { LockIcon, ShieldCheckIcon } from 'lucide-react';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { useMe } from '@/shared/auth/use-me';
import { exceedsOwnRights } from './access-rules';

/**
 * Choix des rôles d'un compte : rôles du type de compte seulement ; un rôle aux droits supérieurs
 * aux siens est verrouillé avec son explication (décision n° 50, garde-fou n° 1).
 */
export function RolePicker({
  roles,
  isLoading,
  value,
  onChange,
  disabled,
  invalid,
}: {
  roles: Role[];
  isLoading?: boolean;
  value: string[];
  onChange: (value: string[]) => void;
  disabled?: boolean;
  invalid?: boolean;
}) {
  const { t } = useTranslation('access');
  const me = useMe();
  const baseId = useId();
  if (isLoading) {
    return (
      <div className="grid gap-2 sm:grid-cols-2">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-14 rounded-xl" />
        ))}
      </div>
    );
  }
  if (roles.length === 0) {
    return <p className="text-sm text-muted-foreground">{t('roles.noneForAudience')}</p>;
  }
  return (
    <ul className="grid gap-2 sm:grid-cols-2">
      {roles.map((role) => {
        const id = `${baseId}-${role.id}`;
        const checked = value.includes(role.id);
        const locked = !checked && exceedsOwnRights(role.permissions, me.permissions);
        return (
          <li key={role.id}>
            <label
              htmlFor={id}
              className={cn(
                'flex min-h-14 cursor-pointer items-start gap-3 rounded-xl border bg-card p-3 transition-colors duration-150 hover:bg-muted/50',
                checked && 'border-primary ring-2 ring-primary/20',
                invalid && !checked && 'border-destructive/60',
                (disabled || locked) && 'cursor-not-allowed opacity-60 hover:bg-card',
              )}
            >
              <Checkbox
                id={id}
                checked={checked}
                disabled={disabled || locked}
                onCheckedChange={(next) =>
                  onChange(next ? [...value, role.id] : value.filter((v) => v !== role.id))
                }
                className="mt-0.5"
              />
              <span className="min-w-0 flex-1 space-y-1">
                <span className="flex flex-wrap items-center gap-1.5 text-sm font-medium">
                  {role.name}
                  {role.isSystem && <Badge variant="outline">{t('roles.system')}</Badge>}
                  {role.mfaRequired && (
                    <Badge variant="secondary" className="gap-1">
                      <ShieldCheckIcon className="size-3" aria-hidden />
                      {t('roles.mfaRequiredShort')}
                    </Badge>
                  )}
                </span>
                {locked && (
                  <span className="flex items-center gap-1 text-xs text-muted-foreground">
                    <LockIcon className="size-3" aria-hidden />
                    {t('roles.exceedsOwnRights')}
                  </span>
                )}
              </span>
            </label>
          </li>
        );
      })}
    </ul>
  );
}
