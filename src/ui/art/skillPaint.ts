// Icono de cada poder en pixel art (32 × 32): el ataque de verdad en miniatura, con el mismo pincel y la misma paleta que
// en la partida, sobre un fondo tramado con la luz de su tipo y un marco de metal. Sin símbolos.
import Phaser from 'phaser';
import type { Look, Motif } from '../../data/moveSignatures';
import type { PatternKind } from '../../data/movePatterns';
import { beam, jet } from './beamArt';
import { spikes } from './burstArt';
import { arc, bolt, boltLine, cloud, glint, lump, type Pen, type Pt, RasterPen, rnd, slim, strip, TAU, TPen } from './cel';
import { column, mine, spire, twister, wall } from './fieldArt';
import { drawMotif } from './motifArt';
import { dustRamp, RAMPS, type Ramp, TYPE_RAMP } from './pixelPalette';
import { mixColor } from './tint';
import { projMode } from './typeFx';

/** Lado del dibujo, en píxeles, y por cuánto se agranda la textura para que no baile al escalarla. */
const N = 32;
const K = 4;
const WHITE = 0xffffff;
const UP = -Math.PI / 4;
/** Luz de arriba a la izquierda vista desde un dibujo girado `a`. */
const lit = (a: number): [number, number] => [-0.55 * Math.cos(a) - 0.83 * Math.sin(a), 0.55 * Math.sin(a) - 0.83 * Math.cos(a)];

export interface SkillArt { type: string; type2?: string; kind: PatternKind; motif: Motif; look?: Look; n: number; row?: boolean }

/** Proyectil con su cola, volando hacia `a`. */
function comet(p: Pen, o: SkillArt, R: Ramp, x: number, y: number, r: number, a: number, seed: number, long = 2.9) {
  const [c, s] = [Math.cos(a), Math.sin(a)];
  if (o.type === 'electric') bolt(p, boltLine(x, y, x - c * r * long * 1.25, y - s * r * long * 1.25, r * 0.55, seed, r * 0.24, 0.2), R);
  else if (o.type === 'ground' || o.type === 'rock') cloud(p, Array.from({ length: 6 }, (_, i) => { const l = r * long * ((i + 1) / 6.4); return { x: x - c * l + (rnd(seed + i) - 0.5) * r * 0.5, y: y - s * l + (rnd(seed + i * 3) - 0.5) * r * 0.5, r: r * 0.52 * (1 - i / 7.5), h: 0.75 - i * 0.08 }; }), [R[0], R[1], R[2], R[3], R[4], R[5]], -0.4, -0.7);
  else {
    const tail = (k: number, l: number): Pt[] => [[x, y, r * k], [x - c * r * long * l * 0.45, y - s * r * long * l * 0.45, r * k * 0.62], [x - c * r * long * l, y - s * r * long * l, 0.1]];
    strip(p, tail(0.8, 1), R[1]);
    strip(p, tail(0.56, 0.86), R[2]);
    strip(p, tail(0.32, 0.7), R[4]);
  }
  drawMotif(p, o.look, o.type, x, y, r, projMode(o.type, o.look) === 'aim' ? a : 0, 0, seed, R);
}

