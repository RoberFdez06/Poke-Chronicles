// Piezas sueltas con las que se montan los obstáculos de las salas (obstacleArt.ts) y de las arenas de jefe
// (arenaObstacles.ts): piedra natural, bloques, fustes, basas, fuego… Un píxel son 1,25 unidades del mundo.
import { mulberry32 } from '../../level/floorGen.ts';
import { type Board, clamp } from './board.ts';
import { boulder } from './outsideArt.ts';
import { mixColor } from './tint.ts';

export type Ramp = readonly number[];
export interface ObstacleLook { id: string; colors: { wall: number; rock: number; rockTop: number } }
export type RockDraw = (b: Board, k: number, look: ObstacleLook) => void;
export type PillarDraw = (b: Board, f: number, look: ObstacleLook) => void;
/** Contorno. */
export const K = 0x141826;

/** Lienzo de una roca: la casilla ocupa de x = 6 a 38 y su borde de abajo está en `ROCK_FOOT`. */
export const ROCK_SIZE = [44, 50] as const;
export const ROCK_FOOT = 45;

/** Primer píxel pintado de cada columna (o -1). */
const tops = (b: Board) => Array.from({ length: b.s }, (_, x) => {
  for (let y = 0; y < b.h; y++) if (b.px[y * b.s + x] >>> 24 < 40) return y;
  return -1;
});

/** Capa de nieve por encima de lo que ya hay, con goterones en el borde. `max`: de ahí para abajo no cuaja. */
export function snowCap(b: Board, deep: number, seed: number, max = 99) {
  const top = tops(b);
  const p = mulberry32(seed)() * 6;
  const x0 = top.findIndex((v) => v >= 0);
  const x1 = top.length - 1 - [...top].reverse().findIndex((v) => v >= 0);
  top.forEach((t, x) => {
    if (t < 0 || t > max) return;
    const side = clamp(Math.min(x - x0, x1 - x) / 5, 0, 1);
    const h = Math.max(2, Math.round((deep + Math.sin(x * 0.9 + p) * 1.6 + Math.sin(x * 0.37 + p) * 1.8) * (0.45 + side * 0.55)));
    for (let k = -1; k < h; k++) b.set(x, t + k, k === h - 1 ? 0xa6c0e2 : k > h - 3 || (x > b.s * 0.66 && k > 1) ? 0xd6e4f4 : 0xffffff);
    b.set(x, t - 2, 0x8fa8c8);
  });
}

export const SPROUT = ['l..l.', 'ml.ml', '.mdm.', '..d..'];
export const CORAL = ['......l....', '.l....m.l..', '.ml.l.m.ml.', '..m.m.mm.m.', 'l.mmm.m.mm.', 'mm.mm.mmm..', '.dmmmmmd...', '...dmmd....', '...ddd.....'];
export const STAR = ['...l...', '..lml..', 'llmmmml', '.lmmmd.', '.mm.md.', 'mm...dd'];
export const CAP = ['..lll..', '.lwmmm.', 'lmmmmmd', 'ddddddd', '..sS...', '..sS...'];
export const CAP_S = ['.ll.', 'lmmd', 'dddd', '.sS.'];

export type Path = readonly (readonly [number, number])[];
const LAVA: Ramp = [0xa82410, 0xff6a1a, 0xffa030, 0xfff0a0];
/** Vetas encendidas (de lava, si no se dice otra cosa) que se abren por la cara de la roca. */
export function veins(b: Board, list: readonly Path[], [edge, low, mid, hot]: Ramp = LAVA) {
  const spots: [number, number][] = [];
  for (const pts of list) for (let i = 0; i + 1 < pts.length; i++) {
    const [[x0, y0], [x1, y1]] = [pts[i], pts[i + 1]];
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
    for (let j = 0; j <= n; j++) spots.push([Math.round(x0 + ((x1 - x0) * j) / n), Math.round(y0 + ((y1 - y0) * j) / n)]);
  }
  for (const [x, y] of spots) for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) b.set(x + i, y + j, edge, 0.75);
  spots.forEach(([x, y], i) => b.set(x, y, i % 7 === 3 ? hot : i % 3 ? mid : low));
}

