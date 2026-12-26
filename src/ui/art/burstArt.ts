// Explosiones dibujadas a mano, una por tipo: bola de fuego que se enfría en humo, corona de agua, cristales que revientan,
// hojas en remolino, trozos de roca… Cada función pinta un instante `k` (0-1) en (0, 0) con radio `r`.
import { arc, boltLine, cloud, glint, type P2, type Pen, poly, type Pt, type Puff, rnd, slim, strip, TAU, TPen } from './cel';
import { drawMotif } from './motifArt';
import type { Look } from '../../data/moveSignatures';
import { dustRamp, RAMPS, type Ramp, TYPE_RAMP } from './pixelPalette';

const out = (k: number) => 1 - (1 - k) ** 3;
const clamp = (v: number) => Math.max(0, Math.min(1, v));

/** Estrella de fogonazo, con puntas desiguales. */
export function spikes(p: Pen, r: number, n: number, seed: number, c: number, inner = 0.45, sq = 1) {
  poly(p, Array.from({ length: n * 2 }, (_, i) => {
    const a = (i / (n * 2)) * TAU + seed;
    const d = i % 2 ? r * inner : r * (0.72 + rnd(seed + i) * 0.4);
    return [Math.cos(a) * d, Math.sin(a) * d * sq] as P2;
  }), c);
}

/** Bola de fuego: lóbulos que salen, suben, se enfrían y acaban en humo que encoge. */
export function fireball(p: Pen, k: number, r: number, R: Ramp, seed: number, n0 = 11, smoke: Ramp | null = RAMPS.humo, rise = 0.45) {
  // Las grandes, con más lóbulos y más pequeños: si no, son cuatro bolas lisas
  const n = Math.round(n0 * Math.max(1, Math.min(2.4, r / 62)));
  const fine = (n0 / n) ** 0.42;
  const hot: Puff[] = [];
  const cold: Puff[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + rnd(seed + i) * 0.7;
    const born = i % 3 === 0 ? 0 : rnd(seed + i * 2) * 0.16;
    const u = clamp((k - born) / (0.72 + rnd(seed + i * 3) * 0.28 - born));
    if (u <= 0 || u >= 1) continue;
    const d = (i % 3 === 0 ? 0.12 + 0.3 * rnd(seed + i * 9) : 0.62 + rnd(seed + i * 5) * 0.3) * out(u);
    const size = (0.36 + rnd(seed + i * 7) * 0.2) * fine * Math.min(1, 0.55 + u * 2.6) * (1 - clamp((u - 0.5) / 0.5) ** 1.5);
    const b: Puff = { x: Math.cos(a) * r * d, y: Math.sin(a) * r * d * 0.82 - u * r * rise * (0.6 + rnd(seed + i) * 0.7), r: r * size, h: clamp(1.25 - u * 1.7), s: i };
    if (smoke && u > 0.52) cold.push({ ...b, h: clamp(0.75 - (u - 0.52) * 1.4) });
    else hot.push(b);
  }
  if (smoke) cloud(p, cold, smoke);
  cloud(p, hot, R);
}

