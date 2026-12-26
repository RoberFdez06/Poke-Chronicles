// Decorado de las salas por bioma (supervisor), al estilo de las rutas de Pokémon GBA:
//  - fuera de la sala, el paisaje del bioma (copas de árboles, rocas, agua, tejados…) en vez de vacío;
//  - en el suelo, manchas de color y detalles sueltos (flores, matojos, piedrecitas, conchas, cristales…);
//  - sombra de la pared sobre el suelo para dar profundidad.
// Todo es dibujo: no choca con nada. Se repite igual en cada visita a la sala (semilla por sala).
import { corridor, DECAL_FOOT, DECALS, decalPixels, type Exits, exitsKey, type Patch, patchPixels, shadePixels, TRAIL_OF, trailPixels } from './groundArt';
import { OUT_TILE, type Outside, outsidePixels } from './outsideArt';
import { boardTexture, tileTexture } from './pixTexture';
import { shade, type BiomeLook } from './tiles';
import { cornerPixels, FLAME, flamePixels, poolPixels, type WallProp, wallPropPixels } from './wallArt';
import { lowFx } from '../theme';

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Luminosidad (0-1) de un color. */
const mixC = (a: number, c: number, t: number) => {
  const ch = (sh: number) => Math.round(((a >> sh) & 255) * (1 - t) + ((c >> sh) & 255) * t) << sh;
  return ch(16) | ch(8) | ch(0);
};
const lum = (c: number) => (0.299 * ((c >> 16) & 255) + 0.587 * ((c >> 8) & 255) + 0.114 * (c & 255)) / 255;
const K = 0x18202c;

/** Qué hay fuera de la sala en cada bioma. */
const OUTSIDE: Record<string, Outside> = {
  bosque: 'trees', pantano: 'swamp', nieve: 'pines', cueva: 'rocks', cumbre: 'peaks', volcan: 'lava', mar: 'water', ciudad: 'roofs', torre: 'stars',
};

/** Tamaño de un píxel del paisaje de fuera: el mismo que el de las baldosas del suelo. */
const OUTSIDE_SCALE = 2;
/** Baldosas (a lo ancho y a lo alto) que lleva la textura: 960 × 640 del mundo; `addOutside` la repite. */
const OUTSIDE_TILES = [3, 2] as const;
/** Lo de fuera va algo apagado, para que mande la sala. */
const OUTSIDE_DIM = 0.16;

/** Los cuatro lados de un marco de grosor `tx` (izquierda y derecha) y `ty` (arriba y abajo), sin pisarse. */
export const ringRects = (o: { x: number; y: number; w: number; h: number }, tx: number, ty = tx) => [
  { x: o.x, y: o.y, w: o.w, h: ty },
  { x: o.x, y: o.y + o.h - ty, w: o.w, h: ty },
  { x: o.x, y: o.y + ty, w: tx, h: o.h - ty * 2 },
  { x: o.x + o.w - tx, y: o.y + ty, w: tx, h: o.h - ty * 2 },
];

/** Textura del paisaje de fuera del bioma (se hace una vez). */
function outsideKey(scene: Phaser.Scene, b: BiomeLook): string {
  const paint = () => outsidePixels(OUTSIDE[b.id] ?? 'trees', b.colors).map((c) => mixC(c, 0x0c1024, OUTSIDE_DIM));
  return tileTexture(scene, `outside-${b.id}`, OUT_TILE, paint, ...OUTSIDE_TILES);
}

/**
 * Cubre un rectángulo con el paisaje de fuera. `from`: esquina de la casilla del mapa desde la que se repite, para que
 * los trozos sueltos (los recortes de una sala en L) casen con lo que tienen alrededor.
 */
export function addOutside(
  scene: Phaser.Scene, b: BiomeLook, x: number, y: number, w: number, h: number, depth: number, from: { x: number; y: number } = { x, y },
): Phaser.GameObjects.Image[] {
  const key = outsideKey(scene, b);
  const cw = OUT_TILE * OUTSIDE_TILES[0] * OUTSIDE_SCALE;
  const ch = OUT_TILE * OUTSIDE_TILES[1] * OUTSIDE_SCALE;
  const out: Phaser.GameObjects.Image[] = [];
  for (let ix = from.x + Math.floor((x - from.x) / cw) * cw; ix < x + w; ix += cw) {
    for (let iy = from.y + Math.floor((y - from.y) / ch) * ch; iy < y + h; iy += ch) {
      const x0 = Math.max(x, ix);
      const y0 = Math.max(y, iy);
      const cut = [x0 - ix, y0 - iy, Math.min(x + w, ix + cw) - x0, Math.min(y + h, iy + ch) - y0].map((v) => v / OUTSIDE_SCALE) as [number, number, number, number];
      out.push(scene.add.image(ix, iy, key).setOrigin(0).setScale(OUTSIDE_SCALE).setDepth(depth).setCrop(...cut));
    }
  }
  return out;
}

type Rect = { x0: number; y0: number; x1: number; y1: number };
type Pt = [number, number];

/** Unidades del mundo por píxel de lo que hay pintado en el suelo, como en las baldosas. */
const GP = 1.25;

/**
 * Lo grande del suelo de cada bioma (caminos y alfombras de puerta a puerta, charcas, hielo…). Devuelve
 * puntos que brillan (para los destellos) y puntos de lodo (para que burbujee). `exits`: lados con una puerta a la vista.
 */
