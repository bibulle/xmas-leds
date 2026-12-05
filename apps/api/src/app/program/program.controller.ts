import { Body, Controller, Get, HttpException, HttpStatus, Logger, Post } from '@nestjs/common';
import { ApiReturn, LedProgram, ProgramSend, ProgramSendStep } from '@xmas-leds/api-interfaces';
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, statSync, writeFileSync, writeSync } from 'fs';
import 'multer';
import { tmpdir } from 'os';
import { basename, join } from 'path';
import { AnimationService } from '../animation/animation.service';
import { LedsService } from '../leds/leds.service';
import { StatusGateway } from '../status/status.gateway';
import { EventsService } from '../events/events.service';

@Controller('program')
export class ProgramController {
  readonly logger = new Logger(ProgramController.name);

  constructor(private ledsService: LedsService, private animationService: AnimationService, private readonly progressGateway: StatusGateway, private events: EventsService) {
    // MulterModule.register({
    //   dest: './upload',
    // });
  }

  // ====================================
  // route to get animation files from backend
  // ====================================
  @Get()
  async getProgram(): Promise<ApiReturn> {
    return new Promise<ApiReturn>((resolve) => {
      const fileName = this.getFileName();

      if (!existsSync(fileName)) {
        throw new HttpException('Programme introuvable', HttpStatus.NOT_FOUND);
      }

      const program = new LedProgram();

      const content = readFileSync(fileName).toString();
      content.split(/\r?\n/).forEach((lineStr) => {
        const lineSplit = lineStr.split(/ /).map((s) => s.trim());
        if (lineSplit[0]) {
          program.anims.push(lineSplit[0]);
          program.repeat[lineSplit[0]] = +lineSplit[1];
        }
      });

      // this.logger.debug(JSON.stringify(program));
      resolve({ program: program, lastSend: this.readLastSend() });
    });
  }

  // the last send, with the animations changed on the server since
  private readLastSend(): ProgramSend | undefined {
    try {
      if (!existsSync(this.getLastSendFileName())) return undefined;
      const lastSend = JSON.parse(readFileSync(this.getLastSendFileName()).toString()) as ProgramSend;
      lastSend.modified = lastSend.anims.filter((a) => this.animMtime(a) !== lastSend.mtimes?.[a]);
      return lastSend;
    } catch (error) {
      this.logger.warn(`Cannot read the last send: ${error}`);
      return undefined;
    }
  }

  private animMtime(anim: string): number | undefined {
    const fileName = this.animationService.getFileName(anim);
    return existsSync(fileName) ? statSync(fileName).mtimeMs : undefined;
  }

  // ====================================
  // route to save program files to the backend
  // ====================================
  @Post('/save')
  async saveProgram(@Body('program') program: LedProgram): Promise<ApiReturn> {
    return new Promise<ApiReturn>((resolve) => {
      // this.logger.log(anim)
      if (!program || !program.repeat || program.repeat.length === 0) {
        throw new HttpException('Bad request', HttpStatus.BAD_REQUEST);
      }

      // Create the content
      const content = program.anims.map((key) => `${key} ${program.repeat[key]}`).join('\n');
      // this.logger.log(content);

      mkdirSync('data', { recursive: true });

      // Save
      this.logger.debug(`Start save program on server`);
      writeFileSync(this.getFileName(), Buffer.from(content));
      this.logger.debug(`OK    save program on server`);

      resolve({ ok: 'Programme enregistré' });
    });
  }

  // ====================================
  // route to send program files to the tree
  // ====================================
  @Post('/sendToTree')
  async sendToTree(@Body('program') program: LedProgram, @Body('power') power?: number, @Body('divisor') divisor?: number): Promise<ApiReturn> {
    // power in % (the colors are divided by 100 / power), divisor: former clients
    if (!(power > 0)) {
      power = divisor > 0 ? Math.round(100 / divisor) : 100;
    }
    power = Math.min(100, power);
    if (this.ledsService.transferring) {
      throw new HttpException('Un programme est déjà en cours d\'envoi au sapin', HttpStatus.CONFLICT);
    }
    // the status check pauses meanwhile (the ESP32 handles one request at a time)
    return this.ledsService.duringTransfer(() => this.doSendToTree(program, power));
  }

