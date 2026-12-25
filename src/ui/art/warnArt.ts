// Avisos de peligro en píxel, los mismos para todos los jefes: zona redonda que se llena, carril con flechas, líneas que
// corren y la exclamación. Lo que se pinta es exactamente lo que va a hacer daño.
import { arc, type Pen, poly, type Pt, strip, TAU, TPen } from './cel';
import { RAMPS, type Ramp } from './pixelPalette';

const WHITE = 0xffffff;
/** Color de «aquí duele», de «por aquí se pasa» y su borde. */
export const DANGER: Ramp = [0x3a0a1e, 0x9c1c1e, 0xe0481a, 0xff8a24, 0xffc83c, 0xfff2a0];
export const SAFE: Ramp = RAMPS.hoja;

/** ¿Toca destello? Cada vez más deprisa según se acaba el aviso (`k` 0-1). */
export const blink = (k: number, t: number) => k > 0.66 && Math.floor(t / 80) % 2 === 0;

/** Punta de flecha hacia `ang`, con borde oscuro. */
export function chevron(p: Pen, x: number, y: number, ang: number, s: number, R: Ramp, c = R[4]) {
  const q = new TPen(p, x, y, ang, s);
  const v = (o: number, w: number): Pt[] => [[-0.7 + o, -0.95, w], [0.35 + o, 0, w], [-0.7 + o, 0.95, w]];
  strip(q, v(0, 0.46), R[0]);
  strip(q, v(0, 0.26), c);
}

/** Línea a trazos que corre de (x1, y1) a (x2, y2). */
export function march(p: Pen, x1: number, y1: number, x2: number, y2: number, half: number, c: number, t: number, dash = 16, gap = 10, under?: number) {
  const len = Math.hypot(x2 - x1, y2 - y1);
  if (len < 2) return;
  const [ux, uy] = [(x2 - x1) / len, (y2 - y1) / len];
  const run = (((t * 0.06) % (dash + gap)) + dash + gap) % (dash + gap);
  for (const [w, col] of under === undefined ? [[half, c] as const] : [[half + 1.6, under] as const, [half, c] as const]) {
    for (let d = run - dash - gap; d < len; d += dash + gap) {
      const [a, b] = [Math.max(0, d), Math.min(len, d + dash)];
      if (b - a > 1) strip(p, [[x1 + ux * a, y1 + uy * a, w], [x1 + ux * b, y1 + uy * b, w]], col);
    }
  }
}

/** Zona redonda: suelo teñido, relleno que crece hasta el borde (cuando llega, golpea) y aro a trozos. */
export function zone(p: Pen, x: number, y: number, r: number, k: number, t: number, sq = 1, R: Ramp = DANGER) {
  const on = blink(k, t);
  p.ball(x, y, r, r * sq, R[2], 0.18);
  const f = r * Math.min(1, k * k * 0.75 + k * 0.25);
  p.ball(x, y, f, f * sq, on ? R[4] : R[3], 0.34);
  arc(p, x, y, f, f * sq, 1.5, R[4]);
  const n = Math.max(8, Math.round(r / 9));
  for (let i = 0; i < n; i++) {
    const a = t * 0.0012 + (i / n) * TAU;
    arc(p, x, y, r, r * sq, 3.6, R[0], a, a + (TAU / n) * 0.72);
    arc(p, x, y, r, r * sq, 2, on ? WHITE : R[3], a, a + (TAU / n) * 0.68);
  }
}

/** Exclamación de aviso que late. */
export function exclaim(p: Pen, x: number, y: number, s: number, t: number, R: Ramp = DANGER) {
  const b = 1 + 0.12 * Math.sin(t * 0.02);
  const q = new TPen(p, x, y, 0, s * b);
  strip(q, [[0, -1.15, 0.42], [0, 0.32, 0.24]], R[0]);
  q.ball(0, 0.82, 0.36, 0.36, R[0]);
  strip(q, [[0, -1.02, 0.26], [0, 0.22, 0.13]], WHITE);
  q.ball(0, 0.82, 0.21, 0.21, WHITE);
}

/** Carril recto de `w` de ancho: suelo teñido que se llena, bordes a trazos y flechas que corren. */
export function lane(p: Pen, x1: number, y1: number, x2: number, y2: number, w: number, k: number, t: number, arrows = true, R: Ramp = DANGER) {
  const len = Math.hypot(x2 - x1, y2 - y1);
  if (len < 4) return;
  const [ux, uy] = [(x2 - x1) / len, (y2 - y1) / len];
  const [nx, ny] = [-uy, ux];
  const on = blink(k, t);
  const band = (h: number, a: number, c: number) => poly(p, [[x1 + nx * h, y1 + ny * h], [x2 + nx * h, y2 + ny * h], [x2 - nx * h, y2 - ny * h], [x1 - nx * h, y1 - ny * h]], c, a, (x1 + x2) / 2, (y1 + y2) / 2);
  band(w / 2, 0.18, R[2]);
  band((w / 2) * k, 0.34, on ? R[4] : R[3]);
  for (const s of [-1, 1]) march(p, x1 + nx * s * (w / 2 - 2), y1 + ny * s * (w / 2 - 2), x2 + nx * s * (w / 2 - 2), y2 + ny * s * (w / 2 - 2), 1.6, on ? WHITE : R[3], t, 16, 9, R[0]);
  if (!arrows) return;
  const a = Math.atan2(uy, ux);
  const s = Math.min(13, w * 0.24);
  for (let d = (t * 0.12) % 62; d < len - s; d += 62) if (d > s) chevron(p, x1 + ux * d, y1 + uy * d, a, s, R, on ? WHITE : R[4]);
}
