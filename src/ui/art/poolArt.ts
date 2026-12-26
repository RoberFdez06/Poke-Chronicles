// Fosos y charcas de las salas, pintados píxel a píxel casilla a casilla: cada una mira a sus ocho vecinas y así las que
// se tocan forman una sola mancha de orilla irregular y esquinas redondas. Un píxel son 1,25 unidades del mundo.
// Sin Phaser: se prueba con node --test.
import { Board, clamp, type Painted } from './board.ts';
import { BIOME_OF } from './arenaObstacles.ts';
import { FLAMES } from './obstacleParts.ts';
import { mixColor } from './tint.ts';

type Ramp = readonly number[];
export interface PoolLook { id: string; colors: { floor: number; hole: number; puddle: number } }

/** Lado de una casilla y lo que sobresale su dibujo por cada lado (la orilla pisa el suelo de al lado). */
const T = 32;
export const POOL_MARGIN = 8;
export const POOL_SIZE = T + POOL_MARGIN * 2;
const M = POOL_MARGIN;
/** Alcance del redondeo de las esquinas. */
const R = 12;
/** Hasta dónde se calcula por encima de la casilla (para saber lo hondo que cae la pared de un foso). */
const UP = 20;

export type Grid = readonly (readonly string[])[];
/** Lados de la sala sin pared, por los que el suelo sigue en la sala de al lado. */
export interface OpenSides { up?: boolean; down?: boolean; left?: boolean; right?: boolean }

/**
 * Las nueve casillas de alrededor (la del centro incluida) que son del mismo tipo, en bits. Lo que cae al otro lado de
 * una pared cuenta como más de lo mismo (el agua llega hasta ella); por un lado abierto, no.
 */
export function around(grid: Grid, x: number, y: number, open: OpenSides = {}): number {
  const c = grid[y][x];
  const at = (i: number, j: number) => {
    if (j < 0 ? open.up : j >= grid.length && open.down) return undefined;
    if (i < 0 ? open.left : i >= grid[0].length && open.right) return undefined;
    return grid[clamp(j, 0, grid.length - 1)][clamp(i, 0, grid[0].length - 1)];
  };
  let m = 0;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (at(x + i, y + j) === c) m |= 1 << ((j + 1) * 3 + i + 1);
  return m;
}

// Azar que se repite cada dos casillas, así que la orilla de una sigue en la de al lado
const N = new Board(T * 2);
const wide = N.noise(5, 6);
const fine = N.noise(6, 16);
const slow = N.noise(7, 4, 8);
/** Placas que se tocan: a qué distancia queda cada píxel de la junta más cercana y de qué placa es. */
const floes = (() => {
  const S = T * 2;
  const pts = N.scatter(5, 5, 9, 31);
  const [gap, who] = [new Float32Array(S * S), new Uint8Array(S * S)];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    let [a, b, k] = [1e9, 1e9, 0];
    for (const p of pts) for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) {
      const d = Math.hypot(x + 0.5 - p.x - dx, (y + 0.5 - p.y - dy) * 1.25);
      if (d < a) [b, a, k] = [a, d, p.i];
      else if (d < b) b = d;
    }
    gap[y * S + x] = b - a;
    who[y * S + x] = k;
  }
  return (x: number, y: number) => ({ gap: gap[N.wrap(y) * S + N.wrap(x)], who: who[N.wrap(y) * S + N.wrap(x)] });
})();