/** Golpes cuerpo a cuerpo: la marca que dejan, en grande. Devuelve si el motivo tenía dibujo propio. */
function melee(p: Pen, o: SkillArt, R: Ramp, seed: number): boolean {
  const cut = (x1: number, y1: number, x2: number, y2: number, bend: number, w: number) => {
    const l = Math.hypot(x2 - x1, y2 - y1) || 1;
    const [nx, ny] = [-(y2 - y1) / l, (x2 - x1) / l];
    const line = (k: number, off: number): Pt[] => Array.from({ length: 11 }, (_, i) => { const u = i / 10; const b = 4 * u * (1 - u); return [x1 + (x2 - x1) * u + nx * (bend + off) * b, y1 + (y2 - y1) * u + ny * (bend + off) * b, w * k * b ** 0.8 + 0.05] as Pt; });
    strip(p, line(1, 0), R[1]);
    strip(p, line(0.78, w * 0.12), R[3]);
    strip(p, line(0.5, w * 0.3), R[5]);
    strip(p, line(0.26, w * 0.46), WHITE);
  };
  switch (o.look ?? o.motif) {
    case 'zarpas': for (let i = 0; i < 3; i++) cut(12.5 + i * 7, 3.5 + i * 1.2, 3.5 + i * 7.4, 26.5 + i * 1.2, -4, 3); return true;
    case 'luna': cut(25, 3, 8, 28.5, -12, 5.4); cut(29, 9, 18, 29.5, -6, 1.8); return true;
    case 'colmillos':
      for (const [y, s] of [[4, 1], [28, -1]] as const) for (const [x, h] of [[7, 11.5], [13, 7], [19, 7], [25, 11.5]] as const) {
        const f: Pt[] = [[x, y - s * 1.5, 2.9], [x + (16 - x) * 0.05, y + s * h * 0.45, 2.1], [x + (16 - x) * 0.14, y + s * h, 0.1]];
        strip(p, slim(f, 1.3), R[1]);
        strip(p, f, RAMPS.crema[2]);
        strip(p, slim(f, 0.72, -0.5), RAMPS.crema[3]);
        strip(p, slim(f, 0.32, -1), WHITE);
      }
      glint(p, 16, 16, 6.5, R[4], 0, 0.28);
      glint(p, 16, 16, 4.4, WHITE, 0, 0.28);
      return true;
    case 'puno':
      spikes(p, 15, 10, seed, R[2], 0.62);
      spikes(p, 12.6, 10, seed, R[4], 0.62);
      drawMotif(p, 'puno', o.type, 16.5, 16, 8.6, 0, 0, seed, R);
      return true;
    default: return false;
  }
}

