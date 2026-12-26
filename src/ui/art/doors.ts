// Puertas de las salas puestas en su sitio: el umbral, los pilares con su luz que late, el dintel de las de arriba y las dos
// hojas que corren hasta meterse en la pared (el dibujo está en doorArt.ts).
import Phaser from 'phaser';
import { ARCH_BOX, archPixels, crackPixels, DOOR_LIGHT, DOOR_SIZE, type DoorKind, leafPixels, POST_BOX, postPixels, type Side, sillPixels } from './doorArt';
import { boardTexture } from './pixTexture';
import { lowFx, pixOval } from '../theme';

/** Unidades del mundo por píxel del dibujo, como en las baldosas. */
const PX = 1.25;
/** De qué se separa el centro de cada pilar del hueco (píxeles). */
const OUT = 6;
/** Lo que sale hacia la sala la portada de arriba (unidades del mundo), para que se vea entera en pantalla. */
export const PORCH = 15;

export interface Gap { x: number; y: number; w: number; h: number }
type Leaves = Phaser.GameObjects.Image[];

/**
 * Umbral, pilares, dintel y luces de una puerta. `r`: el hueco en la pared; `px`: unidades por píxel; `step`: cuánto
 * avanza la portada hacia la sala, para que no la tape nada. Devuelve lo que ha puesto.
 */
export function addGate(scene: Phaser.Scene, r: Gap, side: Side, kind: DoorKind, biome: string, px = PX, step = 0): Phaser.GameObjects.GameObject[] {
  const across = side === 'up' || side === 'down';
  const long = Math.round((across ? r.w : r.h) / px);
  const sill = scene.add.image(0, 0, boardTexture(scene, `umbral-${biome}-${kind}-${side}-${long}`, () => sillPixels(kind, side, biome, long))).setScale(px).setDepth(0.44);
  // El umbral empieza en la cara de fuera y entra un poco en la sala
  sill.setOrigin(side === 'right' ? 1 : 0, side === 'down' ? 1 : 0).setPosition(side === 'right' ? r.x + r.w : r.x, side === 'down' ? r.y + r.h : r.y);
  const [ox, oy] = { up: [0, step], down: [0, -step], left: [step, 0], right: [-step, 0] }[side];
  sill.setPosition(sill.x + ox, sill.y + oy);
  const key = boardTexture(scene, `pilar-${biome}-${kind}`, () => postPixels(kind, biome));
  /** Pie de cada pilar y si queda por delante de los Pokémon. */
  const feet: [number, number, boolean][] = across
    ? [r.x - OUT * px, r.x + r.w + OUT * px].map((x) => [x, side === 'up' ? r.y + r.h + 5 * px + step : r.y + 12 * px - step, side === 'down'])
    : [r.y + 2 * px, r.y + r.h + 20 * px].map((y, i) => [(side === 'left' ? r.x + r.w - 9 * px : r.x + 9 * px) + ox, y, i === 1]);
  const objs: Phaser.GameObjects.GameObject[] = [sill];
  const glow = scene.add.graphics().setDepth(0.45).fillStyle(DOOR_LIGHT[kind], 0.26);
  feet.forEach(([x, y, front], i) => {
    const flip = across ? i === 1 : side === 'right';
    objs.push(scene.add.image(x, y, key).setOrigin((flip ? POST_BOX.w - POST_BOX.x : POST_BOX.x) / POST_BOX.w, POST_BOX.foot / POST_BOX.h).setFlipX(flip).setScale(px).setDepth(front ? 7 : 0.47));
    pixOval(glow, x, y - 6 * px, 24 * px, 14 * px);
  });
  objs.push(glow);
  if (!lowFx()) scene.tweens.add({ targets: glow, alpha: 0.35, duration: 1100, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  if (side === 'up') objs.push(scene.add.image(r.x + r.w / 2, feet[0][1] - ARCH_BOX.up * px, boardTexture(scene, `dintel-${biome}-${kind}-${long}`, () => archPixels(kind, biome, long))).setOrigin(0.5, 0).setScale(px).setDepth(6.5));
  return objs;
}

/** Pone la puerta de una sala y sus hojas (cerradas). `r`: el hueco en la pared. */
export function addDoor(scene: Phaser.Scene, r: Gap, side: Side, kind: DoorKind, biome: string): { bars: Phaser.GameObjects.Container; leaves: Leaves } {
  const across = side === 'up' || side === 'down';
  addGate(scene, r, side, kind, biome, PX, side === 'up' ? PORCH : 0);
  return addLeaves(scene, r, across, kind, biome);
}

/** Las dos hojas de una puerta, cerradas. */
export function addLeaves(scene: Phaser.Scene, r: Gap, across: boolean, kind: DoorKind, biome: string, px = PX): { bars: Phaser.GameObjects.Container; leaves: Leaves } {
  const long = Math.round((across ? r.w : r.h) / px / 2) * 2;
  const half = long / 2;
  const key = boardTexture(scene, `hojas-${biome}-${kind}-${across ? 'h' : 'v'}-${long}`, () => leafPixels(kind, across, biome, long));
  const tex = scene.textures.get(key);
  if (!tex.has('a')) {
    const { width: w, height: h } = tex.getSourceImage();
    if (across) [tex.add('a', 0, 0, 0, half, h), tex.add('b', 0, half, 0, half, h)];
    else [tex.add('a', 0, 0, 0, w, half), tex.add('b', 0, 0, half, w, half)];
  }
  const leaves = ['a', 'b'].map((f, i) => scene.add.image(0, 0, key, f).setOrigin(across ? 1 - i : 0.5, across ? 0.5 : 1 - i).setScale(px));
  return { bars: scene.add.container(r.x + r.w / 2, r.y + r.h / 2, leaves).setDepth(1.6), leaves };
}

/** Corre las hojas: 0, cerradas; 1, dentro de la pared. Lo que pasa del pilar no se ve. */
export function slideLeaves(leaves: Leaves, across: boolean, open: number) {
  leaves.forEach((l, i) => {
    const half = across ? l.width : l.height;
    const px = l.scaleX;
    const d = Math.round(Phaser.Math.Clamp(open, 0, 1) * half);
    l.setPosition(across ? (i ? d : -d) * px : 0, across ? 0 : (i ? d : -d) * px);
    if (across) l.setCrop(i ? 0 : d, 0, half - d, l.height);
    else l.setCrop(0, i ? 0 : d, l.width, half - d);
  });
}

/** Pared rota: la pista de que ahí se puede usar una bomba. */
export function addCrack(scene: Phaser.Scene, r: Gap, side: Side, wall: number): Phaser.GameObjects.Image {
  // El dibujo asoma por la cara de la sala: ahí caen los cascotes
  const out = (DOOR_SIZE.CRACK_OUT * PX) / 2;
  const [dx, dy] = { up: [0, out], down: [0, -out], left: [out, 0], right: [-out, 0] }[side];
  return scene.add.image(r.x + r.w / 2 + dx, r.y + r.h / 2 + dy, boardTexture(scene, `grieta-${side}-${wall.toString(16)}`, () => crackPixels(side, wall))).setScale(PX).setDepth(0.46);
}
