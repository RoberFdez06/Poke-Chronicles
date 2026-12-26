// Suelo propio de cada arena a la que se cae con el jefe (fase 2): una baldosa de 256 × 256 pintada píxel a píxel que casa
// por los cuatro lados. Tonos juntos y apagados, como los de floorArt.ts: encima tienen que leerse los ataques.
// Sin Phaser: se prueba con node --test.
import type { FallTheme } from '../../level/arenaPhase.ts';
import { Board, clamp } from './board.ts';
import { mixColor } from './tint.ts';

type Ramp = readonly number[];
export const ARENA_TILE = 256;
const S = ARENA_TILE;
const TAU = Math.PI * 2;

/** Losas irregulares con bisel: luz arriba a la izquierda, sombra abajo a la derecha. `seam(x, y, gap)`: color de la junta. */
function plates(b: Board, o: { cols: number; rows: number; seed: number; jitter?: number; gap: number; t: Ramp; grain?: number; seam: (x: number, y: number, gap: number) => number }) {
  const at = b.cells(o.cols, o.rows, o.jitter ?? 0.8, o.seed, 1.15);
  const n = b.noise(o.seed + 1, 9);
  const mid = (o.t.length - 1) / 2;
  b.each((x, y) => {
    const c = at(x, y);
    if (c.gap < o.gap) return o.seam(x, y, c.gap);
    const edge = c.gap < o.gap + 2 ? (c.dx + c.dy < 0 ? 1.1 : -1.1) : 0;
    const s = b.speck(x, y, o.seed + 2);
    const v = mid + 0.5 + (c.v - 0.5) * 1.3 + (n(x, y) - 0.5) * 1.8 + edge + (s > 0.96 ? -(o.grain ?? 1) : s < 0.03 ? (o.grain ?? 1) * 0.7 : 0);
    return o.t[b.step(v, x, y, o.t.length - 1, 0.5)];
  });
}

/** Losas rectas a hiladas, cada una partida por sitios distintos. */
function courses(b: Board, o: { row: number; w: number; seed: number; t: Ramp; seam: number; lip: number; grain?: number }) {
  const n = b.noise(o.seed, 8);
  const rows = S / o.row;
  b.each((x, y) => {
    const j = Math.floor(y / o.row);
    const shift = Math.floor(b.speck(j % rows, 1, o.seed) * o.w);
    const u = b.wrap(x + shift) % o.w;
    const v = y % o.row;
    if (u < 1 || v < 1) return o.seam;
    const id = b.speck(Math.floor(b.wrap(x + shift) / o.w), j, o.seed + 3);
    if (v === 1 || u === 1) return mixColor(o.t[2], o.lip, 0.5);
    if (v === o.row - 1 || u === o.w - 1) return mixColor(o.t[1], o.seam, 0.45);
    const s = b.speck(x, y, o.seed + 4);
    const k = (o.t.length - 1) / 2 + 0.5 + (id - 0.5) * 1.6 + (n(x, y) - 0.5) * 1.4 + (s > 0.96 ? -(o.grain ?? 1) : s < 0.03 ? 0.8 : 0);
    return o.t[b.step(k, x, y, o.t.length - 1, 0.5)];
  });
}

/** Grieta fina que baja quebrándose. */
function crack(b: Board, x: number, y: number, len: number, c: number, lit: number, seed: number) {
  let [px, py] = [x, y];
  for (let k = 0; k < len; k++) {
    b.set(px, py, c);
    b.set(px + 1, py + 1, lit, 0.4);
    const r = b.speck(k, seed, 77);
    if (r < 0.4) px += 1;
    else if (r < 0.7) px -= 1;
    if (r > 0.25) py += 1;
  }
}

/** Dibujos grabados en las losas: ojo, espiral, sol y olas. */
const GLYPHS = [
  ['..ggg..', '.g...g.', 'g..g..g', '.g...g.', '..ggg..'],
  ['.gggg.', 'g....g', 'g.gg.g', 'g.g..g', 'g..gg.', '.g....'],
  ['g..g..g', '.g.g.g.', '..g.g..', 'gg...gg', '..g.g..', '.g.g.g.', 'g..g..g'],
  ['..gg....', '.g..g..g', 'g....gg.', '........', '..gg....', '.g..g..g', 'g....gg.'],
];

