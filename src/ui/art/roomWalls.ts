// Las paredes de las salas, pintadas píxel a píxel, cada bioma con lo suyo: un bosque que se cierra, peñascos con cristales,
// arrecife, basalto con lava, muros góticos, fachadas, ventisqueros con pinos, manglar o cristal entre nubes. Son tiras que
// casan a lo largo y cuatro esquinas, así que valen para una sala de cualquier tamaño. Lo que crece en la pared asoma por el
// suelo, y el borde deja de ser una raya. Sin Phaser: se prueba con node --test.
import { mulberry32 } from '../../level/floorGen.ts';
import { Board, clamp, type Painted } from './board.ts';
import { boulder, crown, FOREST, FOREST_COLD, FOREST_WARM, type Leaf, MARSH, MARSH_DRY, pine, shards } from './outsideArt.ts';
import { mixColor } from './tint.ts';

/** Largo de una tira, grosor de la pared y lo que asoma por el suelo (píxeles; uno son 1,25 unidades del mundo). */
export const WALL_L = 320;
export const WALL_T = 32;
export const WALL_OVER = 18;
const D = WALL_T + WALL_OVER;
/** Lado del dibujo de una esquina: la pared y lo que se mete en la sala. */
export const WALL_CORNER = 66;
export type Edge = 'up' | 'down' | 'left' | 'right';
export type Corner = 'nw' | 'ne' | 'sw' | 'se';
/** Colores del bioma que usan las paredes. */
export interface WallLook { id: string; floor: number; wall: number; rock: number; rockTop: number }

type Rnd = () => number;
export type Draw = (b: Board, x: number, y: number) => void;
export type Ramp = readonly number[];
const TAU = Math.PI * 2;
const NIGHT = 0x080a18;

/** Una tira a medio pintar: (u, v) = a lo largo de la pared y desde fuera hacia la sala. */
class Strip {
  readonly edge: Edge;
  readonly r: Rnd;
  readonly b: Board;
  readonly flat: boolean;
  private things: { x: number; y: number; draw: Draw }[] = [];
  constructor(edge: Edge, r: Rnd) {
    this.edge = edge;
    this.r = r;
    this.flat = edge === 'up' || edge === 'down';
    this.b = this.flat ? new Board(WALL_L, D, false) : new Board(D, WALL_L, true);
  }
  at(u: number, v: number): [number, number] {
    const w = this.edge === 'up' || this.edge === 'left' ? v : D - 1 - v;
    return this.flat ? [u, w] : [w, u];
  }
  /** Cada píxel de la pared (`v` hasta `to`) con el color que dé `f` (undefined: nada). */
  fill(to: (u: number) => number, f: (u: number, v: number, x: number, y: number) => number | undefined) {
    for (let u = 0; u < WALL_L; u++) for (let v = 0; v < Math.min(D, to(u)); v++) {
      const [x, y] = this.at(u, v);
      const c = f(u, v, x, y);
      if (c !== undefined) this.b.set(x, y, c);
    }
  }
  /** Sombra de la pared en el suelo, en escalones tramados. */
  shade(c: number, a: number, deep: number) {
    const k = { up: 1, left: 0.8, right: 0.62, down: 0.4 }[this.edge];
    const n = Math.round(deep * (0.55 + k * 0.45));
    for (let u = 0; u < WALL_L; u++) for (let v = WALL_T - 6; v < Math.min(D, WALL_T + n); v++) {
      const [x, y] = this.at(u, v);
      const q = this.b.step((1 - Math.max(0, v - WALL_T) / n) * 5, x, y, 5, 1);
      if (q) this.b.set(x, y, c, (q / 5) * a * k);
    }
  }
  add(u: number, v: number, draw: Draw) {
    const [x, y] = this.at(u, v);
    this.things.push({ x: Math.round(x), y: Math.round(y), draw });
  }
  /** Repartidas cada `step`, con desorden: `n` es cuántas caben justas. */
  row(step: number, v: number, jitter: number, draw: (i: number) => Draw, from = 0, keep = 1) {
    // A los lados van más juntas: de alto miden menos que de ancho
    const n = Math.round(WALL_L / (this.flat || step > 40 ? step : step * 0.8));
    for (let i = 0; i < n; i++) {
      const u = ((i + from) * WALL_L) / n + (this.r() - 0.5) * jitter;
      const w = v + (this.r() - 0.5) * jitter * 0.35;
      const d = draw(i);
      if (this.r() < keep) this.add(u, w, d);
    }
  }
  /** Pinta lo apuntado, de atrás adelante y sin costura. */
  flush() {
    const list = this.flat ? this.things : this.things.flatMap((o) => [-WALL_L, 0, WALL_L].map((d) => ({ ...o, y: o.y + d })));
    list.sort((a, b) => a.y - b.y).forEach((o) => o.draw(this.b, o.x, o.y));
    this.things = [];
  }
  done(): Painted {
    return { w: this.b.s, h: this.b.h, px: this.b.px };
  }
}

/** Vaivén suave que casa a lo largo de la tira. */
function sway(r: Rnd, amp: number) {
  const w = [2, 3, 5, 8, 13].map((k) => ({ k, a: r() / Math.sqrt(k), p: r() * TAU }));
  return (u: number) => w.reduce((s, o) => s + o.a * Math.sin((u / WALL_L) * TAU * o.k + o.p), 0) * amp;
}
export const ramp = (c: number, n = 6): number[] => Array.from({ length: n }, (_, i) => {
  const t = i / (n - 1);
  return t < 0.5 ? mixColor(c, NIGHT, (0.5 - t) * 1.35) : mixColor(c, 0xfff6e0, (t - 0.5) * 0.95);
});

// --- Cositas ---

const TUFT = [['..h....', '..h..h.', 'h.gh.h.', 'gh.g.gh', '.ghggg.'], ['...h..', '.h.h.h', '.ghg.g', '.gggg.']] as const;
const BLOOM = ['.p.', 'pyp', '.p.'];
const FERN = ['...h.....', '..hgh..h.', 'h.ghg.hgh', '.hg.ghg.g', '..ggggg..'];
const CAP = ['..mllm..', '.mlwlwm.', 'mlllllwm', 'dmmllmmd', '.dddddd.', '...sS...', '...sS...'];
const CAPS = { red: { d: 0x8a2c28, m: 0xc44438, l: 0xec7058, w: 0xfff4e0, s: 0xf0e2c4, S: 0xc0aa88 }, blue: { d: 0x1c6a78, m: 0x28a0a4, l: 0x54e0d0, w: 0xffffff, s: 0xd8f4e8, S: 0x8cc4bc }, violet: { d: 0x4a3890, m: 0x7a5cc8, l: 0xa88cf0, w: 0xffffff, s: 0xf0e2c4, S: 0xc0aa88 } } as const;
const PETALS = [0xff8ab4, 0xffffff, 0xffd84a, 0xb49cff, 0xff7a5a];

