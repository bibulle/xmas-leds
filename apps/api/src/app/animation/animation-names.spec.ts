import { cleanAnimName } from '@xmas-leds/api-interfaces';
import { mkdtempSync, readFileSync, writeFileSync, mkdirSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { AnimationService } from './animation.service';

describe('cleanAnimName', () => {
  it('keeps a simple name', () => expect(cleanAnimName('Neige')).toBe('Neige'));
  it('spaces become _ (program.csv is "<name> <count>")', () => expect(cleanAnimName('  Neige qui  tombe ')).toBe('Neige_qui_tombe'));
  it('keeps accents, digits and dashes', () => expect(cleanAnimName('Arc-en-ciel été 2')).toBe('Arc-en-ciel_été_2'));
  it('removes the characters a file name can not take', () => expect(cleanAnimName('a/b\\c:d*?"<>|.e')).toBe('abcde'));
  it('is limited to 40 characters', () => expect(cleanAnimName('x'.repeat(60))).toHaveLength(40));
  it('empty stays empty', () => expect(cleanAnimName(' _ ./ ')).toBe(''));
});

describe('AnimationService names', () => {
  const cwd = process.cwd();
  let service: AnimationService;

  beforeEach(() => {
    process.chdir(mkdtempSync(join(tmpdir(), 'anim-names-')));
    mkdirSync('data/animations', { recursive: true });
    service = Object.create(AnimationService.prototype);
    service.programFile = 'data/program.csv';
  });
  afterEach(() => process.chdir(cwd));

  const create = (name: string) => writeFileSync(`data/animations/${name}.csv`, '# Sparkle\n');

  it('takes the chosen name when it is free', () => {
    expect(service.chooseSaveName('Neige douce', 'Sparkle')).toBe('Neige_douce');
  });

  it('adds a version number when the name is taken (nothing is overwritten)', () => {
    create('Neige_douce');
    expect(service.chooseSaveName('Neige douce', 'Sparkle')).toBe('Neige_douce_0001');
    create('Neige_douce_0001');
    expect(service.chooseSaveName('Neige_douce_0001', 'Sparkle')).toBe('Neige_douce_0002');
  });

  it('no name or the name of a generator: <type>_000N, as before', () => {
    create('Sparkle_0001');
    expect(service.chooseSaveName('', 'Sparkle')).toBe('Sparkle_0002');
    expect(service.chooseSaveName('Sparkle', 'Sparkle')).toBe('Sparkle_0002');
    expect(service.chooseSaveName('Sparkle_0001', 'Sparkle')).toBe('Sparkle_0002');
  });

  it('reads the generator in the first line, new and old files', () => {
    expect(AnimationService.typeFromHeader('# Sparkle')).toBe('Sparkle');
    expect(AnimationService.typeFromHeader('# Vertical_0012')).toBe('Vertical');
    expect(AnimationService.typeFromHeader('# ZTest')).toBeUndefined();
    expect(AnimationService.typeFromHeader(undefined)).toBeUndefined();
  });

  it('renames an animation in the program', () => {
    writeFileSync('data/program.csv', 'Sparkle_0001 2\nNeige 1\nSparkle_0001_bis 3');
    expect(service.renameInProgram('Sparkle_0001', 'Etoiles')).toBe(true);
    expect(readFileSync('data/program.csv').toString()).toBe('Etoiles 2\nNeige 1\nSparkle_0001_bis 3');
    expect(service.renameInProgram('Absente', 'X')).toBe(false);
  });
});
