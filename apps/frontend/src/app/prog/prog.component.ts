import { Component, Input, OnInit, ChangeDetectionStrategy, inject } from '@angular/core';
import { Point } from '@xmas-leds/api-interfaces';
import { AnimationService } from '../animation/animation.service';
import { PointsService } from '../points/points.service';
import { AnimationDisplayComponent } from '../animation/animation-display/animation-display.component';
import { TreeComponent } from '../tree/tree.component';

@Component({
    selector: 'xmas-leds-prog',
    templateUrl: './prog.component.html',
    styleUrl: './prog.component.scss',
    changeDetection: ChangeDetectionStrategy.Eager,
    imports: [AnimationDisplayComponent, TreeComponent]
})
export class ProgComponent implements OnInit {
  private pointsService = inject(PointsService);
  private animationService = inject(AnimationService);

  
  @Input() public points: Point[] = [];

  ngOnInit(): void {
    this.pointsService.getPointsFromBackend().then((points) => {
      this.points = points;
    });
  }

  
}
