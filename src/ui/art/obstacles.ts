// Pone en la sala los obstáculos que pintan obstacleArt.ts (rocas, columnas, hierba alta) y poolArt.ts (fosos y charcas),
// y mece la hierba, las llamas y el agua cambiando de dibujo a la vez.
import Phaser from 'phaser';
import { lowFx } from '../theme';
import { GRASS_FRAMES, GRASS_KINDS, grassPixels, grassTones, PILLAR_FOOT, PILLAR_FRAMES, PILLAR_SIZE, pillarMoves, pillarPixels, ROCK_FOOT, ROCK_KINDS, ROCK_SIZE, rockPixels } from './obstacleArt';
import { boardTexture } from './pixTexture';
import type { FallTheme } from '../../level/arenaPhase';
import { biomeById } from '../../level/biomes';
import { BIOME_OF } from './arenaObstacles';
import { dustBurst } from './combatFx';
import { animate as play } from './pixelFx';
import { around, FISSURE_FRAMES, FISSURE_KINDS, FISSURE_SIZE, fissurePixels, type Grid, type OpenSides, pitPixels, POND_FRAMES, pondPixels, POOL_MARGIN, POOL_SIZE, type Warn, warnPixels } from './poolArt';
import type { BiomeLook } from './tiles';

/** Lado de una casilla en píxeles del dibujo. */
const ART = 32;
type Image = Phaser.GameObjects.Image;
type Sprite = Phaser.Types.Physics.Arcade.SpriteWithStaticBody;

// --- Lo que se mueve ---

interface Mover { obj: Image; keys: readonly string[]; every: number; from: number }
const movers = new WeakMap<Phaser.Scene, Mover[]>();
const TICK = 180;

/** Cambia de dibujo cada `every` pasos mientras exista y se vea. Un solo reloj por escena; con pocos efectos, quieto. */
function animate(scene: Phaser.Scene, obj: Image, keys: readonly string[], every: number, from = 0) {
  if (lowFx()) return;
  let list = movers.get(scene);
  if (!list) {
    list = [];
    movers.set(scene, list);
    let n = 0;
    const tick = scene.time.addEvent({
      delay: TICK,
      loop: true,
      callback: () => {
        n++;
        const all = movers.get(scene)!;
        const alive = all.filter((m) => m.obj.active);
        if (alive.length < all.length) movers.set(scene, alive);
        // Las salas que no se ven están quitadas de la cámara
        for (const m of alive) if (n % m.every === 0 && !(m.obj.cameraFilter & scene.cameras.main.id)) m.obj.setTexture(m.keys[(n / m.every + m.from) % m.keys.length]);
      },
    });
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      tick.remove();
      movers.delete(scene);
    });
  }
  list.push({ obj, keys, every, from });
}

// --- Rocas y columnas ---

/** Roca de la casilla con esquina en (x, y). `seed` elige forma y lado, para que un grupo no parezca una cuadrícula. */
export function addRock(scene: Phaser.Scene, b: BiomeLook, x: number, y: number, tile: number, seed: number): Image {
  const kind = (seed >>> 4) % ROCK_KINDS;
  const key = boardTexture(scene, `roca-${b.id}-${kind}`, () => rockPixels(b, kind), ROCK_SIZE);
  const k = tile / ART;
  return scene.add.image(x + tile / 2 + ((seed % 3) - 1) * k, y + tile, key).setOrigin(0.5, ROCK_FOOT / ROCK_SIZE[1]).setScale(k).setFlipX((seed & 64) !== 0).setDepth(1);
}

export function addPillar(scene: Phaser.Scene, b: BiomeLook, x: number, y: number, tile: number): Image {
  const n = pillarMoves(b.id) && !lowFx() ? PILLAR_FRAMES : 1;
  const keys = Array.from({ length: n }, (_, f) => boardTexture(scene, `columna-${b.id}-${f}`, () => pillarPixels(b, f), PILLAR_SIZE));
  const im = scene.add.image(x + tile / 2, y + tile, keys[0]).setOrigin(0.5, PILLAR_FOOT / PILLAR_SIZE[1]).setScale(tile / ART).setDepth(2);
  if (n > 1) animate(scene, im, keys, 1, (x >> 3) % n);
  return im;
}

