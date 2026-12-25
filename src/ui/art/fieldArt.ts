// Ataques de terreno en píxel: olas, muros de llamas, tornados, temblores, géiseres, pinchos, minas y embestidas. Cada
// función pinta un instante; el lápiz ya viene colocado (los de suelo, centrados en (0, 0)).
import { arc, cloud, facets, glint, lump, type P2, type Pen, poly, type Pt, type Puff, rnd, slim, strip, TAU } from './cel';
import { lick } from './beamArt';
import { drawMotif } from './motifArt';
import { dustRamp, RAMPS, type Ramp, TYPE_RAMP } from './pixelPalette';

const clamp = (v: number) => Math.max(0, Math.min(1, v));
const out = (k: number) => 1 - (1 - k) ** 3;
const back = (k: number) => 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2;
const WHITE = 0xffffff;
const rampOf = (type: string): Ramp => TYPE_RAMP[type] ?? RAMPS.fuego;

/** Pincho de roca o cristal con dos caras y filo de luz; (x, y) es la base. */
export function spire(p: Pen, x: number, y: number, h: number, w: number, R: Ramp, lean = 0) {
  if (h < 3) return;
  const [tx, ty] = [x + lean, y - h];
  p.ball(x, y + 1, w * 1.25, w * 0.45, R[1]);
  p.tri(tx, ty - 2, x - w - 1.5, y + 1, x + w + 1.5, y + 1, R[0]);
  p.tri(tx, ty, x - w, y - w * 0.1, x + w * 0.2, y + w * 0.4, R[4]);
  p.tri(tx, ty, x + w * 0.2, y + w * 0.4, x + w, y - w * 0.1, R[2]);
  p.tri(tx, ty, x - w, y - w * 0.1, x - w * 0.42, y + w * 0.12, R[5]);
  p.tri(tx, ty, x + w * 0.62, y + w * 0.1, x + w, y - w * 0.1, R[1]);
}

/** Llama de pie, para muros y charcos de fuego: (x, y) es la base. */
export function blaze(p: Pen, x: number, y: number, h: number, w: number, R: Ramp, t: number, seed: number) {
  const f = t * 0.014 + seed * 2.3;
  const hh = h * (0.86 + 0.18 * Math.sin(f * 1.7));
  lick(p, x - w * 0.5, y, -Math.PI / 2 - 0.22, hh * 0.68, w * 0.62, R, f + 1, 4);
  lick(p, x + w * 0.5, y, -Math.PI / 2 + 0.22, hh * 0.72, w * 0.62, R, f + 2.6, 4);
  lick(p, x, y + 2, -Math.PI / 2, hh, w, R, f, 5);
  p.ball(x, y, w * 0.5, w * 0.36, R[5]);
}

/* ───────────── Olas y muros ───────────── */

/**
 * Muro que avanza: fila de `n` puntos de A a B, hacia (dx, dy). Agua: ola con cresta de espuma; fuego: llamas en fila;
 * hielo, viento y hada: ráfagas; roca: polvareda.
 */
