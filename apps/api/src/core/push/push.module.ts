import { Global, Logger, Module } from '@nestjs/common';
import { ENV } from '../config/config.module.js';
import type { Env } from '../config/env.js';
import { createFcmMessaging } from './fcm-messaging.js';
import { FCM_MESSAGING, PushSender } from './push-sender.js';

@Global()
@Module({
  providers: [
    {
      provide: FCM_MESSAGING,
      inject: [ENV],
      useFactory: (env: Env) => {
        const messaging = createFcmMessaging(env.GOOGLE_APPLICATION_CREDENTIALS);
        if (!messaging)
          Logger.warn(
            'Notifications FCM désactivées (GOOGLE_APPLICATION_CREDENTIALS absent)',
            'PushSender',
          );
        return messaging;
      },
    },
    PushSender,
  ],
  exports: [PushSender],
})
export class PushModule {}