/** Cuánto cubre a cada píxel una casilla corrida -1, 0 o 1 sitios: su parte a lo ancho y a lo alto. */
const cover = (t: number) => clamp((t + R) / (2 * R), 0, 1) - clamp((t - T + R) / (2 * R), 0, 1);
const COVER = [-1, 0, 1].map((i) => Float64Array.from({ length: T + M * 2 + UP + 2 }, (_, k) => cover(k - UP + 0.5 - i * T)));
type Zone = ReturnType<typeof shape>;
let last: { key: string; zone: Zone } | undefined;
/** Lo dentro que queda cada píxel (negativo, fuera) y si le toca pintarlo a esta casilla. Se guarda la última: los momentos de una charca salen seguidos. */
function zone(mask: number, ox: number, oy: number, rough: number): Zone {
  const key = `${mask}-${ox}-${oy}-${rough}`;
  if (last?.key !== key) last = { key, zone: shape(mask, ox, oy, rough) };
  return last.zone;
}
function shape(mask: number, ox: number, oy: number, rough: number) {
  const on = (i: number, j: number) => (mask >> ((j + 1) * 3 + i + 1)) & 1;
  const w = T + M * 2 + 2;
  const h = T + M + UP + 1;
  const field = new Float32Array(w * h);
  // Lo que falta hasta la orilla de arriba, bajando por cada columna
  const above = new Uint8Array(w * h);
  const cells = [-1, 0, 1].flatMap((j) => [-1, 0, 1].filter((i) => on(i, j)).map((i) => [COVER[i + 1], COVER[j + 1]] as const));
  for (let y = -UP; y < h - UP; y++) for (let x = -M - 1; x < w - M - 1; x++) {
    let f = 0;
    for (let k = 0; k < cells.length; k++) f += cells[k][0][x + UP] * cells[k][1][y + UP];
    const bump = (wide(x + ox, y + oy) - 0.5) * rough + (fine(x + ox, y + oy) - 0.5) * rough * 0.6;
    const at = (y + UP) * w + x + M + 1;
    field[at] = (f - 0.5) * 2 * R + (f > 0.98 ? 0 : bump);
    above[at] = y === -UP ? UP : Math.min(UP, field[at - w] <= 0 ? 1 : above[at - w] + 1);
  }
  const d = (x: number, y: number) => field[clamp(y + UP, 0, h - 1) * w + clamp(x + M + 1, 0, w - 1)];
  /** La orilla que pisa una casilla ajena la pinta una sola de las que la tocan (si no, lo transparente saldría doble). */
  const mine = (x: number, y: number) => {
    const [ci, cj] = [Math.floor(x / T), Math.floor(y / T)];
    if (!ci && !cj) return true;
    if (on(ci, cj)) return false;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (on(i, j) && x >= i * T - M && x < i * T + T + M && y >= j * T - M && y < j * T + T + M) return !i && !j;
    return false;
  };
  /** Píxeles que hay hasta la orilla de arriba (`UP` si queda lejos). */
  const drop = (x: number, y: number) => above[(y + UP) * w + x + M + 1];
  return { d, mine, drop, full: mask === 511 };
}

// --- Fosos ---

interface Pit {
  /** Pared, de la sombra a la luz. */
  face: Ramp;
  /** Fondo, de lo más hondo a la boca. */
  deep: Ramp;
  /** Borde: contorno, cuerpo y canto a la luz. */
  rim: Ramp;
  /** Hierba o nieve que cuelga por encima de la pared: sombra, medio y luz. */
  hang?: Ramp;
  bricks?: true;
}
const PITS: Record<string, Pit> = {
  bosque: { face: [0x2e2016, 0x46301f, 0x62442a, 0x805c38, 0x9c764a], deep: [0x0c0a0c, 0x140f10, 0x1f1714], rim: [0x2c5a34, 0x5a9a4c, 0x84c464], hang: [0x2f7440, 0x4c9c44, 0x9cd870] },
  pantano: { face: [0x221e14, 0x38301e, 0x50462a, 0x6a5e38, 0x847648], deep: [0x10140c, 0x1a2212, 0x26321a], rim: [0x3c4826, 0x6c7e3e, 0x9cac5c], hang: [0x465628, 0x6a803a, 0xa8b85e] },
  cueva: { face: [0x2e2218, 0x4a3826, 0x6a5238, 0x8c6e4c, 0xac8c64], deep: [0x0a0708, 0x130d0c, 0x1e1512], rim: [0x4a3826, 0xa88a62, 0xe0c69a] },
  volcan: { face: [0x1c1012, 0x32201f, 0x4c3230, 0x6a4a44, 0x8a645a], deep: [0x2a0a08, 0x3c100a, 0x240c0c], rim: [0x1c1214, 0x6a524e, 0x9a807a] },
  mar: { face: [0x5c4a34, 0x86704c, 0xb0966a, 0xd0b684, 0xe8d29c], deep: [0x0c3c6c, 0x14528a, 0x1e6ca8], rim: [0xa88a5a, 0xe2c888, 0xfff0c0] },
  torre: { face: [0x1a1230, 0x2c2048, 0x443464, 0x5e4c84, 0x7c68a4], deep: [0x0a0618, 0x140c2a, 0x201440], rim: [0x2c2048, 0x8874b0, 0xcfc0ec], bricks: true },
  ciudad: { face: [0x1e2230, 0x323848, 0x4a5266, 0x666f86, 0x868fa6], deep: [0x0a0c14, 0x12151f, 0x1c212e], rim: [0x2c3244, 0x8e96aa, 0xdce0ea], bricks: true },
  nieve: { face: [0x2c5684, 0x4478aa, 0x669cca, 0x8cc0e4, 0xb8e0f6], deep: [0x0c1c36, 0x142a4c, 0x1e3c66], rim: [0x7c9cc4, 0xe4eef8, 0xffffff], hang: [0xa8c4e4, 0xe0ecf8, 0xffffff] },
  // Arenas de jefe: cámara de arenisca, vacío estrellado, mundo distorsión y claros entre las nubes
  ruinas: { face: [0x3a2c1c, 0x584630, 0x7a6444, 0x9c845c, 0xbca278], deep: [0x0c0806, 0x16100a, 0x221810], rim: [0x4a3a28, 0xb49a72, 0xf0dcb4], bricks: true },
  espacio: { face: [0x3a1c6c, 0x5c3098, 0x8848c4, 0xb870e0, 0xf0b0ff], deep: [0x06040f, 0x100a26, 0x1c1040], rim: [0x4a2480, 0xc070e0, 0xffd8ff] },
  distorsion: { face: [0x1a1228, 0x2c2240, 0x42365a, 0x5c4e76, 0x7a6c94], deep: [0x100620, 0x220c40, 0x3a1468], rim: [0x1c1428, 0x6a5c84, 0xb0a2c8] },
  cielo: { face: [0x7ca4d8, 0x98bce8, 0xb4d2f2, 0xd0e4fa, 0xecf6ff], deep: [0x3c80c8, 0x5098d8, 0x68aee4], rim: [0x9cc0ea, 0xdcebfb, 0xffffff], hang: [0xb4d2f2, 0xe8f3fd, 0xffffff] },
  cumbre: { face: [0x34245a, 0x4e3a7c, 0x6c569e, 0x8e78bc, 0xb29ed6], deep: [0x5470c0, 0x7c94d8, 0xa8b8ec], rim: [0x4e3a7c, 0xa892cc, 0xf0e6ff] },
};