export const tuft = (g: number, h: number, k: number): Draw => (b, x, y) => b.stamp(x - 3, y - 4, TUFT[k % 2], { g, h });
export const bloom = (p: number): Draw => (b, x, y) => { b.set(x, y + 2, 0x2f7a3a); b.set(x, y + 3, 0x2f7a3a); b.stamp(x - 1, y - 1, BLOOM, { p, y: p === 0xffd84a ? 0xc87a20 : 0xffe680 }); };
export const fern: Draw = (b, x, y) => b.stamp(x - 4, y - 4, FERN, { g: 0x2f7a3a, h: 0x64b04c });
export const cap = (k: keyof typeof CAPS): Draw => (b, x, y) => { b.oval(x, y + 1, 4, 1.6, NIGHT, 0.35); b.stamp(x - 4, y - 6, CAP, CAPS[k]); };
/** Seta que alumbra: con su halo en el suelo. */
export const glowCap: Draw = (b, x, y) => { for (const [r, a] of [[12, 0.1], [8, 0.13]]) b.oval(x, y - 1, r, r * 0.7, 0x54e0d0, a); cap('blue')(b, x, y); b.stamp(x + 4, y - 3, ['.ll.', 'dmmd', '.sS.', '.sS.'], CAPS.blue); };

/** Rama de coral: brazos que se abren, con luz a la izquierda. */
export const coral = (c: number, h: number, seed: number): Draw => (b, x, y) => {
  const r = mulberry32(seed);
  const t = [mixColor(c, 0x30103a, 0.55), c, mixColor(c, 0xffffff, 0.45)];
  const arm = (x0: number, y0: number, a: number, len: number, w: number) => {
    let [px, py] = [x0, y0];
    for (let k = 0; k < len; k++) {
      b.rect(Math.round(px - w / 2) - 1, Math.round(py), Math.round(w) + 2, 1, t[0]);
      b.rect(Math.round(px - w / 2), Math.round(py), Math.max(1, Math.round(w)), 1, t[1]);
      b.set(Math.round(px - w / 2), Math.round(py), t[2]);
      px += Math.sin(a);
      py -= Math.cos(a);
    }
    b.rect(Math.round(px - w / 2), Math.round(py), Math.max(1, Math.round(w)), 1, t[2]);
    return [px, py] as const;
  };
  for (const a of [-0.75, 0.7, -0.3, 0.32]) {
    const [px, py] = arm(x, y, a, h * (0.5 + r() * 0.2), 3);
    arm(px, py, a - 0.5, h * 0.3, 2);
    arm(px, py, a + 0.55, h * 0.34, 2);
  }
};
/** Anémona o esponja: cojín de puntitos. */
export const sponge = (c: number, r0: number): Draw => (b, x, y) => {
  b.oval(x, y, r0 + 1, r0 * 0.8 + 1, mixColor(c, 0x1a1040, 0.62));
  b.oval(x, y - 0.4, r0, r0 * 0.8, c);
  b.oval(x - 1, y - 1.4, r0 * 0.62, r0 * 0.42, mixColor(c, 0xffffff, 0.35));
  for (let k = 0; k < 6; k++) b.set(x + Math.cos(k * 1.05) * r0 * 0.6, y - 0.5 + Math.sin(k * 1.05) * r0 * 0.45, mixColor(c, 0x1a1040, 0.45));
};
/** Bola de nube o de nieve: copos redondos que se tapan. */
export const puff = (r0: number, t: Ramp, seed: number): Draw => (b, x, y) => {
  const r = mulberry32(seed);
  const blobs = [[0, 0, 1], [-0.95, 0.24, 0.66], [0.95, 0.2, 0.7], [-0.45, -0.4, 0.66], [0.5, -0.36, 0.62]].map(([dx, dy, k]) => [x + dx * r0 + (r() - 0.5) * 2, y + dy * r0 * 0.8, k * r0 * (0.92 + r() * 0.16)] as const);
  const R = Math.ceil(r0 * 1.9);
  if (!b.sees(x - R - 1, y - r0 * 1.4 - 1, x + R + 1, y + r0 + 2)) return;
  const [x0, y0] = [Math.floor(x - R), Math.floor(y - r0 * 1.4)];
  // Con una casilla de más por cada lado, para mirar a los vecinos
  const wide = Math.floor(x + R) - x0 + 3;
  const tone = new Float64Array(wide * (Math.floor(y + r0 + 1) - y0 + 3)).fill(-1);
  for (const [cx, cy, cr] of blobs) {
    const cq = cr * 0.86;
    for (let k = 0; k < tone.length; k++) {
      const dx = (x0 - 1 + (k % wide) + 0.5 - cx) / cr;
      const dy = (y0 - 1 + Math.floor(k / wide) + 0.5 - cy) / cq;
      const d = dx * dx + dy * dy;
      if (d <= 1) tone[k] = Math.max(tone[k], clamp((-dx * 0.5 - dy * 0.75 + Math.sqrt(1 - d) * 0.5 + 0.55) * 0.62, 0, 1));
    }
  }
  const rim = mixColor(t[0], 0x2a3a78, 0.3);
  for (let py = y0; py <= y + r0 + 1; py++) for (let px = x0; px <= x + R; px++) {
    const k = (py - y0 + 1) * wide + px - x0 + 1;
    const v = tone[k];
    if (v >= 0) b.set(px, py, t[b.step(v * (t.length - 0.2), px, py, t.length - 1, 0.7)]);
    // Canto en sombra: despega cada copo del de atrás
    else if (tone[k - wide] >= 0 || tone[k - 1] >= 0) b.set(px, py, rim);
    else if (tone[k + wide] >= 0 || tone[k + 1] >= 0) b.set(px, py, t[1]);
  }
};
export const SNOW: Ramp = [0x7a9ecc, 0x9cbee0, 0xbcd6ee, 0xdceaf8, 0xf4faff, 0xffffff];
export const CLOUD: Ramp = [0xa08cd4, 0xc0aeea, 0xdccdf8, 0xf0e6ff, 0xffffff, 0xffffff];

