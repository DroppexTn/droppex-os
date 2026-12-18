import { screenLockUnlock } from '@droppex/api-client';
import { isApiProblem } from '@droppex/api-client/http';
import { TIME_ZONE } from '@droppex/i18n';
import { Button } from '@droppex/ui/components/button';
import { DroppexMark } from '@droppex/ui/components/droppex-logo';
import { InputOTP, InputOTPGroup, InputOTPSlot } from '@droppex/ui/components/input-otp';
import { Spinner } from '@droppex/ui/components/spinner';
import { cn } from '@droppex/ui/lib/utils';
import { AlertCircleIcon, LockKeyholeIcon, LogOutIcon, WifiOffIcon } from 'lucide-react';
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { endSession } from '../auth/session';
import { useMe } from '../auth/use-me';
import { problemCode, problemMessage } from '../errors';
import { initials } from '../format';
import { useNow } from '../hooks/use-now';
import { markUnlocked } from './screen-lock-store';

const PIN_LENGTH = 4;
const DIGITS = '^\\d*$';
/** Attribut de la couche de verrouillage, enfant direct de `<body>`. */
const LAYER_ATTRIBUTE = 'data-screen-lock';

type Feedback =
  | { kind: 'invalid'; remaining: number | null }
  | { kind: 'network' }
  | { kind: 'error'; message: string };

/**
 * Cache tout le reste de la page : chaque autre enfant de `<body>` (application, notifications,
 * fenêtres Radix ouvertes ou ouvertes ensuite) devient invisible, inerte et ignoré des lecteurs
 * d'écran. Rien n'est démonté : formulaires, envois et temps réel continuent dessous.
 */
function useHideRestOfPage(layer: HTMLElement | null): void {
  useLayoutEffect(() => {
    if (!layer) return;
    const saved = new Map<HTMLElement, { visibility: string; ariaHidden: string | null }>();
    const hide = (node: Node) => {
      if (!(node instanceof HTMLElement) || node === layer || saved.has(node)) return;
      if (node.tagName === 'SCRIPT' || node.tagName === 'STYLE') return;
      saved.set(node, {
        visibility: node.style.visibility,
        ariaHidden: node.getAttribute('aria-hidden'),
      });
      node.inert = true;
      node.setAttribute('aria-hidden', 'true');
      node.style.visibility = 'hidden';
    };
    for (const child of Array.from(document.body.children)) hide(child);
    const observer = new MutationObserver((records) => {
      for (const record of records) record.addedNodes.forEach(hide);
    });
    observer.observe(document.body, { childList: true });
    return () => {
      observer.disconnect();
      for (const [node, before] of saved) {
        node.inert = false;
        node.style.visibility = before.visibility;
        if (before.ariaHidden === null) node.removeAttribute('aria-hidden');
        else node.setAttribute('aria-hidden', before.ariaHidden);
      }
    };
  }, [layer]);
}

/**
 * Aucune touche n'atteint la page cachée : les raccourcis de l'application (`Ctrl+K`, `/`, `Ctrl+B`)
 * écoutent `window` et ne doivent rien ouvrir sous le verrou ; Échap ne ferme pas une fenêtre restée
 * ouverte dessous. Une touche partie hors de la couche ramène le focus au PIN.
 */
function useKeyboardGuard(layer: HTMLElement | null, focusPin: () => void): void {
  useEffect(() => {
    if (!layer) return;
    const onCapture = (event: KeyboardEvent) => {
      const inside = event.target instanceof Node && layer.contains(event.target);
      if (event.key === 'Escape' || !inside) {
        event.stopPropagation();
        if (!inside) {
          event.preventDefault();
          focusPin();
        }
      }
    };
    const onBubble = (event: KeyboardEvent) => event.stopPropagation();
    window.addEventListener('keydown', onCapture, { capture: true });
    layer.addEventListener('keydown', onBubble);
    return () => {
      window.removeEventListener('keydown', onCapture, { capture: true });
      layer.removeEventListener('keydown', onBubble);
    };
  }, [layer, focusPin]);
}

/** Le titre de l'onglet ne nomme plus la page (une fiche peut porter le nom d'un client). */
function useLockedDocumentTitle(title: string): void {
  useEffect(() => {
    const previous = document.title;
    document.title = title;
    return () => {
      document.title = previous;
    };
  }, [title]);
}