/** Lo que se ve en el fondo de un foso, lejos de la pared. `z`: qué tan metido está. */
function depths(id: string, x: number, y: number, z: number, p: Pit): number {
  const n = slow(x, y);
  const m = fine(x, y);
  const s = N.speck(x, y, 3);
  const at = N.step(n * 3.2 - 0.6 + Math.max(0, 9 - z) * 0.14, x, y, 2, 0.8);
  if (id === 'volcan') {
    // Río de lava allá abajo, con placas de costra
    const v = (n * 0.6 + m * 0.4) * 7 - 1.4 + Math.min(0, z - 9) * 0.4;
    return v < 1.6 ? p.deep[N.step(v, x, y, 1, 0.8)] : [0xa82410, 0xe04a18, 0xff8a28, 0xffc850, 0xffeea0][N.step(v - 1.6, x, y, 4, 0.6)];
  }
  if (id === 'cumbre') {
    // Cielo y nubes: la sala está en lo alto
    const v = (n * 0.72 + m * 0.28) * 9 - 2.6;
    return [p.deep[0], p.deep[1], p.deep[2], 0xd8d4f8, 0xf6f0ff, 0xffffff][N.step(v, x, y, 5, 0.6)];
  }
  if (id === 'cielo') {
    // La tierra, muy abajo: mar, costas verdes y alguna nube
    const g = n * 0.6 + m * 0.4;
    const c = slow(x + 17, y + 40) * 0.7 + fine(x, y + 9) * 0.3;
    return c > 0.66 ? (c > 0.7 ? 0xffffff : 0xd8ecfc) : g > 0.56 ? [0x5ca468, 0x74b878, 0xa0cc8c][N.step((g - 0.56) * 16, x, y, 2, 0.7)] : g > 0.535 ? 0xe4dca8 : p.deep[at];
  }
  if (id === 'espacio') {
    // Nebulosa y estrellas
    const g = n * 0.6 + m * 0.4;
    return s > 0.986 ? 0xffffff : s > 0.972 ? 0xb8a8ff : g > 0.58 ? [0x3a1868, 0x5c2488, 0x8c3ca4][N.step((g - 0.58) * 13, x, y, 2, 0.8)] : p.deep[at];
  }
  if (id === 'distorsion') {
    const g = Math.sin((slow(x, y) * 3.2 + wide(x, y) * 1.6) * Math.PI * 2);
    return s > 0.992 ? 0xe0a8ff : g > 0.72 ? 0x7a30c0 : g > 0.45 ? 0x4c1c84 : p.deep[N.step(g + 1.2, x, y, 2, 0.8)];
  }
  if (id === 'mar') return s > 0.985 ? 0xc8f0ff : (Math.round(y + Math.sin(x / 5) * 1.6) % 11 === 0 && m > 0.5) ? 0x5cb0e0 : p.deep[at];
  if (id === 'torre') return s > 0.988 ? 0xf0e4ff : n > 0.66 && N.dither(x, y) < (n - 0.62) * 3 ? 0x5a3c9c : p.deep[at];
  if (id === 'nieve') return s > 0.99 ? 0xe4f8ff : (x + y * 2) % 37 < 2 && m > 0.45 ? 0x3c6ca4 : p.deep[at];
  if (id === 'pantano') return n > 0.6 && N.dither(x, y) < (n - 0.56) * 3.2 ? 0x3e5a26 : p.deep[at];
  if (id === 'cueva') return s > 0.991 ? 0x8cd0ff : p.deep[at];
  return p.deep[at];
}

