// Arte del parry y de la esquiva: escudo del tipo del jugador mientras la ventana del parry está abierta, estallido al
// acertar (más grande si es perfecto), marca de aviso sobre lo que va a golpear y estela de la esquiva. Solo dibujo
// (coordenadas del mundo); con lowFx() todo sale en versión simple.
import Phaser from 'phaser';
import { lowFx } from '../theme';
import { embers, shock, spikes } from './burstArt';
import { arc, cloud, GPen, glint, type P2, poly, type Pt, rnd, strip, TAU, TPen } from './cel';
import { rampFor } from './pixelPalette';
import { animate, pixSpeedLines } from './pixelFx';
import { onStage, stageGraphics } from './pixelStage';
import { lightOf } from './tint';

const INK = 0x18202c;
const WHITE = 0xffffff;
const { Back, Cubic } = Phaser.Math.Easing;

/** Hexágono achatado de radio `r` alrededor de (x, y). */
const hex = (x: number, y: number, r: number): P2[] => Array.from({ length: 6 }, (_, i) => [x + Math.cos((i / 6) * TAU + Math.PI / 6) * r, y + Math.sin((i / 6) * TAU + Math.PI / 6) * r * 0.92]);

/**
 * Escudo mientras la ventana del parry está abierta: hexágono de energía del color del tipo alrededor del jugador, con un
 * brillo que lo recorre; se apaga al final de la ventana. Sigue al jugador. Devuelve el dibujo (para quitarlo).
 */
export function parryShield(scene: Phaser.Scene, follow: Phaser.GameObjects.Sprite, color: number, ms: number, depth = 9): Phaser.GameObjects.Graphics {
  const g = stageGraphics(scene, depth);
  const R = rampFor(color);
  const t0 = scene.time.now;
  const draw = () => {
    if (!g.active) return ev.remove();
    const el = scene.time.now - t0;
    const k = Math.min(1, el / ms);
    if (k >= 1 || !follow.active) {
      ev.remove();
      g.destroy();
      return;
    }
    const p = new GPen(g.clear());
    const { x, y } = follow;
    const r = 47 * (k < 0.18 ? Back.Out(k / 0.18) : 1);
    const v = hex(x, y, r);
    const w = 1 - Math.max(0, k - 0.72) / 0.28;
    poly(p, v, R[3], 0.3, x, y);
    const ring = (h: number): Pt[] => [...v, v[0], v[1]].map(([a, b]) => [a, b, h] as Pt);
    strip(p, ring(4.6 * w + 0.4), R[1]);
    strip(p, ring(3 * w + 0.3), R[3]);
    strip(p, ring(1.4 * w + 0.2), R[5]);
    if (lowFx()) return;
    // Brillo que da la vuelta y vértices encendidos
    const u = (el / 260) % 6;
    for (const o of [0, 3]) { const i = Math.floor(u + o) % 6; const f = u % 1; const [a, b] = [v[i], v[(i + 1) % 6]]; p.ball(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, 5 * w, 5 * w, WHITE); }
    for (const [a, b] of v) { p.ball(a, b, 4.4 * w, 4.4 * w, R[2]); p.ball(a, b, 2.6 * w, 2.6 * w, R[5]); }
    // Reflejo que barre el cristal
    const s = ((el / ms) * 2.2) % 1;
    const bx = x - r + s * r * 2;
    const half = Math.sqrt(Math.max(0, r * r - (bx - x) ** 2)) * 0.8;
    if (half > 6) strip(p, [[bx + half * 0.3, y - half, 1.5], [bx - half * 0.3, y + half, 1.5]], WHITE);
  };
  const ev = scene.time.addEvent({ delay: 32, loop: true, callback: draw });
  draw();
  return g;
}

/**
 * Parry acertado: destello, escudo que se rompe en trozos y onda del color del tipo. Perfecto: onda doble, más chispas y
 * una estrella que gira.
 */
export function parryBurst(scene: Phaser.Scene, x: number, y: number, color: number, perfect: boolean, depth = 12) {
  const R = rampFor(color);
  const S = perfect ? 96 : 66;
  const seed = Math.floor(Math.random() * 60);
  const simple = lowFx();
  animate(scene, depth, perfect ? 560 : 430, (g, k) => {
    const p = new TPen(new GPen(g), x, y);
    shock(p, k, S, R, 0.8, perfect ? 1.5 : 1.1);
    if (perfect && k > 0.12) shock(p, (k - 0.12) / 0.88, S * 0.66, R, 0.8, 1);
    if (simple) return;
    // Trozos del escudo que salen dando vueltas
    const n = perfect ? 12 : 7;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + rnd(seed + i) * 0.4;
      const d = S * (0.35 + 0.85 * Cubic.Out(k)) * (0.75 + rnd(seed + i * 3) * 0.4);
      const s = (perfect ? 12 : 9) * (1 - k);
      if (s < 1.4) continue;
      const q = new TPen(p, Math.cos(a) * d, Math.sin(a) * d * 0.8, a + k * 6 * (i % 2 ? 1 : -1), s);
      q.tri(1, 0, -0.7, -0.75, -0.5, 0.8, R[1]);
      q.tri(0.8, 0, -0.55, -0.55, -0.4, 0.6, i % 2 ? R[4] : R[3]);
      q.tri(0.8, 0, -0.55, -0.55, 0, 0, WHITE);
    }
    embers(p, k, S * 0.9, R, seed, perfect ? 14 : 8, 0.4);
    const f = Math.max(0, 1 - k * 2.2);
    if (f > 0) {
      spikes(p, S * 0.62 * f, 8, seed, R[4], 0.4);
      p.ball(0, 0, S * 0.3 * f, S * 0.3 * f, WHITE);
      glint(p, 0, 0, S * (perfect ? 1.15 : 0.85) * f, WHITE, perfect ? k * 1.4 : 0, 0.12);
    }
  }, 40);
}

