// Arte de los poderes fusionados: cada fusión monta su estilo único (data/fusion.ts) con las piezas de este catálogo: 14
// formas de proyectil, 9 estelas y 11 impactos, siempre con las rampas de sus dos tipos (A y B). También el destello al
// fusionar y la vista previa. Con lowFx(), versión simple.
import Phaser from 'phaser';
import type { FusionImpact, FusionShape, FusionStyle, FusionTrail } from '../../data/fusion';
import { lowFx } from '../theme';
import { lick } from './beamArt';
import { bits, embers, fireball, shock, spikes } from './burstArt';
import { arc, boltLine, cloud, facets, glint, GPen, lump, type P2, type Pen, poly, type Pt, rnd, slim, strip, TAU, TPen } from './cel';
import { seal } from './fieldArt';
import { drawMotif } from './motifArt';
import { rampFor, type Ramp, RAMPS, typeOfColor } from './pixelPalette';
import { animate, FRAME, lightAt } from './pixelFx';
import { onStage, stageGraphics } from './pixelStage';
import { darkOf } from './tint';

type G = Phaser.GameObjects.Graphics;
type Sprite = Phaser.Physics.Arcade.Sprite;
const { Cubic } = Phaser.Math.Easing;
const WHITE = 0xffffff;

/** Las dos materias de una fusión: sus rampas y sus tipos. */
export interface FusionPair { a: Ramp; b: Ramp; ta: string; tb: string }
export const fusionPair = (colA: number, colB: number): FusionPair => {
  const a = rampFor(colA);
  const b = rampFor(colB);
  // Mismo tipo (versión Superior): la segunda materia es la luz del propio tipo
  return { a, b: a === b ? [a[1], a[2], a[3], a[4], a[5], WHITE] : b, ta: typeOfColor(colA) ?? 'normal', tb: typeOfColor(colB) ?? 'normal' };
};

/** Mitad de un disco, cortada por su diámetro. */
const half = (p: Pen, x: number, y: number, r: number, from: number, c: number) =>
  poly(p, Array.from({ length: 10 }, (_, i) => { const a = from + (i / 9) * Math.PI; return [x + Math.cos(a) * r, y + Math.sin(a) * r] as P2; }), c, 1, x, y);
/** Bola partida en dos materias (A arriba, B abajo) con una sola luz. */
function duo(p: Pen, x: number, y: number, r: number, { a, b }: FusionPair, lx: number, ly: number) {
  for (const [q, i] of [[1, 1], [0.84, 2], [0.62, 3], [0.36, 4]] as const) {
    const o = (1 - q) * 0.62 * r;
    half(p, x + lx * o, y + Math.min(0, ly * o), r * q, Math.PI, a[i]);
    half(p, x + lx * o, y + Math.max(0, ly * o), r * q, 0, b[i]);
  }
  p.ball(x + lx * r * 0.46, y + ly * r * 0.46, r * 0.2, r * 0.17, WHITE);
}

