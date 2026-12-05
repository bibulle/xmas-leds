import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron, CronExpression } from '@nestjs/schedule';
import { LedsService } from '../leds/leds.service';
import { StatusGateway } from './status.gateway';
import { LedsStatus } from '@xmas-leds/api-interfaces';

@Injectable()
export class StatusService {
  private readonly logger = new Logger(StatusService.name);

  constructor(private ledsService: LedsService, private _configService: ConfigService, private _statusGateway: StatusGateway) {}

  // last known reachability of the tree, to log only the changes (not every 5 seconds)
  private reachable = true;

  @Cron(CronExpression.EVERY_5_SECONDS)
  async checkStatus() {
    if (!this._configService.get('LEDS_IP')) {
      this._statusGateway.sendStatus({ defined: false });
      return;
    }
    // a program is being sent: do not disturb the tree (one request at a time),
    // the pages keep the last status
    if (this.ledsService.transferring) {
      return;
    }

    try {
      const status: LedsStatus = await this.ledsService.getStatus();
      status.defined = true;
      if (!this.reachable) {
        this.logger.log('The tree answers again');
        this.reachable = true;
      }
      this._statusGateway.sendStatus(status);
    } catch (error) {
      // tree off, busy or bad WiFi: not an application error, the pages show "Led not connected"
      if (this.reachable) {
        this.logger.warn(`The tree does not answer (${error?.message ?? error})`);
        this.reachable = false;
      }
      this._statusGateway.sendStatus(undefined);
    }
  }
}