/** Carámbanos colgando de una cornisa. */
export const icicles = (seed: number): Draw => (b, x, y) => {
  const r = mulberry32(seed);
  for (let k = -3; k <= 3; k++) {
    const len = 4 + Math.floor(r() * 8);
    for (let j = 0; j < len; j++) {
      const w = j < len * 0.5 ? 2 : 1;
      b.rect(x + k * 4, y + j, w, 1, j === len - 1 ? 0xffffff : 0xa8dcf8);
      b.set(x + k * 4, y + j, 0xf0faff);
      b.set(x + k * 4 + w, y + j, 0x6ca0cc);
    }
  }
};
/** Raíz de mangle: arco que sale de la pared y se clava en el suelo. */
const root = (w: number, h: number, flip: number): Draw => (b, x, y) => {
  for (let k = 0; k <= 22; k++) {
    const t = k / 22;
    const px = x + flip * w * t;
    const py = y - Math.sin(t * Math.PI * 0.62 + 0.5) * h + h * 0.6 + t * t * h * 0.5;
    b.rect(px - 1, py, 4, 2, 0x20180e);
    b.rect(px, py - 1, 2, 2, t < 0.6 ? 0x6e5434 : 0x54402a);
    b.set(px, py - 1, 0x9a7a4c);
  }
};
export const moss = (len: number, c: Ramp, seed: number): Draw => (b, x, y) => {
  const r = mulberry32(seed);
  for (let k = -4; k <= 4; k++) {
    const n = Math.max(2, Math.round(len * (1 - Math.abs(k) / 6) * (0.7 + r() * 0.6)));
    for (let j = 0; j < n; j++) b.set(x + k + (j > n * 0.6 && k % 2 ? 1 : 0), y + j, c[j < n * 0.35 ? 0 : j < n - 1 ? 1 : 2]);
  }
};

export const tree = (r0: number, leaf: Leaf, seed: number, fruit = 0): Draw => (b, x, y) => {
  b.oval(x + 1, y + r0 * 0.3, r0 * 1.04, r0 * 0.96, leaf.edge, 0.6);
  crown(b, x, y, r0, leaf, seed);
  if (fruit) for (const [dx, dy] of [[-0.45, -0.35], [0.2, -0.55], [0.4, 0.15], [-0.2, 0.3], [-0.65, 0.1]]) b.stamp(Math.round(x + dx * r0) - 1, Math.round(y + dy * r0) - 1, BLOOM, { p: fruit, y: 0xffffff });
};
export const rock = (rw: number, rh: number, base: number, top: number, seed: number, green?: number): Draw => (b, x, y) => boulder(b, x, y, rw, rh, base, top, seed, green, false);
export const gems = (list: readonly (readonly [number, number, number, number, number])[]): Draw => (b, x, y) => {
  b.oval(x, y - 4, 15, 9, list[0][3], 0.13);
  shards(b, x, y, list);
};

// --- Biomas de naturaleza: cosas que se amontonan sobre un fondo oscuro ---

type Wild = (s: Strip, look: WallLook, r: Rnd) => void;
const at = <T,>(list: readonly T[], r: Rnd): T => list[Math.floor(r() * list.length)];