/** Casilla de foso. (ox, oy): 0 o 32, según si la columna y la fila son pares, para que el dibujo no se repita en cada una. */
export function pitPixels(look: PoolLook, mask: number, ox: number, oy: number): Painted {
  const p = PITS[look.id] ?? PITS[BIOME_OF[look.id]] ?? PITS.bosque;
  const b = new Board(POOL_SIZE, POOL_SIZE, true);
  const z = zone(mask, ox, oy, p.bricks ? 1.2 : 4.5);
  const H = 15;
  for (let y = -M; y < T + M; y++) for (let x = -M; x < T + M; x++) {
    if (!z.mine(x, y)) continue;
    const d = z.d(x, y);
    const [wx, wy] = [x + ox, y + oy];
    const s = N.speck(wx, wy, 1);
    let c: number;
    let a = 1;
    if (d <= 0) {
      if (d < -7) continue;
      // Canto: claro en la orilla de abajo, que mira a la luz; oscuro en la de arriba
      const low = z.d(x, y - 3) > 0;
      const high = z.d(x, y + 2) > 0;
      if (p.hang) {
        if (d > -1.6) c = high ? p.hang[2] : low ? p.hang[1] : p.rim[0];
        else if (d > -4.4 && N.speck(wx, wy >> 1, 2) > 0.36) c = s > 0.7 ? p.rim[2] : p.rim[1];
        else [c, a] = [p.rim[0], d > -4.4 ? 0.5 : 0.2];
      } else if (d > -4.6) {
        // Bordillo de piedra o de arena, partido en trozos
        const seam = look.id !== 'mar' && (low || high ? (wx + ((wy >> 4) & 1) * 5) % 13 === 0 : wy % 13 === 0);
        c = d > -1.2 ? p.rim[0] : seam ? p.rim[0] : d < -3.6 || low ? p.rim[2] : s > 0.86 ? mixColor(p.rim[1], p.rim[0], 0.35) : p.rim[1];
      } else [c, a] = [p.rim[0], d > -6 ? 0.42 : 0.18];
    } else {
      const k = z.drop(x, y);
      const streak = (N.speck(wx >> 1, 5, 4) - 0.5) * 1.5 + (N.speck(wx, wy >> 2, 5) - 0.5) * 1.1;
      const deepAt = H + (N.speck(wx >> 1, 9, 6) - 0.5) * 5;
      const fringe = p.hang ? 2 + Math.floor(N.speck(wx, 11, 7) * (look.id === 'nieve' ? 5 : 6)) : 0;
      if (k <= fringe) c = p.hang![k >= fringe - 1 ? 0 : k === 1 ? 2 : 1];
      else if (k === fringe + 1) c = p.face[0];
      else if (k < deepAt) {
        let v = 4.1 - ((k - fringe) / H) * 3.4 + streak * 0.7;
        if (p.bricks) {
          const row = Math.floor(k / 5);
          v = 3.8 - (k / H) * 3 + (k % 5 === 0 || (wx + row * 5) % 11 === 0 ? -1.6 : k % 5 === 1 ? 0.7 : 0) + (s - 0.5) * 0.6;
        } else if ((k + Math.round(Math.sin(wx / 5) * 1.4)) % 6 === 0) v -= 1;
        c = p.face[N.step(v, wx, wy, 4, 0.5)];
      } else if (k < deepAt + 2) c = look.id === 'volcan' ? 0x5c1a10 : mixColor(p.face[0], p.deep[0], 0.5);
      else {
        // Paredes de los lados: en sombra la de la izquierda y con algo de luz la de la derecha
        const left = z.d(x - 4, y) <= 0;
        const right = z.d(x + 4, y) <= 0;
        const base = z.d(x, y + 2) <= 0;
        c = base ? mixColor(p.face[0], p.deep[0], 0.4) : left ? p.face[z.d(x - 2, y) <= 0 ? 1 : 0] : right ? p.face[z.d(x + 2, y) <= 0 ? 3 : 1] : depths(look.id, wx, wy, Math.min(d, k - 8), p);
      }
    }
    b.set(x + M, y + M, c, a);
  }
  // La hierba (o la nieve) del borde de abajo asoma por encima del hueco
  if (p.hang) for (let x = 0; x < T; x++) for (let y = 0; y < T + 4; y++) {
    if (!(z.d(x, y) > 0 && z.d(x, y + 1) <= 0 && z.mine(x, y + 1))) continue;
    const h = 1 + Math.floor(N.speck(x + ox, 15, 8) * (look.id === 'nieve' ? 2 : 5));
    for (let k = 0; k < h; k++) b.set(x + M, y + M - k, p.hang[k === h - 1 ? 2 : k > 0 ? 1 : 0]);
  }
  return { w: b.s, h: b.h, px: b.px };
}

