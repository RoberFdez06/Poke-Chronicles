// Los 24 motivos de los ataques (data/moveSignatures.ts) dibujados de verdad, por capas y con 4 fotogramas: son los
// proyectiles, los trozos que saltan al golpear y el corazón de cada icono. Miden 1 de radio, centrados, y miran a la
// derecha (+x); los que se mueven dejan su cola hacia −x.
import type { Look } from '../../data/moveSignatures';
import { arc, boltLine, cloud, facets, glint, lump, type P2, type Pen, poly, type Pt, type Puff, rnd, slim, strip, TAU, TPen } from './cel';
import { RAMPS, type Ramp, TYPE_RAMP } from './pixelPalette';

export const FRAMES = 4;
export interface MotifOpts {
  /** Fotograma (0-3). */
  f: number;
  seed: number;
  /** De dónde viene la luz, ya girada con el dibujo. */
  lx: number;
  ly: number;
  type: string;
}
const WHITE = 0xffffff;
const at = (a: number, r: number, k = 1): P2 => [Math.cos(a) * r, Math.sin(a) * r * k];

/** Contorno redondeado irregular de `n` puntos. */
const blobby = (n: number, seed: number, lo: number, hi: number, rot = 0): P2[] => Array.from({ length: n }, (_, i) => at(rot + (i / n) * TAU, lo + rnd(seed + i * 5.3) * (hi - lo)));

/** Lengua de fuego: gota con la cola que ondea. */
const tongue = (len: number, w: number, sway: number, ph: number): Pt[] => {
  const n = 7;
  return Array.from({ length: n + 1 }, (_, i) => {
    const u = i / n;
    const h = u < 0.28 ? Math.sin((u / 0.28) * (Math.PI / 2)) : ((1 - u) / 0.72) ** 0.8;
    return [0.95 - u * len, Math.sin(ph + u * 3.4) * sway * u, w * h] as Pt;
  });
};

type Draw = (p: Pen, R: Ramp, o: MotifOpts) => void;

const flame: Draw = (p, R, { f, seed }) => {
  const ph = (f / FRAMES) * TAU + seed;
  const main = tongue(2.7, 0.82, 0.42, ph);
  const side = (s: number, l: number): Pt[] => [[0.3, 0.42 * s, 0.3], [-0.45, 0.72 * s, 0.26], [-1 - l * 0.5, (0.86 + l * 0.2) * s, 0]];
  const l1 = f % 2 ? 0.5 : 0;
  strip(p, main, R[1]);
  strip(p, side(1, l1), R[1]);
  strip(p, side(-1, 0.5 - l1), R[1]);
  strip(p, slim(tongue(2.25, 0.82, 0.36, ph), 0.82, 0.03), R[2]);
  strip(p, slim(side(1, l1), 0.6, 0.16, -0.08), R[2]);
  strip(p, slim(side(-1, 0.5 - l1), 0.6, 0.16, 0.08), R[2]);
  strip(p, slim(tongue(1.85, 0.8, 0.26, ph), 0.68, 0), R[3]);
  strip(p, slim(tongue(1.35, 0.76, 0.14, ph), 0.5, -0.05), R[4]);
  strip(p, slim(tongue(0.85, 0.7, 0.05, ph), 0.32, -0.12), R[5]);
  // Chispa suelta detrás
  p.ball(-1.75 - (f % 2) * 0.25, Math.sin(ph + 2) * 0.4, 0.14, 0.14, R[f % 2 ? 3 : 2]);
};

