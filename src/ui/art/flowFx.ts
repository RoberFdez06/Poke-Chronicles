// Arte de los ataques que se redibujan mientras duran: chorro ('stream'), minas ('mine'), ola ('wall'), temblor
// ('quake'), lluvia, bombas, órbita, erupción, embestida y tornado ('vortex'). El dibujo de cada tipo está en
// fieldArt.ts y beamArt.ts. Solo dibujo: hitboxes, daño y tiempos los pone attacks.ts.
import Phaser from 'phaser';
import { lick } from './beamArt';
import { arc, boltLine, cloud, GPen, type P2, poly, type Pt, type Puff, rnd, slim, strip, TAU, TPen } from './cel';
import { mine, prow, tremor, twister, wall } from './fieldArt';
import type { Look } from '../../data/moveSignatures';
import { drawMotif } from './motifArt';
import { dustRamp, rampFor, type Ramp, RAMPS, typeOfColor } from './pixelPalette';
import { animate, drawPixJet, FRAME, pixBlast, pixDebris, pixFlash, pixRing } from './pixelFx';
import { stageGraphics } from './pixelStage';
import { beacon } from './strokes';
import { lowFx } from '../theme';

type G = Phaser.GameObjects.Graphics;
type V = { x: number; y: number };
const WHITE = 0xffffff;
const { Cubic } = Phaser.Math.Easing;
const step = (t: number) => Math.floor(t / FRAME) * FRAME;

/* ───────────── Chorro ───────────── */

/** Chorro completo. `grow` < 1 al arrancar: se marca además el cono a todo el largo (aviso). */
export function drawJetFx(g: G, x: number, y: number, ang: number, len: number, fullLen: number, w0: number, w1: number, color: number, t: number, a = 1, grow = 1) {
  if (grow < 1) {
    const p = new TPen(new GPen(g), x, y, ang);
    for (const s of [-1, 1]) for (let d = 20; d < fullLen; d += 26) strip(p, [[d, (w0 + (w1 - w0) * (d / fullLen)) * 0.55 * s, 1.4], [d + 13, (w0 + (w1 - w0) * ((d + 13) / fullLen)) * 0.55 * s, 1.4]], rampFor(color)[4]);
  }
  drawPixJet(g, x, y, ang, len, w0, w1, color, t, a);
}

/* ───────────── Minas ───────────── */

/**
 * Mina: cae del cielo, se arma y late en el centro de un sello del tamaño del estallido (el peligro). Cuando se le acaba
 * la vida, gira y late más deprisa. Devuelve el gráfico (destruir al estallar o caducar).
 */
export function trapFx(sc: Phaser.Scene, x: number, y: number, radius: number, color: number, life = 6000, depth = 1.6) {
  const g = stageGraphics(sc, depth);
  const R = rampFor(color);
  const type = typeOfColor(color) ?? '';
  const t0 = sc.time.now;
  let landed = lowFx();
  const draw = () => {
    if (!g.active) return ev.remove();
    const el = sc.time.now - t0 + (lowFx() ? 320 : 0);
    const p = new TPen(new GPen(g.clear()), x, y);
    if (el < 320) {
      const k = el / 320;
      p.ball(0, 2, radius * 0.3 * k, radius * 0.13 * k, R[0], 0.6);
      drawMotif(p, type === 'grass' ? 'terrones' : undefined, type, 0, -110 * (1 - k * k) - 10, radius * 0.24, Math.PI / 2, Math.floor(el / 60), 1, type === 'grass' ? RAMPS.tierra : R);
      return;
    }
    if (!landed) {
      landed = true;
      pixRing(sc, x, y, radius * 0.9, color, 300, depth + 0.1);
    }
    mine(p, type, radius, el * (el > life * 0.75 ? 2.4 : 1), Math.min(1, (el - 320) / 160));
  };
  const ev = sc.time.addEvent({ delay: lowFx() ? 120 : 60, loop: true, callback: draw });
  draw();
  return g;
}

