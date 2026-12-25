// Arte de las fases del reto final (finalePhases.ts): Cruz del juicio (franjas marcadas en el suelo que estallan en
// columnas de luz), Nova desesperada (ondas con el hueco seguro marcado), el jefe agotado (ventana de castigo) y el
// estallido del cambio de fase. Con pocos efectos, versión simple. Solo dibujo: el daño lo pone GameScene.
import Phaser from 'phaser';
import { FONT, lowFx } from '../theme';
import { evolveBurst, phaseShock, starBurst } from './combatFx';
import { darkOf, lightOf } from './tint';
import { JUDGMENT_BAND, type JudgmentPlan } from '../../data/finalePhases';
import { arc, GPen, glint, type P2, poly, type Pt, rnd, slim, strip, TAU, TPen } from './cel';
import { spikes } from './burstArt';
import { drawMotif } from './motifArt';
import { rampFor, RAMPS } from './pixelPalette';
import { animate, drawPixOrb, pixDebris, pixRing, pixSpokes } from './pixelFx';
import { chevron, lane, SAFE } from './warnArt';

const WHITE = 0xffffff;
const { Cubic } = Phaser.Math.Easing;

type Rect = { x: number; y: number; w: number; h: number };
/** Rectángulos de las franjas en coordenadas de mundo. */
export function judgmentRects(x0: number, y0: number, w: number, h: number, plan: JudgmentPlan): Rect[] {
  return [
    ...plan.cols.map((c) => ({ x: x0 + c * JUDGMENT_BAND, y: y0, w: JUDGMENT_BAND, h })),
    ...plan.rows.map((r) => ({ x: x0, y: y0 + r * JUDGMENT_BAND, w, h: JUDGMENT_BAND })),
  ];
}

/** Los dos extremos de la línea central de una franja y su ancho. */
const spine = (r: Rect): [number, number, number, number, number] => (r.h > r.w ? [r.x + r.w / 2, r.y, r.x + r.w / 2, r.y + r.h, r.w] : [r.x, r.y + r.h / 2, r.x + r.w, r.y + r.h / 2, r.h]);

/**
 * Aviso de la Cruz del juicio: las franjas se marcan, se llenan durante `ms` y sus runas se encienden. Devuelve el
 * objeto para destruirlo (lo destruye solo al acabar).
 */
export function judgmentWarn(sc: Phaser.Scene, rects: Rect[], color: number, ms: number, depth = 2.6) {
  const R = rampFor(color);
  return animate(sc, depth, ms, (g, k, t) => {
    const p = new GPen(g);
    for (const r of rects) {
      const [x1, y1, x2, y2, w] = spine(r);
      lane(p, x1, y1, x2, y2, w, k, t, false);
    }
    if (lowFx()) return;
    // Runas a lo largo del centro, que se encienden una tras otra
    for (const r of rects) {
      const [x1, y1, x2, y2, w] = spine(r);
      const n = Math.max(1, Math.round(Math.hypot(x2 - x1, y2 - y1) / (w * 1.5)));
      for (let i = 0; i < n; i++) {
        const f = (i + 0.5) / n;
        const on = k * 1.25 > f;
        drawMotif(p, 'runa', '', x1 + (x2 - x1) * f, y1 + (y2 - y1) * f, w * (on ? 0.27 + 0.03 * Math.sin(t * 0.016 + i) : 0.2), 0, on ? Math.floor(t / 110) + i : 0, i, on ? R : RAMPS.humo);
      }
    }
  });
}

/** Estallido de la Cruz del juicio: columnas de luz del ancho exacto de cada franja, con llamas en los cantos. */
export function judgmentStrike(sc: Phaser.Scene, rects: Rect[], color: number, depth = 12) {
  const R = rampFor(color);
  animate(sc, depth, 440, (g, k, t) => {
    const p = new GPen(g);
    // Golpe blanco, luz a todo lo ancho y se cierra sobre su eje
    const s = k < 0.3 ? 1 : 1 - Cubic.In((k - 0.3) / 0.7);
    const lines = rects.map((r) => { const [x1, y1, x2, y2, w] = spine(r); return { x1, y1, x2, y2, w: w * s, a: Math.atan2(y2 - y1, x2 - x1), l: Math.hypot(x2 - x1, y2 - y1) }; });
    for (const [q, c] of [[0.5, R[2]], [0.43, R[3]], [0.34, R[4]], [0.24, R[5]], [k < 0.14 ? 0.5 : 0.15, WHITE]] as const) for (const l of lines) strip(p, [[l.x1, l.y1, l.w * q], [l.x2, l.y2, l.w * q]], c);
    for (const l of lines) {
      const q = new TPen(p, l.x1, l.y1, l.a);
      for (let h = 0; h < 2; h++) strip(q, Array.from({ length: Math.ceil(l.l / 10) + 1 }, (_, i) => [Math.min(l.l, i * 10), Math.sin(i * 0.36 - t * 0.03 + h * Math.PI) * l.w * 0.34, 2.4 * s + 0.2] as Pt), h ? WHITE : R[1]);
      if (!lowFx()) for (let i = 0; i < l.l / 46; i++) { const d = rnd(i * 3 + Math.floor(t / 60)) * l.l; glint(q, d, (rnd(i * 5 + Math.floor(t / 60)) - 0.5) * l.w, 13 * s, WHITE); }
    }
  });
  if (lowFx()) return;
  for (const r of rects) {
    const [x1, y1, x2, y2] = spine(r);
    const n = Math.max(2, Math.round(Math.hypot(x2 - x1, y2 - y1) / 160));
    for (let i = 0; i < n; i++) pixDebris(sc, x1 + ((x2 - x1) * (i + 0.5)) / n, y1 + ((y2 - y1) * (i + 0.5)) / n, color, 5, 0.8, depth + 1);
  }
}

