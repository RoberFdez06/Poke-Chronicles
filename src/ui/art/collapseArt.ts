// El derrumbe de la fase 2, píxel a píxel (sin Phaser): las losas en que se parte el suelo (el recorte, sus cantos y su
// grosor de roca) y la pared del pozo. Quién cae y cuándo, en level/collapse.ts; cómo se mueve, en collapse.ts.
import type { CollapsePlan } from '../../level/collapse';
import { Board, CLEAR, type Painted, veil } from './board';
import { rnd } from './cel';
import { mixColor } from './tint';

/** Grosor de las losas, en px del dibujo. */
export const SLAB_DEEP = 13;
/** Hueco entre las piezas de la hoja. */
const GAP = 1;
const DARK = 0x07060d;

export interface SlabSheet {
  w: number;
  h: number;
  /** Sitio de cada losa en la hoja (la caja de la losa, sin contar el grosor que cuelga debajo). */
  at: { x: number; y: number }[];
  /** Opaco donde NO hay losa: se borra del trozo de suelo copiado. */
  cut: Painted;
  /** Los cantos: la junta encendida, el filo con luz y grietas finas por encima. */
  edge: Painted;
  /** El grosor de roca que asoma por debajo cuando la losa de al lado ya no está. */
  skirt: Painted;
}

/** Reparte las cajas en filas dentro de una hoja de `w` px de ancho. */
function pack(plan: CollapsePlan, w: number) {
  const at = plan.slabs.map(() => ({ x: 0, y: 0 }));
  let [x, y, row] = [GAP, GAP, 0];
  const order = plan.slabs.map((_, i) => i).sort((a, b) => plan.slabs[b].h - plan.slabs[a].h);
  for (const i of order) {
    const s = plan.slabs[i];
    if (x + s.w + GAP > w) [x, y, row] = [GAP, y + row + GAP, 0];
    at[i] = { x, y };
    x += s.w + GAP;
    row = Math.max(row, s.h + SLAB_DEEP);
  }
  return { at, h: y + row + GAP };
}

/** `rock`: color de la piedra del suelo que se rompe; `glow`: la luz que sube de la arena de abajo. */
export function slabSheet(plan: CollapsePlan, rock: number, glow: number): SlabSheet {
  const { w: W, h: H, cell, slabs } = plan;
  const w = Math.min(2048, Math.max(1024, W + 2 * GAP));
  const { at, h } = pack(plan, w);
  const cut = new Uint32Array(w * h).fill(0xffffff);
  const edge = new Uint32Array(w * h).fill(CLEAR);
  const skirt = new Uint32Array(w * h).fill(CLEAR);
  // Estratos de la roca, de arriba (con luz) a abajo (casi negro, con el reflejo de lo que hay al fondo)
  const strata = [mixColor(rock, 0xffffff, 0.34), rock, rock, mixColor(rock, DARK, 0.2), mixColor(rock, DARK, 0.34), mixColor(rock, DARK, 0.3), mixColor(rock, DARK, 0.5), mixColor(rock, DARK, 0.62), mixColor(rock, DARK, 0.58), mixColor(rock, DARK, 0.74)];
  const ember = mixColor(mixColor(rock, DARK, 0.6), glow, 0.42);
  const core = mixColor(glow, 0xffffff, 0.45);
  const own = (x: number, y: number, i: number) => x >= 0 && y >= 0 && x < W && y < H && cell[y * W + x] === i;
  slabs.forEach((s, i) => {
    const o = at[i];
    for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) {
      const [px, py] = [s.x + x, s.y + y];
      if (cell[py * W + px] !== i) continue;
      const to = (o.y + y) * w + o.x + x;
      cut[to] = CLEAR;
      const [l, r, u, d] = [own(px - 1, py, i), own(px + 1, py, i), own(px, py - 1, i), own(px, py + 1, i)];
      // Los bordes de la sala no llevan junta: ahí está la pared
      const rim = (!l && px > 0) || (!r && px < W - 1) || (!u && py > 0) || (!d && py < H - 1);
      if (rim) edge[to] = rnd(px * 3.1 + py * 7.7) < 0.24 ? core : glow;
      else if (!own(px - 2, py, i) || !own(px + 2, py, i) || !own(px, py - 2, i) || !own(px, py + 2, i)) {
        if (px > 1 && py > 1 && px < W - 2 && py < H - 2) edge[to] = veil(DARK, 0.9);
      } else if (!own(px - 3, py, i) || !own(px, py - 3, i)) edge[to] = veil(0xffffff, rnd(px * 1.3 + py * 2.9) < 0.75 ? 0.42 : 0.2);
      else if (!own(px + 3, py, i) || !own(px, py + 3, i)) edge[to] = veil(DARK, 0.4);
      // Lo que cuelga por debajo del canto
      if (!d) {
        const deep = SLAB_DEEP - 3 + Math.round(rnd(Math.floor(px / 3) * 5.7 + i) * 3);
        for (let k = 1; k <= deep; k++) {
          const row = strata[Math.min(strata.length - 1, Math.floor(((k - 1) / deep) * strata.length))];
          const nick = rnd(px * 0.77 + k * 13.1 + i * 3) < 0.1;
          skirt[to + k * w] = k >= deep - 1 ? ember : nick ? mixColor(row, DARK, 0.35) : row;
        }
      }
    }
    // Grietas finas que cruzan la losa desde el centro
    for (let n = 0; n < 3; n++) {
      let a = rnd(i * 9.3 + n * 4.1) * 6.283;
      let [fx, fy] = [s.cx, s.cy];
      const len = Math.max(s.w, s.h) * (0.35 + rnd(i + n * 2.3) * 0.3);
      for (let k = 0; k < len; k++) {
        a += (rnd(i * 3.7 + n * 17 + k * 1.9) - 0.5) * 1.1;
        fx += Math.cos(a);
        fy += Math.sin(a) * 0.8;
        const [ix, iy] = [Math.round(fx), Math.round(fy)];
        if (!own(ix, iy, i)) break;
        const to = (o.y + iy - s.y) * w + o.x + ix - s.x;
        if (edge[to] === CLEAR) edge[to] = veil(DARK, 0.62);
        if (own(ix, iy + 1, i) && edge[to + w] === CLEAR) edge[to + w] = veil(0xffffff, 0.16);
      }
    }
  });
  const sheet = (px: Uint32Array): Painted => ({ w, h, px });
  return { w, h, at, cut: sheet(cut), edge: sheet(edge), skirt: sheet(skirt) };
}