const drop: Draw = (p, R, o) => {
  const { f, lx, ly, type } = o;
  if (type !== 'water') {
    // Babas: bola que tiembla con goterones detrás
    const w = Math.sin((f / FRAMES) * TAU) * 0.08;
    const parts: [number, number, number][] = [[0, 0, 0.92 + w], [-0.78, 0.2 - w * 2, 0.5], [-1.3, -0.12 + w * 2, 0.28]];
    for (const [x, y, r] of parts) p.ball(x, y, r * (1 + w), r * (1 - w), R[1]);
    for (const [x, y, r] of parts) p.ball(x + lx * r * 0.14, y + ly * r * 0.14, r * 0.8, r * 0.8, R[2]);
    for (const [x, y, r] of parts) p.ball(x + lx * r * 0.3, y + ly * r * 0.3, r * 0.52, r * 0.52, R[3]);
    p.ball(lx * 0.5, ly * 0.5, 0.24, 0.2, R[5]);
    p.ball(-lx * 0.4, -ly * 0.36, 0.13, 0.13, R[4]);
    return;
  }
  const ph = (f / FRAMES) * TAU;
  const body: Pt[] = [[0.95, 0, 0], [0.8, 0, 0.46], [0.4, 0, 0.8], [-0.05, 0, 0.78], [-0.55, Math.sin(ph) * 0.05, 0.5], [-1.1, Math.sin(ph + 1) * 0.12, 0.22], [-1.6, Math.sin(ph + 2) * 0.2, 0]];
  strip(p, body, R[1]);
  strip(p, slim(body, 0.8, 0.03 + lx * 0.09, ly * 0.09), R[2]);
  p.ball(0.28 + lx * 0.16, ly * 0.16, 0.56, 0.56, R[3]);
  p.ball(0.28 + lx * 0.34, ly * 0.34, 0.3, 0.24, R[5]);
  arc(p, 0.28, 0, 0.56, 0.56, 0.08, R[4], Math.atan2(-ly, -lx) - 0.7, Math.atan2(-ly, -lx) + 0.7, true);
  p.ball(-1.85, Math.sin(ph) * 0.3, 0.13, 0.13, R[4]);
};

/** Pompa: borde claro, hueco por dentro, media luna de brillo y reflejo al otro lado. */
const bubble: Draw = (p, R, { f, lx, ly }) => {
  const w = Math.sin((f / FRAMES) * TAU) * 0.08;
  const to = Math.atan2(ly, lx);
  p.ball(0, 0, 1 + w, 1 - w, R[4]);
  p.ball(0, 0, 0.8 + w, 0.8 - w, R[3]);
  p.ball(lx * 0.1, ly * 0.1, 0.64, 0.64, R[2]);
  p.ball(-lx * 0.2, -ly * 0.2, 0.44, 0.44, R[3]);
  arc(p, 0, 0, 0.6, 0.6, 0.17, WHITE, to - 0.8, to + 0.55, true);
  p.ball(Math.cos(to + 1.15) * 0.56, Math.sin(to + 1.15) * 0.56, 0.11, 0.11, WHITE);
  arc(p, 0, 0, 0.62, 0.62, 0.11, R[5], to + Math.PI - 0.6, to + Math.PI + 0.6, true);
};

const plasma: Draw = (p, R, { f, seed }) => {
  const s = seed + f * 13;
  const arcs = Array.from({ length: 4 }, (_, i) => {
    const a = (i / 4) * TAU + rnd(s + i) * 1.4;
    const [x, y] = at(a, 1.25 + rnd(s + i * 3) * 0.6);
    return boltLine(0, 0, x, y, 0.24, s + i * 7, 0.13, 0.4);
  });
  for (const b of arcs) strip(p, slim(b, 1.9), R[2]);
  const star = Array.from({ length: 14 }, (_, i) => at((i / 14) * TAU + f * 0.4, i % 2 ? 0.62 : 0.86 + rnd(s + i) * 0.26));
  poly(p, star, R[2]);
  for (const b of arcs) strip(p, b, R[5]);
  p.ball(0, 0, 0.62, 0.62, R[3]);
  p.ball(0, 0, 0.48, 0.48, R[4]);
  p.ball(0, 0, 0.3, 0.3, WHITE);
};

const leaf: Draw = (p, R, { f, ly }) => {
  // Da vueltas sobre su eje: ancha, media, casi de canto, media por el otro lado
  const w = [0.62, 0.42, 0.18, 0.42][f];
  const up = f === 3 ? -1 : 1;
  const lit = ly * up < 0 ? 4 : 2;
  const spine: P2[] = [[-1, 0.14], [-0.55, 0.05], [0, 0], [0.5, 0.02], [0.9, 0.08], [1.25, 0.2]];
  const wide = [0.06, 0.62, 1, 0.86, 0.46, 0];
  const half = (s: number): Pt[] => spine.map(([x, y], i) => [x, y + (s * w * wide[i]) / 2, (w * wide[i]) / 2]);
  strip(p, spine.map(([x, y], i) => [x, y, w * wide[i] + 0.09] as Pt), R[1]);
  strip(p, half(-1), R[lit]);
  strip(p, half(1), R[lit === 4 ? 3 : 4]);
  strip(p, [[-1.55, 0.3, 0.05], [-1, 0.14, 0.08], [0, 0, 0.07], [1.05, 0.12, 0.02]], R[1]);
  if (w > 0.3) for (const x of [-0.5, 0, 0.46]) for (const s of [-1, 1]) strip(p, [[x, 0.02, 0.035], [x + 0.32, s * w * 0.62, 0.02]], R[lit === 4 && s < 0 ? 5 : 2]);
};