interface Look { t: number; lx: number; ly: number }
/** Cada proyectil, en unidades de su radio y mirando hacia +x. */
const SHAPES: Record<FusionShape, (p: Pen, f: FusionPair, o: Look) => void> = {
  // Dos hebras que se enroscan alrededor de una punta de luz
  helice(p, { a, b }, { t }) {
    const line = (o: number, w: number, side: number): Pt[] => Array.from({ length: 15 }, (_, i) => { const x = -2 + i * 0.2; const u = i / 14; return [x, Math.sin(x * 2.9 - t * 0.02 + o) * 0.62 * (0.35 + 0.65 * u), side > 0 === Math.cos(x * 2.9 - t * 0.02 + o) > 0 ? w * (0.25 + 0.75 * u) : w * 0.62 * (0.25 + 0.75 * u)]; });
    for (const [o, R] of [[0, a], [Math.PI, b]] as const) for (const [w, c] of [[0.4, 1], [0.28, 3], [0.11, 5]] as const) strip(p, line(o, w, 1), R[c]);
    for (const [r, c] of [[0.5, a[4]], [0.34, WHITE]] as const) p.ball(0.92, 0, r, r, c);
  },
  // Cabeza partida en dos y dos colas que se separan
  cometa(p, f, { t, lx, ly }) {
    for (const [s, R] of [[-1, f.a], [1, f.b]] as const) for (const [w, c, l] of [[0.6, 1, 1], [0.44, 2, 0.88], [0.28, 3, 0.7], [0.12, 5, 0.45]] as const) {
      const wob = Math.sin(t * 0.02 + s) * 0.16;
      strip(p, [[0.2, s * 0.3, w], [-0.7 * l, s * 0.46, w * 0.75], [-1.4 * l, s * 0.62 + wob, w * 0.4], [-2.3 * l, s * 0.5 + wob * 2, 0]], R[c]);
    }
    duo(p, 0.25, 0, 0.92, f, lx, ly);
  },
  // Cristal tallado, cada mitad de una materia
  cristal(p, { a, b }, { t, lx, ly }) {
    const tip: P2 = [1.6, 0];
    const back: P2 = [-1.25, 0];
    const cut = (s: number): P2[] => [back, [-0.45, s * 0.78], [0.35, s * 0.72], tip];
    facets(p, cut(-1), a, lx, ly, [0.1, -0.18], 1, 5);
    facets(p, cut(1), b, lx, ly, [0.1, 0.18], 1, 5);
    strip(p, [[-1.2, 0, 0.05], [0.2, 0, 0.1], [1.5, 0, 0.03]], WHITE);
    if (Math.floor(t / 90) % 3 === 0) glint(p, 0.5, -0.4, 0.7, WHITE);
  },
  // Racimo de esporas que laten
  espora(p, f, { t, lx, ly }) {
    const at = Array.from({ length: 7 }, (_, i) => ({ b: (i / 7) * TAU + t * 0.004, i }));
    for (const { b, i } of at) lump(p, Math.cos(b) * (0.95 + 0.14 * Math.sin(t * 0.015 + i)), Math.sin(b) * (0.95 + 0.14 * Math.sin(t * 0.015 + i)), 0.4 + 0.08 * Math.sin(t * 0.02 + i * 2), i % 2 ? f.a : f.b, lx, ly, 1);
    duo(p, 0, 0, 0.74, f, lx, ly);
  },
  // Núcleo con dos aros que se cruzan
  anillo(p, f, { t, lx, ly }) {
    const ring = (o: number, R: Ramp, front: boolean) => {
      const q = new TPen(p, 0, 0, o);
      const [u, v] = front ? [0, Math.PI] : [Math.PI, TAU];
      for (const [w, c] of [[0.24, 1], [0.15, 3], [0.06, 5]] as const) arc(q, 0, 0, 1.4, 0.5, w, R[c], u, v);
    };
    const s = t * 0.005;
    ring(s, f.a, false);
    ring(s + 1.57, f.b, false);
    duo(p, 0, 0, 0.72, f, lx, ly);
    ring(s, f.a, true);
    ring(s + 1.57, f.b, true);
  },
  // Media luna que corta, con el filo blanco
  'media-luna'(p, { a, b }, { t }) {
    const n = 15;
    const line = (w: number, push: number, from: number, to: number): Pt[] => Array.from({ length: n }, (_, i) => { const u = from + ((to - from) * i) / (n - 1); const c = u * 1.75; return [Math.cos(c) * 1.5 - 0.75 + push, Math.sin(c) * 1.5, w * Math.cos((u * Math.PI) / 2) ** 0.8 + 0.01]; });
    for (const [R, u, v] of [[a, -1, 0.03], [b, 0, 1]] as const) for (const [w, o, c] of [[0.62, -0.1, 1], [0.5, -0.02, 2], [0.36, 0.08, 3], [0.2, 0.2, 5]] as const) strip(p, line(w, o, u, v), R[c]);
    strip(p, line(0.09, 0.42, -0.85, 0.85), WHITE);
    for (let i = 0; i < 3; i++) { const u = (t * 0.004 + i / 3) % 1; strip(p, [[-0.4 - u * 1.4, (i - 1) * 0.8, 0.09 * (1 - u)], [-1 - u * 1.6, (i - 1) * 0.86, 0.01]], i % 2 ? b[4] : a[4]); }
  },
  // Estrella de cuatro puntas que gira, tallada
  estrella(p, f, { t, lx, ly }) {
    for (const [o, R, r] of [[Math.PI / 4, f.b, 1.12], [0, f.a, 1.6]] as const) {
      const v = Array.from({ length: 8 }, (_, i) => { const b = o + t * 0.006 + (i / 8) * TAU; const d = i % 2 ? r * 0.36 : r; return [Math.cos(b) * d, Math.sin(b) * d] as P2; });
      facets(p, v, R, lx, ly, [0, 0], 1, 5);
    }
    p.ball(0, 0, 0.36, 0.36, WHITE);
  },
  // Gota de una materia con la otra dentro
  gota(p, { a, b }, { t, lx, ly }) {
    const wob = Math.sin(t * 0.02) * 0.1;
    for (const [w, c] of [[1, 1], [0.84, 2], [0.64, 3]] as const) {
      strip(p, [[0.35, 0, w * 0.98], [-0.5, 0, w * 0.68], [-1.3, wob, w * 0.26], [-1.9, wob * 2, 0]], a[c]);
      p.ball(0.35, 0, w, w * 0.98, a[c]);
    }
    lump(p, 0.3 - lx * 0.1, -ly * 0.12, 0.5, b, lx, ly, 2);
    p.ball(0.35 + lx * 0.56, ly * 0.56, 0.22, 0.16, WHITE);
  },
  // Runa: sello que gira con su marca
  runa(p, { a, b }, { t }) {
    const q = new TPen(p, 0, 0, t * 0.004);
    p.ball(0, 0, 1.25, 1.25, a[0]);
    p.ball(0, 0, 1.08, 1.08, a[1]);
    for (const [w, c] of [[0.2, 3], [0.07, 5]] as const) arc(p, 0, 0, 1.16, 1.16, w, a[c]);
    for (const [o, R] of [[0, a], [Math.PI / 3, b]] as const) {
      const v = [0, 1, 2, 3].map((i) => { const c = o + (i / 3) * TAU; return [Math.cos(c) * 0.92, Math.sin(c) * 0.92, 0.1] as Pt; });
      strip(q, slim(v, 1.8), R[2]);
      strip(q, v, R[5]);
    }
    p.ball(0, 0, 0.32 + 0.07 * Math.sin(t * 0.02), 0.32 + 0.07 * Math.sin(t * 0.02), WHITE);
  },
  // Colmillo que muerde hacia delante
  colmillo(p, { a, b }, { t }) {
    for (const [s, R] of [[-1, a], [1, b]] as const) {
      const bite = 0.1 * Math.sin(t * 0.03);
      const fang: Pt[] = [[-1.15, s * 0.7, 0.3], [-0.45, s * (0.98 + bite), 0.36], [0.45, s * (0.86 + bite), 0.27], [1.15, s * (0.5 + bite * 0.6), 0.16], [1.7, s * 0.08, 0.02]];
      strip(p, slim(fang, 1.2), R[1]);
      strip(p, fang, R[3]);
      strip(p, slim(fang, 0.6, 0, -0.1), R[4]);
      strip(p, slim(fang, 0.26, 0, -0.18), WHITE);
      p.ball(-1.15, s * 0.7, 0.4, 0.4, R[2]);
      p.ball(-1.2, s * 0.7 - 0.1, 0.22, 0.22, R[4]);
    }
    strip(p, [[-1.6, 0, 0.02], [-0.4, 0, 0.13], [1, 0, 0.02]], WHITE);
  },
  // Flor de pétalos de las dos materias
  flor(p, { a, b }, { t, lx, ly }) {
    for (let i = 0; i < 8; i++) {
      const c = t * 0.004 + (i / 8) * TAU;
      drawMotif(p, 'petalo', '', Math.cos(c) * 0.85, Math.sin(c) * 0.85, 0.62, c, 0, i, i % 2 ? a : b);
    }
    lump(p, 0, 0, 0.44, RAMPS.voltio, lx, ly, 2);
  },
  // Roca encendida: arde en los dos colores y el fuego se le ve por las grietas
  meteoro(p, { a, b }, { t, lx, ly }) {
    for (let i = 0; i < 5; i++) lick(p, 0.1, (i - 2) * 0.36, Math.PI + (i - 2) * -0.12, 2.1 - Math.abs(i - 2) * 0.3 + 0.24 * Math.sin(t * 0.03 + i * 2), 0.42, i % 2 ? b : a, t * 0.02 + i, 5);
    const v = Array.from({ length: 9 }, (_, i) => { const c = (i / 9) * TAU; const d = 0.92 + rnd(i * 3) * 0.24; return [0.35 + Math.cos(c) * d, Math.sin(c) * d] as P2; });
    facets(p, v, RAMPS.piedra, lx, ly, [0.35 + lx * 0.2, ly * 0.2], 0, 3);
    for (const [w, c] of [[0.13, 2], [0.06, 5]] as const) { strip(p, [[1.2, -0.3, w * 0.4], [0.6, -0.05, w], [0.3, -0.4, w], [-0.2, -0.3, w * 0.4]], a[c]); strip(p, [[0.6, -0.05, w], [0.4, 0.4, w], [-0.1, 0.55, w * 0.4]], b[c]); }
  },
  // Dos relámpagos cruzados
  'rayo-doble'(p, { a, b }, { t }) {
    const f = Math.floor(t / FRAME);
    for (const [k, c] of [[2.1, 1], [1.35, 3], [0.6, 5]] as const) for (const [s, R] of [[-1, a], [1, b]] as const) strip(p, slim(boltLine(1.7, 0, -1.9, s * 0.3, 0.72, f * 3 + s * 7, 0.19, 0.5), k), R[c]);
    for (const [r, c] of [[0.55, a[4]], [0.36, WHITE]] as const) spikes(new TPen(p, 1, 0), r * 1.5, 7, f, c, 0.6);
  },
  // Remolino de dos brazos
  remolino(p, { a, b }, { t }) {
    for (const [k, c] of [[1.7, 1], [1.1, 3], [0.4, 5]] as const) for (const [o, R] of [[0, a], [Math.PI, b], [Math.PI / 2, a], [-Math.PI / 2, b]] as const) {
      strip(p, Array.from({ length: 12 }, (_, i) => { const u = i / 11; const r = 0.16 + u * 1.3; const w = o + u * 2.6 - t * 0.012; return [Math.cos(w) * r, Math.sin(w) * r, 0.17 * k * Math.sin(Math.PI * (0.2 + u * 0.8)) + 0.01] as Pt; }), R[c]);
    }
    p.ball(0, 0, 0.34, 0.34, WHITE);
  },
};

