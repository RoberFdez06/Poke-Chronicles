// Marcas y letreros de la Defensa de torres: aura de evolución, anillo de alcance, cursor, iconos y marco de las
// habilidades, barras, avisos de zona, niebla, miniatura de cada mapa y confeti. El suelo es tdGround.ts y lo que hay
// encima, tdStage.ts. Con efectos bajos (lowFx) queda quieto. Solo dibujo: la partida es src/data/towerDefense/engine.ts.
import Phaser from 'phaser';
import { lowFx, pixOval, strokePixelOval } from '../theme';
import { lick } from './beamArt';
import { GPen, TAU } from './cel';
import { rampFor } from './pixelPalette';
import { darkOf, lightOf } from './tint';
import type { TdMap } from '../../data/towerDefense/maps';
import { pathCells } from '../../data/towerDefense/maps';

type G = Phaser.GameObjects.Graphics;
const OUT = 0x18202c;
/** Píxel del arte de los mapas (una casilla de 48 son 16 píxeles). */
export const P = 3;

export interface BiomeColors {
  floor: number;
  wall: number;
  rock: number;
  rockTop: number;
  bush: number;
  puddle: number;
  hole: number;
}

/** Colores del camino de cada bioma: borde, relleno y motas. */
const PATH_LOOK: Record<string, { edge: number; fill: number; speck: number }> = {
  bosque: { edge: 0x6b4a2a, fill: 0xd8b07a, speck: 0xa47a48 },
  cueva: { edge: 0x4a3524, fill: 0x9c7a56, speck: 0x6e5238 },
  mar: { edge: 0xb8945a, fill: 0xf8e6b0, speck: 0xd8c08a },
  volcan: { edge: 0x2a1410, fill: 0x6a3a2a, speck: 0xff7a2a },
  torre: { edge: 0x2a2040, fill: 0x6a5a8a, speck: 0x9a8abd },
  ciudad: { edge: 0x30343c, fill: 0x707684, speck: 0xf0d050 },
  nieve: { edge: 0x6a88a4, fill: 0xc6d8e8, speck: 0xffffff },
  pantano: { edge: 0x3a3020, fill: 0x7a6a44, speck: 0x5a8a3a },
  cumbre: { edge: 0x2e2050, fill: 0x8270b0, speck: 0xf0b8d8 },
};
const pathLook = (biome: string) => PATH_LOOK[biome] ?? PATH_LOOK.bosque;

// --- Texturas pequeñas (iconos, estrellas, monedas) ---