const flake: Draw = (p, R, { f }) => {
  const rot = f * 0.13;
  for (const [k, c] of [[1.9, R[1]], [1, R[5]]] as const) for (let i = 0; i < 6; i++) {
    const a = rot + (i / 6) * TAU;
    const q = new TPen(p, 0, 0, a);
    strip(q, [[0, 0, 0.11 * k], [1.02, 0, 0.09 * k]], c);
    for (const s of [-1, 1]) strip(q, [[0.52, 0, 0.08 * k], [0.86, 0.34 * s, 0.06 * k]], c);
  }
  p.ball(0, 0, 0.3, 0.3, R[3]);
  p.ball(0, 0, 0.16, 0.16, WHITE);
};

const fist: Draw = (p, R, { f }) => {
  // Estela de fuerza detrás del puño
  const ph = (f / FRAMES) * TAU;
  for (const [y, l] of [[-0.55, 1.6], [0, 2.1], [0.55, 1.6]] as const) strip(p, [[0, y, 0.34], [-0.9, y + Math.sin(ph + y * 3) * 0.1, 0.24], [-l, y * 1.1 + Math.sin(ph + y) * 0.2, 0]], R[2]);
  strip(p, [[0, 0, 0.3], [-1, 0, 0.2], [-1.7, Math.sin(ph) * 0.1, 0]], R[3]);
  const skin = [0x5a2a20, 0xb0603a, 0xe09a5c, 0xf8c888, 0xffe8bc] as const;
  strip(p, [[-0.75, 0, 0.6], [0.45, 0, 0.78]], skin[1]);
  strip(p, [[-0.7, -0.07, 0.5], [0.4, -0.08, 0.62]], skin[2]);
  for (let i = 0; i < 4; i++) {
    const y = -0.57 + i * 0.38;
    p.ball(0.52, y, 0.34, 0.21, skin[1]);
    p.ball(0.5, y - 0.03, 0.27, 0.15, skin[3]);
    p.ball(0.56, y - 0.07, 0.12, 0.07, skin[4]);
  }
  strip(p, [[-0.35, 0.36, 0.2], [0.12, 0.3, 0.2], [0.3, 0.1, 0.13]], skin[1]);
  strip(p, [[-0.32, 0.33, 0.13], [0.1, 0.27, 0.13], [0.24, 0.12, 0.07]], skin[3]);
};

const clod: Draw = (p, R, { f, seed, lx, ly }) => {
  const rot = f * 0.5;
  const edge = blobby(9, seed, 0.78, 1.04, rot);
  poly(p, edge, R[1]);
  poly(p, edge.map(([x, y]) => [x * 0.8 + lx * 0.12, y * 0.8 + ly * 0.12] as P2), R[2]);
  poly(p, edge.map(([x, y]) => [x * 0.52 + lx * 0.26, y * 0.52 + ly * 0.26] as P2), R[3], 1, lx * 0.26, ly * 0.26);
  p.ball(lx * 0.44, ly * 0.44, 0.2, 0.15, R[4]);
  for (const [i, r] of [[1, 0.13], [4, 0.1], [7, 0.12]] as const) {
    const [x, y] = at(rot + (i / 9) * TAU, 0.5);
    p.ball(x, y, r, r, R[1]);
  }
  for (const i of [0, 1, 2]) {
    const [x, y] = [-1.15 - rnd(seed + i + f) * 0.7, (rnd(seed + i * 4 + f) - 0.5) * 1.4];
    p.ball(x, y, 0.17 - i * 0.03, 0.17 - i * 0.03, R[i % 2 ? 1 : 2]);
  }
};

const feather: Draw = (p, R, { f, ly }) => {
  const b = Math.sin((f / FRAMES) * TAU) * 0.12;
  const sp: P2[] = [[-1.05, 0.24 + b], [-0.5, 0.1 + b * 0.5], [0.05, 0], [0.6, -0.04], [1.1, -0.02 - b * 0.4], [1.5, 0.06 - b]];
  const wd = [0.05, 0.38, 0.46, 0.4, 0.26, 0];
  strip(p, sp.map(([x, y], i) => [x, y, wd[i] + 0.08] as Pt), R[1]);
  strip(p, sp.map(([x, y], i) => [x, y - wd[i] / 2, wd[i] / 2] as Pt), R[ly < 0 ? 5 : 3]);
  strip(p, sp.map(([x, y], i) => [x, y + wd[i] / 2, wd[i] / 2] as Pt), R[ly < 0 ? 3 : 5]);
  for (const [x, s] of [[-0.3, 1], [0.15, -1], [0.42, 1]] as const) strip(p, [[x, 0.02, 0.05], [x - 0.24, s * 0.46, 0.06]], R[1]);
  strip(p, [[-1.6, 0.42 + b, 0.05], [-1.05, 0.24 + b, 0.07], [0.05, 0, 0.055], [1.2, 0, 0.02]], R[1]);
};

