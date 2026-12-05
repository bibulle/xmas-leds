import { Body, Controller, Delete, FileTypeValidator, Get, HttpException, HttpStatus, Logger, MaxFileSizeValidator, Param, ParseFilePipe, Post, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ANIM_TYPES, ApiReturn, Color, Led, LedAnimation, Line, cleanAnimName } from '@xmas-leds/api-interfaces';
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, unlinkSync, writeFileSync } from 'fs';
import 'multer';
import { diskStorage } from 'multer';
import { LedsService } from '../leds/leds.service';
import { AnimationService } from './animation.service';

@Controller('anim')
export class AnimationController {
  readonly logger = new Logger(AnimationController.name);

  constructor(private ledsService: LedsService, private animationService: AnimationService) {
    // MulterModule.register({
    //   dest: './upload',
    // });
  }

  // ====================================
  // route to save animation files to the backend
  // ====================================
  @Post('/save')
  async saveAnim(@Body('anim') anim: LedAnimation): Promise<ApiReturn> {
    return new Promise<ApiReturn>((resolve) => {
      // this.logger.log(anim)
      if (!anim || !anim.lines || anim.lines.length === 0) {
        throw new HttpException('Bad request', HttpStatus.BAD_REQUEST);
      }

      // Create the contents
      // console.log(lines);
      let content = '';
      // add the generator (the name can be anything, the editor needs it to edit the animation again)
      const type = ANIM_TYPES.includes(anim.type) ? anim.type : AnimationService.typeFromHeader(anim.titre);
      content += `# ${type ?? cleanAnimName(anim.titre)}\r\n`;
      // add anim options
      content += `# ${JSON.stringify(anim.options)}\r\n`;
      // add lines

      const previousLineMap = new Map<number, Led>();

      anim.lines.forEach((line, lineIndex) => {
        content += `${line.duration}, `;
        let ledWritten = 0;

        line.leds = line.leds.sort((a, b) => {
          return a.index - b.index;
        });

        // if (lineIndex < 2) this.logger.log(`line ${lineIndex} led ${line.leds.length}`);
        line.leds.forEach((led) => {
          const previousLed = previousLineMap.get(led.index);
          // if (lineIndex < 2) this.logger.log(`line ${lineIndex} led ${led.index} value ${ledWritten} ${previousLed}`);

          // Vérifier si la LED a été modifiée par rapport à la ligne précédente
          if (
            lineIndex === 0 || // Toujours inclure la première ligne entière
            !previousLed || // Inclure si aucune LED précédente pour comparer
            previousLed.r !== led.r ||
            previousLed.g !== led.g ||
            previousLed.b !== led.b
          ) {
            content += `${ledWritten === 0 ? '' : ', '}${led.index} ${led.r} ${led.g} ${led.b}`;
            ledWritten++;
          }
        });
        content += '\r\n';

        // Mettre à jour previousLineMap pour la prochaine ligne
        previousLineMap.clear();
        line.leds.forEach((led) => {
          previousLineMap.set(led.index, led);
        });
      });

      // this.logger.log(content);

      mkdirSync('data/animations', { recursive: true });

      // If file exist, check if something change
      // let currentContent = '';
      // if (existsSync(this.getFileName(anim.titre))) {
      //   currentContent = readFileSync(this.getFileName(anim.titre)).toString();
      // }
      // if (currentContent === content) {
      //   return resolve({ ok: 'Rien à enregistrer' });
      // }

      // the name chosen by the user, or <type>_000N (an existing animation is never overwritten)
      const name = this.animationService.chooseSaveName(anim.titre, type);
      this.logger.debug(`save anim '${anim.titre}' as '${name}'`);
      writeFileSync(this.animationService.getFileName(name), Buffer.from(content));

      resolve({ ok: 'OK', name });
    });
  }

