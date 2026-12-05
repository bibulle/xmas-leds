import { Component, OnInit, ChangeDetectionStrategy, inject } from '@angular/core';
import { LedsStatus } from '@xmas-leds/api-interfaces';
import { LedsService } from '../leds/leds.service';
import { AnimationService } from '../animation/animation.service';
import { StatusService } from './status.service';
import { MatProgressBar } from '@angular/material/progress-bar';
import { MatButton } from '@angular/material/button';

@Component({
    selector: 'xmas-leds-status',
    templateUrl: './status.component.html',
    styleUrls: ['./status.component.scss'],
    changeDetection: ChangeDetectionStrategy.Eager,
    imports: [MatProgressBar, MatButton]
})
export class StatusComponent implements OnInit {
  private ledsService = inject(LedsService);
  private animationService = inject(AnimationService);
  private statusService = inject(StatusService);

  public ledStatus: LedsStatus | undefined;
  public freeBytes = '';

  progress = 0;
  // current step of a transfer to the tree (#35)
  progressLabel = '';

  ngOnInit() {
    this.statusService.onProgress().subscribe(({ value, label }) => {
      if (value < 100) {
        this.progress = value;
        this.progressLabel = label;
      } else {
        this.progress = 0;
        this.progressLabel = '';
      }
    });
    this.statusService.onStatus().subscribe((status: LedsStatus) => {
      this.ledStatus = status;
      if (status && status.totalBytes && status.usedBytes) {
        this.freeBytes = this.formatSize(status.totalBytes - status.usedBytes);
      }
    });
  }

  formatSize(b: number): string {
    if (b > 1024 * 1024) {
      return (b / 1024 / 1024).toFixed(2) + ' Mo';
    }
    if (b > 1024) {
      return (b / 1024).toFixed(2) + ' Ko';
    }
    return b + 'o';
  }

  startAnims() {
    // console.log("startAnims");
    this.ledsService.toggleStartAnims(true);
  }
  stopAnims() {
    // console.log("stopAnims");
    this.ledsService.toggleStartAnims(false);
  }
}