/** Dibuja la forma en (x, y) mirando a `ang`; `r`: radio en px. */
export function drawFusionShape(g: G, x: number, y: number, ang: number, shape: FusionShape, f: FusionPair, t0: number, r: number) {
  const [lx, ly] = lightAt(ang);
  const t = Math.floor(t0 / FRAME) * FRAME;
  const gp = new GPen(g);
  gp.ball(x, y + r * 1.1, r * 1.5, r * 0.55, f.a[4], 0.3);
  SHAPES[shape](new TPen(gp, x, y, ang, r), f, { t, lx, ly });
}

/** Estela por los puntos por los que ha pasado (del más viejo al más nuevo); `r`: radio del proyectil. */
export function drawFusionTrail(g: G, pts: readonly { x: number; y: number }[], trail: FusionTrail, f: FusionPair, t0: number, n: number, r: number) {
  const m = pts.length;
  if (m < 3) return;
  const p = new GPen(g);
  const t = Math.floor(t0 / FRAME) * FRAME;
  const fr = Math.floor(t / FRAME);
  /** Punto `i` corrido `o` hacia un lado, con lo nuevo que es (0-1). */
  const at = (i: number, o = 0) => {
    const q = pts[Math.min(m - 1, i + 1)];
    const b = pts[Math.max(0, i - 1)];
    const l = Math.hypot(q.x - b.x, q.y - b.y) || 1;
    return { x: pts[i].x - ((q.y - b.y) / l) * o, y: pts[i].y + ((q.x - b.x) / l) * o, k: (i + 1) / m };
  };
  const cord = (off: (i: number) => number, w: number): Pt[] => pts.map((_, i) => { const q = at(i, off(i)); return [q.x, q.y, w * q.k ** 1.2 + 0.2] as Pt; });
  const rope = (off: (i: number) => number, w: number, R: Ramp) => { for (const [k, c] of [[1.5, 1], [1, 3], [0.4, 5]] as const) strip(p, cord(off, w * k), R[c]); };
  const step = Math.max(1, Math.floor(m / Math.max(3, n + 2)));
  const each = (fn: (q: { x: number; y: number; k: number }, i: number) => void, o: (i: number) => number = () => 0) => { for (let i = 0; i < m - 1; i += step) fn(at(i, o(i)), i / step); };
  switch (trail) {
    case 'cinta':
      rope(() => -r * 0.34, r * 0.3, f.a);
      rope(() => r * 0.34, r * 0.3, f.b);
      break;
    case 'trenza':
      for (const [s, R] of [[1, f.a], [-1, f.b]] as const) rope((i) => s * Math.sin(i * 0.9 + t / 80) * r * 0.7, r * 0.24, R);
      break;
    case 'llamas':
      for (let i = 1; i < m - 1; i += 2) { const q = at(i); lick(p, q.x, q.y, Math.atan2(pts[i - 1].y - pts[i + 1].y, pts[i - 1].x - pts[i + 1].x) + (i % 4 === 1 ? 0.4 : -0.4), r * 2 * q.k, r * 0.55 * q.k, i % 4 === 1 ? f.a : f.b, fr + i, 4); }
      break;
    case 'humo':
      cloud(p, pts.map((_, i) => { const q = at(i, (rnd(i) - 0.5) * r * 0.9); return { x: q.x, y: q.y, r: r * 0.75 * (0.3 + 0.7 * q.k), h: 0.2 + q.k * 0.6 }; }), [f.a[0], f.b[1], f.b[2], f.a[2], f.a[3], f.a[4]], -0.3, -0.5);
      break;
    case 'quebrada': {
      const [a, b] = [pts[0], pts[m - 1]];
      for (const [k, c] of [[2, 1], [1.2, 4], [0.5, 5]] as const) for (const [s, R] of [[3, f.a], [8, f.b]] as const) strip(p, slim(boltLine(b.x, b.y, a.x, a.y, r * 0.8, fr * 5 + s, r * 0.17, 0.2), k), R[c]);
      break;
    }
    case 'escamas':
      each((q, i) => drawMotif(p, 'rombo', '', q.x, q.y, r * 0.55 * q.k, t * 0.004 + i, fr + i, i, i % 2 ? f.a : f.b), (i) => (i % 2 ? 1 : -1) * r * 0.45);
      break;
    case 'estrellas':
      each((q, i) => glint(p, q.x, q.y, r * (0.5 + 0.7 * ((i + fr) % 3 === 0 ? 1 : 0.4)) * q.k, i % 2 ? f.a[4] : f.b[4], 0, 0.3), (i) => Math.sin(i * 7) * r * 0.6);
      each((q, i) => (i + fr) % 3 === 0 && glint(p, q.x, q.y, r * 0.6 * q.k, WHITE, 0, 0.3), (i) => Math.sin(i * 7) * r * 0.6);
      break;
    case 'puntos':
      each((q, i) => lump(p, q.x, q.y, r * 0.46 * q.k + 1, i % 2 ? f.a : f.b, -0.55, -0.83, 2));
      break;
    default: // chispas
      rope(() => 0, r * 0.26, f.a);
      each((q, i) => { const s = r * 0.24 * q.k + 0.8; p.ball(q.x, q.y, s, s, (i + fr) % 2 ? WHITE : f.b[4]); }, (i) => (rnd(i * 5 + fr) - 0.5) * r * 2.2);
  }
}

