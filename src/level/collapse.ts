// El derrumbe de la sala del jefe (fase 2): en qué losas se parte el suelo, cuándo se agrieta cada una y cuándo cae. Las
// grietas salen del jefe hacia fuera; las losas caen de fuera hacia dentro y las que pisa alguien, las últimas. Lógica
// pura, sin Phaser: lo dibujan collapseArt.ts y collapse.ts.
import type { FallTheme } from './arenaPhase.ts';
import { mulberry32 } from './floorGen.ts';

export interface Slab {
  /** Caja que la encierra (px del dibujo) y su centro. */
  x: number;
  y: number;
  w: number;
  h: number;
  cx: number;
  cy: number;
  /** Cuándo le llega la grieta y cuándo se suelta, de 0 a 1 de lo que dura el temblor. */
  crack: number;
  drop: number;
  /** La pisa alguien: cae al final, con él encima. */
  held: boolean;
}

export interface CollapsePlan {
  w: number;
  h: number;
  /** Losa de cada píxel. */
  cell: Uint8Array;
  slabs: Slab[];
}

/** Losas como mucho, sea la sala como sea de grande. */
export const MAX_SLABS = 70;
/** La primera losa se suelta aquí y la última (sin nadie encima) aquí. */
export const DROP_FROM = 0.3;
export const DROP_TO = 0.84;
/** Las losas con alguien encima, y ellos detrás. */
export const DROP_HELD = 0.9;
const CRACK_FROM = 0.05;
const CRACK_TO = 0.27;

/**
 * Parte un suelo de `w`×`h` px. `feet`: dónde pisa cada uno (el primero es el jefe, de donde salen las grietas).
 */
export function collapsePlan(w: number, h: number, feet: readonly (readonly [number, number])[], seed: number, max = MAX_SLABS): CollapsePlan {
  const rng = mulberry32(seed >>> 0);
  const side = Math.max(56, Math.sqrt((w * h) / max));
  let cols = Math.max(2, Math.floor(w / side));
  const rows = Math.max(2, Math.floor(h / side));
  while (cols * rows > max) cols--;
  const [cw, ch] = [w / cols, h / rows];
  // Un punto por casilla, movido al azar y con las filas al tresbolillo: losas desiguales pero ninguna enana
  const pts = Array.from({ length: cols * rows }, (_, i) => {
    const [c, r] = [i % cols, Math.floor(i / cols)];
    return [(c + 0.5 + (r % 2 ? 0.2 : -0.2) + (rng() - 0.5) * 0.52) * cw, (r + 0.5 + (rng() - 0.5) * 0.6) * ch] as const;
  });
  // Ruido suave para que los bordes salgan dentados, como roca partida
  const N = 9;
  const nw = Math.ceil(w / N) + 2;
  const noise = Array.from({ length: nw * (Math.ceil(h / N) + 2) * 2 }, () => rng() * 11 - 5.5);
  const bend = (x: number, y: number, k: number) => {
    const [gx, gy] = [x / N, y / N];
    const [ix, iy] = [gx | 0, gy | 0];
    const [fx, fy] = [gx - ix, gy - iy];
    const at = (a: number, b: number) => noise[((iy + b) * nw + ix + a) * 2 + k];
    return (at(0, 0) * (1 - fx) + at(1, 0) * fx) * (1 - fy) + (at(0, 1) * (1 - fx) + at(1, 1) * fx) * fy;
  };
  const cell = new Uint8Array(w * h);
  const box = pts.map(() => [w, h, -1, -1]);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const px = x + bend(x, y, 0);
    const py = y + bend(x, y, 1);
    const c0 = Math.min(cols - 1, Math.max(0, Math.floor(px / cw)));
    const r0 = Math.min(rows - 1, Math.max(0, Math.floor(py / ch)));
    let best = 0;
    let bd = Infinity;
    for (let r = Math.max(0, r0 - 1); r <= Math.min(rows - 1, r0 + 1); r++) for (let c = Math.max(0, c0 - 1); c <= Math.min(cols - 1, c0 + 1); c++) {
      const i = r * cols + c;
      const d = (pts[i][0] - px) ** 2 + (pts[i][1] - py) ** 2;
      if (d < bd) [bd, best] = [d, i];
    }
    cell[y * w + x] = best;
    const b = box[best];
    if (x < b[0]) b[0] = x;
    if (y < b[1]) b[1] = y;
    if (x > b[2]) b[2] = x;
    if (y > b[3]) b[3] = y;
  }
  const spots = feet.map(([x, y]) => [Math.min(w - 1, Math.max(0, Math.round(x))), Math.min(h - 1, Math.max(0, Math.round(y)))] as const);
  const under = new Set(spots.map(([x, y]) => cell[y * w + x]));
  const [bx, by] = spots[0] ?? [w / 2, h / 2];
  // Lo lejos que queda cada losa de quien pisa más cerca (para el orden de caída) y del jefe (para las grietas)
  const near = pts.map(([x, y]) => Math.min(...(spots.length ? spots : [[w / 2, h / 2] as const]).map(([fx, fy]) => Math.hypot(x - fx, y - fy))) + rng() * side * 0.9);
  const order = pts.map((_, i) => i).filter((i) => !under.has(i)).sort((a, b) => near[b] - near[a]);
  const turn = new Map(order.map((i, n) => [i, n / Math.max(1, order.length - 1)]));
  const far = Math.max(...pts.map(([x, y]) => Math.hypot(x - bx, y - by)), 1);
  const slabs = pts.map(([x, y], i): Slab => {
    const [x0, y0, x1, y1] = box[i];
    // Empiezan sueltas de una en una y acaban cayendo a montones
    const t = turn.get(i);
    return {
      x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1, cx: Math.round(x), cy: Math.round(y),
      crack: CRACK_FROM + (CRACK_TO - CRACK_FROM) * (Math.hypot(x - bx, y - by) / far),
      drop: t === undefined ? DROP_HELD : DROP_FROM + (DROP_TO - DROP_FROM) * t ** 0.72,
      held: t === undefined,
    };
  });
  return { w, h, cell, slabs };
}