/** La escena de cada forma de ataque, en un cuadro de 32 × 32. */
function scene(p: Pen, o: SkillArt, R: Ramp, seed: number) {
  const { type, kind, look, n } = o;
  const zap = type === 'electric';
  const [ux, uy] = lit(UP);
  const spin = (a: number) => (projMode(type, look) === 'aim' ? a : 0);
  const solid = type === 'ground' || type === 'rock' || type === 'ice' || type === 'steel';
  switch (kind) {
    case 'shot': {
      if (melee(p, o, R, seed)) return;
      if (look === 'triada') for (const [t, a, r] of [['fire', -1.36, 5.2], ['ice', -0.2, 5.2], ['electric', -0.785, 5.8]] as const) comet(p, { ...o, type: t, look: undefined }, TYPE_RAMP[t], 4.5 + Math.cos(a) * 21.5, 27.5 + Math.sin(a) * 21.5, r, a, seed, 2.2);
      else if (n >= 3 && o.row) for (const [x, y, r] of [[11, 11.5, 4.7], [19.5, 24, 4.7], [22.5, 9.5, 6]] as const) comet(p, o, R, x, y, r, UP, seed + x, 2);
      else if (n >= 3) for (const [a, r] of [[-1.38, 4.9], [-0.19, 4.9], [-0.785, 6.4]] as const) comet(p, o, R, 4.5 + Math.cos(a) * 21.5, 27.5 + Math.sin(a) * 21.5, r, a, seed + a * 9, 2.3);
      else if (n === 2) for (const [x, y] of [[14, 9.5], [23, 20.5]] as const) comet(p, o, R, x, y, 6.2, UP, seed + x, 2);
      else comet(p, o, R, 19.3, 12.7, 8.6, UP, seed, 2.4);
      return;
    }
    case 'beam':
      beam(new TPen(p, 6, 26, UP, 0.42), type, 88, 13, 300, ux, uy, R);
      spikes(new TPen(p, 6.5, 25.5), 7.6, 8, seed, R[4], 0.55);
      p.ball(6.5, 25.5, 3.8, 3.8, WHITE);
      return;
    case 'stream': jet(new TPen(p, 3, 29, UP, 0.42), type, 82, 4, 28, 300, ux, uy, R); return;
    case 'nova':
      for (const [q, c] of [[2.3, R[1]], [1.5, R[3]], [0.6, WHITE]] as const) arc(p, 16, 16, 9.4, 9.4, q, c);
      for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + 0.2; if (zap) bolt(p, boltLine(16, 16, 16 + Math.cos(a) * 15.5, 16 + Math.sin(a) * 15.5, 2.4, seed + i, 0.9, 0.3), R); else drawMotif(p, look, type, 16 + Math.cos(a) * 11.2, 16 + Math.sin(a) * 11.2, 3.7, spin(a), i, seed + i, R); }
      spikes(new TPen(p, 16, 16), 7, 8, seed, R[4], 0.5);
      spikes(new TPen(p, 16, 16), 4.8, 8, seed, WHITE, 0.55);
      return;
    case 'quake':
      if (solid) {
        for (const a of [2.75, 0.35, 1.2, 1.95]) strip(p, slim(boltLine(16, 24, 16 + Math.cos(a) * 14.5, 24 + Math.sin(a) * 6.5, 1.4, seed + a, 1.2, 0.2), 1), R[0]);
        arc(p, 16, 23.5, 13.5, 6, 1.7, R[1]);
        arc(p, 16, 23.5, 13.5, 6, 0.8, R[4]);
        for (const [x, y, h, w, l] of [[8.5, 21, 9, 2.8, -2.6], [23.5, 21, 10, 2.8, 2.6], [11.8, 24, 13.5, 3.4, -1.4], [20.8, 24.5, 13, 3.4, 1.6], [16, 25.5, 19.5, 4.4, 0]] as const) spire(p, x, y, h, w, R, l);
        cloud(p, [5, 9, 23, 27, 16].map((x, i) => ({ x, y: 26 + (i % 2), r: 2.2 + (i % 3) * 0.5, h: 0.8 })), dustRamp(R), -0.4, -0.7);
      } else {
        for (const [r, w] of [[14.4, 1.5], [10, 1.4], [5.6, 1.2]] as const) { arc(p, 16, 21, r, r * 0.55, w * 1.7, R[1]); arc(p, 16, 21, r, r * 0.55, w, R[3]); arc(p, 16, 20.6, r, r * 0.55, w * 0.35, WHITE); }
        drawMotif(p, look, type, 16, 12, 7.4, spin(-Math.PI / 2), 0, seed, R);
      }
      return;
    case 'rain':
      if (zap) {
        cloud(p, Array.from({ length: 8 }, (_, i) => ({ x: 3 + i * 3.8, y: 5.4 + rnd(seed + i) * 2.4, r: 4.2, h: 0.55 + rnd(i) * 0.3 })), RAMPS.humo, -0.4, -0.7);
        bolt(p, boltLine(17.5, 8, 14, 27, 3.4, seed + 2, 1.5, 0.8), R);
        bolt(p, boltLine(7, 9, 5.5, 21, 2, seed + 5, 0.7, 0.3), R);
        bolt(p, boltLine(26, 9, 27, 22, 2, seed + 9, 0.7, 0.3), R);
        spikes(new TPen(p, 14, 27.5), 5.6, 9, seed, R[4], 0.5, 0.7);
        spikes(new TPen(p, 14, 27.5), 3.8, 9, seed, WHITE, 0.5, 0.7);
        return;
      }
      for (const [x, y, r] of [[25, 11, 3.7], [7.5, 13.5, 3.9]] as const) comet(p, o, R, x, y, r, 1.95, seed + x, 3);
      p.ball(15, 27, 9, 2.7, R[1]);
      p.ball(15, 26.8, 6.4, 1.7, R[4]);
      comet(p, o, R, 15.2, 20.4, 6.6, 1.95, seed, 2.9);
      return;
    case 'lob': {
      p.ball(24.5, 26.6, 6.6, 2.7, R[1]);
      arc(p, 24.5, 26.4, 5.6, 2.1, 0.9, R[4]);
      for (let i = 0; i < 7; i++) { const u = i / 7; const r = 0.6 + u * 0.8; p.ball(3.5 + u * 13, 27 - Math.sin(u * 1.25) * 18.5, r, r, i % 2 ? R[5] : R[4]); }
      drawMotif(p, look, type, 18.4, 13.2, 9, spin(0.5), 0, seed, R);
      return;
    }
    case 'orbit':
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * TAU + 0.45;
        const tail = (k: number, l: number): Pt[] => Array.from({ length: 8 }, (_, j) => { const b = a - (j / 7) * l; return [16 + Math.cos(b) * 10.8, 16 + Math.sin(b) * 10.8, k * (1 - j / 7) + 0.05]; });
        strip(p, tail(3, 1.75), R[2]);
        strip(p, tail(1.5, 1.5), R[4]);
      }
      for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + 0.45; drawMotif(p, look, type, 16 + Math.cos(a) * 10.2, 16 + Math.sin(a) * 10.2, 5.2, spin(a + Math.PI / 2), i, seed + i, R); }
      lump(p, 16, 16, 3.6, R, -0.55, -0.83, 2);
      p.ball(15.2, 15, 1.3, 1.2, WHITE);
      return;
    case 'vortex': twister(new TPen(p, 16, type === 'water' ? 17 : 28.5, 0, 0.5), type, type === 'water' ? 27 : 25, 500); return;
    case 'wall':
      if (type === 'water' || type === 'fire' || type === 'dragon') return wall(new TPen(p, 16, 19, 0, 0.5), type, [-27, 4], [27, 4], 0, 1, 300);
      if (solid && type !== 'ice') {
        cloud(p, [[5, 27, 3.4], [12, 28, 4], [20, 28.4, 3.6], [27, 27, 3.4], [16, 22, 3]].map(([x, y, r]) => ({ x, y, r, h: 0.75 })), dustRamp(R), -0.4, -0.7);
        for (const [x, y, r] of [[24, 9, 4.6], [10, 9.5, 5.4], [21, 19.5, 7], [7.5, 21.5, 4.8]] as const) drawMotif(p, look, type, x, y, r, x, 0, seed + x, R);
        return;
      }
      // Ráfagas que se enroscan en la punta y llevan consigo lo de su tipo
      for (const [k, c] of [[1.95, R[1]], [1.15, R[3]], [0.5, WHITE]] as const) for (const [y, l, r, w] of [[10.5, 17, 3.6, 1.7], [18, 21.5, 4.4, 2], [25.5, 13, 3.4, 1.6]] as const) {
        const pts: Pt[] = Array.from({ length: 8 }, (_, i) => [2 + (l * i) / 7, y + Math.sin(i * 0.95) * 0.7, w * k * (0.25 + 0.75 * (i / 7))]);
        for (let j = 1; j <= 10; j++) { const b = Math.PI / 2 - (j / 10) * 4.6; const q = r * (1 - j * 0.045); pts.push([2 + l + Math.cos(b) * q, y - r + Math.sin(b) * q, w * k * (1 - (j / 10) * 0.75)]); }
        strip(p, pts, c);
      }
      for (const [x, y, r] of [[26, 24.5, 4.2], [7.5, 5.5, 3.4], [27, 5.5, 3.2]] as const) drawMotif(p, look, type, x, y, r, spin(-0.3), 0, seed + x, R);
      return;
    case 'chain': {
      const at = [[5.5, 7], [20, 9.5], [9.5, 20], [24.5, 24.5]] as const;
      for (let i = 1; i < at.length; i++) {
        const [[x1, y1], [x2, y2]] = [at[i - 1], at[i]];
        if (zap) bolt(p, boltLine(x1, y1, x2, y2, 2.8, seed + i, 1.3, 0.9), R);
        else for (const [w, c] of [[2.1, R[1]], [1.3, R[3]], [0.5, WHITE]] as const) strip(p, Array.from({ length: 9 }, (_, j) => { const u = j / 8; const b = Math.sin(u * Math.PI) * (i % 2 ? -3 : 3); return [x1 + (x2 - x1) * u, y1 + (y2 - y1) * u + b, w] as Pt; }), c);
      }
      at.forEach(([x, y], i) => {
        const r = i === 3 ? 5.6 : 3.4;
        if (zap) { spikes(new TPen(p, x, y), r * 1.2, 7, seed + i, R[4], 0.5); p.ball(x, y, r * 0.55, r * 0.55, WHITE); }
        else drawMotif(p, look, type, x, y, r, spin(UP), i, seed + i, R);
      });
      return;
    }
    case 'eruption':
      if (zap) {
        for (const [x, w] of [[6, 0.8], [26, 0.9], [16, 1.7]] as const) { bolt(p, boltLine(x + 2, -1, x, 26, 2.6, seed + x, w, 0.9), R); spikes(new TPen(p, x, 26.5), 3 + w * 2, 8, seed, R[4], 0.5, 0.7); spikes(new TPen(p, x, 26.5), 2 + w, 8, seed, WHITE, 0.5, 0.7); }
        return;
      }
      for (const [x, y, h] of [[7, 24, 0.62], [25, 24.5, 0.7], [16, 27.5, 1]] as const) column(new TPen(p, x, y, 0, 0.27), type, 78 * h + 6, 40 * (0.55 + h * 0.45), 0.4, 260 + x * 9, seed + x);
      return;
    case 'mine': mine(new TPen(p, 16, 19.5, 0, 0.55), type, 25, 230); return;
    case 'dash': {
      // Quien embiste, con la onda abierta por delante y la estela detrás
      const q = new TPen(p, 18.6, 14.4, -0.42);
      for (const [k, c] of [[1, R[1]], [0.68, R[2]], [0.36, R[4]]] as const) for (const [y, l, w] of [[0, 21, 5.4], [-7.4, 15, 2], [7.4, 16, 2]] as const) strip(q, [[3, y * 0.8, w * k], [-l * 0.45, y, w * k * 0.72], [-l, y, 0.1]], c);
      const bow = (w: number, x: number): Pt[] => Array.from({ length: 13 }, (_, i) => { const b = ((i - 6) / 6) * 1.45; return [Math.cos(b) * 10.6 - 1.4 + x, Math.sin(b) * 10.6, w * Math.cos(b * 1.05) ** 0.8 + 0.05]; });
      for (const [w, x, c] of [[3.2, 0, R[1]], [2.3, 0.3, R[3]], [1.3, 0.8, R[5]], [0.6, 1.2, WHITE]] as const) strip(q, bow(w, x), c);
      drawMotif(p, look, type, 18.2, 14.6, 6.4, spin(-0.42), 0, seed, R);
    }
  }
}

