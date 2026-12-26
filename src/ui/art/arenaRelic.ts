// Lo que distingue la arena de cada jefe, además del suelo (arenaFloor.ts): el gran dibujo del centro, las cosas que hay
// por los rincones y lo que flota en el aire. Un píxel son 1,25 unidades del mundo. Sin Phaser: se prueba con node --test.
import type { FallTheme } from '../../level/arenaPhase.ts';
import { finalPillar, gear, GOLD } from './arenaObstacles.ts';
import { Board, clamp, CLEAR, type Painted, veil } from './board.ts';
import { FLAMES, K, PILLAR_SIZE } from './obstacleParts.ts';
import { boulder, pine, shards } from './outsideArt.ts';
import { mixColor } from './tint.ts';

const TAU = Math.PI * 2;
const out = (b: Board): Painted => ({ w: b.s, h: b.h, px: b.px });
const mod = (v: number, n: number) => ((v % n) + n) % n;

// --- El dibujo del centro ---

/** Medidas del dibujo: un círculo visto un poco tumbado, como el suelo. */
export const EMBLEM_SIZE = [256, 164] as const;
/** Los que giran o laten tienen varios momentos. */
export const EMBLEM_FRAMES: Partial<Record<FallTheme, number>> = { mar: 8, espacio: 8, distorsion: 8, psique: 6 };

/** Color y fuerza (0-1) en un punto: `r` de 0 (centro) a 1 (borde), `a` el ángulo, (x, y) el píxel desde el centro; nada donde no se pinta. */
type Polar = (r: number, a: number, x: number, y: number, k: number) => readonly [number, number] | undefined;

const ring = (r: number, at: number, half: number) => Math.abs(r - at) < half;
/** ¿Cae en uno de los `n` radios, de ancho `w` píxeles, a esa distancia? */
const ray = (a: number, r: number, n: number, w: number, turn = 0) => {
  const d = mod(a + turn, TAU / n);
  return Math.min(d, TAU / n - d) * r * 100 < w;
};

