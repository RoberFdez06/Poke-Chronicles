// Lo que hay por el suelo de las salas, pintado píxel a píxel: caminos y alfombras de puerta a puerta, charcas de lodo,
// placas de hielo, ventisqueros, grietas de lava… y los detalles sueltos (flores, matas, conchas, cristales, runas…).
// Nada choca, así que nada lleva contorno negro ni relieve que lo haga parecer un obstáculo o un objeto. Un píxel son
// 1,25 unidades del mundo, como en las baldosas. Sin Phaser: se prueba con node --test.
import { mulberry32 } from '../../level/floorGen.ts';
import { Board, clamp, CLEAR, hyp, type Painted, remember, veil } from './board.ts';
import { shards } from './outsideArt.ts';
import { mixColor } from './tint.ts';

/** Interior de una sala, en píxeles del dibujo. */
export const ROOM_W = 704;
export const ROOM_H = 384;
const TAU = Math.PI * 2;
const out = (b: Board): Painted => ({ w: b.s, h: b.h, px: b.px });
type Ramp = readonly number[];

export interface Exits { up?: boolean; down?: boolean; left?: boolean; right?: boolean }
export const exitsKey = (e: Exits) => (['up', 'down', 'left', 'right'] as const).map((d) => (e[d] ? d[0] : '-')).join('');

// --- Caminos ---

/** De cada puerta al centro: lo lejos que queda un píxel del borde (negativo, dentro) y el punto del recorrido más cercano. */
function route(e: Exits, seed: number, half: number, wavy: number) {
  const r = mulberry32(seed);
  const [cx, cy] = [ROOM_W / 2, ROOM_H / 2];
  const arms = (['up', 'down', 'left', 'right'] as const).filter((d) => e[d]).map((d) => {
    const [a, c] = [(r() < 0.5 ? -1 : 1) * (0.5 + r() * 0.5) * wavy, (r() - 0.5) * wavy];
    const vert = d === 'up' || d === 'down';
    const len = vert ? cy : cx;
    // El vaivén se apaga en la puerta y en el centro, para que los tramos casen
    const bend = (t: number) => Math.sin(t * Math.PI) * a + Math.sin(t * TAU) * c;
    // A cada paso desde la puerta: lo que se aparta el eje y lo que alarga la cuesta (desde -2: se mira algo más allá)
    const steps = Array.from({ length: len + 5 }, (_, i) => {
      const t = clamp((i - 2) / len, 0, 1);
      return { bend: bend(t), long: hyp(1, (bend(Math.min(1, t + 0.01)) - bend(Math.max(0, t - 0.01))) / (0.02 * len)) };
    });
    return { d, vert, len, steps };
  });
  return (x: number, y: number) => {
    const best = { s: Infinity, u: 0, v: 0, vert: false };
    for (const m of arms) {
      const along = m.d === 'up' ? y : m.d === 'down' ? ROOM_H - 1 - y : m.d === 'left' ? x : ROOM_W - 1 - x;
      if (along > m.len + 2) continue;
      const at = m.steps[along + 2];
      const v = (m.vert ? x - cx : y - cy) + 0.5 - at.bend;
      const s = Math.abs(v) / at.long - half;
      if (s < best.s) [best.s, best.u, best.v, best.vert] = [s, along, v, m.vert];
    }
    return best;
  };
}

/** ¿Cae cerca de algún tramo? (a `reach` del eje) */
export const corridor = (e: Exits, reach: number) => (x: number, y: number) => {
  const [dx, dy] = [x - ROOM_W / 2, y - ROOM_H / 2];
  const [mid, row] = [Math.abs(dx) <= reach, Math.abs(dy) <= reach];
  return (mid && row) || (mid && !!(dy < 0 ? e.up : e.down)) || (row && !!(dx < 0 ? e.left : e.right));
};

/** Lo mismo que `corridor`, por filas: de qué columna a cuál llega en esa fila (nada, si la segunda es menor). */
function span(e: Exits, reach: number, y: number): [number, number] {
  const dy = y - ROOM_H / 2;
  const row = Math.abs(dy) <= reach;
  if (!row && !(dy < 0 ? e.up : e.down)) return [0, -1];
  return [row && e.left ? 0 : ROOM_W / 2 - reach, row && e.right ? ROOM_W - 1 : ROOM_W / 2 + reach];
}

const DIRT: Record<'dirt' | 'mud', { t: Ramp; blade: number }> = {
  dirt: { t: [0x8c7046, 0xac8e5e, 0xc4a874, 0xd6be8c, 0xe6d4a8], blade: 0x5a9a50 },
  mud: { t: [0x5a4a34, 0x71603f, 0x857250, 0x988660, 0xaa9a74], blade: 0x5c7040 },
};

/** Camino de tierra entre las puertas, con flecos de hierba, sombra en el borde y el centro pisado. */
function dirt(b: Board, e: Exits, kind: 'dirt' | 'mud', seed: number) {
  const { t, blade } = DIRT[kind];
  const at = route(e, seed, 19, 26);
  const n = b.noise(seed + 1, 9, 9);
  const m = b.noise(seed + 2, 40, 40);
  const [cx, cy] = [ROOM_W / 2, ROOM_H / 2];
  const edge = (x: number, y: number) => {
    const p = at(x, y);
    // Claro en el cruce. Lejos de él gana el tramo; y lejos de los dos no hay nada que pintar
    const over = Math.max(Math.abs(x - cx) / 1.35, Math.abs(y - cy));
    const d = (over - 27) * 0.9 >= p.s ? p.s : Math.min(p.s, (hyp((x - cx) / 1.35, y - cy) - 27) * 0.9);
    if (d > 10) return 99;
    // Flecos: en los bordes tumbados, briznas de pie; en los de lado, mordiscos
    const fr = p.vert ? (b.speck(3, y >> 1, seed) - 0.5) * 4 + (y & 1) : (b.speck(x >> 1, y < cy ? 1 : 2, seed) - 0.5) * 5 + (x & 1);
    return d + fr + (n(x, y) - 0.5) * 9;
  };
  // Se calcula una vez por píxel (solo cerca de los tramos: lo demás está vacío) y luego se consulta a los vecinos
  const field = new Float32Array(ROOM_W * ROOM_H).fill(99);
  for (let y = 0; y < ROOM_H; y++) {
    const [x0, x1] = span(e, 56, y);
    for (let x = x0; x <= x1; x++) field[y * ROOM_W + x] = edge(x, y);
  }
  // Pegado a la pared cuenta como más de lo mismo
  const s = (x: number, y: number) => field[clamp(y, 0, ROOM_H - 1) * ROOM_W + clamp(x, 0, ROOM_W - 1)];
  for (let y = 0; y < ROOM_H; y++) for (let x = 0; x < ROOM_W; x++) {
    const d = field[y * ROOM_W + x];
    if (d > 2) continue;
    if (d > 0) {
      b.set(x, y, blade, d < 1 ? 0.62 : 0.28);
      continue;
    }
    // Sombra bajo la hierba de arriba y de la izquierda; el canto de abajo, con luz
    const over = s(x, y - 2) > 0 || s(x - 1, y - 1) > 0;
    const v = 2.4 + (n(x * 1.7, y * 2.3) - 0.5) * 1.5 + (m(x, y * 1.4) - 0.5) * 1.5 + (d < -9 ? 0.55 : 0) - (over ? 1.8 : 0) + (s(x, y + 1) > 0 ? 0.9 : 0);
    b.set(x, y, t[b.step(v, x, y, 4, 0.5)]);
  }
  // Chinas, y alguna mata que ha crecido en medio
  const r = mulberry32(seed + 3);
  for (let i = 0; i < 260; i++) {
    const [x, y] = [Math.floor(r() * ROOM_W), Math.floor(r() * ROOM_H)];
    const v = r();
    if (s(x, y) > -6) continue;
    if (v < 0.75) {
      const w = 1 + Math.floor(r() * 2);
      b.rect(x, y + 1, w + 1, 1, t[0]);
      b.rect(x, y, w, 1, t[4]);
    } else if (s(x, y) > -11) b.stamp(x, y - 3, ['.l..', '.d.l', 'dd.d', '.dd.'], { d: blade, l: mixColor(blade, 0xf0ffb0, 0.45) });
  }
}