/** Dos cometas de los dos tipos de una fusión, persiguiéndose alrededor de un destello. */
function duel(p: Pen, o: SkillArt, seed: number) {
  for (const [s, t] of [[0, o.type], [Math.PI, o.type2!]] as const) {
    const R = TYPE_RAMP[t] ?? RAMPS.crema;
    const head = s + 0.35;
    const tail = (k: number, l: number): Pt[] => Array.from({ length: 12 }, (_, i) => { const b = head - (i / 11) * l; return [16 + Math.cos(b) * 8.8, 16 + Math.sin(b) * 8.8, k * (1 - i / 11) ** 0.8 + 0.05]; });
    strip(p, tail(4.4, 2.5), R[1]);
    strip(p, tail(3.1, 2.25), R[2]);
    strip(p, tail(2, 1.9), R[3]);
    strip(p, tail(0.9, 1.5), R[5]);
  }
  for (const [s, t] of [[0, o.type], [Math.PI, o.type2!]] as const) {
    const a = s + 0.35;
    drawMotif(p, undefined, t, 16 + Math.cos(a) * 8.8, 16 + Math.sin(a) * 8.8, 6.2, projMode(t) === 'aim' ? a + Math.PI / 2 : 0, 0, seed, TYPE_RAMP[t]);
  }
  glint(p, 16, 16, 5.5, WHITE, 0, 0.26);
}