/** Bloque de hormigón de obra, con su franja de rayas. */
export function concrete(b: Board, x: number, y: number, w: number, h: number) {
  b.oval(x + w / 2 + 2, y + h, w * 0.6, 3, 0x05060e, 0.4);
  const slope = (j: number) => Math.round(Math.max(0, 1 - j / (h * 0.62)) * 4);
  for (let j = 0; j < h; j++) {
    const s = slope(j);
    for (let i = s; i < w - s; i++) {
      const edge = i === s || i === w - s - 1 || j === 0 || j === h - 1;
      const top = j < 6;
      const n = b.speck(x + i, y + j, 3);
      let c = top ? (j < 2 ? 0xe2e6ee : 0xc6ccd8) : i < s + 3 ? 0xb0b7c6 : i > w - s - 5 ? 0x767e92 : 0x969eb0;
      if (n > 0.93) c = mixColor(c, 0x30364a, 0.3);
      else if (n < 0.05) c = mixColor(c, 0xffffff, 0.35);
      // Franja amarilla y negra
      if (j >= 11 && j < 18) c = (i + j) % 10 < 5 ? (j === 11 ? 0xffe47a : j === 17 ? 0xb8841c : 0xf2be34) : j === 11 ? 0x4a5064 : 0x282c3c;
      if (!top && j === 6) c = 0x5c6478;
      b.set(x + i, y + j, edge ? K : c);
    }
  }
}

/** Caja de madera con tablas y cantoneras. */
export function crate(b: Board, x: number, y: number, s: number) {
  const [D, M, L, H] = [0x6a4022, 0x96602f, 0xbc8244, 0xe0ac68];
  b.oval(x + s / 2 + 2, y + s, s * 0.6, 3, 0x05060e, 0.4);
  b.rect(x, y, s, s, K);
  // Tapa vista un poco desde arriba
  b.rect(x + 1, y + 1, s - 2, 5, L);
  b.rect(x + 1, y + 1, s - 2, 1, H);
  for (let i = 5; i < s - 2; i += 6) b.rect(x + i, y + 1, 1, 5, M);
  b.rect(x + 1, y + 6, s - 2, 1, K);
  for (let j = 7; j < s - 1; j++) for (let i = 1; i < s - 1; i++) {
    const plank = Math.floor((j - 7) / 5);
    const c = (j - 7) % 5 === 4 ? D : (j - 7) % 5 === 0 ? mixColor(M, L, 0.6) : b.speck((x + i) >> 2, plank * 9 + j, 6) > 0.74 ? mixColor(M, D, 0.45) : M;
    b.set(x + i, y + j, c);
  }
  // Aspa y marco
  for (let j = 7; j < s - 1; j++) {
    const t = (j - 7) / (s - 9);
    const i = Math.round(2 + t * (s - 6));
    b.rect(x + i - 1, y + j, 4, 1, D);
    b.rect(x + i, y + j, 2, 1, L);
  }
  for (const i of [1, s - 4]) {
    b.rect(x + i, y + 7, 3, s - 8, L);
    b.rect(x + i, y + 7, 1, s - 8, H);
    b.rect(x + i + 2, y + 7, 1, s - 8, D);
    for (const j of [9, s - 4]) b.set(x + i + 1, y + j, 0x3a2a24);
  }
}