/** Cómo se va cada losa: cae, flota hacia arriba, gira tragada por el jefe o cae, vuelve atrás en el tiempo y cae. */
export type SlabMove = 'cae' | 'flota' | 'gira' | 'vuelve';
/** Lo que sale por los huecos: chorros, rayos, columnas de luz, púas de hielo o cascotes. */
export type HoleBurst = 'chorro' | 'rayo' | 'luz' | 'hielo' | 'cascotes';

/** Cómo se rompe el suelo según la arena a la que se cae; `matter`: tipo del que son los trozos, chorros y rayos. */
export const COLLAPSE_STYLE: Readonly<Record<FallTheme, { move: SlabMove; burst: HoleBurst; matter: string }>> = {
  lava: { move: 'cae', burst: 'chorro', matter: 'fire' },
  magma: { move: 'cae', burst: 'chorro', matter: 'fire' },
  inundada: { move: 'cae', burst: 'chorro', matter: 'water' },
  mar: { move: 'cae', burst: 'chorro', matter: 'water' },
  hielo: { move: 'cae', burst: 'hielo', matter: 'ice' },
  raices: { move: 'cae', burst: 'cascotes', matter: 'grass' },
  ruinas: { move: 'cae', burst: 'cascotes', matter: 'rock' },
  tiempo: { move: 'vuelve', burst: 'luz', matter: 'steel' },
  espacio: { move: 'flota', burst: 'luz', matter: 'dragon' },
  distorsion: { move: 'gira', burst: 'cascotes', matter: 'ghost' },
  cielo: { move: 'flota', burst: 'rayo', matter: 'grass' },
  creacion: { move: 'flota', burst: 'luz', matter: 'normal' },
  arcoiris: { move: 'cae', burst: 'luz', matter: 'fire' },
  tormenta: { move: 'cae', burst: 'rayo', matter: 'electric' },
  psique: { move: 'flota', burst: 'cascotes', matter: 'psychic' },
};

/** Cómo se ve una losa suelta: desplazada, encogida, girada, aplastada (`flip`, al darse la vuelta), a oscuras y borrándose. */
export interface SlabPose { dx: number; dy: number; scale: number; angle: number; flip: number; dark: number; alpha: number }

const smooth = (k: number) => k * k * (3 - 2 * k);

/**
 * Pose de una losa cuando lleva `k` (0-1) de su caída. `lean` (-1 a 1) es hacia dónde se inclina; `toX`/`toY`, lo que hay
 * hasta el jefe.
 */
export function slabPose(move: SlabMove, k: number, lean: number, toX: number, toY: number): SlabPose {
  const t = Math.min(1, Math.max(0, k));
  if (move === 'flota') {
    const u = smooth(t);
    return { dx: lean * 14 * u, dy: -92 * u, scale: 1 - 0.5 * t * t, angle: lean * 24 * u, flip: 1, dark: 0, alpha: t < 0.6 ? 1 : 1 - (t - 0.6) / 0.4 };
  }
  if (move === 'gira') {
    const u = t * t;
    return { dx: toX * u * 0.7, dy: toY * u * 0.7, scale: 1 - 0.75 * u, angle: lean * 160 * u, flip: Math.cos(t * Math.PI * 3), dark: 0.75 * t, alpha: t < 0.75 ? 1 : 1 - (t - 0.75) / 0.25 };
  }
  // Rebobinar: cae hasta algo menos de la mitad, vuelve casi a su sitio y cae del todo
  const f = move === 'vuelve' ? (t < 0.3 ? (t / 0.3) * 0.62 : t < 0.55 ? 0.62 - ((t - 0.3) / 0.25) * 0.56 : 0.06 + ((t - 0.55) / 0.45) * 0.94) : t;
  const u = f * f;
  return { dx: lean * 10 * u, dy: 74 * u, scale: 1 - 0.62 * u, angle: lean * 26 * f, flip: 1, dark: Math.min(0.86, f * 0.95), alpha: f < 0.72 ? 1 : 1 - (f - 0.72) / 0.28 };
}