/** Trama de 4 × 4 para pasar de un tono a otro sin degradado. */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
/** Lo que se comen las esquinas redondeadas, fila a fila. */
const CUT = [4, 2, 1, 1];
const inside = (x: number, y: number, m = 0) => {
  const [a, b] = [Math.min(x, N - 1 - x) - m, Math.min(y, N - 1 - y) - m];
  return a >= 0 && b >= 0 && a >= (CUT[b] ?? 0);
};

/** Icono ilustrado de un poder. En las fusiones, dos cometas de sus dos tipos que se persiguen. */
export function skillIcon(sc: Phaser.Scene, a: SkillArt): string {
  const R = TYPE_RAMP[a.type] ?? RAMPS.crema;
  const seed = [...`${a.kind}${a.motif}`].reduce((s, ch) => (s * 31 + ch.charCodeAt(0)) % 997, 7);
  // La roca, sobre tierra: gris con gris no se ve
  return framed(sc, `skill-${a.type}-${a.type2 ?? ''}-${a.kind}-${a.motif}-${a.look ?? ''}-${a.n}`, (p) => (a.type2 ? duel(p, a, seed) : scene(p, a, R, seed)), R, a.type2 ? TYPE_RAMP[a.type2] ?? RAMPS.crema : undefined, a.type === 'rock' && !a.type2 ? RAMPS.tierra : R);
}

