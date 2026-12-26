// Dibujos de la cacería legendaria, píxel a píxel (sin Phaser): la guarida (tierra abierta en grietas, plataforma de
// losas con runas, nido y el símbolo del tipo en el centro), su capa de luz y las tres pistas. Los monta lairArt.ts.
import { typeColor } from '../../data/types.ts';
import { mulberry32 } from '../../level/floorGen.ts';
import { Board, clamp, type Painted } from './board.ts';
import { boulder, crown, FOREST } from './outsideArt.ts';
import { mixColor } from './tint.ts';
import { TYPE_GLYPH } from './typeGlyph.ts';

const TAU = Math.PI * 2;
const out = (b: Board): Painted => ({ w: b.s, h: b.h, px: b.px });

export const LAIR_SIZE = [408, 256] as const;
const [CX, CY, RX, RY] = [204, 126, 196, 116];
/** Radios (de 0 a 1): plataforma, paso entre las dos filas de losas, nido por fuera y por dentro. */
const [PLAT, MID, NEST, BOWL] = [0.64, 0.5, 0.36, 0.25];
/** Una runa cada tres losas de la fila de fuera. */
const SLABS = 24;
const RUNES = [['.a.', 'aaa', '.a.', '.a.', 'a.a'], ['a.a', 'a.a', '.a.', 'a.a', 'a.a'], ['aaa', '..a', '.a.', 'a..', 'aaa'], ['.a.', 'a.a', 'aaa', 'a.a', '.a.']];
const slabMid = (k: number, r: number): [number, number] => {
  const a = ((k + 0.5) / SLABS) * TAU;
  return [CX + Math.cos(a) * r * RX, CY + Math.sin(a) * r * RY];
};
const polar = (x: number, y: number) => {
  const [u, v] = [(x + 0.5 - CX) / RX, (y + 0.5 - CY) / RY];
  return { r: Math.hypot(u, v), a: (Math.atan2(v, u) + TAU) % TAU };
};
/** Piedras con runa alrededor: ángulo y tamaño. */
const STONES = [0.32, 1.18, 1.96, 2.82, 3.7, 4.42, 5, 5.72].map((a, k) => ({ x: CX + Math.cos(a) * RX * 0.83, y: CY + Math.sin(a) * RY * 0.84, s: 8 + (k % 3) * 1.6, k }));

/** Las dos capas comparten grietas: por eso salen de la misma función. */
function cracks(b: Board) {
  return b.cells(26, 17, 0.85, 91, 1.1);
}

