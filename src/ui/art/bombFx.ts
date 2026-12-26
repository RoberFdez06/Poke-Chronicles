// Bomba y explosión: la bomba es una bola de hierro con mecha viva que chisporrotea, se pone al rojo cada vez más
// deprisa y marca en el suelo lo que va a volar; la explosión, una bola de fuego en capas con onda, humo, escombros y
// una quemadura que se apaga despacio.
import Phaser from 'phaser';
import { lowFx } from '../theme';
import { arc, cloud, GPen, glint, lump, type Puff, rnd, strip, TAU } from './cel';
import { lightPillar, scorch } from './flowFx';
import { rampFor, type Ramp, RAMPS } from './pixelPalette';
import { animate, FRAME, pixBlast, pixDebris, pixFlash, pixRing } from './pixelFx';
import { stageGraphics } from './pixelStage';

const WHITE = 0xffffff;
const IRON: Ramp = [0x10121e, 0x262c44, 0x3a4262, 0x56608a, 0x8c98c0, 0xffffff];
const HOT: Ramp = [0x3a0a1e, 0x9c1c1e, 0xe0481a, 0xff8a24, 0xffc83c, 0xfff2a0];

/**
 * Bomba encendida que se queda a tus pies hasta que estalla (`fuseMs`). Devuelve el Graphics (se destruye al estallar,
 * llamando a `.destroy()`).
 */
export function bombFuse(scene: Phaser.Scene, x: number, y: number, fuseMs: number, radius: number, depth = 2.6): Phaser.GameObjects.Graphics {
  const g = stageGraphics(scene, depth);
  const t0 = scene.time.now;
  const low = lowFx();
  const tick = () => {
    if (!g.active) return;
    const p = new GPen(g.clear());
    const t = scene.time.now - t0;
    const k = Math.min(1, t / fuseMs);
    // Lo que va a volar: aro a trozos que se enciende según se acaba la mecha
    const n = 22;
    p.ball(x, y + 8, radius * k, radius * 0.6 * k, HOT[2], 0.18);
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (i / n) * TAU;
      const on = i / n < k;
      arc(p, x, y + 8, radius, radius * 0.6, 3.2, HOT[0], a, a + 0.2);
      arc(p, x, y + 8, radius, radius * 0.6, 1.8, on ? HOT[3] : HOT[1], a, a + 0.18);
    }
    // Al rojo cada vez más deprisa, hinchándose
    const hot = Math.floor(t / (420 - 330 * k)) % 2 === 1;
    const s = 1 + (hot ? 0.1 + 0.08 * k : 0) + (low ? 0 : 0.03 * Math.sin(t / 60));
    const r = 15 * s;
    p.ball(x, y + 13, r * 1.15, r * 0.42, 0x101020, 0.45);
    lump(p, x, y, r, hot ? HOT : IRON, -0.55, -0.83, 1);
    p.ball(x - r * 0.42, y - r * 0.48, r * 0.2, r * 0.15, WHITE);
    // Tapón y mecha que se consume
    const tx = x + r * 0.62;
    const ty = y - r * 0.86;
    strip(p, [[tx - 5, ty + 5, 5.4], [tx + 1, ty - 1, 5]], IRON[1]);
    strip(p, [[tx - 5, ty + 4, 3.8], [tx + 1, ty - 2, 3.4]], IRON[3]);
    const f = 1 - k * 0.75;
    const [ex, ey] = [tx + 14 * f, ty - 12 * f + 3 * Math.sin(t / 120)];
    strip(p, [[tx, ty, 2.4], [tx + 8 * f, ty - 9 * f, 2.4], [ex, ey, 2.2]], RAMPS.tierra[1]);
    strip(p, [[tx, ty, 1.2], [tx + 8 * f, ty - 9 * f, 1.2], [ex, ey, 1]], RAMPS.tierra[4]);
    const b = Math.floor(t / 60);
    glint(p, ex, ey, 9 + 5 * rnd(b), HOT[4], rnd(b) * 1.5, 0.26);
    glint(p, ex, ey, 5 + 3 * rnd(b), WHITE, rnd(b) * 1.5 + 0.7, 0.4);
    if (!low) for (let i = 0; i < 4; i++) {
      const c = t / 300 + i / 4;
      const h = c % 1;
      const a = -Math.PI / 2 + (rnd(Math.floor(c) * 5 + i) - 0.5) * 2.4;
      p.ball(ex + Math.cos(a) * h * 22, ey + Math.sin(a) * h * 22 + h * h * 14, 2.2 * (1 - h) + 0.6, 2.2 * (1 - h) + 0.6, h < 0.4 ? HOT[5] : HOT[3]);
    }
  };
  tick();
  const ev = scene.time.addEvent({ delay: low ? 110 : FRAME, loop: true, callback: tick });
  g.once(Phaser.GameObjects.Events.DESTROY, () => ev.remove());
  return g;
}

/** Explosión de una bomba. `color` es el del fuego (naranja la normal, otro para la bomba cebo). */
export function bombExplosion(scene: Phaser.Scene, x: number, y: number, radius: number, color = 0xff8a30, depth = 12) {
  pixBlast(scene, x, y, radius, color, depth);
  if (lowFx()) return void pixRing(scene, x, y, radius * 1.1, color, 300, depth);
  scorch(scene, x, y + 8, radius * 0.95, color, 3200);
  pixFlash(scene, x, y, radius * 0.95, color, 180, depth + 0.5);
  pixRing(scene, x, y, radius * 1.35, color, 340, depth - 0.5);
  lightPillar(scene, x, y + 10, radius * 1.6, radius * 0.24, color, 340, depth - 0.4);
  pixDebris(scene, x, y, 0xc8a060, 9, 1.3, depth + 1);
  pixDebris(scene, x, y, color, 9, 1.15, depth + 1);
  // Humo que se queda y sube
  const seed = Math.random() * 40;
  scene.time.delayedCall(260, () => animate(scene, depth - 1, 1000, (g, k) => {
    const puffs: Puff[] = Array.from({ length: 9 }, (_, i) => {
      const u = Math.max(0, Math.min(1, (k - rnd(seed + i) * 0.15) / 0.85));
      return { x: x + (rnd(seed + i * 3) - 0.5) * radius * (1.1 + u * 0.7), y: y + radius * (0.1 - rnd(seed + i * 11) * 0.55) - u * radius * (0.7 + rnd(seed + i * 5) * 0.8), r: radius * (0.2 + rnd(seed + i * 7) * 0.13) * Math.min(1, 0.4 + u * 4) * (1 - u ** 1.6), h: 0.65 - u * 0.5 };
    }).filter((q) => q.r > 1.5);
    cloud(new GPen(g), puffs, color === 0xff8a30 ? RAMPS.humo : [rampFor(color)[0], RAMPS.humo[1], RAMPS.humo[2], RAMPS.humo[3], RAMPS.humo[4], RAMPS.humo[5]], -0.35, -0.6);
  }));
}
