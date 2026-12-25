// Dibujo por capas de color plano, como en los juegos de píxel de siempre: cada forma lleva sombra, base, luz y brillo de
// su rampa (pixelPalette.ts), sin degradados ni transparencias. Se dibuja con un «lápiz»: sobre un Graphics del
// escenario de píxel (pixelStage.ts) o a mano, casilla a casilla, para texturas e iconos.
import type Phaser from 'phaser';
import type { Ramp } from './pixelPalette';

export interface Pen {
  tri(ax: number, ay: number, bx: number, by: number, cx: number, cy: number, c: number, a?: number): void;
  ball(x: number, y: number, rx: number, ry: number, c: number, a?: number): void;
}
/** Punto de una tira: posición y media anchura ahí. */
export type Pt = readonly [x: number, y: number, half: number];
export type P2 = readonly [x: number, y: number];
export const TAU = Math.PI * 2;

/** Pseudoazar estable (0-1): lo mismo entre fotogramas para que nada tiemble sin querer. */
export const rnd = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

/** Lápiz sobre un Graphics de Phaser. */
export class GPen implements Pen {
  private c = -1;
  private a = -1;
  constructor(readonly g: Phaser.GameObjects.Graphics) {}
  private ink(c: number, a: number) {
    if (c === this.c && a === this.a) return;
    this.c = c;
    this.a = a;
    this.g.fillStyle(c, a);
  }
  tri(ax: number, ay: number, bx: number, by: number, cx: number, cy: number, c: number, a = 1) {
    this.ink(c, a);
    this.g.fillTriangle(ax, ay, bx, by, cx, cy);
  }
  ball(x: number, y: number, rx: number, ry: number, c: number, a = 1) {
    if (rx <= 0.4 || ry <= 0.2) return;
    this.ink(c, a);
    fan(x, y, rx, ry, Math.max(7, Math.min(28, Math.round(5 + Math.max(rx, ry) * 0.4))), (ax, ay, bx, by) => this.g.fillTriangle(x, y, ax, ay, bx, by));
  }
}
function fan(x: number, y: number, rx: number, ry: number, n: number, put: (ax: number, ay: number, bx: number, by: number) => void) {
  let px = x + rx;
  let py = y;
  for (let i = 1; i <= n; i++) {
    const t = (i / n) * TAU;
    const qx = x + Math.cos(t) * rx;
    const qy = y + Math.sin(t) * ry;
    put(px, py, qx, qy);
    px = qx;
    py = qy;
  }
}

/** Lápiz a mano: rellena casilla a casilla en un búfer de `w` × `h`, con `k` casillas por unidad y el origen en (ox, oy). */
export class RasterPen implements Pen {
  readonly px: Uint8ClampedArray;
  constructor(readonly w: number, readonly h: number, private k = 1, private ox = 0, private oy = 0) {
    this.px = new Uint8ClampedArray(w * h * 4);
  }
  put(x: number, y: number, c: number, a = 1) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = (y * this.w + x) * 4;
    const b = this.px[i + 3] / 255;
    const o = a + b * (1 - a);
    for (let j = 0; j < 3; j++) this.px[i + j] = (((c >> (16 - j * 8)) & 255) * a + this.px[i + j] * b * (1 - a)) / o;
    this.px[i + 3] = o * 255;
  }
  tri(ax: number, ay: number, bx: number, by: number, cx: number, cy: number, c: number, a = 1) {
    const { k, ox, oy } = this;
    const [x0, y0, x1, y1, x2, y2] = [ax * k + ox, ay * k + oy, bx * k + ox, by * k + oy, cx * k + ox, cy * k + oy];
    const area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
    if (Math.abs(area) < 1e-6) return;
    const s = Math.sign(area);
    for (let y = Math.max(0, Math.floor(Math.min(y0, y1, y2))); y <= Math.min(this.h - 1, Math.ceil(Math.max(y0, y1, y2))); y++) {
      for (let x = Math.max(0, Math.floor(Math.min(x0, x1, x2))); x <= Math.min(this.w - 1, Math.ceil(Math.max(x0, x1, x2))); x++) {
        const px = x + 0.5;
        const py = y + 0.5;
        const e0 = ((x1 - x0) * (py - y0) - (px - x0) * (y1 - y0)) * s;
        const e1 = ((x2 - x1) * (py - y1) - (px - x1) * (y2 - y1)) * s;
        const e2 = ((x0 - x2) * (py - y2) - (px - x2) * (y0 - y2)) * s;
        if (e0 >= 0 && e1 >= 0 && e2 > -1e-9) this.put(x, y, c, a);
      }
    }
  }
  ball(x: number, y: number, rx: number, ry: number, c: number, a = 1) {
    const { k, ox, oy } = this;
    const [cx, cy, a2, b2] = [x * k + ox, y * k + oy, rx * k, ry * k];
    for (let py = Math.max(0, Math.floor(cy - b2)); py <= Math.min(this.h - 1, Math.ceil(cy + b2)); py++) {
      for (let px = Math.max(0, Math.floor(cx - a2)); px <= Math.min(this.w - 1, Math.ceil(cx + a2)); px++) {
        if (((px + 0.5 - cx) / a2) ** 2 + ((py + 0.5 - cy) / b2) ** 2 <= 1) this.put(px, py, c, a);
      }
    }
  }
  /** Contorno de una casilla alrededor de todo lo dibujado, del color que diga `of` según el vecino. */
  outline(of: (c: number) => number) {
    const src = this.px.slice();
    const at = (x: number, y: number) => (x < 0 || y < 0 || x >= this.w || y >= this.h ? 0 : src[(y * this.w + x) * 4 + 3]);
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      if (at(x, y) > 127) continue;
      for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
        if (at(x + dx, y + dy) <= 127) continue;
        const i = ((y + dy) * this.w + x + dx) * 4;
        this.put(x, y, of((src[i] << 16) | (src[i + 1] << 8) | src[i + 2]));
        break;
      }
    }
  }
}