/** Alfombra de la torre: morada, con ribete dorado, rombos y un medallón en el cruce. Está raída: hay hilos sueltos y calvas. */
function carpet(b: Board, e: Exits, seed: number) {
  const at = route(e, seed, 34, 0);
  const wear = b.noise(seed + 4, 22, 22);
  const [cx, cy] = [ROOM_W / 2, ROOM_H / 2];
  const [K, D, M, L, G, GD] = [0x2c1238, 0x47195a, 0x642a78, 0x7f4094, 0xd8ac4c, 0x96682c];
  for (let y = 0; y < ROOM_H; y++) for (let [x, x1] = span(e, 51, y); x <= x1; x++) {
    const p = at(x, y);
    const hub = Math.max(Math.abs(x + 0.5 - cx), Math.abs(y + 0.5 - cy)) - 46;
    const s = Math.min(p.s, hub);
    if (s > 3) continue;
    if (s > 0) {
      // Sombra que la despega del suelo
      if (y > 0 && Math.min(at(x, y - 2).s, Math.max(Math.abs(x + 0.5 - cx), Math.abs(y - 1.5 - cy)) - 46) <= 0) b.set(x, y, 0x1a1030, 0.28);
      continue;
    }
    const inHub = hub <= 0;
    const w = wear(x, y) + (b.speck(x >> 1, y >> 1, seed) - 0.5) * 0.16;
    if (w > 0.86 && !inHub) continue;
    let c = M;
    if (s > -1) c = K;
    else if (s > -3) c = s > -2 ? G : GD;
    else if (s > -4) c = K;
    else if (s > -7) c = D;
    else if (s > -8) c = GD;
    else if (inHub) {
      // Medallón: anillos y estrella de ocho puntas
      const [dx, dy] = [x + 0.5 - cx, y + 0.5 - cy];
      const d = hyp(dx, dy);
      const a = Math.atan2(dy, dx);
      const star = 25 * (0.62 + 0.38 * Math.abs(Math.cos(a * 4)));
      c = d < 5 ? G : d < 7 ? K : d < star ? (Math.cos(a * 8 + 0.6) > 0 ? L : 0x9a5cb0) : d < star + 1.4 ? G : d < 31 ? D : d < 32.5 ? GD : M;
      if (Math.abs(dx) + Math.abs(dy) > 62 && Math.abs(dx) + Math.abs(dy) < 66) c = GD;
    } else {
      // Rombos encadenados a lo largo
      const [u, v] = [(((p.u + 12) % 28) + 28) % 28 - 14, p.v];
      const q = Math.abs(u) + Math.abs(v) * 0.9;
      const z = Math.abs(Math.abs(u) - 14) + Math.abs(Math.abs(v) - 15.5);
      c = q < 3 ? G : q < 5 ? K : q < 10 ? L : q < 11.4 ? GD : z < 3 ? G : z < 5 ? D : M;
    }
    // Pelo gastado: tramas más claras o más oscuras
    if (w > 0.7) c = mixColor(c, 0x9a8ab0, 0.35);
    else if (b.speck(x, y, seed + 2) > 0.9) c = mixColor(c, 0x1a0a28, 0.22);
    b.set(x, y, c);
  }
  // Flecos en los extremos que dan a las puertas
  for (let k = -32; k <= 32; k += 3) {
    if (e.up) b.rect(cx + k, 0, 1, 3, G);
    if (e.down) b.rect(cx + k, ROOM_H - 3, 1, 3, G);
    if (e.left) b.rect(0, cy + k, 3, 1, G);
    if (e.right) b.rect(ROOM_W - 3, cy + k, 3, 1, G);
  }
}

export type Trail = 'dirt' | 'mud' | 'carpet';
/** Qué une las puertas en cada bioma. */
export const TRAIL_OF: Partial<Record<string, Trail>> = { bosque: 'dirt', pantano: 'mud', torre: 'carpet' };

export function trailPixels(kind: Trail, e: Exits, seed: number): Painted {
  const b = new Board(ROOM_W, ROOM_H);
  if (kind === 'carpet') carpet(b, e, seed);
  else dirt(b, e, kind, seed);
  return out(b);
}

// --- Luz de la sala ---

// Cuánto oscurece una pared a `d` píxeles: las de los lados y, más, la de arriba
const sideShade = (d: number) => 0.27 * Math.max(0, 1 - d / 68) ** 1.25 + 0.1 * Math.max(0, 1 - d / 15);
const topShade = (d: number) => 0.3 * Math.max(0, 1 - d / 72) ** 1.25 + 0.17 * Math.max(0, 1 - d / 18);

/** Una casilla de una sala grande vista por la sombra: lados sin pared, salientes (esquinas en las que la pared da la vuelta) y medio hueco hasta la vecina. */
export interface ShadeCell {
  left?: boolean;
  right?: boolean;
  up?: boolean;
  down?: boolean;
  tips?: readonly ('nw' | 'ne' | 'sw' | 'se')[];
  gapX: number;
  gapY: number;
}

/** Lo que mide el dibujo de la sombra de una sala o de una casilla. */
export const shadeSize = (cell?: ShadeCell): [number, number] => [ROOM_W + (cell?.left ? cell.gapX : 0) + (cell?.right ? cell.gapX : 0), ROOM_H + (cell?.up ? cell.gapY : 0) + (cell?.down ? cell.gapY : 0)];

/**
 * Los bordes del suelo más oscuros, sobre todo bajo la pared de arriba, en escalones tramados. `c`: color de la sombra;
 * `k`: fuerza. En una sala grande, cada casilla pinta también la mitad del hueco que la une con cada vecina, y casan.
 */
export function shadePixels(c: number, k: number, cell?: ShadeCell): Painted {
  const [l, u] = [cell?.left ? cell.gapX : 0, cell?.up ? cell.gapY : 0];
  const [W, H] = shadeSize(cell);
  const b = new Board(W, H);
  const tips = (cell?.tips ?? []).map((t) => ({ x: t[1] === 'w' ? 0 : ROOM_W, y: t[0] === 'n' ? 0 : ROOM_H, w: t[1] === 'w' ? 1 : -1, n: t[0] === 'n' }));
  // Lo que deja pasar cada pared solo depende de la fila o de la columna: se calcula una vez para todas
  const [cols, rows] = [Array.from({ length: Math.ceil(W) }, (_, i) => i - l), Array.from({ length: Math.ceil(H) }, (_, j) => j - u)];
  const byRow = Float64Array.from(rows, (y) => (cell?.up ? 1 : 1 - topShade(y)) * (cell?.down ? 1 : 1 - sideShade(ROOM_H - 1 - y) * 0.85));
  const [west, east] = [Float64Array.from(cols, (x) => (cell?.left ? 1 : 1 - sideShade(x))), Float64Array.from(cols, (x) => (cell?.right ? 1 : 1 - sideShade(ROOM_W - 1 - x)))];
  const tones = Array.from({ length: 13 }, (_, step) => veil(c, step * 0.045 * k));
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const x = i - l;
    const y = j - u;
    let lit = byRow[j] * west[i] * east[i];
    for (const t of tips) {
      // Lejos de la pared en cada dirección; las dos por dentro: ya es pared
      const dx = (x + 0.5 - t.x) * t.w;
      const dy = (y + 0.5 - t.y) * (t.n ? 1 : -1);
      if ((dx < 0 && dy < 0) || dx > 72 || dy > 72) continue;
      const far = hyp(Math.max(0, dx), Math.max(0, dy));
      if (far > 72) continue;
      const v = far ? (Math.max(0, dy) / far) ** 2 : 1;
      lit *= 1 - (v * (t.n ? topShade(far) : sideShade(far) * 0.85) + (1 - v) * sideShade(far));
    }
    const step = b.step(((1 - lit) / 0.045) * 1.02 + 0.2, x + 128, y + 128, 12, 1);
    if (step) b.px[j * W + i] = tones[step];
  }
  return out(b);
}