// --- Charcas ---

export const POND_FRAMES = 4;
interface Pond {
  /** De la orilla al centro. */
  t: Ramp;
  /** Brillo de las ondas y espuma del borde. */
  wave: number;
  foam: number;
  /** Tierra mojada alrededor. */
  bank: number;
  /** Placa lisa que resbala (hielo o cristal), en vez de agua. */
  slick?: true;
}
const PONDS: Record<string, Pond> = {
  bosque: { t: [0x8cd4ec, 0x5cb4e0, 0x3c90d0, 0x2c74b8], wave: 0xd8f6ff, foam: 0xf4ffff, bank: 0x4c7c3c },
  cueva: { t: [0x7cd0d0, 0x48a4b4, 0x2c7c98, 0x1e5c7c], wave: 0xc8fff4, foam: 0xe8fffa, bank: 0x7a5c3c },
  mar: { t: [0xa0f0e4, 0x5cd4dc, 0x38b0d8, 0x2890c8], wave: 0xe8ffff, foam: 0xffffff, bank: 0xc09a5c },
  volcan: { t: [0xd03c18, 0xf4681c, 0xff9a30, 0xffc850], wave: 0xfff4b8, foam: 0x5c1a10, bank: 0xff5a1a },
  torre: { t: [0xa890dc, 0x8a6ccc, 0x7050b8, 0x583c9c], wave: 0xe8dcff, foam: 0xd0bcf4, bank: 0x6a50a8 },
  ciudad: { t: [0xb4d0e4, 0x8cb0cc, 0x6c94b8, 0x547ca4], wave: 0xf4fcff, foam: 0xe4f0f8, bank: 0x5a6278 },
  nieve: { t: [0x7cc0e8, 0x4c94cc, 0x3478b4, 0x285f98], wave: 0xd4f0ff, foam: 0xffffff, bank: 0x8cb0d8 },
  pantano: { t: [0xa880c4, 0x8860a8, 0x6c488c, 0x543672], wave: 0xe0c0f4, foam: 0xc8a4dc, bank: 0x4a4a28 },
  // Arenas de jefe. Las tres últimas son las casillas especiales: hielo que resbala, cristal psíquico y brasas sagradas
  oceano: { t: [0x58d0ec, 0x2ca0d4, 0x1c74b4, 0x145090], wave: 0xc8f4ff, foam: 0xf4ffff, bank: 0x123c60 },
  tormenta: { t: [0x86a4c0, 0x64809e, 0x4a647f, 0x354a62], wave: 0xd8e8f8, foam: 0xb8cce0, bank: 0x1c2530 },
  placa: { t: [0x8cc8ec, 0xa8dcf6, 0xc4ecfc, 0xe0f8ff], wave: 0xffffff, foam: 0xffffff, bank: 0x6ca4d0, slick: true },
  cristal: { t: [0xc060d0, 0xd884e4, 0xeca8f4, 0xfccfff], wave: 0xffffff, foam: 0xffe8ff, bank: 0x4c1c60, slick: true },
  brasas: { t: [0x4c1810, 0x7c2814, 0xb44418, 0xe87424], wave: 0xffb848, foam: 0x2c1210, bank: 0xff7a1f },
  cumbre: { t: [0xf0c0f0, 0xd098e8, 0xac7cdc, 0x8c60c8], wave: 0xfff0ff, foam: 0xffffff, bank: 0x7c62a8 },
};
const LILY = ['..kkkk..', '.kGGgGk.', 'kGGGg..k', 'kGgGGg.k', '.kGgGGk.', '..kkkk..'];
const BUBBLE = [['....', '.oo.', '.oo.', '....'], ['.oo.', 'oWho', 'ohho', '.oo.'], ['.oo.', 'oW.o', 'o..o', '.oo.'], ['o..o', '....', '....', 'o..o']];

