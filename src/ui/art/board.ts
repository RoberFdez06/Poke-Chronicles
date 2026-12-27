// Lienzo para pintar píxel a píxel las texturas que se repiten. Cuadrado casa por los cuatro lados (suelos y paisajes de
// fuera); apaisado, solo a lo ancho y con huecos (capas del fondo de los menús). Sin Phaser: se prueba con node --test.
import { mulberry32 } from '../../level/floorGen.ts';
import { mixColor } from './tint.ts';

export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
/** Trama 4 × 4 para pasar de un tono a otro. */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);

/** Math.hypot de dos, con sus mismas cuentas (da el mismo número hasta el último bit) y sin lo que cuesta llamarlo. */
export function hyp(a: number, b: number): number {
  const x = Math.abs(a);
  const y = Math.abs(b);
  const m = x > y ? x : y;
  if (m === 0) return 0;
  const p = x / m;
  const q = y / m;
  return Math.sqrt(p * p + q * q) * m;
}
/** Lo mismo con tres (arrastra lo que se pierde al redondear, como hace Math.hypot). */
export function hyp3(a: number, b: number, c: number): number {
  const m = Math.max(Math.abs(a), Math.abs(b), Math.abs(c));
  if (m === 0) return 0;
  const p = Math.abs(a) / m;
  const q = Math.abs(b) / m;
  const r = Math.abs(c) / m;
  const two = p * p + q * q;
  return Math.sqrt(two + (r * r - (two - p * p - q * q))) * m;
}
/** Guarda lo que da `f` en las casillas enteras de un rectángulo: para mirar a los vecinos sin repetir la cuenta. */
export function remember(f: (x: number, y: number) => number, x0: number, y0: number, w: number, h: number): (x: number, y: number) => number {
  const known = new Float64Array(w * h).fill(NaN);
  return (x, y) => {
    const i = x - x0;
    const j = y - y0;
    if (!(i >= 0 && j >= 0 && i < w && j < h) || i % 1 || j % 1) return f(x, y);
    const at = j * w + i;
    const v = known[at];
    return v === v ? v : (known[at] = f(x, y));
  };
}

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
  /** Dónde cae el (0, 0) de lo que se pinta: con margen (tdGround.ts), corrido hacia dentro. */
  protected ox = 0;
  protected oy = 0;
  constructor(s: number, h = s, lone = false) {
    this.s = s;
    this.h = h;
    this.lone = lone;
    this.flat = lone || h !== s;
    this.px = new Uint32Array(s * h);
    if (this.flat) this.px.fill(CLEAR);
  }
  wrap(v: number) {
    const f = Math.floor(v);
    return f >= 0 && f < this.s ? f : ((f % this.s) + this.s) % this.s;
  }
  /** Fila del lienzo en la que cae `y`; -1, ninguna. */
  private row(y: number) {
    const f = Math.floor(y + this.oy);
    return this.flat ? (f < 0 || f >= this.h ? -1 : f) : this.wrap(f);
  }
  /** ¿Asoma por el lienzo algo de lo que hay entre esas esquinas? Para no calcular lo que no se va a ver. */
  sees(x0: number, y0: number, x1: number, y1: number) {
    return (!this.flat || (y1 + this.oy >= -1 && y0 + this.oy <= this.h)) && (!this.lone || (x1 + this.ox >= -1 && x0 + this.ox <= this.s));
  }
  /** Qué filas de un dibujo centrado en `cy` caen en el lienzo, de -`r` a `r`. */
  rows(cy: number, r: number): [number, number] {
    return this.flat ? [Math.max(-r, Math.floor(-cy - this.oy) - 1), Math.min(r, Math.ceil(this.h - cy - this.oy) + 1)] : [-r, r];
  }
  /** Encima de un hueco (o de algo a medio transparentar) queda la mezcla de los dos. */
  private blend(i: number, c: number, a: number) {
    const was = this.px[i];
    if (was >>> 24 === 255 && a > 0) this.px[i] = veil(c & 0xffffff, a);
    else if (was >>> 24 === 0) this.px[i] = mixColor(was, c, a);
    else {
      const under = 1 - (was >>> 24) / 255;
      const over = a + under * (1 - a);
      this.px[i] = under >= 1 ? mixColor(was, c, a) : veil(mixColor(was, c, a / over), over);
    }
  }
  set(x: number, y: number, c: number, a = 1) {
    const j = this.row(y);
    const xx = x + this.ox;
    if (j === -1 || (this.lone && (xx < 0 || xx >= this.s))) return;
    const i = j * this.s + this.wrap(xx);
    if (a >= 1) this.px[i] = c;
    else this.blend(i, c, a);
  }
  rect(x: number, y: number, w: number, h: number, c: number, a = 1) {
    const { s, px, lone } = this;
    for (let j = 0; j < h; j++) {
      const row = this.row(y + j) * s;
      if (row < 0) continue;
      for (let i = 0; i < w; i++) {
        const xx = x + i + this.ox;
        if (lone && (xx < 0 || xx >= s)) continue;
        const at = row + this.wrap(xx);
        if (a >= 1) px[at] = c;
        else this.blend(at, c, a);
      }
    }
  }
  oval(cx: number, cy: number, rx: number, ry: number, c: number, a = 1) {
    const x0 = Math.floor(-rx);
    for (let y = Math.floor(-ry); y <= ry; y++) {
      if (this.row(cy + y) === -1) continue;
      const v = (y + 0.5) / ry;
      const vv = v * v;
      for (let x = x0; x <= rx; x++) {
        const u = (x + 0.5) / rx;
        if (u * u + vv <= 1) this.set(cx + x, cy + y, c, a);
      }
    }
  }
  /** Pinta cada píxel del fondo según su sitio. */
  each(f: (x: number, y: number) => number) {
    for (let y = 0, i = 0; y < this.h; y++) for (let x = 0; x < this.s; x++) this.px[i++] = f(x, y);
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
    for (let j = 0; j < rows.length; j++) {
      const row = rows[j];
      for (let i = 0; i < row.length; i++) {
        const c = pal[row[i]];
        if (c !== undefined) this.set(x + i, y + j, c);
      }
    }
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
    const { s } = this;
    const v = Float64Array.from({ length: nx * ny }, () => r());
    const ease = (t: number) => t * t * (3 - 2 * t);
    // De cada columna y cada fila, entre qué dos manchas cae y cuánto tira a la segunda
    const [i0, i1, fx] = [new Int32Array(s), new Int32Array(s), new Float64Array(s)];
    const [j0, j1, fy] = [new Int32Array(s), new Int32Array(s), new Float64Array(s)];
    for (let k = 0; k < s; k++) {
      const [u, w] = [(k / s) * nx, (k / s) * ny];
      const [i, j] = [Math.floor(u), Math.floor(w)];
      [i0[k], i1[k], fx[k]] = [i % nx, (i + 1) % nx, ease(u - i)];
      [j0[k], j1[k], fy[k]] = [(j % ny) * nx, ((j + 1) % ny) * nx, ease(w - j)];
    }
    return (x: number, y: number) => {
      const p = this.wrap(x);
      const q = this.wrap(y);
      const a = i0[p];
      const b = i1[p];
      const f = fx[p];
      const top = v[j0[q] + a] * (1 - f) + v[j0[q] + b] * f;
      const low = v[j1[q] + a] * (1 - f) + v[j1[q] + b] * f;
      return top + (low - top) * fy[q];
    };
  }
  /** Valor de la trama en un píxel, de 0 a 1. */
  dither(x: number, y: number) {
    return BAYER[(this.wrap(y) & 3) * 4 + (this.wrap(x) & 3)];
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
    // Las 25 losas que se miran desde cada hueco, con lo que hay que correrlas al dar la vuelta
    const sets = new Map<number, { id: Int32Array; x: Float64Array; y: Float64Array; ox: Float64Array; oy: Float64Array }>();
    const around = (i: number, j: number) => {
      const o = { id: new Int32Array(25), x: new Float64Array(25), y: new Float64Array(25), ox: new Float64Array(25), oy: new Float64Array(25) };
      for (let q = -2, k = 0; q <= 2; q++) for (let p = -2; p <= 2; p++, k++) {
        const [u, w] = [((i + p) % cols + cols) % cols, ((j + q) % rows + rows) % rows];
        o.id[k] = w * cols + u;
        [o.x[k], o.y[k]] = [pts[o.id[k]].x, pts[o.id[k]].y];
        [o.ox[k], o.oy[k]] = [(i + p - u) * cw, (j + q - w) * ch];
      }
      return o;
    };
    return (x: number, y: number) => {
      const i = Math.floor(x / cw);
      const j = Math.floor(y / ch);
      const key = (j + 4096) * 65536 + i;
      let o = sets.get(key);
      if (!o) sets.set(key, (o = around(i, j)));
      const best = { id: 0, v: 0, gap: 0, dx: 0, dy: 0 };
      let a = Infinity;
      let b = Infinity;
      let k0 = 0;
      for (let k = 0; k < 25; k++) {
        const dx = x + 0.5 - o.x[k] - o.ox[k];
        const dy = y + 0.5 - o.y[k] - o.oy[k];
        const d = dx * dx + dy * dy * flat * flat;
        if (d < a) {
          b = a;
          a = d;
          k0 = k;
          best.dx = dx;
          best.dy = dy;
        } else if (d < b) b = d;
      }
      best.id = o.id[k0];
      best.v = pts[best.id].v;
      best.gap = (Math.sqrt(b) - Math.sqrt(a)) / 2;
      return best;
    };
  }
}
