// Piezas de paisaje que comparten el cartel de piso (panoArt.ts) y los cuadros de los modos (modeArt.ts): cielo en bandas,
// estrellas, sol o luna y siluetas de montes. Sin Phaser.
import { mulberry32 } from '../../level/floorGen.ts';
import type { Board } from './board.ts';

type Ramp = readonly number[];

export const wave = (base: number, parts: readonly (readonly [number, number, number])[]) => (x: number) => base + parts.reduce((s, [amp, len, ph]) => s + amp * Math.sin(x / len + ph), 0);
/** Cielo en bandas, de arriba abajo. */
export const sky = (b: Board, t: Ramp, low = b.h) => b.each((x, y) => t[b.step(Math.min(1, y / low) * (t.length - 0.01), x, y, t.length - 1, 0.6)]);
/** Silueta con el filo iluminado. */
export function ridge(b: Board, top: (x: number) => number, c: number, rim: number, seed = 1) {
  for (let x = 0; x < b.s; x++) {
    const y0 = Math.round(top(x) + (b.speck(x, 0, seed) - 0.5) * 2);
    for (let y = Math.max(0, y0); y < b.h; y++) b.set(x, y, y - y0 < 1 ? rim : c);
  }
}
export function starfield(b: Board, n: number, low: number, seed: number) {
  const r = mulberry32(seed);
  for (let i = 0; i < n; i++) {
    const [x, y, v] = [r() * b.s, r() * low, r()];
    if (v > 0.9) b.stamp(x, y, ['..w..', '..W..', 'wWWWw', '..W..', '..w..'], { W: 0xffffff, w: 0x9aa8d8 });
    else b.set(x, y, v > 0.5 ? 0xffffff : 0x8c98c8);
  }
}
/** Disco con resplandor en escalones. */
export function orb(b: Board, x: number, y: number, r: number, c: number, glow: number) {
  for (const [k, a] of [[2, 0.14], [1.6, 0.2], [1.26, 0.36]]) b.oval(x, y, r * k, r * k, glow, a);
  b.oval(x, y, r, r, c);
}