/**
 * Onda de la Nova desesperada (un fotograma): frente macizo del color del jefe con púas de luz y, en el hueco, los dos
 * extremos marcados en verde (por ahí se pasa).
 */
export function drawNovaWave(g: Phaser.GameObjects.Graphics, cx: number, cy: number, r: number, gapAt: number, gap: number, color: number, t: number) {
  const R = rampFor(color);
  const p = new GPen(g);
  const from = gapAt + gap / 2;
  const to = from + TAU - gap;
  arc(p, cx, cy, r - 16, r - 16, 15, R[1], from, to);
  arc(p, cx, cy, r - 9, r - 9, 12, R[2], from, to);
  arc(p, cx, cy, r, r, 8, R[3], from, to);
  const n = Math.max(12, Math.round(((to - from) * r) / 26));
  for (let i = 0; i < n; i++) {
    const a = from + ((i + ((t * 0.0024) % 1)) / n) * (to - from);
    const l = 17 + 11 * Math.sin(i * 2.7 + t * 0.014);
    const q = new TPen(p, cx, cy, a);
    q.tri(r + l, 0, r - 3, -6.5, r - 3, 6.5, R[2]);
    q.tri(r + l * 0.72, 0, r - 3, -4, r - 3, 4, R[5]);
  }
  arc(p, cx, cy, r + 1, r + 1, 5.4, R[4], from, to);
  arc(p, cx, cy, r + 2, r + 2, 2.4, WHITE, from, to);
  for (const a of [gapAt - gap / 2, gapAt + gap / 2]) {
    const l: Pt[] = [[cx + Math.cos(a) * (r - 24), cy + Math.sin(a) * (r - 24), 3.6], [cx + Math.cos(a) * (r + 20), cy + Math.sin(a) * (r + 20), 3.6]];
    strip(p, slim(l, 1.7), SAFE[0]);
    strip(p, l, Math.floor(t / 90) % 2 ? WHITE : SAFE[4]);
  }
}

/**
 * Aviso de la Nova: el jefe concentra energía (aro que se cierra) y una cuña verde con flechas señala por dónde pasará el
 * hueco de la primera onda y hacia dónde girará. Devuelve el objeto (se destruye solo).
 */
export function novaWarn(sc: Phaser.Scene, x: number, y: number, gapAt: number, dir: 1 | -1, color: number, ms: number, depth = 4) {
  const R = rampFor(color);
  return animate(sc, depth, ms, (g, k, t) => {
    const p = new GPen(g);
    // Cuña segura en el suelo
    const w: P2[] = [-0.34, -0.17, 0, 0.17, 0.34].map((o) => [x + Math.cos(gapAt + o) * 205, y + Math.sin(gapAt + o) * 205]);
    poly(p, [[x + Math.cos(gapAt) * 40, y + Math.sin(gapAt) * 40], ...w], SAFE[3], 0.34, x + Math.cos(gapAt) * 130, y + Math.sin(gapAt) * 130);
    for (let i = 0; i < 4; i++) { const d = 62 + ((i * 38 + t * 0.12) % 152); chevron(p, x + Math.cos(gapAt) * d, y + Math.sin(gapAt) * d, gapAt, 9 + d * 0.035, SAFE, i % 2 ? WHITE : SAFE[4]); }
    // Hacia dónde girará
    arc(p, x, y, 190, 190, 4, SAFE[0], gapAt, gapAt + dir * 0.86);
    arc(p, x, y, 190, 190, 2.2, SAFE[4], gapAt, gapAt + dir * 0.86);
    const e = gapAt + dir * 0.9;
    chevron(p, x + Math.cos(e) * 190, y + Math.sin(e) * 190, e + (dir * Math.PI) / 2, 13, SAFE, WHITE);
    // Energía que se cierra sobre el jefe
    const r = 150 - 110 * Cubic.In(k);
    for (let i = 0; i < 10; i++) {
      const a = t * 0.004 + (i / 10) * TAU;
      arc(p, x, y, r, r, 4.4, R[1], a, a + 0.42);
      arc(p, x, y, r, r, 2.6, k > 0.7 && Math.floor(t / 80) % 2 ? WHITE : R[4], a, a + 0.4);
      strip(p, [[x + Math.cos(a) * (r + 26), y + Math.sin(a) * (r + 26), 0.3], [x + Math.cos(a) * r, y + Math.sin(a) * r, 2.6]], R[5]);
    }
    drawPixOrb(g, x, y, 8 + 18 * k, color, t);
    if (k > 0.75) spikes(new TPen(p, x, y), (k - 0.75) * 190, 10, Math.floor(t / 50), WHITE, 0.4);
  });
}