// --- Manchas grandes ---

/** Contorno irregular de una mancha: 1 en el centro, 0 en la orilla, negativo fuera. */
function blot(cx: number, cy: number, rx: number, ry: number, seed: number) {
  const r = mulberry32(seed);
  const w = [2, 3, 5, 7].map((k) => ({ k, a: (0.2 / k) * (0.7 + r() * 0.8), p: r() * TAU }));
  // Cada píxel se mira varias veces (él y sus vecinos)
  return remember((x, y) => {
    const [dx, dy] = [(x + 0.5 - cx) / rx, (y + 0.5 - cy) / ry];
    const a = Math.atan2(dy, dx);
    let s = 0;
    for (const o of w) s += o.a * Math.sin(o.k * a + o.p);
    return 1 - hyp(dx, dy) / (1 + s);
  }, 0, -5, Math.ceil(cx * 2) + 8, Math.ceil(cy * 2) + 20);
}

/** Charca de lodo: hundida (la orilla de arriba le echa sombra), con reflejos, burbujas y unos juncos detrás. */
function mudPool(b: Board, seed: number) {
  const [cx, cy, rx, ry] = [46, 38, 34, 15];
  const f = blot(cx, cy, rx, ry, seed);
  const n = b.noise(seed, 5, 14);
  const t = [0x33291c, 0x43361f, 0x574729, 0x6d5a36, 0x867046];
  for (let y = 0; y < b.h; y++) for (let x = 0; x < b.s; x++) {
    const v = f(x, y);
    if (v > 0) {
      const shade = f(x, y - 3) < 0 ? -1.7 : f(x, y - 5) < 0 ? -0.8 : f(x, y + 2) < 0 ? 1.1 : 0;
      b.set(x, y, t[b.step(1.9 + shade + (n(x, y * 2.4) - 0.5) * 2.2, x, y, 4, 0.5)]);
    } else if (v > -0.13) b.set(x, y, 0x3c4426, 0.5);
    else if (v > -0.26 && b.dither(x, y) > 0.45) b.set(x, y, 0x3c4426, 0.26);
  }
  const r = mulberry32(seed + 9);
  for (let i = 0; i < 6; i++) {
    const [x, y, w] = [cx - 22 + r() * 40, cy - 6 + r() * 14, 4 + Math.floor(r() * 7)];
    if (f(x, y) > 0.14 && f(x + w, y) > 0.14) b.rect(x, y, w, 1, 0xa8946a, 0.8);
  }
  for (const [dx, dy] of [[-12, 3], [9, -2], [16, 5]]) b.stamp(cx + dx, cy + dy, ['.hh.', 'h..o', 'o..o', '.oo.'], { h: 0xc4b488, o: 0x3c3020 });
  // Juncos: tallo con su lado claro y la espadaña
  for (let i = 0; i < 6; i++) {
    const x = Math.round(cx - 26 + i * 5 + r() * 4 + (i > 2 ? 20 : 0));
    let y = 0;
    while (y < b.h && f(x, y) < 0.02) y++;
    if (y >= b.h) continue;
    const h = 11 + Math.floor(r() * 8);
    b.rect(x, y - h, 1, h + 2, 0x4c5e2c);
    b.rect(x + 1, y - h + 4, 1, h - 3, 0x7a8c44);
    if (i % 2 === 0) {
      b.rect(x - 1, y - h - 3, 3, 6, 0x5a3620);
      b.rect(x - 1, y - h - 3, 1, 6, 0x86583a);
      b.set(x, y - h - 4, 0x7a8c44);
    } else b.stamp(x - 3, y - 6, ['l......', '.l...d.', '..l.d..', '..ld...'], { l: 0x7a8c44, d: 0x4c5e2c });
  }
}

/** Placa de hielo entre la nieve: cantos blancos, tonos fríos, vetas y un brillo en diagonal. */
function iceSheet(b: Board, seed: number) {
  const [cx, cy, rx, ry] = [44, 24, 37, 17];
  const f = blot(cx, cy, rx, ry, seed);
  const n = b.noise(seed, 6, 12);
  const t = [0x7cb6dc, 0x96caea, 0xb0dcf4, 0xcaebfa, 0xe4f7fe];
  for (let y = 0; y < b.h; y++) for (let x = 0; x < b.s; x++) {
    const v = f(x, y);
    if (v <= 0) {
      if (v > -0.08) b.set(x, y, f(x, y - 2) > 0 ? 0xffffff : 0xa8c4e0, 0.85);
      continue;
    }
    const lip = f(x, y - 2) < 0 ? -1.3 : f(x, y + 2) < 0 ? 1.4 : 0;
    const gleam = Math.abs(((x + y * 1.6 + seed * 13) % 44) - 9) < 4 ? 1.1 : 0;
    b.set(x, y, t[b.step(1.8 + lip + gleam + (n(x, y) - 0.5) * 1.8, x, y, 4, 0.5)]);
  }
  const r = mulberry32(seed + 4);
  for (let i = 0; i < 3; i++) {
    let [x, y] = [cx - 14 + r() * 28, cy - 8 + r() * 8];
    const dx = r() < 0.5 ? -1 : 1;
    for (let k = 0; k < 16; k++) {
      if (f(x, y) < 0.08) break;
      b.set(x, y, 0xffffff);
      b.set(x, y + 1, 0x74aed6);
      if (k % 5 === 2) y += 1 + Math.floor(r() * 2);
      else if (r() < 0.75) x += dx;
      else y++;
    }
  }
}

/** Piedrecitas romas pegadas al suelo, que no parezcan rocas: [x, y, ancho]. */
function stones(b: Board, base: number, list: readonly (readonly [number, number, number])[]) {
  const [D, M, L, H] = [mixColor(base, 0x101020, 0.42), base, mixColor(base, 0xffffff, 0.24), mixColor(base, 0xffffff, 0.55)];
  for (const [x, y, w] of [...list].sort((p, q) => p[1] - q[1])) {
    const h = Math.max(2, Math.round(w * 0.62));
    b.oval(x + w / 2 + 0.5, y + h, w * 0.62, 1.2, 0x101020, 0.22);
    b.oval(x + w / 2, y + h / 2, w / 2 + 0.3, h / 2 + 0.3, D);
    b.oval(x + w / 2 - 0.3, y + h / 2 - 0.4, w / 2 - 0.4, h / 2 - 0.2, M);
    b.rect(x + 1, y + 0.5, Math.max(1, w - 3), 1, L);
    if (w > 4) b.set(x + 1, y + 1, H);
  }
}

/** Corro de grava del color del suelo. */
function gravel(b: Board, seed: number, base: number) {
  const r = mulberry32(seed);
  const c = mixColor(base, 0x3a2c30, 0.26);
  stones(b, c, Array.from({ length: 12 }, () => [Math.round(b.s / 2 - 3 + (r() - 0.5) * (r() + 0.4) * b.s * 0.74), Math.round(b.h / 2 - 2 + (r() - 0.5) * (r() + 0.4) * b.h * 0.66), 3 + Math.floor(r() * 3)] as const));
}

/** Mancha de aceite: charco oscuro con su aguas tornasoladas. */
function oil(b: Board, seed: number) {
  const f = blot(28, 13, 22, 8, seed);
  const n = b.noise(seed, 9, 30);
  for (let y = 0; y < b.h; y++) for (let x = 0; x < b.s; x++) {
    const v = f(x, y);
    if (v > 0) {
      const k = n(x, y);
      b.set(x, y, k > 0.66 ? 0x6a5aa0 : k > 0.6 ? 0x4a8a9a : k < 0.32 ? 0x181a26 : 0x2a2e3c, k > 0.6 ? 0.55 : 0.62);
    } else if (v > -0.16 && b.dither(x, y) > 0.4) b.set(x, y, 0x2a2e3c, 0.3);
  }
}