/** Lo que pasa al chocar, un instante `k` (0-1) en (0, 0), de radio `r`. */
const IMPACTS: Record<FusionImpact, (p: Pen, f: FusionPair, k: number, r: number, seed: number, t: number) => void> = {
  anillos(p, { a, b }, k, r) {
    for (const [d, R, q] of [[0, a, 1], [0.16, b, 0.8], [0.32, a, 0.6]] as const) if (k > d) shock(p, (k - d) / (1 - d), r * q * 1.2, R, 0.8, 1.2);
  },
  estallido(p, { a, b }, k, r, seed) {
    shock(p, k, r * 1.2, b, 0.75);
    fireball(p, k, r * 0.95, a, seed, 9, null, 0.1);
    fireball(p, Math.max(0, k * 1.15 - 0.15), r * 0.5, b, seed + 9, 6, null, 0.1);
  },
  cruz(p, { a, b }, k, r) {
    const w = 1 - Math.max(0, k - 0.25) / 0.75;
    const l = r * 1.35 * Cubic.Out(Math.min(1, k * 3));
    for (const [q, c] of [[0.3, 1], [0.21, 3], [0.09, 5]] as const) for (const [dx, dy, R] of [[1, 0, a], [0, 0.85, b]] as const) strip(p, [[-dx * l, -dy * l, 0], [0, 0, r * q * w], [dx * l, dy * l, 0]], R[c]);
    if (k < 0.4) glint(p, 0, 0, r * 0.8, WHITE, Math.PI / 4, 0.14);
  },
  petalos(p, { a, b }, k, r, seed) {
    shock(p, k, r, a, 0.75, 0.8);
    bits(p, k, r * 1.1, '', 'petalo', seed, 7, r * 0.24, 0.3, 1.4, a);
    bits(p, k, r * 0.8, '', 'petalo', seed + 5, 6, r * 0.2, 0.3, -1.4, b);
  },
  grietas(p, { a, b }, k, r, seed) {
    const w = 1 - Math.max(0, k - 0.45) / 0.55;
    const arms = Array.from({ length: 7 }, (_, i) => { const c = (i / 7) * TAU + rnd(seed + i) * 0.5; const d = r * 1.2 * Cubic.Out(Math.min(1, k * 3)) * (0.8 + rnd(seed + i * 3) * 0.4); return boltLine(0, 0, Math.cos(c) * d, Math.sin(c) * d * 0.8, 9, seed + i, 5.5 * w, 0.1); });
    for (const s of arms) strip(p, slim(s, 1.6), a[0]);
    arms.forEach((s, i) => strip(p, slim(s, 0.8), (i % 2 ? a : b)[4]));
    for (const s of arms) strip(p, slim(s, 0.3), WHITE);
    bits(p, k, r, '', 'terrones', seed, 6, r * 0.14, 1, 0, b);
  },
  chispazo(p, { a, b }, k, r, seed, t) {
    const f = Math.floor(t / FRAME);
    const w = 1 - k;
    for (const [q, c] of [[2, 1], [1.25, 4], [0.5, 5]] as const) for (let i = 0; i < 7; i++) { const u = (i / 7) * TAU + seed; strip(p, slim(boltLine(0, 0, Math.cos(u) * r * (0.7 + k * 0.6), Math.sin(u) * r * (0.6 + k * 0.5), 9, f * 7 + i, 3 * w + 0.5, 0.2), q), (i % 2 ? a : b)[c]); }
    spikes(p, r * 0.55 * w, 8, f, WHITE, 0.5);
  },
  burbujas(p, { a, b }, k, r, seed) {
    shock(p, k, r * 0.9, b, 0.7, 0.7);
    bits(p, k, r, '', 'burbujas', seed, 6, r * 0.26, 0.6, 0.4, a);
    bits(p, k * 0.9, r * 0.75, '', 'burbujas', seed + 4, 5, r * 0.18, 0.9, -0.4, b);
  },
  sello(p, { a, b }, k, r, _s, t) {
    const s = k < 0.3 ? Cubic.Out(k / 0.3) : 1;
    seal(p, r * 1.05 * s, a, t * 3, 1 - Math.max(0, k - 0.5) * 2);
    spikes(p, r * 0.7 * (1 - k), 8, 1, b[4], 0.4);
    spikes(p, r * 0.45 * (1 - k), 8, 1, WHITE, 0.4);
  },
  espiral(p, { a, b }, k, r) {
    for (const [q, c] of [[1.7, 1], [1.1, 3], [0.4, 5]] as const) for (const [o, R] of [[0, a], [Math.PI, b], [Math.PI / 2, b], [-Math.PI / 2, a]] as const) strip(p, Array.from({ length: 14 }, (_, i) => { const u = i / 13; const d = r * 1.25 * Cubic.Out(k) * u + r * 0.12; const w = o + u * 3.4 + k * 5; return [Math.cos(w) * d, Math.sin(w) * d * 0.82, r * 0.1 * q * (1 - k) * Math.sin(Math.PI * (0.15 + u * 0.85)) + 0.2] as Pt; }), R[c]);
  },
  esquirlas(p, { a, b }, k, r, seed) {
    if (k < 0.3) spikes(p, r * 0.8 * (1 - k * 2), 9, seed, WHITE, 0.45);
    bits(p, k, r * 1.15, '', 'rombo', seed, 7, r * 0.2, 0.7, 0, a);
    bits(p, k, r * 0.8, '', 'rombo', seed + 3, 6, r * 0.16, 0.7, 0, b);
    shock(p, k, r * 0.9, b, 0.75, 0.7);
  },
  destello(p, { a, b }, k, r) {
    const w = k < 0.2 ? 0.6 + k * 2 : 1 - (k - 0.2) / 0.8;
    p.ball(0, 0, r * 1.3 * w, r * 1.1 * w, a[4], 0.3);
    glint(p, 0, 0, r * 1.7 * w, a[3], Math.PI / 4, 0.2);
    glint(p, 0, 0, r * 1.9 * w, b[4], 0, 0.2);
    glint(p, 0, 0, r * 1.4 * w, WHITE, 0, 0.16);
    shock(p, k, r, a, 0.75, 0.8);
  },
};

