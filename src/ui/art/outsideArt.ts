// Lo que se ve fuera de la sala en cada bioma: copas de árboles, ciénaga, pinos nevados, peñascos, lava, mar, tejados
// o cielo de noche. Cada paisaje es una baldosa de 160 × 160 píxeles, pintada uno a uno y que casa por los cuatro
// lados (960 × 640 son 3 × 2 baldosas al doble de tamaño). Sin Phaser: se prueba con node --test.
import { mulberry32 } from '../../level/floorGen.ts';
import { Board, clamp, hyp, hyp3 } from './board.ts';
import { mixColor } from './tint.ts';

/** Lado de la baldosa. */
export const OUT_TILE = 160;
export type Outside = 'trees' | 'pines' | 'swamp' | 'rocks' | 'lava' | 'water' | 'roofs' | 'stars' | 'peaks';
/** Colores del bioma que usa el paisaje. */
export interface OutsideLook { wall: number; rock: number; rockTop: number }

const S = OUT_TILE;
const TAU = Math.PI * 2;

/** Contorno y siete tonos de la hoja, de la sombra (azulada) a la luz (amarillenta). */
export interface Leaf { edge: number; t: readonly number[] }
export const FOREST: Leaf = { edge: 0x0e2a24, t: [0x174030, 0x1f5836, 0x2b743c, 0x3f9444, 0x60b44a, 0x90d25a, 0xc6ea82] };
export const FOREST_COLD: Leaf = { edge: 0x0c2830, t: [0x143c3c, 0x1b5444, 0x26704e, 0x388e58, 0x56ac60, 0x84c870, 0xbce498] };
export const FOREST_WARM: Leaf = { edge: 0x1c2e1a, t: [0x28481e, 0x3a6226, 0x527e2e, 0x729c38, 0x98b846, 0xc0d45e, 0xe6ee92] };
export const MARSH: Leaf = { edge: 0x161e16, t: [0x222e1e, 0x304026, 0x42542e, 0x586c38, 0x748444, 0x94a056, 0xbcc07a] };
export const MARSH_DRY: Leaf = { edge: 0x1e1c18, t: [0x2e2a22, 0x40392c, 0x544a36, 0x6c6044, 0x887a56, 0xa4966e, 0xc8bc92] };

/** Copa de árbol vista desde arriba: racimos de hojas que se tapan unos a otros, con la luz arriba a la izquierda. */
export function crown(b: Board, cx: number, cy: number, r: number, leaf: Leaf, seed: number) {
  const R = Math.ceil(r * 1.25);
  if (!b.sees(cx - R, cy - R, cx + R, cy + R)) return;
  const rnd = mulberry32(seed);
  const tufts: { x: number; y: number; r: number; p: number }[] = [];
  const ring = (n: number, rad: number, size: number) => {
    const a0 = rnd() * TAU;
    for (let i = 0; i < n; i++) {
      const a = a0 + (i / n) * TAU + (rnd() - 0.5) * 0.3;
      tufts.push({ x: Math.cos(a) * r * rad, y: Math.sin(a) * r * rad * 0.9, r: r * size * (0.88 + rnd() * 0.24), p: rnd() * TAU });
    }
  };
  ring(Math.round(r * 0.62), 0.74, 0.3);
  ring(Math.round(r * 0.4), 0.44, 0.33);
  tufts.push({ x: -r * 0.08, y: -r * 0.14, r: r * 0.34, p: rnd() * TAU });
  // Los de abajo primero: cada racimo cuelga sobre el siguiente
  const outer = tufts.splice(0, Math.round(r * 0.62)).sort((p, q) => q.y - p.y);
  tufts.sort((p, q) => q.y - p.y);
  const N = R * 2 + 1;
  const tone = new Int8Array(N * N).fill(-1);
  // Lo que se sale por arriba o por abajo no se calcula (una fila de más: el contorno mira a la de al lado)
  const [lo, hi] = b.rows(cy, R);
  const all = [...outer, ...tufts];
  // Del que tapa al tapado: lo que ya tiene tono se queda
  for (let k = all.length - 1; k >= 0; k--) {
    const f = all[k];
    const m = Math.ceil(f.r * 1.25);
    const right = Math.min(f.x + m, R - 1);
    const low = Math.min(f.y + m, R - 1, hi + 1);
    for (let y = Math.max(Math.floor(f.y - m), 1 - R, lo - 1); y <= low; y++) for (let x = Math.max(Math.floor(f.x - m), 1 - R); x <= right; x++) {
      const at = (y + R) * N + x + R;
      if (tone[at] >= 0) continue;
      const dx = (x + 0.5 - f.x) / f.r;
      const dy = (y + 0.5 - f.y) / f.r;
      const h = dx * dx + dy * dy;
      // El borde ondula entre 0,84 y 1,16: solo hace falta la cuenta larga en esa franja
      if (h > 1.3457) continue;
      const lit = -dx * 0.6 - dy * 0.8;
      let rim = h > 0.7369;
      if (h > 0.7055 || (h > 0.3863 && !rim && lit < -0.15)) {
        const a = Math.atan2(dy, dx);
        const d = hyp(dx, dy) / (1 + 0.1 * Math.sin(a * 5 + f.p) + 0.06 * Math.sin(a * 8 + f.p * 2));
        if (d > 1) continue;
        rim = d > 0.74;
      }
      let v = 2.7 + lit * 1.7 + ((-x * 0.5 - y * 0.75) / r) * 1.9;
      // Filo en sombra por debajo: despega el racimo del que tiene detrás
      if (rim && lit < -0.15) v -= 1.5;
      const n = b.speck(cx + (x >> 1), cy + y, seed);
      v += n < 0.16 ? -0.8 : n > 0.86 ? 0.8 : 0;
      tone[at] = clamp(Math.round(v), 0, 6);
    }
  }
  for (let y = Math.max(-R, lo); y <= Math.min(R, hi); y++) for (let x = -R; x <= R; x++) {
    const at = (y + R) * N + x + R;
    if (tone[at] >= 0) b.set(cx + x, cy + y, leaf.t[tone[at]]);
    else if ((x > -R && tone[at - 1] >= 0) || (x < R && tone[at + 1] >= 0) || (y > -R && tone[at - N] >= 0) || (y < R && tone[at + N] >= 0)) b.set(cx + x, cy + y, leaf.edge);
  }
}