const WILD: Record<string, Wild> = {
  bosque: (s, _l, r) => {
    const w = sway(r, 2);
    s.fill((u) => 27 + w(u), (u, v) => (v > 20 ? 0x0a1e1a : (u + v) % 5 ? 0x0e2a24 : 0x123430));
    s.shade(0x0a2414, 0.55, 13);
    const leaf = () => (r() < 0.2 ? FOREST_WARM : r() < 0.3 ? FOREST_COLD : FOREST);
    // Troncos, solo donde se les ve la cara
    if (s.edge === 'up') s.row(40, 33, 10, () => (b, x, y) => {
      b.rect(x - 4, y - 16, 9, 15, 0x1c1210);
      b.rect(x - 3, y - 16, 7, 15, 0x6a452c);
      b.rect(x - 3, y - 16, 2, 15, 0x94653e);
      b.rect(x + 2, y - 16, 2, 15, 0x442a1c);
      for (const [dx, w1] of [[-7, 5], [3, 6]]) { b.rect(x + dx, y - 3, w1, 3, 0x1c1210); b.rect(x + dx + 1, y - 3, w1 - 2, 2, 0x6a452c); }
    }, 0.3);
    s.row(27, 3, 6, (i) => tree(15 + r() * 3, leaf(), i * 71 + 3));
    s.row(27, 15, 6, (i) => tree(12 + r() * 3, leaf(), i * 53 + 11, i % 5 === 2 ? 0xff9cc0 : i % 7 === 4 ? 0xff7050 : 0), 0.5);
    s.row(23, 27, 9, (i) => tree(6 + r() * 3, leaf(), i * 37 + 29, i % 6 === 1 ? 0xffe066 : 0), 0.2, 0.86);
    s.row(20, 37, 14, (i) => (i % 5 === 0 ? cap('red') : i % 5 === 1 ? fern : tuft(0x3a8a3c, 0x7cc850, i)), 0.5, 0.72);
    s.row(26, 39, 18, () => bloom(at(PETALS, r)), 0, 0.62);
  },
  pantano: (s, _l, r) => {
    const w = sway(r, 2.4);
    s.fill((u) => 28 + w(u), (u, v) => (v > 20 ? 0x12140c : (u * 3 + v) % 7 ? 0x1a2016 : 0x222c1c));
    s.shade(0x1a1e08, 0.55, 13);
    s.row(30, 4, 8, (i) => tree(15 + r() * 4, r() < 0.3 ? MARSH_DRY : MARSH, i * 67 + 5));
    s.row(29, 16, 8, (i) => tree(11 + r() * 4, r() < 0.3 ? MARSH_DRY : MARSH, i * 41 + 9), 0.5);
    if (s.edge !== 'down') s.row(27, s.edge === 'up' ? 24 : 26, 8, (i) => moss(9 + r() * 5, [0x98a856, 0x6e8440, 0x46582c], i * 17), 0.25, 0.8);
    s.row(46, 30, 12, (i) => root(11 + r() * 5, 9 + r() * 4, i % 2 ? 1 : -1), 0.1);
    s.row(46, 35, 16, (i) => (i % 2 ? glowCap : cap('violet')), 0.6, 0.85);
    s.row(20, 38, 14, (i) => tuft(0x4a6a2c, 0x86a848, i), 0.4, 0.75);
  },
  cueva: (s, l, r) => {
    const w = sway(r, 2.6);
    const dark = mixColor(l.wall, NIGHT, 0.7);
    s.fill((u) => 27 + w(u), () => dark);
    s.shade(0x1a1008, 0.6, 14);
    const tone = () => mixColor(l.rock, r() < 0.5 ? 0x5a4030 : 0x6a6474, 0.3);
    s.row(32, 5, 8, (i) => rock(18 + r() * 4, 14 + r() * 3, mixColor(tone(), dark, 0.35), l.rock, i * 91 + 7));
    s.row(27, 18, 8, (i) => rock(13 + r() * 4, 10 + r() * 3, tone(), l.rockTop, i * 57 + 21), 0.5);
    s.row(24, 29, 12, (i) => rock(6 + r() * 4, 5 + r() * 2.5, tone(), l.rockTop, i * 43 + 3), 0.2, 0.8);
    s.row(80, 33, 26, (i) => gems([[-0.55, 11, 6, i % 2 ? 0x9a7cf0 : 0x5cc8f0, -4], [0.6, 10, 5, i % 2 ? 0x7c6ae0 : 0x4aa8e8, 5], [0.05, 17, 7, i % 2 ? 0xb89cff : 0x86e0ff, 0]]), 0.35);
    s.row(80, 36, 20, () => glowCap, 0.85, 0.8);
    s.row(22, 38, 14, (i) => rock(2.4 + r() * 1.6, 2 + r(), l.rock, l.rockTop, i * 19), 0.3, 0.6);
  },
  volcan: (s, l, r) => {
    const w = sway(r, 2.2);
    const n = s.flat ? s.b.noise(5, 24, 5) : s.b.noise(6, 5, 24);
    const LAVA = [0x7a1410, 0xc82c14, 0xf05a1c, 0xff9a30, 0xffd860];
    // Entre las piedras se ve la lava
    s.fill((u) => 27 + w(u), (u, v, x, y) => LAVA[s.b.step(n(x, y) * 4.4 + (v > 10 ? 0.7 : 0) - (v > 24 ? 1.6 : 0), x, y, 4, 0.8)]);
    s.shade(0x1c0806, 0.6, 13);
    // Resplandor en el suelo
    for (let u = 0; u < WALL_L; u++) for (let v = WALL_T - 4; v < D; v++) { const [x, y] = s.at(u, v); const q = s.b.step((1 - (v - WALL_T + 4) / 20) * 3.4, x, y, 3, 1); if (q) s.b.set(x, y, 0xff5a1c, q * 0.045); }
    const [base, top] = [0x3a2a30, 0x6e5450];
    s.row(31, 4, 6, (i) => rock(16 + r() * 3, 13 + r() * 3, mixColor(base, NIGHT, 0.3), base, i * 83 + 5));
    s.row(29, 17, 6, (i) => rock(12 + r() * 3, 10 + r() * 2, base, top, i * 47 + 13), 0.5);
    s.row(27, 28, 10, (i) => rock(6 + r() * 4, 5 + r() * 2.4, mixColor(l.rock, base, 0.5), top, i * 29 + 31), 0.2, 0.82);
    s.row(64, 27, 20, () => (b, x, y) => {
      // Hilo de lava que rezuma y gotea hasta el suelo
      for (let k = 0; k < 12; k++) { b.rect(x - 1, y - 6 + k, 4, 1, 0x3a0c0c); b.rect(x, y - 6 + k, 2, 1, k % 4 === 1 ? 0xffe28a : 0xff8a28); }
      b.oval(x + 1, y + 7, 6, 2.6, 0x3a0c0c);
      b.oval(x + 1, y + 7, 5, 1.8, 0xf05a1c);
      b.oval(x, y + 6.6, 2.6, 1, 0xffd860);
    }, 0.6, 0.9);
    s.row(24, 38, 14, (i) => rock(2.4 + r() * 1.6, 2 + r(), base, top, i * 19), 0.3, 0.6);
  },
  mar: (s, l, r) => {
    const w = sway(r, 2.4);
    const deep = 0x123a66;
    s.fill((u) => 27 + w(u), (u, v) => (v < 10 ? 0x1c5490 : (u + v * 2) % 9 ? deep : 0x1a4a80));
    s.shade(0x6a4a20, 0.45, 12);
    const base = 0x56708e;
    const top = 0x9cb4c8;
    s.row(31, 5, 8, (i) => rock(17 + r() * 4, 13 + r() * 3, mixColor(base, deep, 0.45), mixColor(top, deep, 0.35), i * 77 + 9, 0x2f8a7a));
    s.row(28, 18, 8, (i) => rock(12 + r() * 4, 10 + r() * 2, base, top, i * 61 + 3, i % 3 ? undefined : 0x3f9a7a), 0.5);
    s.row(25, 29, 10, (i) => rock(6 + r() * 3.5, 5 + r() * 2, mixColor(l.rock, base, 0.4), top, i * 31 + 17), 0.2, 0.75);
    s.row(46, 33, 14, (i) => coral([0xff7a8c, 0xff9a4a, 0xc878e8, 0xffc84a][i % 4], 15 + r() * 5, i * 13), 0.4, 0.92);
    s.row(40, 34, 18, (i) => sponge([0xffb84a, 0x5ad0c0, 0xf07ab0][i % 3], 4 + r() * 1.6), 0.9, 0.85);
    // Espuma a ratos y conchas
    s.row(20, 39, 12, (i) => (b, x, y) => { if (i % 4 === 2) b.stamp(x - 3, y - 3, ['.lwl.', 'lPlPl', 'PlPlP', '.PPP.'], { l: 0xffe4e2, w: 0xffffff, P: 0xe094a4 }); else for (const [dx, q] of [[-4, 2], [0, 2.6], [4, 1.8]]) b.oval(x + dx, y - 1, q, q * 0.6, 0xffffff, 0.85); }, 0.2, 0.7);
  },
  nieve: (s, _l, r) => {
    const w = sway(r, 2);
    s.fill((u) => 28 + w(u), (u, v, x, y) => (v < 6 ? 0xe6f0fa : [0x5c8cb8, 0x74a8d0, 0x92c2e4][s.b.step(((v * 1.3 + Math.sin(u / 5) * 2) % 9) / 3.4, x, y, 2)]));
    s.shade(0x4a6a9a, 0.4, 13);
    if (s.edge === 'up') {
      s.row(36, 9, 5, (i) => puff(15 + r() * 3, SNOW, i * 23 + 1));
      s.row(32, 14, 4, (i) => icicles(i * 7 + 2), 0.5);
      s.row(64, 31, 18, (i) => (b, x, y) => pine(b, x, y, 28 + r() * 6, i * 57 + 3), 0.3, 0.9);
    } else {
      s.row(34, 6, 8, (i) => puff(14 + r() * 4, SNOW, i * 23 + 1));
      s.row(32, 19, 8, (i) => puff(11 + r() * 4, SNOW, i * 41 + 7), 0.5);
      s.row(64, 22, 18, (i) => (b, x, y) => pine(b, x, y + 7, 26 + r() * 6, i * 57 + 3), 0.3, 0.9);
    }
    s.row(26, 32, 8, (i) => puff(7 + r() * 3.4, SNOW, i * 19 + 5), 0.2);
    s.row(80, 35, 30, () => gems([[-0.5, 9, 5, 0x86d0ff, -4], [0.6, 9, 5, 0xa8e0ff, 4], [0.05, 14, 6, 0xc4ecff, 0]]), 0.75, 0.8);
    s.row(27, 38, 14, (i) => puff(3 + r() * 2, SNOW, i * 11), 0.4, 0.7);
  },
  cumbre: (s, l, r) => {
    const w = sway(r, 2.4);
    const dark = mixColor(l.wall, NIGHT, 0.45);
    s.fill((u) => 27 + w(u), (u, v) => ((u * 7 + v * 13) % 31 === 0 ? 0xc8b0ff : dark));
    s.shade(0x3a2470, 0.45, 13);
    s.row(32, 5, 8, (i) => rock(17 + r() * 4, 13 + r() * 3, mixColor(l.rock, dark, 0.4), l.rock, i * 87 + 7));
    s.row(28, 18, 8, (i) => rock(12 + r() * 4, 10 + r() * 2, l.rock, l.rockTop, i * 51 + 19), 0.5);
    s.row(54, 28, 14, (i) => gems([[-0.6, 14, 7, 0x86d0ff, -5], [0.62, 13, 6, 0xc09aff, 5], [0.05, 21, 8, i % 2 ? 0xc09aff : 0x9ad8ff, 0], [-0.25, 9, 5, 0xe8d0ff, -3]]), 0.35);
    s.row(24, 33, 8, (i) => puff(6.5 + r() * 3.5, CLOUD, i * 29 + 5), 0.1, 0.9);
    s.row(30, 39, 12, (i) => puff(3 + r() * 2, CLOUD, i * 13), 0.6, 0.6);
  },
};