const ICONS: Record<string, { rows: string[]; pal: Record<string, number> }> = {
  pkRange: {
    pal: { k: OUT, B: 0x5ab4ff, W: 0xffffff, D: 0x2e86de },
    rows: ['..kkkkk...', '.kWBBBDk..', 'kWBkkkBDk.', 'kBk...kDk.', 'kBk...kDk.', 'kBk...kDk.', '.kDkkkDk..', '..kkkkkWk.', '.......kWk', '........kk'],
  },
  pkRate: {
    pal: { k: OUT, Y: 0xffd34d, W: 0xfff6b0 },
    rows: ['kk...kk...', 'kWk..kWk..', '.kWk..kWk.', '..kYk..kYk', '...kYk..kY', '..kYk..kYk', '.kYk..kYk.', 'kYk..kYk..', 'kk...kk...'],
  },
  pkType: {
    pal: { k: OUT, R: 0xe53935, Y: 0xffd34d, W: 0xffffff },
    rows: ['.kkkkkkkk.', 'kYYYYYYYYk', 'kYRRRRRRYk', 'kYRRWWRRYk', 'kYRWRRRRYk', 'kYRRRRRRYk', '.kYRRRRYk.', '..kYRRYk..', '...kYYk...', '....kk....'],
  },
  pkCrit: {
    pal: { k: OUT, W: 0xffffff, G: 0xc0c8d4 },
    rows: ['k...k...k.', 'kWk.kWk.kW', '.kWk.kWk.k', '.kWWkkWWk.', '..kWWkWWk.', '..kGWWkGWk', '...kGWWkGk', '....kGGkk.', '.....kkk..'],
  },
  pkBank: {
    pal: { k: OUT, P: 0xff8ae0, L: 0xffc8f0, Y: 0xffd34d },
    rows: ['....kkk...', '...kYYYk..', '.kkkkkkkk.', 'kLLPPPPPPk', 'kLPkPPPPPkk', 'kPPPPPPPPPk', 'kPPPPPPPPk.', '.kPPPPPPk..', '.kPk..kPk..', '.kk....kk..'],
  },
  pkClock: {
    pal: { k: OUT, W: 0xfff0d0, Y: 0xffd34d, B: 0xb8860b },
    rows: ['kkkkkkkk', 'kBBBBBBk', '.kWYYWk.', '..kYYk..', '...kk...', '..kWWk..', '.kWYYWk.', 'kBBBBBBk', 'kkkkkkkk'],
  },
  pkUp: {
    pal: { k: OUT, G: 0x2ecc71, L: 0xb8f0c8 },
    rows: ['....kk....', '...kLGk...', '..kLGGGk..', '.kLGGGGGk.', 'kkkLGGkkkk', '...kGGk...', '...kGGk...', '...kGGk...', '...kkkk...'],
  },
  pkEvo: {
    pal: { k: OUT, B: 0x2e86de, L: 0x8fe0ff, W: 0xffffff },
    rows: ['....kk....', '...kWLk...', '..kWLLBk..', '.kWLLLBBk.', 'kWLLLLBBBk', '.kLLLBBBk.', '..kLBBBk..', '...kBBk...', '....kk....'],
  },
  pkFuse: {
    pal: { k: OUT, R: 0xe53935, B: 0x2e86de, P: 0xb08aff, W: 0xffffff },
    rows: ['.kk....kk.', 'kRRk..kBBk', 'kRWk..kBWk', '.kRk..kBk.', '..kRkkBk..', '...kPPk...', '..kPWPPk..', '..kPPPPk..', '...kkkk...'],
  },
  evNiebla: {
    pal: { k: OUT, G: 0xb8c0cc, W: 0xffffff },
    rows: ['..........', '..kkkk....', '.kWWWWkk..', 'kWWGGWWWk.', 'kkkkkkkkkk', '..........', '.kkkkkkk..', 'kGGWWGGGk.', '.kkkkkkkk.'],
  },
  evDesvio: {
    pal: { k: OUT, O: 0xff9a4a, W: 0xffffff },
    rows: ['kkkk......', 'kOOk......', 'kOOkkkkk..', 'kOOOOOOOk.', 'kOOOOOOOOk', 'kkkkkkOOk.', '....kOOk..', '....kOOk..', '....kkkk..'],
  },
  evDoble: {
    pal: { k: OUT, R: 0xe53935, W: 0xffffff },
    rows: ['.kkk.kkk..', 'kRRWkRRWk.', 'kRkRkRkRk.', 'kRRRkRRRk.', '.kkk.kkk..', '..........', '.kkk.kkk..', 'kRRWkRRWk.', '.kkk.kkk..'],
  },
  chief: {
    pal: { k: OUT, Y: 0xffd34d, R: 0xe53935, W: 0xfff6b0 },
    rows: ['k..k..k..k', 'kYkYkkYkYk', 'kYYYWWYYYk', 'kYRYYYYRYk', 'kYYYYYYYYk', 'kkkkkkkkkk'],
  },
  ventisca: {
    pal: { k: OUT, B: 0x8fe0ff, W: 0xffffff, D: 0x3a8ac8 },
    rows: ['....kk....', '.k.kWBk.k.', 'kWkkBBkkWk', '.kBkWBkBk.', 'kkkBWWBkkk', 'kWBWDDWBWk', 'kkkBWWBkkk', '.kBkWBkBk.', 'kWkkBBkkWk', '.k.kWBk.k.', '....kk....'],
  },
  curar: {
    pal: { k: OUT, G: 0x2ecc71, L: 0xb8f0c8, W: 0xffffff },
    rows: ['...kkkk...', '...kGLk...', '...kGLk...', 'kkkkGLkkkk', 'kWLLGGLLLk', 'kGGGGGGGGk', 'kkkkGGkkkk', '...kGGk...', '...kGGk...', '...kkkk...'],
  },
  next: {
    pal: { k: OUT, W: 0xffffff, Y: 0xffd34d },
    rows: ['kk...kk...', 'kWk..kWk..', 'kYWk.kYWk.', 'kYYWkkYYWk', 'kYYYWkYYYW', 'kYYWkkYYWk', 'kYWk.kYWk.', 'kWk..kWk..', 'kk...kk...'],
  },
  heart: {
    pal: { k: OUT, R: 0xe53935, L: 0xff9a9a, D: 0xa5231f },
    rows: ['.kk..kk.', 'kLRkkRRk', 'kLRRRRRk', 'kRRRRRDk', '.kRRRDk.', '..kRDk..', '...kk...'],
  },
  coin: {
    pal: { k: OUT, Y: 0xffd34d, W: 0xfff6b0, O: 0xb8860b },
    rows: ['..kkkk..', '.kYWWYk.', 'kYWYYOYk', 'kYWOOYOk', 'kYYOOYOk', 'kYYYYOOk', '.kOOOOk.', '..kkkk..'],
  },
  star: {
    pal: { k: OUT, Y: 0xffd34d, W: 0xfff6b0, O: 0xe0a800 },
    rows: ['....k....', '...kWk...', '...kYk...', 'kkkWYYkkk', 'kWWYYYYOk', '.kYYYYOk.', '.kYYOYOk.', 'kYOk.kOYk', 'kkk...kkk'],
  },
  starOff: {
    pal: { k: OUT, Y: 0x5a6070, O: 0x3a4050 },
    rows: ['....k....', '...kYk...', '...kYk...', 'kkkYYYkkk', 'kYYYYYYOk', '.kYYYYOk.', '.kYYOYOk.', 'kYOk.kOYk', 'kkk...kkk'],
  },
  lock: {
    pal: { k: OUT, G: 0xc0c8d4, D: 0x7a8494, Y: 0xffd34d },
    rows: ['..kkkk..', '.kGGGGk.', '.kGk.kGk', '.kGk.kGk', 'kkkkkkkkk', 'kYYYYYYk', 'kYYkkYYk', 'kYYkkYYk', 'kYYYYYYk', 'kkkkkkkk'],
  },
  skull: {
    pal: { k: OUT, W: 0xffffff, G: 0xc0c8d4, R: 0xe53935 },
    rows: ['.kkkkkk.', 'kWWWWWWk', 'kWRWWRWk', 'kWRWWRWk', 'kWWWWWWk', '.kWkkWk.', '.kWWWWk.', '..kkkk..'],
  },
  wing: {
    pal: { k: OUT, W: 0xffffff, B: 0x8fd0ff },
    rows: ['k.......', 'kWk.....', 'kWWkk...', 'kBWWWkk.', '.kBWWWWk', '.kkBBWWk', '...kkBBk', '.....kkk'],
  },
  speed: {
    pal: { k: OUT, W: 0xffffff, Y: 0x8fe39a },
    rows: ['...kkkk...', '.kkWWWWkk.', 'kWWk..kYWk', 'kWk..kYk.k', 'kWk.kYk..k', 'kWkkYk...k', 'kWWkkk..Wk', '.kkWWWWkk.', '...kkkk...'],
  },
  ball: {
    pal: { k: OUT, R: 0xe53935, L: 0xff8a80, W: 0xffffff, G: 0xc8ccd4 },
    rows: ['...kkkkkk...', '..kRRRRRRk..', '.kRLRRRRRRk.', 'kRLRRRRRRRRk', 'kRRRRkkRRRRk', 'kkkkkWWkkkkk', 'kWWWkWWkWWWk', 'kWWWWkkWWWGk', 'kGWWWWWWWWGk', '.kGWWWWWWGk.', '..kGGGGGGk..', '...kkkkkk...'],
  },
  pause: {
    pal: { k: OUT, W: 0xffffff },
    rows: ['kkk..kkk', 'kWk..kWk', 'kWk..kWk', 'kWk..kWk', 'kWk..kWk', 'kWk..kWk', 'kkk..kkk'],
  },
};