  // The tree is never left without a program (#35): nothing is deleted first,
  // only the animations the new program does not use, and the program is sent last.
  // (the firmware skips an animation of the program that is missing)
  private async doSendToTree(program: LedProgram, power: number): Promise<ApiReturn> {
    const divisor = 100 / power;
    const anims = program.anims.filter((a) => program.repeat[a] > 0);
    // what is kept in data/last-send.json, shown on the Programme page
    const report: ProgramSend = { date: new Date().toISOString(), ok: false, power, anims, repeat: {}, mtimes: {}, steps: [] };
    anims.forEach((a) => {
      report.repeat[a] = program.repeat[a];
      report.mtimes[a] = this.animMtime(a);
    });
    const done = (label: string, ok = true) => report.steps.push({ label, time: new Date().toISOString(), ok } as ProgramSendStep);

    const total = anims.length + 4;
    let stepIndex = 0;
    let step = '';
    const progress = (label: string) => {
      step = label;
      this.progressGateway.sendProgress((100 * stepIndex++) / total, label);
    };

    try {
      progress('Sauvegarde du programme');
      await this.saveProgram(program);

      progress('Lecture des animations du sapin');
      const onTree = (await this.ledsService.getAnimsFromStrip()).animations;

      const unused = onTree.filter((a) => !anims.includes(a));
      progress(`Suppression des animations inutilisées (${unused.length})`);
      for (const anim of unused) {
        step = `Suppression de ${anim}`;
        try {
          await this.ledsService.deleteFromStrip(anim);
        } catch (error) {
          // already gone: fine
          if (error?.response?.status !== 404) throw error;
        }
      }
      done(`Animations inutilisées supprimées (${unused.length})`);

      for (const [i, anim] of anims.entries()) {
        progress(`Envoi de ${anim} (${i + 1}/${anims.length})`);
        const binaryPath = await this.convertCSVToBinary(this.animationService.getFileName(anim), divisor);
        await this.ledsService.uploadToStrip(anim, binaryPath, true);
      }
      done(anims.length > 1 ? `${anims.length} animations envoyées` : `${anims.length} animation envoyée`);

      progress('Envoi du programme');
      await this.ledsService.uploadToStrip(basename(this.getFileName(), '.csv'), this.getFileName(), false);
      done('Programme envoyé');
      report.ok = true;

      // the space used on the tree (not an error if it does not answer)
      try {
        const status = await this.ledsService.getStatus();
        report.usedBytes = status.usedBytes;
        report.totalBytes = status.totalBytes;
      } catch {
        // nothing
      }
      this.saveLastSend(report);

      this.progressGateway.sendProgress(100, 'Programme envoyé');
      this.events.add('send', anims.length > 1 ? `Programme envoyé au sapin (${anims.length} animations)` : `Programme envoyé au sapin (${anims.length} animation)`, true);
      this.logger.log(`Program sent to the tree (${anims.length} animations, ${unused.length} deleted)`);
      return { ok: 'Programme envoyé au sapin' };
    } catch (error) {
      // the progress bar is closed, the message says which step failed and why
      this.progressGateway.sendProgress(100, '');
      const message = `${step} : échec (${LedsService.treeErrorMessage(error)})`;
      done(message, false);
      this.saveLastSend(report);
      this.events.add('send', `Échec de l'envoi du programme : ${message}`, false);
      this.logger.error(`Error sending program to tree: ${message}`);
      throw new HttpException(message, HttpStatus.BAD_GATEWAY);
    }
  }