// --- Biomas construidos: sillares, ventanas y pilastras ---

/** Sillar de una hilera: junta, canto con luz arriba y a la izquierda, y grano. `j`: dónde cae en su alto. */
function block(b: Board, t: Ramp, x: number, y: number, u: number, j: number, row: number, w: number, h: number, mid: number) {
  const off = row % 2 ? w / 2 : 0;
  const k = Math.floor((u + off) / w);
  const i = (((u + off) % w) + w) % w;
  if (j === h - 1 || i === 0) return t[0];
  const tint = (b.speck(((k % 64) + 64) % 64, row, 17) - 0.5) * 1.5;
  let v = mid + tint + (j === 0 || i === 1 ? 1.1 : j === h - 2 || i === w - 1 ? -0.8 : 0);
  const g = b.speck(x, y, 3);
  if (g > 0.93) v -= 0.9;
  else if (g < 0.05) v += 0.7;
  return t[clamp(Math.round(v), 1, t.length - 1)];
}

const GOTHIC = ramp(0x5a4888);
export const GOTHIC_TOP = ramp(0x7c68ac);
export const GOLD: Ramp = [0x5a3a18, 0x9a6c2c, 0xd8a848, 0xffe48a];

function gothic(s: Strip) {
  const { b, edge } = s;
  const P = 80;
  const up = edge === 'up';
  s.fill(() => WALL_T, (u, v, x, y) => {
    if (up) {
      if (v < 8) return v === 7 ? GOTHIC[0] : v === 0 ? GOTHIC_TOP[5] : block(b, GOTHIC_TOP, x, y, u, v, 0, 20, 8, 3.4);
      if (v < 10) return v === 8 ? GOLD[2] : GOLD[1];
      if (v > 27) return v === 28 ? GOTHIC_TOP[4] : v === 31 ? GOTHIC[0] : GOTHIC_TOP[2];
      return block(b, GOTHIC, x, y, u, (v - 10) % 6, Math.floor((v - 10) / 6), 16, 6, 2.6);
    }
    // Vista desde arriba: remate de losas y, junto a la sala, el canto dorado y la cara en sombra
    if (v > 27) return v === 28 ? GOLD[1] : v === 31 ? GOTHIC[0] : GOTHIC[1];
    if (v === 27) return GOLD[2];
    return block(b, GOTHIC_TOP, x, y, u, v % 14, Math.floor(v / 14), 20, 14, edge === 'down' ? 3 : 2.7);
  });
  s.shade(0x140a30, 0.55, 14);
  if (up) for (let i = 0; i < WALL_L / P; i++) {
    const c = i * P + P / 2;
    if (i % 2 === 0) {
      // Vidriera en arco, con su luz en el suelo
      for (let v = 11; v < 28; v++) for (let k = -9; k < 9; k++) {
        const arch = v < 19 ? Math.hypot(k + 0.5, v - 19.5) : Math.abs(k + 0.5);
        if (arch > 9) continue;
        const rim = arch > 7.6 || v === 27;
        const lead = k === -1 || k === 0 ? v > 12 && (k === 0) : (v - 11) % 6 === 5;
        const glass = [0x5ad0ff, 0xb48cff, 0xff7ac0, 0xffd860][(Math.floor((v - 11) / 6) + (k < 0 ? 0 : 1) + i) % 4];
        b.set(c + k, v, rim ? (k < 0 ? GOLD[3] : GOLD[1]) : lead ? 0x1c1238 : mixColor(glass, 0xffffff, k < -3 || v < 15 ? 0.4 : 0.05));
      }
      for (let v = WALL_T; v < D; v++) for (let k = -11; k < 11; k++) { const q = b.step((1 - (v - WALL_T) / 18) * 3, c + k, v, 3, 1); if (q && Math.abs(k) < 7 + (v - WALL_T) * 0.25) b.set(c + k, v, k < -3 ? 0x8ad8ff : k < 4 ? 0xc8a0ff : 0xffa0d0, q * 0.09); }
    } else {
      // Estandarte con una Poké Ball bordada
      b.rect(c - 9, 9, 18, 2, GOLD[2]);
      for (let k = -7; k < 7; k++) { const len = 17 + (Math.abs(k + 0.5) < 3.5 ? 4 - Math.floor(Math.abs(k + 0.5)) : 0); for (let v = 11; v < 11 + len; v++) b.set(c + k, v, k === -7 || k === 6 || v === 10 + len ? GOLD[1] : k < -3 ? 0xb0385c : k > 3 ? 0x701c40 : 0x8e2a4e); }
      b.stamp(c - 4, 15, ['..gggg..', '.g....g.', 'g..gg..g', 'ggg..ggg', 'g..gg..g', '.g....g.', '..gggg..'], { g: GOLD[3] });
    }
  }
  // Pilastras que sobresalen hacia la sala
  for (let i = 0; i < WALL_L / P; i++) for (let k = -7; k < 7; k++) for (let v = up ? 2 : 14; v < 37; v++) {
    const [x, y] = s.at(i * P + k, v);
    const e = Math.abs(k + 0.5);
    const wide = up ? v < 9 || v > 29 : v > 18;
    if (e > (wide ? 7 : 5.5)) continue;
    const side = s.flat ? k : -k * (edge === 'left' ? 1 : -1);
    if (e > (wide ? 6 : 4.5) || v === 36 || (up && (v === 2 || v === 9 || v === 29))) b.set(x, y, GOTHIC[0]);
    else if (up && (v === 8 || v === 30)) b.set(x, y, GOLD[2]);
    else b.set(x, y, GOTHIC_TOP[clamp(Math.round(4.4 - (side + 6) * 0.28 + (b.speck(x, y, 9) > 0.9 ? -1 : 0) + (up ? 0 : v > 30 ? -1 : 0.4)), 0, 5)]);
  }
  // Velas al pie de cada pilastra
  for (let i = 0; i < WALL_L / P; i++) if (i % 2) for (const [du, h] of [[-12, 5], [12, 6], [16, 4]]) {
    const [x, y] = s.at(i * P + du, 38);
    b.oval(x, y - 3, 8, 6, 0xffb84a, 0.1);
    b.rect(x - 1, y - h, 3, h + 1, 0xd8c8b0);
    b.rect(x - 1, y - h, 1, h + 1, 0xfff4dc);
    b.rect(x, y - h - 2, 1, 2, 0xffe48a);
    b.set(x, y - h - 3, 0xff9a30);
  }
}

