// Arte de los asaltos de los jefes (bossBlitz.ts): meteoros, muro con hueco, minas en cruz, rejilla de rayos, orbes que
// rebotan, niebla y embestida marcada. Solo dibujo: el daño lo pone GameScene.bossBlitz. Los avisos salen de warnArt.ts.
import Phaser from 'phaser';
import type { GridBeam, Pt as Spot, WallPlan } from '../../data/bossBlitz';
import type { Bounds } from '../../level/bounds';
import { arc, cloud, facets, GPen, glint, lump, type P2, type Pen, type Pt, rnd, strip, TAU } from './cel';
import { blaze } from './fieldArt';
import { drawTrail } from './flowFx';
import { drawMotif } from './motifArt';
import { rampFor, type Ramp, RAMPS, typeOfColor } from './pixelPalette';
import { animate, drawPixBeam, drawPixOrb, pixBlast } from './pixelFx';
import { chevron, DANGER, exclaim, lane, SAFE, zone } from './warnArt';

type G = Phaser.GameObjects.Graphics;
const WHITE = 0xffffff;

// --- Lluvia de meteoros ---

/** Diana en el suelo que se llena y la sombra del meteoro que crece; al final se ve caer la roca ardiendo. */
export function meteorWarn(sc: Phaser.Scene, x: number, y: number, R0: number, color: number, ms: number, depth = 2.6) {
  const type = typeOfColor(color);
  const R = rampFor(color);
  animate(sc, depth, ms, (g, k, t) => {
    const p = new GPen(g);
    zone(p, x, y, R0, k, t, 0.6);
    p.ball(x, y, R0 * (0.2 + 0.45 * k), R0 * (0.12 + 0.27 * k), 0x101020, 0.45);
  });
  // La roca, por encima de todo
  animate(sc, 12, ms, (g, k, t) => {
    if (k < 0.5) return;
    const f = (k - 0.5) / 0.5;
    const [rx, ry] = [x + 150 * (1 - f), y - 440 * (1 - f)];
    drawTrail(g, Array.from({ length: 11 }, (_, i) => [rx + i * 6.3, ry - i * 18.5] as const), 23, type === 'rock' || type === 'ground' ? 0xff6a20 : color, t);
    const p = new GPen(g);
    drawMotif(p, 'rocas', 'rock', rx, ry, 21, t * 0.012, 0, 2, type && type !== 'fire' ? [R[0], R[1], R[2], R[3], R[4], R[5]] : RAMPS.tierra);
    for (let i = 0; i < 3; i++) p.ball(rx + (rnd(i + 2) - 0.5) * 18, ry + (rnd(i * 5) - 0.3) * 18, 3, 3, DANGER[4]);
  }, 32);
}
export function meteorImpact(sc: Phaser.Scene, x: number, y: number, R0: number, color: number, depth = 12) {
  pixBlast(sc, x, y, R0, color, depth);
}

// --- Muro con hueco ---

/** Bloque del muro: sillar tallado con una runa encendida del color del tipo. */
const block = (p: Pen, x: number, y: number, w: number, h: number, R: Ramp, lit: boolean, seed: number) => {
  const S = RAMPS.piedra;
  const [a, b] = [w / 2, h / 2];
  const oct: P2[] = [[x - a + 4, y - b], [x + a - 4, y - b], [x + a, y - b + 4], [x + a, y + b - 4], [x + a - 4, y + b], [x - a + 4, y + b], [x - a, y + b - 4], [x - a, y - b + 4]];
  facets(p, oct, S, -0.55, -0.83, [x, y], 1, 4);
  strip(p, [[x - a + 5, y - b * 0.1, b * 0.62], [x + a - 5, y - b * 0.1, b * 0.62]], S[seed % 2 ? 3 : 2]);
  drawMotif(p, 'runa', '', x, y, Math.min(a, b) * 0.72, 0, lit ? 1 : 0, seed, R);
};

