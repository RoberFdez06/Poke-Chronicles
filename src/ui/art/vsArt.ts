// Pantalla «VS» antes de un jefe, pintada píxel a píxel: dos mitades en diagonal con rayos de luz, la grieta de energía
// que las parte, las peanas, las cintas de los nombres y las letras. Sin Phaser: se prueba con node --test.
import { mulberry32 } from '../../level/floorGen.ts';
import { Board, clamp, type Painted } from './board.ts';
import { GLYPHS, scale3 } from './logoArt.ts';
import { mixColor } from './tint.ts';

type Ramp = readonly number[];
/** Lienzo de la pantalla entera a 4 píxeles por punto (el ancho, para la ventana más ancha que hay). */
export const VS_W = 648;
export const VS_H = 270;
/** Cuánto sube la diagonal por cada punto a lo ancho. */
export const SLOPE = 0.16;
/** Altura de la grieta en cada columna. */
export const seamAt = (x: number) => VS_H / 2 + (VS_W / 2 - x) * SLOPE;
/** Donde se planta cada uno: el jefe arriba a la derecha y tu Pokémon abajo a la izquierda (columna y suelo). */
export const SPOTS = { boss: [VS_W / 2 + 136, 108], player: [VS_W / 2 - 138, 238] } as const;
const TAU = Math.PI * 2;
const INK = 0x0c1022;

/** Una mitad: rayos que salen de detrás del luchador, trama hacia el borde y filo de luz junto a la grieta. */
export function halfPixels(upper: boolean, t: Ramp): Painted {
  const b = new Board(VS_W, VS_H, true);
  const [cx, floor] = upper ? SPOTS.boss : SPOTS.player;
  const cy = floor - 44;
  const n = b.noise(upper ? 5 : 9, 9, 5);
  for (let y = 0; y < VS_H; y++) for (let x = 0; x < VS_W; x++) {
    const d = upper ? seamAt(x) - y : y - seamAt(x);
    if (d < 0) continue;
    const r = Math.hypot(x + 0.5 - cx, (y + 0.5 - cy) * 1.15);
    const turn = (((Math.atan2(y + 0.5 - cy, x + 0.5 - cx) / TAU) * 18 + r * 0.0022) % 1 + 1) % 1;
    let v = 2.75 - r / 150 + (turn < 0.5 ? 0.85 : 0) + (r < 40 ? 1.5 : r < 58 ? 0.9 : r < 74 ? 0.4 : 0) + (n(x, y) - 0.5) * 0.5;
    // Las esquinas, en penumbra
    v -= Math.max(0, (upper ? 26 - y : y - (VS_H - 26)) / 26) * 1.1;
    let c = t[b.step(v, x, y, 4, 0.85)];
    if (d < 4) c = d < 2 ? 0xffffff : t[5];
    else if (d < 7) c = t[4];
    else if (d < 9 && b.dither(x, y) > 0.5) c = t[4];
    b.set(x, y, c);
  }
  return { w: VS_W, h: VS_H, px: b.px };
}

export const CRACK_FRAMES = 4;
/** Alto del lienzo de la grieta y fila de su centro en la columna del medio. */
export const CRACK_H = 132;
/** Energía que corre por la grieta: núcleo blanco con dientes y chispas del color de cada lado. */
export function crackBoltPixels(frame: number, up: Ramp, low: Ramp): Painted {
  const b = new Board(VS_W, CRACK_H, true);
  const r = mulberry32(frame * 77 + 3);
  const mid = (x: number) => CRACK_H / 2 + (VS_W / 2 - x) * SLOPE;
  // Dos filos que suben y bajan a trompicones
  let [a, c] = [2, 2];
  for (let x = 0; x < VS_W; x++) {
    if (x % 3 === 0) {
      a = clamp(a + (r() - 0.5) * 4, 1, r() < 0.06 ? 9 : 5);
      c = clamp(c + (r() - 0.5) * 4, 1, r() < 0.06 ? 9 : 5);
    }
    const m = Math.round(mid(x));
    const [ua, uc] = [Math.round(a), Math.round(c)];
    b.rect(x, m - ua - 3, 1, 2, INK);
    b.rect(x, m + uc + 2, 1, 2, INK);
    b.rect(x, m - ua - 1, 1, ua + 1, up[5]);
    b.rect(x, m, 1, uc + 2, low[5]);
    b.rect(x, m - Math.max(1, ua - 2), 1, Math.max(1, ua - 2) + Math.max(1, uc - 2), 0xffffff);
  }
  for (let i = 0; i < 46; i++) {
    const x = r() * VS_W;
    const side = r() < 0.5 ? -1 : 1;
    const y = mid(x) + side * (7 + r() * 13);
    const s = r() < 0.3 ? 2 : 1;
    b.rect(x, y, s, s, r() < 0.4 ? 0xffffff : (side < 0 ? up : low)[4]);
  }
  return { w: VS_W, h: CRACK_H, px: b.px };
}

