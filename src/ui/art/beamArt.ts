// Chorros y rayos de cada tipo, en píxel: lanzallamas de llamas que se enfrían, chorro de agua con espuma, rayo de hielo
// con cristales, rayo solar con anillos… Se dibujan sobre el eje +x (el lápiz ya viene colocado y girado).
import { arc, boltLine, cloud, glint, type Pen, type Pt, type Puff, rnd, slim, strip, TAU } from './cel';
import { drawMotif } from './motifArt';
import { dustRamp, RAMPS, type Ramp, TYPE_RAMP } from './pixelPalette';

const clamp = (v: number) => Math.max(0, Math.min(1, v));
const WHITE = 0xffffff;

/** Lengua de fuego que nace en (x, y) y sale hacia `a`. */
export function lick(p: Pen, x: number, y: number, a: number, len: number, w: number, R: Ramp, ph: number, hot = 5) {
  const n = 6;
  const pts = (l: number, k: number): Pt[] => Array.from({ length: n + 1 }, (_, i) => {
    const u = i / n;
    const s = Math.sin(ph + u * 4) * w * 0.55 * u;
    const h = w * k * (u < 0.25 ? 0.6 + u * 1.6 : ((1 - u) / 0.75) ** 0.85);
    return [x + Math.cos(a) * l * u - Math.sin(a) * s, y + Math.sin(a) * l * u + Math.cos(a) * s, h] as Pt;
  });
  strip(p, pts(len, 1), R[1]);
  strip(p, pts(len * 0.84, 0.78), R[2]);
  if (hot > 3) strip(p, pts(len * 0.66, 0.56), R[3]);
  if (hot > 4) strip(p, pts(len * 0.46, 0.34), R[4]);
}

/* ───────────── Chorros ───────────── */

/**
 * Chorro a lo largo de +x, de `len`, con la boca `w0` y la punta `w1` de ancho. `dx`, `dy`: de dónde viene la luz en este
 * giro; `t`, ms.
 */
