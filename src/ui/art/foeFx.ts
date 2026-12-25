// Detalles de los enemigos y de la sala en pixel art: energía que se junta antes de atacar, sellos de invocación, escudos
// de placas, el montón de tierra de los que cavan, la cura de los sanadores y los trozos de lo que se rompe. Solo dibujo.
import Phaser from 'phaser';
import { lowFx } from '../theme';
import { shock, spikes } from './burstArt';
import { arc, cloud, glint, GPen, type P2, type Pen, poly, rnd, strip, TAU, TPen } from './cel';
import { seal } from './fieldArt';
import { drawMotif } from './motifArt';
import { animate, FRAME } from './pixelFx';
import { rampFor, type Ramp, RAMPS, typeOfColor } from './pixelPalette';
import { stageGraphics } from './pixelStage';
import { darkOf, lightOf } from './tint';

type G = Phaser.GameObjects.Graphics;
type Spot = { x: number; y: number };
const { Cubic } = Phaser.Math.Easing;
const WHITE = 0xffffff;

/** Un enemigo va a atacar: la materia de su tipo cae hacia él y un aro se cierra a sus pies hasta el golpe. */
export function windupFx(sc: Phaser.Scene, at: () => Spot | null, r: number, color: number, ms: number, depth = 6) {
  const R = rampFor(color);
  const type = typeOfColor(color) ?? 'normal';
  const seed = Math.random() * 40;
  animate(sc, depth, ms, (g, k, t) => {
    const c = at();
    if (!c) return;
    const p = new TPen(new GPen(g), c.x, c.y);
    const q = r * (1.25 - 0.75 * Cubic.In(k));
    arc(p, 0, r * 0.35, q, q * 0.5, 3.4, R[1]);
    arc(p, 0, r * 0.35, q, q * 0.5, 2, R[4]);
    const n = lowFx() ? 5 : 10;
    for (let i = 0; i < n; i++) {
      const u = (k * 1.6 + rnd(seed + i)) % 1;
      const b = (i / n) * TAU + seed + u * 1.4;
      const d = r * (1.5 - 1.2 * u);
      const [x, y] = [Math.cos(b) * d, Math.sin(b) * d * 0.8];
      strip(p, [[x + Math.cos(b) * r * 0.3 * (1 - u), y + Math.sin(b) * r * 0.24 * (1 - u), 0.2], [x, y, 1.8]], R[4]);
      drawMotif(p, undefined, type, x, y, 6.5 * Math.sin(Math.min(1, u * 1.4) * Math.PI) + 0.5, b + Math.PI, Math.floor(t / FRAME) + i, i, R);
    }
  });
}

/** Sello de invocación donde va a salir un ayudante: se dibuja, gira cada vez más y suelta luz. */
export function summonFx(sc: Phaser.Scene, x: number, y: number, color: number, ms: number, depth = 1.6) {
  const R = rampFor(color);
  animate(sc, depth, ms, (g, k, t) => {
    const p = new TPen(new GPen(g), x, y);
    seal(p, 42 * Cubic.Out(Math.min(1, k * 2.4)), R, t * (1 + k * 4), Math.min(1, k * 4));
  });
  animate(sc, 6, ms + 220, (g, k0) => {
    const k = (k0 * (ms + 220)) / ms;
    const p = new TPen(new GPen(g), x, y);
    for (let i = 0; i < 9; i++) {
      const u = (k * 2 + i / 9) % 1;
      const [px, w] = [Math.cos(i * 2.4) * 32, 2.6 * (1 - u) * Math.min(1, k * 2)];
      if (k < 1) strip(p, [[px, Math.sin(i * 2.4) * 17 - u * 46, 0.2], [px, Math.sin(i * 2.4) * 17 - u * 46 + 9, w], [px, Math.sin(i * 2.4) * 17 - u * 46 + 20, 0.2]], i % 2 ? WHITE : R[4]);
    }
    if (k >= 1) {
      const u = (k - 1) * (ms / 220);
      spikes(p, 46 * (1 - u), 10, 1, R[4], 0.45, 0.8);
      spikes(p, 32 * (1 - u), 10, 1, WHITE, 0.45, 0.8);
      shock(p, u, 58, R);
    }
  });
}