/** Raíz gruesa que cruza la baldosa de lado a lado, con su lomo a la luz. */
function root(b: Board, y0: number, amp: number, r: number, seed: number, [d, m, l, h]: Ramp) {
  const y = (x: number) => y0 + Math.sin((x / S) * TAU + seed) * amp + Math.sin((x / S) * TAU * 3 + seed * 2.1) * amp * 0.35;
  for (let x = 0; x < S; x++) {
    const half = r * (0.8 + 0.3 * Math.sin((x / S) * TAU * 2 + seed));
    for (let k = -Math.ceil(half) - 1; k <= half + 3; k++) {
      const u = k / half;
      const c = u < -1 ? undefined : u > 1 ? 0x0c140c : u < -0.55 ? h : u < 0 ? l : u < 0.6 ? m : d;
      if (c === undefined) continue;
      const bark = b.speck((x + k) >> 2, Math.round(k), seed * 10 + 3);
      if (u > 1) b.set(x, y(x) + k, c, 0.35);
      else b.set(x, y(x) + k, bark > 0.8 ? mixColor(c, d, 0.6) : c);
    }
  }
}

const FLOORS: Record<FallTheme, (b: Board) => void> = {
  // Costra de basalto: por las juntas asoma la lava
  lava: (b) => {
    const hot = b.noise(3, 6);
    plates(b, { cols: 6, rows: 6, seed: 11, gap: 1.5, t: [0x2a1a1c, 0x352224, 0x412b2b, 0x4e3533, 0x5c403b], seam: (x, y, g) => {
      const h = hot(x, y);
      return h > 0.52 ? (g < 0.6 && h > 0.6 ? 0xffb040 : h > 0.58 ? 0xf0601c : 0xb03814) : 0x140a0c;
    } });
    for (const o of b.scatter(6, 6, 34, 12)) if (o.v > 0.6) b.rect(o.x, o.y, 2, 1, o.w > 0.5 ? 0xf0601c : 0x8a3018);
  },
  // Tierra quemada con ríos de fuego
  magma: (b) => {
    const hot = b.noise(23, 4);
    plates(b, { cols: 4, rows: 5, seed: 21, gap: 2.4, t: [0x24130e, 0x301a12, 0x3c2218, 0x4a2c1e, 0x5a3826], grain: 1.4, seam: (x, y, g) => {
      const h = hot(x, y);
      return h < 0.4 ? 0x100806 : g < 0.9 ? (h > 0.55 ? 0xffc850 : 0xff8a28) : g < 1.7 ? 0xe04a18 : 0x7a2010;
    } });
    for (const o of b.scatter(7, 7, 30, 24)) if (o.v > 0.55) b.stamp(o.x, o.y, ['.l.', 'lmd', '.dd'], { l: 0x6e4a34, m: 0x4a2c1e, d: 0x1c0e0a });
  },
  // Templo hundido: losas mojadas con verdín y reflejos del agua
  inundada: (b) => {
    courses(b, { row: 32, w: 64, seed: 31, t: [0x2c5068, 0x355d76, 0x3f6a84, 0x4a7892, 0x5888a0], seam: 0x1c3a50, lip: 0x9cd0dc });
    // Luz que baila por el agua que cubre el suelo
    const net = b.cells(8, 8, 1, 33, 1.3);
    const wet = b.noise(34, 5);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const a = clamp((wet(x, y) - 0.3) * 1.4, 0, 0.42);
      const g = net(x + Math.sin(y / 8) * 2.5, y + Math.sin(x / 10) * 2).gap;
      if (a > 0.05 && g < 1.7) b.set(x, y, 0xa8e8f0, g < 0.8 ? a : a * 0.45);
    }
    for (const o of b.scatter(7, 8, 30, 35)) if (o.v > 0.5) b.stamp(o.x, Math.floor(o.y / 32) * 32 + 1, ['mmlm.mm', '.mdm.d.', '..d....'], { l: 0x6cb08a, m: 0x3f8468, d: 0x2a6050 });
  },
  // Caverna helada: placas de hielo viejo con vetas y nieve en las juntas
  hielo: (b) => {
    plates(b, { cols: 4, rows: 5, seed: 41, gap: 1.2, t: [0x8cbce0, 0x9ccaea, 0xacd6f2, 0xbce2f8, 0xd0eefc], grain: 0.6, seam: (x, y, g) => (g < 0.6 ? 0x7cb0da : b.speck(x >> 1, y >> 1, 4) > 0.35 ? 0xeef9ff : 0xc8e6f8) });
    for (const o of b.scatter(5, 6, 30, 43)) {
      const dir = o.w < 0.5 ? 1 : -1;
      for (let k = 0; k < 10 + o.v * 16; k++) b.set(o.x + k * dir, o.y + Math.floor(k * 0.6), k % 7 === 3 ? 0xffffff : 0xe4f6ff, 0.75);
    }
    for (const o of b.scatter(8, 9, 26, 44)) if (o.v > 0.7) b.stamp(o.x, o.y, ['.W.', 'WWW', '.W.'], { W: 0xffffff });
  },
  // Bosque profundo: mantillo oscuro, raíces y musgo
  raices: (b) => {
    const n = b.noise(51, 6);
    const m = b.noise(52, 16);
    const t = [0x24321e, 0x2d3d24, 0x37492a, 0x435631, 0x526539];
    b.each((x, y) => t[b.step((n(x, y) * 0.6 + m(x, y) * 0.4) * 7 - 1.2, x, y, 4, 0.5)]);
    // Hojarasca, hierba baja y musgo
    for (const o of b.scatter(20, 24, 14, 53)) {
      const c = [{ l: 0x8a6a34, m: 0x6a4c26, d: 0x2c2016 }, { l: 0x748a3c, m: 0x50682e, d: 0x223018 }, { l: 0xa8803c, m: 0x7c5426, d: 0x2c2016 }, { l: 0x5e7c38, m: 0x44602c, d: 0x223018 }][Math.floor(o.w * 4)];
      b.stamp(o.x, o.y, o.v < 0.34 ? ['.l.', 'lmd', '.d.'] : o.v < 0.6 ? ['ll..', '.mmd', '..d.'] : o.v < 0.8 ? ['l.l', 'mlm', '.m.'] : ['lm'], c);
    }
    const bark = [0x2c1e14, 0x4a3422, 0x664a30, 0x86663f];
    root(b, 60, 20, 5, 1.2, bark);
    root(b, 176, 26, 6.5, 4, bark);
    for (const o of b.scatter(5, 6, 34, 54)) if (o.v > 0.5) b.stamp(o.x, o.y, ['.mm.', 'mllm', 'mlmd', '.dd.'], { l: 0x8cb858, m: 0x5c8a3c, d: 0x2f5228 });
  },
  // Ruinas: sillares de arenisca, con glifos y arena en las juntas
  ruinas: (b) => {
    courses(b, { row: 32, w: 43, seed: 61, t: [0x7c6a50, 0x8a775a, 0x988566, 0xa69373, 0xb6a484], seam: 0x54452f, lip: 0xdccaa4 });
    for (let j = 0; j < 8; j++) for (let i = 0; i < 3; i++) {
      const v = b.speck(i, j, 62);
      if (v > 0.55) continue;
      const [x, y] = [i * 85 + 20 + Math.floor(v * 60), j * 32 + 14];
      b.stamp(x + 1, y + 1, GLYPHS[(i + j) % 4], { g: 0xc8b48c });
      b.stamp(x, y, GLYPHS[(i + j) % 4], { g: 0x5e4e38 });
    }
    for (const o of b.scatter(4, 5, 40, 63)) crack(b, o.x, o.y, 10 + o.v * 14, 0x54452f, 0xdccaa4, o.i);
    for (const o of b.scatter(6, 8, 30, 64)) if (o.v > 0.6) b.stamp(o.x, Math.floor(o.y / 32) * 32 + 1, ['mlmm', '.md.'], { l: 0x8ca858, m: 0x647e40, d: 0x4a6032 });
  },
  // Cámara del tiempo: placas de metal azul con filetes de oro
  tiempo: (b) => {
    const t = [0x1c2a44, 0x22324f, 0x293b5b, 0x314568, 0x3b5178];
    const n = b.noise(71, 7);
    b.each((x, y) => {
      const [u, v] = [x % 64, y % 64];
      const odd = (Math.floor(x / 64) + Math.floor(y / 64)) % 2;
      // Octógonos con un rombo en cada esquina
      const e = Math.min(u, 63 - u, v, 63 - v);
      const q = Math.min(u, 63 - u) + Math.min(v, 63 - v);
      if (q < 13) return q > 10.5 ? 0xb08c40 : q > 9 ? 0x141e34 : [0x4a6a94, 0x5a7ca8][q % 2];
      if (e < 1) return 0x141e34;
      if (e < 2 || q < 15) return u + v < 63 ? 0x5a7096 : 0x182440;
      if ((e === 6 || (q > 20 && q < 21.5)) && e >= 6) return mixColor(0xb08c40, t[2], 0.45);
      const s = b.speck(x, y, 72);
      return t[b.step(2.3 + (odd ? 0.5 : -0.2) + (n(x, y) - 0.5) * 1.6 + (s > 0.97 ? -1 : 0), x, y, 4, 0.5)];
    });
    // Engranaje grabado en las placas pares
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
      if ((i + j) % 2) continue;
      for (let y = -17; y <= 17; y++) for (let x = -17; x <= 17; x++) {
        const d = Math.hypot(x, y);
        const a = Math.atan2(y, x);
        const R = 13 + (Math.cos(a * 8 + i) > 0.2 ? 3 : 0);
        if (d > R || d < 4) continue;
        const rim = d > R - 1.3 || (d > 6.4 && d < 7.6) || d < 5;
        if (rim) b.set(i * 64 + 32 + x, j * 64 + 32 + y, x + y < 0 ? 0x7a8cb0 : 0x18243e);
        else if (d > 7.6 && Math.abs(Math.cos(a * 2.5 + j)) < 0.4) b.set(i * 64 + 32 + x, j * 64 + 32 + y, 0x1a2842);
      }
    }
  },
  // El vacío: placas de cristal oscuro por las que se ve la nebulosa
  espacio: (b) => {
    const at = b.cells(5, 6, 0.55, 81, 1.2);
    const n = b.noise(82, 4);
    const m = b.noise(83, 11);
    const t = [0x140c2c, 0x1c1240, 0x281a54, 0x382268, 0x4c2c7c, 0x68388c];
    b.each((x, y) => {
      const c = at(x, y);
      if (c.gap < 1) return 0xb45cc8;
      if (c.gap < 2) return c.dx + c.dy < 0 ? 0x7c4ca0 : 0x1a1038;
      // La nebulosa se dobla un poco en cada placa
      const k = n(x + c.v * 12, y - c.v * 9) * 0.65 + m(x, y) * 0.35;
      return t[b.step(k * 8.4 - 1.6 + (Math.abs(c.dx + c.dy * 1.4 + 6) < 2.2 ? 0.9 : 0), x, y, 5, 0.6)];
    });
    for (const o of b.scatter(13, 15, 16, 84)) {
      if (o.v < 0.08) b.stamp(o.x - 1, o.y - 1, ['.w.', 'wWw', '.w.'], { w: 0xb0a0f0, W: 0xffffff });
      else if (o.v < 0.6) b.set(o.x, o.y, o.w < 0.3 ? 0xffc8f0 : o.w < 0.6 ? 0xa8c0ff : 0xe8e4ff, 0.8);
    }
  },
  // Mundo distorsión: losas rotas sobre la nada, con el dibujo retorcido
  distorsion: (b) => {
    const at = b.cells(5, 5, 0.95, 91, 1.1);
    const w1 = b.noise(92, 4);
    const w2 = b.noise(93, 5);
    const n = b.noise(94, 8);
    const t = [0x2a2434, 0x352d42, 0x413850, 0x4f4460, 0x5f5272];
    b.each((x, y) => {
      const c = at(x, y);
      if (c.gap < 2.2) return c.gap > 1.4 && c.dy > 0 ? 0x1c1428 : n(x, y) > 0.6 ? 0x3a1a5c : 0x0e0818;
      const edge = c.gap < 4 ? (c.dx + c.dy < 0 ? 1.2 : -1.2) : 0;
      // Espirales de mármol
      const swirl = Math.sin((w1(x, y) * 5 + w2(x, y) * 4 + c.v * 3) * TAU);
      return t[b.step(2.4 + swirl * 0.9 + edge + (c.v - 0.5), x, y, 4, 0.6)];
    });
    for (const o of b.scatter(4, 5, 40, 95)) if (o.v > 0.35) crack(b, o.x, o.y, 8 + o.v * 14, 0x6ac07c, 0x2a4a34, o.i + 5);
  },
  // Mar de nubes visto desde encima
  cielo: (b) => {
    const list = b.scatter(6, 9, 26, 101).map((o) => ({ ...o, r: 17 + o.v * 13 }));
    const n = b.noise(102, 5);
    b.each((x, y) => [0x7cace0, 0x8cbaea][b.step(n(x, y) * 2, x, y, 1, 0.8)]);
    b.stack(list, (o, y) => {
      for (let j = Math.floor(-o.r * 0.8); j <= o.r * 0.62; j++) for (let i = Math.floor(-o.r * 1.35); i <= o.r * 1.35; i++) {
        // Tres bultos pegados
        const d = Math.min(Math.hypot(i, j * 1.3) / o.r, Math.hypot(i + o.r * 0.72, j * 1.3 - o.r * 0.16) / (o.r * 0.66), Math.hypot(i - o.r * 0.74, j * 1.3 - o.r * 0.2) / (o.r * 0.6));
        if (d > 1) continue;
        const v = 3.3 - (j / o.r + 0.55) * 3 - (i / o.r) * 0.5 + (d > 0.86 && j < 0 ? 0.7 : 0);
        b.set(o.x + i, y + j, [0x94bce6, 0xa8ccf0, 0xbedaf5, 0xd0e4f8, 0xe2f0fc][b.step(v, o.x + i, y + j, 4, 0.7)]);
      }
    });
  },
  // Fondo del océano: arena azulada con la red de luz del agua
  mar: (b) => {
    const n = b.noise(111, 4, 6);
    const m = b.noise(112, 9, 14);
    const h = (x: number, y: number) => n(x, y) * 0.7 + m(x, y) * 0.3;
    const t = [0x1c4c74, 0x22587f, 0x2a648b, 0x337297, 0x4082a6];
    b.each((x, y) => t[b.step(2.5 + (h(x, y) - h(x - 4, y - 6)) * 8, x, y, 4, 0.5)]);
    const net = b.cells(7, 8, 1, 113, 1.25);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const g = net(x + Math.sin(y / 9) * 2, y + Math.sin(x / 11) * 2).gap;
      if (g < 0.8) b.set(x, y, 0xa0e4f4, 0.4);
      else if (g < 1.8) b.set(x, y, 0x7ccce4, 0.18);
    }
    for (const o of b.scatter(8, 9, 28, 114)) {
      if (o.v < 0.3) b.stamp(o.x, o.y, ['.ll.', 'lmmd', '.dd.'], { l: 0x6c9cb8, m: 0x4a7c98, d: 0x163c5c });
      else if (o.v < 0.42) b.stamp(o.x, o.y, ['w.w.w', '.www.', '..p..'], { w: 0xf0c8d0, p: 0xc88ca0 });
    }
  },
  // Salón del origen: mármol claro con vetas y filetes de oro
  creacion: (b) => {
    const t = [0xc8bca8, 0xd4c9b6, 0xdfd6c6, 0xe9e2d5, 0xf3eee4];
    const n = b.noise(121, 6);
    const v1 = b.noise(122, 5);
    const v2 = b.noise(123, 12);
    b.each((x, y) => {
      const [u, v] = [x % 64, y % 64];
      const e = Math.min(u, 63 - u, v, 63 - v);
      if (e < 1) return 0xa08c6a;
      if (e < 2) return u + v < 63 ? 0xffffff : 0xb8aa92;
      const [cx, cy] = [u - 31.5, v - 31.5];
      const d = Math.abs(cx) + Math.abs(cy);
      const odd = (Math.floor(x / 64) + Math.floor(y / 64)) % 2;
      if (odd && d > 22 && d < 24) return 0xd4b060;
      if (odd && d > 20 && d <= 22) return 0xf0dca0;
      const id = Math.floor(x / 64) + Math.floor(y / 64) * 4;
      const vein = Math.abs(v1(x + id * 23, y + id * 11) * 0.72 + v2(x, y) * 0.28 - 0.5);
      return vein < 0.008 ? 0xbcae92 : t[b.step(2.9 + (n(x, y) - 0.5) * 2.2 + (odd ? 0.3 : 0) - (vein < 0.03 ? 0.8 : 0), x, y, 4, 0.6)];
    });
  },
  // Torre del fuego sagrado: escamas de barro cocido con alguna esmaltada
  arcoiris: (b) => {
    const t = [0x6a3420, 0x7c4028, 0x8e4e30, 0xa05e3a, 0xb47248];
    const glaze = [0xc04a3c, 0xd08838, 0xc8b048, 0x5c9c54, 0x4a84b0, 0x7a62b0];
    const n = b.noise(131, 6);
    const [W, H, RY] = [32, 16, 21];
    b.each((x, y) => {
      // Escamas como tejas: cada hilera tapa a la de abajo
      for (let j = Math.floor((y - RY) / H); j <= Math.floor(y / H) + 1; j++) {
        const off = (((j % 2) + 2) % 2) * (W / 2);
        const u = ((((x + off) % W) + W) % W) - W / 2 + 0.5;
        const v = y + 0.5 - j * H;
        const d = Math.hypot(u / (W / 2 + 0.4), v / RY);
        if (d > 1) continue;
        if (d > 0.94) return 0x3c1c14;
        const id = b.speck(Math.floor((x + off) / W) % (S / W), j % (S / H), 132);
        const c = t[b.step(1.2 + (v / RY) * 1.7 + (u < 0 ? 0.5 : -0.4) + (d > 0.84 ? 1.1 : 0) + (n(x, y) - 0.5) * 1.3, x, y, 4, 0.5)];
        return id > 0.84 ? mixColor(c, glaze[Math.floor(id * 977) % 6], 0.5) : c;
      }
      return 0x3c1c14;
    });
  },
  // Meseta en plena tormenta: pizarra mojada
  tormenta: (b) => {
    plates(b, { cols: 5, rows: 7, seed: 141, gap: 1.1, t: [0x2a333f, 0x333d4a, 0x3d4855, 0x485462, 0x556272], seam: () => 0x181e27 });
    // Agua en los sitios bajos: un velo que refleja el cielo, con algún brillo
    const wet = b.noise(143, 6);
    const fine = b.noise(145, 17);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const w = wet(x, y) * 0.82 + fine(x, y) * 0.18;
      if (w > 0.6) b.set(x, y, w > 0.625 ? 0x64809c : 0x8ea8c2, w > 0.625 ? 0.5 : 0.4);
    }
    for (const o of b.scatter(9, 14, 20, 146)) if (wet(o.x, o.y) > 0.68) b.rect(o.x, o.y, 5 + Math.floor(o.w * 8), 1, 0xb8d0e4, 0.7);
    for (const o of b.scatter(8, 10, 26, 144)) if (o.v > 0.55) b.rect(o.x, o.y, 2 + Math.floor(o.w * 4), 1, 0x8ca0b8, 0.7);
  },
  // Espacio psíquico: baldosas de seis lados que se encienden
  psique: (b) => {
    const t = [0x3a2050, 0x46285e, 0x54306c, 0x63397c, 0x74448c];
    const n = b.noise(151, 5);
    const [W, H] = [32, 32];
    b.each((x, y) => {
      // Centro del hexágono más cercano
      let best = { d: 1e9, e: 1e9, i: 0, j: 0, u: 0, v: 0 };
      for (const j of [Math.floor(y / H) - 1, Math.floor(y / H), Math.floor(y / H) + 1]) for (const i of [Math.floor(x / W) - 1, Math.floor(x / W), Math.floor(x / W) + 1]) {
        const cx = (i + 0.5 + (((j % 2) + 2) % 2) * 0.5) * W;
        const cy = (j + 0.5) * H;
        const [u, v] = [x + 0.5 - cx, y + 0.5 - cy];
        const d = Math.max(Math.abs(u), Math.abs(u) * 0.5 + Math.abs(v) * 0.866 * 0.93);
        if (d < best.d) best = { d, e: best.d, i, j, u, v };
        else if (d < best.e) best.e = d;
      }
      const edge = best.e - best.d;
      const id = b.speck(((best.i % 8) + 8) % 8, ((best.j % 8) + 8) % 8, 152);
      if (edge < 1.6) return id > 0.5 ? 0xd070d8 : 0xa050bc;
      if (edge < 3.4) return best.u + best.v < 0 ? 0x8a58a4 : 0x2c183e;
      const ring = Math.abs(best.d - 7) < 0.8 && id > 0.72;
      return ring ? 0xb868cc : t[b.step(2.2 + (id - 0.5) * 2 + (n(x, y) - 0.5) * 1.8, x, y, 4, 0.5)];
    });
  },
};

export function arenaFloorPixels(theme: FallTheme): Uint32Array {
  const b = new Board(S);
  FLOORS[theme](b);
  return b.px;
}