/** El muro (sillares con runas) a los dos lados del hueco, con el filo de energía que va delante y el hueco en verde. */
export function drawWallBar(g: G, b: Bounds, plan: WallPlan, pos: number, thick: number, color: number, t: number, a = 1) {
  const p = new GPen(g);
  const R = rampFor(color);
  const alongX = plan.axis === 'x';
  const [lo, hi] = alongX ? [b.y0, b.y1] : [b.x0, b.x1];
  const at = (u: number, v: number): P2 => (alongX ? [pos + v, u] : [u, pos + v]);
  const f = Math.floor(t / 90);
  for (const [u0, u1] of [[lo, plan.gapStart], [plan.gapEnd, hi]]) {
    const len = u1 - u0;
    if (len < 6) continue;
    // Energía que lo empuja, por detrás
    const line = (v: number, w: number): Pt[] => [[...at(u0, v), w], [...at(u1, v), w]];
    if (a > 0.6) {
      strip(p, line(-plan.dir * thick * 0.62, thick * 0.2), R[1]);
      strip(p, line(-plan.dir * thick * 0.55, thick * 0.12), R[3]);
    }
    const n = Math.max(1, Math.round(len / (thick * 1.05)));
    for (let i = 0; i < n; i++) {
      const [x, y] = at(u0 + ((i + 0.5) / n) * len, 0);
      const [w, h] = alongX ? [thick, len / n - 1.5] : [len / n - 1.5, thick];
      block(p, x, y, w, h, R, (i + f) % 3 === 0, i);
    }
    if (a > 0.6) for (let i = 0; i < len / 22; i++) { const u = u0 + rnd(i * 3 + f) * len; const [x, y] = at(u, -plan.dir * (thick * 0.6 + rnd(i + f) * 16)); p.ball(x, y, 2.4, 2.4, R[i % 2 ? 4 : 3]); }
  }
  for (const u of [plan.gapStart, plan.gapEnd]) {
    const l: Pt[] = [[...at(u, -thick * 0.75), 3.4], [...at(u, thick * 0.75), 3.4]];
    strip(p, l.map(([x, y, h]) => [x, y, h * 1.7] as Pt), SAFE[0]);
    strip(p, l, f % 2 ? WHITE : SAFE[4]);
  }
}
/** Aviso: el muro asoma por el borde de salida y el carril del hueco se marca con flechas verdes en su dirección. */
export function wallWarn(sc: Phaser.Scene, b: Bounds, plan: WallPlan, thick: number, color: number, ms: number, depth = 4) {
  animate(sc, depth, ms, (g, k, t) => {
    const x = plan.axis === 'x';
    const start = x ? (plan.dir === 1 ? b.x0 : b.x1) : plan.dir === 1 ? b.y0 : b.y1;
    // Tiembla y asoma un poco más según se acerca el momento
    const jolt = k > 0.6 ? (Math.floor(t / 50) % 2 ? 2 : -2) : 0;
    drawWallBar(g, b, plan, start + plan.dir * thick * (0.12 + 0.38 * k) + jolt, thick, color, t, 0.5);
    const p = new GPen(g);
    const ang = x ? (plan.dir === 1 ? 0 : Math.PI) : plan.dir === 1 ? Math.PI / 2 : -Math.PI / 2;
    const mid = (plan.gapStart + plan.gapEnd) / 2;
    const len = x ? b.x1 - b.x0 : b.y1 - b.y0;
    for (let s = 0; s < 6; s++) {
      const q = start + plan.dir * ((s / 6 + t / 900) % 1) * len;
      chevron(p, x ? q : mid, x ? mid : q, ang, 14, SAFE, s % 2 ? WHITE : SAFE[4]);
    }
  });
}

// --- Minas en cruz ---