/** Casilla de charca en uno de sus cuatro momentos. */
export function pondPixels(look: PoolLook, mask: number, ox: number, oy: number, frame: number): Painted {
  const id = PONDS[look.id] ? look.id : BIOME_OF[look.id] ?? 'bosque';
  const p = PONDS[id];
  const b = new Board(POOL_SIZE, POOL_SIZE, true);
  const z = zone(mask, ox, oy, 5);
  const hot = id === 'volcan' || id === 'brasas';
  const mist = id === 'torre';
  const f = frame % POND_FRAMES;
  const odd = (ox + oy) % 64 === 0;
  for (let y = -M; y < T + M; y++) for (let x = -M; x < T + M; x++) {
    if (!z.mine(x, y)) continue;
    const d = z.d(x, y);
    const [wx, wy] = [x + ox, y + oy];
    const s = N.speck(wx, wy, 11);
    if (d <= 0) {
      // Orilla mojada (o, en la lava, tierra que arde)
      if (d > -2) b.set(x + M, y + M, hot ? 0x2c1410 : p.bank, mist ? 0.3 : hot ? 0.9 : 0.62);
      else if (d > -5.5 && N.dither(wx, wy) > (-d - 2) / 3.5) b.set(x + M, y + M, p.bank, hot ? 0.32 : 0.28);
      continue;
    }
    const k = z.drop(x, y);
    const low = z.d(x, y + 2) <= 0;
    // Ondas: rayas cortas que se corren un poco en cada momento
    const row = Math.floor(wy / 6);
    const at = (((wx + row * 23 + f * 2 - (row & 1) * f * 4) % 32) + 32) % 32;
    const len = 5 + ((row * 7) % 6);
    const line = wy % 6 === 3 - (at > 1 && at < len - 2 ? 1 : 0) && at < len && slow(wx, wy) > 0.34;
    let v = (d - 1) / 3.4 + (fine(wx + f * 1.5, wy) - 0.5) * 1.3 + (slow(wx, wy) - 0.5) * 1.2;
    let c = p.t[N.step(v, wx, wy, 3, 0.7)];
    if (p.slick) {
      // Placa lisa: canto grueso, vetas y un brillo en diagonal que la recorre
      const gleam = (((wx + wy - f * 16) % 64) + 64) % 64;
      const edge = k <= 2 ? -1 : low ? 3 : d < 2.4 ? 2.4 : 0;
      c = edge < 0 ? mixColor(p.t[0], p.bank, 0.45) : edge > 0 ? p.t[Math.round(edge)] : (gleam < 4 || (gleam > 7 && gleam < 9)) && slow(wx, wy) > 0.42 ? p.wave : p.t[N.step(1.2 + (slow(wx, wy) - 0.5) * 2.4 + (floes(wx, wy).gap < 0.7 && wide(wx, wy) > 0.5 ? 1.6 : 0), wx, wy, 3, 0.7)];
    } else if (hot) {
      // La lava alumbra en el centro y lleva costra encima
      v = 1 + (slow(wx + f * 2, wy) * 0.65 + fine(wx, wy + f) * 0.35 - 0.5) * 6 + Math.min(1.2, d / 7);
      c = d < 2.2 ? p.foam : v < 0 ? 0x7a2014 : p.t[N.step(v, wx, wy, 3, 0.7)];
      if (line && v > 1.6) c = p.wave;
    } else if (id === 'nieve') {
      // Placas de hielo sueltas en el agua, con el canto en sombra
      const q = floes(wx, wy);
      const ice = (e: { gap: number; who: number }) => e.gap > 3 && e.who % 5 !== 1;
      if (ice(q) && d > 3.5) c = !ice(floes(wx, wy + 1)) || !ice(floes(wx, wy + 2)) ? 0x9cc4e8 : !ice(floes(wx, wy - 1)) || (wx + wy + q.who * 7) % 23 < 2 ? 0xffffff : q.who % 2 ? 0xe0f2fc : 0xd0e8f8;
      else if (line) c = p.wave;
    } else if (mist) {
      // Jirones que se enroscan y avanzan
      const q = wide(wx + f * 2 + Math.sin(wy / 6) * 5, wy + Math.sin(wx / 9) * 4) * 0.62 + fine(wx + f * 3, wy) * 0.38;
      const v2 = Math.min(3, d / 3) - 0.6 + (q - 0.5) * 5;
      c = q < 0.3 ? p.foam : p.t[N.step(v2, wx, wy, 3, 0.9)];
      if (s > 0.99) c = 0xffffff;
    } else if (line && k > 5) c = p.wave;
    // Ribazo en sombra arriba y espuma abajo
    if (!hot && !mist && !p.slick) {
      if (k <= 2) c = mixColor(p.t[3], 0x101828, 0.35);
      else if (k <= 4) c = p.t[3];
      else if (low && (s > 0.3 || id === 'mar')) c = p.foam;
      else if (d < 2) c = p.t[0];
    }
    b.set(x + M, y + M, c, mist ? clamp(0.35 + d / 7, 0, 0.94) : 1);
  }
  // Llamas sagradas que bailan sobre las brasas
  if (id === 'brasas') for (const [x, y, q] of odd ? [[3, 20, 0], [17, 27, 2]] : [[15, 18, 1], [5, 29, 3]]) if (z.d(x + 4, y) > 1) b.stamp(M + x, M + y - 12, FLAMES[(f + q) % 4], { r: 0xe84818, o: 0xffa030, y: 0xffe470, w: 0xfff8c8, W: 0xffffff });
  // Un detalle en algunas casillas: nenúfar, burbuja o destello
  const inner = z.d(16, 16) > 9;
  if (inner && id === 'bosque' && odd) {
    b.stamp(M + 12, M + 15, LILY, { k: 0x1c5a3c, G: 0x6cc050, g: 0x449c44 });
    if (ox) b.stamp(M + 13, M + 12, ['.p.p.', 'pPpPp', '.pyp.'], { p: 0xff9ac4, P: 0xffdcea, y: 0xffe080 });
  }
  if (inner && (id === 'pantano' || id === 'volcan')) for (const [x, y, q] of [[9, 12, 0], [20, 21, 2], ...(odd ? [[23, 9, 1]] : [])]) b.stamp(M + x, M + y, BUBBLE[(f + q) % 4], hot ? { o: 0xffe08a, W: 0xffffff, h: 0xffc850 } : { o: 0xd8b4f0, W: 0xffffff, h: 0xa880c4 });
  if (inner && (id === 'cumbre' || id === 'cueva') && odd) b.stamp(M + 15, M + 13, [['..W..', '..W..', 'WWWWW', '..W..', '..W..'], ['.....', '..W..', '.WWW.', '..W..', '.....'], ['.....', '.....', '..W..', '.....', '.....'], ['.....', '..W..', '.WWW.', '..W..', '.....']][f], { W: 0xffffff });
  return { w: b.s, h: b.h, px: b.px };
}