/** Bomba con la mecha encendida, delante de su propia llamarada. */
function bombScene(p: Pen, R: Ramp) {
  spikes(new TPen(p, 14.5, 19), 17, 11, 5, R[1], 0.6);
  spikes(new TPen(p, 14.5, 19), 14.4, 11, 5, R[2], 0.6);
  lump(p, 14, 19.4, 9, [0x14121f, 0x272538, 0x3f3f58, 0x66698a, 0x9aa0bd, 0xdfe5f2], -0.55, -0.83, 1);
  p.ball(10, 14.8, 2, 1.5, WHITE);
  strip(p, [[18.6, 13.2, 3.4], [21, 10.8, 3.2]], 0x272538);
  strip(p, [[18.8, 12.8, 2], [21, 10.6, 1.9]], 0x66698a);
  strip(p, [[21, 10.4, 1.1], [23.4, 7.2, 1.1], [25.6, 7.2, 0.9]], RAMPS.tierra[4]);
  spikes(new TPen(p, 26, 7), 5, 8, 3, R[4], 0.45);
  spikes(new TPen(p, 26, 7), 3, 8, 3, WHITE, 0.5);
}

/** Refuerzo: galones que suben, cada uno más vivo, sobre el aro de la torre. */
function boostScene(p: Pen, R: Ramp) {
  for (const [w, c] of [[2, R[1]], [1.1, R[3]], [0.4, WHITE]] as const) arc(p, 16, 25.4, 11, 3.6, w, c);
  for (const [y, k, a] of [[23.5, 0.72, 2], [16.4, 0.86, 3], [8.6, 1, 4]] as const) {
    const v = (w: number, up: number): Pt[] => [[16 - 9.4 * k, y + 5.4 * k - up, w * 0.7], [16, y - 3.4 * k - up, w], [16 + 9.4 * k, y + 5.4 * k - up, w * 0.7]];
    strip(p, v(3.1, 0), R[1]);
    strip(p, v(2.1, 0.5), R[a]);
    strip(p, v(0.8, 1.2), a === 4 ? WHITE : R[a + 1]);
  }
  for (const [x, y, r] of [[4.5, 11, 1.1], [27.6, 13.4, 1.3], [5.4, 19, 0.8], [26.6, 5, 0.9]] as const) glint(p, x, y, r * 3, R[5], 0, 0.3);
}