export const BRICK = ramp(0xa8604a);
export const STONE = ramp(0xb8b4ac);
const TRIM: Ramp = [0x5a6478, 0xa8b4c8, 0xe4ebf4, 0xffffff];

function town(s: Strip, r: Rnd) {
  const { b, edge } = s;
  if (edge === 'up') {
    s.fill(() => WALL_T, (u, v, x, y) => {
      if (v < 6) return [0x2a3450, 0x4a6aa8, 0x6a90cc, 0x4a6aa8, 0x3a5488, 0x1c2440][v];
      if (v < 8) return TRIM[v === 6 ? 2 : 1];
      if (v > 27) return v === 28 ? STONE[5] : v === 31 ? STONE[0] : (u % 24 === 0 ? STONE[1] : STONE[3]);
      return block(b, BRICK, x, y, u, (v - 8) % 4, Math.floor((v - 8) / 4), 8, 4, 2.9);
    });
    s.shade(0x20283c, 0.5, 13);
    for (let i = 0; i < 5; i++) {
      const c = i * 64 + 32;
      if (i === 2) {
        // Escaparate con toldo a rayas
        b.rect(c - 20, 14, 40, 14, TRIM[0]);
        for (let v = 15; v < 27; v++) for (let k = -19; k < 19; k++) b.set(c + k, v, Math.abs(k) < 1 ? TRIM[2] : (k + v) % 13 < 3 ? 0xd8f4ff : v > 22 ? 0x5a8ac0 : 0xffe6a0);
        for (const [dx, col] of [[-13, 0xe85a4a], [-6, 0x4a90e0], [7, 0x5ac070], [14, 0xffc040]]) { b.oval(c + dx, 24, 2.6, 2.4, 0x2a3450); b.oval(c + dx, 24, 1.8, 1.6, col); }
        for (let v = 9; v < 17; v++) for (let k = -22; k < 22; k++) if (v < 14 || ((k + 22) % 8 < 7 && v < 16)) b.set(c + k, v, v === 9 ? TRIM[0] : ((k + 22) >> 3) % 2 ? (v < 12 ? 0xffffff : 0xd8dce8) : v < 12 ? 0xf0685a : 0xc8443c);
        continue;
      }
      // Dos ventanas con marco blanco, cortinas y jardinera
      for (const dx of [-15, 6]) {
        const lit = (i * 2 + (dx > 0 ? 1 : 0)) % 3 !== 1;
        b.rect(c + dx - 1, 10, 12, 14, TRIM[0]);
        b.rect(c + dx, 11, 10, 12, TRIM[2]);
        b.rect(c + dx + 1, 12, 8, 10, lit ? 0xffd878 : 0x5a86b8);
        b.rect(c + dx + 1, 12, 8, 2, lit ? 0xfff0b8 : 0xa8d4f0);
        b.rect(c + dx + 1, 14, 1, 7, lit ? 0xf09a5a : 0x7ca8d0);
        b.rect(c + dx + 8, 14, 1, 7, lit ? 0xf09a5a : 0x7ca8d0);
        b.rect(c + dx + 4, 12, 1, 10, TRIM[2]);
        b.rect(c + dx - 1, 24, 12, 3, 0x7a4a30);
        for (let k = 0; k < 11; k++) b.set(c + dx - 1 + k, 23 + (k % 2), k % 3 === 1 ? at([0xff7a9c, 0xffe066, 0xffffff], r) : 0x4a9a44);
        if (lit) for (let v = WALL_T; v < D; v++) for (let k = -2; k < 13; k++) { const q = b.step((1 - (v - WALL_T) / 16) * 3, c + dx + k, v, 3, 1); if (q > 0) b.set(c + dx + k, v, 0xffd070, q * 0.06); }
      }
      // Farol entre las dos
      if (i % 2) { for (const [q, a] of [[13, 0.1], [8, 0.16]]) b.oval(c, 13, q, q * 0.8, 0xffd860, a); b.rect(c - 2, 9, 4, 8, 0x1c2438); b.rect(c - 1, 11, 2, 5, 0xffe890); }
    }
  } else {
    // Jardinera de ladrillo con su seto
    s.fill(() => WALL_T, (u, v, x, y) => {
      if (v < 3 || v > 25) return v === 0 || v === 31 ? STONE[0] : v === 26 || v === 2 ? STONE[5] : u % 22 === 0 ? STONE[1] : v > 29 ? BRICK[2] : STONE[3];
      return (u + v) % 4 ? 0x14301c : 0x1c4428;
    });
    s.shade(0x20283c, 0.45, 12);
    s.row(19, 9, 3, (i) => tree(8 + r(), FOREST, i * 31 + 7));
    s.row(19, 18, 3, (i) => tree(8 + r(), i % 4 === 1 ? FOREST_WARM : FOREST, i * 43 + 3, i % 3 === 0 ? at([0xff8ab4, 0xffe066, 0xffffff], r) : 0), 0.5);
  }
  // Al pie: macetas, una boca de riego y hierbas entre las losas
  s.row(64, 36, 8, (i) => (b2, x, y) => {
    if (i % 5 === 3) { b2.oval(x, y + 1, 5, 2, NIGHT, 0.35); b2.stamp(x - 4, y - 10, ['..kkkk..', '.krRRrk.', '.krRrrk.', 'kkkkkkkk', '.krRrrk.', 'krrRrrrk', 'kyrRrryk', '.krRrrk.', '.krRrrk.', 'kkkkkkkk'], { k: 0x4a1420, r: 0xc83c3c, R: 0xf07a6a, y: 0xffd860 }); return; }
    b2.oval(x, y + 1, 7, 2.6, NIGHT, 0.35);
    b2.stamp(x - 5, y - 6, ['kkkkkkkkkk', 'koOOooooqk', 'kkkkkkkkkk', '.koOoooqk.', '.koOoooqk.', '..kkkkkk..'], { k: 0x4a2418, o: 0xb8683c, O: 0xe09a64, q: 0x8a4628 });
    crown(b2, x, y - 10, 6.5, i % 2 ? FOREST : FOREST_WARM, i * 17 + 2);
    b2.stamp(x - 4, y - 13, BLOOM, { p: 0xff8ab4, y: 0xffffff });
    b2.stamp(x + 2, y - 10, BLOOM, { p: 0xffffff, y: 0xffd84a });
  }, 0.5, 0.9);
  s.row(30, 35, 16, (i) => tuft(0x5a9a4a, 0x8cc860, i), 0.2, 0.55);
}