export function lairPixels(type: string): Painted {
  const c = typeColor(type);
  const b = new Board(...LAIR_SIZE, true);
  const wob = b.noise(17, 22, 14);
  const n = b.noise(23, 60, 40);
  const cell = cracks(b);
  const earth = [0x120e1a, 0x211a2a, 0x322838, 0x453848, 0x5a4a58].map((t, i) => mixColor(t, c, 0.1 + i * 0.045));
  const stone = [0x2a2838, 0x4a4a5e, 0x6a6c82, 0x8c90a6, 0xb0b4c6, 0xd4d8e4].map((t) => mixColor(t, c, 0.12));
  for (let y = 0; y < b.h; y++) for (let x = 0; x < b.s; x++) {
    const { r, a } = polar(x, y);
    const edge = r + (wob(x, y) - 0.5) * 0.16;
    if (edge > 1.02) continue;
    if (edge > 0.9) {
      // El borde se deshace en el suelo de la sala
      if (b.dither(x, y) < (1.02 - edge) / 0.12) b.set(x, y, earth[1], 0.85);
      continue;
    }
    // Plataforma: losas en dos anillos, un escalón por encima de la tierra
    const lip = polar(x, y - 5).r;
    if (r > PLAT && lip <= PLAT) {
      const seam = Math.abs((a / TAU) * SLABS - Math.round((a / TAU) * SLABS)) < 0.05;
      b.set(x, y, polar(x, y - 4).r <= PLAT ? stone[seam ? 0 : 1] : stone[0]);
      continue;
    }
    if (r > PLAT) {
      const q = cell(x, y);
      const shade = lip < PLAT + 0.05 ? -1.2 : 0;
      b.set(x, y, q.gap < 0.8 ? earth[0] : earth[b.step(1.2 + q.v * 1.6 + (q.gap < 1.9 ? (q.dx + q.dy < 0 ? 1 : -0.7) : 0) + (n(x, y) - 0.5) + shade, x, y, 4, 0.5)]);
      continue;
    }
    const ring = r > MID ? 0 : 1;
    const count = ring ? 16 : SLABS;
    const f = (a / TAU) * count + (ring ? 0.5 : 0);
    const [k, t] = [Math.floor(f) % count, f % 1];
    const [r0, r1] = ring ? [NEST - 0.03, MID] : [MID, PLAT];
    const px = (Math.min(t, 1 - t) * TAU * r * (RX + RY)) / 2 / count;
    const py = Math.min(r - r0, r1 - r) * ((RX + RY) / 2);
    const v = b.speck(k, ring + 3, 8);
    if (px < 0.9 || py < 0.9) {
      b.set(x, y, stone[0]);
      continue;
    }
    // Bisel de cada losa con la luz de arriba a la izquierda
    const up = (px < 2.2 && (t < 0.5 ? Math.sin(a) > 0 : Math.sin(a) < 0)) || (py < 2.2 && (r - r0 < r1 - r ? Math.sin(a) > 0 : Math.sin(a) < 0));
    const rim = px < 2.2 || py < 2.2 ? (up ? 1.1 : -0.9) : 0;
    b.set(x, y, stone[b.step(2.3 + v * 1.2 + rim + (n(x, y) - 0.5) * 0.9, x, y, 5, 0.4)]);
  }
  // Runas talladas, apagadas: la luz va en la otra capa
  for (let k = 0; k < SLABS; k += 3) {
    const [x, y] = slabMid(k, (MID + PLAT) / 2);
    RUNES[(k / 3) % 4].forEach((row, j) => [...row].forEach((ch, i) => ch === 'a' && (b.rect(Math.round(x) - 3 + i * 2, Math.round(y) - 5 + j * 2, 2, 2, stone[0]))));
  }
  // Cuenco del centro
  const bowl = [mixColor(0x0c0818, c, 0.12), mixColor(0x181026, c, 0.2), mixColor(0x281a38, c, 0.28), mixColor(0x3a284a, c, 0.36)];
  for (let y = 0; y < b.h; y++) for (let x = 0; x < b.s; x++) {
    const { r } = polar(x, y);
    if (r < NEST - 0.02) b.set(x, y, bowl[b.step(0.4 + (r / BOWL) * 1.6 + ((y - CY) / (BOWL * RY)) * 0.8, x, y, 3, 0.8)]);
  }
  nest(b);
  glyph(b, type, mixColor(c, 0x0a0616, 0.55), 1);
  // Piedras de alrededor, cada una con su runa
  for (const s of [...STONES].sort((p, q) => p.y - q.y)) {
    boulder(b, s.x, s.y, s.s + 3, s.s, mixColor(0x5a5c72, c, 0.12), mixColor(0x9a9eb4, c, 0.1), s.k * 37 + 5);
  }
  return out(b);
}