/** Placa hexagonal vista de frente, con su cara de luz. */
function plate(p: Pen, x: number, y: number, r: number, turn: number, R: Ramp) {
  const hex = (q: number, dx = 0, dy = 0): P2[] => Array.from({ length: 6 }, (_, i) => { const a = (i / 6) * TAU + Math.PI / 6; return [x + dx + Math.cos(a) * r * q * turn, y + dy + Math.sin(a) * r * q]; });
  poly(p, hex(1), R[1], 1, x, y);
  poly(p, hex(0.8), R[3], 1, x, y);
  poly(p, hex(0.5, -r * 0.12 * turn, -r * 0.14), R[5], 1, x - r * 0.12 * turn, y - r * 0.14);
}

/**
 * Escudo de energía alrededor de alguien: aro con brillo y placas que giran. `k` (0-1) es lo que le queda: cuanto
 * menos, menos placas y más roto el aro. `g` va en el escenario de píxel.
 */
export function drawBubble(g: G, x: number, y: number, r: number, k: number, t0: number, color = 0x8ecbff) {
  const t = lowFx() ? 0 : t0;
  const R = color === 0x8ecbff ? RAMPS.agua : rampFor(color);
  const p = new GPen(g);
  const n = 10;
  const on = Math.max(1, Math.ceil(n * k));
  // Aro: entero si está nuevo, a trozos si está tocado
  const seg = k > 0.85 ? 1 : 7;
  for (let i = 0; i < seg; i++) {
    const a = (i / seg) * TAU + t * 0.0004;
    const b = a + (TAU / seg) * (seg === 1 ? 1 : 0.35 + 0.6 * k);
    arc(p, x, y, r, r, 2.2, R[2], a, b);
    arc(p, x, y, r - 1, r - 1, 1.1, R[4], a, b);
  }
  arc(p, x, y, r * 0.86, r * 0.86, 1.8 + 0.5 * Math.sin(t * 0.006), WHITE, Math.PI * 1.08, Math.PI * 1.42, true);
  // Las placas se ven de canto en los lados y de frente delante
  const at = Array.from({ length: on }, (_, i) => (i / n) * TAU + t * 0.0012).sort((u, v) => Math.sin(u) - Math.sin(v));
  for (const a of at) plate(p, x + Math.cos(a) * r, y + Math.sin(a) * r * 0.92, Math.max(5, r * 0.17) * (0.85 + 0.2 * Math.sin(a)), 0.45 + 0.55 * Math.abs(Math.sin(a)), R);
}

/** Tierra que se levanta sobre un Pokémon que cava: sigue a `at` hasta que se destruye. */
export function moundFx(sc: Phaser.Scene, at: () => Spot, depth = 1.6): G {
  const g = stageGraphics(sc, depth);
  const D = RAMPS.tierra;
  const past: Spot[] = [];
  const draw = () => {
    if (!g.active) return ev.remove();
    const t = sc.time.now;
    const { x, y } = at();
    past.unshift({ x, y });
    if (past.length > 9) past.pop();
    const p = new GPen(g.clear());
    // Surco que se va cerrando por donde ha pasado
    cloud(p, past.slice(2).map((q, i) => ({ x: q.x + (rnd(i) - 0.5) * 8, y: q.y + 4, r: 9 * (1 - i / 9) + 2, h: 0.35 })), D, -0.4, -0.7);
    p.ball(x, y + 5, 27, 9, D[0], 0.42);
    cloud(p, Array.from({ length: 9 }, (_, i) => { const s = Math.floor(t / 90) + i * 5; const u = (i / 8) * 2 - 1; return { x: x + u * 21, y: y + 2 - (1 - u * u) * 9 + (rnd(s) - 0.5) * 3, r: 8 + (1 - u * u) * 5, h: 0.55 + 0.3 * rnd(i) }; }), D, -0.45, -0.75);
    for (let i = 0; i < 4; i++) {
      const c = t * 0.0028 + i / 4;
      const u = c % 1;
      const s = Math.floor(c) * 3 + i;
      drawMotif(p, 'terrones', 'ground', x + (rnd(s) - 0.5) * 34 * (1 + u), y - 6 - Math.sin(u * Math.PI) * 20 + u * 8, 4.2 * (1 - u * 0.5), c * 5, i, i, D);
    }
  };
  const ev = sc.time.addEvent({ delay: 60, loop: true, callback: draw });
  draw();
  return g;
}