// --- Hierba alta ---

/** Mata de la casilla con esquina en (x, y), con un cuerpo del tamaño justo de la casilla. */
export function addGrass(scene: Phaser.Scene, group: Phaser.Physics.Arcade.StaticGroup, b: BiomeLook, x: number, y: number, tile: number, tx: number, ty: number): Sprite {
  const kind = (((tx * 7 + ty * 5) % GRASS_KINDS) + GRASS_KINDS) % GRASS_KINDS;
  const keys = Array.from({ length: lowFx() ? 1 : GRASS_FRAMES }, (_, f) => boardTexture(scene, `hierba-${b.id}-${kind}-${f}`, () => grassPixels(b, kind, f), ROCK_SIZE));
  const k = tile / ART;
  const s = group.create(x + tile / 2, y + tile / 2, keys[0]) as Sprite;
  s.setOrigin(0.5, (ROCK_FOOT - ART / 2) / ROCK_SIZE[1]).setScale(k).setDepth(2).refreshBody();
  s.body.setSize(tile, tile, false).setOffset(((ROCK_SIZE[0] - ART) / 2) * k, (ROCK_FOOT - ART) * k);
  animate(scene, s, keys, 2, tx + ty * 2);
  return s;
}

/** Hojas que saltan al golpear la hierba alta (`cut` false) o al cortarla del todo: suben, se mecen y caen al suelo. */
export function leafBurst(scene: Phaser.Scene, x: number, y: number, look: BiomeLook, cut: boolean) {
  if (lowFx()) return;
  const T = grassTones(look);
  const U = 1.25;
  const leaves = Array.from({ length: cut ? 18 : 6 }, (_, i) => ({
    vx: (Math.random() - 0.5) * (cut ? 150 : 90), up: 50 + Math.random() * (cut ? 90 : 50), c: 2 + (i % 4), phase: Math.random() * 6, drop: 8 + Math.random() * 22, long: 3 + (i % 3),
  }));
  play(scene, 9, cut ? 760 : 480, (g, k) => {
    const s = k * (cut ? 0.76 : 0.48);
    const ease = 1 - Math.exp(-3.4 * s);
    for (const l of leaves) {
      const px = x + (l.vx * ease) / 1.4 + Math.sin(k * 9 + l.phase) * 5 * k;
      const py = Math.min(y + l.drop, y - l.up * ease * 0.9 + 190 * s * s);
      // La hoja gira: se ve de cara, de lado o de canto
      const turn = Math.floor(k * 9 + l.phase) % 4;
      const [dx, dy] = [[1, 0], [1, 1], [0, 1], [-1, 1]][turn];
      for (let j = 0; j < l.long; j++) g.fillStyle(T[j === 0 ? Math.min(5, l.c + 1) : l.c], k > 0.75 ? (1 - k) * 4 : 1).fillRect(Math.round((px + dx * j * U) / U) * U, Math.round((py + dy * j * U) / U) * U, U * (dy ? 2 : 1), U * (dx ? 1.6 : 1));
    }
  });
}

/** Tallos cortados que quedan donde había hierba alta. */
export function addStubble(scene: Phaser.Scene, x: number, y: number, look: BiomeLook) {
  const T = grassTones(look);
  const U = 1.25;
  const g = scene.add.graphics().setDepth(0.12);
  for (let i = 0; i < 16; i++) {
    const [px, py] = [x + Math.round(((i * 37) % 27) - 13) * U, y + Math.round(((i * 23) % 19) - 6) * U];
    const h = 2 + (i % 3);
    g.fillStyle(T[0], 0.7).fillRect(px + U, py + U, U, h * U);
    g.fillStyle(T[1 + (i % 3)], 1).fillRect(px, py, U, h * U);
    g.fillStyle(T[4], 1).fillRect(px, py, U, U);
  }
  return g;
}

// --- Fosos y charcas ---

const POOL = [POOL_SIZE, POOL_SIZE] as const;