/** Tierra que revienta: corona de bocanadas a ras de suelo y un penacho que sube en el centro. */
function dirt(p: Pen, k: number, r: number, R: Ramp, seed: number) {
  const puffs: Puff[] = [];
  const n = Math.round(9 * Math.max(1, Math.min(1.8, r / 70)));
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + rnd(seed + i) * 0.5;
    const u = k / (0.78 + rnd(seed + i * 3) * 0.22);
    if (u >= 1) continue;
    const d = r * (0.24 + 0.66 * out(u)) * (0.86 + rnd(seed + i * 7) * 0.28);
    const s = r * (0.21 + rnd(seed + i * 5) * 0.1) * (9 / n) ** 0.4 * Math.min(1, 0.6 + u * 3) * (1 - clamp((u - 0.35) / 0.65) ** 1.4);
    for (const [q, m, up] of [[1, 1, 0], [0.74, 0.8, 0.07], [0.5, 0.6, 0.03]] as const) puffs.push({ x: Math.cos(a) * d * q, y: Math.sin(a) * d * q * 0.55 - (u * 0.14 * q + up) * r + r * 0.1, r: s * m, h: 0.98 - u * 0.75 - (1 - q) * 0.35 });
  }
  for (let i = 0; i < 6; i++) {
    const u = (k - i * 0.025) / (0.66 + i * 0.05);
    if (u <= 0 || u >= 1) continue;
    puffs.push({ x: (rnd(seed + i * 11) - 0.5) * r * (0.2 + i * 0.07), y: -out(u) * r * (0.2 + i * 0.15), r: r * (0.3 - i * 0.032) * Math.min(1, 0.5 + u * 3) * (1 - clamp((u - 0.4) / 0.6) ** 1.3), h: 1 - u * 0.75 });
  }
  cloud(p, puffs.sort((a, b) => a.y - b.y), R, -0.35, -0.6);
}

/** Trozos de un motivo que salen volando; `g`: gravedad, `swirl`: cuánto giran alrededor. */
export function bits(p: Pen, k: number, r: number, type: string, motif: Look | undefined, seed: number, n: number, size: number, g = 0.9, swirl = 0, R?: Ramp) {
  if (k >= 1) return;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + rnd(seed + i * 11) * 0.8 + swirl * out(k);
    const v = 0.85 + rnd(seed + i * 13) * 0.6;
    const d = out(k) * v * r;
    const s = size * (0.7 + rnd(seed + i * 17) * 0.6) * (1 - clamp((k - 0.55) / 0.45) ** 1.6);
    if (s < 1) continue;
    const x = Math.cos(a) * d;
    const y = Math.sin(a) * d * 0.78 - Math.sin(Math.min(1, k * 1.25) * Math.PI) * r * 0.34 * g + k * k * r * 0.35 * g;
    drawMotif(p, motif, type, x, y, s, a + (rnd(seed + i) - 0.5) * k * 5, Math.floor(k * 9 + i), seed + i, R);
  }
}

/** Chispas sueltas con su rastro corto. */
export function embers(p: Pen, k: number, r: number, R: Ramp, seed: number, n = 10, g = 0.7) {
  for (let i = 0; i < n; i++) {
    const life = 0.55 + rnd(seed + i * 3) * 0.45;
    const u = k / life;
    if (u >= 1) continue;
    const a = (i / n) * TAU + rnd(seed + i) * 0.9;
    const v = r * (0.9 + rnd(seed + i * 5) * 0.9);
    const pos = (q: number): P2 => [Math.cos(a) * v * out(q), Math.sin(a) * v * out(q) * 0.75 + (q * q * 0.9 - q * 0.55) * r * g];
    const [x, y] = pos(u);
    const [x0, y0] = pos(Math.max(0, u - 0.14));
    const h = 3.4 * (1 - u) + 0.8;
    strip(p, [[x0, y0, 0.3], [x, y, h * 0.8]], u < 0.5 ? R[4] : R[3]);
    p.ball(x, y, h, h, u < 0.35 ? 0xffffff : u < 0.7 ? R[5] : R[4]);
  }
}