export function wall(p: Pen, type: string, A: P2, B: P2, dx: number, dy: number, t: number, a = 1) {
  const R = rampOf(type);
  const len = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1;
  const on = (f: number, o: number): P2 => [A[0] + (B[0] - A[0]) * f + dx * o, A[1] + (B[1] - A[1]) * f + dy * o];
  const bow = (f: number) => Math.sin(f * Math.PI) ** 0.6;
  const n = Math.max(8, Math.round(len / 13));
  if (type === 'fire' || type === 'dragon') {
    const base: Pt[] = Array.from({ length: n + 1 }, (_, i) => [...on(i / n, bow(i / n) * 8 - 6), 9 * bow(i / n) * a + 0.5] as Pt);
    strip(p, base, R[1]);
    strip(p, slim(base, 0.6), R[2]);
    const row = Array.from({ length: Math.round(len / 17) + 1 }, (_, i, l = Math.round(len / 17)) => { const f = l ? i / l : 0.5; const [x, y] = on(f, bow(f) * 10); return { x, y: y + 8, f, i }; }).sort((u, v) => u.y - v.y);
    for (const q of row) blaze(p, q.x, q.y, (34 + 22 * bow(q.f)) * a, 11 * a + 1, R, t, q.i);
    for (let i = 0; i < 9; i++) {
      const c = t * 0.0018 + i * 0.37;
      const [x, y] = on(rnd(i * 3 + Math.floor(c)), -14);
      const r = 2.6 * (1 - (c % 1)) * a;
      p.ball(x + Math.sin(c * 5) * 6, y - 20 - (c % 1) * 46, r, r, i % 2 ? R[4] : R[3]);
    }
    return;
  }
  if (type === 'water' || type === 'poison') {
    // Capas: cola oscura, lomo, cara clara y cresta de espuma que rompe hacia delante
    const lay = (back0: number, half: number, ph: number): Pt[] => Array.from({ length: n + 1 }, (_, i) => {
      const f = i / n;
      return [...on(f, bow(f) * 18 - back0 + Math.sin(f * 8 + t * 0.01 + ph) * 3), half * (0.3 + 0.7 * bow(f)) * a + 0.4] as Pt;
    });
    strip(p, lay(30, 26, 0), R[1]);
    strip(p, lay(20, 22, 0.5), R[2]);
    strip(p, lay(9, 14, 1), R[3]);
    strip(p, lay(1, 7.5, 1.4), R[4]);
    // Vetas de espuma en el lomo
    for (const [b, w, ph] of [[18, 1.7, 2], [31, 1.6, 3.4], [42, 1.3, 5]] as const) {
      const v = lay(b, w, ph);
      const cut = Math.floor(t / 90) % 4;
      for (let i = cut; i < v.length - 1; i += 4) strip(p, v.slice(i, i + 3), b === 18 ? R[5] : R[4]);
    }
    const foam: Puff[] = Array.from({ length: Math.round(len / 9) + 1 }, (_, i, l = Math.round(len / 9)) => {
      const f = l ? i / l : 0.5;
      const [x, y] = on(f, bow(f) * 18 + 7 + Math.sin(i * 1.9 + t * 0.013) * 3.5);
      return { x, y: y - 3, r: (5 + 4.5 * rnd(i * 3 + Math.floor(t / 110))) * (0.45 + 0.55 * bow(f)) * a, h: 1 };
    });
    cloud(p, foam, type === 'water' ? [R[1], R[3], R[4], R[5], WHITE, WHITE] : [R[1], R[2], R[3], R[4], R[5], WHITE], -0.3, -0.6);
    for (let i = 0; i < Math.round(len / 16); i++) {
      const c = t * 0.0026 + i * 0.61;
      const h = c % 1;
      const s = Math.floor(c) * 13 + i;
      const [x, y] = on(rnd(s), 22 + h * 20);
      const r = 3.4 * (1 - h * 0.6) * a;
      const yy = y - Math.sin(h * Math.PI) * 22;
      p.ball(x, yy, r * 1.35, r * 1.35, R[2]);
      p.ball(x - 0.6, yy - 0.8, r * 0.8, r * 0.8, R[5]);
    }
    return;
  }
  if (type === 'rock' || type === 'ground') {
    const dust: Puff[] = Array.from({ length: Math.round(len / 11) }, (_, i) => {
      const c = t * 0.0022 + i * 0.43;
      const h = c % 1;
      const s = Math.floor(c) * 11 + i;
      const [x, y] = on(rnd(s), -10 - h * 42);
      return { x, y: y + 9 - h * 10, r: (9 + rnd(s + 1) * 7) * (1 - h * 0.75) * a, h: 0.72 - h * 0.6 };
    });
    cloud(p, dust, dustRamp(R), -0.3, -0.6);
    return;
  }
  // Ráfaga: cintas de viento paralelas que ondulan, con lo que arrastran
  const wind = type === 'ice' ? RAMPS.hielo : type === 'fairy' ? RAMPS.hada : R;
  if (type === 'ice') cloud(p, Array.from({ length: Math.round(len / 13) }, (_, i, l = Math.round(len / 13)) => { const f = (i + 0.5) / l; const [x, y] = on(f, bow(f) * 14 - 14 + Math.sin(i * 2 + t * 0.008) * 5); return { x, y, r: (11 + rnd(i) * 7) * bow(f) * a, h: 0.8 }; }), [wind[1], wind[2], wind[3], wind[4], wind[5], WHITE], -0.3, -0.6);
  for (const [b, w, c, ph] of [[34, 3, 1, 4], [22, 5, 2, 2.6], [8, 8, 3, 1.2], [2, 4.5, 5, 0]] as const) {
    const pts: Pt[] = Array.from({ length: n + 1 }, (_, i) => {
      const f = i / n;
      const s = Math.sin(f * 7 + t * 0.013 + ph);
      return [...on(f, bow(f) * 22 - b + s * 5), w * bow(f) * (0.75 + 0.25 * s) * a + 0.3] as Pt;
    });
    if (c === 3 || c === 2) strip(p, slim(pts, 1.4), wind[1]);
    strip(p, pts, wind[c]);
  }
  const what = type === 'ice' ? (['copos', 'rombo'] as const) : type === 'fairy' ? ([undefined, 'corazones'] as const) : ([undefined, 'plumas'] as const);
  for (let i = 0; i < Math.round(len / 24) + 2; i++) {
    const c = t * 0.0018 + i * 0.39;
    const h = c % 1;
    const s = Math.floor(c) * 7 + i;
    const [x, y] = on(rnd(s), 26 - h * 62);
    drawMotif(p, what[i % 2], type, x, y - 4 - Math.sin(h * Math.PI) * 12, (type === 'flying' && i % 2 === 0 ? 5 : 7) * Math.sin(Math.min(1, h * 1.1) * Math.PI) * a + 1, Math.atan2(dy, dx) + Math.sin(c * 4) * 0.6, Math.floor(t / 80) + i, s);
  }
}