export const STAND_SIZE = [116, 34] as const;
/** Peana de combate: un disco de piedra del color del tipo, con su canto y dos anillos. */
export function standPixels(t: Ramp): Painted {
  const [w, h] = STAND_SIZE;
  const b = new Board(w, h, true);
  const [cx, cy, rx, ry] = [w / 2, 13, 54, 12];
  b.oval(cx, cy + 9, rx + 3, ry, INK, 0.45);
  for (let k = 7; k >= 0; k--) b.oval(cx, cy + k, rx + 1, ry + 1, INK);
  for (let k = 6; k >= 1; k--) b.oval(cx, cy + k, rx, ry, k > 4 ? t[0] : t[1]);
  for (let y = -ry; y < ry; y++) for (let x = -rx; x < rx; x++) {
    const d = Math.hypot((x + 0.5) / rx, (y + 0.5) / ry);
    if (d > 1) continue;
    const ring = (d > 0.9) || (d > 0.62 && d < 0.7);
    const light = 3 - (x / rx) * 0.8 - (y / ry) * 0.5;
    b.set(cx + x, cy + y, ring ? t[d > 0.9 ? (y < 0 ? 4 : 5) : 5] : t[b.step(light - (d < 0.62 ? 0.4 : 0), x + 200, y + 200, 4, 0.6)]);
  }
  return { w, h, px: b.px };
}

/** Cinta oscura para un nombre, que sale del borde (`left`: del izquierdo) y acaba en diagonal con el filo del color. */
export function ribbonPixels(w: number, h: number, t: Ramp, left: boolean): Painted {
  const b = new Board(w, h, true);
  for (let y = 0; y < h; y++) {
    const cut = left ? Math.round((y / h) * h * 0.5) : Math.round((1 - y / h) * h * 0.5);
    for (let x = 0; x < w; x++) {
      const q = left ? w - 1 - x : x;
      const d = q - cut;
      if (d < 0) continue;
      const edge = Math.min(y, h - 1 - y);
      let c = mixColor(0x161c38, 0x2a3464, clamp(1 - q / w, 0, 1));
      if (edge === 0 || d < 2) c = INK;
      else if (d < 5) c = 0xffffff;
      else if (d < 12) c = t[d < 9 ? 4 : 3];
      else if (d < 14) c = INK;
      else if (edge === 1) c = t[3];
      else if (edge === 2) c = INK;
      else if ((x + y * 2) % 9 === 0) c = mixColor(c, 0xffffff, 0.05);
      b.set(x, y, c, d < 14 || edge < 3 ? 1 : 0.94);
    }
  }
  return { w, h, px: b.px };
}

/** Hacia dónde mira cada faceta de una letra, su tono y lo que cuenta un paso en esa dirección. */
const FACETS = [
  [0, -1, 0xffffff, 1], [-1, 0, 0xfff0b0, 1], [-1, -1, 0xfffbdc, 1.42], [1, -1, 0xffd870, 1.42],
  [1, 0, 0xd8602c, 1], [-1, 1, 0xe8883c, 1.42], [1, 1, 0xc04a2a, 1.42], [0, 1, 0xa83428, 1],
] as const;