/** Tapa de alcantarilla con su dibujo. */
function manhole(b: Board) {
  const c = b.s / 2;
  for (let y = 0; y < b.h; y++) for (let x = 0; x < b.s; x++) {
    const [dx, dy] = [x + 0.5 - c, y + 0.5 - c];
    const d = Math.hypot(dx, dy);
    if (d > c - 1) continue;
    const lit = -(dx + dy) / d;
    if (d > c - 2.2) b.set(x, y, 0x3a4054);
    else if (d > c - 4.4) b.set(x, y, lit > 0.3 ? 0xa4acbe : lit < -0.6 ? 0x545c70 : 0x7c8498);
    else if (d > c - 5.6) b.set(x, y, 0x343a4c);
    else {
      const [u, v] = [(((x + y) % 8) + 8) % 8, (((x - y) % 8) + 8) % 8];
      const bar = u < 2 || v < 2;
      b.set(x, y, d < 4 ? (d < 2.4 ? 0x3a4054 : 0x949cb0) : bar ? (u === 0 || v === 0 ? 0x949cb0 : 0x70788c) : 0x4a5164);
    }
  }
}

/** Sumidero: rejilla hundida en el bordillo. */
function drain(b: Board) {
  b.rect(0, 0, b.s, b.h, 0x4a5164);
  b.rect(0, 0, b.s, 1, 0xa4acbe);
  b.rect(0, b.h - 1, b.s, 1, 0x343a4c);
  for (let x = 2; x < b.s - 2; x += 4) {
    b.rect(x, 2, 2, b.h - 4, 0x12141e);
    b.rect(x + 2, 2, 1, b.h - 4, 0x7c8498);
  }
}

/** Macizo de flores: matas espesas y tres o cuatro colores mezclados. */
function flowerBed(b: Board, seed: number) {
  const f = blot(b.s / 2, b.h / 2 + 2, b.s * 0.4, b.h * 0.34, seed);
  const r = mulberry32(seed + 1);
  for (let y = 0; y < b.h; y++) for (let x = 0; x < b.s; x++) if (f(x, y) > (b.dither(x, y) - 0.6) * 0.3) b.set(x, y, 0x3a8a46, 0.42);
  const mix = [[0xff7a9c, 0xffc0d0], [0xffffff, 0xe0e8ff], [0xffd84a, 0xfff2a8], [0x9a7cf0, 0xcdbcff], [0xff8a4a, 0xffcaa0]];
  const own = [mix[seed % 5], mix[(seed + 2) % 5], mix[(seed + 3) % 5]];
  const list = Array.from({ length: 62 }, () => ({ x: 4 + r() * (b.s - 10), y: 5 + r() * (b.h - 12), k: r() })).filter((o) => f(o.x, o.y + 3) > 0.04).sort((p, q) => p.y - q.y);
  for (const { x, y, k } of list) {
    const [c, l] = own[Math.floor(k * 3)];
    b.rect(x + 1, y + 2, 1, 5, 0x2a7046);
    b.stamp(x - 2, y + 4, ['g..g..g', '.g.g.g.', '..ggg..'], { g: k < 0.5 ? 0x2f7a42 : 0x5aa84a });
    b.stamp(x - 1, y - 1, k < 0.45 ? ['.lc.', 'lyyc', 'cyyc', '.cc.'] : ['.l.', 'lyc', '.c.'], { l, c, y: c === 0xffd84a ? 0xd08020 : 0xffe070 });
  }
}

/** Corro de setas: dentro, la hierba más oscura y motas de luz. */
function ring(b: Board, seed: number) {
  const [cx, cy] = [b.s / 2, b.h / 2 + 1];
  const [rx, ry] = [b.s * 0.38, b.h * 0.34];
  const r = mulberry32(seed);
  for (let y = 0; y < b.h; y++) for (let x = 0; x < b.s; x++) {
    const d = Math.hypot((x - cx) / rx, (y - cy) / ry);
    if (d < 1 && b.dither(x, y) < 1.3 - d) b.set(x, y, 0x2f7a5a, 0.24);
  }
  for (let k = 0; k < 6; k++) b.stamp(cx + (r() - 0.5) * rx * 1.1, cy + (r() - 0.5) * ry * 1.1, ['.w.', 'wWw', '.w.'], { w: 0xd8ffc0, W: 0xffffff });
  const caps = Array.from({ length: 13 }, (_, k) => { const a = (k / 13) * TAU + r() * 0.2; return { x: Math.round(cx + Math.cos(a) * rx), y: Math.round(cy + Math.sin(a) * ry), big: r() < 0.45, red: r() < 0.6 }; }).sort((p, q) => p.y - q.y);
  for (const o of caps) {
    const p = o.red ? { d: 0x8a2c28, m: 0xd0483c, l: 0xf08068, w: 0xfff4e0, s: 0xf4e8d0, S: 0xc4b090 } : { d: 0x7a5430, m: 0xb8844c, l: 0xe0b478, w: 0xf4dcb0, s: 0xf4e8d0, S: 0xc4b090 };
    b.oval(o.x + 1, o.y + 1, o.big ? 5 : 3.4, 1.6, 0x10281c, 0.35);
    if (o.big) b.stamp(o.x - 3, o.y - 6, ['..mlm..', '.mlwlm.', 'mlllwmm', 'ddddddd', '..sS...', '..sS...', '..sS...'], p);
    else b.stamp(o.x - 2, o.y - 3, ['.mlm.', 'mlwmd', 'ddddd', '..s..'], p);
  }
}

/** Fósil: espina, costillas y cráneo a ras de suelo, medio enterrados. */
function fossil(b: Board, seed: number, base: number) {
  const [bone, lit, dark] = [mixColor(base, 0xf0e4c8, 0.62), mixColor(base, 0xfffaf0, 0.86), mixColor(base, 0x1c1210, 0.46)];
  const at = (u: number) => [12 + u * (b.s - 30), b.h / 2 + 2 + Math.sin(u * 3 + seed) * 5] as const;
  for (let k = 0; k <= 60; k++) { const [x, y] = at(k / 60); b.rect(x, y + 1, 2, 2, dark); }
  for (let k = 0; k < 11; k++) {
    const [x, y] = at(0.08 + k * 0.066);
    const len = 13 * Math.sin(((k + 1.4) / 12.4) * Math.PI);
    if (b.speck(k, seed, 3) < 0.12) continue;
    for (const s of [-1, 1]) for (let j = 1; j < len; j++) {
      const px = x - j * 0.16 - (j * j) / 34;
      b.set(px + 1, y + s * j * 0.92 + 1, dark);
      b.set(px, y + s * j * 0.92, j < len - 2 ? bone : dark);
      b.set(px - 1, y + s * j * 0.92, lit, j < len - 3 ? 1 : 0.4);
    }
  }
  for (let k = 0; k <= 26; k++) { const [x, y] = at(k / 26); b.rect(x, y - 1, 2, 3, bone); b.set(x, y - 1, lit); }
  const [hx, hy] = at(1);
  b.oval(hx + 5, hy + 1, 9, 7, dark);
  b.oval(hx + 4, hy, 8, 6, bone);
  b.oval(hx + 2, hy - 2, 5, 2.6, lit);
  b.oval(hx + 6, hy - 1, 2, 2, dark);
  b.rect(hx + 9, hy + 2, 4, 1, dark);
  for (let k = 0; k < 4; k++) b.set(hx + 8 + k, hy + 4 + (k % 2), lit);
}

