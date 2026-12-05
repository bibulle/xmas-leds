import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, OnDestroy, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatSlider, MatSliderThumb } from '@angular/material/slider';
import {
  ApiReturn,
  LedSchedule,
  LedsStatus,
  SCHEDULE_MAX_SLOTS,
  SCHEDULE_MIN_BRIGHTNESS,
  activeSlot,
  minutesToTime,
  scheduleError,
  scheduleToTree,
  timeToMinutes,
} from '@xmas-leds/api-interfaces';
import { Subscription, lastValueFrom } from 'rxjs';
import { NotificationService } from '../../notification/notification.service';
import { StatusService } from '../../status/status.service';

interface Segment {
  left: number; // %
  width: number; // %
  opacity: number;
  title: string;
}

/**
 * Planning of the tree (#98): when it lights up by itself, and how bright.
 * Saved on the server and given to the tree, which follows it alone (its clock comes from internet).
 */
@Component({
  selector: 'xmas-leds-schedule',
  templateUrl: './schedule.component.html',
  styleUrl: './schedule.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [FormsModule, MatSlider, MatSliderThumb],
})
export class ScheduleComponent implements OnInit, OnDestroy {
  private httpClient = inject(HttpClient);
  private notificationService = inject(NotificationService);
  private statusService = inject(StatusService);

  readonly maxSlots = SCHEDULE_MAX_SLOTS;
  readonly minBrightness = SCHEDULE_MIN_BRIGHTNESS;
  readonly hours = [0, 6, 12, 18, 24];

  schedule: LedSchedule = { enabled: false, slots: [] };
  // what is saved on the server, to know if there is something to save
  private saved = '';
  status?: LedsStatus;
  saving = false;
  loaded = false;
  private subscription?: Subscription;

  ngOnInit(): void {
    this.subscription = this.statusService.onStatus().subscribe((status) => (this.status = status ?? undefined));
    lastValueFrom(this.httpClient.get<ApiReturn>('/api/remote/schedule'))
      .then((data) => this.setSchedule(data.schedule))
      .catch((error) => this.notificationService.launchNotif_ERROR(error))
      .finally(() => (this.loaded = true));
  }

  ngOnDestroy(): void {
    this.subscription?.unsubscribe();
  }

  // ------------------------------------------------------------------
  get error(): string | undefined {
    return scheduleError(this.schedule);
  }

  get dirty(): boolean {
    return JSON.stringify(this.schedule) !== this.saved;
  }

  // the tree has the saved planning
  get onTree(): boolean | undefined {
    if (!this.status?.defined || this.status.schedule === undefined) return undefined;
    const saved: LedSchedule = JSON.parse(this.saved || '{"enabled":false,"slots":[]}');
    return this.status.schedule === scheduleToTree(saved) && !!this.status.scheduleOn === saved.enabled;
  }

  // a sentence on what the tree does
  get treeState(): string {
    const s = this.status;
    if (!s?.defined) return 'Aucun sapin configuré.';
    if (s.schedule === undefined) return "Le firmware du sapin ne connaît pas encore le planning : mettez-le à jour.";
    if (this.onTree === false) return 'Le sapin n’a pas encore ce planning : il le recevra dès qu’il répond.';
    if (!s.scheduleOn) return 'Planning arrêté : le sapin ne s’allume et ne s’éteint que si on le lui demande.';
    if (!s.timeOk) return 'Le sapin n’a pas encore l’heure (il la prend sur internet) : le planning attend.';
    const now = this.nowMinutes;
    const slot = now === undefined ? -1 : activeSlot(this.schedule.slots, now);
    return slot >= 0
      ? `Il est ${s.time} sur le sapin : allumé jusqu’à ${this.schedule.slots[slot].end}.`
      : `Il est ${s.time} sur le sapin : éteint jusqu’à la prochaine plage.`;
  }

  get nowMinutes(): number | undefined {
    const time = this.status?.timeOk ? this.status.time : undefined;
    return time && /^\d\d:\d\d$/.test(time) ? timeToMinutes(time) : undefined;
  }

  get nowLeft(): number | undefined {
    const now = this.nowMinutes;
    return now === undefined ? undefined : (now * 100) / 1440;
  }

  // the slots on a 24 h line (a slot past midnight gives two segments)
  get segments(): Segment[] {
    const segments: Segment[] = [];
    for (const slot of this.schedule.slots) {
      if (scheduleError({ enabled: true, slots: [slot] })) continue;
      const start = timeToMinutes(slot.start) % 1440;
      let end = timeToMinutes(slot.end) % 1440;
      if (end === 0) end = 1440;
      const title = `${slot.start} – ${slot.end}, ${slot.brightness} %`;
      const opacity = 0.35 + (0.65 * slot.brightness) / 100;
      const add = (from: number, to: number) => segments.push({ left: (from * 100) / 1440, width: ((to - from) * 100) / 1440, opacity, title });
      if (start < end) add(start, end);
      else {
        add(start, 1440);
        add(0, end);
      }
    }
    return segments;
  }

  // ------------------------------------------------------------------
  addSlot() {
    if (this.schedule.slots.length >= this.maxSlots) return;
    const last = this.schedule.slots[this.schedule.slots.length - 1];
    // after the last one, for 2 hours
    const start = last ? timeToMinutes(last.end) : 17 * 60;
    this.schedule.slots.push({ start: minutesToTime(start), end: minutesToTime(start + (last ? 120 : 360)), brightness: last?.brightness ?? 80 });
  }

  removeSlot(i: number) {
    this.schedule.slots.splice(i, 1);
  }

  async save() {
    if (this.error) return;
    this.saving = true;
    try {
      const data = await lastValueFrom(this.httpClient.post<ApiReturn>('/api/remote/schedule', this.schedule));
      this.saved = JSON.stringify(this.schedule);
      if (data.status) this.status = data.status;
      if (data.warning) this.notificationService.launchNotif_WARN(data.warning);
      else this.notificationService.launchNotif_OK('Planning enregistré sur le sapin');
    } catch (error) {
      this.notificationService.launchNotif_ERROR(error);
    } finally {
      this.saving = false;
    }
  }

  private setSchedule(schedule: LedSchedule | undefined) {
    this.schedule = schedule ? { enabled: schedule.enabled, slots: schedule.slots.map((s) => ({ ...s })) } : { enabled: false, slots: [] };
    this.saved = JSON.stringify(this.schedule);
  }
}