const BLOSSOM = ['.p.', 'pWp', '.p.'];

function trees(b: Board) {
  const n = b.noise(3, 10);
  b.each((x, y) => (n(x, y) > 0.55 ? 0x12302a : 0x0d2422));
  b.stack(b.scatter(6, 7, 9, 41), (o, y) => {
    const r = 14 + o.v * 5;
    const x = Math.round(o.x);
    const yy = Math.round(y);
    b.oval(x + 3, yy + 6, r * 1.02, r * 0.95, 0x081a1a, 0.55);
    crown(b, x, yy, r, o.w < 0.2 ? FOREST_WARM : o.w < 0.45 ? FOREST_COLD : FOREST, o.i * 97 + 5);
    // Algún árbol en flor y alguno con frutos
    if (o.i % 9 === 4) for (const [dx, dy] of [[-6, -5], [3, -8], [5, 2], [-3, 4], [-9, 1]]) b.stamp(x + dx, yy + dy, BLOSSOM, { p: 0xff8ab4, W: 0xffe6f0 });
    if (o.i % 11 === 7) for (const [dx, dy] of [[-5, 2], [4, -4], [2, 6]]) b.stamp(x + dx, yy + dy, ['Rr', 'rk'], { R: 0xff8a6a, r: 0xe0402e, k: 0x8a1e28 });
  });
}

const PAD = ['..kkkk..', '.kGGgGk.', 'kGGGg..k', 'kGgGGg.k', '.kGgGGk.', '..kkkk..'];

function swamp(b: Board) {
  const n = b.noise(9, 7);
  const m = b.noise(10, 14);
  const tones = [0x1c2430, 0x24303a, 0x2e3e44, 0x3c5050];
  b.each((x, y) => tones[b.step((n(x, y) * 0.7 + m(x, y) * 0.3) * 6.4 - 1, x, y, 3)]);
  // Ondas del agua estancada, nenúfares y burbujas de veneno
  for (const o of b.scatter(6, 9, 12, 77)) {
    const w = 4 + Math.floor(o.v * 6);
    b.rect(o.x, o.y, w, 1, 0x5a7470);
    b.rect(o.x + 2, o.y + 1, Math.max(2, w - 5), 1, 0x3c5050);
  }
  for (const o of b.scatter(4, 4, 26, 12)) {
    b.stamp(o.x, o.y, PAD, { k: 0x18281e, G: 0x6ca048, g: 0x4a7a38 });
    if (o.v > 0.55) b.stamp(o.x + 2, o.y, BLOSSOM, { p: 0xe88ad0, W: 0xfff0c0 });
  }
  for (const o of b.scatter(3, 4, 30, 31)) b.stamp(o.x, o.y, ['.kk.', 'kWpk', 'kpPk', '.kk.'], { k: 0x2c1c40, W: 0xe8b8ff, p: 0xb070d8, P: 0x7c48a8 });
  b.stack(b.scatter(5, 5, 14, 23), (o, y) => {
    const r = 12 + o.v * 7;
    const x = Math.round(o.x);
    const yy = Math.round(y);
    b.oval(x + 2, yy + 7, r * 1.05, r * 0.9, 0x0e1418, 0.55);
    crown(b, x, yy, r, o.w < 0.3 ? MARSH_DRY : MARSH, o.i * 131 + 9);
    // Musgo que cuelga del borde de abajo
    for (let k = -3; k <= 3; k++) {
      const len = 3 + Math.floor(b.speck(x + k * 4, o.i, 5) * 7);
      const mx = x + Math.round((k / 3.4) * r * 0.8);
      const my = yy + Math.round(r * 0.88 * Math.sqrt(1 - (k / 4.2) ** 2));
      for (let j = 0; j < len; j++) b.set(mx + (j > len - 3 ? 1 : 0), my + j, j === 0 ? 0x586c38 : j < len - 2 ? 0x748444 : 0x42542e);
    }
  });
}