export const tdIconKey = (name: string) => `td-ic-${name}`;

export function bakeTdArt(scene: Phaser.Scene) {
  for (const [name, ic] of Object.entries(ICONS)) {
    const key = tdIconKey(name);
    if (scene.textures.exists(key)) continue;
    const w = Math.max(...ic.rows.map((r) => r.length));
    const g = scene.make.graphics({}, false);
    ic.rows.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        const c = ic.pal[row[x]];
        if (c !== undefined) g.fillStyle(c, 1).fillRect(x, y, 1, 1);
      }
    });
    g.generateTexture(key, w, ic.rows.length);
    g.destroy();
    scene.textures.get(key).setFilter(Phaser.Textures.FilterMode.NEAREST);
  }
}

/** Icono como imagen escalada sin suavizar. */
export const tdIcon = (scene: Phaser.Scene, x: number, y: number, name: string, scale = 3) =>
  scene.add.image(x, y, tdIconKey(name)).setScale(scale);

// --- Mapa ---

const snap = (v: number) => Math.round(v / P) * P;
const px = (g: G, c: number, x: number, y: number, w = P, h = P, a = 1) => g.fillStyle(c, a).fillRect(snap(x), snap(y), w, h);

export interface MapGeom {
  ox: number;
  oy: number;
  cell: number;
}