/** Pilar de luz que sube desde el suelo y se deshace en astillas que siguen subiendo. */
export function lightPillar(sc: Phaser.Scene, x: number, y: number, h: number, w: number, color: number, ms = 380, depth = 8.6) {
  const R = rampFor(color);
  animate(sc, depth, ms * 1.25, (g, k, t) => {
    const p = new TPen(new GPen(g), x, y);
    const a = k < 0.34 ? 1 : 1 - (k - 0.34) / 0.22;
    if (a > 0) beacon(g, x, y, h * Cubic.Out(Math.min(1, k * 3.4)), w * 2.1, color, t * 2.4, a);
    const u = (k - 0.28) / 0.72;
    if (u > 0) for (const [q, c] of [[1.8, R[2]], [1.1, R[4]], [0.45, WHITE]] as const) for (let i = 0; i < 9; i++) {
      const o = (rnd(i * 3 + 1) * 2 - 1) * w * (1 + u * 0.5);
      const yy = -h * (0.08 + 0.7 * ((i + rnd(i * 7)) / 9)) - Cubic.Out(u) * h * (0.25 + 0.3 * rnd(i * 5));
      const l = h * (0.09 + 0.11 * rnd(i * 11)) * (1 - u);
      strip(p, [[o, yy + l, 0.1], [o, yy, (w * 0.13 + 0.8) * q * (1 - u)], [o, yy - l, 0.1]], c);
    }
  });
}

/** Quemadura en el suelo que se apaga, con rescoldos. */
export function scorch(sc: Phaser.Scene, x: number, y: number, radius: number, color: number, ms = 1100) {
  const R = rampFor(color);
  const seed = Math.random() * 60;
  const splat = (q: number, jag: number): P2[] => Array.from({ length: 24 }, (_, i) => { const a = (i / 24) * TAU; const d = radius * q * (1 - jag * rnd(seed + i * 3.7)); return [Math.cos(a) * d, Math.sin(a) * d * 0.58]; });
  const cracks = Array.from({ length: 6 }, (_, i) => { const a = (i / 6) * TAU + rnd(seed + i); const d = radius * (0.5 + rnd(seed + i * 5) * 0.35); return boltLine(0, 0, Math.cos(a) * d, Math.sin(a) * d * 0.58, 6, seed + i * 9, 2.6, 0.2); });
  animate(sc, 1.6, ms, (g, k, t) => {
    const s = 1 - Math.max(0, k - 0.55) / 0.45;
    if (s < 0.05) return;
    const p = new TPen(new GPen(g), x, y, 0, s);
    // Borde a jirones y centro más quemado
    poly(p, splat(1.12, 0.42), 0x140c10, 0.12);
    poly(p, splat(0.86, 0.26), 0x140c10, 0.3);
    // Grietas al rojo que se enfrían
    const heat = 1 - k * 2.4;
    if (heat > 0) for (const c of cracks) strip(p, slim(c, 0.35 + heat * 0.65), k < 0.12 ? R[5] : k < 0.24 ? R[4] : R[3]);
    for (let i = 0; i < 8; i++) {
      const r = (3 - k * 3.6) * (0.6 + rnd(seed + i));
      if (r > 0.8 && (Math.floor(t / 130) + i) % 4) p.ball((rnd(seed + i * 3) - 0.5) * radius * 1.35, (rnd(seed + i * 5) - 0.5) * radius * 0.7, r, r * 0.7, R[k < 0.3 ? 4 : 2]);
    }
  }, 70);
}

/** Estallido de mina: explosión, pilar de luz, doble onda y quemadura. */
export function mineBlastFx(sc: Phaser.Scene, x: number, y: number, radius: number, color: number) {
  pixBlast(sc, x, y, radius, color);
  if (lowFx()) return;
  lightPillar(sc, x, y, 150, radius * 0.3, color, 340, 7.8);
  scorch(sc, x, y + 2, radius * 0.9, color);
  sc.cameras.main.shake(90, 0.004);
}

/* ───────────── Ola ───────────── */

export interface WavePoint { x: number; y: number; active: boolean }