/** Impacto propio del estilo. */
export function fusionImpact(sc: Phaser.Scene, x: number, y: number, impact: FusionImpact, colA: number, colB: number, scale = 1) {
  const f = fusionPair(colA, colB);
  const r = 52 * scale;
  const seed = Math.random() * 50;
  if (lowFx()) return void animate(sc, 8, 200, (g, k) => shock(new TPen(new GPen(g), x, y), k, r * 0.7, f.a, 0.8));
  animate(sc, 8.5, 460, (g, k, t) => {
    const p = new TPen(new GPen(g), x, y);
    p.ball(0, 0, r * 1.5 * (1 - k * 0.4), r * 1.1 * (1 - k * 0.4), f.a[4], k < 0.5 ? 0.3 : 0.14);
    IMPACTS[impact](p, f, k, r, seed, t);
    embers(p, k, r * 1.1, f.b, seed, 7, 0.3);
  });
}

/**
 * Viste un proyectil del motor con el arte de la fusión: lo dibuja con su forma, le pone su estela y su impacto. El
 * proyectil de verdad (el que choca) no se ve.
 */
export function dressFusionShot(sc: Phaser.Scene, s: Sprite, style: FusionStyle, colA: number, colB: number) {
  if (!s.active || s.getData('fusionArt')) return;
  s.setData('fusionArt', true);
  const f = fusionPair(colA, colB);
  (s.getData('tail') as Phaser.GameObjects.Image | undefined)?.setAlpha(0).setVisible(false);
  s.setAlpha(0.001);
  const r = Math.max(9, 13.5 * style.scale * Math.min(1.6, Math.max(0.8, s.scaleX / 2.4)));
  const g = stageGraphics(sc, s.depth + 0.1);
  const pts: { x: number; y: number }[] = [];
  const low = lowFx();
  const t0 = sc.time.now;
  const tick = () => {
    if (!s.active) return;
    const v = (s.body as Phaser.Physics.Arcade.Body | null)?.velocity;
    const ang = v && v.lengthSq() > 4 ? Math.atan2(v.y, v.x) : ((s.getData('ang') as number | undefined) ?? 0);
    const t = sc.time.now - t0;
    g.clear();
    if (!low) {
      pts.push({ x: s.x, y: s.y });
      if (pts.length > 10 + style.particles) pts.shift();
      drawFusionTrail(g, pts, style.trail, f, t, style.particles, r);
    }
    drawFusionShape(g, s.x, s.y, ang, style.shape, f, t, r);
  };
  tick();
  sc.events.on(Phaser.Scenes.Events.UPDATE, tick);
  s.once(Phaser.GameObjects.Events.DESTROY, (_o: unknown, fromScene?: boolean) => {
    sc.events.off(Phaser.Scenes.Events.UPDATE, tick);
    g.destroy();
    if (fromScene || !sc.sys.isActive()) return;
    fusionImpact(sc, s.x, s.y, style.impact, colA, colB, style.scale * 0.8);
  });
}