/**
 * Jefe agotado (ventana de castigo): estrellas girando sobre su cabeza, gotas de sudor y un «¡Agotado!» que
 * late. Sigue al jefe y se quita sola a los `ms` (o si el jefe desaparece).
 */
export function exhaustedFx(sc: Phaser.Scene, s: Phaser.GameObjects.Sprite, ms: number, depth = 14) {
  const label = sc.add.text(s.x, s.y - s.displayHeight * 0.75, '¡Agotado!', { fontFamily: FONT, fontSize: '20px', fontStyle: 'bold', color: '#fff6a8' })
    .setOrigin(0.5).setStroke('#18202c', 6).setDepth(depth + 1);
  if (lowFx()) {
    sc.time.delayedCall(ms, () => label.destroy());
    return;
  }
  sc.tweens.add({ targets: label, scale: 1.15, yoyo: true, repeat: -1, duration: 260 });
  animate(sc, depth, ms, (g, _k, t) => {
    if (!s.active) return;
    const p = new GPen(g);
    const [hx, hy] = [s.x, s.y - s.displayHeight * 0.5];
    label.setPosition(hx, hy - 34);
    const rw = Math.max(26, s.displayWidth * 0.32);
    // Estrellas y espirales de mareo, en órbita sobre la cabeza
    for (let i = 0; i < 5; i++) {
      const a = t * 0.006 + (i / 5) * TAU;
      drawMotif(p, i % 2 ? 'espiral' : 'estrellas', '', hx + Math.cos(a) * rw, hy + Math.sin(a) * rw * 0.32, 7 + 2 * Math.sin(a), 0, Math.floor(t / 90) + i, i, i % 2 ? RAMPS.crema : RAMPS.voltio);
    }
    for (let i = 0; i < 2; i++) {
      const ph = (t * 0.0015 + i * 0.5) % 1;
      if (ph < 0.85) drawMotif(p, 'gotas', 'water', hx + (i ? 1 : -1) * s.displayWidth * 0.38, hy + ph * 38, 4.6 * (1 - ph * 0.5), Math.PI / 2, 0, i);
    }
  });
  sc.time.delayedCall(ms, () => {
    sc.tweens.killTweensOf(label);
    label.destroy();
  });
}

/**
 * Cambio de fase del jefe final: estallido de evolución, onda de su color, rayos que salen y un número romano grande
 * con la fase que aparece y se va. Con pocos efectos, solo la onda.
 */
export function finaleShiftFx(sc: Phaser.Scene, x: number, y: number, feetY: number, color: number, phase: number, depth = 14) {
  phaseShock(sc, x, feetY, color, 1.4);
  if (lowFx()) return;
  evolveBurst(sc, x, y, feetY);
  pixRing(sc, x, feetY, 320, color, 600, 7);
  pixSpokes(sc, x, y, 40, 260, 12, color, 420, depth, Math.random());
  starBurst(sc, x, y - 30, lightOf(color), 8, 1.3, depth + 1);
  const roman = ['I', 'II', 'III', 'IV'][phase - 1] ?? '';
  const t = sc.add.text(x, y - 10, roman, { fontFamily: FONT, fontSize: '72px', fontStyle: 'bold', color: '#ffffff' })
    .setOrigin(0.5).setStroke('#' + darkOf(color).toString(16).padStart(6, '0'), 10).setDepth(depth + 2).setScale(0.3).setAlpha(0);
  sc.tweens.add({ targets: t, scale: 1, alpha: 1, duration: 200, ease: 'Back.easeOut' });
  sc.tweens.add({ targets: t, alpha: 0, y: y - 60, delay: 650, duration: 350, onComplete: () => t.destroy() });
}