const eye: Draw = (p, R, { f, lx, ly }) => {
  const k = 1 + Math.sin((f / FRAMES) * TAU) * 0.06;
  arc(p, 0, 0, 1.08 * k, 1.08 * k, 0.09, R[3], f * 0.4, f * 0.4 + 2.3, true);
  arc(p, 0, 0, 1.08 * k, 1.08 * k, 0.09, R[3], f * 0.4 + Math.PI, f * 0.4 + Math.PI + 2.3, true);
  p.ball(0, 0, 0.82, 0.82, R[1]);
  p.ball(lx * 0.08, ly * 0.08, 0.72, 0.72, R[2]);
  const lid: Pt[] = [[-0.74, 0, 0], [-0.4, 0, 0.27], [0, 0, 0.4], [0.4, 0, 0.27], [0.74, 0, 0]];
  strip(p, slim(lid, 1.25), R[0]);
  strip(p, lid, R[5]);
  p.ball(0, 0, 0.32, 0.34, R[3]);
  p.ball(0, 0, 0.12, 0.3, R[0]);
  p.ball(lx * 0.2, ly * 0.2, 0.08, 0.08, WHITE);
};

const stinger: Draw = (p, R, { f }) => {
  // Aguijón: punta larga, abdomen a rayas y zumbido detrás
  const body: Pt[] = [[-1, 0, 0.1], [-0.82, 0, 0.34], [-0.4, 0, 0.46], [0.05, 0, 0.36], [0.45, 0, 0.17], [1.6, 0, 0]];
  strip(p, body.map(([x, y, h]) => [x, y, h + 0.1] as Pt), R[1]);
  strip(p, body.map(([x, y, h]) => [x, y - h / 2, h / 2] as Pt), R[4]);
  strip(p, body.map(([x, y, h]) => [x, y + h / 2, h / 2] as Pt), R[2]);
  for (const [x, h] of [[-0.72, 0.4], [-0.38, 0.47], [-0.04, 0.4]] as const) strip(p, [[x, -h, 0.075], [x + 0.06, 0, 0.075], [x, h, 0.075]], R[0]);
  strip(p, [[0.3, -0.07, 0.05], [1.2, -0.01, 0.02]], WHITE);
  const o = f % 2 ? 0.5 : 0.3;
  for (const s of [-1, 1]) strip(p, [[-1.15, o * s, 0.07], [-1.75 - (f % 3) * 0.1, o * 1.3 * s, 0]], R[4]);
};

const boulder: Draw = (p, R, { f, seed, lx, ly }) => {
  const rot = f * 0.4;
  const edge = blobby(7, seed + 3, 0.84, 1.08, rot);
  facets(p, edge, R, lx, ly, [lx * 0.18, ly * 0.18], 1, 4);
  const top = edge.map(([x, y]) => [x * 0.46 + lx * 0.2, y * 0.46 + ly * 0.2] as P2);
  poly(p, top, R[4], 1, lx * 0.2, ly * 0.2);
  p.ball(lx * 0.4, ly * 0.4, 0.13, 0.1, R[5]);
  const [a, b] = [at(rot + 2.2, 0.9), at(rot + 3.2, 0.3)];
  strip(p, [[a[0], a[1], 0.05], [(a[0] + b[0]) / 2 + 0.1, (a[1] + b[1]) / 2, 0.06], [b[0], b[1], 0.02]], R[0]);
};

const wisp: Draw = (p, R, { f, seed }) => {
  const ph = (f / FRAMES) * TAU + seed;
  const body = tongue(2.5, 0.92, 0.5, ph);
  strip(p, body, R[1]);
  strip(p, [[-0.1, 0.55, 0.26], [-0.8, 0.85 + Math.sin(ph) * 0.12, 0.2], [-1.4, 0.7, 0]], R[1]);
  strip(p, [[-0.1, -0.55, 0.26], [-0.8, -0.85 + Math.cos(ph) * 0.12, 0.2], [-1.4, -0.75, 0]], R[1]);
  strip(p, slim(tongue(2.1, 0.92, 0.42, ph), 0.82), R[2]);
  strip(p, slim(tongue(1.6, 0.9, 0.3, ph), 0.6), R[3]);
  // Ojos que miran adelante
  for (const s of [-1, 1]) {
    p.ball(0.3, 0.33 * s, 0.32, 0.25, R[0]);
    p.ball(0.34, 0.33 * s, f === 3 ? 0.1 : 0.24, 0.17, WHITE);
    p.ball(0.46, 0.31 * s, 0.09, 0.09, R[0]);
  }
};

