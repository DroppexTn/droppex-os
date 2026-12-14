import { Global, Module } from '@nestjs/common';

/** Fuseau de toutes les règles horaires (DAT §9). */
export const BUSINESS_TIME_ZONE = 'Africa/Tunis';

/** Horloge injectable (DAT §6) : jamais `new Date()` dans une règle ; fausse horloge dans les tests. */
export interface Clock {
  now(): Date;
}

export const CLOCK = Symbol('CLOCK');

export const systemClock: Clock = { now: () => new Date() };

@Global()
@Module({ providers: [{ provide: CLOCK, useValue: systemClock }], exports: [CLOCK] })
export class ClockModule {}

/** Date civile `AAAA-MM-JJ` à Tunis à cet instant (âges, échéances au jour près). */
export function businessDate(at: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: BUSINESS_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(at);
}