/** Ramas trenzadas alrededor del cuenco, de las de abajo a las de arriba. */
function nest(b: Board) {
  const rnd = mulberry32(41);
  const W = [0x24160e, 0x4a3020, 0x6e4a2c, 0x946a3e, 0xbc9258, 0xdcb87c];
  for (let y = 0; y < b.h; y++) for (let x = 0; x < b.s; x++) {
    const { r } = polar(x, y);
    if (r < NEST && r > BOWL) b.set(x, y, W[0]);
    else if (r >= NEST && r < NEST + 0.035 && y > CY) b.set(x, y, 0x0a0814, 0.45);
  }
  for (let i = 0; i < 260; i++) {
    const lift = i / 260;
    const a0 = rnd() * TAU;
    const r0 = BOWL + 0.012 + rnd() * (NEST - BOWL - 0.02);
    const drift = (rnd() - 0.5) * 0.09;
    const len = 0.14 + rnd() * 0.3;
    const tone = 1 + Math.floor(lift * 3 + rnd() * 1.2);
    for (let t = 0; t <= 1; t += 0.03) {
      const a = a0 + t * len;
      const r = clamp(r0 + drift * (t - 0.5) * 2, BOWL - 0.01, NEST + 0.02);
      const [x, y] = [CX + Math.cos(a) * r * RX, CY + Math.sin(a) * r * RY - lift * 5];
      b.set(x, y + 1, W[0]);
      b.set(x, y, W[Math.min(5, tone + (Math.sin(a) < 0 ? 0 : 1))]);
      if (i % 3 === 0) b.set(x + 1, y, W[Math.min(5, tone)]);
    }
  }
  // Unas cuantas hojas y plumas enredadas
  for (let i = 0; i < 16; i++) {
    const a = rnd() * TAU;
    const [x, y] = [CX + Math.cos(a) * (NEST - 0.02) * RX, CY + Math.sin(a) * (NEST - 0.02) * RY - 4];
    b.stamp(x, y, i % 3 ? ['.ll', 'lmm', 'md.'] : ['..w', '.wg', 'wg.', 'g..'], { l: 0x9ad05c, m: 0x5a9a3c, d: 0x386a2c, w: 0xffffff, g: 0xb8c4dc });
  }
}

function glyph(b: Board, type: string, c: number, a: number) {
  const rows = TYPE_GLYPH[type] ?? TYPE_GLYPH.normal;
  rows.forEach((row, j) => [...row].forEach((ch, i) => ch === 'W' && b.rect(CX - 18 + i * 5, CY - 12 + Math.round(j * 3.4), 5, Math.round((j + 1) * 3.4) - Math.round(j * 3.4), c, a)));
}

/** Solo lo que brilla: grietas junto a la plataforma, runas, símbolo y el resplandor del cuenco. */
export function lairGlowPixels(type: string): Painted {
  const c = typeColor(type);
  const [mid, hot] = [mixColor(c, 0xffffff, 0.36), mixColor(c, 0xfffbe8, 0.8)];
  const b = new Board(...LAIR_SIZE, true);
  const cell = cracks(b);
  for (let y = 0; y < b.h; y++) for (let x = 0; x < b.s; x++) {
    const { r } = polar(x, y);
    if (r > 0.9) continue;
    if (r < BOWL) b.set(x, y, mid, 0.5 * (1 - r / BOWL) ** 1.4 + 0.05);
    if (r <= PLAT || polar(x, y - 5).r <= PLAT) continue;
    const near = 1 - (r - PLAT) / (0.9 - PLAT);
    const q = cell(x, y);
    if (q.gap < 0.8 && b.dither(x, y) < near * 1.5) b.set(x, y, near > 0.7 ? hot : mid, 0.35 + near * 0.65);
    else if (q.gap < 3) b.set(x, y, c, near * 0.2);
  }
  for (let k = 0; k < SLABS; k += 3) {
    const [x, y] = slabMid(k, (MID + PLAT) / 2);
    b.oval(Math.round(x), Math.round(y), 10, 8, c, 0.2);
    b.oval(Math.round(x), Math.round(y), 6, 7, mid, 0.26);
    RUNES[(k / 3) % 4].forEach((row, j) => [...row].forEach((ch, i) => ch === 'a' && b.rect(Math.round(x) - 3 + i * 2, Math.round(y) - 5 + j * 2, 2, 2, j % 2 ? mid : hot)));
  }
  glyph(b, type, hot, 0.95);
  for (const s of STONES) {
    const [x, y] = [Math.round(s.x), Math.round(s.y)];
    b.oval(x, y, 7, 6, c, 0.18);
    RUNES[s.k % 4].forEach((row, j) => [...row].forEach((ch, i) => ch === 'a' && b.set(x - 1 + i, y - 3 + j, hot)));
  }
  return out(b);
}