function addFloorFeatures(scene: Phaser.Scene, b: BiomeLook, room: Rect, r: () => number, exits: Exits, open: { left?: boolean; right?: boolean; up?: boolean; down?: boolean }) {
  const shiny: Pt[] = [];
  const hot: Pt[] = [];
  const f = b.colors.floor;
  const w = room.x1 - room.x0;
  const h = room.y1 - room.y0;
  const at = (x: number, y: number) => [room.x0 + Math.round((x - room.x0) / GP) * GP, room.y0 + Math.round((y - room.y0) / GP) * GP] as const;
  const put = (kind: Patch, x: number, y: number, kinds = 3) => {
    const n = 1 + Math.floor(r() * kinds);
    const img = scene.add.image(...at(x, y), boardTexture(scene, `suelo-${b.id}-${kind}-${n}`, () => patchPixels(kind, n * 37, f))).setScale(GP).setDepth(0.07);
    return r() < 0.5 && kinds > 1 ? img.setFlipX(true) : img;
  };
  const trail = TRAIL_OF[b.id];
  if (trail && Object.values(exits).some(Boolean)) {
    const v = Math.floor(r() * 2);
    scene.add.image(room.x0, room.y0, boardTexture(scene, `camino-${b.id}-${exitsKey(exits)}-${v}`, () => trailPixels(trail, exits, v * 53 + 7))).setOrigin(0).setScale(GP).setDepth(0.06);
  }
  // Un sitio en cada cuarto de la sala, lejos del cruce y de los caminos
  const quarters = [[0, 0], [1, 0], [0, 1], [1, 1]].sort(() => r() - 0.5);
  const spots = quarters.map(([i, j]) => [room.x0 + w * (i ? 0.64 + r() * 0.24 : 0.12 + r() * 0.24), room.y0 + h * (j ? 0.68 + r() * 0.18 : 0.16 + r() * 0.18)] as const);
  switch (b.id) {
    case 'pantano':
      for (const [x, y] of spots.slice(0, 2 + Math.floor(r() * 2))) {
        put('mud', x, y);
        hot.push([x, y + 8]);
      }
      break;
    case 'cueva':
    case 'cumbre':
      for (const [x, y] of spots.slice(0, 3)) put('gravel', x, y);
      break;
    case 'mar': {
      // Arena mojada hasta la pared de abajo. En las salas grandes no: se vería el corte de una casilla a otra
      if (open.left || open.right || open.up || open.down) break;
      const y = at(0, room.y0 + h * (0.55 + r() * 0.22))[1];
      const img = scene.add.image(room.x0, y, boardTexture(scene, 'suelo-mar-wet', () => patchPixels('wet', 1, f))).setOrigin(0).setScale(GP).setDepth(0.06);
      img.setCrop(0, 0, w / GP, (room.y1 - y) / GP);
      break;
    }
    case 'ciudad': {
      const y = room.y0 + h / 2;
      for (let x = room.x0 + 32; x < room.x1 - 20; x += 48) put('dash', x, y);
      put('manhole', spots[0][0], spots[0][1], 1);
      for (const x of [room.x0 + 70, room.x1 - 70]) put('drain', x, room.y0 + 12, 1);
      for (const [x, yy] of spots.slice(1)) put('oil', x, yy);
      break;
    }
    case 'nieve':
      // Ventisqueros al pie de la pared de arriba, sin tapar la puerta
      for (let x = room.x0 + 56; x < room.x1 - 40; x += 96 + r() * 70) if (Math.abs(x - (room.x0 + room.x1) / 2) > 108) put('drift', x, room.y0 + 12.5);
      for (const [x, y] of spots.slice(0, 2 + Math.floor(r() * 2))) {
        put('ice', x, y);
        shiny.push([x, y]);
      }
      break;
    default:
      break;
  }
  return { shiny, hot };
}

/** Luz de pared: dónde va, sus colores (de fuera adentro) y lo que se mueve en ella (la llama o el brillo). */
interface WallLight { x: number; y: number; c: number[]; kind: 'flame' | 'lamp' | 'glow'; img?: Phaser.GameObjects.Image }

const flameKey = (scene: Phaser.Scene, c: number[], step: number) => boardTexture(scene, `llama-${c[0].toString(16)}-${step}`, () => flamePixels(c, step));

/**
 * Adornos de la pared de cada bioma (antorchas, enredaderas, carámbanos, estalactitas, tuberías, cristales…) y charcos de
 * luz en el suelo bajo las luces. Las llamas se animan en `addRoomAmbient`.
 */