/** `final`: el sello de la sala del reto final. */
export type Emblem = FallTheme | 'final';
const EMBLEMS: Record<Emblem, Polar> = {
  final: (r, a) => {
    if (r > 0.98) return undefined;
    const G = 0xe8b848;
    if (ring(r, 0.96, 0.014) || ring(r, 0.76, 0.01) || ring(r, 0.3, 0.012)) return [G, 0.9];
    if (r > 0.76) {
      const [n, t, q] = [Math.floor(mod(a, TAU) / (TAU / 12)), mod(a, TAU / 12) / (TAU / 12) - 0.5, (r - 0.86) / 0.07];
      const [u, v] = [Math.abs(t) * 4.4, Math.abs(q)];
      const mark = n % 4 === 0 ? u + v < 0.9 && u + v > 0.5 : n % 4 === 1 ? (u < 0.18 && v < 1) || (v < 0.2 && u < 0.8) : n % 4 === 2 ? Math.abs(u - 0.5) < 0.16 && v < 0.9 : Math.hypot(u, v) < 0.85 && Math.hypot(u, v) > 0.5;
      return mark ? [0xffe8a8, 0.9] : [0x1c1428, 0.5];
    }
    // Estrella de ocho puntas de dos cuadrados cruzados
    for (const turn of [0, TAU / 8]) {
      const s = mod(a + turn, TAU / 4) - TAU / 8;
      const edge = Math.cos(s) * r;
      if (Math.abs(edge - 0.53) < 0.013) return [G, 0.9];
    }
    if (r < 0.3) return ray(a, r, 8, 1.4) ? [G, 0.85] : r < 0.09 ? [0xfff4c8, 0.9] : [0x2a1c38, 0.5];
    return [0x1c1428, 0.32];
  },
  // Quemadura con grietas de fuego
  lava: (r, a, x, y) => {
    const wob = Math.sin(a * 7) * 0.03 + Math.sin(a * 13 + 1) * 0.02;
    if (ring(r, 0.9 + wob, 0.022)) return [0xf0601c, 0.75];
    if (ring(r, 0.9 + wob, 0.06)) return [0x1a0c0c, 0.6];
    if (r > 0.2 && r < 0.86 && ray(a + Math.sin(r * 16) * 0.07 + Math.sin(r * 41) * 0.03, r, 9, 1.3)) return [r < 0.5 ? 0xffc050 : 0xe8501c, 0.85];
    if (r < 0.2) return [r < 0.09 ? 0xffe8a0 : r < 0.14 ? 0xff9a30 : 0xc83c14, 0.85];
    return r < 0.9 + wob ? [0x140a0c, 0.34 - r * 0.12 + ((x + y) % 2 ? 0.05 : 0)] : undefined;
  },
  // Cráter con anillos de roca fundida
  magma: (r, a, x, y) => {
    const j = Math.sin(a * 5 + 1) * 0.035 + Math.sin(a * 11) * 0.02;
    for (const [at, c] of [[0.92, 0xd84418], [0.66, 0xf06a1c], [0.4, 0xff9a30]] as const) {
      const gap = Math.sin(a * 3 + at * 20) > 0.55;
      if (ring(r, at + j, 0.024) && !gap) return [c, 0.85];
      if (ring(r, at + j, 0.062)) return [0x120806, 0.62];
    }
    return r < 0.13 ? [r < 0.07 ? 0xfff0a0 : 0xffa030, 0.9] : r < 0.92 + j ? [0x1c0e0a, (x * 3 + y) % 5 ? 0.24 : 0.36] : undefined;
  },
  // Relieve de olas
  inundada: (r, a, x, y) => {
    if (ring(r, 0.93, 0.014) || ring(r, 0.8, 0.01)) return [0xb8e8ec, 0.6];
    if (r > 0.8 && r < 0.93) return ray(a, r, 28, 2.2) ? [0xb8e8ec, 0.5] : [0x16344a, 0.4];
    if (r > 0.8) return undefined;
    const w = mod(y + Math.sin(x / 9) * 5 + 200, 19);
    return w < 2.4 ? [0xb8e8ec, 0.55] : w < 4 ? [0x16344a, 0.4] : [0x1c4058, 0.18];
  },
  // Copo de nieve
  hielo: (r, a) => {
    const s = mod(a + TAU / 12, TAU / 6) - TAU / 12;
    const [u, v] = [Math.cos(s) * r, Math.abs(Math.sin(s) * r)];
    if (r > 0.96) return undefined;
    if (v < 0.016 && r < 0.92) return [0xffffff, 0.9];
    for (const [at, len] of [[0.34, 0.2], [0.56, 0.24], [0.76, 0.15]]) if (Math.abs(u - at - v * 0.62) < 0.018 && v < len) return [0xffffff, 0.85];
    if (ring(r, 0.2, 0.018)) return [0xffffff, 0.85];
    return ring(r, 0.93, 0.01) ? [0x6ca4d4, 0.55] : v < 0.05 && r < 0.92 ? [0x5c98cc, 0.4] : undefined;
  },
  // Tocón enorme con sus anillos
  raices: (r, a) => {
    const w = r * (1 + Math.sin(a * 3 + 0.7) * 0.035 + Math.sin(a * 7) * 0.018);
    if (w > 0.95) return undefined;
    if (w > 0.86) return [mod(a * 22 + Math.sin(a * 5) * 2, 2) < 0.9 ? 0x3c2818 : 0x5a3e26, 0.95];
    if (w > 0.835) return [0x241810, 0.95];
    if (ray(a + Math.sin(r * 9) * 0.04, r, 5, 1) && w > 0.3) return [0x6a4a2c, 0.95];
    return [mod(w * 15 + Math.sin(a * 4) * 0.1, 1) < 0.3 ? 0x8a6540 : w < 0.12 ? 0x7a5634 : 0xb48c5c, 0.95];
  },
  // Piedra del sol
  ruinas: (r, a) => {
    if (r > 0.96) return undefined;
    if (ring(r, 0.94, 0.016) || ring(r, 0.72, 0.012) || ring(r, 0.4, 0.014)) return [0x4a3a26, 0.85];
    if (r > 0.72) {
      const t = mod(a, TAU / 16) / (TAU / 16);
      return Math.abs(t - 0.5) * 2 < 1 - (r - 0.73) / 0.2 ? [0xd8c090, 0.85] : [0x6e5a3e, 0.6];
    }
    if (r > 0.4) {
      const n = Math.floor(mod(a, TAU) / (TAU / 12));
      const [t, q] = [mod(a, TAU / 12) / (TAU / 12), (r - 0.41) / 0.3];
      if (Math.abs(t - 0.5) > 0.44) return [0x4a3a26, 0.7];
      const mark = n % 3 === 0 ? Math.hypot(t - 0.5, q - 0.5) < 0.26 : n % 3 === 1 ? Math.abs(t - 0.5) < 0.12 || Math.abs(q - 0.5) < 0.12 : mod(q * 3, 1) < 0.4 && Math.abs(t - 0.5) < 0.3;
      return mark ? [0x5e4c34, 0.8] : [0xc4aa7c, 0.5];
    }
    // Cara: ojos y boca
    const [x, y] = [Math.cos(a) * r, Math.sin(a) * r];
    if (Math.hypot(Math.abs(x) - 0.14, y + 0.07) < 0.055 || (Math.abs(y - 0.16) < 0.03 && Math.abs(x) < 0.15) || (Math.abs(x) < 0.02 && y > -0.06 && y < 0.08)) return [0x4a3a26, 0.9];
    return [0xd8c090, 0.7];
  },
  // Esfera de reloj (las agujas van aparte)
  tiempo: (r, a) => {
    if (r > 0.98) return undefined;
    if (ring(r, 0.96, 0.018)) return [0xe8bc58, 0.95];
    if (ring(r, 0.8, 0.008) || ring(r, 0.3, 0.008)) return [0xc89c40, 0.8];
    if (r > 0.8 && r < 0.94) return ray(a, r, 12, 3.2) ? [0xffe49a, 0.95] : ray(a, r, 60, 0.8) ? [0xc89c40, 0.75] : [0x141c34, 0.55];
    if (r < 0.3) return ray(a, r, 8, 2, 0.2) && r > 0.08 ? [0x7fd4ff, 0.5] : [0x141c34, 0.45];
    return [0x141c34, ray(a, r, 12, 0.7) ? 0.62 : 0.4];
  },
  // Galaxia
  espacio: (r, a, x, y, k) => {
    if (r > 0.98) return undefined;
    const arm = Math.cos(2 * (a - Math.log(r + 0.06) * 2.6 + (k / 8) * Math.PI));
    const v = (arm * 0.5 + 0.5) ** 2 * (1 - r) * 1.5 + Math.max(0, 0.34 - r) * 2.6;
    const s = mod(Math.imul(Math.round(x) * 7919 + Math.round(y) * 104729, 2654435761), 997) / 997;
    if (s > 0.985 && v > 0.12) return [0xffffff, 0.95];
    return v > 0.95 ? [0xfff4d8, 0.95] : v > 0.62 ? [0xffb0e8, 0.8] : v > 0.36 ? [0xb868e0, 0.62] : v > 0.17 ? [0x6a48c0, 0.42] : undefined;
  },
  // Remolino que se traga la luz
  distorsion: (r, a, _x, _y, k) => {
    if (r > 0.98) return undefined;
    const s = Math.cos(3 * (a + r * 5.4 - (k / 8) * (TAU / 3)));
    if (r < 0.16) return [0x08040e, 0.95];
    if (s > 0.86) return [0xc07aff, 0.8 * (1 - r * 0.6)];
    if (s > 0.45) return [0x6a2cb0, 0.66 * (1.05 - r)];
    return s < -0.5 ? [0x0c0614, 0.62 * (1.05 - r)] : undefined;
  },
  // Rosa de los vientos
  cielo: (r, a) => {
    if (r > 0.97) return undefined;
    if (ring(r, 0.93, 0.018)) return [0x3c9a78, 0.85];
    if (ring(r, 0.84, 0.008)) return [0xe8bc58, 0.9];
    if (r > 0.85 && r < 0.92) return ray(a, r, 32, 1) ? [0xe8bc58, 0.8] : undefined;
    for (const [n, len, turn] of [[4, 0.8, 0], [4, 0.52, TAU / 8]] as const) {
      const t = mod(a + turn + TAU / n / 2, TAU / n) - TAU / n / 2;
      const [u, v] = [Math.cos(t) * r, Math.sin(t) * r];
      const half = (len - u) * 0.22;
      if (u > 0 && Math.abs(v) < Math.min(half, u * 0.75 + 0.01)) return Math.abs(v) > half - 0.014 ? [0x2c6e58, 0.85] : v < 0 ? [0xffe49a, 0.92] : [0xd0983c, 0.92];
    }
    return ring(r, 0.36, 0.01) ? [0x3c9a78, 0.7] : undefined;
  },
  // Torbellino
  mar: (r, a, _x, _y, k) => {
    if (r > 0.98) return undefined;
    if (r < 0.1) return [0x061c38, 0.95];
    const s = Math.cos(4 * (a + Math.log(r + 0.05) * 2.2 - (k / 8) * (TAU / 4)));
    const f = 1.05 - r;
    return s > 0.9 ? [0xf0fcff, 0.95 * f] : s > 0.6 ? [0x8cdcf4, 0.8 * f] : s > 0 ? [0x2c84b8, 0.55 * f] : [0x0c3458, 0.62 * f];
  },
  // Rueda del origen
  creacion: (r, a) => {
    if (r > 0.98) return undefined;
    const G = 0xc89a3c;
    if (ring(r, 0.95, 0.014) || ring(r, 0.72, 0.012) || ring(r, 0.42, 0.012) || ring(r, 0.2, 0.012)) return [G, 0.9];
    if (r > 0.72 && r < 0.95) {
      // Dieciséis tablas de colores
      const n = Math.floor(mod(a, TAU) / (TAU / 16));
      const [t, q] = [mod(a, TAU / 16) / (TAU / 16) - 0.5, (r - 0.835) / 0.09];
      const d = Math.abs(t) * 2.1 + Math.abs(q);
      const c = [0xf0683c, 0x4c9ce8, 0x5cc04c, 0xf4d040, 0x98dcf4, 0xc84848, 0xa058c8, 0xc49c50, 0x88b8f0, 0xf070b8, 0x98c448, 0x8c8494, 0x5c4490, 0x584c50, 0xa8acc0, 0xf4a8d8][n];
      return d < 0.62 ? [t + q < -0.1 ? mixColor(c, 0xffffff, 0.45) : c, 0.92] : d < 0.86 ? [0x7a5420, 0.85] : undefined;
    }
    if (r > 0.42) return ray(a, r, 4, 2.4, TAU / 8) ? [G, 0.9] : ray(a, r, 16, 0.9) ? [0xe4c880, 0.8] : undefined;
    return r < 0.2 ? [r < 0.09 ? 0xffffff : 0xffe49a, 0.85] : ray(a, r, 8, 1.6) ? [G, 0.7] : undefined;
  },
  // Aro del arcoíris con el sol dentro
  arcoiris: (r, a) => {
    const c = [0xd84848, 0xe88838, 0xe8c848, 0x58b858, 0x4c98d8, 0x6c60c8, 0xa858c0];
    if (r > 0.97) return undefined;
    if (r > 0.62) return [c[Math.min(6, Math.floor((0.97 - r) / 0.05))], 0.6];
    if (r > 0.595) return [0x3c1c14, 0.7];
    const sun = 0.36 + 0.13 * Math.abs(mod((a / TAU) * 14, 1) - 0.5) * 2;
    if (r < 0.25) return [r > 0.225 ? 0x8a4a18 : 0xffd860, 0.9];
    return r < sun ? [0xf4a838, 0.88] : r < sun + 0.022 ? [0x8a4a18, 0.85] : undefined;
  },
  // Marca de un rayo caído
  tormenta: (r, a) => {
    const j = a + Math.sin(r * 23) * 0.09 + Math.sin(r * 57 + 2) * 0.05;
    if (r > 0.98) return undefined;
    if (ray(j, r, 7, 1.1) && r < 0.94) return [r < 0.45 ? 0xffffff : 0xffe450, 0.95 * (1.15 - r)];
    if (ray(j, r, 7, 3) && r < 0.9) return [0x5c9ce8, 0.6 * (1.1 - r)];
    const t = r + Math.sin(a * 9) * 0.05;
    return t < 0.2 ? [0xffffff, 0.8] : t < 0.62 ? [0x0c1016, 0.5 * (1.1 - t)] : undefined;
  },
  // Ondas de la mente, con un ojo en medio
  psique: (r, _a, x, y, k) => {
    if (r > 0.97) return undefined;
    const [u, v] = [x / 128, y / 80];
    const lid = 0.2 - u * u * 1.25;
    if (Math.abs(u) < 0.4 && Math.abs(v) < lid) {
      const q = Math.hypot(u, v * 0.8);
      return q < 0.045 ? [0x1c0828, 0.95] : q < 0.12 ? [q < 0.07 ? 0xff70d0 : 0xd048c0, 0.95] : Math.abs(v) > lid - 0.022 ? [0xffb8f0, 0.95] : [0xf8e4ff, 0.82];
    }
    const w = mod(r * 6 - k / 6, 1);
    return w < 0.16 && r > 0.3 ? [0xff90e0, 0.75 * (1.1 - r)] : w < 0.3 && r > 0.3 ? [0x2c1040, 0.4 * (1.1 - r)] : undefined;
  },
};

