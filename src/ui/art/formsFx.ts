// Movimiento Z del jugador: el aspa de luz que se abre al soltarlo y la columna que cae sobre la sala. Solo dibujo: el
// daño lo pone la escena. Con pocos efectos queda un aro corto.
import Phaser from 'phaser';
import { lowFx } from '../theme';
import { shock, spikes } from './burstArt';
import { starBurst } from './combatFx';
import { GPen, strip, TAU, TPen } from './cel';
import { drawMotif } from './motifArt';
import { animate, FRAME, pixBlast, pixDebris, pixRing } from './pixelFx';
import { rampFor, typeOfColor } from './pixelPalette';
import { beacon } from './strokes';

const { Cubic } = Phaser.Math.Easing;
const WHITE = 0xffffff;

/** Se suelta el Movimiento Z: aspa de luz desde el Pokémon, corona de la materia de su tipo y la onda enorme. */
export function zMoveFx(scene: Phaser.Scene, x: number, y: number, color: number, depth = 12): number {
  const ms = lowFx() ? 300 : 900;
  pixRing(scene, x, y, lowFx() ? 120 : 250, color, lowFx() ? 300 : 620, depth);
  if (lowFx()) return ms;
  const R = rampFor(color);
  const type = typeOfColor(color) ?? 'normal';
  animate(scene, depth, ms, (g, k, t) => {
    const p = new TPen(new GPen(g), x, y);
    const a = k < 0.12 ? k / 0.12 : 1 - Math.max(0, k - 0.3) / 0.7;
    const len = 250 * Cubic.Out(Math.min(1, k * 2.6));
    const arms = [0, 1, 2, 3].map((i) => (i + 0.5) * (Math.PI / 2));
    for (const [w, c] of [[19, R[2]], [12.5, R[4]], [5, WHITE]] as const) for (const b of arms) strip(p, [[0, 0, w * a * 0.6], [Math.cos(b) * len * 0.35, Math.sin(b) * len * 0.28, w * a], [Math.cos(b) * len, Math.sin(b) * len * 0.8, 0.2]], c);
    for (let i = 0; i < 16; i++) {
      const u = Math.min(1, k * 1.15);
      const b = (i / 16) * TAU + u * 0.9;
      const d = 40 + 190 * Cubic.Out(u);
      const r = 11 * (1 - Math.max(0, u - 0.5) * 2);
      if (r > 1) drawMotif(p, undefined, type, Math.cos(b) * d, Math.sin(b) * d * 0.72, r, b, Math.floor(t / FRAME) + i, i, R);
    }
    spikes(p, 62 * a, 10, 3, R[4], 0.45);
    spikes(p, 42 * a, 10, 3, WHITE, 0.45);
    shock(p, Math.max(0, k - 0.12) / 0.88, 170, R, 0.65, 1.1);
  });
  starBurst(scene, x, y - 20, color, 10, 1.6, depth + 1);
  return ms;
}

/** Remate del Movimiento Z: columna de luz del tipo que cae sobre (x, y), estallido y onda que barre la sala. */
export function zImpactFx(scene: Phaser.Scene, x: number, y: number, color: number, radius: number, depth = 12): void {
  pixRing(scene, x, y, radius, color, 780, 7, 0.62);
  if (lowFx()) return;
  pixRing(scene, x, y, radius * 0.62, color, 560, 7, 0.62);
  animate(scene, depth, 820, (g, k, t) => beacon(g, x, y + 24, 460, 130, color, t * 1.5, k < 0.1 ? k * 10 : 1 - Math.max(0, k - 0.35) ** 1.3 / 0.65 ** 1.3));
  pixBlast(scene, x, y + 16, 130, color, depth + 1);
  pixDebris(scene, x, y, color, 16, 1.6, depth + 1);
  starBurst(scene, x, y - 20, color, 12, 2, depth + 1);
}
