import { Injectable, Logger } from '@nestjs/common';
import { ANIM_TYPES, Color, ImageAnimation, ProgramSend, cleanAnimName } from '@xmas-leds/api-interfaces';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'fs';
import { join } from 'path';
import { ImageCreatorAbstract } from './image-creator-abstract';
import { ImageCreatorRainbow } from './image-creator-rainbow';
import { ImageCreatorSnow } from './image-creator-snow';
import { ImageCreatorDiagonale } from './image-creator-diagonale';
import { ImageCreatorHautBas } from './image-creator-haut-bas';
import { ImageCreatorBonbons } from './image-creator-bonbons';
import { ImageCreatorHautBasDouble } from './image-creator-haut-bas-double';

@Injectable()
export class AnimationService {
  readonly logger = new Logger(AnimationService.name);

  constructor() {
    this.initAnimations();
  }

  // method to get filename in the backend from an anim name
  getFileName(name: string, id: number = undefined, type = 'csv'): string {
    if (!id) {
      return `data/animations/${name}.${type}`;
    } else {
      return `data/animations/${name}_${('' + id).padStart(4, '0')}.${type}`;
    }
  }

  // ====================================
  // Animation names
  // ====================================
  programFile = 'data/program.csv';

  // name of a saved animation: the name chosen by the user if it is free,
  // otherwise (empty, taken, or the name of a generator) <base>_0001, <base>_0002...
  // (re-saving an animation keeps the previous version, as before)
  chooseSaveName(wanted: string, type?: string): string {
    const name = cleanAnimName(wanted);
    if (name && !ANIM_TYPES.includes(name) && !existsSync(this.getFileName(name))) {
      return name;
    }
    const base = name.replace(/_[0-9]*$/, '') || cleanAnimName(type ?? '') || 'Animation';
    let cpt = 1;
    while (existsSync(this.getFileName(base, cpt))) {
      cpt++;
    }
    return `${base}_${('' + cpt).padStart(4, '0')}`;
  }

  // the generator of an animation, from the first line of its file ("# <type>")
  // older files have "# <titre>" there (e.g. "# Sparkle_0003"): same result
  static typeFromHeader(firstLine: string | undefined): string | undefined {
    const header = (firstLine ?? '').replace(/^# /, '').trim().replace(/_[0-9]*$/, '');
    return ANIM_TYPES.includes(header) ? header : undefined;
  }

  // replaces an animation in program.csv ("<name> <count>" lines), returns true if it was there
  renameInProgram(from: string, to: string): boolean {
    if (!existsSync(this.programFile)) {
      return false;
    }
    let found = false;
    const content = readFileSync(this.programFile)
      .toString()
      .split('\n')
      .map((line) => {
        const [name, ...rest] = line.split(' ');
        if (name === from) {
          found = true;
          return [to, ...rest].join(' ');
        }
        return line;
      })
      .join('\n');
    if (found) {
      writeFileSync(this.programFile, content);
    }
    return found;
  }

  // what was sent to the tree the last time (see ProgramController)
  lastSendFile = 'data/last-send.json';

  // the animation was renamed on the tree too: the last send still matches the tree
  renameInLastSend(from: string, to: string) {
    if (!existsSync(this.lastSendFile)) return;
    try {
      const lastSend = JSON.parse(readFileSync(this.lastSendFile).toString()) as ProgramSend;
      if (!lastSend.anims.includes(from)) return;
      lastSend.anims = lastSend.anims.map((a) => (a === from ? to : a));
      for (const map of [lastSend.repeat, lastSend.mtimes]) {
        if (map && from in map) {
          map[to] = map[from];
          delete map[from];
        }
      }
      writeFileSync(this.lastSendFile, JSON.stringify(lastSend, null, 2));
    } catch {
      // the page will show a change to send
    }
  }

  imagesDir = 'data/images';

  // Méthode pour obtenir toutes les image-animations
  async getAllImageAnimations(): Promise<ImageAnimation[]> {
    mkdirSync(this.imagesDir, { recursive: true });

    const files = readdirSync(this.imagesDir);
    const animations: ImageAnimation[] = [];

    for (const file of files) {
      this.logger.debug(`Lecture de ${file}`);
      const filePath = join(this.imagesDir, file);
      try {
        const data = readFileSync(filePath, 'utf-8');
        const animation = JSON.parse(data) as ImageAnimation;
        // S'assurer que defaultColors existe (pour les anciennes animations)
        const creator = this.imageCreators.find((c) => c.name === animation.name);
        if (creator) {
          animation.defaultColors = creator.defaultColors;
        }
        animations.push(animation);
      } catch (error) {
        this.logger.error(`Erreur lors de la lecture de ${file}:`, error);
      }
    }

    return animations;
  }

  readonly imageCreators: ImageCreatorAbstract[] = [
    new ImageCreatorBonbons(),
    new ImageCreatorHautBas(),
    new ImageCreatorHautBasDouble(),
    new ImageCreatorDiagonale(),
    new ImageCreatorRainbow(),
    new ImageCreatorSnow(),
  ];

  async initAnimations() {
    this.logger.log('Initialisation des animations...');
    const images = await this.getAllImageAnimations();

    for (const imageCreator of this.imageCreators) {
      if (!images.find((image) => image.name === imageCreator.name)) {
        const animation = imageCreator.create();
        this.saveAnimationToFile(animation);
      }
    }
  }

  saveAnimationToFile(animation: ImageAnimation) {
    // Sauvegarde l'animation dans un fichier JSON
    const outputPath = join(this.imagesDir, `${animation.name}.json`);
    writeFileSync(outputPath, JSON.stringify(animation, null, 2));
  }

  // Génère une animation avec des couleurs personnalisées
  generateImageWithColors(imageName: string, colors: Color[]): ImageAnimation | null {
    const creator = this.imageCreators.find((c) => c.name === imageName);
    if (!creator) {
      this.logger.error(`Image creator not found: ${imageName}`);
      return null;
    }
    return creator.create(colors);
  }
}