/* ───────────── Remolinos ───────────── */

/** Remolino de radio `r`: tornado de viento, de fuego o de dragón, o torbellino de agua en el suelo. */
export function twister(p: Pen, type: string, r: number, t: number) {
  const R = rampOf(type);
  if (type === 'water') {
    const sq = 0.66;
    p.ball(0, 3, r * 1.02, r * sq * 1.02, R[0]);
    p.ball(0, 0, r, r * sq, R[1]);
    p.ball(0, 1, r * 0.82, r * sq * 0.82, R[2]);
    p.ball(0, 3, r * 0.5, r * sq * 0.5, R[1]);
    p.ball(0, 5, r * 0.24, r * sq * 0.24, R[0]);
    for (let i = 0; i < 5; i++) {
      const pts = (k: number, w: number): Pt[] => Array.from({ length: 16 }, (_, j) => {
        const u = j / 15;
        const a = (i / 5) * TAU + t * 0.006 + u * 3.1;
        const d = r * (0.98 - u * 0.78) * k;
        return [Math.cos(a) * d, Math.sin(a) * d * sq + u * 4, w * (1 - u * 0.75) * Math.sin(Math.min(1, u * 5 + 0.3) * Math.PI * 0.5)] as Pt;
      });
      strip(p, pts(1, r * 0.075), R[3]);
      strip(p, pts(1.02, r * 0.045), R[4]);
      strip(p, pts(1.04, r * 0.02), WHITE);
    }
    // Reborde de espuma y salpicones
    cloud(p, Array.from({ length: 18 }, (_, i) => { const a = (i / 18) * TAU + t * 0.004; return { x: Math.cos(a) * r, y: Math.sin(a) * r * sq, r: r * (0.05 + rnd(i + Math.floor(t / 120)) * 0.06), h: 1 }; }), [R[1], R[3], R[4], R[5], WHITE, WHITE], -0.3, -0.5);
    for (let i = 0; i < 7; i++) {
      const c = t * 0.0022 + i * 0.31;
      const h = c % 1;
      const a = rnd(Math.floor(c) * 5 + i) * TAU;
      const s = 3.8 * (1 - h * 0.6);
      const [x, y] = [Math.cos(a) * r * (0.85 + h * 0.25), Math.sin(a) * r * sq * 0.9 - Math.sin(h * Math.PI) * 34];
      p.ball(x, y, s * 1.3, s * 1.3, R[2]);
      p.ball(x - 1, y - 1, s * 0.75, s * 0.75, R[5]);
    }
    return;
  }
  const hot = type === 'fire' || type === 'dragon';
  const N = 13;
  const H = r * 1.55;
  const ring = (k: number) => {
    const f = k / (N - 1);
    const rx = r * (0.17 + 0.2 * f + 0.56 * f ** 2.2);
    return { f, rx, ry: rx * 0.34, x: Math.sin(t * 0.0036 + f * 3.2) * r * 0.13 * f, y: -f * H };
  };
  // Polvo que levanta en la base
  const D: Ramp = hot ? R : RAMPS.tierra;
  cloud(p, Array.from({ length: 11 }, (_, i) => { const a = (i / 11) * TAU + t * 0.009; return { x: Math.cos(a) * r * 0.52, y: 3 + Math.sin(a) * r * 0.2, r: r * (0.11 + 0.05 * Math.sin(i * 2 + t * 0.01)), h: 0.6 }; }), hot ? D : [D[0], D[3], D[4], D[5], D[5], D[5]], -0.3, -0.6);
  // Vueltas de viento apiladas: cada una es una cinta que asoma por detrás, cruza por delante y deja ver el hueco
  const coil = (k: number, front: boolean) => {
    const q = ring(k);
    const w = r * (0.045 + 0.05 * q.f);
    const wob = Math.sin(t * 0.011 + k * 1.7) * q.rx * 0.07;
    const [x, y, rx] = [q.x + wob, q.y + (front ? w * 0.35 : 0), q.rx * (1 + 0.05 * Math.sin(k * 2.3))];
    if (!front) return arc(p, x, y, rx, q.ry, w * 1.4, k % 2 ? R[1] : R[0], Math.PI - 0.1, TAU + 0.1);
    arc(p, x, y, rx, q.ry, w * 1.55, R[1], -0.12, Math.PI + 0.12);
    arc(p, x, y - w * 0.3, rx, q.ry, w * 1.15, R[2], -0.05, Math.PI + 0.05);
    arc(p, x, y - w * 0.45, rx, q.ry, w * 0.9, R[3], 0.75, Math.PI + 0.02, true);
    // Brillo que corre con el giro
    const h = (t * 0.013 + k * 0.85) % TAU;
    const from = Math.max(0.1, h - 1.7);
    const to = Math.min(Math.PI - 0.05, h);
    if (to - from > 0.15) {
      arc(p, x, y - w * 0.5, rx, q.ry, w * 0.72, R[4], from, to, true);
      arc(p, x, y - w * 0.6, rx, q.ry, w * 0.34, WHITE, from + 0.1, to, true);
    }
  };
  for (let k = N - 1; k >= 0; k--) coil(k, false);
  for (let k = 0; k < N; k++) coil(k, true);
  // Jirones que se sueltan de la boca
  const top = ring(N - 1);
  for (let i = 0; i < 4; i++) {
    const c = t * 0.009 + i * 1.6;
    const d = 1.12 + 0.1 * Math.sin(t * 0.006 + i);
    arc(p, top.x, top.y - r * 0.05 + (i % 2) * r * 0.08, top.rx * d, top.ry * d, r * 0.03, i % 2 ? R[4] : R[5], c, c + 1.1, true);
  }
  if (hot) for (let i = 0; i < 9; i++) {
    const c = (t * 0.0011 + i / 9) % 1;
    const q = ring(c * (N - 1));
    const a = t * 0.01 + i * 2.2;
    if (Math.sin(a) > -0.5) lick(p, q.x + Math.cos(a) * q.rx * 0.95, q.y + Math.sin(a) * q.ry, Math.cos(a) > 0 ? -0.9 : -2.24, r * (0.26 + 0.12 * Math.sin(i + t * 0.01)), r * 0.09, R, t * 0.02 + i, 5);
  }
  for (let i = 0; i < 8; i++) {
    const a = t * 0.0095 + i * 0.85;
    const f = 0.15 + ((i * 0.37) % 0.85);
    const q = ring(f * (N - 1));
    const [x, y] = [q.x + Math.cos(a) * q.rx * 1.28, q.y + Math.sin(a) * q.ry * 1.3];
    if (hot) p.ball(x, y, 2.8, 2.8, i % 2 ? R[5] : R[4]);
    else drawMotif(p, i % 2 ? 'terrones' : 'plumas', i % 2 ? 'ground' : 'flying', x, y, i % 2 ? 4.5 : 7, a, i, i);
  }
}