function addWallDecor(scene: Phaser.Scene, b: BiomeLook, room: Rect, wall: number, r: () => number, open: { up?: boolean; down?: boolean; left?: boolean; right?: boolean }) {
  const lights: WallLight[] = [];
  const cx = (room.x0 + room.x1) / 2;
  const cy = (room.y0 + room.y1) / 2;
  const w = room.x1 - room.x0;
  const h = room.y1 - room.y0;
  const sn = (v: number) => Math.round(v / GP) * GP;
  const notDoorX = (x: number) => Math.abs(x - cx) > 84;
  const notDoorY = (y: number) => Math.abs(y - cy) > 84;
  const c = b.colors;
  const rock = [shade(c.rock, -0.35), c.rock, c.rockTop, shade(c.rockTop, 0.3)];
  // Cada adorno cuelga por arriba (`foot` 0) o se apoya por abajo (1)
  const put = (what: WallProp, x: number, y: number, n = 0, foot = 0) =>
    scene.add.image(sn(x), sn(y), boardTexture(scene, `pared-${b.id}-${what}-${n}`, () => wallPropPixels(what, n, rock))).setOrigin(0.5, foot).setScale(GP).setDepth(0.335);
  // Puntos repartidos por la pared de arriba, sin tapar la puerta
  const along = (n: number, f: (x: number, i: number) => void) => {
    for (let i = 0; i < n; i++) {
      const x = room.x0 + 16 + ((i + 0.15 + r() * 0.7) / n) * (w - 32);
      if (notDoorX(x)) f(x, i);
    }
  };
  const [face, cap] = [room.y0 - wall + 13, room.y0 - wall + 6];
  const torch = (x: number, y: number, tones: number[]) => {
    put('torch', x, y + 8);
    lights.push({ x: sn(x), y: y + 2, c: tones, kind: 'flame', img: scene.add.image(sn(x), sn(y + 11), flameKey(scene, tones, 0)).setOrigin(0.5, 1).setScale(GP).setDepth(0.34) });
  };
  const lamp = (x: number, tones: number[]) => {
    put('lamp', x, face - 2);
    lights.push({ x, y: face + 9, c: tones, kind: 'lamp' });
  };
  const gleam = (x: number, y: number, tones: number[]) => lights.push({ x, y, c: tones, kind: 'glow', img: scene.add.image(sn(x), sn(y), boardTexture(scene, `brillo-${tones[1].toString(16)}`, () => poolPixels(tones[1], 30, 28, 0.7))).setScale(GP).setDepth(0.34) });
  const fire = [0xe0401a, 0xff9a30, 0xfff0a0];
  const third = () => Math.floor(r() * 3);
  switch (b.id) {
    case 'bosque':
    case 'pantano': {
      const wet = b.id === 'pantano';
      if (!open.up) along(9, (x) => put(wet ? 'moss' : 'vine', x, cap, third()));
      // Setas en el canto de abajo
      if (!open.down) for (let i = 0; i < 4; i++) {
        const x = room.x0 + r() * w;
        if (notDoorX(x)) put('shroom', x, room.y1 + 31, wet ? 1 : 0, 1);
      }
      if (wet && !open.up) for (const x of [room.x0 + w * 0.2, room.x0 + w * 0.8]) {
        put('shroom', x, room.y0 - 4, 1, 1);
        gleam(x, room.y0 - 13, [0x3a8a3a, 0x8ae07a, 0xe0ffd0]);
      }
      break;
    }
    case 'cueva':
      if (!open.up) {
        along(10, (x) => put('stalactite', x, face - 1, third()));
        for (const f of [0.22, 0.78]) torch(room.x0 + w * f, face + 2, fire);
      }
      break;
    case 'volcan':
      if (!open.up) {
        along(7, (x) => put('vein', x, face, third()));
        for (const f of [0.25, 0.75]) torch(room.x0 + w * f, face + 2, fire);
      }
      if (!open.left && notDoorY(room.y0 + h * 0.28)) torch(room.x0 - 14, room.y0 + h * 0.28, fire);
      if (!open.right && notDoorY(room.y0 + h * 0.72)) torch(room.x1 + 14, room.y0 + h * 0.72, fire);
      break;
    case 'torre':
      if (!open.up) {
        for (const f of [0.2, 0.8]) torch(room.x0 + w * f, face + 2, [0x6a3ad0, 0xb08cff, 0xf4ecff]);
        for (const f of [0.33, 0.67]) put('banner', room.x0 + w * f, face - 5);
        if (!open.left) put('web', room.x0, room.y0).setOrigin(0);
        if (!open.right) put('web', room.x1, room.y0).setOrigin(1, 0).setFlipX(true);
      }
      break;
    case 'ciudad':
      if (!open.up) {
        put('pipe', cx, room.y0 - 17);
        for (const f of [0.25, 0.75]) lamp(room.x0 + w * f, [0xf0a030, 0xfff0a0, 0xffffff]);
      }
      break;
    case 'nieve':
      if (!open.up) {
        put('snowcap', cx, room.y0 - wall);
        along(9, (x) => put('icicles', x, face - 2, third()));
        for (const f of [0.25, 0.75]) lamp(room.x0 + w * f, [0xf2a030, 0xffd070, 0xffffff]);
      }
      if (!open.down) put('snowcap', cx, room.y1 + 24);
      break;
    case 'mar':
      if (!open.up) {
        along(9, (x) => put('kelp', x, face - 1, third()));
        put('net', room.x0 + w * 0.18, face - 3);
      }
      if (!open.down) for (let i = 0; i < 5; i++) {
        const x = room.x0 + r() * w;
        if (notDoorX(x)) put('shell', x, room.y1 + 34, i % 2, 1);
      }
      break;
    case 'cumbre': {
      const violet = [0x9a6ae0, 0xc8a8ff, 0xffffff];
      if (!open.up) for (const f of [0.2, 0.8]) {
        put('crystal', room.x0 + w * f, room.y0 - 1, 0, 1);
        gleam(room.x0 + w * f, room.y0 - 17, violet);
      }
      if (!open.left && notDoorY(room.y0 + h * 0.78)) {
        put('ice', room.x0 - 19, room.y0 + h * 0.78, 0, 1);
        gleam(room.x0 - 19, room.y0 + h * 0.78 - 16, [0x4a8ae0, 0x9fd8ff, 0xffffff]);
      }
      break;
    }
    default:
      break;
  }
  // Charco de luz en el suelo bajo cada lámpara y halo en la pared (suman color, como un resplandor). Sobre un suelo muy
  // claro (nieve) sumar luz no se ve: ahí es un velo blanco cálido que aclara la sombra
  const bright = lum(c.floor) > 0.8;
  const spots = lights.flatMap((l) => {
    const tone = bright ? mixC(l.c[1], 0xffffff, 0.8) : l.c[1];
    const spot = (what: string, y: number, pw: number, ph: number, power: number) =>
      scene.add.image(sn(l.x), sn(y), boardTexture(scene, `luz-${what}-${tone.toString(16)}`, () => poolPixels(tone, pw, ph, power))).setScale(GP).setBlendMode(bright ? Phaser.BlendModes.NORMAL : Phaser.BlendModes.ADD);
    return [spot('suelo', Math.max(l.y, room.y0) + 18, 176, 102, bright ? 0.42 : 0.2), spot('pared', l.y, 50, 44, 0.26)];
  });
  return { lights, pool: spots.length ? scene.add.container(0, 0, spots).setDepth(0.28) : undefined };
}

/**
 * Decora una sala: paisaje alrededor (cell = la celda entera de la sala en el mapa), manchas y detalles en el
 * suelo y sombra de la pared. `room` es el interior (suelo). `scale` = tamaño de un píxel del arte.
 */