  async convertCSVToBinary(csvPath: string, divisor: number): Promise<string> {
    // Vérification de l'extension .csv et création du chemin .bin
    if (!csvPath.endsWith('.csv')) {
      throw new Error("Erreur : Le fichier source doit avoir l'extension .csv");
    }

    // Création d'un fichier temporaire pour le fichier binaire
    const binaryPath = join(tmpdir(), basename(csvPath).replace('.csv', '.bin'));

    try {
      // Lecture du fichier CSV et ouverture du fichier binaire
      const csvData = readFileSync(csvPath, 'utf-8').split('\n');
      const binFile = openSync(binaryPath, 'w');

      for (let line of csvData) {
        line = line.trim();
        // Ignorer les lignes de commentaire
        if (line.startsWith('#') || line === '') continue;

        // Séparer la durée et les données LED
        // eslint-disable-next-line prefer-const
        let [durationStr, ...ledDataArray] = line.split(',');
        const duration = parseInt(durationStr);

        // Write duration as Little-Endian (LSB first)
        const durationBuffer = Buffer.alloc(2);
        durationBuffer[0] = duration & 0xFF;        // Low byte
        durationBuffer[1] = (duration >> 8) & 0xFF; // High byte
        writeSync(binFile, durationBuffer);

        // Compter le nombre de LEDs
        if (ledDataArray.length === 1 && ledDataArray[0].trim() === "") {
          ledDataArray = [];
        }
        const numLeds = ledDataArray.length;

        // Write numLeds as Little-Endian (LSB first)
        const numLedsBuffer = Buffer.alloc(2);
        numLedsBuffer[0] = numLeds & 0xFF;        // Low byte
        numLedsBuffer[1] = (numLeds >> 8) & 0xFF; // High byte
        writeSync(binFile, numLedsBuffer);

        // Traiter les données de chaque LED
        for (const segment of ledDataArray) {
          const trimmedSegment = segment.trim();
          const [idStr, rStr, gStr, bStr] = trimmedSegment.split(' ');

          // Convertir les valeurs en entiers
          const id = parseInt(idStr);
          const r = Math.round(parseInt(rStr)/divisor);
          const g = Math.round(parseInt(gStr)/divisor);
          const b = Math.round(parseInt(bStr)/divisor);

          // Créer un buffer pour chaque LED - write bytes explicitly as Little-Endian
          const ledBuffer = Buffer.alloc(5); // 2 octets pour ID + 3 octets pour RGB
          ledBuffer[0] = id & 0xFF;        // ID Low byte
          ledBuffer[1] = (id >> 8) & 0xFF; // ID High byte
          ledBuffer[2] = r;                // R
          ledBuffer[3] = g;                // G
          ledBuffer[4] = b;                // B

          writeSync(binFile, ledBuffer);
        }
      }

      closeSync(binFile);
      //console.log('Conversion terminée avec succès !');
      return binaryPath;
    } catch (error) {
      console.error('Erreur lors de la conversion :', error);
      throw error;
    }
  }

  // // ====================================
  // // route to upload animation files to the backend
  // // ====================================
  // @Post('/upload')
  // @UseInterceptors(
  //   FileInterceptor('file', {
  //     storage: diskStorage({
  //       destination: './data/animations/',
  //       filename: (req, file, callback) => {
  //         callback(null, file.originalName);
  //       },
  //     }),
  //   })
  // )
  // async uploadAnim(
  //   @UploadedFile(
  //     new ParseFilePipe({
  //       validators: [new MaxFileSizeValidator({ maxSize: 1024 * 1024 }), new FileTypeValidator({ fileType: 'csv' })],
  //     })
  //   )
  //   file: Express.Multer.File
  // ): Promise<ApiReturn> {
  //   return new Promise<ApiReturn>((resolve) => {
  //     this.logger.log(`save file to '${file.path}'`);
  //     resolve({ ok: 'OK' });
  //   });
  // }

  // // ====================================
  // // route to delete animation files from backend
  // // ====================================
  // @Delete(':name')
  // async deleteAnim(@Param('name') name: string): Promise<ApiReturn> {
  //   return new Promise<ApiReturn>((resolve) => {
  //     if (!name) {
  //       throw new HttpException('Bad request', HttpStatus.BAD_REQUEST);
  //     }

  //     const fileName = this.getFileName(name);

  //     if (!existsSync(fileName)) {
  //       throw new HttpException('Animation introuvable', HttpStatus.NOT_FOUND);
  //     }

  //     unlinkSync(fileName);

  //     resolve({ ok: 'OK' });
  //   });
  // }