const fangs: Draw = (p, R, { f }) => {
  // Dos quijadas que se cierran hacia delante
  const open = [0.95, 0.7, 0.4, 0.2][f];
  for (const s of [-1, 1]) {
    const q = new TPen(p, -0.95, 0, -s * open * -0.62, 1, s);
    const gum: Pt[] = [[0, -0.02, 0.16], [0.6, 0.24, 0.27], [1.3, 0.24, 0.25], [2.1, 0.02, 0.06]];
    strip(q, slim(gum, 1.22), R[1]);
    strip(q, gum, R[2]);
    strip(q, slim(gum, 0.5, 0, 0.1), R[3]);
    for (const [x, h] of [[0.5, 0.36], [0.92, 0.46], [1.34, 0.5], [1.76, 0.42]] as const) {
      q.tri(x - 0.24, 0.12, x + 0.22, 0.1, x + 0.04, 0.02 - h, R[1]);
      q.tri(x - 0.18, 0.12, x + 0.17, 0.1, x + 0.03, 0.08 - h, WHITE);
      q.tri(x + 0.03, 0.11, x + 0.17, 0.1, x + 0.03, 0.08 - h, R[4]);
    }
  }
};

/** Corte curvo con filo blanco: de (0, −1) a (0, 1), abombado hacia +x. */
const slash = (p: Pen, R: Ramp, x: number, h: number, w: number, bend: number) => {
  const pts: Pt[] = Array.from({ length: 9 }, (_, i) => {
    const u = (i / 8) * 2 - 1;
    return [x + bend * (1 - u * u), u * h, w * (1 - u * u) ** 0.8 + 0.01];
  });
  strip(p, slim(pts, 1.5, -w * 0.3), R[1]);
  strip(p, pts, R[3]);
  strip(p, slim(pts, 0.62, w * 0.25), R[4]);
  strip(p, slim(pts, 0.3, w * 0.5), WHITE);
};
const claws: Draw = (p, R, { f }) => {
  const k = [0.75, 1, 1.08, 1][f];
  for (const [x, h] of [[-0.75, 0.8], [-0.05, 1.05], [0.62, 0.85]] as const) slash(new TPen(p, x, 0, -0.32), R, 0, h * k, 0.17, 0.32);
};
const moon: Draw = (p, R, { f }) => {
  slash(p, R, -0.35, 1.22 + (f % 2) * 0.06, 0.38, 0.95);
  // Rastro del filo
  for (const [y, l] of [[-0.62, 0.7], [0.05, 1.05], [0.68, 0.6]] as const) strip(p, [[-0.05, y, 0.07], [-l - f * 0.12, y * 1.05, 0]], R[f % 2 ? 3 : 4]);
};

const gear: Draw = (p, R, { f, lx, ly }) => {
  const rot = f * 0.2;
  const teeth = (r0: number, r1: number) => Array.from({ length: 32 }, (_, i) => at(rot + (i / 32) * TAU, i % 4 < 2 ? r1 : r0));
  poly(p, teeth(0.84, 1.1), R[1]);
  poly(p, teeth(0.72, 0.96).map(([x, y]) => [x + lx * 0.08, y + ly * 0.08] as P2), R[3]);
  p.ball(lx * 0.12, ly * 0.12, 0.58, 0.58, R[4]);
  p.ball(0, 0, 0.42, 0.42, R[1]);
  p.ball(-lx * 0.05, -ly * 0.05, 0.27, 0.27, R[0]);
  arc(p, 0, 0, 0.66, 0.66, 0.08, WHITE, Math.atan2(ly, lx) - 0.6, Math.atan2(ly, lx) + 0.6, true);
};