// --- Primer golpe del jefe a la sala: grietas que queman y avisos de lo que va a cambiar ---

export const FISSURE_KINDS = 3;
export const FISSURE_FRAMES = 4;
export const FISSURE_SIZE = [40, 44] as const;
/** Grieta abierta en el suelo, con fuego dentro que respira. Ocupa una casilla (de x = 4 a 36, de y = 6 a 38). */
export function fissurePixels(kind: number, frame: number): Painted {
  const b = new Board(...FISSURE_SIZE, true);
  const [w, h] = FISSURE_SIZE;
  // Recorrido quebrado de arriba abajo, y dos ramas cortas
  const at = (y: number) => w / 2 + Math.sin(y / 5 + kind * 2) * 4 + (N.speck(kind, y >> 2, 21) - 0.5) * 7;
  const wide0 = (y: number) => Math.max(0, 5.2 * Math.sin((clamp(y - 5, 0, 34) / 34) * Math.PI) ** 0.6 + (N.speck(kind, y, 22) - 0.5) * 1.8);
  const glow = [0, 0.6, 1, 0.5][frame % 4];
  const depth = new Float32Array(w * h).fill(9);
  for (let y = 5; y < 40; y++) for (let x = 0; x < w; x++) depth[y * w + x] = Math.abs(x + 0.5 - at(y)) - wide0(y);
  for (const [y0, dir, len] of [[14 + kind * 2, 1, 11], [25 - kind, -1, 10]]) for (let k = 0; k < len; k++) {
    const [x, y] = [Math.round(at(y0) + dir * (wide0(y0) + k)), y0 + Math.round((N.speck(k >> 1, kind, 23) - 0.4) * 5)];
    for (let j = -1; j <= 1; j++) if (x >= 0 && x < w) depth[(y + j) * w + x] = Math.min(depth[(y + j) * w + x], Math.abs(j) - (1.4 - k / len));
  }
  const d = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? 9 : depth[y * w + x]);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const v = d(x, y);
    if (v <= 0) {
      const high = d(x, y - 2) > 0;
      b.set(x, y, high ? 0x2a0e0a : [0x8c1c0c, 0xd83c14, 0xff7a20, 0xffb840, 0xfff0a0][b.step(-v * 0.95 + glow * 1.2 - 0.2, x, y, 4, 0.7)]);
    } else if (v < 1.2) b.set(x, y, d(x, y - 1) <= 0 ? 0xc8583a : 0x1c1210, 0.92);
    else if (v < 5.5 && b.dither(x, y) > (v - 1.2) / 4.6) b.set(x, y, 0xff6a1a, 0.2 + glow * 0.14);
  }
  return { w, h, px: b.px };
}