/** Aro de choque: entero al salir, a trozos al apagarse. */
export function shock(p: Pen, k: number, r: number, R: Ramp, flat = 0.62, thick = 1) {
  if (k >= 1) return;
  const rr = r * out(k);
  const cut = clamp((k - 0.42) / 0.58);
  // Los aros grandes no engordan más: taparían media sala
  const w = (2.4 + Math.min(r, 170) * 0.085 * (1 - k)) * thick * (1 - k * 0.45) * (1 - cut * 0.5);
  const seg = cut > 0 ? Math.round(Math.max(9, Math.min(28, r / 9))) : 1;
  for (let i = 0; i < seg; i++) {
    const a0 = (i / seg) * TAU + k * 0.6;
    const a1 = a0 + (TAU / seg) * (cut > 0 ? 0.86 * (1 - cut) : 1);
    if (a1 - a0 < 0.04) continue;
    arc(p, 0, 0, rr, rr * flat, w * 1.5, R[2], a0, a1, cut > 0);
    arc(p, 0, 0, rr + w * 0.25, (rr + w * 0.25) * flat, w, R[4], a0, a1, cut > 0);
    arc(p, 0, 0, rr + w * 0.5, (rr + w * 0.5) * flat, w * 0.4, k < 0.5 ? 0xffffff : R[5], a0, a1, cut > 0);
  }
}

/** Corona de agua: columnas que se abren, caen y salpican. */
function splash(p: Pen, k: number, r: number, R: Ramp, seed: number) {
  const base = out(Math.min(1, k * 1.5));
  const low = 1 - clamp((k - 0.5) / 0.5);
  // Charco que se abre, con su espuma
  p.ball(0, r * 0.12, r * 0.9 * base, r * 0.42 * base, R[1]);
  p.ball(0, r * 0.1, r * 0.8 * base * (0.4 + low * 0.6), r * 0.36 * base * (0.4 + low * 0.6), R[2]);
  arc(p, 0, r * 0.1, r * 0.9 * base, r * 0.42 * base, 3.4 * low + 0.8, R[5], 0, TAU);
  const n = 9;
  for (const front of [false, true]) for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + rnd(seed + i) * 0.35;
    if (Math.sin(a) > 0 !== front) continue;
    const h = r * (0.75 + rnd(seed + i * 3) * 0.55) * Math.sin(clamp(k * 1.35) * Math.PI) ** 0.8;
    const bx = Math.cos(a) * r * 0.55 * base;
    const by = r * 0.1 + Math.sin(a) * r * 0.24 * base;
    const tx = bx + Math.cos(a) * r * 0.62 * out(k);
    if (h > 5) {
      const col: Pt[] = [[bx, by + 3, r * 0.15 * low + 1], [(bx + tx) / 2, by - h * 0.62, r * 0.1 * low + 1], [tx, by - h, 1]];
      strip(p, slim(col, 1.35), R[2]);
      strip(p, slim(col, 0.9, -1), R[3]);
      strip(p, slim(col, 0.42, -2), R[5]);
    }
    // Gota de la punta, que sigue su parábola
    const s = r * 0.09 * (1 - k) + 2;
    const dy = by - h - r * 0.16 * Math.sin(Math.min(1, k * 1.2) * Math.PI) + clamp((k - 0.5) * 2) ** 2 * r * 0.4;
    p.ball(tx * 1.12, dy, s * 1.25, s * 1.25, R[2]);
    p.ball(tx * 1.12 - 1, dy - 1, s * 0.8, s * 0.8, R[4]);
  }
  if (k < 0.3) {
    p.ball(0, -r * 0.1, r * 0.5 * (1 - k * 2), r * 0.6 * (1 - k * 2), R[4]);
    p.ball(0, -r * 0.14, r * 0.34 * (1 - k * 2.4), r * 0.42 * (1 - k * 2.4), 0xffffff);
  }
}