/** Ceniza caída, con ascuas que aún respiran. */
function ashes(b: Board, seed: number) {
  const f = blot(b.s / 2, b.h / 2, b.s * 0.4, b.h * 0.33, seed);
  const n = b.noise(seed, 9, 12);
  for (let y = 0; y < b.h; y++) for (let x = 0; x < b.s; x++) {
    const v = f(x, y);
    if (v < 0) { if (v > -0.14 && b.dither(x, y) > 0.5) b.set(x, y, 0x9a8c8c, 0.3); continue; }
    const rim = f(x, y - 2) < 0 ? 1.2 : f(x, y + 2) < 0 ? -1.2 : 0;
    b.set(x, y, [0x5c4e50, 0x74666a, 0x8e8084, 0xaa9ca0, 0xc4b8b8][b.step(1.6 + rim + (n(x, y) - 0.5) * 3, x, y, 4, 0.7)], 0.72);
  }
  const r = mulberry32(seed + 3);
  for (let k = 0; k < 12; k++) {
    const [x, y] = [b.s * (0.2 + r() * 0.6), b.h * (0.28 + r() * 0.44)];
    if (f(x, y) < 0.2) continue;
    b.rect(x - 1, y, 4, 2, 0x5a1c14, 0.6);
    b.rect(x, y, 2, 1, r() < 0.5 ? 0xff9a3a : 0xf05a24);
  }
}

/** Rayuela pintada con tiza. */
function hopscotch(b: Board, seed: number) {
  const box = (x: number, y: number, w: number, h: number, c: number) => {
    for (let k = 0; k < w; k++) for (const yy of [y, y + h]) if (b.speck(k, yy, seed) < 0.95) b.rect(x + k, yy + (b.speck(k, yy, seed + 1) < 0.2 ? 1 : 0), 1, 1, c, 1);
    for (let k = 0; k <= h; k++) for (const xx of [x, x + w]) if (b.speck(xx, k, seed) < 0.95) b.set(xx, y + k, c, 1);
    for (let j = 2; j < h - 1; j++) for (let i = 2; i < w - 1; i++) if ((i + j) % 3 === 0 && b.speck(i + x, j + y, seed) < 0.5) b.set(x + i, y + j, c, 0.42);
  };
  const C = [0xffffff, 0xffb0c8, 0xa8e0ff, 0xfff0a0];
  const S = 15;
  const mid = b.s / 2 - S / 2;
  let y = b.h - 3 - S;
  [1, 1, 2, 1, 2].forEach((n, k) => {
    if (n === 1) box(mid, y, S, S, C[k % 4]);
    else for (const s of [0, 1]) box(b.s / 2 - S + s * S, y, S, S, C[(k + s) % 4]);
    // Palotes: el número de cada casilla
    for (let q = 0; q <= k % 4; q++) b.rect(b.s / 2 - 3 + q * 2 - (n === 2 ? S / 2 : 0), y + 5, 1, 5, 0xffffff, 1);
    y -= S;
  });
  // Cielo: media luna de tiza
  for (let k = 0; k <= 40; k++) { const a = Math.PI + (k / 40) * Math.PI; if (b.speck(k, 7, seed) < 0.95) b.rect(b.s / 2 + Math.cos(a) * S, y + S + Math.sin(a) * 11, 1, 1, 0xa8e0ff, 1); }
}

/** Toalla de playa a rayas, con un pico doblado y unas chanclas. */
function towel(b: Board, seed: number) {
  const [a, c] = ([[0xe85a5a, 0xffffff], [0x3a9ad8, 0xffffff], [0xf0a83a, 0xfff4d0]] as const)[seed % 3];
  const [x0, y0, w, h] = [8, 6, 30, 50];
  b.rect(x0 + 2, y0 + 3, w, h, 0x4a3420, 0.28);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (x > w - 1 - Math.max(0, 9 - y)) continue;
    const fold = Math.sin(y / 7 + x / 13) * 0.5;
    const col = Math.floor(y / 7) % 2 ? a : c;
    const rim = x === 0 || y === 0 || x === w - 1 || y === h - 1;
    b.set(x0 + x, y0 + y, rim ? mixColor(col, 0x2a1c38, 0.3) : fold > 0.32 ? mixColor(col, 0xffffff, 0.24) : fold < -0.34 ? mixColor(col, 0x2a1c38, 0.13) : col);
  }
  for (let k = 0; k < 10; k++) b.rect(x0 + w - 10, y0 + k, k + 1, 1, k === 9 ? 0x7a5a48 : mixColor(a, 0xffffff, 0.45));
  // Una Poké Ball estampada
  const [cx, cy] = [x0 + w / 2 - 1, y0 + h / 2 + 3];
  b.oval(cx, cy, 8, 8, 0x2a2438);
  for (let y = -7; y < 7; y++) for (let x = -7; x < 7; x++) if (Math.hypot(x + 0.5, y + 0.5) < 7) b.set(cx + x, cy + y, Math.abs(y + 0.5) < 1 ? 0x2a2438 : y < 0 ? 0xf05848 : 0xffffff);
  b.oval(cx, cy, 2.6, 2.6, 0x2a2438);
  b.oval(cx, cy, 1.6, 1.6, 0xffffff);
  for (let y = 0; y < h; y += 2) for (const x of [-1, w]) if (x < 0 || y > 9) b.set(x0 + x, y0 + y, c);
  // Chanclas
  for (const [dx, dy] of [[36, 40], [41, 43]]) { b.oval(x0 + dx, y0 + dy + 1, 2.6, 5, 0x4a3420, 0.3); b.oval(x0 + dx - 0.5, y0 + dy, 2.4, 4.6, 0x2f8a7a); b.oval(x0 + dx - 0.8, y0 + dy - 0.4, 1.6, 3.8, 0x5ad0b8); b.rect(x0 + dx - 2, y0 + dy - 2, 3, 1, 0xffe066); }
}

/** Huellas que cruzan la nieve de lado a lado. */
function tracks(b: Board, seed: number) {
  const r = mulberry32(seed);
  const bend = (r() - 0.5) * 16;
  for (let k = 0; k < 9; k++) {
    const u = (k + 0.5) / 9;
    const [x, y] = [Math.round(6 + u * (b.s - 14)), Math.round(b.h / 2 + Math.sin(u * Math.PI) * bend + (k % 2 ? 5 : -5))];
    const c = { d: 0x7ea4cc, m: 0xa4c4e2, w: 0xffffff };
    b.stamp(x - 3, y - 3, ['.d.d...', '.dmdm..', 'd.....m', 'dm.ddm.', '..dmmmw', '..dmmmw', '...www.'], c);
  }
}

/** Constelación grabada: estrellas de cuatro puntas unidas por líneas finas dentro de un círculo. */
function constellation(b: Board, seed: number, base: number) {
  const [cx, cy, rx, ry] = [b.s / 2, b.h / 2, b.s * 0.45, b.h * 0.43];
  const [ink, lit] = [mixColor(base, 0x3a2470, 0.5), mixColor(base, 0xffffff, 0.75)];
  for (const q of [1, 0.9]) for (let k = 0; k < 420; k++) {
    const a = (k / 420) * TAU;
    if (q < 1 && k % 14 < 4) continue;
    b.set(cx + Math.cos(a) * rx * q, cy + Math.sin(a) * ry * q, ink, 0.8);
    b.set(cx + Math.cos(a) * rx * q, cy + Math.sin(a) * ry * q + 1, lit, 0.4);
  }
  const r = mulberry32(seed);
  const pts = Array.from({ length: 7 }, (_, k) => { const a = (k / 7) * TAU + r() * 0.7; const q = 0.28 + r() * 0.46; return [cx + Math.cos(a) * rx * q, cy + Math.sin(a) * ry * q] as const; });
  pts.forEach(([x, y], k) => {
    if (k === 6 && seed % 2) return;
    const [u, v] = pts[(k + 1) % 7];
    const n = Math.max(Math.abs(u - x), Math.abs(v - y));
    for (let j = 3; j < n - 2; j++) if (j % 4) b.set(x + ((u - x) * j) / n, y + ((v - y) * j) / n, ink, 0.7);
  });
  pts.forEach(([x, y], k) => b.stamp(Math.round(x) - 3, Math.round(y) - 3, k % 3 ? ['...w...', '...w...', '..wWw..', 'wwWWWww', '..wWw..', '...w...', '...w...'] : ['...w...', '..www..', '.wWWWw.', 'wWWWWWw', '.wWWWw.', '..www..', '...w...'], { w: mixColor(lit, 0xffe48a, 0.4), W: 0xffffff }));
}