export type Warn = 'grieta' | 'charco' | 'escombro';
export const WARN_COLOR: Record<Warn, number> = { grieta: 0xff6a30, charco: 0x4aa8ff, escombro: 0xf0cc80 };
const WARN_ART: Record<Warn, readonly string[]> = {
  grieta: ['.....WW.....', '....WcW.....', '...WcW......', '...WcWW.....', '....WccWW...', '.....WWccW..', '...WWWWcW...', '..WccWWcW...', '...WWcWcW...', '.....WcW....', '....WcW.....', '....WW......'],
  charco: ['.....WW.....', '.....WcW....', '....WccW....', '....WcccW...', '...WccccW...', '...WcccccW..', '..WcccccccW.', '..WcWcccccW.', '..WcWcccccW.', '..WccWccccW.', '...WccccccW.', '....WWWWWW..'],
  escombro: ['....WWWW....', '..WWcccWW...', '.WccccccWW..', '.WcccWccccW.', 'WccccWWccccW', 'WcccccWccccW', 'WccccccccccW', '.WWWWWWWWWW.', '...W....W...', '...W....W...', '..W.W..W.W..', '............'],
};
/** Casilla que está a punto de cambiar: esquinas marcadas, trama de su color y el dibujo de lo que viene. */
export function warnPixels(kind: Warn): Painted {
  const b = new Board(T, T + 1, true);
  const c = WARN_COLOR[kind];
  for (let y = 1; y < T - 1; y++) for (let x = 1; x < T - 1; x++) if ((x + y) % 2) b.set(x, y, c, 0.42);
  for (const [x, y, sx, sy] of [[0, 0, 1, 1], [T - 1, 0, -1, 1], [0, T - 1, 1, -1], [T - 1, T - 1, -1, -1]]) for (let k = 0; k < 9; k++) {
    for (const [u, v] of [[k, 0], [0, k]]) {
      b.set(x + u * sx, y + v * sy, k > 7 ? c : 0xffffff);
      b.set(x + (u || 1) * sx, y + (v || 1) * sy, c);
    }
  }
  b.stamp(11, 11, WARN_ART[kind], { W: 0x181420, c: 0x181420 });
  b.stamp(10, 10, WARN_ART[kind], { W: 0xffffff, c });
  return { w: T, h: T + 1, px: b.px };
}
