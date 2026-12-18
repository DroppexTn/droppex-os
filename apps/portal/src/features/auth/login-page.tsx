import { authSignIn } from '@droppex/api-client';
import { isApiProblem } from '@droppex/api-client/http';
import { AuthSignInBody } from '@droppex/api-client/zod';
import { Alert, AlertDescription, AlertTitle } from '@droppex/ui/components/alert';
import { Input } from '@droppex/ui/components/input';
import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircleIcon, InfoIcon, LogInIcon } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useNavigate, useSearchParams } from 'react-router';
import type { z } from 'zod';
import { safeRedirect } from '@/shared/auth/redirect';
import { startSession } from '@/shared/auth/session';
import { setSession, type SessionNotice, useSession } from '@/shared/auth/session-store';
import { Field } from '@/shared/components/field';
import { PasswordInput } from '@/shared/components/password-input';
import { SubmitButton } from '@/shared/components/submit-button';
import { useLocalizedErrors } from '@/shared/forms/use-localized-errors';
import { problemCode, problemMessage } from '@/shared/errors';
import { trimmed } from '@/shared/forms/trimmed';
import { formatDuration, useCountdown } from '@/shared/hooks/use-countdown';
import { deadlineIn } from '@/shared/hooks/use-now';
import { AuthCard } from './auth-card';
import { setChallenge } from './login-flow';

// Identifiant nettoyé comme sur le serveur (« ␣␣␣ » refusé sous le champ)
const LoginSchema = AuthSignInBody.extend({ identifier: trimmed(AuthSignInBody.shape.identifier) });
type LoginValues = z.input<typeof LoginSchema>;

/** Fins de session à signaler en rouge (compte hors clientèle, trop de PIN faux : décision n° 101). */
const WARNING_NOTICES: ReadonlySet<SessionNotice> = new Set([
  'CLIENTS_ONLY',
  'SCREEN_LOCK_SIGNED_OUT',
]);

/**
 * Connexion des clients (DAT §10 ; décisions n° 70 et 98 : e-mail ou téléphone 1 + mot de passe
 * provisoire reçu du commercial), puis code de vérification si le compte l'exige (décision n° 48).
 */
export function LoginPage() {
  const { t } = useTranslation('auth');
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const notice = useSession((state) => state.notice);
  const [error, setError] = useState<unknown>(null);
  const [lockedUntil, setLockedUntil] = useState<number | null>(null);
  const lockSeconds = useCountdown(lockedUntil);
  const redirect = safeRedirect(params.get('redirect'));

  const form = useForm<LoginValues>({
    resolver: zodResolver(LoginSchema),
    // Pas d'erreur avant le premier envoi (le champ a le focus à l'ouverture : quitter le champ
    // pour changer de langue ou de thème ne doit pas afficher « Champ obligatoire ») ; ensuite,
    // l'erreur disparaît dès la saisie.
    mode: 'onSubmit',
    reValidateMode: 'onChange',
    defaultValues: { identifier: '', password: '' },
  });
  useLocalizedErrors(form);
  const { errors, isSubmitting } = form.formState;

  const submit = form.handleSubmit(async (values) => {
    setError(null);
    setSession({ notice: null });
    try {
      const result = await authSignIn(values);
      if (result.status === 'MFA_REQUIRED') {
        setChallenge({
          challengeToken: result.challengeToken,
          channel: result.channel,
          destination: result.destination,
          expiresAt: deadlineIn(result.expiresIn),
        });
        void navigate(`/login/verify${params.size ? `?${params}` : ''}`);
        return;
      }
      if ((await startSession(result.accessToken)) === 'ok')
        void navigate(redirect, { replace: true });
    } catch (caught) {
      setError(caught);
      if (isApiProblem(caught) && caught.retryAfter) {
        setLockedUntil(deadlineIn(caught.retryAfter));
      }
      if (problemCode(caught) === 'AUTH_INVALID_CREDENTIALS') {
        form.resetField('password');
        form.setFocus('password');
      }
    }
  });

  const locked = lockSeconds > 0;

  return (
    <AuthCard title={t('login.title')} description={t('portal:auth.login.description')}>
      {notice && !error && (
        <Alert variant={WARNING_NOTICES.has(notice) ? 'destructive' : 'default'}>
          {WARNING_NOTICES.has(notice) ? <AlertCircleIcon aria-hidden /> : <InfoIcon aria-hidden />}
          <AlertTitle>
            {notice === 'CLIENTS_ONLY'
              ? t('portal:auth.notice.CLIENTS_ONLY')
              : t(`notice.${notice}`)}
          </AlertTitle>
        </Alert>
      )}
      {error !== null && (
        <Alert variant="destructive" role="alert">
          <AlertCircleIcon aria-hidden />
          <AlertTitle>{problemMessage(t, error)}</AlertTitle>
          {locked && (
            <AlertDescription>
              {t('login.retryIn', { time: formatDuration(lockSeconds) })}
            </AlertDescription>
          )}
        </Alert>
      )}
      <form onSubmit={(event) => void submit(event)} noValidate className="space-y-4">
        <Field
          label={t('login.identifier')}
          required
          error={errors.identifier?.message}
          help={t('login.identifierHelp')}
        >
          {(control) => (
            <Input
              {...control}
              {...form.register('identifier')}
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              inputMode="email"
              autoFocus
              spellCheck={false}
            />
          )}
        </Field>
        <Field label={t('login.password')} required error={errors.password?.message}>
          {(control) => (
            <PasswordInput
              {...control}
              {...form.register('password')}
              autoComplete="current-password"
            />
          )}
        </Field>
        <SubmitButton
          className="w-full"
          size="lg"
          pending={isSubmitting}
          pendingLabel={t('login.submitting')}
          disabled={locked}
          icon={<LogInIcon aria-hidden />}
        >
          {locked ? t('login.retryIn', { time: formatDuration(lockSeconds) }) : t('login.submit')}
        </SubmitButton>
      </form>
      <p className="text-xs text-muted-foreground">{t('portal:auth.login.forgotten')}</p>
    </AuthCard>
  );
}