/** Aura del nivel final: llamas de su tipo que giran a los pies (más altas si ha evolucionado). `g` va en el escenario de píxel. */
export function drawAura(g: G, x: number, y: number, color: number, t0: number, evolved: boolean) {
  const t = lowFx() ? 0 : t0;
  const R = rampFor(color);
  const p = new GPen(g);
  const n = evolved ? 9 : 7;
  p.ball(x, y, 25, 10, R[4], 0.3);
  // Llamitas de su tipo alrededor de los pies: las de atrás primero
  const at = Array.from({ length: n }, (_, i) => ({ a: (i / n) * TAU + t / 900, i })).sort((u, v) => Math.sin(u.a) - Math.sin(v.a));
  for (const q of at) lick(p, x + Math.cos(q.a) * 22, y + Math.sin(q.a) * 9 + 2, -Math.PI / 2 + Math.cos(q.a) * 0.2, (evolved ? 15 : 10) + 3 * Math.sin(t / 110 + q.i * 2.1), evolved ? 3.4 : 2.8, R, t * 0.016 + q.i, 4);
  if (evolved) for (let i = 0; i < 4; i++) { const f = (t / 1000 + i / 4) % 1; const r = 2.6 * (1 - f) + 0.6; p.ball(x + Math.sin(i * 2.6 + f * 4) * 20, y - 8 - f * 40, r, r, i % 2 ? R[5] : R[4]); }
}

/** Anillo de alcance: trazo claro entre dos cantos oscuros, para que se vea igual en la nieve que en la lava, con un
 *  brillo que da vueltas. Rojo si no se puede colocar. */
export function drawRange(g: G, x: number, y: number, r: number, ok: boolean, t: number) {
  const u = 1.5;
  const c = ok ? 0xffffff : 0xff5a4a;
  pixOval(g.fillStyle(ok ? 0x5ab4ff : 0xff5a4a, 0.13), x, y, r * 2, r * 2, u);
  strokePixelOval(g.fillStyle(0x161226, 0.55), x, y, r * 2, r * 2, u * 4, u);
  strokePixelOval(g.fillStyle(c, 0.9), x, y, r * 2, r * 2, u * 2, u);
  if (lowFx()) return;
  for (let k = 0; k < 2; k++) for (let i = 0; i < 9; i++) {
    const a = t / 900 + k * Math.PI - (i * 5) / r;
    const s = i < 3 ? u * 3 : u * 2;
    g.fillStyle(i < 2 ? 0xfff6c0 : 0xffd34d, 1 - i * 0.1).fillRect(Math.round((x + Math.cos(a) * r - s / 2) / u) * u, Math.round((y + Math.sin(a) * r - s / 2) / u) * u, s, s);
  }
}

/** Cursor de casilla (teclado y mando): esquinas que laten. */
export function drawCursor(g: G, x: number, y: number, s: number, color: number, t: number) {
  const k = lowFx() ? 0 : Math.round((Math.sin(t / 140) + 1) * 1.5);
  const L = P * 4;
  g.fillStyle(OUT, 1);
  const corners: [number, number, number, number][] = [[x - k, y - k, 1, 1], [x + s + k, y - k, -1, 1], [x - k, y + s + k, 1, -1], [x + s + k, y + s + k, -1, -1]];
  for (const [cx, cy, sx, sy] of corners) {
    g.fillStyle(OUT, 1).fillRect(Math.min(cx, cx + sx * L) - 1, Math.min(cy, cy + sy * P) - 1, L + 2, P + 2);
    g.fillRect(Math.min(cx, cx + sx * P) - 1, Math.min(cy, cy + sy * L) - 1, P + 2, L + 2);
    g.fillStyle(color, 1).fillRect(Math.min(cx, cx + sx * L), Math.min(cy, cy + sy * P), L, P);
    g.fillRect(Math.min(cx, cx + sx * P), Math.min(cy, cy + sy * L), P, L);
  }
}

