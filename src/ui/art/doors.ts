// Puertas de las salas puestas en su sitio: el umbral, los pilares con su luz que late, el dintel de las de arriba y las dos
// hojas que corren hasta meterse en la pared (el dibujo está en doorArt.ts). Y la pared agrietada que esconde una sala.
import Phaser from 'phaser';
import { ARCH_BOX, archPixels, DOOR_LIGHT, type DoorKind, LEAF_DEEP, leafPixels, POST_BOX, postPixels, type Side, SILL_DEEP, sillPixels } from './doorArt';
import { dustBurst } from './combatFx';
import { CRACK_BACK, CRACK_DEEP, CRACK_LONG, crackPixels, crackStone, rubblePixels } from './crackArt';
import { chunksFx } from './foeFx';
import { animate } from './pixelFx';
import { boardTexture } from './pixTexture';
import type { WallLook } from './roomWalls';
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
  const sill = scene.add.image(0, 0, boardTexture(scene, `umbral-${biome}-${kind}-${side}-${long}`, () => sillPixels(kind, side, biome, long), across ? [long, SILL_DEEP] : [SILL_DEEP, long])).setScale(px).setDepth(0.44);
  // El umbral empieza en la cara de fuera y entra un poco en la sala
  sill.setOrigin(side === 'right' ? 1 : 0, side === 'down' ? 1 : 0).setPosition(side === 'right' ? r.x + r.w : r.x, side === 'down' ? r.y + r.h : r.y);
  const [ox, oy] = { up: [0, step], down: [0, -step], left: [step, 0], right: [-step, 0] }[side];
  sill.setPosition(sill.x + ox, sill.y + oy);
  const key = boardTexture(scene, `pilar-${biome}-${kind}`, () => postPixels(kind, biome), [POST_BOX.w, POST_BOX.h]);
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
  if (side === 'up') objs.push(scene.add.image(r.x + r.w / 2, feet[0][1] - ARCH_BOX.up * px, boardTexture(scene, `dintel-${biome}-${kind}-${long}`, () => archPixels(kind, biome, long), [long + ARCH_BOX.extra, ARCH_BOX.h])).setOrigin(0.5, 0).setScale(px).setDepth(6.5));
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
  const key = boardTexture(scene, `hojas-${biome}-${kind}-${across ? 'h' : 'v'}-${long}`, () => leafPixels(kind, across, biome, long), across ? [long, LEAF_DEEP] : [LEAF_DEEP, long]);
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

/** Lo que dura el fogonazo al volar el muro. */
const BREAK_MS = 620;

const crackSize = (side: Side): [number, number] => (side === 'up' || side === 'down' ? [CRACK_LONG, CRACK_DEEP] : [CRACK_DEEP, CRACK_LONG]);
/** Sitio de un dibujo de crackArt.ts: centrado en el hueco y algo salido hacia la sala, que por fuera lo corta la pantalla. */
function placeCrack(scene: Phaser.Scene, r: Gap, side: Side, key: string) {
  const [ox, oy] = { up: [0.5, 0], down: [0.5, 1], left: [0, 0.5], right: [1, 0.5] }[side];
  const [front, flank] = [PORCH - CRACK_BACK * PX, PORCH * 0.75 - CRACK_BACK * PX];
  const [dx, dy] = { up: [0, front], down: [0, -flank], left: [flank, 0], right: [-flank, 0] }[side];
  return scene.add.image(r.x + r.w * ox + dx, r.y + r.h * oy + dy, key).setOrigin(ox, oy).setScale(PX);
}

/**
 * Pared agrietada que esconde una sala: la pista de que ahí se puede usar una bomba. La luz de detrás late, caen polvo y
 * chinas y, si te acercas (`near`: a cuánto está el jugador), tiembla. Devuelve lo que hay que quitar al romperla.
 */