export function emblemPixels(theme: Emblem, frame = 0): Painted {
  const [w, h] = EMBLEM_SIZE;
  const b = new Board(w, h, true);
  const f = EMBLEMS[theme];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const [dx, dy] = [x + 0.5 - w / 2, y + 0.5 - h / 2];
    const [u, v] = [dx / (w / 2 - 2), dy / (h / 2 - 2)];
    const c = f(Math.hypot(u, v), Math.atan2(v, u), dx, dy, frame);
    if (c) b.px[y * w + x] = veil(c[0], Math.min(1, c[1]));
  }
  return out(b);
}

// --- Cosas por los rincones ---

export const RELIC_SIZE = [44, 50] as const;
export const RELIC_KINDS = 2;
const [CX, FT] = [22, 45];
type Pal = Record<string, number>;
const shadow = (b: Board, r = 12) => b.oval(CX + 2, FT, r, 3, 0x05060e, 0.38);

const KELP = { d: 0x1c5a50, m: 0x2f8a6c, l: 0x7cd4a0 };
/** Cintas de alga que suben ondulando. */
const kelp = (b: Board, list: readonly (readonly [number, number, number])[]) => {
  for (const [x0, h, p] of list) for (let k = 0; k < h; k++) {
    const x = x0 + Math.round(Math.sin(k / 4 + p) * 2.2);
    b.rect(x, FT - k, 3, 1, KELP.m);
    b.set(x, FT - k, KELP.l);
    b.set(x + 2, FT - k, KELP.d);
    if (k % 6 === 2) b.stamp(k % 12 === 2 ? x + 3 : x - 3, FT - k - 2, k % 12 === 2 ? ['.ll', 'lm.', 'd..'] : ['ll.', '.ml', '..d'], KELP);
  }
};
const HOURGLASS = ['kkkkkkkkkkkkkk', 'kGGGgggggGGDDk', 'kkkkkkkkkkkkkk', '.kbWbbbbbbBBk.', '.kbWsssssssBk.', '.kbWsssssssBk.', '..kbWsssssBk..', '...kbWsssBk...', '....kbWsBk....', '.....ksBk.....', '.....ksBk.....', '....kbsbBk....', '...kbWsbbBk...', '..kbWbsbbbBk..', '.kbWbbsbbbbBk.', '.kbWbsssbbbBk.', '.kbWsssssssBk.', 'kkkkkkkkkkkkkk', 'kGGGgggggGGDDk', 'kkkkkkkkkkkkkk'];
const VASE = ['...kkkkkk...', '..klLLmmdk..', '...kkkkkk...', '....kLmk....', '....kLmk....', '..kkLLmdkk..', '.kLLLmmmddk.', 'kLLrRrRrRddk', 'kLWLLmmmmddk', 'kLWLLmmmmddk', 'kLLrRrRrRddk', '.kLLmmmmddk.', '.kLLmmmmddk.', '..kLmmmddk..', '...kLmmdk...', '...kkkkkk...', '..kLLmmddk..', '..kkkkkkkk..'];
const IDOL = ['..kkkkkkkk..', '.kLLLLmmmdk.', 'kLLLLLmmmddk', 'kLkkkmmkkkdk', 'kLkWkmmkWkdk', 'kLLkmmmmkddk', 'kLLLmkkmmddk', 'kLLLmkkmmddk', 'kLLmmmmmmddk', 'kLkkkkkkkkdk', 'kLkWkWkWkkdk', 'kLLkkkkkkddk', '.kLLmmmmddk.', '.kkkkkkkkkk.', 'kLLLLmmmmddk', 'kLrLrmrmrddk', 'kLLLLmmmmddk', 'kkkkkkkkkkkk'];
const BELL = ['......kk......', '.....kGGk.....', '.....kkkk.....', '....kGgDDk....', '...kGWggDDk...', '..kGWGggDDDk..', '..kGWGggDDDk..', '..kGWGggDDDk..', '..krrrrrrrrk..', '..kGWGggDDDk..', '.kGWGGggDDDDk.', '.kGWGGggDDDDk.', 'kGGGGGgggDDDDk', 'kkkkkkkkkkkkkk', '.....kGDk.....', '......kk......'];
const FEATHER = ['.........kk.', '.......kkyWk', '......kyyyWk', '.....koyyyk.', '....koooyyk.', '....koooyk..', '...krrooyk..', '...krrrook..', '..kprrrok...', '..kpprrrk...', '..kbpprk....', '.kbbbpk.....', '.kbbbk......', '.kgbk.......', '.kgk........', '.kw.........', 'kw..........', 'w...........'];
const SPOON = ['....kkkk....', '...kWWssk...', '..kWWWssdk..', '..kWWsssdk..', '..kWsssddk..', '...kssddk...', '....ksdk....', '....ksdk....', '.....ksdk...', '......ksdk..', '......ksdk..', '.....ksdk...', '....ksdk....', '....ksdk....', '....ksdk....', '....ksdk....', '....kkkk....'];
const PINWHEEL = ['....kkk......', '...krrRk..kk.', '....krrRkkyyk', '.....krRkyyYk', '..kkkkkWkYYk.', '.kbbBBkWkkkk.', 'kbbBBkkkgGk..', '.kkkk.kggGGk.', '......kgGGk..', '.......kkk...'];
const TABLET = ['..kkkkkkkk..', '.kWWppppPDk.', 'kWppppppPPDk', 'kWpppggpPPDk', 'kWppgppgPPDk', 'kWppgppgPPDk', 'kWpppggpPPDk', 'kWppppgpPPDk', 'kWpppgppPPDk', 'kWppggggPPDk', 'kWppppppPPDk', '.kpppppPPDk.', '..kpppPPDk..', '...kpPPDk...', '....kPDk....', '.....kk.....'];
const at = (b: Board, art: readonly string[], x: number, foot: number, pal: Pal) => b.stamp(x - (art[0].length >> 1), foot - art.length + 1, art, { k: K, ...pal });

