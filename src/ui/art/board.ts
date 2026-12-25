// Lienzo para pintar píxel a píxel las texturas que se repiten. Cuadrado casa por los cuatro lados (suelos y paisajes de
// fuera); apaisado, solo a lo ancho y con huecos (capas del fondo de los menús). Sin Phaser: se prueba con node --test.
import { mulberry32 } from '../../level/floorGen.ts';
import { mixColor } from './tint.ts';

export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
/** Trama 4 × 4 para pasar de un tono a otro. */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

export interface Spot { x: number; y: number; v: number; w: number; i: number }

/** Un dibujo acabado: medidas y píxeles. */
export interface Painted { w: number; h: number; px: Uint32Array }
/** Hueco. El byte de arriba de cada píxel es lo transparente que es (0: opaco), así que un color normal va tal cual. */
export const CLEAR = 0xff000000;
/** Color a medio transparentar, para sombras y luces sobre lo que haya debajo. */
export const veil = (c: number, a: number) => ((Math.round((1 - a) * 255) << 24) | c) >>> 0;

export class Board {
  readonly s: number;
  readonly h: number;
  readonly px: Uint32Array;
  /** Con `flat` no da la vuelta en vertical (lienzos apaisados, o para pintar por orden de profundidad, ver `stack`). */
  private flat: boolean;
  /** `lone`: dibujo suelto (una roca, una mata…): empieza vacío y lo que se sale por un lado no entra por el otro. */
  private lone: boolean;
  constructor(s: number, h = s, lone = false) {
    this.s = s;
    this.h = h;
    this.lone = lone;
    this.flat = lone || h !== s;
    this.px = new Uint32Array(s * h);
    if (this.flat) this.px.fill(CLEAR);
  }
  wrap(v: number) {
    return ((Math.floor(v) % this.s) + this.s) % this.s;
  }
  set(x: number, y: number, c: number, a = 1) {
    const yy = Math.floor(y);
    if (this.flat && (yy < 0 || yy >= this.h)) return;
    if (this.lone && (x < 0 || x >= this.s)) return;
    const i = (this.flat ? yy : this.wrap(yy)) * this.s + this.wrap(x);
    if (a >= 1) {
      this.px[i] = c;
      return;
    }
    // Encima de un hueco (o de algo a medio transparentar) queda la mezcla de los dos
    const under = 1 - (this.px[i] >>> 24) / 255;
    const over = a + under * (1 - a);
    this.px[i] = under >= 1 ? mixColor(this.px[i], c, a) : veil(mixColor(this.px[i], c, a / over), over);
  }
  rect(x: number, y: number, w: number, h: number, c: number, a = 1) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c, a);
  }
  oval(cx: number, cy: number, rx: number, ry: number, c: number, a = 1) {
    for (let y = Math.floor(-ry); y <= ry; y++) for (let x = Math.floor(-rx); x <= rx; x++) if (((x + 0.5) / rx) ** 2 + ((y + 0.5) / ry) ** 2 <= 1) this.set(cx + x, cy + y, c, a);
  }
  /** Pinta cada píxel del fondo según su sitio. */
  each(f: (x: number, y: number) => number) {
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.s; x++) this.px[y * this.s + x] = f(x, y);
  }
  /** ¿Está pintado? (fuera del lienzo, no) */
  has(x: number, y: number) {
    return x >= 0 && y >= 0 && x < this.s && y < this.h && this.px[y * this.s + x] >>> 24 < 128;
  }
  /** Contorno de un píxel por fuera de todo lo pintado. */
  outline(c: number) {
    const list: number[] = [];
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.s; x++) if (!this.has(x, y) && (this.has(x - 1, y) || this.has(x + 1, y) || this.has(x, y - 1) || this.has(x, y + 1))) list.push(y * this.s + x);
    for (const i of list) this.px[i] = c;
  }
  /** Dibujo a mano: una letra por píxel; las que no están en la paleta se quedan como estaban. */
  stamp(x: number, y: number, rows: readonly string[], pal: Record<string, number>) {
    rows.forEach((row, j) => [...row].forEach((ch, i) => ch in pal && this.set(x + i, y + j, pal[ch])));
  }
  /** De atrás a delante y sin costura: cada cosa se pinta también una vuelta más arriba y más abajo. */
  stack<T extends { y: number }>(list: readonly T[], draw: (o: T, y: number) => void) {
    this.flat = true;
    list.flatMap((o) => [-this.s, 0, this.s].map((d) => ({ o, y: o.y + d }))).sort((a, b) => a.y - b.y).forEach(({ o, y }) => draw(o, y));
    this.flat = false;
  }
  /** Azar fijo de un píxel (igual a los dos lados de la costura). */
  speck(x: number, y: number, seed: number) {
    let h = Math.imul(this.wrap(x) + 1, 374761393) + Math.imul(this.wrap(y) + 1, 668265263) + Math.imul(seed + 7, 1440662683);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  /** Ruido suave de `nx` × `ny` manchas, de 0 a 1, que casa en los bordes. */
  noise(seed: number, nx: number, ny = nx) {
    const r = mulberry32(seed);
    const v = Array.from({ length: nx * ny }, () => r());
    const ease = (t: number) => t * t * (3 - 2 * t);
    return (x: number, y: number) => {
      const u = (this.wrap(x) / this.s) * nx;
      const w = (this.wrap(y) / this.s) * ny;
      const i = Math.floor(u);
      const j = Math.floor(w);
      const at = (a: number, b: number) => v[(b % ny) * nx + (a % nx)];
      const fx = ease(u - i);
      const top = at(i, j) * (1 - fx) + at(i + 1, j) * fx;
      const low = at(i, j + 1) * (1 - fx) + at(i + 1, j + 1) * fx;
      return top + (low - top) * ease(w - j);
    };
  }
  /** Valor de la trama en un píxel, de 0 a 1. */
  dither(x: number, y: number) {
    return (BAYER[(this.wrap(y) & 3) * 4 + (this.wrap(x) & 3)] + 0.5) / 16;
  }
  /** Tono que toca: bandas limpias y tramadas solo en el filo entre una y otra. */
  step(v: number, x: number, y: number, max: number, soft = 0.34) {
    return clamp(Math.floor(v + (this.dither(x, y) - 0.5) * soft), 0, max);
  }
  /** Puntos repartidos al tresbolillo con algo de desorden. */
  scatter(cols: number, rows: number, jitter: number, seed: number): Spot[] {
    const r = mulberry32(seed);
    const dx = this.s / cols;
    const dy = this.s / rows;
    return Array.from({ length: cols * rows }, (_, i) => {
      const row = Math.floor(i / cols);
      return { x: (i % cols) * dx + (row % 2) * (dx / 2) + (r() - 0.5) * jitter, y: row * dy + (r() - 0.5) * jitter * 0.7, v: r(), w: r(), i };
    });
  }
  /**
   * Losas irregulares que casan en los bordes: de cada píxel, de qué losa es (`id`), lo que le falta hasta la junta
   * (`gap`) y dónde queda respecto a su centro. `flat`: cuánto más anchas que altas.
   */
  cells(cols: number, rows: number, jitter: number, seed: number, flat = 1) {
    const r = mulberry32(seed);
    const [cw, ch] = [this.s / cols, this.h / rows];
    const pts = Array.from({ length: cols * rows }, (_, i) => ({ x: ((i % cols) + 0.5 + (r() - 0.5) * jitter) * cw, y: (Math.floor(i / cols) + 0.5 + (r() - 0.5) * jitter) * ch, v: r() }));
    return (x: number, y: number) => {
      const [i, j] = [Math.floor(x / cw), Math.floor(y / ch)];
      const best = { id: 0, v: 0, gap: 0, dx: 0, dy: 0 };
      let [a, b] = [Infinity, Infinity];
      for (let q = -2; q <= 2; q++) for (let p = -2; p <= 2; p++) {
        const [u, w] = [((i + p) % cols + cols) % cols, ((j + q) % rows + rows) % rows];
        const c = pts[w * cols + u];
        const dx = x + 0.5 - c.x - (i + p - u) * cw;
        const dy = y + 0.5 - c.y - (j + q - w) * ch;
        const d = dx * dx + dy * dy * flat * flat;
        if (d < a) {
          b = a;
          a = d;
          [best.id, best.v, best.dx, best.dy] = [w * cols + u, c.v, dx, dy];
        } else if (d < b) b = d;
      }
      best.gap = (Math.sqrt(b) - Math.sqrt(a)) / 2;
      return best;
    };
  }
}