export function addCrack(scene: Phaser.Scene, r: Gap, side: Side, look: WallLook, near: () => number = () => Infinity): Phaser.GameObjects.GameObject[] {
  const wall = placeCrack(scene, r, side, boardTexture(scene, `grieta-${look.id}-${side}`, () => crackPixels(look, side, 'wall'), crackSize(side))).setDepth(0.46);
  const glow = placeCrack(scene, r, side, boardTexture(scene, `grieta-luz-${look.id}-${side}`, () => crackPixels(look, side, 'glow'), crackSize(side))).setDepth(0.461).setAlpha(0.8);
  if (lowFx()) return [wall, glow];
  scene.tweens.add({ targets: glow, alpha: { from: 0.45, to: 1 }, duration: 1300, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  const [x0, y0] = [wall.x, wall.y];
  const [cx, cy] = [r.x + r.w / 2, r.y + r.h / 2];
  const stone = crackStone(look);
  const ev = scene.time.addEvent({ delay: 520, loop: true, callback: () => {
    if (!wall.active) return void ev.remove();
    if (!scene.cameras.main.worldView.contains(cx, cy) || (wall.cameraFilter & scene.cameras.main.id) !== 0) return;
    const close = near() < 190;
    if (Math.random() > (close ? 0.7 : 0.16)) return;
    grit(scene, cx, cy, side, stone);
    if (!close) return;
    // Un crujido: dos temblores de un píxel
    [PX, -PX, 0].forEach((d, i) => scene.time.delayedCall(i * 50, () => wall.active && [wall, glow].forEach((o) => o.setPosition(x0 + (side === 'up' || side === 'down' ? d : 0), y0 + (side === 'up' || side === 'down' ? 0 : d)))));
  } });
  return [wall, glow];
}

/** Chinas y polvo que se sueltan de la grieta, y alguna mota de luz que sube. */
function grit(scene: Phaser.Scene, x: number, y: number, side: Side, stone: readonly number[]) {
  const across = side === 'up' || side === 'down';
  const [dx, dy] = { up: [0, 1], down: [0, -1], left: [1, 0], right: [-1, 0] }[side];
  const bits = Array.from({ length: 5 }, (_, i) => ({ u: (Math.random() - 0.5) * 90, d: Math.random() * 0.35, v: 0.7 + Math.random() * 0.6, light: i > 2, c: stone[2 + Math.floor(Math.random() * 3)] }));
  const snap = (v: number) => Math.round(v / PX) * PX;
  animate(scene, 0.47, 760, (g, k) => {
    for (const b of bits) {
      const t = (k - b.d) / (1 - b.d);
      if (t <= 0) continue;
      const [px, py] = [x + (across ? b.u : dx * 14), y + (across ? dy * 8 : b.u)];
      if (b.light) g.fillStyle(t < 0.5 ? 0xe0c8ff : 0x9a6cff, 1 - t).fillRect(snap(px + Math.sin(t * 5 + b.u) * 4), snap(py - t * 26 * b.v), PX * 1.6, PX * 1.6);
      else {
        // Cae al suelo de la sala y rebota una vez
        const f = Math.min(1, t * 1.7);
        const hop = t > 0.6 ? Math.sin(((t - 0.6) / 0.4) * Math.PI) * 3 : 0;
        g.fillStyle(b.c, t > 0.85 ? 0.5 : 1).fillRect(snap(px + dx * f * 22 * b.v), snap(py + (across ? dy * f * f * 24 * b.v : f * f * 16) - hop), PX * 2, PX * 2);
      }
    }
  });
}

/** El muro salta por los aires: destello morado, trozos de su piedra y polvo; en el suelo quedan los cascotes. */
export function breakCrack(scene: Phaser.Scene, r: Gap, side: Side, look: WallLook): Phaser.GameObjects.Image {
  const [cx, cy] = [r.x + r.w / 2, r.y + r.h / 2];
  const across = side === 'up' || side === 'down';
  const stone = crackStone(look);
  for (const d of lowFx() ? [0] : [-34, 0, 34]) chunksFx(scene, cx + (across ? d : 0), cy + (across ? 0 : d), [stone[2], stone[3], stone[4]]);
  dustBurst(scene, cx, cy, 1.9, lowFx() ? 6 : 14, 6.8);
  if (!lowFx()) animate(scene, 6.7, BREAK_MS, (g, k) => {
    // Un fogonazo que se cierra en escalones
    for (const [c, a, q] of [[0x7e52e8, 0.3, 1], [0xb890ff, 0.4, 0.68], [0xffffff, 0.6, 0.38]] as const) {
      const n = Math.round((1 - k) * 5) / 5;
      if (n > 0) pixOval(g.fillStyle(c, a * n), cx, cy, (across ? 200 : 120) * q * (0.6 + n * 0.4), (across ? 110 : 190) * q * (0.6 + n * 0.4));
    }
  });
  return placeCrack(scene, r, side, boardTexture(scene, `cascotes-${look.id}-${side}`, () => rubblePixels(look, side))).setDepth(0.465);
}