type RelicDraw = (b: Board) => void;
/** Cristales negros con brasas dentro. */
const obsidian: RelicDraw = (b) => {
  shadow(b);
  b.oval(CX, FT - 1, 13, 4, 0xff5a1a, 0.24);
  shards(b, CX, FT, [[-0.5, 16, 7, 0x4a3440, -5], [0.5, 14, 7, 0x3c2a34, 6], [0.05, 27, 10, 0x5c4450, 0], [-0.2, 11, 5, 0xe8581c, -4], [0.3, 9, 4, 0xffa030, 5]]);
};
/** Volcancito que humea lava. */
const vent: RelicDraw = (b) => {
  shadow(b, 15);
  const t = [0x24161a, 0x3c282a, 0x54393a, 0x74534e, 0x98756a];
  for (let y = FT - 19; y <= FT; y++) for (let x = -16; x <= 16; x++) {
    const k = (y - FT + 19) / 19;
    const half = 5 + k * 10.5 + (b.speck(3, y >> 1, 4) - 0.5) * 1.6;
    if (Math.abs(x) > half) continue;
    const u = x / half;
    const flow = Math.abs(x - 2 - Math.sin(y / 4) * 2) < 2 - k * 0.7 || (k > 0.35 && Math.abs(x + 5 + k * 3) < 1.1);
    b.set(CX + x, y, Math.abs(x) > half - 1 ? K : flow ? (b.speck(x, y, 5) > 0.6 ? 0xffd860 : 0xff7a24) : t[clamp(Math.round(2.6 - u * 1.8 + (b.speck(x >> 1, y >> 1, 6) - 0.5) * 1.6), 0, 4)]);
  }
  b.oval(CX, FT - 19, 6, 2.4, K);
  b.oval(CX, FT - 19, 4.6, 1.5, 0xffc040);
  for (const [x, y, r] of [[-3, -26, 2.6], [2, -32, 3.4], [-1, -39, 2.4]]) b.oval(CX + x, FT + y, r, r, 0x8a7a7c, 0.55);
};
const RELICS: Record<FallTheme, readonly [RelicDraw, RelicDraw]> = {
  lava: [obsidian, vent],
  magma: [vent, obsidian],
  inundada: [
    (b) => { shadow(b); kelp(b, [[14, 24, 0], [21, 33, 1.5], [28, 20, 3]]); },
    (b) => {
      shadow(b);
      at(b, VASE, CX, FT, { L: 0xd89068, m: 0xb46848, d: 0x7c4030, W: 0xf8d0b0, r: 0x2c4a6c, R: 0x7cb8d8, l: 0xf0b890 });
      kelp(b, [[32, 13, 2]]);
    },
  ],
  mar: [
    (b) => { shadow(b, 14); kelp(b, [[9, 20, 2], [16, 35, 0], [24, 28, 1.2], [31, 16, 3]]); },
    (b) => {
      // Ostra abierta con su perla
      shadow(b, 15);
      for (let y = -15; y <= 0; y++) for (let x = -14; x <= 14; x++) {
        const d = Math.hypot(x / 14, y / 15);
        if (d <= 1) b.set(CX + x, FT - 7 + y, d > 0.92 ? K : Math.cos(Math.atan2(y, x) * 11) > 0.1 ? (x < 0 ? 0xf4b8c8 : 0xd88aa4) : x < 0 ? 0xe098b0 : 0xb86a88);
      }
      b.oval(CX, FT - 5, 14.6, 5.4, K);
      b.oval(CX, FT - 5.4, 13.4, 4.2, 0xfff0f0);
      b.oval(CX + 1, FT - 4.6, 12, 3, 0xe8c4d0);
      b.oval(CX, FT - 9, 5, 5, K);
      b.oval(CX, FT - 9, 4, 4, 0xd8d8f0);
      b.oval(CX - 1, FT - 10, 2.4, 2.4, 0xffffff);
      b.oval(CX, FT - 1, 14, 3.4, 0xb86a88);
    },
  ],
  hielo: [
    (b) => { b.oval(CX, FT, 15, 4, 0x6c8cb8, 0.4); shards(b, CX, FT, [[-0.55, 17, 8, 0x7cc0ec, -6], [0.5, 19, 8, 0x5ca4dc, 6], [0, 33, 11, 0xa8e0fc, 0], [-0.2, 13, 6, 0xd8f4ff, -4]]); },
    (b) => pine(b, CX, FT, 38, 9),
  ],
  raices: [
    (b) => {
      // Raíz que sale y vuelve a entrar en la tierra
      shadow(b, 16);
      for (let k = 0; k <= 60; k++) {
        const a = Math.PI * (1 - k / 60);
        const [x, y, r] = [CX + Math.cos(a) * 13, FT - Math.sin(a) * 20, 3.6 - Math.sin(a) * 1.1];
        b.oval(x, y, r + 1, r + 1, K);
      }
      for (let k = 0; k <= 60; k++) {
        const a = Math.PI * (1 - k / 60);
        const [x, y, r] = [CX + Math.cos(a) * 13, FT - Math.sin(a) * 20, 3.6 - Math.sin(a) * 1.1];
        b.oval(x, y, r, r, 0x5a3e26);
        b.oval(x - 0.8, y - 0.9, r * 0.6, r * 0.6, k % 7 < 2 ? 0x74543a : 0x8a6a46);
      }
      b.stamp(CX - 1, FT - 31, ['..l.ll.', 'll.lmml', 'lml.md.', '.md.d..', '..dd...', '...d...', '...d...'], { l: 0xa8e070, m: 0x5ca848, d: 0x2f6a34 });
      b.stamp(CX - 14, FT - 11, ['.ll', 'lmd', '.d.'], { l: 0xa8e070, m: 0x5ca848, d: 0x2f6a34 });
    },
    (b) => {
      shadow(b, 14);
      for (const [x, h, r, c] of [[-7, 13, 7, [0x7a2030, 0xc03c3c, 0xf0785c]], [6, 22, 9.5, [0x7a2030, 0xc03c3c, 0xf0785c]], [13, 8, 5, [0x7a4a20, 0xc88438, 0xf4c070]]] as const) {
        b.rect(CX + x - 2, FT - h, 5, h, K);
        b.rect(CX + x - 1, FT - h, 3, h, 0xf0e2c4);
        b.rect(CX + x + 1, FT - h, 1, h, 0xc0aa88);
        for (let j = Math.floor(-r * 0.8); j <= 1; j++) for (let i = -r; i <= r; i++) {
          const d = Math.hypot(i / r, j / (r * 0.8));
          if (d <= 1) b.set(CX + x + i, FT - h + j, d > 0.88 || j === 1 ? K : c[clamp(Math.round(1.5 - i / r - j / r - 0.6), 0, 2)]);
        }
        for (const [i, j] of [[-0.4, -0.45], [0.35, -0.25], [0, -0.62]]) b.rect(CX + x + i * r, FT - h + j * r, 2, 2, 0xfff4e0);
      }
    },
  ],
  ruinas: [
    (b) => { shadow(b); at(b, VASE, CX, FT, { L: 0xe0b888, m: 0xb88858, d: 0x7c5838, W: 0xfff0d0, r: 0x5a3828, R: 0xf0dcb4, l: 0xf0d0a0 }); },
    (b) => { shadow(b); at(b, IDOL, CX, FT, { L: 0xd4bc92, m: 0xa88c64, d: 0x6e5a40, W: 0xf0dcb4, r: 0x5e4c34 }); b.stamp(CX - 8, FT - 2, ['.l..', 'lml.', 'mdml'], { l: 0x9cb85c, m: 0x647e40, d: 0x4a6032 }); },
  ],
  tiempo: [
    (b) => { shadow(b); at(b, HOURGLASS, CX, FT, { G: 0xffe49a, g: 0xd8a440, D: 0x966a28, b: 0x8cc8ec, W: 0xffffff, B: 0x4c84b4, s: 0xf4d078 }); },
    (b) => {
      // Engranaje medio enterrado
      gear(b, CX, FT - 6, 14, GOLD, 0.25);
      b.px.fill(CLEAR, (FT + 1) * RELIC_SIZE[0]);
      b.rect(CX - 14, FT, 28, 1, K);
      b.oval(CX, FT + 1, 17, 2.4, 0x05060e, 0.45);
    },
  ],
  espacio: [
    (b) => { shadow(b); b.oval(CX, FT - 14, 15, 18, 0xff90f0, 0.12); shards(b, CX, FT, [[-0.5, 17, 7, 0x9058e0, -5], [0.48, 19, 8, 0x6c44cc, 5], [0.04, 30, 10, 0xf0a0f4, 0], [-0.2, 12, 5, 0xffe0ff, -4]]); },
    (b) => {
      // Planeta con anillo que flota
      b.oval(CX, FT, 9, 2.4, 0x05060e, 0.4);
      const [cx, cy, R] = [CX, FT - 20, 10];
      const band = (y0: number, y1: number) => { for (let k = 0; k < 90; k++) { const a = (k / 90) * TAU; const [x, y] = [Math.cos(a) * 18, Math.sin(a) * 5 - Math.cos(a) * 3]; if (Math.sin(a) >= y0 && Math.sin(a) <= y1) for (const q of [0, 1, 2]) b.set(cx + x * (1 - q * 0.07), cy + y * (1 - q * 0.07), [0xffe4b0, 0xe8b878, 0xb07c58][q]); } };
      band(-1, 0);
      for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) {
        const d = Math.hypot(x, y);
        if (d > R) continue;
        const t = mod(y + x * 0.3 + Math.sin(x / 3) * 0.8, 7);
        const c = t < 2 ? 0xf0906c : t < 4.4 ? 0xd86c5c : 0xf8c08c;
        b.set(cx + x, cy + y, d > R - 1 ? K : x + y > 5 ? mixColor(c, 0x301848, 0.5) : x + y < -8 ? mixColor(c, 0xffffff, 0.45) : c);
      }
      band(0, 1);
    },
  ],
  distorsion: [
    (b) => {
      // Islote del revés: la hierba abajo y la piedra en punta hacia arriba
      b.oval(CX, FT, 11, 2.6, 0x05060e, 0.42);
      const t = [0x2c2440, 0x443a5c, 0x60547c, 0x84789c];
      for (let y = 0; y < 24; y++) {
        const half = 2 + y * 0.52 + (b.speck(y >> 1, 2, 9) - 0.5) * 2.4;
        for (let x = Math.ceil(-half); x <= half; x++) b.set(CX + x, FT - 34 + y, Math.abs(x) > half - 1 || y === 0 ? K : t[clamp(Math.round(2.4 - (x / half) * 1.6 + (b.speck(x >> 1, y >> 1, 3) - 0.5) * 1.4), 0, 3)]);
      }
      b.rect(CX - 14, FT - 10, 29, 4, 0x3c9460);
      b.rect(CX - 14, FT - 10, 29, 1, 0x1c4a38);
      for (let x = -14; x < 15; x += 2) b.rect(CX + x, FT - 6, 1, 1 + Math.floor(b.speck(x, 1, 4) * 4), 0x7ce09c);
    },
    (b) => {
      // Llamas de sombra que miran
      shadow(b);
      for (const [x, y, k] of [[-13, 0, 0], [2, -1, 2], [-6, 3, 1]]) b.stamp(CX + x, FT - 12 + y, FLAMES[k], { r: 0x24103c, o: 0x4c1c84, y: 0x7a30c0, w: 0xa860f0, W: 0xe8c8ff });
      for (const [x, y] of [[-6, -9], [4, -12]]) b.stamp(CX + x, FT + y, ['r..r', 'Wr.r'], { r: 0xff5050, W: 0xffd0d0 });
    },
  ],
  cielo: [
    (b) => {
      // Nubecilla
      for (const [x, y, r] of [[-9, -7, 7], [0, -10, 10], [10, -7, 7]]) b.oval(CX + x, FT + y, r + 1, r * 0.8 + 1, 0x6c98cc);
      for (const [x, y, r] of [[-9, -7, 7], [0, -10, 10], [10, -7, 7]]) b.oval(CX + x, FT + y, r, r * 0.8, 0xb8d4f4);
      for (const [x, y, r] of [[-9, -8, 6], [-1, -12, 8.4], [9, -8, 5.6]]) b.oval(CX + x, FT + y, r, r * 0.74, 0xe4f1fd);
      for (const [x, y, r] of [[-10, -10, 3.4], [-3, -15, 5]]) b.oval(CX + x, FT + y, r, r * 0.66, 0xffffff);
    },
    (b) => {
      b.oval(CX + 1, FT, 6, 2, 0x4c74a8, 0.4);
      b.rect(CX - 1, FT - 24, 3, 25, K);
      b.rect(CX, FT - 24, 1, 24, 0xd8a868);
      at(b, PINWHEEL, CX, FT - 20, { r: 0xf4685c, R: 0xc03c44, y: 0xffe070, Y: 0xd8a030, b: 0x6cc0f8, B: 0x3c80c8, g: 0x8ce078, G: 0x4ca048, W: 0xffffff });
    },
  ],
  creacion: [
    (b) => {
      // Jarrón blanco con lirios de oro
      shadow(b, 10);
      for (const [x, y] of [[-8, -27], [0, -34], [8, -28], [-4, -22], [5, -21]]) {
        b.rect(CX + Math.round(x * 0.5), FT + y + 5, 1, -y - 13, 0x5c9448);
        b.stamp(CX + x - 3, FT + y, ['.g.G.g.', 'gWgGgWg', '.gWWWg.', '..gYg..', '...m...'], { g: 0xe8b848, G: 0xffe49a, W: 0xffffff, Y: 0xf0903c, m: 0x5c9448 });
      }
      for (const [x, y] of [[-9, -17], [8, -16]]) b.stamp(CX + x - 2, FT + y, ['.ll.', 'lmmd', '.dd.'], { l: 0xa0d878, m: 0x5c9448, d: 0x38683c });
      at(b, ['.kkkkkkkk.', 'kWWLLLmmdk', '.kkkkkkkk.', '..kLLmdk..', '.kWLLmmdk.', 'kWLGGGGmdk', 'kWLLLmmddk', '.kLLLmmdk.', '..kLmmdk..', '.kkkkkkkk.'], CX, FT, { W: 0xffffff, L: 0xf0eade, m: 0xccc0ac, d: 0x94866e, G: 0xe8b848 });
    },
    (b) => { shadow(b, 9); b.oval(CX, FT - 12, 13, 14, 0xffe49a, 0.2); at(b, TABLET, CX, FT - 3, { W: 0xffffff, p: 0xb8e4ff, P: 0x74b4ec, D: 0x3c74b8, g: 0xffffff }); },
  ],
  arcoiris: [
    (b) => {
      // Campana sagrada en su arco
      shadow(b, 15);
      for (const x of [-15, 12]) { b.rect(CX + x, FT - 34, 4, 35, K); b.rect(CX + x + 1, FT - 33, 2, 33, 0xc03828); b.rect(CX + x + 1, FT - 33, 1, 33, 0xf47c58); }
      b.rect(CX - 19, FT - 38, 39, 5, K);
      b.rect(CX - 18, FT - 37, 37, 3, 0xc03828);
      b.rect(CX - 18, FT - 37, 37, 1, 0xf47c58);
      at(b, BELL, CX, FT - 16, { G: 0xffe49a, W: 0xffffff, g: 0xe0a83c, D: 0x9a6a24, r: 0xd84838 });
    },
    (b) => { b.oval(CX - 3, FT, 6, 2, 0x05060e, 0.38); b.oval(CX + 1, FT - 12, 11, 14, 0xffb04a, 0.14); at(b, FEATHER, CX + 1, FT, { y: 0xffe070, W: 0xffffff, o: 0xf4a038, r: 0xe04c3c, p: 0xc050b0, b: 0x4c90e0, g: 0x50b868, w: 0xf8f0e0 }); },
  ],
  tormenta: [
    (b) => {
      // Pararrayos con su bola de cobre
      shadow(b, 10);
      boulder(b, CX, FT - 3, 9, 6, 0x3c4654, 0x76849a, 5, undefined, false);
      b.rect(CX - 1, FT - 38, 3, 33, K);
      b.rect(CX, FT - 38, 1, 33, 0xc8d4e4);
      for (const y of [-14, -21]) { b.rect(CX - 4, FT + y, 9, 4, K); b.rect(CX - 3, FT + y + 1, 7, 2, 0xc87c48); b.rect(CX - 3, FT + y + 1, 2, 2, 0xf4b888); }
      b.oval(CX + 0.5, FT - 38, 4.4, 4.4, K);
      b.oval(CX + 0.5, FT - 38, 3.4, 3.4, 0xe0944c);
      b.oval(CX - 0.4, FT - 39, 1.6, 1.6, 0xffe0b8);
      for (const [x, y, art] of [[5, -46, ['..y', '.yW', 'yWy', '.Wy', 'yW.', 'y..']], [-9, -44, ['y..', 'Wy.', '.Wy', 'yW.', '.y.']]] as const) b.stamp(CX + x, FT + y, art, { y: 0xffe450, W: 0xffffff });
    },
    (b) => { shadow(b); b.oval(CX, FT - 11, 15, 14, 0xffe450, 0.14); shards(b, CX, FT, [[-0.5, 15, 7, 0xe8b830, -5], [0.52, 16, 7, 0xd09820, 5], [0.03, 26, 9, 0xffe860, 0], [-0.2, 11, 5, 0xffffd0, -3]]); },
  ],
  psique: [
    (b) => { b.oval(CX, FT, 7, 2.2, 0x05060e, 0.4); b.oval(CX, FT - 18, 13, 15, 0xff90e0, 0.16); at(b, SPOON, CX, FT - 8, { W: 0xffffff, s: 0xc4cce0, d: 0x7c88a8 }); },
    (b) => { shadow(b); b.oval(CX, FT - 13, 14, 16, 0xff70d0, 0.14); shards(b, CX, FT, [[-0.48, 16, 7, 0xc060d0, -5], [0.5, 15, 7, 0xa048b8, 5], [0, 28, 10, 0xf48ce4, 0], [0.2, 11, 5, 0xffd8f8, 4]]); },
  ],
};