/* ───────────── Temblores ───────────── */

/** Onda de tierra: anillo a radio `r` (avance `k`, 0-1) con losas que se levantan, o su versión de veneno y de sonido. */
export function tremor(p: Pen, type: string, r: number, k: number, spikes: readonly number[], t: number) {
  const R = rampOf(type);
  const sq = 0.65;
  const a = 1 - k;
  if (type === 'dark' || type === 'normal' || type === 'fairy' || type === 'psychic' || type === 'flying' || type === 'steel') {
    // Onda de sonido o de choque: tres aros que ondulan
    const S = type === 'normal' ? RAMPS.fuego : R;
    for (const [q, w] of [[0.56, 0.6], [0.78, 0.8], [1, 1]] as const) {
      const n = 48;
      const half = (6 + r * 0.05) * w * (0.35 + 0.65 * a);
      const pts: Pt[] = Array.from({ length: n + 1 }, (_, i) => {
        const b = (i / n) * TAU;
        const d = r * q * (1 + 0.035 * Math.sin(b * 9 + t * 0.02));
        return [Math.cos(b) * d, Math.sin(b) * d * sq, half];
      });
      strip(p, slim(pts, 1.35), S[1]);
      strip(p, pts, S[2]);
      strip(p, slim(pts, 0.62), S[4]);
      if (q === 1) strip(p, slim(pts, 0.26), WHITE);
    }
    return;
  }
  if (type === 'poison') {
    const n = 40;
    const pts: Pt[] = Array.from({ length: n + 1 }, (_, i) => { const b = (i / n) * TAU; const d = r * (1 + 0.03 * Math.sin(b * 7 + t * 0.012)); return [Math.cos(b) * d, Math.sin(b) * d * sq, 5 + r * 0.07 * (0.4 + a)]; });
    strip(p, slim(pts, 1.25), R[1]);
    strip(p, pts, R[2]);
    strip(p, slim(pts, 0.45, 0, -2), R[4]);
    cloud(p, Array.from({ length: 22 }, (_, i) => { const b = (i / 22) * TAU + rnd(i); return { x: Math.cos(b) * r, y: Math.sin(b) * r * sq - 3, r: (5 + rnd(i + Math.floor(t / 90)) * 9) * (0.4 + a * 0.6), h: 0.75 }; }).sort((u, v) => u.y - v.y), R);
    for (let i = 0; i < 9; i++) { const b = (i / 9) * TAU + 0.4; drawMotif(p, 'burbujas', type, Math.cos(b) * r * 0.86, Math.sin(b) * r * sq * 0.86 - 14 - k * 22, 5 + rnd(i) * 4, 0, i + Math.floor(t / 90), i); }
    return;
  }
  // Suelo hundido detrás de la onda, con grietas
  arc(p, 0, 0, r * 0.93, r * 0.93 * sq, 4 + r * 0.05 * a, R[1]);
  arc(p, 0, 0, r * 0.8, r * 0.8 * sq, 2.4 * a + 0.4, R[2]);
  const slabs = Math.max(12, Math.min(26, Math.round(r / 7)));
  const list = Array.from({ length: slabs }, (_, i) => ({ b: (i / slabs) * TAU + rnd(i) * 0.2, i })).sort((u, v) => Math.sin(u.b) - Math.sin(v.b));
  const up = k < 0.82 ? 1 : (1 - k) / 0.18;
  for (const { b, i } of list) {
    const [x, y] = [Math.cos(b) * r, Math.sin(b) * r * sq];
    const h = (10 + rnd(i * 3) * 12) * up * (0.6 + 0.4 * a);
    const w = Math.min(15, (r * TAU) / slabs / 2.1);
    // Losa: tapa clara, canto oscuro, algo inclinada
    const tilt = (rnd(i * 5) - 0.5) * 6;
    poly(p, [[x - w, y - h * 0.45 + tilt], [x + w * 0.8, y - h * 0.7 - tilt], [x + w, y + 5], [x - w * 0.9, y + 6]], R[1], 1, x, y);
    poly(p, [[x - w, y - h * 0.45 + tilt], [x - w * 0.2, y - h - 2], [x + w * 0.8, y - h * 0.7 - tilt], [x + w * 0.1, y - h * 0.25]], R[4], 1, x, y - h * 0.55);
    p.tri(x - w, y - h * 0.45 + tilt, x + w * 0.1, y - h * 0.25, x - w * 0.9, y + 6, R[3]);
    p.tri(x + w * 0.1, y - h * 0.25, x + w * 0.1, y + 5, x - w * 0.9, y + 6, R[2]);
  }
  for (const s of [...spikes].sort((u, v) => Math.sin(u) - Math.sin(v))) spire(p, Math.cos(s) * r, Math.sin(s) * r * sq + 2, (26 + 18 * Math.abs(Math.sin(s * 3))) * up, 8, R, Math.cos(s) * 11);
  cloud(p, Array.from({ length: 14 }, (_, i) => { const b = (i / 14) * TAU + rnd(i * 7); return { x: Math.cos(b) * r * 0.97, y: Math.sin(b) * r * sq * 0.97 + 5, r: (4 + rnd(i) * 6) * (0.3 + a * 0.7), h: 0.7 }; }), [R[0], R[3], R[4], R[5], R[5], R[5]], -0.3, -0.6);
}