/** Arena mojada con la espuma de la última ola arriba; casa por los lados. */
function wetSand(b: Board, base: number) {
  const n = b.noise(71, 8, 20);
  const m = b.noise(72, 30, 60);
  const wave = (x: number, k: number) => 14 + Math.sin((x / b.s) * TAU * 3 + k) * 5 + Math.sin((x / b.s) * TAU * 7 + k * 2.3) * 2.6;
  const [wet, dark] = [mixColor(base, 0x9a7a4c, 0.42), mixColor(base, 0x8a6c48, 0.56)];
  for (let x = 0; x < b.s; x++) {
    const y0 = wave(x, 0.6);
    for (let y = 0; y < b.h; y++) {
      const d = y - y0;
      if (d < 0) continue;
      const v = (n(x, y) - 0.5) * 1.8 + (m(x, y) - 0.5) + (d < 9 ? 0.9 : 0) + 0.6;
      b.set(x, y, [wet, mixColor(wet, dark, 0.5), dark][b.step(v, x, y, 2, 0.6)], 0.82);
      if (d < 3) b.set(x, y, d < 1 ? 0xffffff : d < 2 ? 0xf2fbff : 0xc8e6ea);
      else if (d < 7 && b.speck(x >> 1, y, 5) > 0.62 + d * 0.04) b.set(x, y, 0xffffff, 0.75);
    }
    // Rastro de una ola anterior
    const y1 = Math.round(wave(x + 90, 2.2) + 22);
    if (m(x, 9) > 0.42) b.rect(x, y1, 1, 1, 0xffffff, 0.6);
  }
}

export type Patch = 'mud' | 'ice' | 'gravel' | 'oil' | 'manhole' | 'drain' | 'wet' | 'flowers' | 'ring' | 'fossil' | 'ash' | 'hopscotch' | 'towel' | 'tracks' | 'stars';
export const PATCH_SIZE: Readonly<Record<Patch, readonly [number, number]>> = { mud: [92, 60], ice: [88, 48], gravel: [40, 22], oil: [56, 26], manhole: [34, 34], drain: [26, 10], wet: [ROOM_W, 200],
  flowers: [98, 60], ring: [92, 62], fossil: [92, 44], ash: [84, 42], hopscotch: [36, 98], towel: [56, 62], tracks: [104, 40], stars: [104, 70],
};
export function patchPixels(kind: Patch, seed: number, base: number): Painted {
  const b = new Board(...PATCH_SIZE[kind]);
  b.px.fill(CLEAR);
  const draw: Record<Patch, () => void> = {
    mud: () => mudPool(b, seed), ice: () => iceSheet(b, seed), gravel: () => gravel(b, seed, base),
    oil: () => oil(b, seed), manhole: () => manhole(b), drain: () => drain(b), wet: () => wetSand(b, base),
    flowers: () => flowerBed(b, seed), ring: () => ring(b, seed), fossil: () => fossil(b, seed, base), ash: () => ashes(b, seed), hopscotch: () => hopscotch(b, seed), towel: () => towel(b, seed), tracks: () => tracks(b, seed), stars: () => constellation(b, seed, base),
  };
  draw[kind]();
  return out(b);
}

// --- Detalles sueltos ---

const DW = 30;
const DH = 26;
export const DECAL_SIZE = [DW, DH] as const;
/** Donde se apoya un detalle dentro de su lienzo. */
const FX = DW / 2;
const FY = DH - 7;
type Pal = Record<string, number>;
type Draw = (b: Board, base: number) => void;

