import { Global, Module } from '@nestjs/common';
import { createTransport } from 'nodemailer';
import { ENV } from '../config/config.module.js';
import type { Env } from '../config/env.js';
import { MAIL_FROM, MAIL_TRANSPORT, MailSender, type MailTransport } from './mail-sender.js';

/** Délais courts : l'utilisateur attend son code de connexion. */
const SMTP_TIMEOUT_MS = 10_000;

@Global()
@Module({
  providers: [
    {
      provide: MAIL_TRANSPORT,
      inject: [ENV],
      useFactory: (env: Env): MailTransport =>
        createTransport({
          url: env.SMTP_URL,
          connectionTimeout: SMTP_TIMEOUT_MS,
          greetingTimeout: SMTP_TIMEOUT_MS,
          socketTimeout: SMTP_TIMEOUT_MS,
        }),
    },
    { provide: MAIL_FROM, inject: [ENV], useFactory: (env: Env) => env.MAIL_FROM },
    MailSender,
  ],
  exports: [MailSender],
})
export class MailModule {}