/** Muro que une la fila de proyectiles: ola con su cresta, llamas, ventisca… según el tipo. */
export function drawWaveFx(g: G, row: WavePoint[], dir: V, perp: V, tt: number, color: number, al: number) {
  const type = typeOfColor(color) ?? '';
  const p = new GPen(g);
  for (let i = 0; i < row.length; i++) {
    if (!row[i].active) continue;
    let j = i;
    while (j + 1 < row.length && row[j + 1].active) j++;
    wall(p, type, [row[i].x - perp.x * 22, row[i].y - perp.y * 22], [row[j].x + perp.x * 22, row[j].y + perp.y * 22], dir.x, dir.y, step(tt), Math.min(1, al * 1.2));
    i = j;
  }
}

/** Arranque de la ola: onda y salpicón a lo largo de la fila. */
export function waveLaunchFx(sc: Phaser.Scene, x: number, y: number, perp: V, span: number, color: number) {
  if (lowFx()) return;
  pixRing(sc, x, y + 8, Math.max(50, span * 0.7), color, 380, 2.6, 0.45);
  for (const s of [-0.5, 0, 0.5]) pixDebris(sc, x + perp.x * span * s, y + perp.y * span * s, color, 4, 0.7, 4);
}

/** Final de la ola: rompe donde estaba, en espuma, brasas o polvo. */
export function waveBreakFx(sc: Phaser.Scene, pts: V[], color: number) {
  if (lowFx() || !pts.length) return;
  const R = rampFor(color);
  const type = typeOfColor(color) ?? '';
  const pale: Ramp = type === 'water' || type === 'ice' ? [R[1], R[3], R[4], R[5], WHITE, WHITE] : R;
  animate(sc, 4, 440, (g, k) => {
    const p = new GPen(g);
    const puffs: Puff[] = pts.flatMap((q, i) => [0, 1, 2, 3].map((j) => {
      const a = j * 1.57 + i * 2.4;
      const d = (5 + rnd(i * 5 + j) * 7) * (1 + 1.5 * Cubic.Out(k));
      return { x: q.x + Math.cos(a) * d, y: q.y + Math.sin(a) * d * 0.7 - k * 14, r: (10 + rnd(i * 3 + j) * 9) * (1 - k ** 1.6), h: 1 - k * 0.8, s: i * 4 + j };
    }));
    cloud(p, puffs, pale, -0.3, -0.6);
  });
  for (let i = 0; i < pts.length; i += 2) pixDebris(sc, pts[i].x, pts[i].y, color, 4, 0.6, 5);
}

/* ───────────── Temblor ───────────── */

/** Onda de tierra (o de veneno, o de sonido) a radio `r`; `k`: avance 0-1. */
export function drawQuakeWave(g: G, cx: number, cy: number, r: number, k: number, color: number, spikes: readonly number[], fancy: boolean) {
  if (r < 8) return;
  const type = typeOfColor(color) ?? '';
  tremor(new TPen(new GPen(g), cx, cy), type === 'fighting' ? 'rock' : type, r, k, fancy ? spikes : [], k * 700);
}

/* ───────────── Lluvia, bombas y órbita ───────────── */

/** Polvareda a lo largo de una estela: bocanadas a un lado y a otro que se funden cerca de la cabeza y se sueltan al final. */
function dustTail(p: GPen, pts: readonly (readonly [number, number])[], r: number, R: Ramp) {
  const seg = pts.slice(1).map(([x, y], i) => Math.hypot(x - pts[i][0], y - pts[i][1]));
  const total = seg.reduce((a, b) => a + b, 0) || 1;
  const puffs: Puff[] = [];
  let i = 0;
  let gone = 0;
  for (let s = r * 0.4, j = 0; s < total && j < 28; j++) {
    while (i < seg.length - 1 && gone + seg[i] < s) gone += seg[i++];
    const l = seg[i] || 1;
    const u = Math.min(1, (s - gone) / l);
    const [dx, dy] = [(pts[i + 1][0] - pts[i][0]) / l, (pts[i + 1][1] - pts[i][1]) / l];
    const [x, y] = [pts[i][0] + dx * u * l, pts[i][1] + dy * u * l];
    // La semilla sale del sitio, no del proyectil: el polvo se queda quieto donde se levantó
    const h = rnd(Math.round(x / 12) + Math.round(y / 12) * 7);
    const f = s / total;
    const q = r * (1 - f) ** 0.7;
    const o = (j % 2 ? 1 : -1) * q * (0.15 + h * 0.5);
    puffs.push({ x: x - dy * o, y: y + dx * o - f * r * 0.4, r: q * (0.42 + rnd(h * 50 + 3) * 0.52) + 0.6, h: 0.95 - f * 0.8 });
    s += Math.max(3, q * (0.34 + f * 0.5));
  }
  cloud(p, puffs, R, -0.35, -0.6);
}

