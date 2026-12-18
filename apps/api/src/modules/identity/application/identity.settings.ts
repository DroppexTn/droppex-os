import { z } from 'zod';
import { defineSetting } from '../../../core/settings/settings.service.js';

const seconds = (min: number, max: number) => z.number().int().min(min).max(max);

/** Paramètres du module `identity` (règle d'or n° 7). « Provisoire » : valeur à confirmer. */
export const IdentitySettings = {
  accessTokenSeconds: defineSetting({
    key: 'identity.access_token_seconds',
    schema: seconds(60, 3_600),
    defaultValue: 600,
    source: 'DAT §10 « Jetons » : 10 minutes par défaut',
  }),
  refreshTokenDays: defineSetting({
    key: 'identity.refresh_token_days',
    schema: z.number().int().min(1).max(90),
    defaultValue: 7,
    source:
      'Décision n° 51 : 7 jours pour tous, comptés depuis la connexion (DAT §10 ne fixe pas la durée)',
  }),
  passwordMinLength: defineSetting({
    key: 'identity.password_min_length',
    schema: z.number().int().min(8).max(64),
    defaultValue: 8,
    source:
      'DAT §10 « longueur minimale » ; décision n° 100 : 8 caractères pour tous (au lieu de 12, OWASP ASVS niveau 2, DAT §11)',
  }),
  weakPasswordMinLength: defineSetting({
    key: 'identity.weak_password_min_length',
    schema: z.number().int().min(6).max(64),
    defaultValue: 6,
    source:
      'Décision n° 60 : seule règle bloquante d’un compte qui autorise les mots de passe faibles (6 caractères au moins)',
  }),
  loginMaxFailures: defineSetting({
    key: 'identity.login_max_failures',
    schema: z.number().int().min(3).max(50),
    defaultValue: 5,
    source: 'DAT §10 « blocage progressif » : provisoire, question ouverte n° 33',
  }),
  loginLockBaseSeconds: defineSetting({
    key: 'identity.login_lock_base_seconds',
    schema: seconds(10, 3_600),
    defaultValue: 60,
    source:
      'DAT §10 « blocage progressif » (durée doublée à chaque palier) : provisoire, question n° 33',
  }),
  loginFailureWindowSeconds: defineSetting({
    key: 'identity.login_failure_window_seconds',
    schema: seconds(60, 86_400),
    defaultValue: 86_400,
    source: 'DAT §10 « blocage progressif » : provisoire, question n° 33',
  }),
  loginIpPerMinute: defineSetting({
    key: 'identity.login_ip_per_minute',
    schema: z.number().int().min(5).max(1_000),
    defaultValue: 30,
    source: 'DAT §11 « limites plus strictes sur la connexion » : provisoire',
  }),
  mfaChallengeSeconds: defineSetting({
    key: 'identity.mfa_challenge_seconds',
    schema: seconds(60, 1_800),
    defaultValue: 600,
    source: 'Décision n° 48 (code de connexion par e-mail) : provisoire',
  }),
  mfaCodeSeconds: defineSetting({
    key: 'identity.mfa_code_seconds',
    // Au moins 2 minutes : le texte de l'e-mail dit « {{minutes}} minutes »
    schema: seconds(120, 1_800),
    defaultValue: 600,
    source:
      'Décision n° 48 : durée de validité du code envoyé (au plus celle du défi) : provisoire',
  }),
  mfaResendCooldownSeconds: defineSetting({
    key: 'identity.mfa_resend_cooldown_seconds',
    schema: seconds(10, 600),
    defaultValue: 60,
    source: 'Décision n° 48 : délai minimal entre deux envois de code : provisoire',
  }),
  mfaMaxSends: defineSetting({
    key: 'identity.mfa_max_sends',
    schema: z.number().int().min(1).max(20),
    defaultValue: 5,
    source: 'Décision n° 48 : nombre maximal d’envois de code par défi : provisoire',
  }),
  mfaMaxAttempts: defineSetting({
    key: 'identity.mfa_max_attempts',
    schema: z.number().int().min(3).max(20),
    defaultValue: 5,
    source: 'DAT §11 « codes courts bloqués après un nombre d’essais paramétrable » : provisoire',
  }),
  screenLockMaxAttempts: defineSetting({
    key: 'identity.screen_lock_max_attempts',
    schema: z.number().int().min(3).max(10),
    defaultValue: 5,
    source:
      'Décision n° 101 : PIN faux à la suite sur l’écran verrouillé avant la fermeture de la session (DAT §11 « PIN bloqué après quelques essais »)',
  }),
  principalCacheSeconds: defineSetting({
    key: 'identity.principal_cache_seconds',
    schema: seconds(10, 3_600),
    defaultValue: 300,
    source: 'DAT §9 « droits en cache Redis avec une durée de vie » : provisoire',
  }),
};