/** «VS» en grande: facetas de oro arriba a la izquierda y rojo en la sombra, con canto y contorno. */
export function vsPixels(): Painted {
  const K = 9;
  const [EDGE, DEPTH, BEVEL] = [4, 7, 5];
  // Dos pasadas de agrandar por tres
  const big = (rows: readonly string[]) => scale3(scale3(rows).map((l) => l.map((v) => (v ? '#' : '.')).join('')));
  const [v, s] = [big(GLYPHS.V), big(GLYPHS.S)];
  const drop = 14;
  const w = 8 * K * 2 + 2 + (EDGE + 1) * 2;
  const h = 9 * K + drop + EDGE * 2 + DEPTH + 4;
  const on = new Uint8Array(w * h);
  // La V algo más arriba que la S
  const lay = (bits: boolean[][], x0: number, y0: number) => bits.forEach((l, j) => l.forEach((q, i) => q && (on[(y0 + j) * w + x0 + i] = 1)));
  lay(v, EDGE + 1, EDGE + 1);
  lay(s, EDGE + 1 + 8 * K + 2, EDGE + 1 + drop);
  const is = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && on[y * w + x] === 1;
  const near = (x: number, y: number, r: number) => {
    for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (i * i + j * j <= r * r + 1 && is(x + i, y + j)) return true;
    return false;
  };
  const b = new Board(w, h, true);
  const hull = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (near(x, y, EDGE)) hull[y * w + x] = 1;
  const out = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && hull[y * w + x] === 1;
  /** Píxeles hasta salir de la letra en una dirección (tope BEVEL + 1). */
  const run = (x: number, y: number, dx: number, dy: number) => {
    let k = 1;
    while (k <= BEVEL && is(x + dx * k, y + dy * k)) k++;
    return k;
  };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!is(x, y)) {
      if (out(x, y)) b.set(x, y, near(x, y, 2) ? 0xffffff : INK);
      else for (let k = 1; k <= DEPTH; k++) if (out(x, y - k)) {
        b.set(x, y, k === DEPTH ? INK : k < 3 ? 0xa83048 : 0x701c3c);
        break;
      }
      continue;
    }
    // Faceta: el borde que queda más cerca dice de qué lado le da la luz (viene de arriba a la izquierda)
    let [gap, tone] = [BEVEL + 1, 0];
    for (const [dx, dy, c, far] of FACETS) {
      const k = run(x, y, dx, dy) * far;
      if (k < gap) [gap, tone] = [k, c];
    }
    const v0 = (y - EDGE) / (h - DEPTH - EDGE * 2);
    let c = [0xfff4a8, 0xffe05c, 0xffc83c, 0xfca02c, 0xf07424][b.step(v0 * 4.4, x, y, 4, 0.8)];
    if (gap <= BEVEL) c = tone;
    b.set(x, y, c);
  }
  return { w, h, px: b.px };
}

export const TAG_H = 26;
/** Cartel colgado de arriba: plata para un minijefe, oro para el reto final, morado para un oscuro. */
export function tagPixels(w: number, kind: 'silver' | 'gold' | 'dark'): Painted {
  const [k, hi, body, low, rim] = { silver: [0x141a30, 0xffffff, 0x5c6890, 0x3c4668, 0xc8d4ec], gold: [0x3c1c0c, 0xfffbd0, 0xb8482c, 0x8c2c28, 0xffd24a], dark: [0x0e0618, 0xf0d0ff, 0x5a2a8c, 0x36145c, 0xc88cff] }[kind];
  const b = new Board(w, TAG_H, true);
  for (const x of [Math.round(w * 0.2), Math.round(w * 0.8)]) for (let y = 0; y < 6; y++) b.rect(x - 1, y, 3, 1, y % 3 === 2 ? k : rim);
  for (let y = 4; y < TAG_H - 1; y++) for (let x = 0; x < w; x++) {
    const [dx, dy] = [Math.min(x, w - 1 - x), Math.min(y - 4, TAG_H - 2 - y)];
    // Puntas en flecha a los lados
    const cut = Math.abs(y - (TAG_H + 2) / 2) * 0.7;
    if (dx < cut) continue;
    const e = Math.min(dx - cut, dy);
    b.set(x, y, e < 1 ? k : e < 3 ? (y < 9 ? hi : rim) : e < 4 ? k : y > 16 ? low : body);
  }
  return { w, h: TAG_H, px: b.px };
}

/** Rayas de velocidad en la dirección de la diagonal: cada una, tramos de un punto de alto. */
export function streak(x: number, len: number): readonly (readonly [number, number, number])[] {
  const step = 1 / SLOPE;
  const n = Math.max(1, Math.round(len / step));
  return Array.from({ length: n }, (_, i) => [x + i * step, -i, step] as const);
}