/** Tira de pared de un bioma: horizontal (320 × 50) arriba y abajo, vertical (50 × 320) a los lados. */
export function wallPixels(look: WallLook, edge: Edge): Painted {
  const r = mulberry32({ up: 11, down: 23, left: 37, right: 51 }[edge]);
  const s = new Strip(edge, r);
  if (look.id === 'torre') gothic(s);
  else if (look.id === 'ciudad') town(s, r);
  else (WILD[look.id] ?? WILD.bosque)(s, look, r);
  s.flush();
  return s.done();
}

// --- Esquinas: lo más grande de cada bioma, tapando la unión de dos paredes ---

/** Esquina de la sala (66 × 66): tapa donde se juntan dos tiras. El dibujo cae en la pared y asoma un poco al suelo. */
export function wallCornerPixels(look: WallLook, corner: Corner): Painted {
  const b = new Board(WALL_CORNER, WALL_CORNER, true);
  const [right, low] = [corner[1] === 'e', corner[0] === 's'];
  /** (u, v) desde la esquina de fuera hacia dentro. */
  const put = (u: number, v: number, draw: Draw) => draw(b, right ? WALL_CORNER - 1 - u : u, low ? WALL_CORNER - 1 - v : v);
  const list: [number, number, Draw][] = [];
  const add = (u: number, v: number, d: Draw) => list.push([u, v, d]);
  const seed = { nw: 3, ne: 14, sw: 25, se: 36 }[corner];
  const r = mulberry32(seed);
  switch (look.id) {
    case 'pantano':
      add(4, 34, tree(12, MARSH, seed + 1));
      add(34, 4, tree(12, MARSH_DRY, seed + 2));
      add(14, 15, tree(20, MARSH, seed + 3));
      add(34, 24, tree(9, MARSH, seed + 4));
      add(22, 37, root(13, 12, right ? -1 : 1));
      add(33, 36, glowCap);
      break;
    case 'cueva':
      add(12, 12, rock(22, 18, look.rock, look.rockTop, seed));
      add(33, 18, rock(12, 10, look.rock, look.rockTop, seed + 5));
      add(18, 32, rock(12, 9, look.rock, look.rockTop, seed + 9));
      add(33, 33, gems([[-0.6, 14, 7, 0x9a7cf0, -5], [0.62, 13, 6, 0x5cc8f0, 6], [0.05, 23, 9, 0xb89cff, 0]]));
      break;
    case 'volcan':
      add(12, 12, rock(22, 18, 0x3a2a30, 0x6e5450, seed));
      add(33, 17, rock(12, 10, 0x4a363a, 0x7a5e58, seed + 5));
      add(17, 32, rock(12, 9, 0x4a363a, 0x7a5e58, seed + 9));
      add(30, 30, (q, x, y) => { q.oval(x, y, 10, 6, 0x2a0c0c); q.oval(x, y, 8.6, 4.8, 0xd03018); q.oval(x - 0.5, y - 0.4, 6, 3, 0xff8a28); q.oval(x - 1, y - 0.8, 3, 1.4, 0xffe28a); });
      break;
    case 'mar':
      add(12, 12, rock(21, 17, 0x56708e, 0x9cb4c8, seed, 0x2f8a7a));
      add(33, 18, rock(12, 10, 0x56708e, 0x9cb4c8, seed + 5));
      add(18, 32, rock(12, 9, 0x56708e, 0x9cb4c8, seed + 9));
      add(30, 33, coral(0xff7a8c, 22, seed));
      add(38, 29, sponge(0xffc84a, 5));
      break;
    case 'nieve':
      add(10, 10, puff(17, SNOW, seed));
      add(32, 13, puff(11, SNOW, seed + 4));
      add(13, 31, puff(12, SNOW, seed + 6));
      add(20, 34, (q, x, y) => pine(q, x, y, 38, seed * 7));
      add(35, 32, (q, x, y) => pine(q, x, y, 25, seed * 5 + 1));
      add(30, 36, puff(6, SNOW, seed + 8));
      break;
    case 'cumbre':
      add(12, 12, rock(21, 17, look.rock, look.rockTop, seed));
      add(27, 32, gems([[-0.7, 18, 8, 0x86d0ff, -7], [0.72, 17, 8, 0xc09aff, 7], [0.05, 31, 11, 0xb490ff, 0], [-0.3, 13, 6, 0xe8d0ff, -4]]));
      add(38, 36, puff(7, CLOUD, seed + 4));
      add(18, 37, puff(8, CLOUD, seed + 5));
      break;
    case 'torre':
      // Torreón cuadrado visto desde arriba, con su brasero
      for (let v = 0; v < 42; v++) for (let u = 0; u < 42; u++) {
        const [x, y] = [right ? WALL_CORNER - 1 - u : u, low ? WALL_CORNER - 1 - v : v];
        const e = Math.min(x - (right ? WALL_CORNER - 42 : 0), y - (low ? WALL_CORNER - 42 : 0), (right ? WALL_CORNER : 42) - 1 - x, (low ? WALL_CORNER : 42) - 1 - y);
        const lit = (right ? x - (WALL_CORNER - 42) : x) + (low ? y - (WALL_CORNER - 42) : y) < 41;
        b.set(x, y, e === 0 ? GOTHIC[0] : e < 3 ? GOTHIC_TOP[lit ? 5 : 1] : e < 5 ? GOLD[lit ? 2 : 1] : e === 5 ? GOTHIC[0] : block(b, GOTHIC_TOP, x, y, x, y % 9, Math.floor(y / 9), 12, 9, 2.6));
      }
      add(20, 20, (q, x, y) => {
        for (const [k, a] of [[20, 0.1], [14, 0.14]]) q.oval(x, y, k, k, 0xb08cff, a);
        q.oval(x, y + 1, 9, 8.6, GOTHIC[0]);
        q.oval(x, y, 8, 7.6, GOLD[1]);
        q.oval(x - 0.6, y - 0.8, 7, 6.4, GOLD[2]);
        q.oval(x, y, 5.4, 4.8, 0x2a1450);
        q.oval(x, y, 4.4, 3.8, 0x7a4ae0);
        q.oval(x - 0.5, y - 0.5, 2.6, 2.2, 0xd8c0ff);
      });
      break;
    case 'ciudad':
      add(20, 20, (q, x, y) => {
        q.oval(x + 1, y + 3, 21, 20, NIGHT, 0.3);
        q.oval(x, y, 20, 19, STONE[0]);
        q.oval(x, y, 19, 18, STONE[4]);
        q.oval(x + 0.6, y + 0.8, 18, 17, STONE[2]);
        q.oval(x, y, 15.6, 14.6, 0x3a2418);
        crown(q, x, y - 3, 17, FOREST, seed * 9);
        for (const [dx, dy] of [[-8, -8], [3, -11], [7, 0], [-4, 3], [-11, 1]]) q.stamp(x + dx, y - 3 + dy, BLOOM, { p: 0xffb0cc, y: 0xffffff });
      });
      break;
    default:
      add(4, 34, tree(12, FOREST_COLD, seed + 1));
      add(34, 4, tree(12, FOREST, seed + 2));
      add(14, 15, tree(21, r() < 0.5 ? FOREST : FOREST_WARM, seed + 3, corner === 'ne' ? 0xff9cc0 : 0));
      add(34, 25, tree(9, FOREST, seed + 4));
      add(22, 34, tree(8, FOREST_WARM, seed + 5, 0xffe066));
      add(33, 37, cap('red'));
      add(40, 32, fern);
  }
  list.sort((p, q) => (low ? q[1] - p[1] : p[1] - q[1])).forEach(([u, v, d]) => put(u, v, d));
  return { w: b.s, h: b.h, px: b.px };
}

