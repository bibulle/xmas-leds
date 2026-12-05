 
import { Component, ElementRef, Input, OnInit, ViewChild, ChangeDetectionStrategy, inject } from '@angular/core';
import { FormControl, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { MatSelectChange, MatSelect, MatOption } from '@angular/material/select';
import { ANIM_NAME_MAX, Color, ImageAnimation, Led, LedAnimOption, LedAnimOptionColor, LedAnimOptionType, LedAnimation, Point, cleanAnimName } from '@xmas-leds/api-interfaces';
import { catchError, of } from 'rxjs';
import { LedsService } from '../../leds/leds.service';
import { NotificationService } from '../../notification/notification.service';
import { AnimationService } from '../animation.service';
import { LedAnimationVertical } from '../led-animation-vertical';
import { LedAnimationSparkle } from '../led-animation-sparkle';
import { FileUploadService } from '../file-upload/file-upload.service';
import { LedAnimationImage } from '../led-animation-image';
import { MatFormField, MatHint, MatLabel, MatInput, MatSuffix } from '@angular/material/input';
import { MatButton } from '@angular/material/button';
import { PixelCanvasComponent } from '../pixel-canvas/pixel-canvas.component';

@Component({
    selector: 'xmas-leds-animation-editor',
    templateUrl: './animation-editor.component.html',
    styleUrls: ['./animation-editor.component.scss'],
    changeDetection: ChangeDetectionStrategy.Eager,
    imports: [MatFormField, MatHint, MatLabel, MatSelect, MatOption, MatButton, MatInput, FormsModule, MatSuffix, ReactiveFormsModule, PixelCanvasComponent]
})
export class AnimationEditorComponent implements OnInit {
  private animationService = inject(AnimationService);
  private ledsService = inject(LedsService);
  private fileUploadService = inject(FileUploadService);
  private notificationService = inject(NotificationService);

  private leds: Led[] = [];
  file: File | null = null; // Variable to store file
  loading = false; // Flag variable

  @Input() public points: Point[] = [];
  @ViewChild('inputfile') input?: ElementRef;
  @ViewChild('optionDiv') optionDiv?: ElementRef;

  colorCtrs: { [id: string]: FormControl<string> } = {};

  // Color option values are stored as 'rgb(r, g, b)' (or '#rrggbb'),
  // the native <input type="color"> works with '#rrggbb'
  static toHex(s: string): string {
    const c = Color.fromString(s);
    return '#' + [c.r, c.g, c.b].map((v) => v.toString(16).padStart(2, '0')).join('');
  }
  static fromHex(hex: string): string {
    return Color.toString(Color.fromString(hex));
  }

  optionHide = true;
  options: LedAnimOption[] = [];
  public color = '#FFFF00';

  imageAnimations: ImageAnimation[] = [];

  public animations: LedAnimation[] = [
    new LedAnimationVertical('Vertical', this.animationService),
    new LedAnimationSparkle('Sparkle', this.animationService),
    new LedAnimationImage('Image', this.animationService),
  ];
  selectedAnim: LedAnimation | undefined;

  // name of the animation: chosen when saving, or to rename a saved animation
  animName = '';
  readonly nameMax = ANIM_NAME_MAX;
  // animation to select once the list is refreshed (after a save or a rename)
  private pendingSelect?: string;

  ngOnInit() {
    this.animationService.loadImageAnimations().then((value) => {
      if (value) {
        this.imageAnimations = value;
        this.selectedAnim?.options
          .filter((o) => o.type === LedAnimOptionType.IMAGE)
          .forEach((o) => {
            if (!o.valueI && this.imageAnimations.length > 0) {
              o.valueI = this.imageAnimations[0];
            }
          });
      }
    });
    this.animationService.animationsListNeedRefresh.subscribe(() => {
      // console.log("event received");
      this.refreshData();
    });
    this.refreshData();
  }

  selectAnimChange(event: MatSelectChange) {
    this.selectAnim(event.value as LedAnimation | undefined);
  }

  selectAnim(anim: LedAnimation | undefined) {
    this.selectedAnim = anim;
    // a generator: empty name (automatic name), a saved animation: its name
    this.animName = anim?.existOnBackend ? anim.titre : '';
    if (anim) {

      // if translate option string to color
      anim.options
        .filter((o) => {
          return o.type === LedAnimOptionType.COLOR;
        })
        .forEach((o) => {
          if (o.valueS) {
            this.colorCtrs[o.name] = new FormControl<string>(AnimationEditorComponent.toHex(o.valueS), { nonNullable: true });
          }
        });

      // Init first image option
      anim.options
        .filter((o) => o.type === LedAnimOptionType.IMAGE)
        .forEach((o) => {
          if (!o.valueI && this.imageAnimations.length > 0) {
            o.valueI = this.imageAnimations[0];
          }
          // Initialiser les couleurs dynamiques si c'est une animation Image
          if (o.valueI && anim instanceof LedAnimationImage) {
            // Passer les couleurs sauvegardées (stockées dans valueS de l'option Image)
            anim.updateColorOptionsForImage(o.valueI, o.valueS);
            this.initImageColorControls();
          }
        });
    }
  }

  refreshData() {
    this.animationService.getAnimationsList().then((anims) => {
      // console.log("backend : "+anims);

      // remove not existing
      this.animations = this.animations.filter((anim) => {
        return !anim.existOnBackend || anims.find((a) => a === anim.titre);
      });

      // add new one
      anims.forEach((name) => {
        // console.log(name);
        const anim = this.animations.find((a) => a.titre === name);
        if (!anim) {
          this.animationService.getAnimationFromBackend(name).then((anim) => {
            anim.existOnBackend = true;
            this.animations.push(anim);

            this.animationService.sortAnimations(this.animations);
            if (anim.titre === this.pendingSelect) {
              this.pendingSelect = undefined;
              this.selectAnim(anim);
            }
            // console.log(this.animations);
          });
        }
      });
      if (!this.animations.find((v) => v.titre === this.selectedAnim?.titre)) {
        this.selectAnim(undefined);
      }
    });
  }

  onImageClick(image: ImageAnimation) {
    console.log(`onImageClick(${image.name})`);
    this.selectedAnim?.options
      .filter((o) => o.type === LedAnimOptionType.IMAGE)
      .forEach((o) => {
        o.valueI = image;
      });

    // Mettre à jour les options de couleur dynamiques pour LedAnimationImage
    if (this.selectedAnim instanceof LedAnimationImage) {
      this.selectedAnim.updateColorOptionsForImage(image);
      // Initialiser les FormControl pour les nouvelles couleurs
      this.initImageColorControls();
    }
  }

  // Initialise les FormControl pour les couleurs de l'image
  initImageColorControls() {
    if (this.selectedAnim instanceof LedAnimationImage) {
      this.selectedAnim.imageColorOptions.forEach((o) => {
        if (o.valueS) {
          this.colorCtrs[o.name] = new FormControl<string>(AnimationEditorComponent.toHex(o.valueS), { nonNullable: true });
        }
      });
    }
  }

  // Retourne les options de couleur dynamiques pour l'image sélectionnée
  getImageColorOptions(): LedAnimOptionColor[] {
    if (this.selectedAnim instanceof LedAnimationImage) {
      return this.selectedAnim.imageColorOptions;
    }
    return [];
  }

  // ------------------------------------------------------------------
  // Name
  // ------------------------------------------------------------------
  get cleanedName(): string {
    return cleanAnimName(this.animName);
  }

  // the hint under the name field
  get nameHint(): string {
    if (!this.cleanedName) {
      return this.selectedAnim?.type ? `Automatique : ${this.selectedAnim.type}_0001…` : '';
    }
    if (this.cleanedName !== this.animName.trim()) {
      return `→ ${this.cleanedName}`;
    }
    return '';
  }

  get canRename(): boolean {
    return !!this.selectedAnim?.existOnBackend && !!this.cleanedName && this.cleanedName !== this.selectedAnim.titre;
  }

  async save() {
    if (!this.selectedAnim?.saveFileToBackend) {
      return;
    }
    // the saved animation is selected (it can be renamed or edited right away)
    const name = await this.animationService.saveFileToBackend(this.selectedAnim, this.animName).catch(() => undefined);
    if (name) {
      this.pendingSelect = name;
    }
  }

  async rename() {
    if (!this.selectedAnim || !this.canRename) {
      return;
    }
    const name = await this.animationService.renameAnimation(this.selectedAnim.titre, this.animName).catch(() => undefined);
    if (name) {
      this.pendingSelect = name;
    }
  }

  calculateClicked() {
    if (!this.selectedAnim || !this.selectedAnim.calculate || !this.selectedAnim.calculateInternal) {
      return;
    }
    // get Colors from standard options
    this.selectedAnim.options
      .filter((o) => o.type === LedAnimOptionType.COLOR)
      .forEach((o) => {
        if (this.colorCtrs[o.name]) {
          o.valueS = AnimationEditorComponent.fromHex(this.colorCtrs[o.name].value);
        }
      });

    // get Colors from image color options (for LedAnimationImage)
    if (this.selectedAnim instanceof LedAnimationImage) {
      this.selectedAnim.imageColorOptions.forEach((o) => {
        if (this.colorCtrs[o.name]) {
          o.valueS = AnimationEditorComponent.fromHex(this.colorCtrs[o.name].value);
        }
      });
    }

    this.selectedAnim.calculate(this.points);
  }

  fileUploadButtonClicked() {
    if (this.input) {
      this.input.nativeElement.click();
    }
  }

  // On file Select
  fileUploadChange(event: Event) {
    const target = event.target as HTMLInputElement;

    if (target && target.files && target.files.length) {
      this.file = target.files[0];
      console.log(this.file);
    }
  }

  // OnClick of button Upload
  onUpload() {
    this.loading = !this.loading;
    // console.log(this.file);
    if (this.file) {
      this.fileUploadService
        .upload(this.file)
        .pipe(
          catchError((error) => {
            this.notificationService.launchNotif_ERROR(error);
            console.error(error);
            if (error && error.error && error.error.message) {
              console.error(`Error: ${error.error.message}`);
            } else {
              console.error(`Error: ${error.message}`);
            }
            return of('');
          })
        )
        .subscribe({
          next: (response) => {
            this.animationService.animationsListNeedRefresh.next(true);
            this.file = null;
            console.log(response);
          },
          error: (error) => {
            this.notificationService.launchNotif_ERROR(error);
            console.error(`${error.message} : ${error.response?.data} (${error.request.path})`);
            // reject(new HttpException(`Cannot connect to Strip (${error})`, HttpStatus.INTERNAL_SERVER_ERROR));
          },
        });
    }
  }

  // shownOptions(options: LedAnimOption[], event: MouseEvent) {
  //   if (this.optionDiv) {
  //     this.optionDiv.nativeElement.style.left = event.clientX+"px";
  //     this.optionDiv.nativeElement.style.top  = event.clientY+"px";
  //   }
  //   this.optionHide = false;
  //   this.options = options;
  // }
  // hideOptions() {
  //   console.log(this.options);

  //   this.optionHide = true;
  // }
}