/* ───────────── Erupciones ───────────── */

/** Columna que brota: lava, agua o energía según el tipo; en roca y tierra, un pincho enorme con su polvareda. `k`: 0-1. */
export function column(p: Pen, type: string, h: number, w0: number, k: number, t: number, seed: number) {
  let w = w0;
  const R = rampOf(type);
  const fall = clamp((k - 0.5) / 0.5);
  if (type === 'rock' || type === 'ground' || type === 'ice' || type === 'steel') {
    const up = (k < 0.3 ? back(k / 0.3) : 1) * (1 - fall ** 2);
    const dust: Ramp = type === 'ice' ? [R[1], R[2], R[3], R[4], R[5], WHITE] : [R[0], R[3], R[4], R[5], R[5], R[5]];
    for (const [x, s, l] of [[-w * 0.95, 0.52, -9], [w * 0.95, 0.58, 9]] as const) spire(p, x, -2, h * s * up, w * 0.36, R, l);
    spire(p, 0, 4, h * up, w * 0.6, R, (rnd(seed) - 0.5) * 12);
    for (const [x, s, l] of [[-w * 0.55, 0.34, -7], [w * 0.5, 0.4, 7]] as const) spire(p, x, 9, h * s * up, w * 0.3, R, l);
    cloud(p, Array.from({ length: 9 }, (_, i) => { const a = (i / 9) * TAU + rnd(seed + i); const d = w * (0.7 + out(k) * 0.95); return { x: Math.cos(a) * d, y: 6 + Math.sin(a) * d * 0.4 - k * 6, r: w * (0.3 + rnd(seed + i * 3) * 0.16) * (1 - k ** 2), h: 0.75 - k * 0.6 }; }), dust, -0.3, -0.6);
    for (let i = 0; i < 6; i++) { const a = -Math.PI * (0.15 + (0.7 * i) / 5); const d = h * 0.75 * out(k); drawMotif(p, type === 'ground' ? 'terrones' : type === 'rock' ? 'rocas' : 'rombo', type, Math.cos(a) * d, Math.sin(a) * d + k * k * h * 0.9, 6.5 * (1 - k * 0.7), k * 9 + i, i, seed + i); }
    return;
  }
  if (type === 'electric') return;
  const hh = h * 1.1 * out(Math.min(1, k * 3));
  const s = 1 - fall ** 1.5;
  const liquid = type === 'water' || type === 'poison';
  w *= 0.62;
  const lay = (q: number, sway: number, ph: number): Pt[] => Array.from({ length: 11 }, (_, i) => {
    const f = i / 10;
    return [Math.sin(f * 5 - t * 0.016 + ph) * sway * f, -hh * f + 4, w * q * s * (0.62 + 0.42 * f + 0.1 * Math.sin(f * 11 - t * 0.03)) + 0.3];
  });
  p.ball(0, 3, w * 1.5 * (0.5 + 0.5 * out(k)) * s, w * 0.6 * s, R[1]);
  p.ball(0, 2, w * 1.15 * s, w * 0.42 * s, R[3]);
  strip(p, lay(0.86, 4, 0), R[1]);
  strip(p, lay(0.68, 4, 0.2), R[2]);
  strip(p, lay(0.46, 5, 0.5), R[3]);
  strip(p, lay(0.26, 6, 0.9), R[4]);
  strip(p, lay(0.12, 6, 1.2), liquid ? WHITE : R[5]);
  // Copa: se abre arriba y gotea
  const crown: Puff[] = Array.from({ length: 9 }, (_, i) => { const u = (i - 4) / 4; return { x: u * w * (0.95 + fall * 0.9), y: -hh + Math.abs(u) ** 1.5 * w * 0.6 + fall * Math.abs(u) * h * 0.4, r: w * (0.42 - Math.abs(u) * 0.13 + 0.07 * rnd(i + Math.floor(t / 70))) * s, h: 1.1 - fall * 0.9 - Math.abs(u) * 0.35 }; });
  cloud(p, crown, liquid ? [R[1], R[2], R[3], R[4], R[5], WHITE] : R, -0.2, 0.3);
  if (!liquid) for (let i = 0; i < 6; i++) lick(p, (i - 2.5) * w * 0.34, -hh + 3, -Math.PI / 2 + (i - 2.5) * 0.3, w * 1.25 * s, w * 0.22, R, t * 0.02 + i, 5);
  for (let i = 0; i < 7; i++) {
    const u = clamp(k * 1.3 - rnd(seed + i) * 0.2);
    const a = -Math.PI / 2 + (i - 3) * 0.3;
    const d = h * 0.9 * out(u);
    const r = 4.4 * (1 - u) + 0.6;
    const [x, y] = [Math.cos(a) * d * 0.8, -h * 0.5 + Math.sin(a) * d * 0.7 + u * u * h * 0.95];
    p.ball(x, y, r * 1.35, r * 1.35, R[2]);
    p.ball(x - 0.7, y - 0.7, r * 0.8, r * 0.8, R[5]);
  }
}