/** Destello al fusionar: las dos materias giran, se juntan en una bola partida y estallan. */
export function fusionFlash(sc: Phaser.Scene, x: number, y: number, colA: number, colB: number, depth = 20) {
  const f = fusionPair(colA, colB);
  const low = lowFx();
  animate(sc, depth, low ? 300 : 1000, (g, k0, t) => {
    const p = new TPen(new GPen(g), x, y);
    const k = low ? 0.55 + k0 * 0.45 : k0;
    if (k < 0.55) {
      const u = k / 0.55;
      const d = 128 * (1 - Cubic.In(u)) + 4;
      const spin = u * u * 11;
      p.ball(0, 0, 60 + 50 * u, 60 + 50 * u, f.a[4], u > 0.6 ? 0.32 : 0.14);
      for (const [o, R, ty] of [[0, f.a, f.ta], [Math.PI, f.b, f.tb]] as const) {
        const tail: Pt[] = Array.from({ length: 14 }, (_, i) => { const c = o + spin - i * 0.17; const r = d + i * 2.4 * (1 - u); return [Math.cos(c) * r, Math.sin(c) * r, (15 - i) * 0.95]; });
        strip(p, tail, R[1]);
        strip(p, slim(tail, 0.72), R[3]);
        strip(p, slim(tail, 0.32), R[5]);
        const [hx, hy] = [Math.cos(o + spin) * d, Math.sin(o + spin) * d];
        lump(p, hx, hy, 21, R, -0.55, -0.83, 1);
        drawMotif(p, undefined, ty, hx, hy, 12, o + spin + Math.PI / 2, Math.floor(t / FRAME), 1, R);
      }
      return;
    }
    const u = (k - 0.55) / 0.45;
    shock(p, u, 175, f.a, 0.85, 1.4);
    if (u > 0.1) shock(p, (u - 0.1) / 0.9, 130, f.b, 0.85, 1.2);
    if (low) return;
    fireball(p, u, 78, f.a, 3, 11, null, 0);
    fireball(p, Math.min(1, u * 1.1), 48, f.b, 8, 8, null, 0);
    bits(p, u, 165, f.ta, undefined, 4, 8, 13, 0.2, 0.7, f.a);
    bits(p, u, 130, f.tb, undefined, 9, 8, 12, 0.2, -0.7, f.b);
    if (u < 0.35) glint(p, 0, 0, 210 * (1 - u * 2.4), WHITE, 0, 0.09);
  });
}

