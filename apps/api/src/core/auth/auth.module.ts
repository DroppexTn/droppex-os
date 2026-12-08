import { Global, Module } from '@nestjs/common';
import { TokenService } from './token.service.js';

/** Jetons signés (DAT §10). Le garde `AuthGuard` est posé par l'API seule (`ApiModule`). */
@Global()
@Module({ providers: [TokenService], exports: [TokenService] })
export class AuthModule {}