/* ───────────── Minas ───────────── */

/** Sello en el suelo: aro doble que gira, con marcas. Es la zona de peligro de una mina. */
export function seal(p: Pen, r: number, R: Ramp, t: number, a = 1) {
  const sq = 0.6;
  const beat = 0.5 + 0.5 * Math.sin(t * 0.007);
  p.ball(0, 0, r, r * sq, R[3], 0.2 + 0.1 * beat);
  for (let i = 0; i < 10; i++) {
    const b = t * 0.0011 + (i / 10) * TAU;
    arc(p, 0, 0, r, r * sq, 3.6 * a, R[1], b, b + 0.46);
    arc(p, 0, 0, r, r * sq, 2 * a, R[4], b, b + 0.44);
  }
  arc(p, 0, 0, r * 0.72, r * 0.72 * sq, 1.5 * a, R[3]);
  for (let i = 0; i < 6; i++) {
    const b = -t * 0.0016 + (i / 6) * TAU;
    const [x, y] = [Math.cos(b) * r * 0.86, Math.sin(b) * r * 0.86 * sq];
    p.tri(x, y - 5, x - 4, y + 2.5, x + 4, y + 2.5, i % 2 ? R[5] : R[4]);
  }
}

/** Mina armada: el sello y, encima, lo que estalla (semilla con brotes, abrojo venenoso, capullo de seda o cristal). */
export function mine(p: Pen, type: string, r: number, t: number, a = 1) {
  const R = rampOf(type);
  seal(p, r, R, t, a);
  const b = Math.sin(t * 0.007);
  p.ball(0, 3, r * 0.3, r * 0.13, R[0]);
  const q = r * 0.24 * a;
  if (type === 'grass') {
    for (const s of [-1, 1]) for (const [d, h] of [[0.9, 1.5], [0.35, 2.3]] as const) drawMotif(p, 'hojas', type, s * q * d, -q * h - b * 2, q * 0.72, -Math.PI / 2 + s * (0.95 - h * 0.2), 0, 1);
    lump(p, 0, -q * 0.5, q * (1 + b * 0.05), RAMPS.tierra, -0.5, -0.8, 1);
    strip(p, [[-q * 0.2, -q * 1.3, q * 0.1], [0, -q * 0.6, q * 0.18], [q * 0.15, 0, q * 0.06]], RAMPS.tierra[1]);
  } else if (type === 'poison') {
    for (const [x, h, l] of [[-0.95, 1.2, -8], [0.95, 1.25, 8], [-0.4, 1.9, -5], [0.42, 1.8, 5], [0, 2.7, 0]] as const) spire(p, x * q, 2 + (1.4 - Math.abs(x)) * 2, q * h * (1 + b * 0.05), q * 0.36, R, l);
    lump(p, 0, 1, q * 0.75, R, -0.5, -0.8, 1, q * 0.5);
  } else if (type === 'bug') {
    lump(p, 0, -q * 0.8 - b, q * 1.05, [R[0], RAMPS.crema[1], RAMPS.crema[2], RAMPS.crema[3], RAMPS.crema[4], WHITE], -0.5, -0.8, 1, q * 1.3);
    for (let i = -2; i <= 2; i++) arc(p, 0, -q * 0.8 - b + i * q * 0.42, q * Math.sqrt(1 - (i / 3.2) ** 2), q * 0.34, 1.3, RAMPS.crema[1], 0.3, 2.84);
    for (let i = 0; i < 6; i++) { const c = (i / 6) * TAU + 0.4; strip(p, [[0, 0, 1], [Math.cos(c) * r * 0.7, Math.sin(c) * r * 0.42, 1]], RAMPS.crema[4]); }
  } else {
    const y = -q * 1.6 - b * 3;
    facets(p, ([[0, -1.7], [0.95, -0.5], [0.95, 0.4], [0, 1.5], [-0.95, 0.4], [-0.95, -0.5]] as P2[]).map(([u, v]) => [u * q, y + v * q] as P2), R, -0.55, -0.83, [-q * 0.15, y - q * 0.1], 1, 5);
    if (b > 0.6) glint(p, -q * 0.3, y - q * 0.5, q * 0.8, WHITE);
  }
}