/** Habilidades de la Defensa de torres, con el mismo marco y el mismo pincel que los poderes. */
export function towerSkillIcon(sc: Phaser.Scene, id: 'rayo' | 'ventisca' | 'bomba' | 'refuerzo'): string {
  const key = `skill-td-${id}`;
  if (id === 'rayo') return framed(sc, key, (p) => scene(p, { type: 'electric', kind: 'rain', motif: 'chispas', n: 1 }, TYPE_RAMP.electric, 5), TYPE_RAMP.electric);
  if (id === 'ventisca') return framed(sc, key, (p) => scene(p, { type: 'ice', kind: 'quake', motif: 'rombo', n: 1 }, TYPE_RAMP.ice, 5), TYPE_RAMP.ice);
  if (id === 'bomba') return framed(sc, key, (p) => bombScene(p, TYPE_RAMP.fire), TYPE_RAMP.fire);
  return framed(sc, key, (p) => boostScene(p, TYPE_RAMP.grass), TYPE_RAMP.grass);
}

/** Pone un dibujo de 32 × 32 en su cuadro: fondo tramado con la luz de `G`, contorno y marco de metal de `R` (abajo, `second`). */
function framed(sc: Phaser.Scene, key: string, paint: (p: Pen) => void, R: Ramp, second?: Ramp, G = R): string {
  if (sc.textures.exists(key)) return key;
  const B = second ?? R;
  const art = new RasterPen(N, N);
  paint(art);
  const full = (x: number, y: number) => x >= 0 && y >= 0 && x < N && y < N && art.px[(y * N + x) * 4 + 3] > 127;
  // Fondo: luz del tipo que se apaga hacia fuera, tramada, con un halo pegado al dibujo
  const out = new RasterPen(N, N);
  const H = second ?? G;
  const tones = [mixColor(G[1], G[2], 0.25), mixColor(G[1], G[0], 0.42), mixColor(G[0], H[0], 0.5), mixColor(H[0], 0x05040c, 0.62)];
  const near = (x: number, y: number, r: number) => { for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (i * i + j * j <= r * r + 1 && full(x + i, y + j)) return true; return false; };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    if (!inside(x, y)) continue;
    let v = Math.hypot(x - 17, y - 13) / 6.4 - 0.1 + (BAYER[(y % 4) * 4 + (x % 4)] / 16 - 0.5) * 0.9;
    if (near(x, y, 2)) v -= 0.8;
    out.put(x, y, tones[Math.max(0, Math.min(3, Math.floor(v)))]);
  }
  // Contorno oscuro y dibujo encima
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (inside(x, y) && !full(x, y) && (full(x - 1, y) || full(x + 1, y) || full(x, y - 1) || full(x, y + 1))) out.put(x, y, mixColor(R[0], 0x07060f, 0.45));
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (full(x, y) && inside(x, y)) { const i = (y * N + x) * 4; out.put(x, y, (art.px[i] << 16) | (art.px[i + 1] << 8) | art.px[i + 2]); }
  // Marco de metal: canto oscuro, luz arriba a la izquierda y sombra abajo a la derecha
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    if (!inside(x, y) || inside(x, y, 2)) continue;
    const far = x + y > N - 1;
    if (!inside(x, y, 1)) out.put(x, y, 0x0b0818);
    else out.put(x, y, far ? (x + y > N * 1.55 ? B[1] : B[2]) : x + y < N * 0.42 ? WHITE : x + y < N * 0.75 ? R[5] : R[4]);
  }
  return bake(sc, key, out);
}

/** Pasa un dibujo de 32 × 32 a textura, agrandado para que no baile al escalarlo. */
function bake(sc: Phaser.Scene, key: string, out: RasterPen): string {
  const t = sc.textures.createCanvas(key, N * K, N * K);
  if (!t) return key;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = (y * N + x) * 4;
    if (!out.px[i + 3]) continue;
    t.context.fillStyle = `rgb(${out.px[i]},${out.px[i + 1]},${out.px[i + 2]})`;
    t.context.fillRect(x * K, y * K, K, K);
  }
  t.refresh();
  t.setFilter(Phaser.Textures.FilterMode.LINEAR);
  shrinkWell(sc, t);
  return key;
}