const heart: Draw = (p, R, { f }) => {
  const k = [1, 1.1, 1, 0.94][f];
  const one = (s: number, c: number, dx: number, dy: number) => {
    const S = s * k;
    p.ball(dx - 0.44 * S, dy - 0.28 * S, 0.54 * S, 0.54 * S, c);
    p.ball(dx + 0.44 * S, dy - 0.28 * S, 0.54 * S, 0.54 * S, c);
    p.tri(dx - 0.93 * S, dy - 0.06 * S, dx + 0.93 * S, dy - 0.06 * S, dx, dy + 0.98 * S, c);
    p.tri(dx - 0.6 * S, dy - 0.3 * S, dx + 0.6 * S, dy - 0.3 * S, dx, dy + 0.4 * S, c);
  };
  one(1, R[1], 0, 0);
  one(0.84, R[2], 0, -0.03);
  one(0.66, R[3], -0.06, -0.1);
  p.ball(-0.46 * k, -0.44 * k, 0.24, 0.18, WHITE);
};

const star: Draw = (p, R, { f }) => {
  const rot = -Math.PI / 2 + f * 0.31;
  const v = (k: number) => Array.from({ length: 10 }, (_, i) => at(rot + (i / 10) * TAU, (i % 2 ? 0.52 : 1.16) * k));
  poly(p, v(1.16), R[1]);
  const pts = v(1);
  // Cada punta, con una cara clara y otra oscura
  pts.forEach((a, i) => {
    const b = pts[(i + 1) % 10];
    p.tri(0, 0, a[0], a[1], b[0], b[1], R[i % 2 ? 3 : 5]);
  });
  p.ball(0, 0, 0.26, 0.26, WHITE);
};

const orb: Draw = (p, R, { f, lx, ly }) => {
  const a = (f / FRAMES) * Math.PI;
  const t = Math.sin(a) * 0.5 + 0.24;
  arc(p, 0, 0, 1.3, 1.3 * t, 0.1, R[3], Math.PI, TAU);
  lump(p, 0, 0, 0.86, R, lx, ly);
  // Remolino por dentro
  arc(p, 0, 0, 0.6, 0.6, 0.09, R[1], a * 2 + 0.4, a * 2 + 1.9, true);
  arc(p, 0, 0, 0.34, 0.34, 0.08, R[5], a * 2 + 2.6, a * 2 + 4.4, true);
  p.ball(lx * 0.42, ly * 0.42, 0.17, 0.14, WHITE);
  arc(p, 0, 0, 1.3, 1.3 * t, 0.1, R[5], 0, Math.PI);
};

const rune: Draw = (p, R, { f }) => {
  // Sello: aro con un rombo que gira y late por dentro
  const k = f * 0.39;
  p.ball(0, 0, 1.08, 1.08, R[1]);
  arc(p, 0, 0, 0.95, 0.95, 0.12, R[4]);
  poly(p, [0, 1, 2, 3].map((i) => at(k + (i / 4) * TAU, 0.74)), R[2]);
  poly(p, [0, 1, 2, 3].map((i) => at(k + (i / 4) * TAU, 0.5)), R[f % 2 ? 5 : 4]);
  p.ball(0, 0, 0.17, 0.17, f % 2 ? R[2] : WHITE);
};

const note: Draw = (p, R, { f }) => {
  const b = f % 2 ? 0.08 : -0.04;
  const q = new TPen(p, 0, b, b);
  const one = (k: number, c: number) => {
    for (const [x, y] of [[-0.62, 0.62], [0.5, 0.42]] as const) {
      q.ball(x, y, 0.34 * k, 0.26 * k, c);
      strip(q, [[x + 0.24, y, 0.075 * k], [x + 0.24, y - 1.2, 0.075 * k]], c);
    }
    strip(q, [[-0.4, -0.5, 0.17 * k], [0.76, -0.7, 0.17 * k]], c);
  };
  one(1.7, R[1]);
  one(1, R[5]);
  q.ball(-0.54, 0.68, 0.2, 0.1, R[3]);
  q.ball(0.58, 0.48, 0.2, 0.1, R[3]);
};

const shard: Draw = (p, R, { f, ly }) => {
  const up = ly < 0;
  const tip: P2 = [1.45, 0];
  const back: P2 = [-1, 0];
  const [a, b]: [P2, P2] = [[0.1, -0.5], [0.1, 0.5]];
  const g = (k: number) => [[tip[0] * k, 0], [a[0], a[1] * k], [back[0] * k, 0], [b[0], b[1] * k]] as P2[];
  poly(p, g(1.18), R[1], 1, 0.1, 0);
  p.tri(0.1, 0, ...tip, ...a, R[up ? 5 : 3]);
  p.tri(0.1, 0, ...back, ...a, R[up ? 4 : 2]);
  p.tri(0.1, 0, ...tip, ...b, R[up ? 3 : 5]);
  p.tri(0.1, 0, ...back, ...b, R[up ? 2 : 4]);
  strip(p, [[-0.7, 0, 0.03], [1.1, 0, 0.05]], WHITE);
  if (f % 2) glint(p, 0.35, up ? -0.3 : 0.3, 0.42);
};