/** Pino nevado: cuatro faldones de ramas, cada uno con su capa de nieve. (x, y) = pie del tronco. `air`: color del aire si está lejos. */
export function pine(b: Board, x: number, y: number, h: number, seed: number, air?: number) {
  if (!b.sees(x - h, y - h - 4, x + h, y + 6)) return;
  const w = h * 0.66;
  const C = (c: number) => (air === undefined ? c : mixColor(c, air, 0.4));
  if (air === undefined) b.oval(x + 3, y, w * 0.56, 3.4, 0x9ab4d0, 0.75);
  b.rect(x - 2, y - 5, 5, 5, C(0x1c1a28));
  b.rect(x - 1, y - 5, 3, 4, C(0x6a4632));
  b.rect(x - 1, y - 5, 1, 4, C(0x8a6242));
  const N = 4;
  for (let k = N - 1; k >= 0; k--) {
    const top = y - h + (k * h * 0.66) / N;
    const low = top + h * 0.38;
    const wide = (w / 2) * (0.42 + (0.58 * (k + 1)) / N);
    // Borde de abajo en picos: tres o cinco puntas de rama
    const tips = 3 + k;
    const span = (px: number) => low - Math.abs(Math.sin(((px - x) / (wide * 2) + 0.5) * Math.PI * tips)) * 2.4 + 1.4 - Math.abs((px - x) / wide) * 1.6;
    const [y0, x0] = [Math.floor(top) - 2, Math.floor(x - wide) - 2];
    // Hasta dónde llega el faldón en cada columna y lo ancho que es en cada fila
    const drop = Array.from({ length: Math.floor(x + wide + 2) - x0 + 2 }, (_, i) => span(x0 + i + 0.5));
    const half = Array.from({ length: Math.floor(low + 3) - y0 + 2 }, (_, j) => { const t = (y0 + j + 0.5 - top) / (low - top); return t >= 0 ? Math.max(0.8, wide * t ** 0.86) : -1; });
    const inside = (px: number, py: number) => py < drop[px - x0] && Math.abs(px + 0.5 - x) <= half[py - y0];
    for (let py = Math.floor(top) - 1; py <= low + 2; py++) for (let px = Math.floor(x - wide) - 1; px <= x + wide + 1; px++) {
      if (!inside(px, py)) {
        if (inside(px + 1, py) || inside(px - 1, py) || inside(px, py - 1) || inside(px, py + 1)) b.set(px, py, C(0x142a38));
        continue;
      }
      const t = (py + 0.5 - top) / (low - top);
      const s = (px + 0.5 - x) / Math.max(1, wide * t);
      const cap = 0.46 + (b.speck(px, k * 17, seed) - 0.5) * 0.42 - Math.max(0, s) * 0.16;
      let c: number;
      // La nieve se queda en la punta y en los hombros de cada faldón (lo que no tapa el de encima)
      const lap = Math.abs(s) > 0.5 - k * 0.02 && t > 0.4 && t < 0.62 + (b.speck(px >> 1, k * 9, seed) - 0.5) * 0.36;
      if (t < cap || lap || (k === 0 && t < 0.62)) c = s > 0.42 ? 0xa8c4e0 : s > 0.05 ? 0xd6e6f4 : 0xffffff;
      else {
        const v = 2.2 - s * 1.5 - (t - 0.5) * 1.6 + (b.speck(px, py, seed) - 0.5) * 1.1;
        c = [0x1a3e48, 0x26545a, 0x347066, 0x529078][clamp(Math.round(v), 0, 3)];
      }
      b.set(px, py, C(c));
    }
  }
}

function pines(b: Board) {
  const n = b.noise(5, 5);
  const m = b.noise(6, 11);
  const tones = [0xc0d6ea, 0xd4e4f2, 0xe6f0f8, 0xf6fafe];
  b.each((x, y) => tones[b.step((n(x, y) * 0.65 + m(x, y) * 0.35) * 6 - 1, x, y, 3)]);
  for (const o of b.scatter(5, 7, 16, 8)) b.stamp(o.x, o.y, o.v < 0.5 ? ['.W.', 'WWW', '.W.'] : ['W'], { W: 0xffffff });
  b.stack(b.scatter(5, 6, 11, 63), (o, y) => pine(b, Math.round(o.x), Math.round(y), 26 + o.v * 12, o.i * 57 + 3));
}

/**
 * Peñasco natural: silueta abultada, base aplastada contra el suelo, luz de piedra redondeada arriba a la izquierda con
 * los tonos tramados, grietas y motas.
 */