const BLOOM = {
  daisy: ['.wWw.', 'wWcWw', 'WcCcW', 'wWcWw', '.wWw.'],
  poppy: ['.WW.', 'WwwW', 'wCCw', '.ww.'],
  star: ['..W..', '.WwW.', 'WwCwW', '.wWw.', '.w.w.'],
  bell: ['.W..', 'WwW.', 'wwwW', 'w.w.'],
} as const;
const GREEN: Pal = { d: 0x3c7c3e, m: 0x56a048, l: 0x9cd870 };
/** Corro de flores de un color, con sus tallos y alguna hoja. */
const flowers = (kind: keyof typeof BLOOM, W: number, w: number, C: number, at: readonly (readonly [number, number])[], green = GREEN): Draw => (b) => {
  b.oval(FX, FY + 1, 11, 3, 0x1c4a2c, 0.2);
  for (const [dx, dy] of [...at].sort((p, q) => p[1] - q[1])) {
    const [x, y] = [FX + dx, FY + dy];
    b.rect(x, y - 5, 1, 6, green.d);
    b.stamp(x - 3, y - 3, ['l.....', 'mm..l.', '.md.mm', '..ddd.'], green);
    const art = BLOOM[kind];
    b.stamp(x - Math.floor(art[0].length / 2), y - 5 - art.length + 2, art, { W, w, c: C, C: mixColor(C, 0x7a3a10, 0.35) });
  }
};
/** Mata de hierba alta. */
const tuft = (d: number, m: number, l: number): Draw => (b) => {
  b.oval(FX, FY + 1, 9, 2.4, d, 0.3);
  b.stamp(FX - 8, FY - 10, [
    '.......l........', '..l....m...l....', '..m.l..m..lm....', '..mm.m.ml.m..l..', '...m.m.mm.m.lm..', 'l..md.mdmmd.m..l', 'mm.md.mdmd.md.lm', '.md.ddmddmdmd.m.', '..mddddddddddm..', '...dddddddddd...', '....dddddddd....',
  ], { d, m, l });
};
const clover = (d: number, m: number, l: number): Draw => (b) => {
  for (const [dx, dy] of [[-8, -3], [-2, -6], [4, -2], [-4, 1], [8, -5], [2, 2]]) b.stamp(FX + dx - 2, FY + dy - 2, ['.ml.', 'mlmm', 'mmdm', '.dm.'], { d, m, l });
};
const pebbles = (base: number, list: readonly (readonly [number, number, number])[]): Draw => (b) => stones(b, base, list.map(([dx, dy, w]) => [FX + dx, FY + dy, w] as const));
const mushrooms = (cap: Ramp, at: readonly (readonly [number, number, 0 | 1])[]): Draw => (b) => {
  b.oval(FX, FY + 1, 9, 2.4, 0x26301c, 0.28);
  for (const [dx, dy, big] of at) {
    const art = big ? ['..mllm..', '.mlwllm.', 'mlllllwm', 'dwmlllmd', '.dddddd.', '...ss...', '...sS...', '...sS...'] : ['.mlm.', 'mlwlm', 'ddddd', '..s..', '..S..'];
    b.stamp(FX + dx - (big ? 4 : 2), FY + dy - art.length + 1, art, { d: cap[0], m: cap[1], l: cap[2], w: 0xfff4e0, s: 0xf0e2c4, S: 0xc0aa88 });
  }
};
const fern = (d: number, m: number, l: number): Draw => (b) => {
  b.oval(FX, FY, 11, 3, d, 0.28);
  for (const [a, len] of [[-2.9, 11], [-2.35, 13], [-1.75, 13], [-1.15, 13], [-0.6, 13], [-0.12, 11]]) {
    for (let j = 1; j < len; j++) {
      const u = j / len;
      const [x, y] = [FX + Math.cos(a) * j, FY - 1 + Math.sin(a) * j * 0.8 + u * u * 6];
      b.set(x, y, m);
      if (j % 2) [b.set(x, y - 1, l), b.set(x, y + 1, d)];
    }
  }
};
const twig = (d: number, l: number): Draw => (b) => {
  b.rect(FX - 8, FY + 1, 16, 1, 0x101020, 0.2);
  for (let k = 0; k < 16; k++) b.rect(FX - 8 + k, FY - Math.floor(k / 5), 1, 2, k % 5 === 4 ? l : d);
  b.stamp(FX, FY - 6, ['...l', '..l.', '.d..', 'd...'], { d, l });
};
const crystals = (a: number, c: number): Draw => (b) => {
  b.oval(FX, FY, 9, 4, a, 0.16);
  shards(b, FX, FY + 1, [[-0.55, 8, 4, c, -3], [0.6, 7, 4, c, 3], [0.05, 12, 5, a, 0]]);
};
const FAN = ['...lll...', '.lwPlPwl.', 'lPlPlPlPl', 'PlPwPlPlP', 'pPlPlPlPp', '.pPlPlPp.', '..pPlPp..', '...ppp...', '..dpppd..'];
const SPIRAL = ['..lww....', '.lwPPl...', 'lwPddPl..', 'lPdlPdPl.', 'pPdPPdPPl', '.ppddPPp.', '...pppp..'];
const shell = (art: readonly string[], [d, p, P, l]: Ramp): Draw => (b) => {
  b.oval(FX + 1, FY + 1, art[0].length * 0.55, 2, 0x7a5a34, 0.3);
  b.stamp(FX - (art[0].length >> 1), FY - art.length + 1, art, { d, p, P, l, w: 0xffffff });
};
const starfish = (c: Ramp): Draw => (b) => {
  b.oval(FX + 1, FY, 7.4, 2.8, 0x7a5a34, 0.28);
  for (let y = -8; y <= 8; y++) for (let x = -8; x <= 8; x++) {
    const a = Math.atan2(y, x) + Math.PI / 2;
    const d = Math.hypot(x, y);
    const R = 3.1 + 4.9 * Math.max(0, Math.cos(((((a / TAU) * 5) % 1 + 1.5) % 1 - 0.5) * TAU * 0.5)) ** 4;
    if (d > R) continue;
    b.set(FX + x, FY - 5 + y, d > R - 1.1 ? c[x + y > 0 ? 0 : 1] : (x + y * 2) % 4 === 0 && d > 1.5 ? c[3] : c[2]);
  }
};
/** Algas que dejó la marea, tumbadas en la arena. */
const seaweed: Draw = (b) => {
  b.oval(FX, FY - 1, 12, 4, 0x7a5a34, 0.22);
  for (const [dy, p, len] of [[-7, 0.4, 17], [-4, 2.2, 23], [-1, 4.1, 19]]) for (let k = 0; k < len; k++) {
    const [x, y] = [FX - Math.round(len / 2) + k, FY + dy + Math.round(Math.sin(k / 3.4 + p) * 1.7)];
    b.rect(x, y, 1, 2, 0x3c7a5c);
    b.set(x, y, 0x6cb084);
    if (k % 5 === 2) b.stamp(x, k % 10 === 2 ? y - 2 : y + 2, ['.l', 'l.'], { l: k % 10 === 2 ? 0x8cd09c : 0x3c7a5c });
  }
};
const embers: Draw = (b) => {
  for (const [dx, dy, w] of [[-8, -4, 5], [2, -7, 4], [4, 0, 6], [-4, 1, 4]]) {
    b.oval(FX + dx + w / 2, FY + dy, w * 0.9, w * 0.5, 0xff6a1a, 0.18);
    b.rect(FX + dx, FY + dy, w, 1, 0xd8401a);
    b.rect(FX + dx + 1, FY + dy, w - 2, 1, 0xff9a2a);
    b.set(FX + dx + (w >> 1), FY + dy, 0xffe88a);
    b.rect(FX + dx + (dy & 1), FY + dy + 1, w - 1, 1, 0x2a1214, 0.7);
  }
};
const ash: Draw = (b) => {
  const f = blot(FX, FY - 4, 12, 5, 8);
  for (let y = 0; y < DH; y++) for (let x = 0; x < DW; x++) if (f(x, y) > 0 && b.dither(x, y) < f(x, y) * 2.4) b.set(x, y, y < FY - 5 ? 0x9a8a88 : 0x6c5c5c, 0.5);
};
const crack = (c: number, a: number): Draw => (b) => {
  for (const pts of [[[-10, -8], [-5, -6], [-2, -9], [3, -4], [9, -5]], [[-5, -6], [-7, -1]], [[3, -4], [5, 1], [10, 2]]]) for (let i = 0; i + 1 < pts.length; i++) {
    const [[u0, v0], [u1, v1]] = [pts[i], pts[i + 1]];
    const n = Math.max(Math.abs(u1 - u0), Math.abs(v1 - v0));
    for (let j = 0; j <= n; j++) b.set(FX + Math.round(u0 + ((u1 - u0) * j) / n), FY - 2 + Math.round(v0 + ((v1 - v0) * j) / n), c, a);
  }
};
/** Círculo de runas que brilla apagado. */
const rune = (seed: number): Draw => (b) => {
  const [cx, cy] = [FX, FY - 6];
  for (let y = -11; y <= 11; y++) for (let x = -11; x <= 11; x++) {
    const d = Math.hypot(x, y * 1.12);
    if (Math.abs(d - 10) < 0.6) b.set(cx + x, cy + y, 0x9a7ae0, 0.75);
    else if (Math.abs(d - 6.6) < 0.5) b.set(cx + x, cy + y, 0x7a5cc4, 0.6);
    else if (d < 10) b.set(cx + x, cy + y, 0x6a4ab8, 0.14);
  }
  b.stamp(cx - 2, cy - 3, [['..w..', '.w.w.', 'w.w.w', '.w.w.', '..w..', '..w..', '.www.'], ['w...w', '.w.w.', '..w..', 'wwwww', '..w..', '.w.w.', 'w...w']][seed % 2], { w: 0xc8b0ff });
  for (let k = 0; k < 8; k++) b.set(cx + Math.round(Math.cos((k / 8) * TAU) * 8.3), cy + Math.round(Math.sin((k / 8) * TAU) * 7.4), 0xc8b0ff, 0.85);
};
const candle: Draw = (b) => {
  b.oval(FX, FY - 1, 12, 5, 0xffc860, 0.14);
  for (const [dx, h] of [[-5, 6], [0, 9], [5, 4]]) {
    b.rect(FX + dx - 1, FY - h, 3, h, 0xe6dcc8);
    b.rect(FX + dx + 1, FY - h, 1, h, 0xb0a08c);
    b.rect(FX + dx - 2, FY, 5, 1, 0xc8bca4);
    b.stamp(FX + dx - 1, FY - h - 4, ['.o.', 'oyo', 'oyo', '.k.'], { o: 0xff9a3a, y: 0xfff0a0, k: 0x3a2a30 });
  }
};
const LEAF = [['....l...', '.l.lm.l.', '.lmlmlm.', 'lmmlmmml', '.mmlmmd.', '..mldd..', '...d....', '...d....'], ['..lll..', '.lmmml.', 'lmmlmmd', '.mlmmd.', '..mdd..', '..d....', '.d.....']];
const leaves = (list: readonly (readonly [number, number, number, Ramp])[]): Draw => (b) => {
  for (const [dx, dy, k, c] of list) {
    b.oval(FX + dx + 4, FY + dy, 4, 1.4, 0x20242e, 0.2);
    b.stamp(FX + dx, FY + dy - 7, LEAF[k], { d: c[0], m: c[1], l: c[2] });
  }
};
const FALL: readonly Ramp[] = [[0x9c4420, 0xd87030, 0xffa858], [0x7c5a2a, 0xa88444, 0xcca868], [0x8a2c28, 0xc44a38, 0xf08060]];
const snowMound: Draw = (b) => {
  for (let x = -12; x <= 12; x++) {
    const h = Math.round(Math.sqrt(1 - (x / 12.6) ** 2) * 6 + Math.sin(x * 0.7) * 0.8);
    for (let k = 0; k < h; k++) b.set(FX + x, FY - k, k > h - 2 || x < -4 ? 0xffffff : k > h * 0.45 ? 0xeaf3fc : 0xc6daf0);
    b.set(FX + x + 1, FY + 1, 0x8aa8d0, 0.4);
  }
};
/** Huellas de Pokémon que cruzan la nieve. */
const prints: Draw = (b) => {
  for (const [dx, dy] of [[-11, 2], [-6, -3], [0, 1], [5, -4], [10, 0]]) b.stamp(FX + dx - 2, FY + dy - 5, ['a.a.a', '.aaa.', 'aaaaa', '.bbb.'], { a: 0xb4cce6, b: 0xffffff });
};
const petals = (list: readonly (readonly [number, number, number])[]): Draw => (b) => {
  for (const [dx, dy, k] of list) b.stamp(FX + dx, FY + dy, k ? ['.l', 'ml'] : ['ll', '.m'], { l: 0xffdcee, m: 0xeea6cc });
};
const driftwood: Draw = (b) => {
  b.rect(FX - 10, FY + 1, 21, 1, 0x7a5a34, 0.3);
  for (let k = 0; k < 20; k++) {
    const y = FY - 3 + Math.round(Math.sin(k / 6) * 1.6);
    b.rect(FX - 10 + k, y, 1, 4, 0xa89478);
    b.set(FX - 10 + k, y, 0xd8c8ac);
    b.set(FX - 10 + k, y + 3, 0x7c6a54);
    if (k % 6 === 3) b.set(FX - 10 + k, y + 1, 0x7c6a54);
  }
  b.stamp(FX + 4, FY - 9, ['..l', '.l.', 'ad.', 'a..'], { l: 0xd8c8ac, a: 0xa89478, d: 0x7c6a54 });
};