/** La mina (bola con pinchos que parpadea más deprisa al final) y los carriles que va a barrer. */
export function mineWarn(sc: Phaser.Scene, m: Spot, arms: [number, number][], width: number, color: number, ms: number, depth = 2.6) {
  const R = rampFor(color);
  animate(sc, depth, ms, (g, k, t) => {
    const p = new GPen(g);
    for (const [a, l] of arms) lane(p, m.x, m.y, m.x + Math.cos(a) * l, m.y + Math.sin(a) * l, width, k, t);
    const hot = Math.floor(t / (k > 0.7 ? 60 : 170)) % 2 === 0;
    const r = 15 * (1 + (hot ? 0.1 : 0));
    p.ball(m.x, m.y + 9, r * 1.2, r * 0.5, 0x101020, 0.45);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU + 0.2;
      p.tri(m.x + Math.cos(a) * r * 1.6, m.y + Math.sin(a) * r * 1.6, m.x + Math.cos(a + 0.35) * r * 0.85, m.y + Math.sin(a + 0.35) * r * 0.85, m.x + Math.cos(a - 0.35) * r * 0.85, m.y + Math.sin(a - 0.35) * r * 0.85, RAMPS.acero[i > 1 && i < 6 ? 2 : 4]);
    }
    lump(p, m.x, m.y, r, RAMPS.acero, -0.55, -0.83, 1);
    p.ball(m.x, m.y, r * 0.48, r * 0.48, RAMPS.acero[0]);
    p.ball(m.x, m.y, r * 0.36, r * 0.36, hot ? DANGER[3] : R[2]);
    if (hot) p.ball(m.x - 1, m.y - 1, r * 0.17, r * 0.17, WHITE);
  });
}
export function drawCrossBlast(g: G, m: Spot, arms: [number, number][], width: number, color: number, t: number) {
  for (const [a, l] of arms) drawPixBeam(g, m.x, m.y, m.x + Math.cos(a) * l, m.y + Math.sin(a) * l, width, color, t);
}

// --- Rejilla de rayos ---

export function gridWarn(sc: Phaser.Scene, b: Bounds, beams: GridBeam[], width: number, color: number, ms: number, depth = 2.6) {
  animate(sc, depth, ms, (g, k, t) => {
    const p = new GPen(g);
    for (const bm of beams) {
      const [x1, y1, x2, y2] = bm.axis === 'x' ? [bm.at, b.y0, bm.at, b.y1] : [b.x0, bm.at, b.x1, bm.at];
      lane(p, x1, y1, x2, y2, width, k, t, false);
    }
    // Emisores en las dos paredes
    for (const bm of beams) for (const [ex, ey] of bm.axis === 'x' ? [[bm.at, b.y0], [bm.at, b.y1]] : [[b.x0, bm.at], [b.x1, bm.at]]) drawPixOrb(g, ex, ey, 7 + 6 * k, color, t);
  });
}
export function drawGridBeam(g: G, b: Bounds, bm: GridBeam, width: number, color: number, t: number) {
  if (bm.axis === 'x') drawPixBeam(g, bm.at, b.y0, bm.at, b.y1, width, color, t);
  else drawPixBeam(g, b.x0, bm.at, b.x1, bm.at, width, color, t);
}

// --- Orbes que rebotan ---

export function bounceWarn(sc: Phaser.Scene, at: () => Spot, angles: number[], color: number, ms: number, depth = 4) {
  const R = rampFor(color);
  animate(sc, depth, ms, (g, k, t) => {
    const q = at();
    const p = new GPen(g);
    for (const a of angles) for (let s = 0; s < 4; s++) {
      const d = 50 + ((s * 40 + t * 0.18) % 160);
      chevron(p, q.x + Math.cos(a) * d, q.y + Math.sin(a) * d, a, 7 + 5 * k, R, s % 2 ? WHITE : R[4]);
    }
    drawPixOrb(g, q.x, q.y, 10 + 14 * k, color, t);
  });
}
export const drawBounceOrb = (g: G, x: number, y: number, r: number, color: number, t: number) => drawPixOrb(g, x, y, r, color, t);

