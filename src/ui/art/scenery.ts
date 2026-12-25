// Piezas de paisaje que comparten el cartel de piso (panoArt.ts) y los cuadros de los modos (modeArt.ts): cielo en bandas,
// estrellas, sol o luna y siluetas de montes. Sin Phaser.
import { mulberry32 } from '../../level/floorGen.ts';
import { Board, type Painted } from './board.ts';
import { mixColor } from './tint.ts';

type Ramp = readonly number[];

export const wave = (base: number, parts: readonly (readonly [number, number, number])[]) => (x: number) => base + parts.reduce((s, [amp, len, ph]) => s + amp * Math.sin(x / len + ph), 0);
/** Cielo en bandas, de arriba abajo. */
export const sky = (b: Board, t: Ramp, low = b.h) => b.each((x, y) => t[b.step(Math.min(1, y / low) * (t.length - 0.01), x, y, t.length - 1, 0.6)]);
/** Baldosa de muro de sillares (64 × 48, casa por los cuatro lados) del tono dado. */
export function wallPixels(base: number): Painted {
  const [W, H, bw, bh] = [64, 48, 16, 8];
  const b = new Board(W, H);
  const t = [mixColor(base, 0x05060f, 0.72), mixColor(base, 0x05060f, 0.45), mixColor(base, 0x05060f, 0.2), base, mixColor(base, 0xffffff, 0.14)];
  b.each((x, y) => {
    const j = Math.floor(y / bh);
    const u = (x + (j % 2) * (bw / 2)) % W;
    const [i, dx, dy] = [Math.floor(u / bw), u % bw, y % bh];
    if (dx === 0 || dy === 0) return t[0];
    const q = b.speck(i, j, 4);
    let v = q < 0.24 ? 1 : q > 0.86 ? 3 : 2;
    if (dy === 1 || dx === 1) v += 1;
    else if (dy === bh - 1 || dx === bw - 1) v -= 1;
    else if (b.speck(x, y, 9) > 0.95) v += b.speck(x, y, 2) > 0.5 ? 1 : -1;
    return t[Math.max(0, Math.min(4, v))];
  });
  return { w: W, h: H, px: b.px };
}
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
