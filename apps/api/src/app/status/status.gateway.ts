/* eslint-disable @typescript-eslint/no-explicit-any */
// progress.gateway.ts
import { WebSocketGateway, WebSocketServer, OnGatewayConnection, OnGatewayDisconnect } from '@nestjs/websockets';
import { LedsStatus } from '@xmas-leds/api-interfaces';
import { Server } from 'socket.io';

@WebSocketGateway({
  path: '/api/socket.io', // Set the exact path for WebSocket connection, bypassing the global prefix
})
export class StatusGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer() server: Server;

  // last status sent, given at once to a new page (instead of waiting for the next check)
  private lastStatus: { status: LedsStatus | undefined } | undefined;

  handleConnection(client: any) {
    console.log('Client connected:', client.id);
    if (this.lastStatus) {
      client.emit('message', { type: 'status', data: this.lastStatus.status });
    }
  }

  handleDisconnect(client: any) {
    console.log('Client disconnected:', client.id);
  }

  // Méthode interne pour émettre un message avec un type et des données
  private emitMessage(type: string, data: any) {
    this.server.emit('message', { type, data });
  }

  // Méthode pour envoyer une mise à jour de la progression (100 = finished)
  // label: the current step, shown under the progress bar
  sendProgress(progress: number, label = '') {
    this.emitMessage('progress', { value: progress, label });
  }

  // Méthode pour envoyer un statut (undefined: the tree does not answer)
  sendStatus(status: LedsStatus | undefined) {
    this.lastStatus = { status };
    this.emitMessage('status', status);
  }
  // Méthode pour envoyer un statut
  sendSuccess(success: string) {
    this.emitMessage('success', success);
  }

  // Méthode pour envoyer une erreur
  sendError(error: string) {
    this.emitMessage('error', error);
  }
}