// --- Pistas ---

export type Clue = 'huella' | 'ruido' | 'pluma';
export const CLUE_SIZE = [56, 52] as const;
/** Suelo de la pista (y, en píxeles). */
export const CLUE_FOOT = 42;

export function cluePixels(kind: Clue): Painted {
  const b = new Board(...CLUE_SIZE, true);
  if (kind === 'huella') {
    // Tres huellas hundidas, de la más vieja a la más fresca
    for (const [x, y, s] of [[12, 40, 0.72], [25, 27, 0.86], [41, 14, 1]] as const) {
      const pad = (px: number, py: number, rx: number, ry: number) => {
        const [ex, ey] = [x + px * s, y + py * s];
        b.oval(ex, ey + 1, rx * s + 1, ry * s + 1, 0xf0d8a0, 0.5);
        b.oval(ex, ey, rx * s + 1, ry * s + 1, 0x3a2416, 0.75);
        b.oval(ex, ey + 1, rx * s, ry * s - 0.4, 0x6a4426);
        b.oval(ex + 0.6, ey + 1.6, rx * s * 0.55, ry * s * 0.5, 0x8a6038);
      };
      pad(0, 4, 6.5, 5);
      pad(-7, -3, 2.6, 3.2);
      pad(-2.6, -6.5, 2.6, 3.4);
      pad(2.8, -6.5, 2.6, 3.4);
      pad(7.4, -3, 2.6, 3.2);
      for (const px of [-8, -3, 3, 8.4]) b.set(x + px * s, y - (Math.abs(px) > 5 ? 8 : 12) * s, 0x3a2416);
    }
    return out(b);
  }
  if (kind === 'ruido') {
    // Una mata que se agita: algo mira desde dentro
    b.oval(28, CLUE_FOOT, 20, 4, 0x05060e, 0.4);
    crown(b, 17, 33, 11, FOREST, 3);
    crown(b, 39, 33, 11, FOREST, 8);
    crown(b, 28, 27, 14, FOREST, 5);
    b.oval(28, 33, 9, 5, 0x0c1420);
    for (const x of [22, 31]) b.stamp(x, 31, ['.yy.', 'yyky', 'yyky', '.yy.'], { y: 0xffe070, k: 0x181024 });
    return out(b);
  }
  // Pluma dorada clavada de canto, con las barbas abiertas
  b.oval(28, CLUE_FOOT + 1, 13, 3, 0x05060e, 0.36);
  const F = [0x8a4a10, 0xc87c1c, 0xf0ac30, 0xffd45a, 0xfff0a8, 0xffffff];
  const at = (t: number): [number, number] => [15 + t * 28 - Math.sin(t * Math.PI) * 5, 42 - t * 38];
  for (let t = 0; t <= 1; t += 0.004) {
    const [x, y] = at(t);
    if (t < 0.16) continue;
    const wide = Math.sin(clamp((t - 0.12) / 0.92, 0, 1) * Math.PI) ** 0.7 * 9.5;
    for (const s of [-1, 1]) {
      const w = wide * (s < 0 ? 1 : 0.72);
      // Cortes entre las barbas
      if (Math.sin(t * 71 + s) > 0.93) continue;
      for (let d = 0; d <= w; d += 0.5) {
        const [px, py] = s < 0 ? [x - d * 0.95, y - d * 0.16] : [x + d * 0.5, y + d * 0.84];
        const k = d > w - 1 ? 0 : 2.6 + (s < 0 ? 1.1 : -0.6) + Math.sin(t * 60 + d) * 0.6 - (d / w) * 0.8;
        b.set(px, py, F[clamp(Math.round(k), 0, 4)]);
      }
    }
  }
  for (let t = 0; t <= 0.98; t += 0.01) {
    const [x, y] = at(t);
    b.set(x, y, t < 0.16 ? 0xe8d8b0 : F[5]);
    b.set(x + 1, y, F[1]);
  }
  return out(b);
}
