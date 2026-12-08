import { Inject, Logger } from '@nestjs/common';
import { type OnGatewayConnection, type OnGatewayInit, WebSocketGateway } from '@nestjs/websockets';
import type { Server, Socket } from 'socket.io';
import { REALTIME_AUTHENTICATOR, type RealtimeAuthenticator } from './realtime-authenticator.js';

/**
 * Connexions temps réel (DAT §9) : du serveur vers les écrans uniquement.
 * Aucun message venant du client n'est traité ; le client ne choisit jamais ses salles.
 */
@WebSocketGateway()
export class RealtimeGateway implements OnGatewayInit, OnGatewayConnection {
  private readonly logger = new Logger(RealtimeGateway.name);

  constructor(
    @Inject(REALTIME_AUTHENTICATOR) private readonly authenticator: RealtimeAuthenticator,
  ) {}

  afterInit(server: Server): void {
    server.use((socket, next) => {
      this.authenticator.authenticate(socket.handshake).then(
        (identity) => {
          if (!identity) return next(new Error('AUTH_REQUIRED'));
          socket.data.rooms = identity.rooms;
          next();
        },
        (error: unknown) => {
          this.logger.warn(
            `Authentification temps réel en échec (${error instanceof Error ? error.name : 'inconnue'})`,
          );
          next(new Error('AUTH_REQUIRED'));
        },
      );
    });
  }

  async handleConnection(socket: Socket): Promise<void> {
    await socket.join(socket.data.rooms as string[]);
  }
}