export function boulder(b: Board, x: number, y: number, rw: number, rh: number, base: number, top: number, seed: number, moss?: number, shadow = true) {
  if (!b.sees(x - rw * 1.4 - 4, y - rh * 1.4 - 4, x + rw * 1.4 + 6, y + rh * 1.4 + 6)) return;
  const r = mulberry32(seed);
  const ph = [r() * TAU, r() * TAU, r() * TAU];
  const am = [0.07 + r() * 0.05, 0.05 + r() * 0.04, 0.03 + r() * 0.02];
  const rad = (a: number) => 1 + am[0] * Math.sin(2 * a + ph[0]) + am[1] * Math.sin(3 * a + ph[1]) + am[2] * Math.sin(5 * a + ph[2]);
  // Lo que puede ondular el contorno: más adentro o más afuera de esa franja no hace falta la cuenta larga
  const [near, far] = [(1 - am[0] - am[1] - am[2] - 1e-6) ** 2, (1 + am[0] + am[1] + am[2] + 1e-6) ** 2];
  // Sombras frías y luces cálidas
  const tones = [mixColor(base, 0x0c1024, 0.62), mixColor(base, 0x141832, 0.4), mixColor(base, 0x1c2040, 0.18), base, top, mixColor(top, 0xfff4d8, 0.34), mixColor(top, 0xfff8e8, 0.64)];
  const green = moss === undefined ? [] : [mixColor(moss, 0x0c1828, 0.5), mixColor(moss, 0x0c1828, 0.26), moss, mixColor(moss, 0xe8ff9a, 0.28), mixColor(moss, 0xf4ffb8, 0.56)];
  const inside = (dx: number, dy: number) => {
    if (!(dy < 0.62)) return false;
    const h = dx * dx + dy * dy;
    return h < near || (h < far && hyp(dx, dy) < rad(Math.atan2(dy, dx)));
  };
  const lumps = Array.from({ length: 4 }, () => [(r() - 0.5) * 1.2, (r() - 0.7) * 0.9, 0.25 + r() * 0.22]);
  if (shadow) b.oval(x + 3, y + rh * 0.62, rw * 1.08, 3.6, 0x05060e, 0.42);
  for (let py = Math.floor(y - rh * 1.3); py < y + rh * 1.3; py++) if (b.sees(-Infinity, py, Infinity, py)) for (let px = Math.floor(x - rw * 1.3); px < x + rw * 1.3; px++) {
    const dx = (px + 0.5 - x) / rw;
    const dy = (py + 0.5 - y) / rh;
    if (!inside(dx, dy)) continue;
    if (!inside(dx + 1 / rw, dy) || !inside(dx - 1 / rw, dy) || !inside(dx, dy + 1 / rh) || !inside(dx, dy - 1 / rh)) {
      b.set(px, py, tones[0]);
      continue;
    }
    let nx = dx;
    let ny = dy;
    for (let k = 0; k < lumps.length; k++) {
      const o = lumps[k];
      if (hyp(dx - o[0], dy - o[1]) >= o[2]) continue;
      nx += ((dx - o[0]) / o[2]) * 0.34;
      ny += ((dy - o[1]) / o[2]) * 0.34;
    }
    const nz = Math.sqrt(Math.max(0.05, 1 - Math.min(1, nx * nx + ny * ny)));
    const l = (-0.55 * nx - 0.7 * ny + 0.5 * nz) / hyp3(nx, ny, nz);
    const v = (l + 0.3) * 4.1 - (dy > 0.3 ? (dy - 0.3) * 5 : 0) + 0.4;
    let c = tones[Math.max(1, b.step(v + 0.5, px, py, 6))];
    // Musgo por arriba: cojines que cuelgan en flecos, con su sombra debajo
    if (moss !== undefined) {
      const hem = -0.34 + (b.speck(px >> 1, 3, seed) - 0.5) * 0.42 + b.speck(px, 4, seed) * 0.12;
      if (ny < hem) c = green[clamp(Math.round((l + 0.1) * 3.4 + (b.speck(px >> 1, py >> 1, seed + 1) - 0.5) * 2.4 + (b.speck(px, py, seed + 2) - 0.5) * 0.9 - (ny > hem - 1.6 / rh ? 1.6 : 0)), 0, 4)];
      else if (ny < hem + 1.7 / rh) c = tones[1];
    }
    b.set(px, py, c);
  }
  // Una fisura corta en la cara en sombra (dos en las grandes), que baja quebrándose
  for (let n = 0; n < (rw > 12 ? 2 : 1); n++) {
    let gx = Math.round(x + rw * (0.1 + n * 0.3 + r() * 0.2));
    let gy = Math.round(y - rh * (0.3 - n * 0.2));
    for (let k = 0; k < 3 + rw * 0.2; k++) {
      if (!inside((gx + 2 - x) / rw, (gy + 2 - y) / rh)) break;
      b.set(gx, gy, tones[k === 0 ? 2 : 1]);
      if (r() < 0.55) gx += n ? 1 : -1;
      else gy++;
    }
  }
}

/** Suelo de roca con manchas, chinas y fisuras. */
function ground(b: Board, tones: readonly number[], seed: number) {
  const n = b.noise(seed, 5);
  const m = b.noise(seed + 1, 13);
  b.each((x, y) => tones[b.step((n(x, y) * 0.6 + m(x, y) * 0.4) * (tones.length + 2) - 1, x, y, tones.length - 1)]);
  for (const o of b.scatter(9, 11, 14, seed + 2)) {
    const w = 1 + Math.floor(o.v * 3);
    b.rect(o.x, o.y + 1, w + 1, 1, mixColor(tones[0], 0x000000, 0.35));
    b.rect(o.x, o.y, w, 1, mixColor(tones[tones.length - 1], 0xffffff, 0.16));
  }
}

const SHROOM = ['.ccc.', 'cWcCc', 'kkkkk', '.sSk.', '.sSk.'];