/**
 * Écran de verrouillage (décision n° 101) : couche opaque au-dessus de tout, heure de Tunisie,
 * personne connectée, PIN de 4 chiffres masqué envoyé seul au 4e chiffre. Échap ne ferme rien.
 */
export function LockScreen() {
  const [layer] = useState(() => {
    const element = document.createElement('div');
    element.setAttribute(LAYER_ATTRIBUTE, '');
    return element;
  });
  useLayoutEffect(() => {
    document.body.append(layer);
    return () => layer.remove();
  }, [layer]);
  useHideRestOfPage(layer);
  const focusPin = useCallback(() => {
    layer.querySelector<HTMLInputElement>('input[data-input-otp]')?.focus();
  }, [layer]);
  useKeyboardGuard(layer, focusPin);
  return createPortal(<LockPanel />, layer);
}

function LockPanel() {
  const { t, i18n } = useTranslation('lock');
  const me = useMe();
  const pinId = useId();
  const messageId = useId();
  const [pin, setPin] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const slots = useRef<HTMLDivElement>(null);
  const now = useNow(10_000);
  useLockedDocumentTitle(`${t('screen.documentTitle')} · Droppex`);

  useEffect(() => {
    input.current?.focus();
  }, []);

  const shake = () => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    slots.current?.animate?.(
      [0, -8, 8, -6, 6, -3, 0].map((x) => ({ transform: `translateX(${x}px)` })),
      { duration: 360, easing: 'ease-out' },
    );
  };

  const unlock = async (value: string) => {
    if (value.length !== PIN_LENGTH || verifying) return;
    setVerifying(true);
    try {
      await screenLockUnlock({ pin: value });
      markUnlocked();
      return;
    } catch (error) {
      const code = problemCode(error);
      if (code === 'SCREEN_LOCK_ATTEMPTS_EXCEEDED') {
        await endSession('SCREEN_LOCK_SIGNED_OUT', { fromLockScreen: 'SCREEN_LOCK_SIGNED_OUT' });
        return;
      }
      if (code === 'SCREEN_LOCK_PIN_INVALID') {
        const remaining = isApiProblem(error) ? error.numberExtension('remainingAttempts') : null;
        setFeedback({ kind: 'invalid', remaining });
        shake();
      } else if (code === 'NETWORK_ERROR') {
        setFeedback({ kind: 'network' });
      } else {
        setFeedback({ kind: 'error', message: problemMessage(t, error) });
      }
    }
    setPin('');
    setVerifying(false);
    requestAnimationFrame(() => input.current?.focus());
  };

  const signOut = async () => {
    setSigningOut(true);
    await endSession('SIGNED_OUT', { callServer: true, fromLockScreen: 'SIGNED_OUT' });
  };

  const time = new Intl.DateTimeFormat(i18n.language, {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: TIME_ZONE,
  }).format(now);
  const date = new Intl.DateTimeFormat(i18n.language, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: TIME_ZONE,
  }).format(now);

  const message =
    feedback?.kind === 'invalid'
      ? feedback.remaining === 1
        ? t('screen.lastAttempt')
        : feedback.remaining === null
          ? t('errors:codes.SCREEN_LOCK_PIN_INVALID')
          : t('screen.invalid', { count: feedback.remaining })
      : feedback?.kind === 'network'
        ? t('screen.network')
        : feedback?.kind === 'error'
          ? feedback.message
          : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={`${pinId}-title`}
      // Au-dessus de tout, y compris si une fenêtre Radix a retiré les clics de `<body>`
      className="pointer-events-auto fixed inset-0 z-[100] isolate flex flex-col overflow-y-auto bg-background"
    >
      {/* Fond de marque dans un calque coupé à l'écran : le halo ne crée jamais de défilement */}
      <div
        className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-linear-to-br from-brand-50 via-background to-brand-100/70 dark:from-background dark:via-background dark:to-brand-500/10"
        aria-hidden
      >
        <div className="absolute -start-40 -top-40 size-[36rem] rounded-full bg-brand-300/25 blur-3xl dark:bg-brand-500/10" />
      </div>

      <header className="flex shrink-0 items-center p-4 md:p-6">
        <DroppexMark title={null} className="size-9" />
      </header>

      <main className="flex flex-1 flex-col items-center justify-center px-4 pb-10">
        <div className="flex w-full max-w-sm flex-col items-center text-center">
          <p className="text-6xl font-semibold tracking-tight tabular-nums md:text-7xl" aria-hidden>
            {time}
          </p>
          <p className="mt-1 text-sm text-muted-foreground first-letter:uppercase" aria-hidden>
            {date}
          </p>

          <div className="mt-10 flex flex-col items-center gap-3">
            <span
              aria-hidden
              className="relative flex size-16 items-center justify-center rounded-2xl border border-brand-200 bg-brand-50 text-xl font-bold tracking-wide text-brand-600 dark:border-brand-500/30 dark:bg-brand-500/15 dark:text-brand-300"
            >
              {initials(me.displayName)}
              <span className="absolute -end-1.5 -bottom-1.5 flex size-7 items-center justify-center rounded-full border-2 border-background bg-foreground text-background">
                <LockKeyholeIcon className="size-3.5" />
              </span>
            </span>
            <p className="max-w-full truncate text-base font-semibold">{me.displayName}</p>
          </div>

          <h1 id={`${pinId}-title`} className="mt-6 text-xl font-semibold">
            {t('screen.title')}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">{t('screen.prompt')}</p>

          <form
            className="mt-6 flex flex-col items-center gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              void unlock(pin);
            }}
          >
            <label htmlFor={pinId} className="sr-only">
              {t('screen.pinLabel')}
            </label>
            <div ref={slots}>
              <InputOTP
                id={pinId}
                ref={input}
                maxLength={PIN_LENGTH}
                // Pas de gestionnaire de mots de passe pour un PIN : sinon le champ caché déborde de 40 px
                pushPasswordManagerStrategy="none"
                pattern={DIGITS}
                inputMode="numeric"
                autoComplete="off"
                value={pin}
                onChange={(value: string) => {
                  setPin(value);
                  if (value) setFeedback(null);
                }}
                onComplete={(value: string) => void unlock(value)}
                disabled={verifying || signingOut}
                aria-invalid={feedback?.kind === 'invalid'}
                aria-describedby={message ? messageId : undefined}
                containerClassName="justify-center"
              >
                <InputOTPGroup dir="ltr" className="gap-3">
                  {Array.from({ length: PIN_LENGTH }, (_, index) => (
                    <InputOTPSlot
                      key={index}
                      index={index}
                      masked
                      aria-invalid={feedback?.kind === 'invalid'}
                      className="size-14 rounded-xl border-s text-2xl first:rounded-xl last:rounded-xl"
                    />
                  ))}
                </InputOTPGroup>
              </InputOTP>
            </div>

            <div className="flex min-h-10 items-start justify-center" aria-live="polite">
              {verifying ? (
                <p className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Spinner className="size-4" aria-hidden />
                  {t('screen.verifying')}
                </p>
              ) : message ? (
                <p
                  id={messageId}
                  role="alert"
                  className={cn(
                    'flex items-start gap-2 text-start text-sm',
                    feedback?.kind === 'network' ? 'text-foreground' : 'text-destructive',
                  )}
                >
                  {feedback?.kind === 'network' ? (
                    <WifiOffIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
                  ) : (
                    <AlertCircleIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
                  )}
                  {message}
                </p>
              ) : (
                <p className="text-xs text-muted-foreground">{t('screen.sessionKept')}</p>
              )}
            </div>
          </form>

          <div className="mt-8 flex flex-col items-center gap-1 border-t pt-5 text-sm">
            <p className="flex flex-wrap items-center justify-center gap-x-1">
              <span className="text-muted-foreground">{t('screen.notYou')}</span>
              <Button
                type="button"
                variant="link"
                className="h-11 px-1 md:h-auto"
                disabled={signingOut}
                onClick={() => void signOut()}
              >
                <LogOutIcon aria-hidden />
                {t('screen.signOut')}
              </Button>
            </p>
            <p className="text-xs text-muted-foreground">{t('screen.signOutHelp')}</p>
          </div>
        </div>
      </main>
    </div>
  );
}
