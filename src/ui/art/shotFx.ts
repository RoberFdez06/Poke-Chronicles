// Ataque cargado: la bola de energía de su tipo que crece delante del jugador mientras carga y, al soltarla, la proa, la
// cola de cometa y, si es de fuego, las llamas que deja ardiendo un momento por donde pasa.
import Phaser from 'phaser';
import { lowFx } from '../theme';
import { arc, glint, GPen, strip, TAU, TPen } from './cel';
import { blaze, prow } from './fieldArt';
import { drawTrail } from './flowFx';
import { drawMotif } from './motifArt';
import { rampFor, RAMPS, typeOfColor } from './pixelPalette';
import { animate, drawPixOrb, FRAME, pixMuzzle, pixRing } from './pixelFx';
import { stageGraphics } from './pixelStage';

const WHITE = 0xffffff;
const glows = new WeakMap<Phaser.Scene, Phaser.GameObjects.Graphics>();

/**
 * Brillo de carga; se llama cada fotograma con el mayor progreso (0-1). La bola crece delante del jugador (hacia
 * `ang`), la materia de su tipo cae hacia ella y un aro marca cuánto falta; completa, late y suelta destellos. Con pocos
 * efectos, solo la bola.
 */
export function chargeGlow(scene: Phaser.Scene, x: number, y: number, ang: number, progress: number, color: number, depth = 6) {
  let g = glows.get(scene);
  if (!g?.scene) {
    if (progress <= 0) return;
    g = stageGraphics(scene, depth);
    glows.set(scene, g);
  }
  g.clear();
  if (progress <= 0) return;
  const t = Math.floor(scene.time.now / FRAME) * FRAME;
  const R = rampFor(color);
  const type = typeOfColor(color) ?? 'normal';
  const full = progress >= 1;
  const r = (6 + progress * 11) * (full ? 1 + 0.1 * Math.sin(t * 0.03) : 1);
  const [ox, oy] = [x + Math.cos(ang) * 32, y + Math.sin(ang) * 32 - 4];
  if (lowFx()) return drawPixOrb(g, ox, oy, r, color, 0);
  const p = new TPen(new GPen(g), ox, oy);
  // Lo de su tipo cae en espiral hacia la bola: cada vez más y más deprisa
  const n = 5 + Math.round(progress * 7);
  for (let i = 0; i < n; i++) {
    const u = (t * (0.0014 + progress * 0.001) + i * 0.173) % 1;
    const at = (q: number) => { const d = (1 - q) * (74 - progress * 8) + r * 0.6; const b = i * 2.4 + q * 2.2; return [Math.cos(b) * d, Math.sin(b) * d * 0.85] as const; };
    const [px, py] = at(u);
    strip(p, [[...at(Math.max(0, u - 0.16)), 0.2], [px, py, 2.2 * u + 0.6]], R[4]);
    if (i % 2) drawMotif(p, undefined, type, px, py, 6.5 * (0.35 + 0.65 * Math.sin(u * Math.PI)), i * 2.4 + u * 2.2 + Math.PI, Math.floor(t / FRAME) + i, i, R);
  }
  // Aro de progreso
  const rr = r + 14;
  arc(p, 0, 0, rr, rr, 3.4, R[0]);
  arc(p, 0, 0, rr, rr, 2, full ? WHITE : R[4], -Math.PI / 2, -Math.PI / 2 + TAU * Math.min(1, progress));
  drawPixOrb(g, ox, oy, r, color, t);
  if (full) {
    glint(p, 0, 0, r * 2.5, WHITE, t * 0.004, 0.09);
    glint(p, 0, 0, r * 1.7, R[5], t * 0.004 + Math.PI / 4, 0.1);
  }
}

/** Llama que se queda ardiendo en el suelo y se consume (unos 760 ms). */
function flamePatch(scene: Phaser.Scene, x: number, y: number, size: number, depth: number) {
  const seed = Math.random() * 40;
  animate(scene, depth, 760, (g, k, t) => {
    const p = new GPen(g);
    const s = size * (k < 0.15 ? 0.5 + k * 3.3 : 1 - ((k - 0.15) / 0.85) ** 1.7);
    p.ball(x, y, size * 0.9, size * 0.4, RAMPS.fuego[4], k < 0.6 ? 0.32 : 0.14);
    if (s < 3) return;
    for (const [dx, q] of [[-0.55, 0.7], [0.55, 0.75], [0, 1.15]] as const) blaze(p, x + dx * size * 0.8, y + (dx ? 0 : 3), s * 1.7 * q, s * 0.34, RAMPS.fuego, t, seed + dx * 5);
  });
}

/**
 * Aspecto del disparo cargado: fogonazo y aro al salir y, mientras vuela, proa de energía delante, cola de cometa detrás
 * y dos motas que lo rodean. `fireTrail` (el fuego): deja llamas por donde pasa. Con pocos efectos, solo el fogonazo.
 */
export function chargedShotFx(scene: Phaser.Scene, shot: Phaser.Physics.Arcade.Sprite, color: number, fireTrail: boolean, depth = 4) {
  const ang0 = Math.atan2(shot.body?.velocity.y ?? 0, shot.body?.velocity.x ?? 1);
  pixMuzzle(scene, shot.x, shot.y, ang0, color, 1.8, depth + 2);
  if (lowFx()) return;
  pixRing(scene, shot.x, shot.y, 54, color, 320, depth + 1, 1);
  const g = stageGraphics(scene, depth - 0.1);
  const R = rampFor(color);
  const type = typeOfColor(color) ?? 'normal';
  const past: [number, number][] = [];
  let lastFlame = 0;
  const draw = () => {
    if (!shot.active) {
      scene.events.off(Phaser.Scenes.Events.UPDATE, draw);
      g.destroy();
      return;
    }
    const t = Math.floor(scene.time.now / FRAME) * FRAME;
    const v = shot.body?.velocity;
    const ang = v && (v.x || v.y) ? Math.atan2(v.y, v.x) : ang0;
    const r = Math.max(13, shot.displayWidth * 0.55);
    past.unshift([shot.x, shot.y]);
    if (past.length > 16) past.pop();
    g.clear();
    drawTrail(g, past, r * 0.62, color, t);
    const p = new TPen(new GPen(g), shot.x, shot.y, ang);
    prow(p, type, r * 1.12, t);
    for (let k = 0; k < 2; k++) {
      const a = t * 0.015 + k * Math.PI;
      drawMotif(p, undefined, type, Math.cos(a) * r * 1.1, Math.sin(a) * r * 1.5, 6, a + Math.PI / 2, Math.floor(t / FRAME) + k, k, R);
    }
    if (fireTrail && t - lastFlame > 90) {
      lastFlame = t;
      flamePatch(scene, shot.x - Math.cos(ang) * r, shot.y - Math.sin(ang) * r + r * 0.5, Math.max(15, r * 1.1), Math.max(1.7, depth - 1));
    }
  };
  scene.events.on(Phaser.Scenes.Events.UPDATE, draw);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => scene.events.off(Phaser.Scenes.Events.UPDATE, draw));
  draw();
}