function rocks(b: Board, look: OutsideLook) {
  const w = mixColor(look.wall, 0x0c0a18, 0.35);
  ground(b, [mixColor(w, 0x000000, 0.25), w, mixColor(w, look.rock, 0.16), mixColor(w, look.rock, 0.3)], 21);
  for (const o of b.scatter(3, 3, 34, 4)) {
    // Setas que alumbran la oscuridad
    b.oval(o.x + 2, o.y + 3, 9, 6, 0x4ad0c0, 0.12);
    b.oval(o.x + 2, o.y + 3, 6, 4, 0x4ad0c0, 0.16);
    b.stamp(o.x, o.y, SHROOM, { c: 0x4ae0c8, W: 0xf0fff8, C: 0x28a89c, k: 0x146060, s: 0xd8f0e0, S: 0x9cc8bc });
    b.stamp(o.x + 6, o.y + 2, ['cc', 'kk', 's.'], { c: 0x4ae0c8, k: 0x146060, s: 0x9cc8bc });
  }
  b.stack(b.scatter(5, 6, 15, 50), (o, y) => boulder(b, Math.round(o.x), Math.round(y), 9 + o.v * 9, 8 + o.w * 7, look.rock, look.rockTop, o.i * 131 + 17));
}

/** Racimo de cristales: prismas inclinados con una cara clara, otra oscura y una veta de brillo. */
export function shards(b: Board, bx: number, y: number, list: readonly (readonly [number, number, number, number, number])[]) {
  b.oval(bx + 2, y + 1, 11, 3, 0x05060e, 0.4);
  for (const [ang, sh, sw, c, off] of list) {
    const x = bx + off;
    const ux = Math.sin(ang);
    const uy = -Math.cos(ang);
    const prof = (t: number) => (t < 0.72 ? sw / 2 - t * sw * 0.08 : (sw / 2) * (1 - (t - 0.72) / 0.28) * 0.95);
    const top = Math.floor(y - sh - 3) - 1;
    const left = Math.floor(x - sh) - 1;
    const wide = Math.floor(x + sh) + 3 - left;
    const n = wide * (Math.floor(y + 1) + 3 - top);
    // Por cada píxel (y uno más por cada lado): lo largo, lo ancho y si cae dentro del prisma
    const [long, side, is] = [new Float64Array(n), new Float64Array(n), new Uint8Array(n)];
    for (let k = 0; k < n; k++) {
      const rx = left + (k % wide) + 0.5 - x;
      const ry = top + Math.floor(k / wide) + 0.5 - y;
      const t = (rx * ux + ry * uy) / sh;
      const q = rx * -uy + ry * ux - (t > 0.72 ? (ang > 0 ? 0.25 : -0.25) * sw * ((t - 0.72) / 0.28) : 0);
      long[k] = t;
      side[k] = q;
      if (t >= 0 && t <= 1 && Math.abs(q) <= prof(t)) is[k] = 1;
    }
    for (let py = top + 1; py <= y + 1; py++) for (let px = left + 1; px <= x + sh; px++) {
      const k = (py - top) * wide + px - left;
      if (!is[k]) continue;
      if (!is[k + 1] || !is[k - 1] || !is[k + wide] || !is[k - wide]) {
        b.set(px, py, mixColor(c, 0x140a30, 0.72));
        continue;
      }
      const p = { t: long[k], s: side[k] };
      const f = p.s / prof(p.t);
      let col = f < -0.15 ? mixColor(c, 0xffffff, 0.35) : f > 0.25 ? mixColor(c, 0x30206a, 0.42) : c;
      if (f > -0.15 && f < 0.05 && p.t > 0.15 && p.t < 0.8) col = mixColor(c, 0xffffff, 0.66);
      if (p.t > 0.86 && f < 0.2) col = 0xffffff;
      b.set(px, py, col);
    }
  }
}

function peaks(b: Board, look: OutsideLook) {
  const w = mixColor(look.wall, 0x0a0620, 0.4);
  ground(b, [mixColor(w, 0x000000, 0.2), w, mixColor(w, look.rock, 0.16), mixColor(w, look.rock, 0.32)], 33);
  const lilac = 0xc09aff;
  const blue = 0x86d0ff;
  b.stack(b.scatter(5, 6, 15, 71), (o, y) => {
    const x = Math.round(o.x);
    const yy = Math.round(y);
    if (o.i % 4 !== 1) return boulder(b, x, yy, 8 + o.v * 9, 7 + o.w * 7, look.rock, look.rockTop, o.i * 131 + 29);
    b.oval(x, yy - 3, 17, 10, o.w < 0.5 ? blue : lilac, 0.12);
    const main = o.w < 0.5 ? blue : lilac;
    const other = o.w < 0.5 ? lilac : blue;
    shards(b, x, yy + 4, [[-0.6, 13 + o.v * 4, 7, other, -5], [0.62, 12 + o.v * 4, 7, other, 5], [0.06, 20 + o.v * 6, 9, main, 0], [-0.24, 9, 5, 0xe8d0ff, -3]]);
    b.stamp(x + 8, yy - 18, ['..W..', '..W..', 'WWWWW', '..W..', '..W..'], { W: 0xf4ecff });
  });
}