const T1 = [[-6, 0], [1, -4], [6, 1]] as const;
const T2 = [[-7, -2], [-1, 1], [4, -4], [8, 1]] as const;
/** Detalles de cada bioma; los de más arriba salen igual de a menudo que los de abajo, así que lo corriente va repetido. */
export const DECALS: Record<string, readonly { draw: Draw; shiny?: boolean }[]> = {
  bosque: [
    { draw: flowers('daisy', 0xffffff, 0xd8e4f0, 0xffd84a, T1) }, { draw: flowers('poppy', 0xff7a5c, 0xe0403c, 0x5a1a2a, T2) }, { draw: flowers('star', 0xffe678, 0xf4b83a, 0xe07a20, T1) }, { draw: flowers('bell', 0xb8a0ff, 0x8468dc, 0x8468dc, T2) },
    { draw: tuft(0x357a3c, 0x4c9c44, 0x8cd062) }, { draw: tuft(0x357a3c, 0x4c9c44, 0x8cd062) }, { draw: clover(0x3c8442, 0x55a24a, 0x7cc45c) }, { draw: pebbles(0x9c988c, [[-7, -1, 5], [0, -4, 4], [2, 0, 6], [9, -2, 3]]) }, { draw: fern(0x2f7440, 0x4a9a48, 0x84c860) },
  ],
  pantano: [
    { draw: mushrooms([0x8a2c28, 0xc44438, 0xec7058], [[-5, 0, 1], [3, 1, 0], [7, -2, 0]]) }, { draw: mushrooms([0x6a4a30, 0x9c7448, 0xc8a06a], [[4, 0, 1], [-4, 1, 0], [-8, -1, 0]]) }, { draw: tuft(0x4c5e2c, 0x6a803a, 0x9cac58) }, { draw: tuft(0x4c5e2c, 0x6a803a, 0x9cac58) },
    { draw: fern(0x465a2e, 0x66803c, 0x94a854) }, { draw: pebbles(0x84806c, [[-6, -2, 5], [1, 0, 4], [6, -3, 5]]) }, { draw: twig(0x5a4630, 0x8a7050) }, { draw: clover(0x566c30, 0x728a40, 0x94a854) },
  ],
  cueva: [
    { draw: pebbles(0x9a7e5c, [[-8, -1, 5], [-1, -4, 4], [2, 0, 6], [9, -3, 3]]) }, { draw: pebbles(0x8c7252, [[-5, 0, 6], [3, -3, 4], [7, 1, 3]]) }, { draw: crystals(0x7ca8f0, 0xb49af4), shiny: true }, { draw: crack(0x5a4226, 0.4) }, { draw: crack(0x5a4226, 0.4) }, { draw: (b) => gravel(b, 5, 0xb49a72) },
  ],
  volcan: [
    { draw: embers, shiny: true }, { draw: embers, shiny: true }, { draw: ash }, { draw: pebbles(0x5a4644, [[-7, -1, 5], [0, -4, 4], [3, 0, 6], [10, -2, 3]]) }, { draw: pebbles(0x4e3c3c, [[-4, 0, 6], [4, -3, 4]]) }, { draw: crack(0x140808, 0.5) },
  ],
  mar: [
    { draw: shell(FAN, [0xb06a7c, 0xe094a4, 0xf6bcc2, 0xffe4e2]), shiny: true }, { draw: shell(SPIRAL, [0x9c6a4a, 0xcc9a68, 0xecc894, 0xfff0d0]), shiny: true }, { draw: starfish([0xb84a28, 0xe07038, 0xf89850, 0xffd090]) }, { draw: seaweed }, { draw: pebbles(0xb8a488, [[-7, -1, 4], [-1, -3, 3], [3, 0, 5], [9, -2, 3]]) }, { draw: driftwood }, { draw: shell(FAN, [0x8a78b0, 0xb4a4d8, 0xd6ccf0, 0xf4f0ff]), shiny: true },
  ],
  torre: [{ draw: rune(0), shiny: true }, { draw: rune(1), shiny: true }, { draw: crack(0x3c2c58, 0.4) }, { draw: crack(0x3c2c58, 0.4) }, { draw: candle }, { draw: pebbles(0x9a8cb4, [[-6, -1, 5], [1, -3, 4], [5, 0, 5]]) }],
  ciudad: [
    { draw: leaves([[-10, 0, 0, FALL[0]], [1, 2, 1, FALL[1]]]) }, { draw: leaves([[-6, 1, 1, FALL[2]], [3, -3, 0, FALL[1]]]) }, { draw: leaves([[-4, 0, 0, FALL[1]]]) }, { draw: crack(0x3c4254, 0.42) }, { draw: tuft(0x3c7446, 0x569250, 0x8cbc68) }, { draw: pebbles(0x8c94a4, [[-5, -1, 5], [2, -3, 3], [5, 0, 4]]) },
  ],
  nieve: [{ draw: snowMound }, { draw: snowMound }, { draw: prints }, { draw: pebbles(0xa4b4cc, [[-7, -1, 5], [0, -4, 4], [3, 0, 6]]) }, { draw: twig(0x6a5a5c, 0xa8a0a8) }, { draw: crack(0x7a9cc4, 0.4) }],
  cumbre: [
    { draw: pebbles(0x9c8cc0, [[-7, -1, 5], [0, -4, 4], [3, 0, 6], [10, -2, 3]]) }, { draw: tuft(0x4c7a64, 0x6a9c7a, 0xa4d0a0) }, { draw: flowers('star', 0xffffff, 0xd4dcff, 0xffd84a, T1, { d: 0x4c7a64, m: 0x6a9c7a, l: 0xa4d0a0 }) }, { draw: crystals(0x9cd4ff, 0xd0a8ff), shiny: true }, { draw: petals([[-10, -2, 0], [-5, -7, 1], [0, 1, 0], [5, -5, 1], [9, 0, 0], [-2, -10, 1]]) }, { draw: petals([[-7, 1, 1], [2, -3, 0], [8, -7, 1], [-1, -8, 0]]) },
  ],
};
/** Un detalle suelto; se apoya en el centro de la séptima fila empezando por abajo (`DECAL_FOOT`). */
export function decalPixels(biome: string, i: number, base: number): Painted {
  const b = new Board(DW, DH);
  (DECALS[biome] ?? DECALS.bosque)[i].draw(b, base);
  return out(b);
}
export const DECAL_FOOT = FY / DH;