const spiral: Draw = (p, R, { f }) => {
  const r0 = -(f / FRAMES) * TAU;
  p.ball(0, 0, 1.04, 1.04, R[1]);
  const pts = (k: number): Pt[] => Array.from({ length: 24 }, (_, i) => {
    const u = i / 23;
    const [x, y] = at(r0 + u * TAU * 1.7, 0.1 + u * 0.82);
    return [x, y, (0.09 + u * 0.12) * k];
  });
  strip(p, pts(1.35), R[2]);
  strip(p, pts(0.85), R[4]);
  p.ball(0, 0, 0.2, 0.2, WHITE);
};

const frost: Draw = (p, R, o) => {
  // Carámbano: prisma con dos caras y punta
  const up = o.ly < 0;
  const top: P2[] = [[1.5, 0], [0.55, -0.42], [-0.75, -0.36], [-1.1, 0]];
  poly(p, [...top.map(([x, y]) => [x * 1.12, y * 1.28] as P2), [-0.84, 0.46], [0.62, 0.54]], R[1]);
  poly(p, top, R[up ? 4 : 2], 1, 0, 0);
  poly(p, top.map(([x, y]) => [x, -y] as P2), R[up ? 2 : 4], 1, 0, 0);
  p.tri(1.5, 0, 0.55, -0.42, 0.45, 0, R[up ? 5 : 3]);
  p.tri(1.5, 0, 0.55, 0.42, 0.45, 0, R[up ? 3 : 5]);
  strip(p, [[-0.9, up ? -0.12 : 0.12, 0.05], [0.5, up ? -0.14 : 0.14, 0.06]], WHITE);
  if (o.f % 2) glint(p, -0.2, up ? -0.34 : 0.34, 0.5);
  for (const i of [0, 1]) p.ball(-1.5 - i * 0.4, (rnd(o.seed + i + o.f) - 0.5) * 0.9, 0.1, 0.1, R[4]);
};

const gust: Draw = (p, R, o) => {
  // Media luna de aire con líneas de viento detrás
  moon(p, R, o);
};

const blade: Draw = (p, R, { f, lx, ly }) => {
  // Estrella ninja de cuatro hojas
  const rot = f * 0.39;
  for (let i = 0; i < 4; i++) {
    const q = new TPen(p, 0, 0, rot + (i / 4) * TAU);
    q.tri(1.34, 0.1, 0.1, -0.52, 0.1, 0.52, R[1]);
  }
  for (let i = 0; i < 4; i++) {
    const q = new TPen(p, 0, 0, rot + (i / 4) * TAU);
    q.tri(1.16, 0.08, 0.05, -0.38, 0.1, 0.06, R[5]);
    q.tri(1.16, 0.08, 0.05, 0.4, 0.1, 0.06, R[3]);
  }
  p.ball(0, 0, 0.3, 0.3, R[1]);
  p.ball(lx * 0.05, ly * 0.05, 0.18, 0.18, R[4]);
};

const sparkle: Draw = (p, R, { f }) => {
  const k = [1, 1.14, 0.96, 0.86][f];
  glint(p, 0, 0, 1.38 * k, R[1], 0, 0.36);
  glint(p, 0, 0, 0.86, R[2], Math.PI / 4, 0.4);
  glint(p, 0, 0, 1.16 * k, R[4], 0, 0.3);
  glint(p, 0, 0, 0.84 * k, WHITE, 0, 0.3);
  p.ball(0, 0, 0.26, 0.26, WHITE);
  for (let i = 0; i < 2; i++) {
    const [x, y] = at(f * 0.8 + i * Math.PI + 0.8, 1.02);
    p.ball(x, y, 0.13, 0.13, R[3]);
  }
};