function lava(b: Board) {
  ground(b, [0x1c0a0e, 0x280e10, 0x341414, 0x421a18], 44);
  // Dos ríos que serpentean: costra, orillas rojas y vetas claras que corren con la corriente
  const wide = b.noise(46, 6, 4);
  const flow = b.noise(47, 9, 40);
  const flow2 = b.noise(48, 20, 53);
  const LAVA = [0x8a1410, 0xd03018, 0xf05a1c, 0xff8a28, 0xffbc3c, 0xffe888];
  for (const [y0, p] of [[38, 0.4], [118, 2.9]] as const) {
    const mid = (x: number) => y0 + Math.sin((x / S) * TAU + p) * 11 + Math.sin((x / S) * TAU * 2 + p * 2) * 4;
    for (let x = 0; x < S; x++) {
      const half = 9 + wide(x, y0) * 7;
      for (let y = Math.floor(mid(x) - 34); y < mid(x) + 34; y++) {
        const d = (y + 0.5 - mid(x)) / half;
        const ad = Math.abs(d);
        const rough = (b.speck(x >> 1, y >> 1, 9) - 0.5) * 0.16;
        if (ad < 1 + rough) {
          const v = 3.9 - ad * ad * 3.4 + (flow(x, y) - 0.5) * 3.6 + (flow2(x, y) - 0.5) * 1.8;
          b.set(x, y, LAVA[clamp(Math.round(v), 0, 5)]);
        } else if (ad < 1.34 + rough) b.set(x, y, d < 0 ? 0x5e261c : 0x14060a);
        else if (ad < 2.1 && b.dither(x, y) > (ad - 1.34) / 0.9) b.set(x, y, 0xf04a1c, 0.2);
      }
    }
    // Placas de costra que flotan
    for (let k = 0; k < 4; k++) {
      const x = k * 40 + p * 9;
      const y = mid(x) + (k % 2 ? 3 : -3);
      b.oval(x, y, 6 + (k % 3), 3.4, 0x8a1410);
      b.oval(x, y - 0.6, 5 + (k % 3), 2.4, 0x3a1614);
      b.rect(x - 3, y - 2, 4, 1, 0x7a3a2c);
    }
  }
  // Charcos con burbuja
  for (const [x, y] of [[24, 82], [98, 76], [136, 158], [58, 152]]) {
    b.oval(x, y, 9, 5.4, 0x14060a);
    b.oval(x, y, 7.6, 4.2, 0xd03018);
    b.oval(x - 0.5, y - 0.3, 5.4, 2.8, 0xff8a28);
    b.stamp(x - 2, y - 3, ['.oo.', 'oWyo', 'oyyo', '.oo.'], { o: 0xff8a28, y: 0xffd860, W: 0xffffff });
  }
  const spots = [[14, 66, 13, 10], [52, 70, 16, 12], [78, 88, 11, 9], [126, 74, 15, 12], [150, 86, 11, 9], [20, 150, 15, 12], [84, 150, 16, 12], [112, 160, 11, 9], [40, 6, 12, 10], [100, 2, 14, 11], [146, 6, 12, 9]];
  b.stack(spots.map(([x, y, rw, rh], i) => ({ x, y, rw, rh, i })), (o, y) => boulder(b, o.x, y, o.rw, o.rh, 0x4a3434, 0x7a5a52, o.i * 131 + 7));
}

const WAVES: readonly (readonly string[])[] = [
  ['.....wwww..........', '...wwLLLLww........', '..wLL....LLw.....w.', '.wL........LLwwwwL.', 'dL...........LLLL..', '.dd..........dddd..'],
  ['...www.......', '.wwLLLww.....', 'wLL...LLw..ww', 'd.......LLLLd', '.d.......ddd.'],
  ['.www...', 'wLLLwww', 'd...LLL'],
];

function water(b: Board) {
  const n = b.noise(60, 4, 6);
  const m = b.noise(61, 9, 15);
  const tones = [0x1f56a6, 0x2866ba, 0x3278cc, 0x408cda];
  b.each((x, y) => tones[b.step((n(x, y) * 0.6 + m(x, y) * 0.4) * 6 - 1, x, y, 3)]);
  // Crestas al tresbolillo, con su luz arriba y su sombra debajo
  for (const o of b.scatter(6, 12, 9, 19)) {
    if (o.v < 0.12) continue;
    b.stamp(o.x, o.y, WAVES[o.w < 0.4 ? 0 : o.w < 0.8 ? 1 : 2], { w: 0xe8f8ff, L: 0x84c8f4, d: 0x1c4c98 });
  }
  // Destellos del sol
  for (const o of b.scatter(4, 5, 24, 90)) if (o.v > 0.4) b.stamp(o.x, o.y, ['.W.', 'WWW', '.W.'], { W: 0xffffff });
  // Rocas con espuma alrededor
  b.stack([{ x: 34, y: 52, r: 12, i: 1 }, { x: 122, y: 118, r: 15, i: 2 }, { x: 136, y: 28, r: 8, i: 3 }], (o, y) => {
    b.oval(o.x, y + o.r * 0.42, o.r * 1.5, o.r * 0.62, 0x84c8f4);
    b.oval(o.x, y + o.r * 0.42, o.r * 1.36, o.r * 0.52, 0xe8f8ff);
    b.oval(o.x, y + o.r * 0.46, o.r * 1.12, o.r * 0.4, 0x3278cc);
    boulder(b, o.x, y, o.r, o.r * 0.86, 0x66748a, 0x9aa8ba, o.i * 77, 0x4a9a72, false);
  });
}

