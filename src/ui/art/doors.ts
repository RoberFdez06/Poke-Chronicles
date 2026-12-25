// Puertas de las salas puestas en su sitio: el marco, las luces que laten y las dos hojas que corren hasta meterse en la
// pared (el dibujo está en doorArt.ts).
import Phaser from 'phaser';
import { crackPixels, DOOR_LIGHT, DOOR_SIZE, type DoorKind, framePixels, leafPixels, type Painted, type Side } from './doorArt';
import { boardTexture } from './pixTexture';
import { pixOval } from '../theme';

/** Unidades del mundo por píxel del dibujo, como en las baldosas. */
const PX = 1.25;
const HALF = DOOR_SIZE.LONG / 2;

export interface Gap { x: number; y: number; w: number; h: number }
type Leaves = Phaser.GameObjects.Image[];

function paint(scene: Phaser.Scene, key: string, draw: () => Painted) {
  if (scene.textures.exists(key)) return key;
  const { w, h, px } = draw();
  return boardTexture(scene, key, w, h, () => px);
}

/** Pone el marco de una puerta y sus hojas (cerradas). `r`: el hueco en la pared. */
export function addDoor(scene: Phaser.Scene, r: Gap, side: Side, kind: DoorKind): { bars: Phaser.GameObjects.Container; leaves: Leaves } {
  const across = side === 'up' || side === 'down';
  const [cx, cy] = [r.x + r.w / 2, r.y + r.h / 2];
  scene.add.image(cx, cy, paint(scene, `puerta-${kind}-${side}`, () => framePixels(kind, side))).setScale(PX).setDepth(0.44);
  // Resplandor de las dos lámparas
  const glow = scene.add.graphics({ x: cx, y: cy }).setDepth(0.45).fillStyle(DOOR_LIGHT[kind], 0.3);
  const out = (HALF + DOOR_SIZE.POST / 2) * PX;
  for (const s of [-out, out]) pixOval(glow, across ? s : 0, across ? 0 : s, 26);
  scene.tweens.add({ targets: glow, alpha: 0.2, duration: 900, yoyo: true, repeat: -1 });

  const key = paint(scene, `hojas-${kind}-${across ? 'h' : 'v'}`, () => leafPixels(kind, across));
  const tex = scene.textures.get(key);
  if (!tex.has('a')) {
    const { width: w, height: h } = tex.getSourceImage();
    if (across) [tex.add('a', 0, 0, 0, HALF, h), tex.add('b', 0, HALF, 0, HALF, h)];
    else [tex.add('a', 0, 0, 0, w, HALF), tex.add('b', 0, 0, HALF, w, HALF)];
  }
  const leaves = ['a', 'b'].map((f, i) => scene.add.image(0, 0, key, f).setOrigin(across ? 1 - i : 0.5, across ? 0.5 : 1 - i).setScale(PX));
  return { bars: scene.add.container(cx, cy, leaves).setDepth(1.6), leaves };
}

/** Corre las hojas: 0, cerradas; 1, dentro de la pared. Lo que pasa del pilar no se ve. */
export function slideLeaves(leaves: Leaves, across: boolean, open: number) {
  const d = Math.round(Phaser.Math.Clamp(open, 0, 1) * HALF);
  leaves.forEach((l, i) => {
    l.setPosition(across ? (i ? d : -d) * PX : 0, across ? 0 : (i ? d : -d) * PX);
    if (across) l.setCrop(i ? 0 : d, 0, HALF - d, l.height);
    else l.setCrop(0, i ? 0 : d, l.width, HALF - d);
  });
}

/** Pared rota: la pista de que ahí se puede usar una bomba. */
export function addCrack(scene: Phaser.Scene, r: Gap, side: Side, wall: number): Phaser.GameObjects.Image {
  // El dibujo asoma por la cara de la sala: ahí caen los cascotes
  const out = (DOOR_SIZE.CRACK_OUT * PX) / 2;
  const [dx, dy] = { up: [0, out], down: [0, -out], left: [out, 0], right: [-out, 0] }[side];
  return scene.add.image(r.x + r.w / 2 + dx, r.y + r.h / 2 + dy, paint(scene, `grieta-${side}-${wall.toString(16)}`, () => crackPixels(side, wall))).setScale(PX).setDepth(0.46);
}
