/* eslint-disable @typescript-eslint/no-explicit-any */
// leds.controller.ts
import { All, Controller, Get, Post, Delete, Query, HttpException, HttpStatus, NotFoundException } from '@nestjs/common';
import { LedsStatus } from '@xmas-leds/api-interfaces';

@Controller()
export class LedsController {
  // Pour simuler les états des animations, des LEDs, etc.
  private animations = [
    { type: 'file', name: 'animations/Sparkle_0010.bin', size: '229060' },
    { type: 'file', name: 'animations/program.csv', size: '214' },
  ];
  private ledStatus: LedsStatus = {
    defined: true,
    up: 772556,
    heapSize: 323424,
    heapFree: 227432,
    heapMin: 223224,
    heapMax: 110580,
    totalBytes: 1441792,
    usedBytes: 249856,
    animOn: true,
  };

  // Route /list pour lister les fichiers d'animations
  @Get('/list')
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  handleFileList(@Query('dir') dir: string): any[] {
    return this.animations;
  }

  // Route /strip/clear pour effacer la bande de LEDs
  @Get('/strip/clear')
  handleStripClear(): string {
    return ;
  }

  // Route /strip/set pour configurer une couleur spécifique
  @Get('/strip/set')
  handleStripSet(): string {
    return ;
  }

  // Route /strip/change pour changer l'état de la bande de LEDs
  // (the API sends a POST, like the ESP32 which accepts any method)
  @All('/strip/change')
  handleStripChange(): string {
    return 'OK';
  }

  // Route /getStatus pour obtenir l'état actuel de la bande de LEDs
  @Get('/getStatus')
  handleGetStatus() {
    return this.ledStatus;
  }

  // Route /anim/stop pour arrêter une animation
  @Get('/anim/stop')
  handleAnimStop(): string {
    this.ledStatus.animOn = false;
    return ;
  }

  // Route /anim/start pour démarrer une animation
  @Get('/anim/start')
  handleAnimStart(): string {
    this.ledStatus.animOn = true;
    return ;
  }

  // Route /upload pour télécharger un fichier d'animation (POST)
  @Post('/upload')
  handleFileUpload(): string {
    return ;
  }

  // Route /anim pour supprimer un fichier d'animation (DELETE ?name=xxx)
  @Delete('/anim')
  handleFileDelete(@Query('name') name: string) {
    const base = (name || '').replace(/^\/?(animations\/)?/, '').replace(/[.](bin|csv)$/, '');
    const before = this.animations.length;
    this.animations = this.animations.filter((a) => a.name !== `animations/${base}.bin` && a.name !== `animations/${base}.csv`);
    if (this.animations.length === before) {
      throw new HttpException({ error: { code: 404, message: 'FileNotFound' } }, HttpStatus.NOT_FOUND);
    }
    return { success: { code: 200, message: 'File Deleted' } };
  }

  // Route /anim/all pour supprimer tous les fichiers d'animation (DELETE)
  @Delete('/anim/all')
  handleDeleteAllFiles(): string {
    this.animations = [];
    return 'All animation files deleted';
  }

  // Route /anim/exec pour exécuter une animation spécifique (?name=xxx)
  @Get('/anim/exec')
  handleExecAnim(@Query('name') name: string) {
    if (!name) {
      throw new HttpException({ error: { code: 400, message: 'BAD ARGS' } }, HttpStatus.BAD_REQUEST);
    }
    const base = name.replace(/^\/?(animations\/)?/, '').replace(/[.](bin|csv)$/, '');
    if (!this.animations.some((a) => a.name === `animations/${base}.bin`)) {
      throw new HttpException({ error: { code: 404, message: 'FileNotFound' } }, HttpStatus.NOT_FOUND);
    }
    this.ledStatus.animOn = true;
    return { success: { code: 200, message: `Started ${base}` } };
  }

  // Route /anim/rename pour renommer un fichier d'animation (?name1=xxx&name2=yyy)
  @Get('/anim/rename')
  handleRenameAnim(@Query('name1') name1: string, @Query('name2') name2: string) {
    if (!name1 || !name2) {
      throw new HttpException({ error: { code: 400, message: 'BAD ARGS' } }, HttpStatus.BAD_REQUEST);
    }
    const norm = (n: string) => n.replace(/^\/?(animations\/)?/, '').replace(/[.](bin|csv)$/, '');
    const anim = this.animations.find((a) => a.name === `animations/${norm(name1)}.bin`);
    if (!anim) {
      throw new HttpException({ error: { code: 404, message: 'FileNotFound' } }, HttpStatus.NOT_FOUND);
    }
    anim.name = `animations/${norm(name2)}.bin`;
    return { success: { code: 200, message: 'Renamed' } };
  }
}

// Ajoute ceci dans le contrôleur, en dessous des autres routes
@Controller('*')
export class FallbackController {
  handleUnknownRoute() {
    throw new NotFoundException('File not found');
  }
}
