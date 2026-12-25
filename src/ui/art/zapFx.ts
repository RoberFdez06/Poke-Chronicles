// Electricidad de verdad: relámpagos que caen, arcos que saltan alrededor de algo y descargas que envuelven un rayo.
import Phaser from 'phaser';
import type { Layout } from '../../data/moveSignatures';
import { lowFx } from '../theme';
import { disc, energy, hash, HD, jagged, loop, puff, type RibbonPoint } from './hdFx';
import { animate, pixDebris, pixRing } from './pixelFx';

type G = Phaser.GameObjects.Graphics;
/** Amarillo con el que se dibuja todo lo eléctrico (el del tipo, sobre hierba clara, se perdía). */
export const VOLT = 0xffc81e;
const TAU = Math.PI * 2;

/** Relámpago con ramas entre dos puntos, para redibujar: con otro `seed` salta a otra forma. */
export function drawZap(g: G, x1: number, y1: number, x2: number, y2: number, w: number, seed: number, a = 1, branches = 4) {
  const len = Math.hypot(x2 - x1, y2 - y1);
  const dir = Math.atan2(y2 - y1, x2 - x1);
  const main = jagged(x1, y1, x2, y2, Math.min(54, len * 0.13), seed, w);
  // Sombra violeta: lo recorta del suelo y lo hace más blanco
  energy(g, main.map(([x, y, h]) => [x, y, h * 2.2] as RibbonPoint), 0x5a2ad8, a * 0.55);
  energy(g, main, VOLT, a);
  for (let b = 0; b < branches; b++) {
    const p = main[Math.floor((main.length - 1) * (0.15 + ((b + 0.5) / branches) * 0.75))];
    const ba = dir + (b % 2 ? 1 : -1) * (0.45 + hash(seed + b) * 0.7);
    const l = len * (0.14 + hash(seed + b * 3) * 0.2);
    energy(g, jagged(p[0], p[1], p[0] + Math.cos(ba) * l, p[1] + Math.sin(ba) * l, l * 0.22, seed + b * 9 + 1, w * 0.45), VOLT, a * 0.9, 0.05);
  }
}

/** Arcos cortos que saltan en todas direcciones desde un punto (golpe eléctrico). */
export function zapBurst(sc: Phaser.Scene, x: number, y: number, r: number, n = 6, depth = 8, ms = 300) {
  const s0 = Math.random() * 90;
  animate(sc, depth, ms, (g, k, t) => {
    const a = 1 - k ** 2;
    const s = s0 + Math.floor(t / 50);
    disc(g, x, y, r * 0.7 * (1 - k * 0.5), VOLT, a * 0.8);
    for (let i = 0; i < n; i++) {
      const b = (i / n) * TAU + hash(s + i) * 0.8;
      const l = r * (0.6 + hash(s + i * 3) * 0.6) * (0.5 + k * 0.7);
      energy(g, jagged(x + Math.cos(b) * 5, y + Math.sin(b) * 5, x + Math.cos(b) * l, y + Math.sin(b) * l, l * 0.25, s + i * 13, 2.4), VOLT, a, 0.1);
    }
    disc(g, x, y, r * 0.28 * (1 - k), 0xffffff, a, r * 0.28 * (1 - k), 0xfff2a0, 0);
  }, 16);
}

/** Nube de tormenta que se forma sobre donde va a caer un rayo; se deshace sola a los `ms`. */
export function stormCloud(sc: Phaser.Scene, x: number, y: number, ms: number) {
  if (lowFx()) return;
  for (let i = 0; i < 6; i++) puff(sc, HD.smoke, x + (i - 2.5) * 21, y + (i % 2) * 9, { color: i % 2 ? 0x8a80b8 : 0x4a4274, size: 84, to: 130, ms: ms + 260, depth: 12, alpha: 1, add: false, spin: i % 2 ? 0.5 : -0.5, ease: 'Expo.easeIn' });
}

/** Rayo que cae del cielo en (x, y): dos descargas seguidas, fogonazo, arcos por el suelo y temblor. */
export function skyBolt(sc: Phaser.Scene, x: number, y: number, r: number, h = 400) {
  const s0 = Math.random() * 90;
  const lean = (Math.random() - 0.5) * 60;
  animate(sc, 12, 420, (g, k, t) => {
    // Parpadeo: golpe, hueco corto y segundo golpe
    const a = k < 0.28 ? 1 : k < 0.36 ? 0.25 : 1 - (k - 0.36) / 0.64;
    const s = s0 + Math.floor(t / 70);
    if (lowFx()) return void energy(g, jagged(x + lean, y - h, x, y, 30, s0, 5), VOLT, a);
    drawZap(g, x + lean, y - h, x, y, 5.5 * (1 - k * 0.5), s, a, 6);
    drawZap(g, x + lean * 0.4, y - h, x + (hash(s) - 0.5) * r, y, 2.4, s + 40, a * 0.8, 2);
    for (let i = 0; i < 7; i++) {
      const b = (i / 7) * TAU + hash(s + i);
      const l = r * (0.7 + hash(s + i * 5) * 0.6);
      energy(g, jagged(x, y, x + Math.cos(b) * l, y + Math.sin(b) * l * 0.6, 14, s + i * 7, 2.6), VOLT, a, 0.1);
    }
    disc(g, x, y, r * 1.3, VOLT, a * 0.7, r * 0.8);
    disc(g, x, y, r * 0.55, 0xffffff, a, r * 0.36, 0xfff2a0, 0);
  }, 16);
  if (lowFx()) return;
  puff(sc, HD.glow, x, y - 40, { color: 0xffe88a, size: r * 5, to: r * 8, ms: 260, depth: 11.9, alpha: 0.9 });
  puff(sc, HD.flare, x, y, { color: 0xffffff, size: r * 2.4, to: r * 4.4, ms: 260, depth: 12.1 });
  pixRing(sc, x, y, r * 1.5, VOLT, 420, 7);
  pixDebris(sc, x, y, VOLT, 8, 1, 12.2);
  sc.cameras.main.shake(90, 0.004);
}

