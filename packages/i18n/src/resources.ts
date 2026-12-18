import arCommon from './locales/ar/common.json';
import arEmails from './locales/ar/emails.json';
import arErrors from './locales/ar/errors.json';
import arHealth from './locales/ar/health.json';
import enCommon from './locales/en/common.json';
import enEmails from './locales/en/emails.json';
import enErrors from './locales/en/errors.json';
import enHealth from './locales/en/health.json';
import frCommon from './locales/fr/common.json';
import frEmails from './locales/fr/emails.json';
import frErrors from './locales/fr/errors.json';
import frHealth from './locales/fr/health.json';
import arNav from './locales/ar/nav.json';
import arUi from './locales/ar/ui.json';
import arAuth from './locales/ar/auth.json';
import arAccount from './locales/ar/account.json';
import arHome from './locales/ar/home.json';
import arAccess from './locales/ar/access.json';
import arGeo from './locales/ar/geo.json';
import arAccounts from './locales/ar/accounts.json';
import arLock from './locales/ar/lock.json';
import enNav from './locales/en/nav.json';
import enUi from './locales/en/ui.json';
import enAuth from './locales/en/auth.json';
import enAccount from './locales/en/account.json';
import enHome from './locales/en/home.json';
import enAccess from './locales/en/access.json';
import enGeo from './locales/en/geo.json';
import enAccounts from './locales/en/accounts.json';
import enLock from './locales/en/lock.json';
import frNav from './locales/fr/nav.json';
import frUi from './locales/fr/ui.json';
import frAuth from './locales/fr/auth.json';
import frAccount from './locales/fr/account.json';
import frHome from './locales/fr/home.json';
import frAccess from './locales/fr/access.json';
import frGeo from './locales/fr/geo.json';
import frAccounts from './locales/fr/accounts.json';
import frLock from './locales/fr/lock.json';
import frPortal from './locales/fr/portal.json';
import enPortal from './locales/en/portal.json';
import arPortal from './locales/ar/portal.json';
import type { Language } from './languages';

/**
 * Traductions, par langue puis par espace de noms. Le français fait foi ; l'anglais et l'arabe sont à
 * relire par Droppex (question n° 46). Les codes métier des cahiers (EXCR, CHQ_AGENCE…) ne se
 * traduisent jamais (DAT §17).
 */
export const resources = {
  fr: {
    common: frCommon,
    emails: frEmails,
    errors: frErrors,
    health: frHealth,
    nav: frNav,
    ui: frUi,
    auth: frAuth,
    account: frAccount,
    home: frHome,
    access: frAccess,
    geo: frGeo,
    accounts: frAccounts,
    lock: frLock,
    portal: frPortal,
  },
  en: {
    common: enCommon,
    emails: enEmails,
    errors: enErrors,
    health: enHealth,
    nav: enNav,
    ui: enUi,
    auth: enAuth,
    account: enAccount,
    home: enHome,
    access: enAccess,
    geo: enGeo,
    accounts: enAccounts,
    lock: enLock,
    portal: enPortal,
  },
  ar: {
    common: arCommon,
    emails: arEmails,
    errors: arErrors,
    health: arHealth,
    nav: arNav,
    ui: arUi,
    auth: arAuth,
    account: arAccount,
    home: arHome,
    access: arAccess,
    geo: arGeo,
    accounts: arAccounts,
    lock: arLock,
    portal: arPortal,
  },
} satisfies Record<Language, Record<string, unknown>>;

export type Namespace = keyof (typeof resources)['fr'];
export const NAMESPACES = Object.keys(resources.fr) as Namespace[];