/** Bidón metálico abollado. */
export function barrel(b: Board, x: number, y: number, w: number, h: number, [D, M, L, H]: Ramp) {
  b.oval(x + w / 2 + 2, y + h - 1, w * 0.62, 3, 0x05060e, 0.4);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const u = (i + 0.5) / w * 2 - 1;
    const curve = Math.sqrt(1 - u * u) * 2.6;
    if (j < 2.6 - curve || j > h - 3.2 + curve) continue;
    const lid = j < 2.6 + curve;
    const c = lid ? (j < 3 ? L : mixColor(L, M, 0.4)) : u < -0.62 ? M : u < -0.2 ? H : u < 0.15 ? L : u < 0.62 ? M : D;
    const band = !lid && [9, 17].some((q) => j - curve >= q - 1 && j - curve < q + 1);
    b.set(x + i, y + j, i === 0 || i === w - 1 || j < 3.6 - curve || j > h - 4.2 + curve || Math.abs(j - 2.6 - curve) < 0.6 ? K : band ? mixColor(c, K, 0.5) : c);
  }
}

/** Lápida de la torre, con su runa encendida. */
export function tombstone(b: Board, x: number, foot: number, w: number, h: number, [d0, d, m, l, hi]: Ramp, lean: number) {
  b.oval(x + 3, foot - 1, w * 0.72, 3.4, 0x05060e, 0.42);
  const half = w / 2;
  for (let j = 0; j < h; j++) {
    const y = foot - 1 - j;
    const dx = Math.round((j / h) * lean);
    // Cabeza redonda
    const up = j - (h - half * 0.9);
    const r = up > 0 ? Math.sqrt(Math.max(0, 1 - (up / (half * 0.9)) ** 2)) * half : half;
    const base = j < 5 ? 2 : 0;
    const [x0, x1] = [Math.round(x + dx - r - base), Math.round(x + dx + r + base)];
    for (let i = x0; i < x1; i++) {
      const u = (i - x0) / Math.max(1, x1 - x0);
      const n = b.speck(i, y, 11);
      let c = u < 0.12 ? hi : u < 0.3 ? l : u < 0.74 ? m : d;
      if (n > 0.9) c = mixColor(c, d0, 0.4);
      else if (n < 0.07) c = mixColor(c, hi, 0.4);
      if (j === 5 && base === 0) c = d0;
      b.set(i, y, i === x0 || i === x1 - 1 || j === 0 || (up > 0 && (i < x0 + 2 || i > x1 - 3) && r < half * 0.8) || j === h - 1 ? K : c);
    }
  }
}

export const RUNE = ['...w...', '..wvw..', '.wv.vw.', 'wv...vw', '.wv.vw.', '..wvw..', '...w...', '.v.w.v.', '..www..', '...w...'];

/** Piedra natural en tres formas: una sola, una grande con otra delante, y una alta con una baja al lado. */
export const stone = (b: Board, k: number, look: ObstacleLook, seed: number, moss?: number, shadow = true) => {
  const { rock, rockTop } = look.colors;
  const put = (x: number, rw: number, rh: number, s: number) => boulder(b, x, Math.round(ROCK_FOOT - 1 - rh * 0.62), rw, rh, rock, rockTop, seed + s, moss, shadow);
  if (k === 0) put(22, 16.5, 20, 1);
  else if (k === 1) [put(19, 14, 20, 5), put(32, 9, 10, 9)];
  else [put(26, 13, 22, 12), put(11, 8.5, 11, 17)];
};
export const WEED = ['l...l..', '.l.m.l.', '.mlm.m.', 'm.mdmm.', '.mddd..'];

// --- Columnas ---

/** Lienzo de una columna: la casilla ocupa de x = 6 a 38 y el borde de abajo está en `PILLAR_FOOT`. */
export const PILLAR_SIZE = [44, 78] as const;
export const PILLAR_FOOT = 73;
export const PX = 22;

/** Tono de un cilindro según lo a la derecha que cae el punto (u, de -1 a 1): luz a la izquierda, rebote en el borde. */
export const round = (u: number) => (u < -0.8 ? 2.4 : u < -0.25 ? 4 - Math.abs(u + 0.5) * 2 : u < 0.8 ? 2.9 - (u + 0.25) * 2.6 : 0.7);