/** Alto de la pared del pozo, en px del dibujo. */
export const PIT_H = 64;
/** Pared del pozo bajo el borde de arriba: estratos de roca que se pierden en lo oscuro. Se repite a lo ancho. */
export function pitWallPixels(rock: number, glow: number): Painted {
  const W = 128;
  const b = new Board(W, PIT_H);
  for (let y = 0; y < PIT_H; y++) for (let x = 0; x < W; x++) {
    const wave = Math.round(2 * Math.sin((x / W) * 6.283 * 2) + 1.5 * Math.sin((x / W) * 6.283 * 5 + 1));
    const band = Math.floor((y + wave) / 7);
    const line = (((y + wave) % 7) + 7) % 7;
    const k = y / PIT_H;
    let c = mixColor(rock, DARK, 0.18 + k * 0.55 + (band % 2 ? 0.1 : 0));
    if (line === 0) c = mixColor(c, 0xffffff, 0.16 * (1 - k));
    if (line === 6) c = mixColor(c, DARK, 0.4);
    if (rnd(Math.floor(x / 9) * 3.3 + band * 7.1) < 0.35 && x % 9 === 0) c = mixColor(c, DARK, 0.45);
    if (y < 2) c = mixColor(rock, 0xffffff, 0.2);
    // El resplandor del fondo lame la parte de abajo
    c = mixColor(c, glow, Math.max(0, k - 0.45) * 0.4);
    b.px[y * W + x] = veil(c, k < 0.55 ? 1 : Math.max(0, Math.floor((1 - (k - 0.55) / 0.45) * 5) / 5));
  }
  return { w: W, h: PIT_H, px: b.px };
}

/** Columna de luz que sale por un hueco: ancha y suave por fuera, blanca por dentro, y se deshace hacia arriba. */
export const RAY = [30, 150] as const;
export function lightRayPixels(): Painted {
  const [w, h] = RAY;
  const b = new Board(w, h, true);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const up = 1 - y / h;
    const d = Math.abs(x + 0.5 - w / 2) / ((w / 2) * (0.62 + 0.38 * up));
    if (d >= 1) continue;
    const a = (d < 0.22 ? 0.85 : d < 0.5 ? 0.5 : 0.24) * Math.min(1, (1 - up) * 1.7);
    // Se apaga en escalones tramados, no en degradado
    const st = Math.floor(a * 6 + ((x + y) % 2 ? 0.25 : 0.75)) / 6;
    if (st > 0) b.set(x, y, 0xffffff, Math.min(0.95, st));
  }
  return { w, h, px: b.px };
}
