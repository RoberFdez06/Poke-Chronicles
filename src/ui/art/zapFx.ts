// Electricidad: relámpagos que caen, arcos que saltan alrededor de algo y nubes de tormenta, en píxel.
import Phaser from 'phaser';
import { lowFx } from '../theme';
import { boltLine, cloud, GPen, type Puff, rnd, slim, strip, TAU, thunder, TPen } from './cel';
import { spikes } from './burstArt';
import { animate, glare, pixDebris, pixRing } from './pixelFx';
import { RAMPS } from './pixelPalette';

/** Amarillo con el que se dibuja todo lo eléctrico. */
const VOLT = 0xffc81e;
const R = RAMPS.voltio;
const WHITE = 0xffffff;

/** Nube de tormenta que se forma sobre donde va a caer un rayo; se deshace sola a los `ms`. */
export function stormCloud(sc: Phaser.Scene, x: number, y: number, ms: number) {
  if (lowFx()) return;
  const S = [0x141226, 0x2a2648, 0x443e6c, 0x665f94, 0x9088ba, 0xc4bee0] as const;
  animate(sc, 12, ms + 260, (g, _k, t) => {
    const p = new TPen(new GPen(g), x, y);
    const grow = Phaser.Math.Easing.Back.Out(Math.min(1, t / (ms * 0.6)));
    const die = Math.max(0, (t - ms) / 260);
    const puffs: Puff[] = Array.from({ length: 9 }, (_, i) => {
      const u = (i - 4) / 4;
      return { x: u * 66 * grow + Math.sin(t * 0.004 + i) * 3, y: (i % 2 ? 7 : -5) + Math.abs(u) * 8, r: (27 - Math.abs(u) * 10) * grow * (1 - die), h: i % 2 ? 0.55 : 0.8 };
    });
    // Chispazos por dentro antes de caer
    const s = Math.floor(t / 90);
    if (die === 0 && rnd(s) > 0.45) for (let i = 0; i < 2; i++) thunder(p, (rnd(s + i) - 0.5) * 80, 12, (rnd(s + i * 3) - 0.5) * 100, 34 + rnd(s + i) * 16, 1.7, R, s + i, 1);
    cloud(p, puffs, S, -0.35, -0.7);
  }, 60);
}

/** Rayo que cae del cielo en (x, y): dos descargas seguidas, estrella de luz, arcos por el suelo y temblor. */
export function skyBolt(sc: Phaser.Scene, x: number, y: number, r: number, h = 400) {
  const s0 = Math.floor(Math.random() * 90);
  const lean = (Math.random() - 0.5) * 60;
  animate(sc, 12, 430, (g, k, t) => {
    const p = new GPen(g);
    // Golpe, hueco corto y segundo golpe, más fino
    const s = s0 + Math.floor(t / 72) * 11;
    const a = k < 0.3 ? 1 : 1 - (k - 0.3) / 0.7;
    if (k < 0.3 || (k > 0.4 && k < 0.86)) {
      thunder(p, x + lean, y - h, x, y, 7.5 * a + 1, R, s, lowFx() ? 0 : 6);
      if (!lowFx() && k < 0.3) thunder(p, x + lean * 0.4, y - h, x + (rnd(s) - 0.5) * r * 1.4, y - 6, 2.4, R, s + 40, 2);
    }
    const q = Math.max(0, 1 - k * 1.25);
    spikes(new TPen(p, x, y), r * 1.05 * q, 11, s, R[2], 0.4, 0.62);
    spikes(new TPen(p, x, y), r * 0.82 * q, 11, s, R[4], 0.42, 0.62);
    p.ball(x, y, r * 0.44 * q, r * 0.3 * q, WHITE);
    const arcs = Array.from({ length: 7 }, (_, i) => {
      const b = (i / 7) * TAU + rnd(s + i);
      const l = r * (0.9 + rnd(s + i * 5) * 0.6);
      return boltLine(x, y, x + Math.cos(b) * l, y + Math.sin(b) * l * 0.62, 8, s + i * 7, 3 * a + 0.4, 0.15);
    });
    for (const [w, c] of [[2, R[2]], [1.2, R[4]], [0.5, WHITE]] as const) for (const b of arcs) strip(p, slim(b, w), c);
  });
  if (lowFx()) return;
  animate(sc, 1.6, 420, (g, k) => glare(new TPen(new GPen(g), x, y), r * 2.4 * (1 - k * 0.4), R[4], k < 0.5));
  pixRing(sc, x, y, r * 1.5, VOLT, 420, 7);
  pixDebris(sc, x, y, VOLT, 8, 1, 12.2);
  sc.cameras.main.shake(90, 0.004);
}