/** Cristales que salen disparados del centro y se quiebran. */
function shatter(p: Pen, k: number, r: number, R: Ramp, seed: number) {
  const n = 11;
  const mist: Puff[] = Array.from({ length: 7 }, (_, i) => {
    const a = (i / 7) * TAU + rnd(seed + i);
    const d = r * 0.6 * out(k);
    return { x: Math.cos(a) * d, y: Math.sin(a) * d * 0.7, r: r * 0.32 * (1 - k ** 2), h: 0.5 };
  });
  if (k > 0.08 && k < 0.75) cloud(p, mist, [R[1], R[3], R[3], R[4], R[5], R[5]]);
  if (k < 0.16) {
    spikes(p, r * (0.75 + k), 11, seed, R[3], 0.5);
    spikes(p, r * (0.6 + k), 11, seed, 0xffffff, 0.45);
  }
  const grow = out(Math.min(1, 0.2 + k * 2.6));
  const fall = clamp((k - 0.5) / 0.5);
  for (let j = 0; j < n; j++) {
    const i = (j * 4) % n;
    const a = (i / n) * TAU + rnd(seed + i * 3) * 0.4;
    const len = r * (0.72 + rnd(seed + i * 5) * 0.5) * grow;
    const w = r * 0.13 * (1 - fall * 0.5);
    if (fall < 0.45) {
      const q = new TPen(p, 0, 0, a, 1);
      const o = len * fall * 0.6;
      const up = Math.cos(a) < 0 ? 1 : -1;
      q.tri(len + 3, 0, o + len * 0.3, -w * 1.35, o + len * 0.3, w * 1.35, R[1]);
      q.tri(o, 0, o + len * 0.3, -w * 1.35, o + len * 0.3, w * 1.35, R[1]);
      q.tri(len, 0, o + len * 0.3, -w * up, o + len * 0.3, 0, R[5]);
      q.tri(o + 2, 0, o + len * 0.3, -w * up, o + len * 0.3, 0, R[4]);
      q.tri(len, 0, o + len * 0.3, w * up, o + len * 0.3, 0, R[3]);
      q.tri(o + 2, 0, o + len * 0.3, w * up, o + len * 0.3, 0, R[2]);
    } else for (const f of [0.55, 0.95]) {
      const d = len * f * (1 + fall * 0.35);
      const s = r * 0.1 * (1 - fall) * 1.6;
      if (s > 1) drawMotif(p, 'rombo', 'ice', Math.cos(a) * d, Math.sin(a) * d * 0.85 + fall * fall * r * 0.3, s, a + fall * 3, 0, seed, R);
    }
  }
  for (let i = 0; i < 4; i++) {
    const u = clamp((k - 0.12 * i) / 0.5);
    if (u > 0 && u < 1) glint(p, (rnd(seed + i * 9) - 0.5) * r * 1.8, (rnd(seed + i * 7) - 0.6) * r * 1.3, r * 0.22 * Math.sin(u * Math.PI), 0xffffff);
  }
}

/** Descargas que saltan en todas direcciones desde una bola de plasma. */
function crackle(p: Pen, k: number, r: number, R: Ramp, seed: number) {
  const s = seed + Math.floor(k * 9) * 17;
  const a = 1 - k;
  const n = 8;
  const arcs = Array.from({ length: n }, (_, i) => {
    const b = (i / n) * TAU + rnd(s + i) * 0.7;
    const l = r * (0.7 + rnd(s + i * 3) * 0.65) * (0.55 + out(k) * 0.55);
    const o = r * clamp(k * 1.6 - 0.5) * 0.7;
    return boltLine(Math.cos(b) * o, Math.sin(b) * o * 0.85, Math.cos(b) * l, Math.sin(b) * l * 0.85, l * 0.13, s + i * 7, 3.6 * a + 0.9, 0.15);
  });
  for (const [w, c] of [[2, R[2]], [1.2, R[4]], [0.55, 0xffffff]] as const) for (const b of arcs) strip(p, slim(b, w), c);
  if (k < 0.5) {
    const q = 1 - k * 2;
    spikes(p, r * 0.62 * q, 9, s, R[2]);
    p.ball(0, 0, r * 0.42 * q, r * 0.42 * q, R[4]);
    p.ball(0, 0, r * 0.3 * q, r * 0.3 * q, 0xffffff);
  }
}