/** Casa con tejado de tejas a dos aguas y fachada con puerta y ventanas. (x, y) = esquina de arriba a la izquierda. */
export function house(b: Board, x: number, y: number, w: number, roofH: number, roof: readonly number[], seed: number) {
  const OUT = 0x1c2034;
  const wallH = 12;
  b.rect(x + 3, y + roofH + 4, w + 2, wallH - 1, 0x14182a, 0.35);
  // Fachada
  b.rect(x + 2, y + roofH - 2, w - 4, wallH + 2, OUT);
  b.rect(x + 3, y + roofH - 2, w - 6, wallH + 1, 0xece0c8);
  b.rect(x + 3, y + roofH, w - 6, 2, 0xb8a48c);
  b.rect(x + w - 6, y + roofH, 3, wallH - 1, 0xcdbb9f);
  b.rect(x + 3, y + roofH + wallH - 3, w - 6, 2, 0xa89880);
  const door = x + Math.floor(w / 2) - 3;
  b.rect(door, y + roofH + 3, 6, 8, OUT);
  b.rect(door + 1, y + roofH + 4, 4, 7, 0x9a5e36);
  b.rect(door + 1, y + roofH + 4, 1, 7, 0xc08850);
  for (const wx of [x + 5, x + w - 11]) {
    b.rect(wx, y + roofH + 3, 6, 6, OUT);
    b.rect(wx + 1, y + roofH + 4, 4, 4, seed % 3 === 0 ? 0xffe49a : 0x8cd0f0);
    b.rect(wx + 1, y + roofH + 4, 2, 1, 0xffffff);
  }
  // Tejado: hileras de tejas curvas, con el caballete claro y el alero en sombra
  for (let j = 0; j < roofH; j++) {
    const inset = j < 3 ? 3 - j : 0;
    for (let i = inset; i < w - inset; i++) {
      if (j === 0 || j === roofH - 1 || i === inset || i === w - inset - 1) {
        b.set(x + i, y + j, OUT);
        continue;
      }
      const row = Math.floor((j - 1) / 4);
      const cy = (j - 1) % 4;
      const cx = (i + (row % 2) * 3) % 6;
      let v = cy === 3 ? 0 : cx === 0 ? 1 : cy === 0 && cx < 4 ? 3 : 2;
      if (cy === 2 && (cx === 1 || cx === 5)) v = 1;
      if (j <= 3) v = j === 1 ? 4 : 3;
      if (i > w * 0.72 && v > 0) v -= 1;
      b.set(x + i, y + j, roof[v]);
    }
  }
  // Chimenea
  if (seed % 2) {
    const cx = x + (seed % 4 === 1 ? 6 : w - 13);
    b.rect(cx, y - 3, 7, 10, OUT);
    b.rect(cx + 1, y - 2, 5, 8, 0xa8a4b0);
    b.rect(cx + 1, y - 2, 2, 8, 0xd0ccd6);
    b.rect(cx + 1, y - 2, 5, 2, 0x3a3a48);
  }
}

/** Edificio de azotea plana con claraboyas y máquinas de aire. */
function block(b: Board, x: number, y: number, w: number, h: number) {
  const OUT = 0x1c2034;
  b.rect(x + 3, y + 3, w, h, 0x14182a, 0.35);
  b.rect(x, y, w, h, OUT);
  b.rect(x + 1, y + 1, w - 2, h - 2, 0xa0a8bc);
  b.rect(x + 1, y + 1, w - 2, 2, 0xd4dae6);
  b.rect(x + 1, y + 1, 2, h - 2, 0xc2cad8);
  b.rect(x + 4, y + 4, w - 8, h - 18, 0x747c94);
  b.rect(x + 5, y + 6, w - 10, h - 21, 0x8a92a8);
  b.rect(x + 1, y + h - 13, w - 2, 12, 0x6c86b4);
  b.rect(x + 1, y + h - 13, w - 2, 1, 0x4a5e88);
  for (let i = 0; i < Math.floor((w - 6) / 7); i++) {
    b.rect(x + 4 + i * 7, y + h - 11, 5, 4, i % 3 === 1 ? 0xffe49a : 0xb8e4fa);
    b.rect(x + 4 + i * 7, y + h - 5, 5, 3, i % 4 === 2 ? 0xffe49a : 0x8cc4ea);
  }
  for (const [ax, ay] of [[9, 10], [w - 22, 20]]) {
    b.rect(x + ax, y + ay, 13, 9, OUT);
    b.rect(x + ax + 1, y + ay + 1, 11, 7, 0xccd2de);
    b.oval(x + ax + 6.5, y + ay + 4.5, 3, 3, 0x4a5268);
    b.rect(x + ax + 6, y + ay + 2, 1, 5, 0x9aa2b6);
    b.rect(x + ax + 4, y + ay + 4, 5, 1, 0x9aa2b6);
  }
  // Helipuerto con el dibujo de una Poké Ball
  const [hx, hy] = [x + 17, y + 29];
  b.oval(hx, hy, 10, 9, 0xe8ecf4);
  b.oval(hx, hy, 8.4, 7.4, 0x747c94);
  b.rect(hx - 9, hy - 1, 18, 2, 0xe8ecf4);
  b.oval(hx, hy, 3.4, 3.2, 0xe8ecf4);
  b.oval(hx, hy, 1.8, 1.6, 0x747c94);
  b.rect(x + w - 26, y + 8, 14, 9, OUT);
  b.rect(x + w - 25, y + 9, 12, 7, 0x7cc4ee);
  b.rect(x + w - 25, y + 9, 12, 1, 0xd8f2ff);
  b.rect(x + w - 19, y + 9, 1, 7, 0x3a6a9a);
}

