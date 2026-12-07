import { Global, Module } from '@nestjs/common';
import { parseEnv } from './env.js';

/** Jeton d'injection de la configuration validée (type `Env`). */
export const ENV = Symbol('ENV');

@Global()
@Module({
  providers: [{ provide: ENV, useFactory: () => parseEnv(process.env) }],
  exports: [ENV],
})
export class ConfigModule {}