export function jet(p: Pen, type: string, len: number, w0: number, w1: number, t: number, dx: number, dy: number, R: Ramp = TYPE_RAMP[type] ?? RAMPS.fuego) {
  if (len < 6) return;
  const W = (f: number) => (w0 + (w1 - w0) * f ** 0.7) / 2;
  const flow = (i: number, n: number, sp: number) => {
    const c = t * sp + i / n;
    return { f: c % 1, s: Math.floor(c) * 37 + i * 7 };
  };
  if (type === 'ice') {
    // Ventisca: neblina que avanza a ráfagas, líneas de viento y cristales
    const mist: Puff[] = Array.from({ length: 16 }, (_, i) => {
      const { f, s } = flow(i, 16, 0.0019);
      return { x: len * f, y: (rnd(s) - 0.5) * W(f) * 1.5, r: (5 + W(f) * 0.5) * (1 - f ** 5), h: 0.95 - f * 0.55 };
    });
    cloud(p, mist, dustRamp(R), dx * 0.5, dy * 0.5);
    for (let i = 0; i < 9; i++) {
      const { f, s } = flow(i, 9, 0.0032);
      const y = (rnd(s) - 0.5) * W(f) * 1.7;
      strip(p, [[len * f - 26, y * 0.86, 0.3], [len * f, y, 1.6], [len * f + 10, y * 1.05, 0.3]], WHITE);
    }
    for (let i = 0; i < 8; i++) {
      const { f, s } = flow(i, 8, 0.0025);
      drawMotif(p, i % 2 ? 'copos' : 'rombo', type, len * f * 1.06, (rnd(s) - 0.5) * W(f) * 1.9, 4 + rnd(s + 1) * 4, i % 2 ? t * 0.004 : (rnd(s) - 0.5) * 0.6, i, s);
    }
    return;
  }
  if (type === 'water' || type === 'poison') {
    const goo = type === 'poison';
    const n = 18;
    const lay = (k: number, o = 0): Pt[] => Array.from({ length: n + 1 }, (_, i) => {
      const f = i / n;
      return [len * f, Math.sin(f * 7 - t * 0.014) * W(f) * 0.3 * f + dy * W(f) * o, W(f) * k * (1 + 0.16 * Math.sin(f * 17 - t * 0.026)) * (f > 0.86 ? Math.sqrt(Math.max(0, 1 - ((f - 0.86) / 0.14) ** 2)) : 1)];
    });
    strip(p, lay(1), R[1]);
    // Grumos que corren por dentro
    const blobs: Puff[] = Array.from({ length: 12 }, (_, i) => {
      const { f, s } = flow(i, 12, goo ? 0.0016 : 0.0026);
      return { x: len * f, y: (rnd(s) - 0.5) * W(f) * 1.5, r: W(f) * (0.42 + rnd(s + 3) * 0.3) + 3, h: goo ? 0.55 : 0.4 };
    });
    cloud(p, blobs, R, dx * 0.6, dy * 0.6);
    strip(p, lay(0.72, 0.1), R[2]);
    strip(p, lay(0.46, 0.2), R[3]);
    for (let i = 0; i < 6; i++) {
      const { f } = flow(i, 6, goo ? 0.002 : 0.0036);
      const y = Math.sin(f * 7 - t * 0.014) * W(f) * 0.3 * f + (i % 3 - 1) * W(f) * 0.36;
      strip(p, [[len * f, y, 0.4], [len * f + 14, y, goo ? 2.4 : 2], [len * f + 26, y, 0.4]], i % 2 ? R[5] : R[4]);
    }
    for (let i = 0; i < 9; i++) {
      const { f, s } = flow(i, 9, 0.0034);
      const sd = rnd(s) < 0.5 ? -1 : 1;
      const r = (goo ? 4.5 : 3.6) * (1 - f) + 1.4;
      const [x, y] = [len * (0.35 + f * 0.8), sd * (W(0.6) * 0.8 + f * 20)];
      p.ball(x, y, r * 1.3, r * 1.3, goo ? R[2] : R[3]);
      p.ball(x + dx, y + dy, r * 0.75, r * 0.75, goo ? R[4] : R[5]);
    }
    if (!goo) for (let i = 0; i < 7; i++) p.ball(len + rnd(i + Math.floor(t / 60)) * 9 - 3, (i - 3) * W(1) * 0.3, 6.5, 6.5, i % 2 ? R[5] : WHITE);
    return;
  }
  if (type === 'electric') {
    const s = Math.floor(t / 50) * 13;
    for (const [w, c] of [[2, R[2]], [1.2, R[4]], [0.55, WHITE]] as const) for (let i = 0; i < 4; i++) {
      const e = (i / 3 - 0.5) * W(1) * 1.7;
      strip(p, slim(boltLine(4, 0, len * (0.8 + rnd(s + i) * 0.2), e, W(1) * 0.32, s + i * 5, 4.4, 0.25), w), c);
    }
    return;
  }
  // Fuego (y todo lo que arde con otro color): llamas que salen blancas y se enfrían al alejarse
  const n = 34;
  const fire: Puff[] = [];
  const cold: Puff[] = [];
  const sway = (f: number) => Math.sin(f * 7 - t * 0.013) * W(f) * 0.26 * f;
  for (let i = 0; i < n; i++) {
    const { f, s } = flow(i, n, 0.0023);
    const y = (rnd(s) - 0.5) * 2;
    const r = (W(f) * (0.3 + rnd(s + 1) * 0.24) + 2.5) * (f > 0.7 ? 1 - ((f - 0.7) / 0.3) ** 1.5 * 0.95 : 1);
    const q: Puff = { x: len * f * 1.02, y: y * W(f) * 0.62 + sway(f), r, h: clamp(1.3 - f * 1.05 - Math.abs(y) * 0.38) };
    (f > 0.84 && rnd(s + 2) > 0.4 ? cold : fire).push(q);
  }
  if (type === 'fire') cloud(p, cold.map((c) => ({ ...c, x: c.x + 8 })), RAMPS.humo, dx * 0.4, dy * 0.4);
  // Lenguas que se escapan por los lados y por la punta
  for (let i = 0; i < 14; i++) {
    const tip = i < 5;
    const { f, s } = flow(i, 14, tip ? 0.0034 : 0.0024);
    const live = Math.sin(f * Math.PI);
    const sd = i % 2 ? 1 : -1;
    const x = tip ? len * (0.72 + f * 0.16) : len * (0.12 + f * 0.7);
    const u = x / len;
    const l = W(u) * (tip ? 1.7 : 1.35) * (0.7 + rnd(s) * 0.6) * live;
    if (l > 5) lick(p, x, tip ? (i / 2 - 1) * W(u) * 0.5 + sway(u) : sd * W(u) * 0.5 + sway(u), tip ? (i / 2 - 1) * 0.42 : sd * (0.42 + rnd(s + 4) * 0.3), l, W(u) * (tip ? 0.36 : 0.32), R, t * 0.02 + i, u > 0.75 ? 4 : 5);
  }
  cloud(p, fire, R, -0.5, 0);
  if (type === 'dragon') for (const o of [0, Math.PI]) {
    const pts: Pt[] = Array.from({ length: 22 }, (_, i) => { const f = i / 21; return [len * f, Math.sin(f * 13 - t * 0.02 + o) * W(f) * 0.86 + sway(f), (1.2 + 1.8 * f) * (1 + 0.7 * Math.cos(f * 13 - t * 0.02 + o))]; });
    strip(p, slim(pts, 1.9), R[1]);
    strip(p, pts, R[5]);
  }
  // Alma del chorro, que late
  const core = (reach: number, k: number): Pt[] => Array.from({ length: 9 }, (_, i) => { const f = (i / 8) * reach; return [len * f, sway(f) + Math.sin(i * 1.7 - t * 0.03) * 1.5, W(f) * k * (1 - (i / 8) ** 2.2) + 0.3]; });
  strip(p, core(0.5 + 0.06 * Math.sin(t * 0.03), 0.46), R[5]);
  strip(p, core(0.27 + 0.04 * Math.sin(t * 0.04), 0.36), WHITE);
  for (let i = 0; i < 11; i++) {
    const { f, s } = flow(i, 11, 0.003);
    const r = 2.6 * (1 - f) + 0.9;
    p.ball(len * (0.35 + f * 0.95), (rnd(s) - 0.5) * W(1) * (1.3 + f * 1.2), r, r, f < 0.5 ? R[5] : R[3]);
  }
}