/** Lápiz movido, girado y escalado: lo que se dibuja en unidades sueltas acaba donde toca. */
export class TPen implements Pen {
  private m: readonly [number, number, number, number];
  private n: number;
  constructor(private p: Pen, private x: number, private y: number, rot = 0, sx = 1, sy = sx) {
    this.m = [Math.cos(rot) * sx, Math.sin(rot) * sx, -Math.sin(rot) * sy, Math.cos(rot) * sy];
    this.n = Math.max(Math.abs(sx), Math.abs(sy));
  }
  private X = (u: number, v: number) => this.x + u * this.m[0] + v * this.m[2];
  private Y = (u: number, v: number) => this.y + u * this.m[1] + v * this.m[3];
  tri(ax: number, ay: number, bx: number, by: number, cx: number, cy: number, c: number, a = 1) {
    this.p.tri(this.X(ax, ay), this.Y(ax, ay), this.X(bx, by), this.Y(bx, by), this.X(cx, cy), this.Y(cx, cy), c, a);
  }
  ball(x: number, y: number, rx: number, ry: number, c: number, a = 1) {
    if (Math.abs(rx - ry) < 0.02 && Math.abs(Math.hypot(this.m[0], this.m[1]) - Math.hypot(this.m[2], this.m[3])) < 0.01) return this.p.ball(this.X(x, y), this.Y(x, y), rx * this.n, ry * this.n, c, a);
    const X = this.X(x, y);
    const Y = this.Y(x, y);
    fan(x, y, rx, ry, Math.max(8, Math.min(24, Math.round(6 + Math.max(rx, ry) * this.n * 0.5))), (ax, ay, bx, by) => this.p.tri(X, Y, this.X(ax, ay), this.Y(ax, ay), this.X(bx, by), this.Y(bx, by), c, a));
  }
}

/* ───────────── Piezas ───────────── */

/** Tira que pasa por los puntos con la media anchura de cada uno, de un solo color. */
export function strip(p: Pen, pts: readonly Pt[], c: number, a = 1) {
  const n = pts.length;
  let ox = 0;
  let oy = 0;
  let nx0 = 0;
  let ny0 = 0;
  for (let i = 0; i < n; i++) {
    const [x, y, h] = pts[i];
    const q = pts[Math.min(n - 1, i + 1)];
    const r = pts[Math.max(0, i - 1)];
    const l = Math.hypot(q[0] - r[0], q[1] - r[1]) || 1;
    const nx = (-(q[1] - r[1]) / l) * h;
    const ny = ((q[0] - r[0]) / l) * h;
    if (i) {
      p.tri(ox + nx0, oy + ny0, ox - nx0, oy - ny0, x + nx, y + ny, c, a);
      p.tri(ox - nx0, oy - ny0, x - nx, y - ny, x + nx, y + ny, c, a);
    }
    [ox, oy, nx0, ny0] = [x, y, nx, ny];
  }
}
/** La misma tira más fina (o más gorda) y movida: para las capas de luz. */
export const slim = (pts: readonly Pt[], k: number, dx = 0, dy = 0): Pt[] => pts.map(([x, y, h]) => [x + dx, y + dy, h * k]);