/** Cura de un sanador: onda verde a ras de suelo y cruces que suben. */
export function healWaveFx(sc: Phaser.Scene, x: number, y: number, r: number, depth = 6) {
  const R = RAMPS.hoja;
  animate(sc, depth, 640, (g, k) => {
    const p = new TPen(new GPen(g), x, y);
    shock(p, k, r, R, 0.62, 1.1);
    for (let i = 0; i < 8; i++) {
      const b = (i / 8) * TAU + 0.4;
      const d = r * 0.75 * Cubic.Out(k);
      const [cx, cy, s] = [Math.cos(b) * d, Math.sin(b) * d * 0.62 - k * 30, 8 * Math.sin(Math.min(1, k * 1.1) * Math.PI) ** 0.6];
      for (const [q, c] of [[1.35, R[1]], [1, R[4]], [0.45, WHITE]] as const) {
        strip(p, [[cx - s * (0.55 + q * 0.45), cy, s * 0.36 * q], [cx + s * (0.55 + q * 0.45), cy, s * 0.36 * q]], c);
        strip(p, [[cx, cy - s * (0.55 + q * 0.45), s * 0.36 * q], [cx, cy + s * (0.55 + q * 0.45), s * 0.36 * q]], c);
      }
    }
  });
}

/** Trozos de algo que se rompe (roca, arbusto, jarrón), de los colores que se le den: saltan, giran y botan. */
export function chunksFx(sc: Phaser.Scene, x: number, y: number, colors: readonly number[], depth = 7) {
  const seed = Math.random() * 90;
  const n = 13;
  animate(sc, depth, 720, (g, k, t) => {
    const gp = new GPen(g);
    const s = t / 1000;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + rnd(seed + i) * 0.6;
      const v = 70 + rnd(seed + i * 3) * 110;
      const vy = -190 - rnd(seed + i * 5) * 150;
      const fly = (-2 * vy) / 1350;
      const u = s < fly ? s : s - fly;
      const h = Math.min(0, (s < fly ? vy : vy * 0.4) * u + 675 * u * u);
      const r = (3.6 + rnd(seed + i * 7) * 3.6) * (1 - Math.max(0, k - 0.65) / 0.35);
      if (r < 1) continue;
      const c = colors[i % colors.length];
      const p = new TPen(gp, x + Math.cos(a) * v * s, y + Math.sin(a) * v * s * 0.35 + h, rnd(seed + i) * 6 + s * (rnd(seed + i * 11) - 0.5) * 22, r);
      const cut: P2[] = [[-1, -0.5], [-0.1, -1], [0.95, -0.35], [0.7, 0.75], [-0.55, 0.85]];
      poly(p, cut, darkOf(c));
      poly(p, cut.map(([u2, v2]) => [u2 * 0.72 - 0.12, v2 * 0.72 - 0.14] as P2), c, 1, -0.12, -0.14);
      p.tri(-0.75, -0.42, -0.1, -0.8, -0.05, -0.2, lightOf(c));
    }
  });
}

/** Remolino que se traga a quien baja por la trampilla o entra en un portal: aros oscuros que se cierran. */
export function swallowFx(sc: Phaser.Scene, x: number, y: number, ms = 700, depth = 1.6) {
  animate(sc, depth, ms, (g, k) => {
    const p = new TPen(new GPen(g), x, y);
    for (let i = 0; i < 4; i++) {
      const u = (k * 2.2 + i / 4) % 1;
      const r = 52 * (1 - u) * (1 - k * 0.4) + 3;
      arc(p, 0, 0, r, r * 0.6, 4.6 * u + 0.6, i % 2 ? RAMPS.noche[3] : RAMPS.noche[1], k * 9 + i, k * 9 + i + 4.6, true);
    }
  });
}

/** Trampilla dorada del reto final: luz que late en el suelo y destellos. Se destruye con la sala. */
export function goldenGlow(sc: Phaser.Scene, x: number, y: number, depth = 0.9): G {
  const g = stageGraphics(sc, depth);
  const draw = () => {
    if (!g.active) return ev.remove();
    const t = sc.time.now;
    const p = new GPen(g.clear());
    const r = 46 + 7 * Math.sin(t / 290);
    p.ball(x, y, r * 1.25, r * 0.95, RAMPS.voltio[4], 0.14);
    p.ball(x, y, r * 0.85, r * 0.65, RAMPS.voltio[4], 0.34);
    for (let i = 0; i < 5; i++) { const c = t * 0.0009 + i / 5; const u = c % 1; const s = Math.floor(c) * 5 + i; glint(p, x + (rnd(s) - 0.5) * 92, y + (rnd(s * 3) - 0.5) * 66 - u * 12, 9 * Math.sin(u * Math.PI), i % 2 ? WHITE : RAMPS.voltio[5], 0, 0.28); }
  };
  const ev = sc.time.addEvent({ delay: 70, loop: true, callback: draw });
  draw();
  return g;
}
