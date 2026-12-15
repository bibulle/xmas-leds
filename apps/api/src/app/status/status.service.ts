import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron, CronExpression } from '@nestjs/schedule';
import { LedsService } from '../leds/leds.service';
import { StatusGateway } from './status.gateway';
import { LedsStatus } from '@xmas-leds/api-interfaces';
import { EventsService } from '../events/events.service';
import { statusEvents } from '../events/status-events';

@Injectable()
export class StatusService {
  private readonly logger = new Logger(StatusService.name);

  constructor(private ledsService: LedsService, private _configService: ConfigService, private _statusGateway: StatusGateway, private events: EventsService) {
    this.journalOnline = this.events.last(['online', 'offline'])?.kind === 'online' ? true : undefined;
  }

  // last known reachability of the tree, to log only the changes (not every 5 seconds)
  private reachable = true;
  // for the journal (#100): the last status, the failures in a row, what the journal says
  private lastStatus?: LedsStatus;
  private failures = 0;
  private journalOnline?: boolean;
  // the tree is told unreachable after this many failed checks in a row (a busy tree misses one sometimes)
  static readonly OFFLINE_AFTER = 3;

  @Cron(CronExpression.EVERY_5_SECONDS)
  async checkStatus() {
    if (!this._configService.get('LEDS_IP')) {
      this._statusGateway.sendStatus({ defined: false });
      return;
    }
    // a program is being sent: do not disturb the tree (one request at a time),
    // the pages keep the last status
    // the same while leds are set one by one (calibration, #101): every request counts
    if (this.ledsService.transferring || this.ledsService.directControl) {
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
      this.journal(status);
      // the tree does not know the address of the web interface yet (new address, NVS erased...);
      // an older firmware has no "server" field: nothing to do
      if (status.server !== undefined && this.ledsService.serverUrl && status.server !== this.ledsService.serverUrl) {
        await this.ledsService
          .sendServerUrlToTree()
          .then(() => this.logger.log(`Server address given to the tree: ${this.ledsService.serverUrl}`))
          .catch((e) => this.logger.warn(`Cannot give the server address to the tree: ${e?.message ?? e}`));
      }
      // the tree does not have the saved planning (#98)
      // (unless only the brightness of a slot changed there, with its remote slider: that one is kept)
      if (this.ledsService.scheduleDiffers(status)) {
        if (this.ledsService.adoptTreeSchedule(status)) {
          this.logger.log('Planning: brightness changed on the tree, saved');
        } else {
          await this.ledsService
            .sendScheduleToTree()
            .then(() => this.logger.log('Planning given to the tree'))
            .catch((e) => this.logger.warn(`Cannot give the planning to the tree: ${e?.message ?? e}`));
        }
      }
    } catch (error) {
      // tree off, busy or bad WiFi: not an application error, the pages show "Led not connected"
      if (this.reachable) {
        this.logger.warn(`The tree does not answer (${error?.message ?? error})`);
        this.reachable = false;
      }
      this._statusGateway.sendStatus(undefined);
      this.journal(undefined);
    }
  }

  // journal of the tree (#100): what changed since the last check
  private journal(status: LedsStatus | undefined) {
    if (!status) {
      if (++this.failures >= StatusService.OFFLINE_AFTER && this.journalOnline !== false) {
        this.events.add('offline', 'Sapin injoignable', false);
        this.journalOnline = false;
      }
      return;
    }
    this.failures = 0;
    if (this.journalOnline !== true) {
      this.events.add('online', 'Sapin en ligne', true);
      this.journalOnline = true;
    }
    for (const event of statusEvents(this.lastStatus, status)) {
      this.events.add(event.kind, event.text, event.ok);
    }
    this.lastStatus = status;
  }
}