const shade: Draw = (p, R, { f, seed }) => {
  // Bola de sombra: humo negro con el filo encendido
  const ph = (f / FRAMES) * TAU + seed;
  const tail: Puff[] = Array.from({ length: 5 }, (_, i) => ({ x: -0.35 - i * 0.38, y: Math.sin(ph + i * 1.1) * 0.24 * (1 + i * 0.3), r: 0.72 - i * 0.13, h: 0.2 }));
  cloud(p, tail, R, 0, 0);
  p.ball(0.12, 0, 0.94, 0.94, R[3]);
  p.ball(0.02, 0.03, 0.8, 0.8, R[1]);
  p.ball(-0.02, 0.05, 0.62, 0.62, R[0]);
  arc(p, 0.12, 0, 0.72, 0.72, 0.1, R[5], -0.9 + Math.sin(ph) * 0.2, 0.7 + Math.sin(ph) * 0.2, true);
  arc(p, 0, 0, 0.36, 0.36, 0.08, R[4], ph, ph + 2.2, true);
};

const ripple: Draw = (p, R, { f }) => {
  // Onda mental: aros que laten alrededor de un núcleo
  const k = f / FRAMES;
  p.ball(0, 0, 1.12, 1.12, R[1]);
  arc(p, 0, 0, 0.98, 0.98, 0.1, R[3]);
  arc(p, 0, 0, 0.44 + k * 0.42, 0.44 + k * 0.42, 0.11 * (1 - k * 0.4), R[4]);
  p.ball(0, 0, 0.46, 0.46, R[2]);
  p.ball(0, 0, 0.36, 0.36, R[5]);
  p.ball(0, 0, 0.18, 0.18, WHITE);
};

const bone: Draw = (p, R, { lx, ly }) => {
  const one = (k: number, c: number, dx = 0, dy = 0) => {
    strip(p, [[-0.95 + dx, dy, 0.2 * k], [0.95 + dx, dy, 0.2 * k]], c);
    for (const [x, y] of [[-1.02, -0.27], [-1.02, 0.27], [1.02, -0.27], [1.02, 0.27]]) p.ball(x + dx, y + dy, 0.33 * k, 0.33 * k, c);
  };
  one(1.24, R[1]);
  one(1, RAMPS.crema[2]);
  one(0.72, RAMPS.crema[4], lx * 0.07, ly * 0.07);
};

const petal: Draw = (p, _R, { f, ly }) => {
  const R = RAMPS.hada;
  const w = [0.78, 0.6, 0.34, 0.6][f];
  const pts: Pt[] = [[-1, 0, 0.08], [-0.55, 0, 0.5 * w], [0.05, 0, w], [0.6, 0, 0.92 * w], [0.98, 0, 0.4 * w]];
  strip(p, slim(pts, 1.14, -0.04), R[1]);
  strip(p, pts, R[2]);
  strip(p, slim(pts, 0.7, 0.04, ly * w * 0.2), R[3]);
  strip(p, slim(pts, 0.32, 0.12, ly * w * 0.42), R[5]);
  p.tri(1.06, -0.16 * w, 1.06, 0.16 * w, 0.72, 0, R[1]);
};

const DRAW: Record<Look, Draw> = {
  hueso: bone, petalo: petal, triada: star,
  llamas: flame, burbujas: bubble, chispas: plasma, hojas: leaf, copos: flake, puno: fist, gotas: drop, terrones: clod,
  plumas: feather, ojo: eye, cuerno: stinger, rocas: boulder, espectros: wisp, colmillos: fangs, zarpas: claws,
  engranajes: gear, corazones: heart, estrellas: star, anillo: orb, runa: rune, notas: note, luna: moon, rombo: shard, espiral: spiral,
};

/** Lo que dispara cada tipo si su ataque no pide otra cosa. */
const OWN: Readonly<Record<string, Draw>> = {
  fire: flame, dragon: flame, water: drop, poison: drop, electric: plasma, grass: leaf, ice: frost, fighting: flame, ground: clod,
  flying: gust, psychic: ripple, bug: stinger, rock: boulder, ghost: wisp, dark: shade, steel: blade, fairy: sparkle, normal: star,
};

/** Dibuja un motivo (o, sin él, la materia del tipo) en (x, y), de radio `r` y mirando hacia `rot`. */
export function drawMotif(p: Pen, motif: Look | undefined, type: string, x: number, y: number, r: number, rot = 0, f = 0, seed = 1, R: Ramp = rampOfType(type)) {
  const l: P2 = [-0.55, -0.83];
  const [c, s] = [Math.cos(rot), Math.sin(rot)];
  const draw = motif ? DRAW[motif] : (OWN[type] ?? star);
  draw(new TPen(p, x, y, rot, r), R, { f: ((f % FRAMES) + FRAMES) % FRAMES, seed, lx: l[0] * c + l[1] * s, ly: -l[0] * s + l[1] * c, type });
}
const rampOfType = (t: string): Ramp => TYPE_RAMP[t] ?? RAMPS.crema;