export function decorateRoom(
  scene: Phaser.Scene,
  b: BiomeLook,
  cell: { x: number; y: number; w: number; h: number },
  room: { x0: number; y0: number; x1: number; y1: number },
  wall: number,
  seed: number,
  scale: number,
  /** Lados abiertos a otra sala de la misma sala grande (sin sombra de pared). */
  open: {
    left?: boolean;
    right?: boolean;
    up?: boolean;
    down?: boolean;
    /** Esquina interior de una sala en L: alargar la pared de arriba/abajo hacia la izquierda, o la de la derecha/izquierda hacia arriba. */
    topLeft?: boolean;
    bottomLeft?: boolean;
    rightUp?: boolean;
    leftUp?: boolean;
  } = {},
  /** Lados con una puerta a la vista: de una a otra van los caminos. */
  exits: Exits = {},
) {
  const r = rng(seed * 7919 + 13);
  // Paisaje de fuera, detrás de todo (solo por donde asoma: el resto lo tapan la pared y el suelo)
  for (const f of ringRects(cell, room.x0 - wall - cell.x, room.y0 - wall - cell.y)) addOutside(scene, b, f.x, f.y, f.w, f.h, -1, cell);

  const w = room.x1 - room.x0;
  const h = room.y1 - room.y0;
  // En la torre, baldosas sueltas más claras o más oscuras, siguiendo la rejilla de 40 (los demás suelos ya traen sus tonos)
  if (b.id === 'torre') {
    const slabs = scene.add.graphics().setDepth(0.05);
    for (let i = 0; i < 14; i++) slabs.fillStyle(shade(b.colors.floor, r() < 0.5 ? -0.08 : 0.07), 0.6).fillRect(room.x0 + Math.floor(r() * (w / 40)) * 40 + 2, room.y0 + Math.floor(r() * (h / 40)) * 40 + 2, 36, 36);
  }

  // Lo grande de cada bioma: caminos, alfombra, charcas, hielo…
  const { shiny, hot } = addFloorFeatures(scene, b, room, r, exits, open);

  // Detalles sueltos en grupitos (más naturales que repartidos al azar), fuera de los caminos; los que brillan (cristal,
  // concha, brasa, runa) destellan a ratos
  const set = DECALS[b.id] ?? DECALS.bosque;
  const trodden = TRAIL_OF[b.id] ? corridor(exits, 48) : () => false;
  const n = 26 + Math.floor(r() * 10);
  let gx = 0;
  let gy = 0;
  for (let i = 0; i < n; i++) {
    const k = Math.floor(r() * set.length);
    const grouped = i % 3 !== 0;
    if (!grouped) {
      gx = room.x0 + 24 + r() * (w - 48);
      gy = room.y0 + 34 + r() * (h - 56);
    }
    const x = grouped ? Math.max(room.x0 + 20, Math.min(room.x1 - 20, gx + (r() - 0.5) * 96)) : gx;
    const y = grouped ? Math.max(room.y0 + 30, Math.min(room.y1 - 14, gy + (r() - 0.5) * 60)) : gy;
    const flip = r() < 0.5;
    if (trodden((x - room.x0) / GP, (y - room.y0) / GP)) continue;
    scene.add.image(Math.round(x / GP) * GP, Math.round(y / GP) * GP, boardTexture(scene, `detalle-${b.id}-${k}`, () => decalPixels(b.id, k, b.colors.floor))).setOrigin(0.5, DECAL_FOOT).setScale(GP).setDepth(0.1).setFlipX(flip);
    if (set[k].shiny) shiny.push([x, y - 6]);
  }

  // En una sala grande, cada casilla pinta también el hueco que la une con la de la derecha o la de abajo
  // (`extR`, `extD`) y no pinta nada en los lados unidos: así sombras, viñeta y paredes siguen sin cortes.
  const extR = open.right ? cell.w - w : 0;
  const extD = open.down ? cell.h - h : 0;
  const W2 = w + extR;
  const H2 = h + extD;
  const gapX = cell.w - w;
  const gapY = cell.h - h;
  // Esquinas interiores de las salas en L: este lado sigue por encima del hueco de la casilla vecina
  const tl = open.topLeft ? gapX : 0;
  const bl = open.bottomLeft ? gapX : 0;
  const ru = open.rightUp ? gapY : 0;
  const lu = open.leftUp ? gapY : 0;

  // Sombra de las paredes sobre el suelo y bordes más oscuros, como la luz de las salas de Isaac. Sobre nieve el negro se
  // ve como franjas grises sucias: ahí la sombra es azulada y más suave
  const snowy = lum(b.colors.floor) > 0.8;
  const dim = snowy ? shade(b.colors.wall, 0.1) : 0x000000;
  const whole = !open.up && !open.down && !open.left && !open.right;
  if (whole) scene.add.image(room.x0, room.y0, boardTexture(scene, `luz-sala-${dim.toString(16)}`, () => shadePixels(dim, snowy ? 0.7 : 1))).setOrigin(0).setDisplaySize(w, h).setDepth(0.29);
  const sh = scene.add.graphics().setDepth(0.3);
  for (let s = 0; s < (whole ? 0 : 4); s++) {
    if (!open.up) sh.fillStyle(0x000000, 0.16 - s * 0.035).fillRect(room.x0 - tl, room.y0 + s * scale * 2, W2 + tl, scale * 2);
    if (!open.left) sh.fillStyle(0x000000, 0.1 - s * 0.022).fillRect(room.x0 + s * scale * 2, room.y0 - lu, scale * 2, H2 + lu);
    if (!open.right) sh.fillStyle(0x000000, 0.1 - s * 0.022).fillRect(room.x1 - (s + 1) * scale * 2, room.y0 - ru, scale * 2, H2 + ru);
  }
  // Borde de la pared con luz arriba (canto)
  if (!open.up) sh.fillStyle(shade(b.colors.wall, 0.35), 1).fillRect(tl ? room.x0 - tl : room.x0 - wall, room.y0 - wall, W2 + wall * 2 + (tl ? tl - wall : 0), scale);
  // Relieve de la pared como en Isaac: arriba se ve su cara (alta), abajo su parte de arriba (canto ancho) y a
  // los lados un poco de cada. El canto es piedra lisa clara; la cara, los bloques del bioma que oscurecen hacia el suelo.
  const relief = scene.add.graphics().setDepth(0.31);
  const capC = shade(b.colors.wall, 0.18);
  const capHi = shade(b.colors.wall, 0.45);
  const capLo = shade(b.colors.wall, -0.35);
  const ox0 = room.x0 - wall;
  const oy0 = room.y0 - wall;
  const ow = W2 + wall * 2;
  const cap = (x: number, y: number, cw: number, ch: number, horiz: boolean) => {
    relief.fillStyle(capC, 1).fillRect(x, y, cw, ch);
    // Motas para que la piedra no sea plana
    const n = Math.floor((cw * ch) / 90);
    for (let k = 0; k < n; k++) relief.fillStyle(r() < 0.5 ? capLo : capHi, 0.35).fillRect(x + Math.floor(r() * (cw - 3)), y + Math.floor(r() * (ch - 3)), 3, 3);
    // Juntas de las losas del canto
    if (horiz) for (let k = x + 40; k < x + cw; k += 80) relief.fillStyle(capLo, 0.6).fillRect(k, y + 2, 2, ch - 4);
    else for (let k = y + 40; k < y + ch; k += 80) relief.fillStyle(capLo, 0.6).fillRect(x + 2, k, cw - 4, 2);
  };
  // Arriba: canto fino y cara alta
  if (!open.up) {
    // En la esquina en L, desde la cara de la pared de la vecina (no desde fuera)
    const tx0 = tl ? room.x0 - tl : ox0;
    const tw = ox0 + ow - tx0;
    cap(tx0, oy0, tw, 12, true);
    relief.fillStyle(capHi, 1).fillRect(tx0, oy0, tw, 2);
    relief.fillStyle(capLo, 1).fillRect(tx0, oy0 + 12, tw, 2);
    for (let s = 0; s < 4; s++) relief.fillStyle(0x000000, 0.06 + s * 0.06).fillRect(room.x0 - tl, room.y0 - 26 + s * 6.5, W2 + tl, 6.5);
  }
  // Abajo: canto ancho (se ve desde arriba) y una cara corta en sombra
  if (!open.down) {
    const bx0 = bl ? room.x0 - bl : ox0;
    const bw = ox0 + ow - bx0;
    cap(bx0, room.y1 + 24, bw, wall - 24, true);
    relief.fillStyle(capHi, 1).fillRect(bx0, room.y1 + 24, bw, 2);
    relief.fillStyle(0x000000, 0.3).fillRect(room.x0 - bl, room.y1, W2 + bl, 10);
  }
  // Lados: canto por fuera y cara por dentro, más oscura junto al suelo
  // Lados: de arriba (o desde la vecina, en una esquina en L) hasta abajo, sin meterse en la casilla de abajo
  const sideEnd = room.y1 + extD + (open.down ? 0 : wall);
  if (!open.left) {
    const sy = lu ? room.y0 - lu : oy0;
    const len = sideEnd - sy;
    cap(ox0, sy, 16, len, false);
    relief.fillStyle(capHi, 1).fillRect(ox0, sy, 2, len);
    relief.fillStyle(capLo, 1).fillRect(ox0 + 16, sy, 2, len);
  }
  if (!open.right) {
    const sy = ru ? room.y0 - ru : oy0;
    const len = sideEnd - sy;
    cap(room.x1 + wall - 16, sy, 16, len, false);
    relief.fillStyle(capHi, 1).fillRect(room.x1 + wall - 16, sy, 2, len);
    relief.fillStyle(capLo, 1).fillRect(room.x1 + wall - 18, sy, 2, len);
  }
  for (let s = 0; s < 3; s++) {
    if (!open.left) relief.fillStyle(0x000000, 0.06 + s * 0.07).fillRect(room.x0 - 24 + s * 8, room.y0 - lu, 8, H2 + lu);
    if (!open.right) relief.fillStyle(0x000000, 0.06 + s * 0.07).fillRect(room.x1 + 16 - s * 8, room.y0 - ru, 8, H2 + ru);
  }
  // En las salas grandes la luz va en franjas, porque sigue por el hueco que une una casilla con otra
  const vig = scene.add.graphics().setDepth(0.29);
  // Seis franjas por lado, cada una con la sombra que le toca (y no seis velos uno encima de otro, que pintaban de más)
  for (let s = 0; s < (whole ? 0 : 6); s++) {
    const d = s * 14;
    vig.fillStyle(dim, 1 - (1 - (snowy ? 0.035 : 0.05)) ** (6 - s));
    if (!open.up) vig.fillRect(room.x0 - tl, room.y0 + d, W2 + tl, 14);
    if (!open.down) vig.fillRect(room.x0 - bl, room.y1 - d - 14, W2 + bl, 14);
    if (!open.left) vig.fillRect(room.x0 + d, room.y0 - lu, 14, H2 + lu);
    if (!open.right) vig.fillRect(room.x1 - d - 14, room.y0 - ru, 14, H2 + ru);
  }
  // Cara de la pared de arriba (en sombra), contorno entre pared y suelo y canto claro de las paredes de los lados
  // y de abajo: así la sala tiene relieve en vez de ser una franja plana (las puertas lo tapan con su suelo)
  const edge = scene.add.graphics().setDepth(0.32);
  const lip = shade(b.colors.wall, 0.4);
  if (!open.up) {
    edge.fillStyle(shade(b.colors.wall, -0.5), 0.55).fillRect(room.x0 - tl, room.y0 - 10, W2 + tl, 10);
    edge.fillStyle(K, 1).fillRect(room.x0 - 2 - tl, room.y0 - 2, W2 + 4 + tl, 2);
  }
  if (!open.down) {
    edge.fillStyle(K, 1).fillRect(room.x0 - 2 - bl, room.y1, W2 + 4 + bl, 2);
    edge.fillStyle(lip, 1).fillRect(room.x0 - 2 - bl, room.y1 + 2, W2 + 4 + bl, 3);
  }
  if (!open.left) {
    edge.fillStyle(K, 1).fillRect(room.x0 - 2, room.y0 - 2 - lu, 2, H2 + 4 + lu);
    edge.fillStyle(lip, 0.8).fillRect(room.x0 - 5, room.y0 - 2 - lu, 3, H2 + 4 + lu);
  }
  if (!open.right) {
    edge.fillStyle(K, 1).fillRect(room.x1, room.y0 - 2 - ru, 2, H2 + 4 + ru);
    edge.fillStyle(lip, 0.8).fillRect(room.x1 + 2, room.y0 - 2 - ru, 3, H2 + 4 + ru);
  }
  // Esquinas: un bloque más oscuro, como las piedras angulares (solo donde se juntan dos paredes de verdad)
  const corners: [number, number, boolean][] = [
    [room.x0 - wall, room.y0 - wall, !open.up && !open.left],
    [room.x1 + extR, room.y0 - wall, !open.up && !open.right],
    [room.x0 - wall, room.y1 + extD, !open.down && !open.left],
    [room.x1 + extR, room.y1 + extD, !open.down && !open.right],
  ];
  const pillar = boardTexture(scene, `pilar-${b.id}`, () => cornerPixels(shade(b.colors.wall, 0.12)));
  for (const [cx, cy, on] of corners) {
    if (!on) continue;
    scene.add.image(cx + wall / 2, cy + wall / 2, pillar).setDisplaySize(wall, wall).setDepth(0.33);
  }
  // Adornos y luces de la pared, y la vida de la sala (llamas, partículas del bioma, destellos)
  const { lights, pool } = addWallDecor(scene, b, room, wall, r, open);
  addRoomAmbient(scene, b.id, OUTSIDE[b.id] ?? 'trees', cell, room, wall, scale, shiny, hot, lights, pool);
}