/** Materia grabada en la medalla de cada gimnasio: tipo y dibujo. */
const MEDAL_ART: Readonly<Record<string, readonly [string, Look]>> = {
  bosque: ['grass', 'hojas'], cueva: ['rock', 'rocas'], mar: ['water', 'gotas'], volcan: ['fire', 'llamas'], torre: ['ghost', 'espectros'],
  ciudad: ['electric', 'chispas'], nieve: ['ice', 'copos'], pantano: ['poison', 'burbujas'], cumbre: ['flying', 'plumas'],
};
/** Medalla de gimnasio: disco de oro con canto y, dentro, la materia de su tipo. Sin ganar, de hierro y solo su silueta. */
export function medalIcon(sc: Phaser.Scene, id: string, got: boolean): string {
  const key = `medal-${id}-${got ? 1 : 0}`;
  if (sc.textures.exists(key)) return key;
  const [type, look] = MEDAL_ART[id] ?? ['normal', 'estrellas'];
  const R: Ramp = got ? TYPE_RAMP[type] : RAMPS.humo;
  const M: Ramp = got ? RAMPS.voltio : RAMPS.humo;
  const art = new RasterPen(N, N);
  drawMotif(art, look, type, 16, 16, look === 'gotas' || look === 'llamas' ? 7.4 : 8, projMode(type, look) === 'aim' ? UP : 0, 0, 3);
  const full = (x: number, y: number) => x >= 0 && y >= 0 && x < N && y < N && art.px[(y * N + x) * 4 + 3] > 127;
  const out = new RasterPen(N, N);
  const c = (N - 1) / 2;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const [dx, dy] = [x - c, y - c];
    const d = Math.hypot(dx, dy);
    if (d > 15.6) continue;
    const l = (-0.55 * dx - 0.83 * dy) / (d || 1);
    const i = (y * N + x) * 4;
    if (d > 14.6) out.put(x, y, 0x0b0818);
    else if (d > 11.6) out.put(x, y, l > 0.72 ? (got ? WHITE : M[4]) : l > 0.25 ? M[4] : l > -0.35 ? M[3] : M[2]);
    else if (d > 10.7) out.put(x, y, l > 0 ? M[1] : M[4]);
    else if (full(x, y)) out.put(x, y, got ? (art.px[i] << 16) | (art.px[i + 1] << 8) | art.px[i + 2] : R[1]);
    else if (full(x - 1, y) || full(x + 1, y) || full(x, y - 1) || full(x, y + 1)) out.put(x, y, mixColor(R[0], 0x07060f, 0.45));
    else out.put(x, y, l * d * 0.16 + (BAYER[(y % 4) * 4 + (x % 4)] / 16 - 0.5) * 1.1 > 0.1 ? mixColor(R[1], R[2], got ? 0.35 : 0.75) : mixColor(R[1], R[0], got ? 0.3 : 0));
  }
  return bake(sc, key, out);
}

/** Que al encogerlo (HUD, menús) se promedien los píxeles en vez de saltarse unos sí y otros no. */
function shrinkWell(sc: Phaser.Scene, t: Phaser.Textures.CanvasTexture) {
  const tex = (t.source[0].glTexture as unknown as { webGLTexture?: WebGLTexture } | null)?.webGLTexture;
  if (sc.sys.renderer.type !== Phaser.WEBGL || !tex) return;
  const { gl } = sc.sys.renderer as Phaser.Renderer.WebGL.WebGLRenderer;
  const was = gl.getParameter(gl.TEXTURE_BINDING_2D) as WebGLTexture | null;
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.bindTexture(gl.TEXTURE_2D, was);
}