/** Lenguas de sombra que suben retorciéndose. */
function shades(p: Pen, k: number, r: number, R: Ramp, seed: number) {
  fireball(p, k, r, [R[0], R[0], R[1], R[2], R[3], R[4]], seed, 9, null, 0.3);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + rnd(seed + i) * 0.5;
    const u = clamp((k - rnd(seed + i * 3) * 0.2) / 0.8);
    if (u <= 0 || u >= 1) continue;
    const d = r * (0.45 + 0.5 * out(u));
    const [x, y] = [Math.cos(a) * d, Math.sin(a) * d * 0.7];
    const l = r * 0.75 * Math.sin(u * Math.PI);
    const w = r * 0.13 * (1 - u * 0.6);
    const pts: Pt[] = Array.from({ length: 6 }, (_, j) => [x + Math.sin(j * 1.1 + u * 7 + i) * r * 0.09 * (j / 5), y - (l * j) / 5, w * (1 - j / 5) ** 0.7 + 0.3]);
    strip(p, slim(pts, 1.5), R[1]);
    strip(p, pts, R[3]);
    strip(p, slim(pts, 0.45), R[5]);
  }
}

/** Ondas mentales: aros gruesos que se abren a destiempo. */
function ripples(p: Pen, k: number, r: number, R: Ramp) {
  for (const [d, w] of [[0.3, 0.6], [0.15, 0.85], [0, 1.1]] as const) {
    const u = clamp((k - d) / (1 - d));
    if (u > 0 && u < 1) shock(p, u, r * w, R, 0.85, 1.5);
  }
  if (k < 0.4) {
    p.ball(0, 0, r * 0.4 * (1 - k * 2), r * 0.4 * (1 - k * 2), R[4]);
    p.ball(0, 0, r * 0.26 * (1 - k * 2), r * 0.26 * (1 - k * 2), 0xffffff);
  }
}

/** Estrella de golpe, como en los tebeos: contorno, color y blanco, con rayas de impacto. */
function pow(p: Pen, k: number, r: number, R: Ramp, seed: number) {
  const s = k < 0.18 ? 0.7 + k * 2.6 : 1.17 * (1 - clamp((k - 0.4) / 0.35) * 0.9);
  if (k < 0.75) {
    spikes(p, r * 0.98 * s, 9, seed, R[1], 0.56);
    spikes(p, r * 0.84 * s, 9, seed, R[3], 0.56);
    spikes(p, r * 0.62 * s, 9, seed, R[5], 0.56);
    if (k < 0.45) spikes(p, r * 0.42 * s, 9, seed, 0xffffff, 0.6);
  }
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU + rnd(seed + i) * 0.3;
    const d0 = r * (0.5 + 0.75 * out(k));
    const d1 = d0 + r * 0.42 * (1 - k);
    if (d1 - d0 > 3) strip(p, [[Math.cos(a) * d0, Math.sin(a) * d0 * 0.85, 0.6], [Math.cos(a) * (d0 * 0.4 + d1 * 0.6), Math.sin(a) * (d0 * 0.4 + d1 * 0.6) * 0.85, 2.6 * (1 - k) + 0.6], [Math.cos(a) * d1, Math.sin(a) * d1 * 0.85, 0.3]], i % 2 ? R[4] : 0xffffff);
  }
}

/** Ráfagas curvas que giran y se abren. */
function swirl(p: Pen, k: number, r: number, R: Ramp, n = 4) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + out(k) * 3.4;
    const d = r * (0.35 + 0.72 * out(k));
    const span = 1.7 * (1 - clamp((k - 0.4) / 0.6));
    if (span < 0.1) continue;
    const w = r * 0.13 * (1 - k * 0.6);
    arc(p, 0, 0, d, d * 0.78, w * 1.5, R[1], a - span, a, true);
    arc(p, 0, 0, d, d * 0.78, w, R[3], a - span, a, true);
    arc(p, 0, 0, d + w * 0.4, (d + w * 0.4) * 0.78, w * 0.45, R[5], a - span * 0.9, a, true);
  }
}

