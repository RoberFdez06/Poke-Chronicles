// Pinceladas sueltas para lo que se dibuja punto a punto (cinemáticas de forma, auras, Poké Balls…): motas que se apagan
// encogiendo, gemas talladas, nubes con volumen, aros y columnas de luz. Van en el escenario de píxel (pixelStage.ts).
import type Phaser from 'phaser';
import { arc, facets, glint, GPen, type P2, type Pt, strip, TAU } from './cel';
import { drawMotif } from './motifArt';
import { rampFor, type Ramp, RAMPS } from './pixelPalette';

type G = Phaser.GameObjects.Graphics;
const WHITE = 0xffffff;

/** Mota de lado `s`; al apagarse (`a` < 1) se hace pequeña en vez de transparente. */
export function dot(g: G, x: number, y: number, c: number, a = 1, s = 6) {
  const r = s * 0.6 * Math.min(1, 0.25 + a);
  if (a > 0.06 && r > 0.7) new GPen(g).ball(x, y, r, r, c);
}

/** Gema tallada en rombo de radio `r`, con la luz arriba a la izquierda. */
export function gemstone(g: G, x: number, y: number, r0: number, color: number, a = 1, tall = 1.15) {
  const r = r0 * Math.min(1, 0.2 + a);
  if (a < 0.06 || r < 1.5) return;
  const R = color === WHITE ? ([0x5a6a8c, 0xc8d6ea, 0xe8f0fa, WHITE, WHITE, WHITE] as Ramp) : rampFor(color);
  const p = new GPen(g);
  const v = (k: number): P2[] => [[x, y - r * tall * k], [x + r * k, y], [x, y + r * tall * k], [x - r * k, y]];
  facets(p, v(1.16), [R[0], R[1], R[1], R[1], R[1], R[1]], 0, -1, [x, y], 1, 1);
  facets(p, v(1), R, -0.55, -0.83, [x - r * 0.16, y - r * 0.14], 2, 5);
  if (r > 7) glint(p, x - r * 0.36, y - r * 0.44, r * 0.34, WHITE);
}

/** Aro de energía a ras de suelo: borde oscuro, cuerpo y filo blanco; `a`: grosor que le queda. */
export function hoop(g: G, x: number, y: number, r: number, color: number, a = 1, flat = 0.42, half = 5) {
  if (a <= 0.03 || r < 3) return;
  const R = rampFor(color);
  const p = new GPen(g);
  const w = half * a;
  arc(p, x, y, r, r * flat, w * 1.5 + 0.4, R[1]);
  arc(p, x, y, r, r * flat, w, R[3]);
  arc(p, x, y, r + w * 0.3, (r + w * 0.3) * flat, w * 0.4, WHITE);
}

/** Columna de luz viva desde los pies (x, y) hacia arriba: chorros que suben por dentro y por los lados; `a`: anchura que le queda. */
export function beacon(g: G, x: number, y: number, h: number, w: number, color: number, t: number, a = 1) {
  if (a <= 0.03 || h < 4) return;
  const R = rampFor(color);
  const p = new GPen(g);
  const half = (w / 2) * a;
  const n = Math.max(6, Math.round(h / 34));
  // El borde ondula y se abre en el suelo, como un chorro que rebota
  const line = (k: number, sway: number): Pt[] => Array.from({ length: n + 1 }, (_, i) => { const yy = (i / n) * h; return [x + Math.sin(yy * 0.03 + t * 0.013) * sway, y - yy, half * k * (1 + 0.5 * Math.exp(-yy / (half * 0.8)) + 0.07 * Math.sin(yy * 0.06 + t * 0.026)) * (1 - 0.3 * (i / n) ** 3)]; });
  p.ball(x, y, half * 2.6, half * 1, R[4], 0.32);
  p.ball(x, y, half * 1.75, half * 0.62, R[3]);
  for (const [k, c] of [[1.04, R[3]], [0.86, R[4]], [0.64, R[5]], [0.4, WHITE]] as const) {
    strip(p, line(k, 2.5), c);
    // Remate en puntas, que no se vea cortado
    const tx = x + Math.sin(h * 0.03 + t * 0.013) * 2.5;
    for (const [o, l] of [[-0.42, 0.9], [0.04, 1.5], [0.45, 0.75]] as const) strip(p, [[tx + o * half * k * 0.7, y - h + 3, half * k * 0.34], [tx + o * half * k * 0.6, y - h - half * l * k * (0.8 + 0.25 * Math.sin(t * 0.03 + o * 9)), 0.1]], c);
  }
  // Vetas que suben: oscuras por fuera, blancas por dentro
  for (let i = 0; i < 16; i++) {
    const c = t * (0.0011 + (i % 3) * 0.0003) + i * 0.381;
    const f = c % 1;
    const o = ((i * 0.618) % 1) * 2.7 - 1.35;
    const yy = y - f * h;
    const l = Math.min(h * 0.2, 34 + 26 * ((i * 0.37) % 1)) * (1 - f * 0.4);
    strip(p, [[x + o * half, yy, 0.3], [x + o * half, yy - l * 0.4, Math.max(1.1, half * 0.07)], [x + o * half, yy - l, 0.2]], Math.abs(o) > 1.02 ? (i % 2 ? R[5] : R[4]) : Math.abs(o) > 0.5 ? WHITE : R[4]);
  }
  for (let i = 0; i < 3; i++) {
    const f = (t * 0.0013 + i / 3) % 1;
    arc(p, x, y - f * Math.min(h, 170), half * (1.7 - 0.5 * f), half * (0.62 - 0.2 * f), 2.6 * (1 - f) + 0.6, i % 2 ? WHITE : R[5], 0.05, Math.PI - 0.05, true);
  }
}

