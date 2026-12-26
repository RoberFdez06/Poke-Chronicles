// Destellos dorados alrededor de un punto: para los shinies al aparecer (gacha, enemigos, colección).
import Phaser from 'phaser';
import { arc, glint, GPen, TAU } from './art/cel';
import { animate } from './art/pixelFx';
import { RAMPS } from './art/pixelPalette';

const GOLD = RAMPS.voltio;

/** Corro de estrellas de cuatro puntas que salen, giran y se apagan, con un aro de luz al empezar. */
export function sparkle(scene: Phaser.Scene, x: number, y: number, radius = 50, depth = 15) {
  const off = Math.random() * TAU;
  const n = 10;
  animate(scene, depth, 950, (g, k) => {
    const p = new GPen(g);
    if (k < 0.3) {
      const r = radius * (0.25 + k * 2.6);
      arc(p, x, y, r, r, 3.4 * (1 - k / 0.3) + 0.6, GOLD[3]);
      arc(p, x, y, r, r, 1.5 * (1 - k / 0.3) + 0.3, 0xffffff);
    }
    for (let i = 0; i < n; i++) {
      const u = (k - i * 0.022) / 0.76;
      if (u <= 0 || u >= 1) continue;
      const a = off + (i / n) * TAU + u * 0.5;
      const d = radius * (0.22 + 0.9 * (1 - (1 - u) ** 3));
      const r = (i % 2 ? 15 : 10) * Math.sin(Math.PI * u ** 0.6);
      const [px, py] = [x + Math.cos(a) * d, y + Math.sin(a) * d - u * 8];
      glint(p, px, py, r * 1.35, GOLD[2], u * 1.4, 0.32);
      glint(p, px, py, r, GOLD[4], u * 1.4, 0.32);
      glint(p, px, py, r * 0.6, 0xffffff, u * 1.4, 0.4);
    }
  }, 36);
}