/** Vista previa en la pantalla de fusión: el proyectil volando en bucle por una franja de `w` px con su estela. */
export function addFusionPreview(sc: Phaser.Scene, x: number, y: number, w: number, style: FusionStyle, colA: number, colB: number): Phaser.GameObjects.Graphics {
  const g = onStage(sc.add.graphics().setDepth(6));
  const f = fusionPair(colA, colB);
  const t0 = sc.time.now;
  const fly = (k: number) => {
    const wob = style.motion === 'ondula' ? Math.sin(k * 18) * 10 : style.motion === 'zigzag' ? (Math.floor(k * 10) % 2 ? 8 : -8) : 0;
    return { x: x - w / 2 + (style.motion === 'acelera' ? k * k : k) * w, y: y + wob };
  };
  const draw = () => {
    if (!g.active) return;
    const t = sc.time.now - t0;
    const k = (t % 1600) / 1600;
    g.clear();
    const r = 19 * style.scale;
    if (!lowFx()) drawFusionTrail(g, Array.from({ length: 15 }, (_, i) => fly(Math.max(0, k - (14 - i) * 0.014))), style.trail, f, t, style.particles, r);
    const q = fly(k);
    drawFusionShape(g, q.x, q.y, style.motion === 'gira' ? t / 200 : 0, style.shape, f, t, r);
  };
  draw();
  sc.events.on(Phaser.Scenes.Events.UPDATE, draw);
  g.once(Phaser.GameObjects.Events.DESTROY, () => sc.events.off(Phaser.Scenes.Events.UPDATE, draw));
  return g;
}

/** Marco dorado de ranura fusionada con las dos mitades de los colores (HUD). */
export function drawFusedSlotFrame(g: G, x: number, y: number, w: number, h: number, colA: number, colB: number, ready: boolean) {
  const a = ready ? 1 : 0.55;
  g.fillStyle(0x7a5a10, a).fillRect(x - 3, y - 3, w + 6, h + 6);
  g.fillStyle(0xf8d030, a).fillRect(x - 1, y - 1, w + 2, h + 2);
  g.fillStyle(darkOf(colA), a).fillRect(x + 2, y + 2, w / 2 - 2, h - 4);
  g.fillStyle(darkOf(colB), a).fillRect(x + w / 2, y + 2, w / 2 - 2, h - 4);
  g.fillStyle(0x101828, 0.55).fillRect(x + 4, y + 4, w - 8, h - 8);
  // Remaches dorados en las esquinas
  for (const [cx, cy] of [[x, y], [x + w, y], [x, y + h], [x + w, y + h]]) g.fillStyle(0xfff0a0, a).fillRect(cx - 3, cy - 3, 6, 6);
}