/** Fuste redondo entre dos alturas, con estrías que se juntan hacia los lados. `cut(x)`: por dónde está roto arriba. */
export function shaft(b: Board, y0: number, y1: number, r0: number, r1: number, t: Ramp, seed: number, flutes = 7, cut?: (x: number) => number) {
  for (let y = y0; y <= y1; y++) {
    const r = r0 + ((r1 - r0) * (y - y0)) / Math.max(1, y1 - y0);
    const n = Math.round(r);
    for (let x = -n; x < n; x++) {
      if (cut && y < y0 + cut(x)) continue;
      const u = (x + 0.5) / r;
      const a = (Math.asin(clamp(u, -1, 1)) / Math.PI + 0.5) * flutes;
      const f = a - Math.floor(a);
      let v = round(u) + (flutes ? (f < 0.22 ? -1.3 : f > 0.8 ? 0.5 : 0) : 0);
      const s = b.speck(PX + x, y, seed);
      v += s > 0.95 ? -1.2 : s < 0.04 ? 0.8 : 0;
      b.set(PX + x, y, x === -n || x === n - 1 ? K : t[b.step(v, PX + x, y, t.length - 1, 0.5)]);
    }
  }
}
/** Losa redonda (basa o capitel): canto con luz arriba y sombra abajo. */
export function drum(b: Board, y: number, r: number, h: number, t: Ramp) {
  for (let j = 0; j < h; j++) {
    const n = j === 0 || j === h - 1 ? r - 1 : r;
    for (let x = -n; x < n; x++) {
      const v = round((x + 0.5) / r) + (j === 1 ? 1.4 : j === h - 2 ? -1.2 : 0);
      b.set(PX + x, y + j, j === 0 || j === h - 1 || x === -n || x === n - 1 ? K : t[clamp(Math.round(v), 0, t.length - 1)]);
    }
  }
}
export const ground = (b: Board, r = 19) => b.oval(PX + 3, PILLAR_FOOT - 1, r, 4, 0x05060e, 0.42);

/** Llama en cuatro momentos. */
export const FLAMES: readonly (readonly string[])[] = [
  ['....r....', '...rr....', '...rrr...', '..rror...', '..roor.r.', '.rroorrr.', '.rooyorr.', 'rroyyyor.', 'royyWyyor', 'roywWWyor', 'rroyWWyor', '.rroyyor.', '..rrrrr..'],
  ['.....r...', '....rr...', '..r.rr...', '..rrror..', '...roorr.', '.r.rooor.', '.rrooyor.', '.royyyorr', 'royyWyyor', 'royWWwyor', 'royWWyorr', '.royyorr.', '..rrrrr..'],
  ['.........', '...r.....', '...rr.r..', '..rorrr..', '..rooor..', '.rroyoor.', '.royyyor.', 'rroyyyorr', 'royyWWyor', 'roywWWyor', 'rroyWyyor', '.rroyyor.', '..rrrrr..'],
  ['...r.....', '...rr....', '....rr...', '..rrror..', '.r.rooor.', '.rrooyor.', '..royyor.', '.rroyyyor', 'royyWyyor', 'royWWwyor', 'rroyWWyor', '.rroyyor.', '..rrrrr..'],
];
export const fire = (b: Board, y: number, f: number, [r, o, yy, w]: Ramp) => {
  b.oval(PX, y - 6, 13, 12, o, 0.1);
  b.oval(PX, y - 5, 8, 8, o, 0.16);
  b.stamp(PX - 4, y - 13, FLAMES[f % 4], { r, o, y: yy, w: mixColor(yy, 0xffffff, 0.5), W: w });
};
/** Pebetero de hierro donde arde el fuego. */
export const bowl = (b: Board, y: number, [d, m, l]: Ramp) => {
  for (let j = 0; j < 7; j++) {
    const r = [11, 12, 11, 10, 8, 6, 5][j];
    for (let x = -r; x < r; x++) b.set(PX + x, y + j, x === -r || x === r - 1 || j === 0 || j === 6 ? K : x < -r * 0.4 ? l : x < r * 0.4 ? m : d);
  }
};