/** Polígono relleno desde un punto de dentro. */
export function poly(p: Pen, pts: readonly P2[], c: number, a = 1, cx = 0, cy = 0) {
  for (let i = 0; i < pts.length; i++) {
    const q = pts[(i + 1) % pts.length];
    p.tri(cx, cy, pts[i][0], pts[i][1], q[0], q[1], c, a);
  }
}

/** Arco o aro (elipse); `taper`: se afina en las puntas. */
export function arc(p: Pen, x: number, y: number, rx: number, ry: number, half: number, c: number, from = 0, to = TAU, taper = false, a = 1) {
  const n = Math.max(5, Math.round((Math.abs(to - from) / TAU) * Math.max(14, Math.min(44, 10 + rx * 0.3))));
  const pts: Pt[] = [];
  // Entero, se pasa un poco por cada punta para que no se le vea la junta
  const lap = !taper && Math.abs(to - from) > TAU - 0.01 ? 1 : 0;
  for (let i = -lap; i <= n + lap; i++) {
    const t = from + ((to - from) * i) / n;
    pts.push([x + Math.cos(t) * rx, y + Math.sin(t) * ry, taper ? half * Math.sin((i / n) * Math.PI) ** 0.7 : half]);
  }
  strip(p, pts, c, a);
}

/** Bola con volumen: sombra, base, luz y brillo hacia (lx, ly). `lo`: tono del borde. */
export function lump(p: Pen, x: number, y: number, r: number, R: Ramp, lx = -0.55, ly = -0.8, lo = 1, ry = r) {
  p.ball(x, y, r, ry, R[lo]);
  p.ball(x + lx * r * 0.13, y + ly * ry * 0.13, r * 0.85, ry * 0.85, R[Math.min(5, lo + 1)]);
  p.ball(x + lx * r * 0.27, y + ly * ry * 0.27, r * 0.6, ry * 0.6, R[Math.min(5, lo + 2)]);
  p.ball(x + lx * r * 0.42, y + ly * ry * 0.42, r * 0.32, ry * 0.32, R[Math.min(5, lo + 3)]);
}

/**
 * Montón de bolas que se funden en un solo cuerpo: primero todas las sombras, luego todas las bases, luego las luces…
 * `h` (0-1) es el calor de cada una: las frías se quedan en los tonos oscuros.
 */
export interface Puff { x: number; y: number; r: number; h: number; /** Semilla de sus bultos, para que no bailen si la lista cambia. */ s?: number }
/** Una bola grande y lisa parece una pompa: a partir de este radio lleva bultos alrededor. */
const BIG_PUFF = 15;
const lumpy = (b: Puff, i: number): Puff[] => {
  if (b.r < BIG_PUFF) return [b];
  const s = b.s ?? i;
  return [b, ...Array.from({ length: 5 }, (_, j) => {
    const a = s * 2.4 + j * 1.257 + rnd(s * 3 + j) * 0.6;
    const q = 0.34 + rnd(s * 5 + j) * 0.2;
    return { x: b.x + Math.cos(a) * b.r * 0.8, y: b.y + Math.sin(a) * b.r * 0.8, r: b.r * q, h: b.h * (0.82 + rnd(s + j * 7) * 0.3) };
  })];
};
/** Cuánto ocupa cada tono, del borde a la luz, según cuántos lleva la bola. */
const TONES: Readonly<Record<number, readonly number[]>> = { 3: [1, 0.76, 0.42], 4: [1, 0.79, 0.55, 0.3], 5: [1, 0.8, 0.58, 0.37, 0.2] };
export function cloud(p: Pen, balls: readonly Puff[], R: Ramp, lx = -0.3, ly = -0.5, lo = 1) {
  const puffs = balls.flatMap(lumpy).map((b) => {
    // Siempre tres tonos como poco, para que no se quede plana: al enfriarse, las grandes tiran un tono hacia lo oscuro
    const n = 3 + Math.max(0, Math.min(2, Math.floor(b.h * 2.9)));
    return { ...b, n, from: b.h < 0.3 && b.r > 9 ? Math.max(0, lo - 1) : lo, top: 0.55 + 0.45 * ((b.h * 2.9) % 1) };
  });
  for (let i = Math.max(0, lo - 1); i <= 5; i++) {
    for (const b of puffs) {
      const t = i - b.from;
      if (t < 0 || t >= b.n) continue;
      const k = TONES[b.n][t] * (t === b.n - 1 ? b.top : 1);
      p.ball(b.x + lx * b.r * (1 - k) * 0.8, b.y + ly * b.r * (1 - k) * 0.8, b.r * k, b.r * k, R[i]);
    }
  }
}