/** Saliente: el pico que forman dos paredes que dan la vuelta (salas en L o con entrantes). Va centrado en la punta. */
export const WALL_TIP = 60;
export function wallTipPixels(look: WallLook): Painted {
  const b = new Board(WALL_TIP, WALL_TIP, true);
  const c = WALL_TIP / 2;
  b.oval(c + 1, c + 6, 24, 20, NIGHT, 0.3);
  const put = (dx: number, dy: number, d: Draw) => d(b, c + dx, c + dy);
  switch (look.id) {
    case 'pantano': put(0, -1, tree(19, MARSH, 5)); put(12, 13, glowCap); break;
    case 'cueva': put(0, 0, rock(21, 18, look.rock, look.rockTop, 9)); put(-13, 14, gems([[-0.5, 10, 5, 0x5cc8f0, -4], [0.05, 15, 6, 0xb89cff, 0]])); break;
    case 'volcan': put(0, 0, rock(21, 18, 0x3a2a30, 0x6e5450, 9)); put(12, 13, rock(7, 6, 0x4a363a, 0x7a5e58, 4)); break;
    case 'mar': put(0, 0, rock(21, 18, 0x56708e, 0x9cb4c8, 9, 0x2f8a7a)); put(-12, 18, coral(0xff7a8c, 14, 3)); put(13, 15, sponge(0xffc84a, 4)); break;
    case 'nieve': put(0, 3, puff(16, SNOW, 4)); put(0, 11, (q, x, y) => pine(q, x, y, 36, 11)); put(10, 16, puff(6, SNOW, 8)); break;
    case 'cumbre': put(0, 0, rock(19, 16, look.rock, look.rockTop, 9)); put(0, 14, gems([[-0.6, 14, 7, 0x86d0ff, -6], [0.62, 14, 7, 0xc09aff, 6], [0.05, 26, 10, 0xb490ff, 0]])); put(-12, 17, puff(6, CLOUD, 3)); put(13, 16, puff(6.5, CLOUD, 5)); break;
    case 'torre':
    case 'ciudad': {
      const k = wallCornerPixels(look, 'nw');
      const off = c - 20;
      k.px.forEach((q, i) => { const [x, y] = [i % k.w, Math.floor(i / k.w)]; if (q >>> 24 < 255 && x < 42 && y < 42) b.set(x + off, y + off, q & 0xffffff, 1 - (q >>> 24) / 255); });
      break;
    }
    default: put(0, -1, tree(20, FOREST, 5)); put(13, 12, tree(8, FOREST_WARM, 8, 0xffe066)); put(-13, 15, cap('red'));
  }
  return { w: WALL_TIP, h: WALL_TIP, px: b.px };
}