  // ====================================
  // route to rename an animation: on the server, in the program, and on the tree
  // (the tree is optional: if it does not answer, the next "send to tree" puts it right)
  // ====================================
  @Post('/rename')
  async renameAnim(@Body('from') from: string, @Body('to') to: string): Promise<ApiReturn> {
    const name = cleanAnimName(to);
    if (!from || !name) {
      throw new HttpException('Nom invalide', HttpStatus.BAD_REQUEST);
    }
    if (ANIM_TYPES.includes(name)) {
      throw new HttpException(`« ${name} » est réservé (nom d'un générateur)`, HttpStatus.BAD_REQUEST);
    }
    const fromFile = this.animationService.getFileName(from);
    const toFile = this.animationService.getFileName(name);
    if (!existsSync(fromFile)) {
      throw new HttpException('Animation introuvable', HttpStatus.NOT_FOUND);
    }
    if (name === from) {
      return { ok: 'Rien à renommer', name };
    }
    if (existsSync(toFile)) {
      throw new HttpException(`Une animation s'appelle déjà « ${name} »`, HttpStatus.CONFLICT);
    }

    renameSync(fromFile, toFile);
    const inProgram = this.animationService.renameInProgram(from, name);
    this.logger.log(`anim '${from}' renamed '${name}'${inProgram ? ' (in the program too)' : ''}`);

    // on the tree: rename the animation, and send the program again if it uses it
    let warning: string | undefined;
    if (!this.ledsService.transferring) {
      try {
        const onTree = (await this.ledsService.getAnimsFromStrip()).animations;
        if (onTree.includes(from)) {
          await this.ledsService.withRetry(`rename ${from}`, () => this.ledsService.renameAnim(from, name));
        }
        if (inProgram && existsSync(this.animationService.programFile)) {
          await this.ledsService.uploadToStrip('program', this.animationService.programFile, false);
        }
        this.animationService.renameInLastSend(from, name);
      } catch (error) {
        this.logger.warn(`rename on the tree failed: ${LedsService.treeErrorMessage(error)}`);
        warning = `Renommée en ${name} sur le serveur, mais pas sur le sapin (${LedsService.treeErrorMessage(error)}) : renvoie le programme au sapin`;
      }
    } else {
      warning = `Renommée en ${name} sur le serveur ; un envoi au sapin est en cours, renvoie le programme ensuite`;
    }

    return { ok: 'Animation renommée', name, warning };
  }