/** Cola que ondea y se afina (fuego fatuo, llama que se queda atrás), con jirones que se sueltan. */
function wispTail(p: GPen, pts: readonly (readonly [number, number])[], r: number, R: Ramp, f0: number) {
  const n = pts.length;
  const line = (w: number, reach: number): Pt[] => {
    const m = Math.max(3, Math.ceil(n * reach));
    return pts.slice(0, m).map(([x, y], i, all) => {
      const [a, b] = [all[Math.max(0, i - 1)], all[Math.min(m - 1, i + 1)]];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const f = i / (m - 1);
      const o = Math.sin(i * 1.25 - f0 * 0.95) * r * 0.42 * f;
      return [x - ((b[1] - a[1]) / l) * o, y + ((b[0] - a[0]) / l) * o, r * w * (1 - f) ** 0.8 + 0.2];
    });
  };
  strip(p, line(0.98, 1), R[1]);
  strip(p, line(0.74, 0.86), R[2]);
  strip(p, line(0.48, 0.66), R[3]);
  strip(p, line(0.22, 0.46), R[5]);
  for (let i = 2; i < n - 1; i += 2) {
    const f = i / n;
    const side = (i + f0) % 4 < 2 ? 1 : -1;
    const back = Math.atan2(pts[i + 1][1] - pts[i - 1][1], pts[i + 1][0] - pts[i - 1][0]);
    lick(p, pts[i][0] - Math.sin(back) * side * r * 0.55, pts[i][1] + Math.cos(back) * side * r * 0.55, back + side * 0.45, r * (1.5 - f), r * 0.3 * (1.1 - f), R, f0 + i, 4);
  }
}

/** Cola gorda de algo grande que vuela, por sus últimas posiciones (la primera, la más nueva): llamas, agua, descarga, humo o cinta de luz. */
export function drawTrail(g: G, pts: readonly (readonly [number, number])[], half: number, color: number, t = 0) {
  if (pts.length < 2) return;
  const R = rampFor(color);
  const type = typeOfColor(color) ?? '';
  const p = new GPen(g);
  const n = pts.length;
  const f0 = Math.floor(t / FRAME);
  const line = (k: number, reach = 1, wob = 0): Pt[] => {
    const m = Math.max(2, Math.ceil(n * reach));
    return pts.slice(0, m).map(([x, y], i) => {
      const f = i / (m - 1);
      return [x + (wob ? (rnd(i * 3 + f0) - 0.5) * wob * f : 0), y + (wob ? (rnd(i * 5 + f0) - 0.5) * wob * f : 0), half * k * (1 - f) ** 0.85 + 0.2];
    });
  };
  if (type === 'electric') {
    zigzag(p, pts, half, R, f0);
    return;
  }
  if (type === 'ground' || type === 'rock') return dustTail(p, pts, half * 0.85, dustRamp(R));
  if (type === 'ghost' || type === 'dark') return wispTail(p, pts, half * 0.9, R, f0);
  const burn = type === 'fire' || type === 'dragon' || type === '' || type === 'fighting';
  strip(p, line(1, 1, burn ? half * 0.7 : 0), R[1]);
  strip(p, line(0.8, 0.86, burn ? half * 0.6 : 0), R[2]);
  strip(p, line(0.6, 0.68), R[3]);
  strip(p, line(0.4, 0.5), R[4]);
  strip(p, line(0.2, 0.34), WHITE);
  if (burn) for (let i = 1; i < n - 1; i += 2) lick(p, pts[i][0], pts[i][1], Math.atan2(pts[i + 1][1] - pts[i][1], pts[i + 1][0] - pts[i][0]) + (i % 4 === 1 ? 0.5 : -0.5), half * 1.7 * (1 - i / n), half * 0.4 * (1 - i / n), R, f0 + i, 4);
  if (type === 'water' || type === 'poison') for (let i = 2; i < n; i += 2) p.ball(pts[i][0] + (rnd(i + f0) - 0.5) * half * 2, pts[i][1] + (rnd(i * 7) - 0.5) * half, 2.6, 2.6, R[4]);
}
const zigzag = (p: GPen, pts: readonly (readonly [number, number])[], half: number, R: Ramp, f0: number) => {
  const [a, b] = [pts[0], pts[pts.length - 1]];
  const two = [0, 1].map((i) => boltLine(a[0], a[1], b[0], b[1], half * 0.7, f0 * 7 + i * 5, half * 0.16, 0.2));
  for (const [w, c] of [[2, R[2]], [1.1, R[4]], [0.5, WHITE]] as const) for (const q of two) strip(p, slim(q, w), c);
};