export function relicPixels(theme: FallTheme, kind: number): Painted {
  const b = new Board(...RELIC_SIZE, true);
  RELICS[theme][kind % RELIC_KINDS](b);
  return out(b);
}

/** Pilar del reto final; `frame` -1: con el fuego apagado. */
export function finalPillarPixels(frame: number): Painted {
  const b = new Board(...PILLAR_SIZE, true);
  finalPillar(b, frame);
  return out(b);
}

// --- Lo que flota en el aire ---

export interface Air {
  /** Dibujos entre los que se reparten las motas, y sus colores. */
  art: readonly (readonly [readonly string[], Pal])[];
  /** Cuántas hay en una sala normal. */
  n: number;
  /** Unidades del mundo por segundo, a lo ancho y a lo alto (negativo: suben). */
  vx: number;
  vy: number;
  /** Vaivén a los lados, en unidades. */
  sway: number;
  /** Se encienden y se apagan. */
  blink?: true;
  /** Cae algún rayo de vez en cuando. */
  bolts?: true;
}
const DOT = ['a'];
const BIT = ['ab', 'bc'];
const PLUS = ['.a.', 'aba', '.a.'];
const STARLET = ['..a..', '..a..', 'aabaa', '..a..', '..a..'];
const LEAFLET = ['..ab', '.abb', 'abc.', 'c...'];
const FLUFF = ['....a', '..aab', '.aabb', 'aabb.', 'c....'];
const BUBBLE = ['.aa.', 'ab.c', 'a..c', '.cc.'];
const hot: Air['art'] = [[BIT, { a: 0xfff0a0, b: 0xffa030, c: 0xe04a18 }], [DOT, { a: 0xffc850 }], [DOT, { a: 0xff7a24 }]];
const wet: Air['art'] = [[BUBBLE, { a: 0xe8fcff, b: 0xffffff, c: 0x7cc8e8 }], [['ab', 'bc'], { a: 0xffffff, b: 0xa8e0f4, c: 0x6cb4d8 }], [DOT, { a: 0xc8f0ff }]];
export const AIR: Record<FallTheme, Air> = {
  lava: { art: hot, n: 26, vx: 6, vy: -58, sway: 14, blink: true },
  magma: { art: hot, n: 30, vx: -8, vy: -66, sway: 18, blink: true },
  inundada: { art: wet, n: 18, vx: 0, vy: -40, sway: 9 },
  mar: { art: wet, n: 26, vx: 0, vy: -46, sway: 11 },
  hielo: { art: [[PLUS, { a: 0xffffff, b: 0xffffff }], [['aa', 'aa'], { a: 0xffffff }], [DOT, { a: 0xe8f8ff }]], n: 30, vx: -16, vy: 38, sway: 18 },
  raices: { art: [[LEAFLET, { a: 0xc8e070, b: 0x7ca83c, c: 0x4c6c28 }], [LEAFLET, { a: 0xf0b860, b: 0xc07c34, c: 0x7c4c20 }], [DOT, { a: 0xe0ff90 }]], n: 18, vx: -12, vy: 32, sway: 26 },
  ruinas: { art: [[['aa'], { a: 0xf0dcb4 }], [DOT, { a: 0xfff0d0 }]], n: 20, vx: 34, vy: 5, sway: 8, blink: true },
  tiempo: { art: [[PLUS, { a: 0xe8bc58, b: 0xffffff }], [DOT, { a: 0xffe49a }], [DOT, { a: 0x9cdcff }]], n: 24, vx: 0, vy: -26, sway: 12, blink: true },
  espacio: { art: [[STARLET, { a: 0xe0b0ff, b: 0xffffff }], [PLUS, { a: 0xffc0f0, b: 0xffffff }], [DOT, { a: 0xffffff }]], n: 26, vx: 3, vy: -4, sway: 4, blink: true },
  distorsion: { art: [[['..aab', 'aab..'], { a: 0x8a48d8, b: 0xd8a0ff }], [['aab'], { a: 0x6a2cb0, b: 0xb070f0 }], [DOT, { a: 0xff6060 }]], n: 22, vx: 44, vy: -8, sway: 20, blink: true },
  cielo: { art: [[['aaaabbbb'], { a: 0xdcecfc, b: 0xffffff }], [['aaabb'], { a: 0xdcecfc, b: 0xffffff }], [FLUFF, { a: 0xffffff, b: 0xe4f0fc, c: 0xb8d0ec }]], n: 18, vx: 150, vy: 8, sway: 10 },
  creacion: { art: [[PLUS, { a: 0xffe070, b: 0xffffff }], [['aa', 'aa'], { a: 0xfff4c0 }], [DOT, { a: 0xffd050 }]], n: 28, vx: 0, vy: -30, sway: 12, blink: true },
  arcoiris: { art: [[FLUFF, { a: 0xffe070, b: 0xf08838, c: 0xd84848 }], [FLUFF, { a: 0x90e078, b: 0x4c98d8, c: 0xa858c0 }], [DOT, { a: 0xffc850 }]], n: 20, vx: -10, vy: 36, sway: 24 },
  tormenta: { art: [[['...a', '..a.', '.b..', 'b...'], { a: 0xb8d0e8, b: 0x7c98b4 }], [['..a', '.a.', 'b..'], { a: 0xa0bcd8, b: 0x6c88a4 }]], n: 64, vx: -170, vy: 520, sway: 0, bolts: true },
  psique: { art: [[['..a..', '.a.a.', 'a...b', '.b.b.', '..b..'], { a: 0xffc0f4, b: 0xd060d0 }], [['aaa', 'a.b', 'bbb'], { a: 0xf0a0ff, b: 0xa050c8 }], [DOT, { a: 0xffe0ff }]], n: 20, vx: 0, vy: -20, sway: 14, blink: true },
};
export function airPixels(theme: FallTheme, i: number): Painted {
  const [rows, pal] = AIR[theme].art[i];
  const b = new Board(rows[0].length, rows.length, true);
  b.stamp(0, 0, rows, pal);
  return out(b);
}