/* ───────────── Embestidas ───────────── */

/** Proa de una embestida hacia +x, de radio `r`, alrededor de quien se lanza: llamas, viento, roca, garras o luz. */
export function prow(p: Pen, type: string, r: number, t: number) {
  const R = rampOf(type);
  const shell = (q: number, w: number, span: number): Pt[] => Array.from({ length: 15 }, (_, i) => {
    const b = ((i - 7) / 7) * span;
    const pull = Math.max(0, Math.abs(b) - 0.6) * r * 0.95;
    return [Math.cos(b) * r * q - pull, Math.sin(b) * r * q, w * Math.cos((b / span) * 1.5) + 0.3];
  });
  if (type === 'fire' || type === 'dragon' || type === 'fighting' || type === 'ghost' || type === 'dark') {
    for (let i = 0; i < 9; i++) {
      const b = ((i - 4) / 4) * 1.75;
      lick(p, Math.cos(b) * r * 0.9 - Math.max(0, Math.abs(b) - 0.8) * r * 0.5, Math.sin(b) * r * 0.92, Math.PI - b * 0.22, r * (1.5 - Math.abs(b) * 0.28) * (0.85 + 0.25 * Math.sin(t * 0.03 + i * 2)), r * 0.24, R, t * 0.025 + i, 4);
    }
    strip(p, shell(1.04, r * 0.24, 1.75), R[2]);
    strip(p, shell(1.06, r * 0.16, 1.6), R[4]);
    strip(p, shell(1.09, r * 0.08, 1.4), type === 'dark' || type === 'ghost' ? R[5] : WHITE);
    return;
  }
  if (type === 'ground' || type === 'rock') {
    cloud(p, Array.from({ length: 13 }, (_, i) => { const c = (t * 0.004 + i / 13) % 1; return { x: r * (0.8 - c * 2.3), y: (rnd(i * 3 + Math.floor(t * 0.004 + i / 13)) - 0.5) * r * (0.9 + c * 0.9), r: r * (0.34 - c * 0.24), h: 0.8 - c * 0.7 }; }), dustRamp(R), -0.3, -0.6);
    for (let i = 0; i < 6; i++) { const c = (t * 0.005 + i / 6) % 1; drawMotif(p, type === 'ground' ? 'terrones' : 'rocas', type, r * (0.9 - c * 1.7), (i % 2 ? 1 : -1) * r * (0.5 + c * 0.8), 7 * (1 - c * 0.7), t * 0.01 + i, i, i); }
    strip(p, shell(1.02, r * 0.14, 1.3), R[5]);
    return;
  }
  strip(p, shell(1.02, r * 0.26, 1.9), R[1]);
  strip(p, shell(1.04, r * 0.19, 1.8), R[3]);
  strip(p, shell(1.07, r * 0.11, 1.6), R[4]);
  strip(p, shell(1.1, r * 0.05, 1.4), WHITE);
  for (let i = 0; i < 6; i++) {
    const c = (t * 0.005 + i * 0.37) % 1;
    const y = (i - 2.5) * r * 0.36;
    strip(p, [[r * 0.4 - c * r * 1.6, y, 0.3], [-r * 0.1 - c * r * 1.6, y, 2.4], [-r * 1.3 - c * r * 1.2, y * 1.1, 0.2]], i % 2 ? R[5] : R[4]);
  }
  for (let i = 0; i < 4; i++) { const c = (t * 0.0036 + i / 4) % 1; drawMotif(p, type === 'bug' ? undefined : type === 'normal' ? 'estrellas' : type === 'steel' ? 'rombo' : type === 'fairy' ? 'corazones' : undefined, type, r * (0.3 - c * 1.9), (i % 2 ? 1 : -1) * r * (0.45 + 0.5 * rnd(i)), 7 * (1 - c * 0.6), 0, i + Math.floor(t / 70), i); }
}