/** Explosión de un tipo en el instante `k`, centrada en (0, 0). `seed` fija su forma. */
export function burst(p: Pen, type: string, k: number, r: number, seed: number, R: Ramp = TYPE_RAMP[type] ?? RAMPS.fuego) {
  switch (type) {
    case 'water': return splash(p, k, r, R, seed);
    case 'ice': return shatter(p, k, r, R, seed);
    case 'electric':
      if (k > 0.05) shock(p, k, r * 1.05, R, 0.8, 0.8);
      return crackle(p, k, r, R, seed);
    case 'grass':
      if (k < 0.7) fireball(p, k * 1.25, r * 0.72, R, seed, 9, null, 0.1);
      return bits(p, k, r * 1.05, type, 'hojas', seed, 11, r * 0.2, 0.3, 1.6);
    case 'ground': case 'rock': {
      dirt(p, k, r, dustRamp(R), seed);
      if (k < 0.16) spikes(p, r * 0.8, 9, seed, 0xffffff, 0.5, 0.8);
      return bits(p, k, r * 1.15, type, type === 'ground' ? 'terrones' : 'rocas', seed, 9, r * 0.2, 1.5);
    }
    case 'poison':
      fireball(p, k, r, R, seed, 10, null, 0.1);
      for (let i = 0; i < 6; i++) {
        const u = clamp((k - i * 0.07) / 0.6);
        if (u > 0 && u < 1) drawMotif(p, 'burbujas', type, (rnd(seed + i * 5) - 0.5) * r * 1.5, (rnd(seed + i * 3) - 0.3) * r * 0.8 - u * r * 0.8, r * (0.1 + rnd(seed + i) * 0.1) * (u > 0.85 ? 1.4 : 1), 0, Math.floor(u * 8), seed);
      }
      return bits(p, k, r * 1.2, type, 'gotas', seed, 7, r * 0.15, 1.5);
    case 'ghost': case 'dark': return shades(p, k, r, R, seed);
    case 'psychic': return ripples(p, k, r, R);
    case 'fairy':
      if (k < 0.75) fireball(p, k * 1.2, r * 0.8, [R[1], R[2], R[3], R[4], R[5], R[5]], seed, 9, null, 0.15);
      bits(p, k, r * 1.15, type, undefined, seed, 6, r * 0.24, 0.3, 0.8);
      return bits(p, k, r * 0.85, type, 'corazones', seed + 40, 4, r * 0.19, 0.2, 0.8);
    case 'fighting': return pow(p, k, r, R, seed);
    case 'steel':
      shock(p, k, r, R, 0.85, 1.2);
      if (k < 0.3) spikes(p, r * 0.8 * (1 - k * 2), 8, seed, 0xffffff, 0.3);
      bits(p, k, r * 1.1, type, 'rombo', seed, 9, r * 0.2, 0.5);
      return embers(p, k, r * 1.1, RAMPS.voltio, seed, 10);
    case 'flying':
      swirl(p, k, r, R);
      return bits(p, k, r, type, 'plumas', seed, 6, r * 0.17, 0.2, 1.4);
    case 'bug':
      if (k < 0.75) spikes(p, r * (0.6 + 0.4 * out(k)) * (1 - clamp((k - 0.35) / 0.4)), 12, seed, R[2], 0.4);
      fireball(p, k, r * 0.66, R, seed, 8, null, 0.15);
      return bits(p, k, r * 1.15, type, 'cuerno', seed, 8, r * 0.16, 0.4);
    case 'normal':
      pow(p, k, r * 0.92, R, seed);
      return bits(p, k, r * 1.1, type, 'estrellas', seed, 6, r * 0.17, 0.6);
    default:
      if (k < 0.12) return spikes(p, r * 0.95, 11, seed, k < 0.06 ? 0xffffff : R[5], 0.55);
      fireball(p, k, r, R, seed, 11, type === 'dragon' ? [R[0], R[0], R[1], R[1], R[2], R[3]] : RAMPS.humo);
      return embers(p, k, r * 1.1, R, seed, 11);
  }
}