/** Lo que deja atrás cada forma: lo redondo, cola de cometa; los cortes, su filo repetido; lo que da vueltas, un remolino. */
const COMET = new Set<Look>(['anillo', 'burbujas', 'ojo', 'runa', 'espiral', 'gotas']);
const EDGE = new Set<Look>(['luna', 'zarpas']);
const WHIRL = new Set<Look>(['hueso', 'engranajes']);

/** Estela de un proyectil normal, sin tapar el suelo. `r`: radio del proyectil; `look`: su dibujo, si no es la materia del tipo. */
export function drawWake(g: G, pts: readonly (readonly [number, number])[], r: number, color: number, t: number, look?: Look) {
  const n = pts.length;
  if (n < 3) return;
  const R = rampFor(color);
  const type = typeOfColor(color) ?? '';
  const p = new GPen(g);
  const f0 = Math.floor(t / FRAME);
  if (type === 'electric') return zigzag(p, pts, r, R, f0);
  const [dx, dy] = [pts[0][0] - pts[2][0], pts[0][1] - pts[2][1]];
  const l = Math.hypot(dx, dy) || 1;
  const [nx, ny] = [-dy / l, dx / l];
  const thread = (o: number, w: number, from: number, to: number, c: number) => {
    const a = Math.min(n - 2, Math.floor(from * (n - 1)));
    const b = Math.max(a + 1, Math.round(to * (n - 1)));
    strip(p, pts.slice(a, b + 1).map(([x, y], i, all) => { const f = i / (all.length - 1); return [x + nx * o * (1 - f * 0.4), y + ny * o * (1 - f * 0.4), w * (1 - f) + 0.2] as Pt; }), c);
  };
  if (look && EDGE.has(look)) {
    // El corte se ve repetido por donde acaba de pasar, cada vez más tenue
    for (const [i, a, k] of [[4, 0.2, 0.8], [2, 0.42, 0.92]] as const) {
      if (i >= n) continue;
      const [x, y] = pts[i];
      const q = new TPen(p, x, y, Math.atan2(pts[i - 1][1] - y, pts[i - 1][0] - x), r * k);
      strip(q, Array.from({ length: 9 }, (_, j) => { const u = j / 4 - 1; return [0.95 * (1 - u * u) - 0.35, u * 1.2, 0.36 * (1 - u * u) ** 0.8 + 0.01]; }), R[4], a);
    }
    for (const o of [-1.05, 0.95]) thread(r * o, 1.3, 0, 0.75, R[4]);
    return;
  }
  if (type === 'fire' || type === 'dragon' || type === 'ghost' || type === 'dark') return wispTail(p, pts, r * 0.62, R, f0);
  const flick = f0 % 2 ? 0.14 : 0;
  if (look && WHIRL.has(look)) {
    for (const o of [0, Math.PI]) arc(p, pts[1][0], pts[1][1], r * 1.2, r * 1.2, 1.7, R[4], f0 * 1.3 + o, f0 * 1.3 + o + 1.9, true);
    thread(-r * 0.7, 1.2, 0.16 + flick, 0.8, R[4]);
    thread(r * 0.7, 1.2, 0.24 - flick, 0.95, R[4]);
    return;
  }
  if (type === 'ground' || type === 'rock') {
    // Va por el aire: rayas de velocidad, unas pocas bocanadas y chinas que se quedan atrás
    thread(-r * 0.7, 1.4, 0.08, 0.7, R[4]);
    thread(r * 0.7, 1.4, 0.16, 0.85, R[4]);
    cloud(p, [1, 2, 3, 4, 5].filter((i) => i < n).map((i) => { const f = i / 6; const o = (i % 2 ? 0.34 : -0.34) * r; return { x: pts[i][0] + nx * o, y: pts[i][1] + ny * o, r: r * 0.5 * (1 - f) ** 0.8 + 0.8, h: 0.9 - f * 0.6 }; }), dustRamp(R), -0.35, -0.6);
    for (let i = 2; i < n; i += 2) { const h = rnd(Math.round(pts[i][0] / 12) * 3 + i); const q = r * 0.16 * (1.2 - i / n) + 0.7; p.ball(pts[i][0] + (h - 0.5) * r * 1.9, pts[i][1] + (rnd(h * 70) - 0.5) * r * 1.9, q, q, R[h > 0.5 ? 1 : 3]); }
    return;
  }
  if (look ? COMET.has(look) : type === 'psychic' || type === 'water' || type === 'poison') {
    // Cometa: la cola sale del ancho de la cabeza y se afina
    const tail = (w: number, reach: number): Pt[] => {
      const m = Math.max(3, Math.ceil(n * reach));
      return pts.slice(0, m).map(([x, y], i) => { const f = i / (m - 1); const o = Math.sin(i * 1.6 - f0) * r * 0.16 * f; return [x + nx * o, y + ny * o, r * w * (1 - f) ** 0.9 + 0.2]; });
    };
    strip(p, tail(0.82, 0.9), R[2]);
    strip(p, tail(0.56, 0.72), R[3]);
    strip(p, tail(0.28, 0.56), R[4]);
  } else {
    thread(0, r * 0.17, 0.1, 0.6 + flick, R[4]);
    thread(0, r * 0.09, 0.1, 0.42, WHITE);
  }
  thread(-r * 0.86, 1.2, 0.16 + flick, 0.8, R[4]);
  thread(r * 0.86, 1.2, 0.24 - flick, 0.95, R[4]);
  if (type === 'water' || type === 'poison' || type === 'ice' || type === 'psychic') for (let i = 2; i < n; i++) p.ball(pts[i][0] + (rnd(i + f0) - 0.5) * r * 1.9, pts[i][1] + (rnd(i * 7 + f0) - 0.5) * r * 1.9, 1.7, 1.7, R[i % 2 ? 4 : 5]);
}