  // // ====================================
  // // Route to get all already stored anim in the led strips
  // // ====================================
  // @Get('leds')
  // async getAnimsFromStrip(): Promise<ApiReturn> {
  //   return new Promise<ApiReturn>((resolve, reject) => {
  //     this.ledsService
  //       .getAnimsFromStrip()
  //       .then((m) => {
  //         // this.logger.log(m);
  //         resolve({ animations: m.animations });
  //       })
  //       .catch((reason) => {
  //         reject(reason);
  //       });
  //   });
  // }

  // // ====================================
  // // Route to get all already stored anim in the backend
  // // ====================================
  // @Get('')
  // async getFiles(): Promise<ApiReturn> {
  //   return new Promise<ApiReturn>((resolve) => {
  //     const lst = readdirSync('data/animations')
  //       .filter((f) => f.endsWith('.csv'))
  //       .map((f) => f.slice(0, -4));

  //     // this.logger.log(lst);

  //     resolve({ animations: lst });
  //   });
  // }

  // // ====================================
  // // Route to push file to strips (from backend)
  // // ====================================
  // @Get('leds/push/:name')
  // async sendAnimToTree(@Param('name') name: string): Promise<ApiReturn> {
  //   return new Promise<ApiReturn>((resolve, reject) => {
  //     if (!name) {
  //       throw new HttpException('Bad request', HttpStatus.BAD_REQUEST);
  //     }

  //     const fileName = this.getFileName(name);

  //     this.ledsService
  //       .uploadToStrip(name, fileName)
  //       .then((m) => {
  //         resolve({ ok: m });
  //       })
  //       .catch((reason) => {
  //         reject(reason);
  //       });
  //   });
  // }

  // // ====================================
  // // route to delete animation files from strip
  // // ====================================
  // @Delete('/leds/:name')
  // async deleteAnimFromStrip(@Param('name') name: string): Promise<ApiReturn> {
  //   if (!name) {
  //     throw new HttpException('Bad request', HttpStatus.BAD_REQUEST);
  //   }

  //   return new Promise<ApiReturn>((resolve, reject) => {
  //     this.ledsService
  //       .deleteFromStrip(name)
  //       .then((m) => {
  //         resolve({ ok: m });
  //       })
  //       .catch((reason) => {
  //         reject(reason);
  //       });
  //   });
  // }

  // // ====================================
  // // route to exec animation on strip
  // // ====================================
  // @Get('/leds/exec/:name')
  // async execAnimOnStrip(@Param('name') name: string): Promise<ApiReturn> {
  //   if (!name) {
  //     throw new HttpException('Bad request', HttpStatus.BAD_REQUEST);
  //   }

  //   return new Promise<ApiReturn>((resolve, reject) => {
  //     this.ledsService
  //       .execOnStrip(name)
  //       .then((m) => {
  //         resolve({ ok: m });
  //       })
  //       .catch((reason) => {
  //         reject(reason);
  //       });
  //   });
  // }

  // // ====================================
  // // route to stop animations on strip
  // // ====================================
  // @Get('/stop')
  // async stopAnims(): Promise<ApiReturn> {
  //   // this.logger.log("stopAnims");
  //   return new Promise<ApiReturn>((resolve, reject) => {
  //     this.ledsService
  //       .stopAnims()
  //       .then((m) => {
  //         resolve({ ok: m });
  //       })
  //       .catch((reason) => {
  //         reject(reason);
  //       });
  //   });
  // }

  // // ====================================
  // // route to start animations on strip
  // // ====================================
  // @Get('/start')
  // async startAnims(): Promise<ApiReturn> {
  //   // this.logger.log("startAnims");
  //   return new Promise<ApiReturn>((resolve, reject) => {
  //     this.ledsService
  //       .startAnims()
  //       .then((m) => {
  //         resolve({ ok: m });
  //       })
  //       .catch((reason) => {
  //         reject(reason);
  //       });
  //   });
  // }

  // method to get filename in the backend from an ani name
  getFileName(): string {
    return `data/program.csv`;
  }

  getLastSendFileName(): string {
    return this.animationService.lastSendFile;
  }

  private saveLastSend(report: ProgramSend) {
    try {
      mkdirSync('data', { recursive: true });
      writeFileSync(this.getLastSendFileName(), JSON.stringify(report, null, 2));
    } catch (error) {
      this.logger.warn(`Cannot save the last send: ${error}`);
    }
  }
}