// --- Niebla persistente ---

export function miasmaWarn(sc: Phaser.Scene, x: number, y: number, R0: number, color: number, ms: number, depth = 2.6) {
  animate(sc, depth, ms, (g, k, t) => {
    const p = new GPen(g);
    zone(p, x, y, R0, k, t);
    for (let s = 0; s < 7; s++) {
      const c = t * 0.0009 + s * 0.31;
      const h = c % 1;
      drawMotif(p, 'burbujas', 'poison', x + (rnd(s + Math.floor(c) * 7) - 0.5) * R0 * 1.3, y + R0 * 0.5 - h * R0 * 0.9, (4 + rnd(s) * 5) * (1 - h * 0.4), 0, Math.floor(t / 90) + s, s, rampFor(color));
    }
    exclaim(p, x, y, Math.min(20, R0 * 0.26), t);
  });
}
/** Nube de niebla que bulle despacio; `a`: cuánto hay (para que aparezca y se vaya). */
export function drawMiasma(g: G, x: number, y: number, R0: number, color: number, t: number, a: number) {
  if (a < 0.03) return;
  const R = rampFor(color);
  const p = new GPen(g);
  const type = typeOfColor(color);
  p.ball(x, y, R0 * a, R0 * 0.86 * a, R[2], 0.34);
  if (type === 'fire') {
    // Suelo en llamas
    const spots = Array.from({ length: 13 }, (_, i) => { const b = i * 2.4; const d = R0 * 0.82 * Math.sqrt((i + 0.5) / 13); return { x: x + Math.cos(b) * d, y: y + Math.sin(b) * d * 0.86, i }; }).sort((u, v) => u.y - v.y);
    for (const s of spots) blaze(p, s.x, s.y + 6, 34 * a, 9 * a + 1, R, t, s.i);
    return;
  }
  const puffs = Array.from({ length: 15 }, (_, i) => {
    const b = i * 2.4 + t * 0.00055 * (i % 2 ? 1 : -1);
    const d = R0 * 0.7 * Math.sqrt((i + 0.4) / 15);
    return { x: x + Math.cos(b) * d, y: y + Math.sin(b) * d * 0.84, r: R0 * (0.23 + 0.05 * Math.sin(t * 0.0032 + i * 1.7)) * a, h: 0.42 + 0.3 * Math.sin(t * 0.002 + i * 2.1) };
  });
  // Humo a jirones: se ve el suelo entre las nubes
  for (const q of puffs) p.ball(q.x, q.y, q.r * 1.25, q.r * 1.1, R[3], 0.34);
  cloud(p, puffs.filter((_, i) => i % 3 !== 1).map((q) => ({ ...q, r: q.r * 0.74 })), R, -0.3, -0.5);
  for (let i = 0; i < 6; i++) {
    const c = t * 0.0006 + i * 0.37;
    const h = c % 1;
    if (type === 'poison' || !type) drawMotif(p, 'burbujas', 'poison', x + (rnd(i + Math.floor(c) * 5) - 0.5) * R0 * 1.4, y + R0 * 0.4 - h * R0 * 0.9, 5.5 * a, 0, i, i, R);
    else glint(p, x + (rnd(i + Math.floor(c) * 5) - 0.5) * R0 * 1.4, y + (rnd(i * 3 + Math.floor(c)) - 0.5) * R0, 7 * a * Math.sin(h * Math.PI), R[5]);
  }
}

// --- Embestida marcada ---

export function dashWarn(sc: Phaser.Scene, a: Spot, c: Spot, width: number, _color: number, ms: number, depth = 2.6) {
  animate(sc, depth, ms, (g, k, t) => {
    const p = new GPen(g);
    lane(p, a.x, a.y, c.x, c.y, width, k, t);
    arc(p, c.x, c.y, width * 0.5, width * 0.5, 2.4, DANGER[4]);
  });
}