/** Partícula del ambiente (dentro o fuera de la sala). */
interface Mote { x: number; y: number; t: number; life: number; c: number; v: number }

/** Cómo es el ambiente de dentro de cada bioma: cuántas partículas, cuánto viven y de qué colores. */
const WEATHER: Record<string, { max: number; life: number; cols: number[] }> = {
  bosque: { max: 6, life: 46, cols: [0x6cbf4a, 0xc8d84a, 0xe0a040] }, // hojas que caen
  pantano: { max: 7, life: 30, cols: [0xc8f07a] }, // luciérnagas verdes
  cueva: { max: 8, life: 40, cols: [0xe8dcc0] }, // polvo en el aire
  mar: { max: 7, life: 14, cols: [0xffffff] }, // brillos de sal
  volcan: { max: 12, life: 18, cols: [0xffe08a, 0xffa030, 0xe0402a] }, // brasas que suben
  torre: { max: 6, life: 34, cols: [0xb08cff, 0xd8c8ff] }, // fuegos fatuos
  ciudad: { max: 5, life: 40, cols: [0xe0e4ec] }, // polvo
  nieve: { max: 18, life: 70, cols: [0xffffff, 0xe8f4ff] }, // nieve
  cumbre: { max: 8, life: 44, cols: [0xf0b8d8, 0xffe0f0, 0xffffff] }, // pétalos y chispas
};