/** Abanico de ocho rayos de luz que gira detrás de algo importante: anchos y en dos escalones que se apagan hacia fuera. */
export function drawRays(g: G, x: number, y: number, r: number, color: number, t: number) {
  const R = rampFor(color);
  const p = new GPen(g);
  // Lejos, cerca y el centro del rayo: medio ancho (radianes), largo, tono y fuerza
  for (const [w, len, c, a] of [[0.2, 1, R[4], 0.16], [0.2, 0.77, R[4], 0.16], [0.11, 0.72, R[5], 0.1]] as const) {
    for (let i = 0; i < 8; i++) {
      const at = (k: number) => [x + Math.cos(k) * r * len, y + Math.sin(k) * r * len] as const;
      const mid = (i / 8) * TAU + t * 0.0005;
      // En cuatro trozos: la punta sale curva y no cortada recta
      for (let k = 0; k < 4; k++) p.tri(x, y, ...at(mid - w + (w * k) / 2), ...at(mid - w + (w * (k + 1)) / 2), c, a);
    }
  }
}

/** Sol de píxel: corona de puntas macizas en dos tonos, con su contorno, que gira detrás de un icono (el centro va hueco). */
export function drawSun(g: G, x: number, y: number, r: number, color: number, t: number) {
  if (r < 6) return;
  const R = rampFor(color);
  const p = new GPen(g);
  const inner = r * 0.28;
  // Primero todas las puntas anchas y luego todos los filos de luz, para que ninguna tape a la de al lado
  for (const lit of [false, true]) for (let i = 0; i < 16; i++) {
    const long = i % 2 === 0;
    const a = (i / 16) * TAU + t * 0.0005;
    const [cx, cy] = [Math.cos(a), Math.sin(a)];
    const tip = r * (long ? 1 : 0.76) * (lit ? 0.87 : 1);
    const w = r * (long ? (lit ? 0.085 : 0.15) : lit ? 0.066 : 0.122);
    const [bx, by] = [x + cx * inner, y + cy * inner];
    p.tri(bx - cy * w, by + cx * w, bx + cy * w, by - cx * w, x + cx * tip, y + cy * tip, lit ? (long ? R[5] : R[4]) : R[3]);
  }
}

/** Sombra que se cierra alrededor de (x, y) en dos escalones, más oscura cuanto más lejos (`dim` 0-1). */
export function gloom(g: G, x: number, y: number, dim: number, color: number) {
  if (dim <= 0.02) return;
  const p = new GPen(g);
  const r = 172 + (1 - dim) * 170;
  const n = 48;
  for (const [r0, r1, a] of [[r, r + 44, 0.16], [r + 44, r + 700, 0.4]] as const) for (let i = 0; i < n; i++) {
    const [b, c] = [(i / n) * TAU, ((i + 1) / n) * TAU];
    const at = (q: number, d: number) => [x + Math.cos(q) * d, y + Math.sin(q) * d * 0.78] as const;
    const [p0, p1, p2, p3] = [at(b, r0), at(c, r0), at(b, r1), at(c, r1)];
    p.tri(...p0, ...p1, ...p2, color, a);
    p.tri(...p1, ...p3, ...p2, color, a);
  }
}

/** Los tres colores de la megaevolución. */
export const MEGA_RAMPS = [RAMPS.fuego, RAMPS.rosa, RAMPS.agua] as const;

/** Aro mega a los pies: nueve trozos de tres colores que giran. */
export function megaHoop(g: G, x: number, y: number, rx: number, t: number, half = 3.2) {
  const p = new GPen(g);
  for (let i = 0; i < 9; i++) {
    const b = t * 0.0018 + (i / 9) * TAU;
    const M = MEGA_RAMPS[i % 3];
    arc(p, x, y, rx, rx * 0.38, half * 1.55, M[1], b, b + 0.56);
    arc(p, x, y, rx, rx * 0.38, half, M[3], b, b + 0.54);
    arc(p, x, y - 0.8, rx, rx * 0.38, half * 0.35, M[5], b + 0.06, b + 0.48);
  }
}

/** Gemas mega que suben en espiral alrededor de un cuerpo de alto `h` con los pies en (x, y). */
export function megaGems(g: G, x: number, y: number, rx: number, h: number, n: number, t: number, size = 8) {
  const p = new GPen(g);
  for (let i = 0; i < n; i++) {
    const f = (t * 0.00042 + i / n) % 1;
    const b = f * 5 + i * 2.09;
    const r = size * Math.sin(Math.min(1, f * 5) * (Math.PI / 2)) * (1 - f * 0.7);
    drawMotif(p, 'rombo', '', x + Math.cos(b) * rx * (1.05 - f * 0.2), y + Math.sin(b) * rx * 0.3 - f * h, r, -Math.PI / 2, Math.floor(t / 110) + i, i, MEGA_RAMPS[i % 3]);
  }
}
