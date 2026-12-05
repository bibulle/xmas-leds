import { Component, OnInit, ChangeDetectionStrategy, inject } from '@angular/core';
import { Point } from '@xmas-leds/api-interfaces';
import { PointsService } from '../points/points.service';
import { AnimationEditorComponent } from '../animation/animation-editor/animation-editor.component';

@Component({
    selector: 'xmas-leds-visu',
    templateUrl: './visu.component.html',
    styleUrls: ['./visu.component.scss'],
    changeDetection: ChangeDetectionStrategy.Eager,
    imports: [AnimationEditorComponent]
})
export class VisuComponent implements OnInit {
  private pointsService = inject(PointsService);

  points: Point[] = [];

  ngOnInit(): void {
    this.pointsService.getPointsFromBackend().then((points) => {
      this.points = points;
    });
  }

}