/** Descargas que se enroscan a lo largo de un rayo recto (se redibuja con él). */
export function drawZapWrap(g: G, x1: number, y1: number, x2: number, y2: number, width: number, t: number) {
  const l = Math.hypot(x2 - x1, y2 - y1) || 1;
  const nx = -(y2 - y1) / l;
  const ny = (x2 - x1) / l;
  const s = Math.floor(t / 45);
  for (let i = 0; i < 3; i++) {
    const a = (hash(s + i) - 0.5) * width * 1.4;
    const b = (hash(s + i + 9) - 0.5) * width * 1.4;
    energy(g, jagged(x1 + nx * a, y1 + ny * a, x2 + nx * b, y2 + ny * b, width * 1.15, s + i * 17, 2.6), VOLT, 0.95);
  }
  for (let i = 0; i < 5; i++) {
    const f = hash(s * 1.7 + i);
    const sd = i % 2 ? 1 : -1;
    const px = x1 + (x2 - x1) * f + nx * width * 0.4 * sd;
    const py = y1 + (y2 - y1) * f + ny * width * 0.4 * sd;
    const r = width * (0.9 + hash(s + i * 5) * 0.9);
    energy(g, jagged(px, py, px + nx * r * sd + (x2 - x1) / l * r * 0.6, py + ny * r * sd + (y2 - y1) / l * r * 0.6, 9, s + i * 3, 2), VOLT, 0.9, 0.05);
  }
}

/** Firma de los ataques eléctricos según su forma: descargas en vez de dibujos sueltos. Devuelve cuánto dura (0: no lleva). */
export function zapSignature(sc: Phaser.Scene, layout: Layout, x: number, y: number, ang: number): number {
  // Los que caen, saltan o van en línea ya son relámpagos por sí mismos
  if (layout === 'caida' || layout === 'saltos' || layout === 'linea') {
    zapBurst(sc, x, y, 52, 7, 7.5, 320);
    return 320;
  }
  const ms = layout === 'remolino' ? 900 : 420;
  const s0 = Math.random() * 90;
  const ring = layout === 'anillo' || layout === 'remolino' || layout === 'brote';
  animate(sc, 7.5, ms, (g, k, t) => {
    const s = s0 + Math.floor(t / 55);
    const a = 1 - k ** 2;
    if (ring) {
      const r = layout === 'remolino' ? 74 : 40 + 110 * Phaser.Math.Easing.Cubic.Out(k);
      loop(g, x, y, r, r * 0.8, 12, VOLT, a * 0.5);
      for (let i = 0; i < 9; i++) {
        const b = (i / 9) * TAU + k * 1.5;
        const b2 = b + 0.75;
        energy(g, jagged(x + Math.cos(b) * r, y + Math.sin(b) * r * 0.8, x + Math.cos(b2) * r, y + Math.sin(b2) * r * 0.8, 16, s + i * 5, 2.8), VOLT, a);
        if (i % 3 === 0) energy(g, jagged(x, y, x + Math.cos(b) * r, y + Math.sin(b) * r * 0.8, 18, s + i, 2.4), VOLT, a * 0.8);
      }
      return;
    }
    // Abanico (disparos), fila (olas) o cola (embestidas)
    const back = layout === 'estela' ? Math.PI : 0;
    for (const o of [-0.5, 0, 0.5]) {
      const l = (o ? 74 : 112) * (0.5 + k * 0.6);
      energy(g, jagged(x, y, x + Math.cos(ang + back + o) * l, y + Math.sin(ang + back + o) * l, 15, s + o * 20, 3.4 * (1 - k * 0.5)), VOLT, a, 0.1);
    }
  }, 16);
  return ms;
}

/** Arcos vivos alrededor de un proyectil eléctrico: saltan hacia atrás por donde ha pasado. Se quita con él. */
export function zapDress(sc: Phaser.Scene, s: Phaser.Physics.Arcade.Sprite) {
  const g = sc.add.graphics().setDepth(s.depth - 0.05);
  const s0 = Math.random() * 90;
  const trail: [number, number][] = [];
  const ev = sc.time.addEvent({
    delay: 33, loop: true,
    callback: () => {
      if (!s.active) return;
      trail.unshift([s.x, s.y]);
      if (trail.length > 6) trail.pop();
      g.clear();
      const r = s.displayWidth * 0.5;
      const k = s0 + Math.floor(sc.time.now / 45);
      const [tx, ty] = trail[trail.length - 1];
      disc(g, s.x, s.y, r * 1.5, VOLT, 0.6);
      for (let i = 0; i < 2; i++) energy(g, jagged(s.x, s.y, tx, ty, r * 0.8, k + i * 19, r * 0.13), VOLT, 1, 0.1);
      for (let i = 0; i < 3; i++) {
        const a = hash(k + i * 7) * TAU;
        const l = r * (1 + hash(k + i) * 0.9);
        energy(g, jagged(s.x, s.y, s.x + Math.cos(a) * l, s.y + Math.sin(a) * l, r * 0.35, k + i * 3, r * 0.08), VOLT, 1, 0.1);
      }
    },
  });
  s.once(Phaser.GameObjects.Events.DESTROY, () => { ev.remove(); g.destroy(); });
}