/**
 * Vida de la sala, con un solo temporizador por sala (se para al destruirla y solo redibuja si está en pantalla):
 *  - fuera: destellos sobre el agua, burbujas de lava y pantano, copos sobre los pinos, estrellas, luciérnagas;
 *  - dentro: hojas, nieve, brasas, polvo, fuegos fatuos o pétalos según el bioma (pocas partículas);
 *  - llamas de las antorchas que bailan y su charco de luz que tiembla; lodo que burbujea;
 *  - brillos de cuatro puntas sobre los detalles que brillan.
 * Con efectos bajos, nada se mueve (las llamas ya están pintadas quietas).
 */
function addRoomAmbient(
  scene: Phaser.Scene,
  biomeId: string,
  kind: Outside,
  cell: { x: number; y: number; w: number; h: number },
  room: { x0: number; y0: number; x1: number; y1: number },
  wall: number,
  u: number,
  shiny: [number, number][],
  hot: [number, number][],
  lights: WallLight[],
  pool?: Phaser.GameObjects.Container,
) {
  if (lowFx()) return;
  const g = scene.add.graphics().setDepth(0.12);
  // Encima de rocas y hierba (1-2), debajo de los Pokémon (3+)
  const gw = scene.add.graphics().setDepth(2.5);
  const parts: { x: number; y: number; t: number }[] = [];
  const motes: Mote[] = [];
  const life = kind === 'pines' ? 22 : kind === 'trees' ? 16 : 7;
  const max = kind === 'roofs' || kind === 'rocks' ? 0 : 10;
  const wx = WEATHER[biomeId] ?? WEATHER.bosque;
  const snap = (v: number) => Math.round(v / u) * u;
  // Un punto al azar fuera de la sala (en el paisaje de alrededor), alineado a la rejilla del píxel gordo
  const outside = () => {
    for (let n = 0; n < 6; n++) {
      const x = cell.x + Math.random() * cell.w;
      const y = cell.y + Math.random() * cell.h;
      if (x > room.x0 - wall - u && x < room.x1 + wall + u && y > room.y0 - wall - u && y < room.y1 + wall + u) continue;
      return { x: snap(x), y: snap(y), t: 0 };
    }
    return undefined;
  };
  const spawnMote = (): Mote => {
    const w = room.x1 - room.x0;
    const h = room.y1 - room.y0;
    const c = wx.cols[Math.floor(Math.random() * wx.cols.length)];
    let x = room.x0 + Math.random() * w;
    let y = room.y0 + Math.random() * h;
    if (biomeId === 'bosque' || biomeId === 'nieve') y = room.y0 - wall + Math.random() * h * (biomeId === 'nieve' ? 1 : 0.4);
    return { x, y, t: 0, life: Math.round(wx.life * (0.7 + Math.random() * 0.6)), c, v: Math.random() * 6.28 };
  };
  let sparkle = -1;
  let k = 0;
  const ev = scene.time.addEvent({ delay: 140, loop: true, callback: () => {
    if (!g.active) return ev.remove();
    const v = scene.cameras.main.worldView;
    if (v.width > 0 && (v.right < cell.x || v.x > cell.x + cell.w || v.bottom < cell.y || v.y > cell.y + cell.h)) return;
    k++;
    g.clear();
    gw.clear();
    // --- Fuera ---
    for (let i = parts.length - 1; i >= 0; i--) if (++parts[i].t > life) parts.splice(i, 1);
    if (parts.length < max && Math.random() < 0.6) {
      const p = outside();
      if (p) parts.push(p);
    }
    for (const p of parts) {
      const t = p.t;
      const fade = 1 - t / life;
      switch (kind) {
        case 'water': {
          const w = t < 3 ? t + 1 : 7 - t;
          if (w > 0) g.fillStyle(0xffffff, 0.8).fillRect(p.x - w * u, p.y, w * 2 * u, u);
          break;
        }
        case 'lava':
        case 'swamp': {
          const c = kind === 'lava' ? (t < 4 ? 0xffa030 : 0xffe08a) : t < 4 ? 0x7a9a5a : 0xb8d890;
          const sz = t < 2 ? 1 : t < 5 ? 2 : 0;
          if (sz) g.fillStyle(c, 0.9).fillRect(p.x, p.y - t * (u / 2), sz * u, sz * u);
          else if (t === 5) g.fillStyle(c, 0.6).fillRect(p.x - u, p.y - 3 * u, u, u).fillRect(p.x + 2 * u, p.y - 3 * u, u, u);
          break;
        }
        case 'pines':
          g.fillStyle(0xffffff, 0.9 * fade + 0.1).fillRect(p.x + Math.round(Math.sin((t + p.x) / 3)) * u, p.y + t * u, u, u);
          break;
        case 'stars':
          g.fillStyle(0xffffff, Math.sin((t / life) * Math.PI)).fillRect(p.x, p.y, u, u);
          if (t === 3 || t === 4) g.fillStyle(0xd8c8ff, 0.7).fillRect(p.x - u, p.y, 3 * u, u).fillRect(p.x, p.y - u, u, 3 * u);
          break;
        case 'trees':
          g.fillStyle(0xfff38a, Math.sin((t / life) * Math.PI)).fillRect(p.x + Math.round(Math.sin(t / 2) * 2) * u, p.y - Math.floor(t / 3) * u, u, u);
          break;
      }
    }
    // --- Dentro: el tiempo del bioma ---
    for (let i = motes.length - 1; i >= 0; i--) if (++motes[i].t > motes[i].life) motes.splice(i, 1);
    // En plena pelea no sale nada nuevo (GameScene.calmTick): que no se confunda con los disparos
    if (motes.length < wx.max && !scene.data.get('enPelea') && Math.random() < 0.5) motes.push(spawnMote());
    for (const m of motes) {
      const t = m.t;
      const a = Math.min(1, Math.sin((t / m.life) * Math.PI) * 1.6);
      const sway = Math.round(Math.sin(t / 4 + m.v) * 2) * u;
      switch (biomeId) {
        case 'bosque':
          // Hoja: baja despacio meciéndose y gira (alterna ancho y alto)
          gw.fillStyle(m.c, a).fillRect(snap(m.x + sway * 2), snap(m.y + t * u * 0.8), (t >> 2) % 2 ? u * 2 : u, (t >> 2) % 2 ? u : u * 2);
          break;
        case 'nieve':
          gw.fillStyle(m.c, a * 0.95).fillRect(snap(m.x + sway), snap(m.y + t * u * 0.9), u, u);
          break;
        case 'volcan':
          gw.fillStyle(t < m.life * 0.4 ? wx.cols[0] : t < m.life * 0.75 ? wx.cols[1] : wx.cols[2], a).fillRect(snap(m.x + sway / 2), snap(m.y - t * u), u, u);
          break;
        case 'torre':
          gw.fillStyle(m.c, a * 0.55).fillRect(snap(m.x + sway * 2), snap(m.y - t * u * 0.5), u * 2, u * 2);
          gw.fillStyle(0xffffff, a * 0.6).fillRect(snap(m.x + sway * 2), snap(m.y - t * u * 0.5), u, u);
          break;
        case 'pantano':
          gw.fillStyle(m.c, a).fillRect(snap(m.x + sway * 2), snap(m.y + Math.cos(t / 5 + m.v) * 3 * u), u, u);
          break;
        case 'cumbre':
          gw.fillStyle(m.c, a).fillRect(snap(m.x + t * u * 0.5 + sway), snap(m.y + t * u * 0.4), u, u);
          break;
        case 'mar': {
          // Brillo de sal que titila en su sitio
          const s = t < m.life / 2 ? 1 : 0;
          gw.fillStyle(0xffffff, a).fillRect(snap(m.x), snap(m.y), u, u);
          if (s && t % 4 === 2) gw.fillStyle(0xffffff, a * 0.6).fillRect(snap(m.x) - u, snap(m.y), u * 3, u).fillRect(snap(m.x), snap(m.y) - u, u, u * 3);
          break;
        }
        default:
          // Polvo: flota muy despacio
          gw.fillStyle(m.c, a * 0.45).fillRect(snap(m.x + sway), snap(m.y - t * u * 0.15), u, u);
      }
    }
    // Gota que cae de una estalactita o un carámbano y salpica
    if ((biomeId === 'cueva' || biomeId === 'nieve') && k % 26 < 8) {
      const dx = snap(room.x0 + ((k * 211) % (room.x1 - room.x0)));
      const s = k % 26;
      if (s < 6) gw.fillStyle(0xbfe6ff, 0.9).fillRect(dx, room.y0 - 6 + s * u * 3, u, u * 2);
      else gw.fillStyle(0xbfe6ff, 0.7).fillRect(dx - u * 2, room.y0 + 6 * u * 3 - 2, u, u).fillRect(dx + u * 2, room.y0 + 6 * u * 3 - 2, u, u);
    }
    // --- Lodo que burbujea ---
    for (const [i, [hx, hy]] of hot.entries()) {
      const s = (k + i * 7) % 18;
      const x = Math.round((hx + ((i * 13) % 20) - 10) / GP) * GP;
      const y = Math.round(hy / GP) * GP;
      if (s < 5) g.fillStyle(0xa8946a, 0.9).fillRect(x, y - s * GP, (2 + (s >> 1)) * GP, (2 + (s >> 1)) * GP).fillStyle(0xe0d0a0, 1).fillRect(x, y - s * GP, GP, GP);
      else if (s < 7) g.fillStyle(0xa8946a, 0.7).fillRect(x - 3 * GP, y - 6 * GP, GP * 2, GP).fillRect(x + 4 * GP, y - 6 * GP, GP * 2, GP).fillRect(x, y - 8 * GP, GP, GP);
    }
    // --- Luces de la pared ---
    for (const [i, l] of lights.entries()) {
      if (l.kind === 'flame') l.img?.setTexture(flameKey(scene, l.c, (k + i) % FLAME.steps));
      else if (l.kind === 'glow') l.img?.setAlpha(0.6 + 0.4 * Math.sin(k / 5 + l.x));
    }
    if (pool) {
      const flick = lights.some((l) => l.kind === 'flame');
      pool.setAlpha(flick ? 0.8 + Math.random() * 0.2 : lights[0]?.kind === 'lamp' ? (Math.random() < 0.03 ? 0.35 : 1) : 0.75 + 0.25 * Math.sin(k / 6));
    }
    // Brillo de cuatro puntas en uno de los detalles que brillan
    if (shiny.length) {
      if (sparkle < 0 && k % 9 === 0) sparkle = Math.floor(Math.random() * shiny.length);
      if (sparkle >= 0) {
        const [sx, sy] = shiny[sparkle];
        const f = k % 9;
        const a = f < 2 ? 0.6 : f < 4 ? 1 : f < 6 ? 0.5 : 0;
        if (a > 0) {
          const x = Math.round((sx - u) / u) * u;
          const y = Math.round((sy - 2 * u) / u) * u;
          g.fillStyle(0xffffff, a).fillRect(x, y - u, u, 3 * u).fillRect(x - u, y, 3 * u, u);
        }
        if (f === 8) sparkle = -1;
      }
    }
  } });
  g.once(Phaser.GameObjects.Events.DESTROY, () => {
    ev.remove();
    gw.destroy();
  });
}