/** Dibuja los fosos ('H') y las charcas ('W') de la sala; las casillas que se tocan se unen solas. `room`: esquina del suelo. */
export function addPools(scene: Phaser.Scene, b: BiomeLook, grid: Grid, room: { x0: number; y0: number }, tile: number, open?: OpenSides): Image[] {
  const k = tile / ART;
  return grid.flatMap((row, y) => row.flatMap((c, x) => {
    if (c !== 'H' && c !== 'W') return [];
    const mask = around(grid, x, y, open);
    const [ox, oy] = [(x & 1) * ART, (y & 1) * ART];
    const id = `${b.id}-${mask}-${x & 1}${y & 1}`;
    const keys = c === 'H'
      ? [boardTexture(scene, `foso-${id}`, () => pitPixels(b, mask, ox, oy), POOL)]
      : Array.from({ length: lowFx() ? 1 : POND_FRAMES }, (_, f) => boardTexture(scene, `charca-${id}-${f}`, () => pondPixels(b, mask, ox, oy, f), POOL));
    const im = scene.add.image(room.x0 + x * tile - POOL_MARGIN * k, room.y0 + y * tile - POOL_MARGIN * k, keys[0]).setOrigin(0).setScale(k).setDepth(0.6);
    if (keys.length > 1) animate(scene, im, keys, 2);
    return [im];
  }));
}

// --- Arenas de jefe ---

/** Con qué piedras, columnas, fosos y charcas se monta la arena de cada tema. */
export function arenaLook(theme: FallTheme): BiomeLook {
  const id = theme === 'mar' ? 'oceano' : theme;
  return { id, colors: biomeById(BIOME_OF[id]).colors };
}
/** Lo que pinta las casillas especiales de cada tema: lava, hielo que resbala, cristal psíquico o brasas sagradas. */
const HAZARD: Partial<Record<FallTheme, string>> = { hielo: 'placa', psique: 'cristal', arcoiris: 'brasas' };
export const hazardLook = (theme: FallTheme): BiomeLook => ({ ...arenaLook(theme), id: HAZARD[theme] ?? 'volcan' });

/** Grieta de la casilla con esquina en (x, y): quema, y el fuego de dentro respira. */
export function addFissure(scene: Phaser.Scene, x: number, y: number, tile: number, seed: number): Image {
  const kind = seed % FISSURE_KINDS;
  const keys = Array.from({ length: lowFx() ? 1 : FISSURE_FRAMES }, (_, f) => boardTexture(scene, `fisura-${kind}-${f}`, () => fissurePixels(kind, f)));
  const im = scene.add.image(x + tile / 2, y + tile / 2, keys[0]).setScale(tile / ART).setDepth(0.5).setOrigin(0.5, 22 / FISSURE_SIZE[1]);
  if (keys.length > 1) animate(scene, im, keys, 1, seed);
  return im;
}

/** Aviso de una casilla que va a cambiar: parpadea hasta que se destruye. */
export function addTileWarn(scene: Phaser.Scene, x: number, y: number, tile: number, kind: Warn): Image {
  const im = scene.add.image(x, y, boardTexture(scene, `aviso-${kind}`, () => warnPixels(kind))).setOrigin(0).setScale(tile / ART).setDepth(0.55);
  if (!lowFx()) scene.tweens.add({ targets: im, alpha: 0.35, duration: 240, yoyo: true, repeat: -1, ease: 'Stepped', easeParams: [2] });
  return im;
}

/** Roca que cae del techo en la casilla con esquina en (x, y). */
export function dropRock(scene: Phaser.Scene, b: BiomeLook, x: number, y: number, tile: number, seed: number): Image {
  const rock = addRock(scene, b, x, y, tile, seed);
  if (lowFx()) return rock;
  const { y: floor } = rock;
  rock.setY(floor - 150).setAlpha(0);
  scene.tweens.add({ targets: rock, alpha: 1, duration: 90 });
  scene.tweens.add({ targets: rock, y: floor, duration: 260, ease: 'Quad.easeIn', onComplete: () => rock.active && dustBurst(scene, x + tile / 2, floor - 4) });
  return rock;
}