/* ───────────── Rayos ───────────── */

/** Cuerpo de un rayo: capas de fuera a dentro, con el canto que ondula. `K`: grosor y tono de cada capa. */
function tube(p: Pen, L: number, H: number, t: number, K: readonly (readonly [number, number])[], wob = 0.1, freq = 0.05) {
  const n = Math.max(6, Math.round(L / 11));
  for (const [k, c] of K) strip(p, Array.from({ length: n + 1 }, (_, i) => {
    const d = (L * i) / n;
    const open = Math.min(1, 0.4 + (d / (H * 1.6)) * 0.6);
    return [d, 0, H * k * open * (1 + wob * Math.sin(d * freq - t * 0.03 + k * 2))] as Pt;
  }), c);
}

/** Boca y golpe del rayo: bola de luz al salir y estrella donde pega. */
function ends(p: Pen, L: number, H: number, t: number, R: Ramp) {
  const b = 1 + 0.1 * Math.sin(t * 0.05);
  p.ball(0, 0, H * 1.18 * b, H * 1.18 * b, R[2]);
  p.ball(0, 0, H * 0.95 * b, H * 0.95 * b, R[4]);
  p.ball(0, 0, H * 0.62, H * 0.62, WHITE);
  const s = Math.floor(t / 55);
  for (let i = 0; i < 9; i++) {
    const a = Math.PI + (rnd(s * 5 + i) - 0.5) * 4;
    const l = H * (1.3 + rnd(s * 3 + i) * 1.3);
    strip(p, [[L, 0, H * 0.34], [L + Math.cos(a) * l, Math.sin(a) * l, 0]], i % 2 ? R[3] : R[4]);
  }
  p.ball(L, 0, H * 1.25 * b, H * 1.25 * b, R[3]);
  p.ball(L, 0, H * 0.92 * b, H * 0.92 * b, R[5]);
  p.ball(L, 0, H * 0.55, H * 0.55, WHITE);
}

/** Aro que abraza el rayo a la altura `d`, media vuelta por detrás y media por delante. */
const hoop = (p: Pen, d: number, H: number, w: number, c: number, front: boolean) => arc(p, d, 0, H * 0.34, H, w, c, front ? -Math.PI / 2 : Math.PI / 2, front ? Math.PI / 2 : Math.PI * 1.5);