/**
 * Alfombra de las salas especiales (Centro, tienda, objeto) en píxel gordo, como el resto del suelo: trama tejida,
 * doble ribete, medallón en el centro, motivos en las esquinas y flecos. `q` = tamaño de un píxel del arte.
 */
export function drawRoomRug(scene: Phaser.Scene, x: number, y: number, w: number, h: number, color: number, q: number, depth = 0.2) {
  const g = scene.add.graphics().setDepth(depth);
  const sn = (v: number) => Math.round(v / q) * q;
  x = sn(x);
  y = sn(y);
  w = sn(w);
  h = sn(h);
  // Los colores de sala son muy pálidos: la alfombra los oscurece un poco para que se lea sobre cualquier suelo
  const body = shade(color, -0.1);
  const edge = shade(color, -0.55);
  const weave = shade(color, -0.17);
  const hi = shade(color, 0.6);
  const mid = shade(color, -0.36);
  // Sombra y canto
  g.fillStyle(0x000000, 0.22).fillRect(x + q * 2, y + q * 2, w, h);
  g.fillStyle(edge, 1).fillRect(x, y, w, h);
  g.fillStyle(body, 1).fillRect(x + q * 2, y + q * 2, w - q * 4, h - q * 4);
  // Trama: hilos horizontales alternos y algún nudo
  for (let yy = y + q * 3; yy < y + h - q * 3; yy += q * 3) g.fillStyle(weave, 1).fillRect(x + q * 2, yy, w - q * 4, q);
  for (let k = 0; k < (w * h) / (q * q * 90); k++) {
    const kx = x + q * 3 + Math.floor(((k * 7919) % 997) / 997 * (w / q - 6)) * q;
    const ky = y + q * 3 + Math.floor(((k * 104729) % 991) / 991 * (h / q - 6)) * q;
    g.fillStyle(k % 2 ? hi : mid, 0.5).fillRect(kx, ky, q, q);
  }
  // Doble ribete
  const ring = (ins: number, c: number, t = q) => {
    g.fillStyle(c, 1)
      .fillRect(x + ins, y + ins, w - ins * 2, t)
      .fillRect(x + ins, y + h - ins - t, w - ins * 2, t)
      .fillRect(x + ins, y + ins, t, h - ins * 2)
      .fillRect(x + w - ins - t, y + ins, t, h - ins * 2);
  };
  ring(q * 2, mid, q * 2);
  ring(q * 5, hi, q * 2);
  ring(q * 8, mid);
  // Medallón: rombo escalonado en el centro
  const cx = sn(x + w / 2);
  const cy = sn(y + h / 2);
  const dia = (r: number, c: number) => {
    for (let k = -r; k <= r; k++) g.fillStyle(c, 1).fillRect(cx - (r - Math.abs(k)) * q, cy + k * q, (r - Math.abs(k)) * q * 2 + q, q);
  };
  dia(12, edge);
  dia(11, mid);
  dia(8, hi);
  dia(6, body);
  dia(3, mid);
  dia(1, hi);
  // Rombos pequeños hacia los lados y motivos en las esquinas
  for (const dx of [-0.3, 0.3]) {
    const mx = sn(cx + w * dx);
    for (let k = -3; k <= 3; k++) g.fillStyle(mid, 1).fillRect(mx - (3 - Math.abs(k)) * q, cy + k * q, (3 - Math.abs(k)) * q * 2 + q, q);
    g.fillStyle(hi, 1).fillRect(mx, cy, q, q);
  }
  for (const [ex, ey] of [[x + q * 11, y + q * 11], [x + w - q * 14, y + q * 11], [x + q * 11, y + h - q * 14], [x + w - q * 14, y + h - q * 14]]) {
    g.fillStyle(mid, 1).fillRect(ex, ey + q, q * 3, q).fillRect(ex + q, ey, q, q * 3);
    g.fillStyle(hi, 1).fillRect(ex + q, ey + q, q, q);
  }
  // Flecos arriba y abajo
  for (let fx = x + q * 2; fx < x + w - q * 2; fx += q * 3) {
    g.fillStyle(hi, 1).fillRect(fx, y - q * 2, q, q * 2).fillRect(fx, y + h, q, q * 2);
    g.fillStyle(mid, 1).fillRect(fx, y - q * 3, q, q).fillRect(fx, y + h + q * 2, q, q);
  }
  return g;
}