/** Liana que se desenrolla detrás de un latigazo, con hojitas. */
export function drawVine(g: G, pts: readonly (readonly [number, number])[], r: number, color: number) {
  const R = rampFor(color);
  const p = new GPen(g);
  const n = pts.length;
  if (n < 2) return;
  const line = (k: number, o = 0): Pt[] => pts.map(([x, y], i) => [x + o, y + o, r * k * (1 - (i / n) * 0.55)] as Pt);
  strip(p, line(0.52), R[1]);
  strip(p, line(0.4), R[2]);
  strip(p, line(0.2, -r * 0.14), R[4]);
  for (let i = 1; i < n - 1; i += 2) drawMotif(p, 'hojas', 'grass', pts[i][0], pts[i][1], r * 0.7, Math.atan2(pts[i - 1][1] - pts[i + 1][1], pts[i - 1][0] - pts[i + 1][0]) + (i % 4 === 1 ? 0.9 : -0.9), 0, i);
}

/** Cola de algo que cae en vertical: (x, y) es la cabeza y `len` el largo. */
export function drawFallTrail(g: G, x: number, y: number, len: number, color: number, t: number) {
  drawTrail(g, Array.from({ length: 10 }, (_, i) => [x + Math.sin(i * 1.1 + step(t) * 0.02) * i * 0.8, y - (len * i) / 9] as const), 17, color, t);
}