/** Piedra tallada: cada cara del contorno, vista desde `core`, con el tono que le da la luz. */
export function facets(p: Pen, pts: readonly P2[], R: Ramp, lx: number, ly: number, core: P2 = [0, 0], lo = 1, hi = 4) {
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const mx = (a[0] + b[0]) / 2 - core[0];
    const my = (a[1] + b[1]) / 2 - core[1];
    const d = (mx * lx + my * ly) / ((Math.hypot(mx, my) || 1) * (Math.hypot(lx, ly) || 1));
    p.tri(core[0], core[1], a[0], a[1], b[0], b[1], R[Math.round(lo + ((d + 1) / 2) * (hi - lo))]);
  }
}

/** Relámpago entre dos puntos: quiebros rectos y secos. `seed` distinto, forma distinta. */
export function boltLine(x1: number, y1: number, x2: number, y2: number, sway: number, seed: number, half: number, end = 0.35): Pt[] {
  const len = Math.hypot(x2 - x1, y2 - y1) || 1;
  const n = Math.max(3, Math.min(14, Math.round(len / Math.max(10, sway * 1.5))));
  const nx = -(y2 - y1) / len;
  const ny = (x2 - x1) / len;
  return Array.from({ length: n + 1 }, (_, i) => {
    const f = i / n;
    // Alterna de lado: un zigzag, no un garabato
    const o = i === 0 || i === n ? 0 : (i % 2 ? 1 : -1) * sway * (0.45 + rnd(seed + i * 3.1) * 0.75);
    const g = f + (i === 0 || i === n ? 0 : (rnd(seed + i * 7.7) - 0.5) * (0.6 / n));
    return [x1 + (x2 - x1) * g + nx * o, y1 + (y2 - y1) * g + ny * o, half * (1 - f * (1 - end))] as Pt;
  });
}
/** Relámpago de tres capas: borde, cuerpo y alma blanca. */
export function bolt(p: Pen, pts: readonly Pt[], R: Ramp) {
  strip(p, slim(pts, 1.9), R[2]);
  strip(p, slim(pts, 1.25), R[4]);
  strip(p, slim(pts, 0.6), 0xffffff);
}
/** Relámpago con ramas. */
export function thunder(p: Pen, x1: number, y1: number, x2: number, y2: number, half: number, R: Ramp, seed: number, branches = 3) {
  const len = Math.hypot(x2 - x1, y2 - y1);
  const main = boltLine(x1, y1, x2, y2, Math.min(30, len * 0.09 + 5), seed, half, 0.7);
  const dir = Math.atan2(y2 - y1, x2 - x1);
  const all: Pt[][] = [main];
  for (let b = 0; b < branches; b++) {
    const q = main[Math.max(1, Math.floor((main.length - 1) * (0.2 + ((b + rnd(seed + b)) / branches) * 0.65)))];
    const a = dir + (b % 2 ? 1 : -1) * (0.5 + rnd(seed + b * 5) * 0.6);
    const l = len * (0.16 + rnd(seed + b * 3) * 0.16);
    all.push(boltLine(q[0], q[1], q[0] + Math.cos(a) * l, q[1] + Math.sin(a) * l, l * 0.16 + 3, seed + b * 9 + 1, half * 0.5, 0.1));
  }
  // Todas las capas de abajo antes que las de arriba: las ramas salen del tronco sin costuras
  for (const [k, c] of [[1.9, R[2]], [1.25, R[4]], [0.6, 0xffffff]] as const) for (const s of all) strip(p, slim(s, k), c);
}

/** Destello en cruz con puntas afiladas. */
export function glint(p: Pen, x: number, y: number, r: number, c = 0xffffff, rot = 0, thin = 0.2) {
  for (let i = 0; i < 2; i++) {
    const a = rot + (i * Math.PI) / 2;
    const [ux, uy] = [Math.cos(a), Math.sin(a)];
    const w = r * thin;
    p.tri(x + ux * r, y + uy * r, x - uy * w, y + ux * w, x + uy * w, y - ux * w, c);
    p.tri(x - ux * r, y - uy * r, x - uy * w, y + ux * w, x + uy * w, y - ux * w, c);
  }
}