const RED = [0x7a2432, 0xa4343c, 0xcc4a44, 0xe86a54, 0xffa07a];
const BLUE = [0x233c7a, 0x2f569e, 0x3f74c0, 0x5c94da, 0x9cc8f4];
const TEAL = [0x1c4a4c, 0x276862, 0x34887a, 0x50a890, 0x94dcb8];
const AMBER = [0x7a4a1e, 0xa66a26, 0xce8c32, 0xe8ae4a, 0xffdc8c];

function roofs(b: Board) {
  const n = b.noise(80, 20);
  // Calle: asfalto con acera y raya
  b.each((x, y) => (n(x, y) > 0.6 ? 0x5e6478 : 0x565c70));
  for (const [bx, by] of [[0, 0], [80, 0], [0, 80], [80, 80]]) {
    b.rect(bx, by, 68, 68, 0x343a50);
    b.rect(bx, by, 67, 67, 0xb4b8c8);
    b.rect(bx + 2, by + 2, 63, 63, 0x9ca2b4);
    for (let k = 0; k < 8; k++) b.rect(bx + k * 9, by, 1, 2, 0x8a90a4);
    for (let k = 0; k < 8; k++) b.rect(bx, by + k * 9, 2, 1, 0x8a90a4);
    for (let k = 0; k < 5; k++) {
      b.rect(bx + 4 + k * 14, by + 73, 7, 1, 0xf2d878);
      b.rect(bx + 73, by + 4 + k * 14, 1, 7, 0xf2d878);
    }
  }
  house(b, 3, 5, 30, 20, RED, 1);
  house(b, 35, 5, 30, 20, BLUE, 6);
  house(b, 35, 36, 30, 18, AMBER, 5);
  block(b, 84, 3, 60, 58);
  house(b, 82, 84, 30, 20, TEAL, 3);
  house(b, 114, 84, 32, 20, RED, 4);
  house(b, 82, 115, 32, 18, BLUE, 7);
  // Parque con su camino
  const green = b.noise(81, 16);
  for (let y = 83; y < 145; y++) for (let x = 3; x < 65; x++) b.set(x, y, green(x, y) > 0.56 ? 0x74b858 : 0x64a84e);
  for (let y = 83; y < 145; y++) for (const x of [32 + Math.round(Math.sin(y / 9) * 3)]) b.rect(x, y, 6, 1, 0xe0cc9a);
  for (const [x, y] of [[10, 90], [52, 88], [22, 118], [44, 128]]) b.stamp(x, y, BLOSSOM, { p: 0xffd0e0, W: 0xffe066 });
  const crowns = [[17, 100, 12], [51, 104, 13], [14, 132, 11], [54, 134, 10], [18, 48, 11], [132, 126, 12]] as const;
  crowns.map(([x, y, r], i) => ({ x, y, r, i })).sort((p, q) => p.y - q.y).forEach((o) => {
    b.oval(o.x + 3, o.y + 5, o.r, o.r * 0.9, 0x1c3434, 0.45);
    crown(b, o.x, o.y, o.r, o.i % 3 === 1 ? FOREST_WARM : FOREST, o.i * 61 + 11);
  });
}

function stars(b: Board) {
  const n = b.noise(90, 3);
  const m = b.noise(91, 7);
  const k = b.noise(92, 15);
  const tones = [0x0c0a1e, 0x120e2a, 0x1a1438, 0x261c4c, 0x352662, 0x48347c];
  b.each((x, y) => {
    const v = n(x, y) * 0.5 + m(x, y) * 0.34 + k(x, y) * 0.16;
    return tones[b.step((v - 0.3) * 13 + 0.5, x, y, 5, 0.5)];
  });
  for (const o of b.scatter(12, 13, 18, 93)) if (o.v > 0.42) b.set(o.x, o.y, o.w < 0.3 ? 0xb8a4f0 : o.w < 0.5 ? 0x9ad8ff : 0xffffff, 0.45 + o.v * 0.5);
  for (const o of b.scatter(4, 5, 30, 94)) {
    const c = o.w < 0.4 ? 0xc8b0ff : o.w < 0.7 ? 0xa8e4ff : 0xfff0c0;
    b.stamp(o.x - 1, o.y - 1, ['.c.', 'cWc', '.c.'], { c: mixColor(c, 0x261c4c, 0.35), W: 0xffffff });
  }
  for (const [x, y] of [[28, 36], [116, 98], [74, 142]]) {
    b.oval(x, y, 6, 6, 0xb8a4f0, 0.16);
    b.stamp(x - 4, y - 4, ['....c....', '....c....', '....W....', '...WWW...', 'ccWWWWWcc', '...WWW...', '....W....', '....c....', '....c....'], { c: 0xb8a4f0, W: 0xffffff });
  }
}

/** Baldosa del paisaje, en 0xRRGGBB, de izquierda a derecha y de arriba abajo. */
export function outsidePixels(kind: Outside, look: OutsideLook): Uint32Array {
  const b = new Board(S);
  const paint: Record<Outside, () => void> = {
    trees: () => trees(b), swamp: () => swamp(b), pines: () => pines(b), rocks: () => rocks(b, look), peaks: () => peaks(b, look),
    lava: () => lava(b), water: () => water(b), roofs: () => roofs(b), stars: () => stars(b),
  };
  paint[kind]();
  return b.px;
}