/** Órbita: aro a trozos en el suelo y una estela curva detrás de cada cosa que gira. */
export function drawOrbit(g: G, x: number, y: number, R0: number, orbs: readonly number[], turn: number, size: number, color: number, t: number) {
  const R = rampFor(color);
  const type = typeOfColor(color) ?? '';
  const p = new GPen(g);
  for (let i = 0; i < 6; i++) {
    const a = -turn * 0.35 + (i / 6) * TAU;
    arc(p, x, y, R0 * 1.1, R0 * 0.88, 1.6, R[i % 2 ? 3 : 4], a, a + 0.6, true);
  }
  // La cola no llega a lo que gira detrás: si no, se cierra en un aro y no se ven
  const reach = Math.min(1.17, ((TAU / Math.max(1, orbs.length)) * 0.72)) / 9;
  for (const o of orbs) {
    const a = o + turn;
    if (type === 'grass') {
      // Pétalos que siguen a cada uno
      for (let j = 1; j < 7; j++) {
        const b = a - j * 0.17;
        const w = R0 * (1 + (rnd(j * 3 + Math.round(o * 5)) - 0.5) * 0.24);
        drawMotif(p, j % 3 ? 'petalo' : 'hojas', type, x + Math.cos(b) * w, y + Math.sin(b) * w * 0.8, size * 0.42 * (1 - j / 9), b + 1.8 + j + t * 0.004, j + Math.floor(t / 90), j);
      }
      continue;
    }
    drawTrail(g, Array.from({ length: 10 }, (_, j) => [x + Math.cos(a - j * reach) * R0, y + Math.sin(a - j * reach) * R0 * 0.8] as const), size * 0.85, color, t);
  }
}

/* ───────────── Erupción y embestida ───────────── */

/** Grieta que corre por el suelo hasta `head` con la punta al rojo. `jit`: desvío lateral de cada tramo. */
export function drawFissure(g: G, x: number, y: number, dir: V, head: number, jit: readonly number[], color: number, a: number, t: number) {
  const R = rampFor(color);
  const pts: Pt[] = [];
  for (let d = 18, i = 0; d < head; d += 13, i++) {
    const o = (i % 2 ? 1 : -1) * Math.abs(jit[(i * 2) % jit.length]) * 1.3;
    pts.push([x + dir.x * d - dir.y * o, y + dir.y * d + dir.x * o, (4.6 + 3 * rnd(i)) * a]);
  }
  if (pts.length < 2) return;
  const p = new GPen(g);
  strip(p, slim(pts, 1.7), R[1]);
  strip(p, slim(pts, 1.15), R[0]);
  strip(p, slim(pts, 0.55 + 0.15 * Math.sin(t * 0.03)), R[3]);
  strip(p, slim(pts.slice(-6), 0.4), R[5]);
  const [hx, hy] = pts[pts.length - 1];
  if (a > 0.9) for (let i = 0; i < 4; i++) lick(p, hx + (i - 1.5) * 5, hy, -Math.PI / 2 + (i - 1.5) * 0.4, 18 + rnd(i + Math.floor(t / 60)) * 12, 4.5, R, t * 0.03 + i, 5);
}

/** Proa de una embestida: escudo que envuelve a quien se lanza, con la materia de su tipo hacia atrás. */
export function drawBow(g: G, x: number, y: number, ang: number, R0: number, color: number, t: number) {
  prow(new TPen(new GPen(g), x, y, ang), typeOfColor(color) ?? 'fire', R0, t);
}

/* ───────────── Tornado ───────────── */

/** Remolino centrado en (0, 0): tornado de viento, de fuego o de dragón, o torbellino de agua. */
export function drawTornado(g: G, R0: number, color: number, t: number) {
  twister(new GPen(g), typeOfColor(color) ?? 'flying', R0 * 0.78, step(t));
}

/** Golpe de energía grande (firma de los poderes más fuertes): destello, onda y pilar. */
export function heavyCastFx(sc: Phaser.Scene, x: number, y: number, color: number) {
  if (lowFx()) return;
  pixFlash(sc, x, y, 52, color, 240, 7);
  pixRing(sc, x, y + 14, 110, color, 420, 2.6, 0.55);
  lightPillar(sc, x, y + 16, 190, 22, color, 420, 3.5);
  sc.cameras.main.shake(110, 0.003);
}