/** Encima del icono de una habilidad: la persiana de su recarga, el destello del borde cuando está lista y el foco. */
export function drawAbilityFrame(g: G, x: number, y: number, s: number, color: number, ready: number, focused: boolean, t: number) {
  if (ready < 1) {
    const drop = Math.round(((s - 2 * P) * (1 - ready)) / P) * P;
    g.fillStyle(0x05060f, 0.66).fillRect(x + P, y + P, s - 2 * P, drop);
    g.fillStyle(lightOf(color), 1).fillRect(x + P, y + Math.max(P, drop), s - 2 * P, P);
  } else if (!lowFx()) {
    const p = (t / 6) % (s * 4);
    const pos = (q: number): [number, number] => (q < s ? [x + q, y] : q < 2 * s ? [x + s - P, y + q - s] : q < 3 * s ? [x + 3 * s - q, y + s - P] : [x, y + 4 * s - q]);
    const [hx, hy] = pos(p);
    g.fillStyle(0xffffff, 1).fillRect(hx, hy, P, P);
  }
  if (focused) g.lineStyle(3, 0xffffff, 1).strokeRect(x - 4, y - 4, s + 8, s + 8);
}

/** Barra de vida con borde y brillo (los enemigos y la base). */
export function drawBar(g: G, x: number, y: number, w: number, h: number, ratio: number, color: number, back = 0x2a2a3a) {
  g.fillStyle(OUT, 1).fillRect(x - 1, y - 1, w + 2, h + 2);
  g.fillStyle(back, 1).fillRect(x, y, w, h);
  const f = Math.max(0, Math.min(1, ratio)) * w;
  g.fillStyle(color, 1).fillRect(x, y, f, h);
  if (h >= 4) g.fillStyle(lightOf(color), 1).fillRect(x, y, f, 1);
}

/** Miniatura de un mapa para el menú: suelo, camino y base. */
export function drawMapThumb(g: G, map: TdMap, colors: BiomeColors, x: number, y: number, cell: number, locked: boolean) {
  const look = pathLook(map.biome);
  g.fillStyle(locked ? 0x40444c : colors.floor, 1).fillRect(x, y, cell * 16, cell * 11);
  g.fillStyle(locked ? 0x30343a : darkOf(colors.floor), 0.5);
  for (let i = 0; i < 16; i += 2) g.fillRect(x + i * cell, y, cell, cell * 11);
  for (const p of map.paths) for (const c of pathCells(p)) g.fillStyle(locked ? 0x5a5e66 : look.fill, 1).fillRect(x + c.x * cell, y + c.y * cell, cell, cell);
  for (const b of map.blocked) g.fillStyle(locked ? 0x50545c : colors.rock, 1).fillRect(x + b.x * cell, y + b.y * cell, cell, cell);
  if (!locked) {
    const base = map.paths[0][map.paths[0].length - 1];
    g.fillStyle(0xe53935, 1).fillRect(x + base.x * cell - 1, y + base.y * cell - 1, cell + 2, cell + 2);
    for (const p of map.paths) g.fillStyle(0x2a1a4a, 1).fillRect(x + p[0].x * cell, y + p[0].y * cell, cell, cell);
  }
}

/** Confeti de píxeles (victoria): cae girando un rato. */
export function confetti(scene: Phaser.Scene, x0: number, x1: number, y: number, depth: number) {
  if (lowFx()) return;
  const colors = [0xffd34d, 0xe53935, 0x2e86de, 0x2ecc71, 0xff8ae0, 0xffffff];
  for (let i = 0; i < 46; i++) {
    const c = colors[i % colors.length];
    const r = scene.add.rectangle(Phaser.Math.Between(x0, x1), y - Phaser.Math.Between(0, 120), 6, 6, c).setDepth(depth);
    scene.tweens.add({
      targets: r, y: r.y + Phaser.Math.Between(380, 560), angle: Phaser.Math.Between(-360, 360), x: r.x + Phaser.Math.Between(-60, 60),
      alpha: 0, duration: Phaser.Math.Between(1600, 2600), delay: Phaser.Math.Between(0, 500), ease: 'Sine.easeIn', onComplete: () => r.destroy(),
    });
  }
}

