import { authResend, authVerify } from '@droppex/api-client';
import { isApiProblem } from '@droppex/api-client/http';
import { formatDateTime, type Language } from '@droppex/i18n';
import { Alert, AlertTitle } from '@droppex/ui/components/alert';
import { Button } from '@droppex/ui/components/button';
import { InputOTP, InputOTPGroup, InputOTPSlot } from '@droppex/ui/components/input-otp';
import { Label } from '@droppex/ui/components/label';
import { Spinner } from '@droppex/ui/components/spinner';
import {
  AlertCircleIcon,
  ArrowLeftIcon,
  MailIcon,
  RotateCwIcon,
  ShieldCheckIcon,
} from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { safeRedirect } from '@/shared/auth/redirect';
import { startSession } from '@/shared/auth/session';
import { problemCode, problemMessage } from '@/shared/errors';
import { formatDuration, useCountdown } from '@/shared/hooks/use-countdown';
import { deadlineIn } from '@/shared/hooks/use-now';
import { AuthCard } from './auth-card';
import { setChallenge, useLoginFlow, type MfaChallenge } from './login-flow';

const CODE_LENGTH = 6;
const DIGITS = '^\\d*$';

/** Code de vérification envoyé par e-mail (décision n° 48) ; limites lues du serveur, jamais en dur. */
export function VerifyPage() {
  const challenge = useLoginFlow((state) => state.challenge);
  const [params] = useSearchParams();
  if (!challenge) return <Navigate to={`/login${params.size ? `?${params}` : ''}`} replace />;
  return <VerifyForm challenge={challenge} />;
}

function VerifyForm({ challenge }: { challenge: MfaChallenge }) {
  const { t, i18n } = useTranslation('auth');
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const codeId = useId();
  const [code, setCode] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const codeInput = useRef<HTMLInputElement>(null);
  const [resendBlockedUntil, setResendBlockedUntil] = useState<number | null>(null);
  const [resendExhausted, setResendExhausted] = useState(false);
  const resendSeconds = useCountdown(resendBlockedUntil);
  const challengeSeconds = useCountdown(challenge.expiresAt);
  const expired = challengeSeconds === 0;
  const loginUrl = `/login${params.size ? `?${params}` : ''}`;

  const verify = async (value: string) => {
    if (value.length !== CODE_LENGTH || verifying) return;
    setVerifying(true);
    setError(null);
    try {
      const result = await authVerify({ challengeToken: challenge.challengeToken, code: value });
      if ((await startSession(result.accessToken)) === 'ok') {
        setChallenge(null);
        void navigate(safeRedirect(params.get('redirect')), { replace: true });
      } else {
        setChallenge(null);
        void navigate(loginUrl, { replace: true });
      }
    } catch (caught) {
      setError(caught);
      setCode('');
      if (problemCode(caught) === 'MFA_CHALLENGE_INVALID') {
        setChallenge(null);
        toast.error(problemMessage(t, caught));
        void navigate(loginUrl, { replace: true });
      }
    } finally {
      setVerifying(false);
      // Le champ était désactivé pendant la vérification : le curseur y revient pour retaper le code
      requestAnimationFrame(() => codeInput.current?.focus());
    }
  };

  const resend = async () => {
    setResending(true);
    setError(null);
    try {
      const result = await authResend({ challengeToken: challenge.challengeToken });
      setChallenge({ ...challenge, channel: result.channel, destination: result.destination });
      setCode('');
      toast.success(t('verify.resent', { destination: result.destination }));
    } catch (caught) {
      if (isApiProblem(caught) && caught.code === 'MFA_RESEND_TOO_SOON' && caught.retryAfter) {
        setResendBlockedUntil(deadlineIn(caught.retryAfter));
      } else if (isApiProblem(caught) && caught.code === 'RATE_LIMITED') {
        setResendExhausted(true);
      }
      setError(caught);
    } finally {
      setResending(false);
    }
  };

  // Essais épuisés : le code est révoqué, un nouveau code est nécessaire
  const attemptsExhausted = problemCode(error) === 'RATE_LIMITED' && !resendExhausted;

  return (
    <AuthCard
      title={t('verify.title')}
      description={
        <span className="inline-flex flex-wrap items-center gap-1">
          <MailIcon className="size-4" aria-hidden />
          {t('verify.description', { destination: challenge.destination })}
        </span>
      }
    >
      {expired ? (
        <Alert variant="destructive" role="alert">
          <AlertCircleIcon aria-hidden />
          <AlertTitle>{t('verify.expired')}</AlertTitle>
        </Alert>
      ) : (
        error !== null && (
          <Alert variant="destructive" role="alert">
            <AlertCircleIcon aria-hidden />
            <AlertTitle>
              {attemptsExhausted
                ? t('verify.attemptsExhausted')
                : resendExhausted
                  ? t('verify.sendsExhausted')
                  : problemMessage(t, error)}
            </AlertTitle>
          </Alert>
        )
      )}

      <form
        className="space-y-5"
        onSubmit={(event) => {
          event.preventDefault();
          void verify(code);
        }}
      >
        <div className="space-y-2">
          <Label htmlFor={codeId} className="text-xs font-semibold">
            {t('verify.code')}
          </Label>
          <InputOTP
            id={codeId}
            maxLength={CODE_LENGTH}
            pattern={DIGITS}
            inputMode="numeric"
            autoComplete="one-time-code"
            autoFocus
            ref={codeInput}
            value={code}
            onChange={(value: string) => {
              setCode(value);
              // Mauvais code : l'erreur part dès la nouvelle saisie (le blocage RATE_LIMITED reste)
              if (value && problemCode(error) === 'MFA_CODE_INVALID') setError(null);
            }}
            onComplete={(value: string) => void verify(value)}
            disabled={verifying || expired}
            aria-invalid={error !== null && !expired}
            containerClassName="justify-center sm:justify-start"
          >
            <InputOTPGroup dir="ltr">
              {Array.from({ length: CODE_LENGTH }, (_, index) => (
                <InputOTPSlot key={index} index={index} />
              ))}
            </InputOTPGroup>
          </InputOTP>
          {!expired && (
            <p className="text-xs text-muted-foreground">
              {t('verify.validUntil', {
                time: formatDateTime(new Date(challenge.expiresAt), i18n.language as Language),
              })}
            </p>
          )}
        </div>

        <Button
          type="submit"
          size="lg"
          className="w-full"
          disabled={code.length !== CODE_LENGTH || verifying || expired}
        >
          {verifying ? <Spinner /> : <ShieldCheckIcon aria-hidden />}
          {verifying ? t('verify.submitting') : t('verify.submit')}
        </Button>
      </form>

      <div className="flex flex-col-reverse gap-3 border-t pt-5 sm:flex-row sm:items-center sm:justify-between">
        <Button asChild variant="ghost" size="sm" className="max-md:h-11">
          <Link to={loginUrl} onClick={() => setChallenge(null)}>
            <ArrowLeftIcon className="rtl:rotate-180" aria-hidden />
            {t('verify.back')}
          </Link>
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="max-md:h-11"
          onClick={() => void resend()}
          disabled={resending || resendSeconds > 0 || resendExhausted || expired}
        >
          {resending ? <Spinner /> : <RotateCwIcon aria-hidden />}
          {resendSeconds > 0
            ? t('verify.resendIn', { time: formatDuration(resendSeconds) })
            : resending
              ? t('verify.resending')
              : t('verify.resend')}
        </Button>
      </div>
    </AuthCard>
  );
}
