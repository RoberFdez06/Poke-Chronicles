// Pone en la sala los obstáculos que pintan obstacleArt.ts (rocas, columnas, hierba alta) y poolArt.ts (fosos y charcas),
// y mece la hierba, las llamas y el agua cambiando de dibujo a la vez.
import Phaser from 'phaser';
import { lowFx } from '../theme';
import { GRASS_FRAMES, GRASS_KINDS, grassPixels, PILLAR_FOOT, PILLAR_FRAMES, PILLAR_MOVES, PILLAR_SIZE, pillarPixels, ROCK_FOOT, ROCK_KINDS, ROCK_SIZE, rockPixels } from './obstacleArt';
import { boardTexture } from './pixTexture';
import { around, type Grid, type OpenSides, pitPixels, POND_FRAMES, pondPixels, POOL_MARGIN } from './poolArt';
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
  const key = boardTexture(scene, `roca-${b.id}-${kind}`, () => rockPixels(b, kind));
  const k = tile / ART;
  return scene.add.image(x + tile / 2 + ((seed % 3) - 1) * k, y + tile, key).setOrigin(0.5, ROCK_FOOT / ROCK_SIZE[1]).setScale(k).setFlipX((seed & 64) !== 0).setDepth(1);
}

export function addPillar(scene: Phaser.Scene, b: BiomeLook, x: number, y: number, tile: number): Image {
  const n = PILLAR_MOVES.has(b.id) && !lowFx() ? PILLAR_FRAMES : 1;
  const keys = Array.from({ length: n }, (_, f) => boardTexture(scene, `columna-${b.id}-${f}`, () => pillarPixels(b, f)));
  const im = scene.add.image(x + tile / 2, y + tile, keys[0]).setOrigin(0.5, PILLAR_FOOT / PILLAR_SIZE[1]).setScale(tile / ART).setDepth(2);
  if (n > 1) animate(scene, im, keys, 1, (x >> 3) % n);
  return im;
}

// --- Hierba alta ---

/** Mata de la casilla con esquina en (x, y), con un cuerpo del tamaño justo de la casilla. */
export function addGrass(scene: Phaser.Scene, group: Phaser.Physics.Arcade.StaticGroup, b: BiomeLook, x: number, y: number, tile: number, tx: number, ty: number): Sprite {
  const kind = (((tx * 7 + ty * 5) % GRASS_KINDS) + GRASS_KINDS) % GRASS_KINDS;
  const keys = Array.from({ length: lowFx() ? 1 : GRASS_FRAMES }, (_, f) => boardTexture(scene, `hierba-${b.id}-${kind}-${f}`, () => grassPixels(b, kind, f)));
  const k = tile / ART;
  const s = group.create(x + tile / 2, y + tile / 2, keys[0]) as Sprite;
  s.setOrigin(0.5, (ROCK_FOOT - ART / 2) / ROCK_SIZE[1]).setScale(k).setDepth(2).refreshBody();
  s.body.setSize(tile, tile, false).setOffset(((ROCK_SIZE[0] - ART) / 2) * k, (ROCK_FOOT - ART) * k);
  animate(scene, s, keys, 2, tx + ty * 2);
  return s;
}

// --- Fosos y charcas ---

/** Dibuja los fosos ('H') y las charcas ('W') de la sala; las casillas que se tocan se unen solas. `room`: esquina del suelo. */
export function addPools(scene: Phaser.Scene, b: BiomeLook, grid: Grid, room: { x0: number; y0: number }, tile: number, open?: OpenSides): Image[] {
  const k = tile / ART;
  return grid.flatMap((row, y) => row.flatMap((c, x) => {
    if (c !== 'H' && c !== 'W') return [];
    const mask = around(grid, x, y, open);
    const [ox, oy] = [(x & 1) * ART, (y & 1) * ART];
    const id = `${b.id}-${mask}-${x & 1}${y & 1}`;
    const keys = c === 'H'
      ? [boardTexture(scene, `foso-${id}`, () => pitPixels(b, mask, ox, oy))]
      : Array.from({ length: lowFx() ? 1 : POND_FRAMES }, (_, f) => boardTexture(scene, `charca-${id}-${f}`, () => pondPixels(b, mask, ox, oy, f)));
    const im = scene.add.image(room.x0 + x * tile - POOL_MARGIN * k, room.y0 + y * tile - POOL_MARGIN * k, keys[0]).setOrigin(0).setScale(k).setDepth(0.6);
    if (keys.length > 1) animate(scene, im, keys, 2);
    return [im];
  }));
}
