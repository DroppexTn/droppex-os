import { Injectable } from '@nestjs/common';
import { hash, verify } from '@node-rs/argon2';

/**
 * argon2id (DAT §10), réglages OWASP (19 Mio, 2 passes, 1 fil). Une empreinte factice sert à garder
 * le même temps de réponse quand l'identifiant n'existe pas (pas d'énumération des comptes).
 */
@Injectable()
export class PasswordHasher {
  private dummyHash?: Promise<string>;

  hash(password: string): Promise<string> {
    return hash(password, { algorithm: 2, memoryCost: 19_456, timeCost: 2, parallelism: 1 });
  }

  async verify(passwordHash: string, password: string): Promise<boolean> {
    try {
      return await verify(passwordHash, password);
    } catch {
      return false;
    }
  }

  /** Même coût qu'une vraie vérification, toujours faux. */
  async verifyAgainstDummy(password: string): Promise<false> {
    this.dummyHash ??= this.hash('mot-de-passe-factice-pour-temps-constant');
    await this.verify(await this.dummyHash, password);
    return false;
  }
}