/**
 * Marca de aviso sobre algo que te va a golpear: rombo con «!». `now`: ya está en la ventana del parry (blanco, más
 * grande y late); si no, amarillo («prepárate»). Se dibuja en un Graphics que se limpia cada fotograma.
 */
export function threatMark(g: Phaser.GameObjects.Graphics, x: number, y: number, now: boolean, t: number) {
  const u = now && Math.floor(t / 90) % 2 === 0 ? 4 : 3;
  const p = new TPen(new GPen(g), Math.round(x), Math.round(y), 0, u);
  const box = (r: number, c: number) => poly(p, [[0, -r], [r, 0], [0, r], [-r, 0]], c);
  box(3.9, INK);
  box(3, now ? WHITE : 0xffc83c);
  strip(p, [[0, -1.7, 0.55], [0, 0.35, 0.42]], INK);
  p.ball(0, 1.35, 0.55, 0.55, INK);
}

/** Polvo al empezar la esquiva, hacia atrás (dx, dy). */
export function dashPuff(scene: Phaser.Scene, x: number, y: number, dx: number, dy: number, color: number, depth = 6) {
  const R = rampFor(color);
  const seed = Math.random() * 50;
  const n = lowFx() ? 3 : 7;
  animate(scene, depth, 320, (g, k) => {
    const a0 = Math.atan2(dy, dx);
    cloud(new GPen(g), Array.from({ length: n }, (_, i) => {
      const a = a0 + (i - (n - 1) / 2) * 0.36;
      const d = (34 + rnd(seed + i) * 30) * Cubic.Out(k);
      return { x: x + Math.cos(a) * d, y: y + 18 + Math.sin(a) * d * 0.6 - k * 6, r: (7 + rnd(seed + i * 3) * 5) * (1 - k ** 1.6), h: 0.95 - k * 0.7 };
    }), [R[1], R[3], R[4], R[5], WHITE, WHITE], -0.3, -0.6);
  });
}

/** Imagen del jugador que se queda atrás y se apaga (estela de la esquiva), teñida de su color. */
export function dashTrail(scene: Phaser.Scene, s: Phaser.GameObjects.Sprite, color: number, depth = 4) {
  const ghost = scene.add.image(s.x, s.y, s.texture.key, s.frame.name).setScale(s.scaleX, s.scaleY).setFlipX(s.flipX).setOrigin(s.originX, s.originY);
  ghost.setDepth(depth).setTintFill(lightOf(color)).setAlpha(0.55);
  scene.tweens.add({ targets: ghost, alpha: 0, duration: lowFx() ? 140 : 220, onComplete: () => ghost.destroy() });
}

/** Arranque de la esquiva: rayas de velocidad a los lados del cuerpo, hacia atrás, y un frente de aire delante. */
export function dashBurst(scene: Phaser.Scene, x: number, y: number, dx: number, dy: number, color: number, depth = 6) {
  pixSpeedLines(scene, x, y + 8, dx, dy, color, depth);
  if (lowFx()) return;
  const R = rampFor(color);
  animate(scene, depth, 220, (g, k) => {
    const p = new TPen(new GPen(g), x + dx * (14 + 40 * k), y + 8 + dy * (14 + 40 * k), Math.atan2(dy, dx));
    const w = 6 * (1 - k);
    for (const [q, c] of [[1.5, R[2]], [1, R[4]], [0.45, WHITE]] as const) arc(p, -14, 0, 26 + 16 * k, 30 + 16 * k, w * q, c, -1.1, 1.1, true);
  }, 32);
}

/** Chispas que salen hacia atrás mientras dura la esquiva. */
export function dashSparks(scene: Phaser.Scene, x: number, y: number, dx: number, dy: number, color: number, depth = 5) {
  const R = rampFor(color);
  for (let i = 0; i < 2; i++) {
    const a = Math.atan2(dy, dx) + (Math.random() - 0.5) * 1.1;
    const v = 22 + Math.random() * 26;
    const s = onStage(scene.add.ellipse(x + Phaser.Math.Between(-10, 10), y + Phaser.Math.Between(-4, 20), 7, 7, i ? R[4] : WHITE).setDepth(depth));
    scene.tweens.add({ targets: s, x: s.x + Math.cos(a) * v, y: s.y + Math.sin(a) * v, scale: 0.25, duration: 240, onComplete: () => s.destroy() });
  }
}