/** Zona avisada (habilidad de jefe, rayo de la tormenta, zona de una habilidad al apuntar): anillo de píxeles que late y se llena hasta que pasa. */
export function drawWarnZone(g: G, x: number, y: number, r: number, color: number, progress: number, t: number) {
  const pulse = lowFx() ? 0.5 : (Math.sin(t / 90) + 1) / 2;
  pixOval(g.fillStyle(color, 0.1 + 0.08 * pulse), x, y, r * 2, r * 2, P);
  pixOval(g.fillStyle(color, 0.22), x, y, Math.max(P, r * Math.min(1, Math.max(0, progress))) * 2, undefined, P);
  const n = Math.max(20, Math.round((r * Math.PI * 2) / (P * 2.5)));
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    if (i % 2 && !lowFx()) continue;
    px(g, OUT, x + Math.cos(a) * r - 1, y + Math.sin(a) * r - 1, P + 2, P + 2);
    px(g, color, x + Math.cos(a) * r, y + Math.sin(a) * r, P, P, 0.7 + 0.3 * pulse);
  }
  // Signo de peligro en el centro
  px(g, OUT, x - 3, y - 10, 7, 14);
  px(g, color, x - 1, y - 8, 3, 7);
  px(g, color, x - 1, y + 1, 3, 2);
}

/** Torre aturdida: chispas amarillas en zigzag sobre la cabeza. */
export function drawStun(g: G, x: number, y: number, t: number) {
  const k = lowFx() ? 0 : Math.floor(t / 120) % 4;
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + k * 0.5;
    const sx = x + Math.cos(a) * 12;
    const sy = y + Math.sin(a) * 4;
    px(g, OUT, sx - 1, sy - 1, P * 2 + 2, P + 2);
    px(g, 0xffd34d, sx, sy, P * 2, P);
  }
}

/** Torre con Refuerzo: flechas verdes que suben. */
export function drawBoost(g: G, x: number, y: number, t: number) {
  const k = lowFx() ? 0 : Math.floor(t / 90) % 6;
  for (const dx of [-14, 12]) {
    const yy = y - k * 2;
    px(g, OUT, x + dx - 1, yy - 1, P * 3 + 2, P * 2 + 2);
    px(g, 0x7cf07a, x + dx + P, yy, P, P);
    px(g, 0x7cf07a, x + dx, yy + P, P * 3, P);
  }
}

/** Niebla: velo gris con jirones de píxeles que se mueven (con lowFx, solo el velo). */
export function drawFog(g: G, x: number, y: number, w: number, h: number, t: number) {
  g.fillStyle(0xc8d0dc, 0.22).fillRect(x, y, w, h);
  if (lowFx()) return;
  for (let i = 0; i < 9; i++) {
    const bx = x + ((i * 173 + t / 40) % (w + 160)) - 80;
    const by = y + ((i * 97) % h);
    g.fillStyle(0xe8eef4, 0.18).fillRect(Math.round(bx / P) * P, Math.round(by / P) * P, 120, 18).fillRect(Math.round(bx / P) * P + 24, Math.round(by / P) * P - 9, 72, 9);
  }
}

/** Barra grande de un jefe (arriba del mapa): marco, vida, escudo y fases marcadas. */
export function drawBossBar(g: G, x: number, y: number, w: number, hp: number, shield: number, color: number) {
  g.fillStyle(OUT, 1).fillRect(x - 3, y - 3, w + 6, 18);
  g.fillStyle(0x3a2030, 1).fillRect(x, y, w, 12);
  g.fillStyle(color, 1).fillRect(x, y, Math.max(0, Math.min(1, hp)) * w, 12);
  g.fillStyle(lightOf(color), 1).fillRect(x, y, Math.max(0, Math.min(1, hp)) * w, P);
  if (shield > 0) g.fillStyle(0x5ab4ff, 1).fillRect(x, y + 9, Math.min(1, shield) * w, 3);
  for (const f of [0.33, 0.66]) g.fillStyle(OUT, 1).fillRect(x + w * f - 1, y, 2, 12);
}