  // ====================================
  // route to upload animation files to the backend
  // ====================================
  @Post('/upload')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: diskStorage({
        destination: './data/animations/',
        filename: (req, file, callback) => {
          callback(null, file.originalname);
        },
      }),
    })
  )
  async uploadAnim(
    @UploadedFile(
      new ParseFilePipe({
        validators: [new MaxFileSizeValidator({ maxSize: 1024 * 1024 }), new FileTypeValidator({ fileType: 'csv', skipMagicNumbersValidation: true })],
      })
    )
    file: Express.Multer.File
  ): Promise<ApiReturn> {
    return new Promise<ApiReturn>((resolve) => {
      this.logger.log(`save file to '${file.path}'`);
      resolve({ ok: 'Fichier enregistré' });
    });
  }

  // ====================================
  // route to delete animation files from backend
  // ====================================
  @Delete(':name')
  async deleteAnim(@Param('name') name: string): Promise<ApiReturn> {
    return new Promise<ApiReturn>((resolve) => {
      if (!name) {
        throw new HttpException('Bad request', HttpStatus.BAD_REQUEST);
      }

      const fileName = this.animationService.getFileName(name);

      if (!existsSync(fileName)) {
        throw new HttpException('Animation introuvable', HttpStatus.NOT_FOUND);
      }

      unlinkSync(fileName);

      resolve({ ok: 'Animation supprimée' });
    });
  }

  // ====================================
  // Route to get all already stored anim in the led strips
  // ====================================
  @Get('leds')
  async getAnimsFromStrip(): Promise<ApiReturn> {
    return new Promise<ApiReturn>((resolve, reject) => {
      this.ledsService
        .getAnimsFromStrip()
        .then((m) => {
          // this.logger.log(m);
          resolve({ animations: m.animations });
        })
        .catch((reason) => {
          reject(reason);
        });
    });
  }

  // ====================================
  // Route to get all already stored anim in the backend
  // ====================================
  @Get('')
  async getFiles(): Promise<ApiReturn> {
    return new Promise<ApiReturn>((resolve) => {
      const lst = readdirSync('data/animations')
        .filter((f) => f.endsWith('.csv'))
        .map((f) => f.slice(0, -4));

      // this.logger.log(lst);

      resolve({ animations: lst });
    });
  }

  // ====================================
  // Route to push file to strips (from backend)
  // ====================================
  @Get('leds/push/:name')
  async sendAnimToTree(@Param('name') name: string): Promise<ApiReturn> {
    return new Promise<ApiReturn>((resolve, reject) => {
      if (!name) {
        throw new HttpException('Bad request', HttpStatus.BAD_REQUEST);
      }

      const fileName = this.animationService.getFileName(name);

      this.ledsService
        .uploadToStrip(name, fileName, false)
        .then((m) => {
          resolve({ ok: m });
        })
        .catch((reason) => {
          reject(reason);
        });
    });
  }

  // ====================================
  // route to delete animation files from strip
  // ====================================
  @Delete('/leds/:name')
  async deleteAnimFromStrip(@Param('name') name: string): Promise<ApiReturn> {
    if (!name) {
      throw new HttpException('Bad request', HttpStatus.BAD_REQUEST);
    }

    return new Promise<ApiReturn>((resolve, reject) => {
      this.ledsService
        .deleteFromStrip(name)
        .then((m) => {
          resolve({ ok: m });
        })
        .catch((reason) => {
          reject(reason);
        });
    });
  }

  // ====================================
  // route to exec animation on strip
  // ====================================
  @Get('/leds/exec/:name')
  async execAnimOnStrip(@Param('name') name: string): Promise<ApiReturn> {
    if (!name) {
      throw new HttpException('Bad request', HttpStatus.BAD_REQUEST);
    }

    return new Promise<ApiReturn>((resolve, reject) => {
      this.ledsService
        .execOnStrip(name)
        .then((m) => {
          resolve({ ok: m });
        })
        .catch((reason) => {
          reject(reason);
        });
    });
  }

  // ====================================
  // route to stop animations on strip
  // ====================================
  @Get('/stop')
  async stopAnims(): Promise<ApiReturn> {
    // this.logger.log("stopAnims");
    return new Promise<ApiReturn>((resolve, reject) => {
      this.ledsService
        .stopAnims()
        .then((m) => {
          resolve({ ok: m });
        })
        .catch((reason) => {
          reject(reason);
        });
    });
  }

  // ====================================
  // route to start animations on strip
  // ====================================
  @Get('/start')
  async startAnims(): Promise<ApiReturn> {
    // this.logger.log("startAnims");
    return new Promise<ApiReturn>((resolve, reject) => {
      this.ledsService
        .startAnims()
        .then((m) => {
          resolve({ ok: m });
        })
        .catch((reason) => {
          reject(reason);
        });
    });
  }

  // ====================================
  // route to get animation images from backend
  // ====================================
  @Get('/images')
  async getImageAnimations(): Promise<ApiReturn> {
    const animations = await this.animationService.getAllImageAnimations();

    return { images: animations };
  }

  // ====================================
  // route to generate image animation with custom colors
  // ====================================
  @Post('/images/generate')
  async generateImageWithColors(@Body('imageName') imageName: string, @Body('colors') colors: Color[]): Promise<ApiReturn> {
    this.logger.log(`generateImageWithColors: imageName=${imageName}, colors=${JSON.stringify(colors)}`);
    if (!imageName) {
      throw new HttpException('Bad request: imageName required', HttpStatus.BAD_REQUEST);
    }

    const animation = this.animationService.generateImageWithColors(imageName, colors || []);

    if (!animation) {
      throw new HttpException(`Image introuvable : ${imageName}`, HttpStatus.NOT_FOUND);
    }

    this.logger.log(`generateImageWithColors: returning animation with ${animation.frames.length} frames`);
    return { images: [animation] };
  }

  // ====================================
  // route to get animation files from backend
  // ====================================
  @Get(':name')
  async getAnim(@Param('name') name: string): Promise<ApiReturn> {
    return new Promise<ApiReturn>((resolve) => {
      if (!name) {
        throw new HttpException('Bad request', HttpStatus.BAD_REQUEST);
      }

      const fileName = this.animationService.getFileName(name);

      if (!existsSync(fileName)) {
        throw new HttpException('Animation introuvable', HttpStatus.NOT_FOUND);
      }

      const lines: Line[] = [];
      let options = [];
      const content = readFileSync(fileName).toString();
      const type = AnimationService.typeFromHeader(content.split(/\r?\n/)[0]);
      content.split(/\r?\n/).forEach((lineStr, index) => {
        if (lineStr.startsWith('# ')) {
          if (index == 1) {
            options = JSON.parse(lineStr.replace(/^# /, ''));
          }
        } else {
          const lineSplit = lineStr.split(/,/).map((s) => s.trim());
          if (lineSplit.length > 0) {
            const duration = +lineSplit[0];
            const leds: Led[] = lineSplit
              .filter((v, i) => i > 0)
              .map((l) => {
                const numbers = l
                  .split(/ /)
                  .map((s) => s.trim())
                  .map((v) => +v);
                if (l === '') {
                  return undefined;
                } else if (numbers.length != 4) {
                  this.logger.error(`line ${index + 1} : '${lineStr}'`);
                  throw new HttpException(`Erreur de format dans l'animation « ${name} » (ligne ${index + 1})`, HttpStatus.INTERNAL_SERVER_ERROR);
                }
                return { index: numbers[0], r: numbers[1], g: numbers[2], b: numbers[3] };
              })
              .filter((l) => l !== undefined);
            // this.logger.debug(leds);
            lines.push({ duration: duration, leds: leds });
          }
        }
      });

      resolve({ anim: { titre: name, type, existOnBackend: true, existOnTree: false, lines: lines, options: options } });
    });
  }
}