/** Rayo de `L` de largo y media altura `H` a lo largo de +x. (dx, dy): luz en este giro. */
export function beam(p: Pen, type: string, L: number, H: number, t: number, dx: number, dy: number, R: Ramp = TYPE_RAMP[type] ?? RAMPS.fuego) {
  const run = (i: number, gap: number, sp: number) => (t * sp + i * gap) % (L + gap);
  switch (type) {
    case 'water': {
      tube(p, L, H * 1.05, t, [[1, R[1]], [0.84, R[2]], [0.58, R[3]]], 0.14, 0.06);
      // Vetas que corren y espuma por los cantos
      for (let i = 0; i < Math.ceil(L / 34); i++) {
        const d = run(i, 34, 0.62);
        const y = (rnd(i * 3) - 0.5) * H * 1.15;
        if (d < L) strip(p, [[d, y, 0.4], [Math.min(L, d + 16), y, 2.6], [Math.min(L, d + 38), y, 0.4]], i % 3 ? R[4] : R[5]);
      }
      const foam: Puff[] = [];
      for (let i = 0; i < Math.ceil(L / 15); i++) {
        const d = run(i, 15, 0.5);
        if (d < L) foam.push({ x: d, y: (i % 2 ? 1 : -1) * H * (0.86 + 0.16 * Math.sin(d * 0.06 + i)), r: H * (0.2 + rnd(i * 7) * 0.2) * Math.min(1, d / 40), h: 0.7 });
      }
      cloud(p, foam, [R[1], R[3], R[4], R[5], R[5], WHITE] as unknown as Ramp, dx * 0.5, dy * 0.5);
      p.ball(0, 0, H * 0.95, H * 0.95, R[4]);
      p.ball(0, 0, H * 0.62, H * 0.62, WHITE);
      const s = Math.floor(t / 55);
      const crash: Puff[] = Array.from({ length: 10 }, (_, i) => ({ x: L + (rnd(s + i) - 0.7) * H * 1.5, y: (rnd(s + i * 5) - 0.5) * H * 3, r: H * (0.4 + rnd(s + i * 3) * 0.35), h: 0.9 }));
      cloud(p, crash, [R[1], R[2], R[3], R[4], R[5], WHITE] as unknown as Ramp, dx * 0.5, dy * 0.5);
      return;
    }
    case 'ice': {
      const n = Math.max(4, Math.round(L / 16));
      const edge = (k: number, o: number): Pt[] => Array.from({ length: n + 1 }, (_, i) => [(L * i) / n, 0, H * k * (i % 2 ? 1.12 : 0.82) * Math.min(1, 0.4 + i * 0.3) + o] as Pt);
      strip(p, edge(1, 0), R[1]);
      strip(p, edge(0.8, 0), R[2]);
      strip(p, edge(0.6, 0), R[3]);
      tube(p, L, H, t, [[0.42, R[4]], [0.22, WHITE]], 0.12);
      // Cristales que nacen en los cantos y se quedan atrás
      for (let i = 0; i < Math.ceil(L / 26); i++) {
        const d = 14 + i * 26 + rnd(i) * 10;
        if (d > L - 6) break;
        const u = (t * 0.0022 + rnd(i * 3)) % 1;
        const l = H * (0.7 + rnd(i * 5) * 0.8) * Math.sin(u * Math.PI);
        const sd = i % 2 ? 1 : -1;
        if (l > 3) {
          p.tri(d - 5, sd * H * 0.6, d + 7, sd * H * 0.6, d + 8, sd * (H * 0.8 + l), R[1]);
          p.tri(d - 2.5, sd * H * 0.6, d + 2.5, sd * H * 0.6, d + 7, sd * (H * 0.8 + l * 0.86), sd * dy > 0 ? R[4] : R[2]);
          p.tri(d + 2, sd * H * 0.6, d + 5.5, sd * H * 0.6, d + 7, sd * (H * 0.8 + l * 0.86), sd * dy > 0 ? R[5] : R[3]);
        }
      }
      ends(p, L, H * 0.85, t, R);
      for (let i = 0; i < 6; i++) drawMotif(p, 'rombo', type, L + (rnd(i) - 0.3) * H * 0.8, (i - 2.5) * H * 0.55, H * 0.62, (i - 2.5) * 0.5, i, i);
      return;
    }
    case 'electric': {
      const s = Math.floor(t / 45) * 11;
      tube(p, L, H * 0.8, t, [[1, R[2]], [0.78, R[3]], [0.54, R[4]], [0.28, WHITE]], 0.2, 0.09);
      const arcs: Pt[][] = [];
      for (let i = 0; i < 2; i++) arcs.push(boltLine(0, 0, L, (rnd(s + i) - 0.5) * H, H * 1.15, s + i * 7, 2.6, 0.9));
      for (let i = 0; i < Math.ceil(L / 80); i++) {
        const d = rnd(s + i * 3) * L;
        const sd = i % 2 ? 1 : -1;
        const l = H * (1 + rnd(s + i * 5));
        arcs.push(boltLine(d, sd * H * 0.5, d + l * 0.8, sd * (H * 0.6 + l), l * 0.22, s + i, 2.4, 0.1));
      }
      for (const [w, c] of [[2, R[1]], [1.2, R[4]], [0.5, WHITE]] as const) for (const a of arcs) strip(p, slim(a, w), c);
      ends(p, L, H, t, R);
      return;
    }
    case 'grass': {
      const Y = RAMPS.voltio;
      for (let i = 0; i < Math.ceil(L / 64) + 1; i++) hoop(p, run(i, 64, 0.3), H * 1.35, 4, R[2], false);
      tube(p, L, H, t, [[1, R[2]], [0.86, R[3]], [0.68, R[4]], [0.5, Y[5]], [0.3, WHITE]], 0.07);
      for (let i = 0; i < Math.ceil(L / 64) + 1; i++) {
        const d = run(i, 64, 0.3);
        if (d > L) continue;
        hoop(p, d, H * 1.35, 4.4, R[2], true);
        hoop(p, d, H * 1.35, 2.2, R[5], true);
      }
      for (let i = 0; i < Math.ceil(L / 46); i++) {
        const d = run(i, 46, 0.36);
        if (d < L) drawMotif(p, 'hojas', type, d, Math.sin(d * 0.03 + i * 2.1) * H * 1.4, 7, t * 0.004 + i, Math.floor(t / 80) + i, i);
      }
      ends(p, L, H * 1.05, t, [R[0], R[1], R[3], R[4], Y[5], WHITE]);
      return;
    }
    case 'psychic': {
      // Anillos de colores que viajan
      const C = [RAMPS.rosa[3], RAMPS.violeta[3], RAMPS.agua[4], RAMPS.hada[4]];
      tube(p, L, H * 0.62, t, [[1, R[1]], [0.8, R[2]], [0.5, R[4]], [0.24, WHITE]], 0.16);
      const gap = 17;
      const off = (t * 0.22) % (gap * C.length);
      for (let i = Math.ceil(L / gap) + C.length; i >= 0; i--) {
        const d = i * gap + off - gap * C.length;
        if (d < 0 || d > L) continue;
        const h = H * (0.72 + 0.4 * Math.min(1, d / 90)) * (1 + 0.1 * Math.sin(d * 0.08));
        const c = C[i % C.length];
        arc(p, d, 0, h * 0.4, h, 4.4, R[0]);
        arc(p, d, 0, h * 0.4, h, 2.7, c);
      }
      ends(p, L, H * 0.85, t, R);
      return;
    }
    case 'ghost': case 'dark': {
      // Haz de sombra con lenguas que se arrastran hacia atrás
      for (let i = 0; i < Math.ceil(L / 22); i++) {
        const d = run(i, 22, 0.34);
        if (d > L || d < 16) continue;
        const sd = i % 2 ? 1 : -1;
        lick(p, d, sd * H * 0.6, Math.PI - sd * 0.55, H * (1.5 + rnd(i) * 0.9), H * 0.42, [R[0], R[1], R[2], R[3], R[4], R[5]], t * 0.02 + i, 4);
      }
      tube(p, L, H, t, [[1, R[1]], [0.8, R[0]]], 0.14);
      for (const s of [0, Math.PI]) strip(p, Array.from({ length: Math.ceil(L / 8) + 1 }, (_, i) => [Math.min(L, i * 8), Math.sin(i * 0.5 - t * 0.022 + s) * H * 0.5, 2.6] as Pt), s ? R[3] : R[4]);
      strip(p, [[0, 0, H * 0.16], [L, 0, H * 0.16]], R[5]);
      ends(p, L, H * 0.9, t, [R[0], R[0], R[1], R[2], R[4], R[5]]);
      return;
    }
    case 'dragon': {
      // Pulso: ondas de choque en punta que avanzan sobre un haz en doble hélice
      tube(p, L, H * 0.8, t, [[1, R[1]], [0.82, R[2]], [0.56, R[3]], [0.32, R[4]], [0.15, WHITE]], 0.14);
      for (const s of [0, Math.PI]) {
        const pts: Pt[] = Array.from({ length: Math.ceil(L / 7) + 1 }, (_, i) => [Math.min(L, i * 7), Math.sin(i * 0.42 - t * 0.024 + s) * H * 0.95, 2.4 + Math.cos(i * 0.42 - t * 0.024 + s) * 1.3]);
        strip(p, slim(pts, 1.8), R[1]);
        strip(p, pts, R[5]);
      }
      for (let i = 0; i < Math.ceil(L / 92) + 1; i++) {
        const d = run(i, 92, 0.42);
        if (d > L) continue;
        const h = H * 1.5;
        const v = (k: number): Pt[] => [[d - 20, -h, 0], [d, -h * 0.55, 5 * k], [d + 13, 0, 7 * k], [d, h * 0.55, 5 * k], [d - 20, h, 0]];
        strip(p, v(1.5), R[1]);
        strip(p, v(1), R[4]);
        strip(p, v(0.45), WHITE);
      }
      ends(p, L, H, t, R);
      return;
    }
    case 'steel': {
      tube(p, L, H, t, [[1, R[1]], [0.86, R[2]], [0.7, R[3]], [0.5, R[4]], [0.3, WHITE]], 0.03);
      // Reflejos que barren y destellos
      for (let i = 0; i < Math.ceil(L / 74); i++) {
        const d = run(i, 74, 0.7);
        if (d < L - 14) for (const o of [0, 10]) p.tri(d + o, H * 0.82, d + o + 5, H * 0.82, d + o + 13, -H * 0.82, WHITE);
      }
      for (const s of [-1, 1]) strip(p, [[H, s * H * 1.32, 1.5], [L * 0.9, s * H * 1.1, 1.5]], R[5]);
      ends(p, L, H, t, R);
      for (let i = 0; i < 5; i++) {
        const u = (t * 0.0026 + i * 0.21) % 1;
        glint(p, rnd(i + Math.floor(t * 0.0026 + i * 0.21) * 7) * L, (rnd(i * 5) - 0.5) * H * 2.4, H * 0.62 * Math.sin(u * Math.PI), WHITE);
      }
      return;
    }
    case 'normal': {
      // Hiperrayo: haz enorme de oro y fuego con hebras que se trenzan
      const F = RAMPS.fuego;
      tube(p, L, H * 1.04, t, [[1, F[1]], [0.88, F[2]], [0.74, F[3]], [0.58, F[4]], [0.4, F[5]], [0.24, WHITE]], 0.09);
      for (let k = 0; k < 3; k++) {
        const pts: Pt[] = Array.from({ length: Math.ceil(L / 8) + 1 }, (_, i) => [Math.min(L, i * 8), Math.sin(i * 0.36 - t * 0.026 + (k * TAU) / 3) * H * 0.82, 1.6 + 1.4 * Math.cos(i * 0.36 - t * 0.026 + (k * TAU) / 3)]);
        strip(p, pts.map(([x, y, h]) => [x, y, Math.max(0.2, h)] as Pt), k ? F[4] : WHITE);
      }
      for (let i = 0; i < 12; i++) {
        const d = run(i, L / 11, 0.66);
        const y = (i % 2 ? 1 : -1) * H * (1.05 + rnd(i * 3) * 0.5);
        if (d < L) strip(p, [[d - 20, y, 0.2], [d, y, 2.2], [d + 6, y, 0.2]], i % 3 ? F[4] : WHITE);
      }
      ends(p, L, H * 1.05, t, F);
      return;
    }
    default: {
      // Llamarada recta: cuerpo ardiente con lenguas en los cantos
      for (let i = 0; i < Math.ceil(L / 20); i++) {
        const d = run(i, 20, 0.36);
        if (d > L || d < 14) continue;
        const sd = i % 2 ? 1 : -1;
        lick(p, d, sd * H * 0.55, Math.PI - sd * 0.6, H * (1.2 + rnd(i) * 0.7), H * 0.4, R, t * 0.02 + i, 4);
      }
      tube(p, L, H, t, [[1, R[1]], [0.84, R[2]], [0.66, R[3]], [0.46, R[4]], [0.26, WHITE]], 0.13);
      for (const s of [0, Math.PI]) strip(p, Array.from({ length: Math.ceil(L / 8) + 1 }, (_, i) => [Math.min(L, i * 8), Math.sin(i * 0.4 - t * 0.024 + s) * H * 0.6, 1.8] as Pt), R[5]);
      ends(p, L, H, t, R);
    }
  }
}
