// Panorámicas de los nueve biomas para el cartel de piso nuevo: cielo y fondo por un lado y, por otro, lo que queda
// delante, para que se deslicen a distinta velocidad. Lo importante, a los lados: el centro lo tapa la placa del nombre.
// Sin Phaser: se prueba con node --test.
import { mulberry32 } from '../../level/floorGen.ts';
import { Board, clamp, type Painted } from './board.ts';
import { boulder, crown, FOREST, FOREST_COLD, FOREST_WARM, type Leaf, pine, shards } from './outsideArt.ts';
import { mixColor } from './tint.ts';
import { cloud, hill, palm, peak, tree } from './vistaArt.ts';

type Ramp = readonly number[];
/** 4 píxeles de pantalla por punto; el ancho, para la ventana más ancha más lo que se desliza. */
export const PANO_W = 680;
export const PANO_H = 104;
const [W, H] = [PANO_W, PANO_H];
const K = 0x0e1020;

const wave = (base: number, parts: readonly (readonly [number, number, number])[]) => (x: number) => base + parts.reduce((s, [amp, len, ph]) => s + amp * Math.sin(x / len + ph), 0);
/** Cielo en bandas, de arriba abajo. */
const sky = (b: Board, t: Ramp, low = H) => b.each((x, y) => t[b.step(Math.min(1, y / low) * (t.length - 0.01), x, y, t.length - 1, 0.6)]);
/** Silueta con el filo iluminado. */
function ridge(b: Board, top: (x: number) => number, c: number, rim: number, seed = 1) {
  for (let x = 0; x < W; x++) {
    const y0 = Math.round(top(x) + (b.speck(x, 0, seed) - 0.5) * 2);
    for (let y = Math.max(0, y0); y < H; y++) b.set(x, y, y - y0 < 1 ? rim : c);
  }
}
function starfield(b: Board, n: number, low: number, seed: number) {
  const r = mulberry32(seed);
  for (let i = 0; i < n; i++) {
    const [x, y, v] = [r() * W, r() * low, r()];
    if (v > 0.9) b.stamp(x, y, ['..w..', '..W..', 'wWWWw', '..W..', '..w..'], { W: 0xffffff, w: 0x9aa8d8 });
    else b.set(x, y, v > 0.5 ? 0xffffff : 0x8c98c8);
  }
}
/** Disco con resplandor en escalones. */
function orb(b: Board, x: number, y: number, r: number, c: number, glow: number) {
  for (const [k, a] of [[2, 0.14], [1.6, 0.2], [1.26, 0.36]]) b.oval(x, y, r * k, r * k, glow, a);
  b.oval(x, y, r, r, c);
}
const bark: Ramp = [0x2a1a1c, 0x5e3c2a, 0x8a5e3c];
const haze = (l: Leaf, c: number, k: number): Leaf => ({ edge: mixColor(l.edge, c, k), t: l.t.map((v) => mixColor(v, c, k)) });
const MOSS: Leaf = { edge: 0x101c18, t: [0x182820, 0x22382a, 0x305034, 0x446c3c, 0x628c48, 0x8cac58, 0xbccc7c] };

type Draw = (b: Board, front: boolean) => void;
const PANOS: Record<string, Draw> = {
  bosque: (b, front) => {
    if (!front) {
      sky(b, [0x3f8ae0, 0x62a6f0, 0x8cc4f8, 0xb8e0fa, 0xe0f4f4], 74);
      orb(b, 470, 26, 11, 0xfffbdc, 0xfff2b0);
      for (const [x, y, w, h] of [[80, 34, 84, 26], [250, 24, 60, 18], [400, 44, 96, 26], [600, 30, 80, 24]]) cloud(b, x, y, w, h, [0x86aede, 0xacccee, 0xd2e6f8, 0xeef7fe, 0xffffff], x);
      hill(b, wave(58, [[6, 40, 0], [3, 17, 1]]), [0x4a8a78, 0x5a9e80, 0x72b488, 0x90c890, 0xb0dc9c], 3);
      const r = mulberry32(8);
      for (let x = 0; x < W; x += 9 + r() * 7) crown(b, x, 66 + Math.round(r() * 5), 8 + r() * 3, haze([FOREST, FOREST_COLD, FOREST_WARM][Math.floor(r() * 3)], 0xa8dcc8, 0.38), Math.round(x) + 1);
      return;
    }
    const r = mulberry32(21);
    hill(b, wave(86, [[3, 30, 1], [2, 11, 0]]), [0x1f6040, 0x2c7c42, 0x3f9846, 0x5cb44c, 0x86cc58, 0xb8e474], 9);
    for (let x = 6; x < W; x += 34 + r() * 26) tree(b, Math.round(x), 90 + Math.round(r() * 5), 14 + r() * 5, [FOREST, FOREST_COLD, FOREST_WARM][Math.floor(r() * 3)], Math.round(x), bark, 0x0c1a18);
    for (let x = 0; x < W; x += 15 + r() * 9) crown(b, x, 104, 9 + r() * 3, FOREST, Math.round(x) + 5);
  },
  cueva: (b, front) => {
    if (!front) {
      sky(b, [0x0e1024, 0x161a36, 0x222850, 0x303a6c, 0x44548c], 96);
      // Al fondo, una sala con luz y un lago
      const glow = [0x222850, 0x2a3a6c, 0x34588c, 0x4080ac, 0x58acd0, 0x8cdcec];
      for (let y = 26; y < 90; y++) for (let x = 70; x < 590; x++) {
        const v = (1 - Math.hypot((x - 330) / 250, (y - 74) / 48)) * 6.4;
        if (v > 0.4) b.set(x, y, glow[b.step(v, x, y, 5, 1)]);
      }
      b.rect(180, 82, 300, 22, 0x2c6c98);
      const r = mulberry32(4);
      for (let i = 0; i < 40; i++) b.rect(180 + r() * 290, 83 + r() * 20, 4 + r() * 14, 1, r() < 0.5 ? 0x8ce4f8 : 0x3c8cb8);
      ridge(b, (x) => 66 + Math.min(30, 9000 / (Math.abs(x - 330) + 1) ** 1.55 * 3) + Math.sin(x / 9) * 3 + Math.sin(x / 23) * 5, 0x1c2244, 0x3c4a80);
      for (let x = 0; x < W; x += 13) for (let j = 0; j < 14 + b.speck(x, 1, 3) * 30; j++) { const w = Math.max(0, 5 - j / (4 + b.speck(x, 1, 3) * 6)); b.rect(x - w, j, w * 2 + 1, 1, 0x1c2244); }
      return;
    }
    const r = mulberry32(14);
    // Estalactitas y estalagmitas
    for (let x = 4; x < W; x += 11 + r() * 16) {
      const len = 12 + r() * 32;
      const w = 4 + r() * 6;
      for (let j = 0; j < len; j++) { const u = w * (1 - j / len) ** 0.8; b.rect(x - u - 1, j, u * 2 + 3, 1, K); b.rect(x - u, j, u * 2 + 1, 1, 0x3a3e62); b.rect(x - u, j, u * 0.8, 1, 0x6a72a0); }
    }
    ridge(b, wave(90, [[4, 27, 0], [3, 9, 2]]), 0x2a2c4c, 0x7a80b0, 5);
    for (let x = 14; x < W; x += 58 + r() * 40) {
      const c = [0x86d0ff, 0xc09aff, 0x6cf0d0][Math.floor(r() * 3)];
      b.oval(x, 84, 26, 16, c, 0.14);
      shards(b, Math.round(x), 96, [[-0.6, 18, 8, mixColor(c, 0x6080ff, 0.4), -6], [0.62, 16, 8, mixColor(c, 0xff80ff, 0.3), 6], [0.06, 30 + r() * 10, 11, c, 0], [-0.25, 13, 6, 0xf0e8ff, -3]]);
    }
    for (let x = 40; x < W; x += 74 + r() * 40) boulder(b, Math.round(x), 98, 13 + r() * 6, 10, 0x4c5078, 0x8a90bc, Math.round(x), undefined, false);
  },
  mar: (b, front) => {
    if (!front) {
      sky(b, [0x2c7cd8, 0x4c9cec, 0x7cbef8, 0xb0dcfc, 0xe4f6fc], 56);
      orb(b, 440, 24, 11, 0xfffbdc, 0xfff2b0);
      for (const [x, y, w, h] of [[60, 40, 90, 26], [220, 50, 70, 18], [330, 34, 70, 22], [560, 46, 120, 30], [660, 28, 60, 18]]) cloud(b, x, y, w, h, [0x86aede, 0xacccee, 0xd2e6f8, 0xeef7fe, 0xffffff], x);
      const t = [0x14508c, 0x1c68a8, 0x2c88c4, 0x4cacdc, 0x84d4f0, 0xd4f6fc];
      for (let y = 56; y < H; y++) for (let x = 0; x < W; x++) b.set(x, y, t[b.step(4.4 - Math.sqrt(y - 56) * 0.56 + (b.speck(x >> 3, y, 2) > 0.82 ? 1 : 0), x, y, 5, 0.5)]);
      const r = mulberry32(3);
      for (let y = 58; y < H; y += 2) for (let x = r() * 30; x < W; x += 20 + r() * 40) b.rect(x, y, 3 + (y - 56) * 0.3, 1, r() < 0.7 ? 0xd4f6fc : 0x1c68a8);
      // Islote con palmeras
      for (const [x, w] of [[130, 40], [520, 54]]) { b.oval(x, 62, w, 7, 0x7a5a50); b.oval(x, 60, w - 1, 6, 0xe8cc90); b.oval(x - 4, 58, w - 9, 4, 0xfcecbc); b.rect(x - w, 63, w * 2, 3, 0xa8e8f4); palm(b, x - 10, 60, 40, 0.24, x); palm(b, x + 9, 60, 30, -0.3, x + 1); }
      return;
    }
    // Olas grandes que rompen delante
    const t = [0x0e3c74, 0x1858a0, 0x2c80c4, 0x58b4e4, 0xa8e4f8, 0xffffff];
    for (const [y0, seed, v, len, amp] of [[83, 0, 3, 58, 9], [101, 0.4, 2, 92, 13]]) for (let x = 0; x < W; x++) {
      const u = (((x / len + seed) % 1) + 1) % 1;
      const top = y0 - Math.sin(u * Math.PI) ** 2 * amp - (u > 0.42 && u < 0.6 ? 2 : 0);
      for (let y = Math.round(top); y < H; y++) {
        const d = y - top;
        b.set(x, y, d < 1 ? K : d < 4 ? t[5] : d < 6 && b.speck(x >> 1, y, 3) > 0.35 ? t[4] : t[b.step(v - d * 0.07 - (u > 0.5 ? 0.9 : 0), x, y, 3, 0.7)]);
      }
    }
    const r = mulberry32(6);
    for (let i = 0; i < 90; i++) b.rect(r() * W, 66 + r() * 26, 1 + r() * 2, 1 + r() * 2, r() < 0.6 ? 0xffffff : 0xa8e4f8);
  },
  volcan: (b, front) => {
    if (!front) {
      sky(b, [0x240c1c, 0x401424, 0x6a1c28, 0xa03424, 0xe0602c, 0xffa848], 96);
      for (const [x, y, w, h] of [[90, 26, 130, 30], [300, 18, 110, 26], [620, 30, 130, 34]]) cloud(b, x, y, w, h, [0x2c1424, 0x44202c, 0x642c30, 0x8c4034, 0xc0603c], x);
      // El volcán, con sus ríos de lava y la columna de humo encendida
      for (const [cx, top, wide] of [[500, 26, 1.7], [170, 52, 2.1], [330, 62, 2]]) for (let y = top; y < H; y++) {
        const half = 13 + (y - top) * wide + Math.sin(y / 5 + cx) * 2;
        for (let x = Math.floor(cx - half); x <= cx + half; x++) {
          const s = (x - cx) / half;
          const n = b.speck(x >> 1, y >> 1, cx);
          b.set(x, y, Math.abs(s) > 1 - 1.5 / half ? K : [0x1c0e18, 0x2c1620, 0x40202a, 0x5a2e34, 0x7c4238][clamp(Math.round(2 - s * 2 + (n - 0.5) * 1.6), 0, 4)]);
        }
      }
      for (let k = 0; k < 9; k++) { const y = 18 - k * 5; b.oval(500 + Math.sin(k * 1.3) * 7 + k * 3, y, 12 + k * 3, 7 + k, k < 2 ? 0xc04a28 : 0x4a2430); b.oval(497 + Math.sin(k * 1.3) * 7 + k * 3, y - 2, 8 + k * 2, 5 + k * 0.6, k < 2 ? 0xffa040 : 0x6a3438); }
      b.oval(500, 27, 12, 3.4, 0xffe888);
      for (const [dir, ph] of [[-1, 0], [1, 2], [0, 4]]) for (let y = 27; y < H; y++) { const x = 500 + dir * (y - 27) * 0.7 + Math.sin(y / 7 + ph) * 5; const w = 1.5 + (y - 27) / 22; b.rect(x - w - 1, y, w * 2 + 3, 1, 0xa02014); b.rect(x - w, y, w * 2 + 1, 1, 0xff7a28); b.rect(x - w / 2, y, w + 1, 1, 0xffe080); }
      return;
    }
    const r = mulberry32(9);
    ridge(b, wave(88, [[5, 33, 2], [3, 12, 0]]), 0x1c0e16, 0xff8a40, 3);
    for (let x = 0; x < W; x += 30 + r() * 30) boulder(b, Math.round(x), 97 + Math.round(r() * 4), 13 + r() * 9, 10 + r() * 6, 0x3c222c, 0x7a4844, Math.round(x) + 3, undefined, false);
    // Charcos de lava y brasas
    for (let x = 20; x < W; x += 66 + r() * 50) { const w = 14 + r() * 12; b.oval(x, 100, w + 2, 5, 0x8a1810); b.oval(x, 100, w, 4, 0xff6a20); b.oval(x - 2, 99, w * 0.6, 2, 0xffe080); }
    for (let i = 0; i < 80; i++) b.rect(r() * W, r() * 90, r() < 0.3 ? 2 : 1, 1, [0xffe080, 0xff9a30, 0xff5a20][i % 3]);
  },
  torre: (b, front) => {
    if (!front) {
      sky(b, [0x120a28, 0x1e1040, 0x341a5c, 0x54287c, 0x844498, 0xb870a8], 96);
      starfield(b, 60, 60, 12);
      orb(b, 200, 36, 22, 0xfff4d8, 0xd8a8f0);
      for (const [x, y, r] of [[192, 30, 4], [208, 42, 5], [204, 24, 2.4]]) b.oval(x, y, r, r * 0.8, 0xe4cce0);
      // La torre delante de la luna, con luz en las ventanas
      for (let y = 8; y < H; y++) {
        const w = 13 + Math.floor((y - 8) / 16) * 2.4 + ((y - 8) % 16 < 3 ? 3 : 0);
        b.rect(500 - w, y, w * 2, 1, K);
        b.rect(500 - w + 1, y, w * 2 - 2, 1, (y - 8) % 16 < 3 ? 0x6a4a8c : 0x34245a);
        b.rect(500 - w + 1, y, w * 0.6, 1, (y - 8) % 16 < 3 ? 0x9a78b8 : 0x4a3474);
      }
      for (let k = 0; k < 6; k++) for (const dx of [-8, 4]) { b.rect(500 + dx - 1, 14 + k * 16, 6, 8, K); b.rect(500 + dx, 15 + k * 16, 4, 6, (k * 3 + dx) % 4 ? 0xffd46a : 0x584088); }
      for (let j = 0; j < 10; j++) b.rect(500 - j * 1.2 - 1, j - 2, j * 2.4 + 3, 1, j ? 0x54387c : K);
      ridge(b, wave(76, [[6, 44, 1], [3, 13, 0]]), 0x241444, 0x5c3c80, 2);
      return;
    }
    const r = mulberry32(5);
    ridge(b, wave(88, [[3, 38, 0], [2, 15, 1]]), 0x1a1030, 0x6a4a90, 7);
    for (let x = 12; x < W; x += 26 + r() * 22) {
      // Lápidas y árboles secos
      const [px, py] = [Math.round(x), 92 + Math.round(r() * 5)];
      if (r() < 0.68) {
        const h = 13 + r() * 7;
        for (let j = 0; j < h; j++) { const w = j > h - 5 ? 6 - (j - (h - 5)) * 0.9 : 6; b.rect(px - w - 1, py - j, w * 2 + 3, 1, K); b.rect(px - w, py - j, w * 2 + 1, 1, 0x6c6490); b.rect(px - w, py - j, 3, 1, 0xa49cc4); }
        b.rect(px - 1, py - h + 4, 2, 7, 0x40386a);
        b.rect(px - 3, py - h + 6, 6, 2, 0x40386a);
      } else {
        const limb = (x0: number, y0: number, a: number, len: number, w: number) => {
          if (len < 5) return;
          for (let k = 0; k < len; k++) b.rect(x0 + Math.cos(a) * k - w / 2, y0 + Math.sin(a) * k, Math.max(1, w), 1, 0x140c26);
          const [ex, ey] = [x0 + Math.cos(a) * len, y0 + Math.sin(a) * len];
          limb(ex, ey, a - 0.5 - r() * 0.3, len * 0.66, w * 0.6);
          limb(ex, ey, a + 0.4 + r() * 0.3, len * 0.6, w * 0.6);
        };
        limb(px, py, -1.57, 22, 5);
      }
    }
    // Niebla y fuegos fatuos
    for (let i = 0; i < 26; i++) b.oval(r() * W, 97 + r() * 6, 30 + r() * 30, 3, 0xb89ad8, 0.16);
    for (let i = 0; i < 9; i++) { const [x, y] = [r() * W, 56 + r() * 28]; b.oval(x, y, 6, 6, 0x9c78ff, 0.2); b.stamp(x - 2, y - 4, ['..v..', '.vv..', '.vVv.', 'vVWVv', '.vVv.'], { v: 0x8c5cf0, V: 0xc8a4ff, W: 0xffffff }); }
  },
  ciudad: (b, front) => {
    const tower = (x: number, y: number, w: number, c: number, lit: number, seed: number) => {
      b.rect(x, y, w, H - y, K);
      b.rect(x + 1, y + 1, w - 2, H - y, c);
      b.rect(x + 1, y + 1, Math.max(2, w >> 3), H - y, mixColor(c, 0xffffff, 0.22));
      b.rect(x + w - 3, y + 1, 2, H - y, mixColor(c, 0x0c1024, 0.3));
      b.rect(x + 1, y + 1, w - 2, 1, mixColor(c, 0xffffff, 0.4));
      for (let j = y + 5; j < H; j += 6) for (let i = x + 4; i < x + w - 5; i += 5) b.rect(i, j, 3, 3, b.speck(i, j, seed) < lit ? (b.speck(j, i, seed) < 0.75 ? 0xffe08a : 0x9ce4ff) : mixColor(c, 0x0c1024, 0.45));
    };
    if (!front) {
      sky(b, [0x1c1c54, 0x343074, 0x6a4490, 0xb0609c, 0xf08c8c, 0xffc890], 92);
      starfield(b, 26, 30, 9);
      orb(b, 220, 58, 15, 0xfff0c0, 0xffb880);
      const r = mulberry32(2);
      for (let x = -6; x < W; x += 14 + r() * 14) tower(Math.round(x), Math.round(38 + r() * 34), 16 + Math.round(r() * 12), 0x7a5a90, 0.22, 4);
      return;
    }
    const r = mulberry32(17);
    for (let x = -8; x < W; x += 22 + r() * 20) {
      const [px, w, y] = [Math.round(x), 26 + Math.round(r() * 14), Math.round(48 + r() * 34)];
      tower(px, y, w, [0x34406c, 0x44507c, 0x3c3a68, 0x50486c][Math.floor(r() * 4)], 0.5, px + 60);
      if (r() < 0.4) { b.rect(px + (w >> 1), y - 14, 1, 14, K); b.rect(px + (w >> 1) - 1, y - 15, 3, 3, 0xff5a4c); b.oval(px + (w >> 1) + 0.5, y - 14, 5, 5, 0xff5a4c, 0.25); }
      else if (r() < 0.5) { b.rect(px + 4, y - 9, 14, 10, K); b.rect(px + 5, y - 8, 12, 8, 0x9a6a48); b.rect(px + 5, y - 8, 4, 8, 0xc89868); b.rect(px + 3, y - 11, 16, 3, K); }
      else { const c = [0xff5c8c, 0x5cd8ff, 0xffd04c][Math.floor(r() * 3)]; b.rect(px + 3, y - 8, w - 8, 8, K); b.rect(px + 4, y - 7, w - 10, 6, c); b.rect(px + 6, y - 5, w - 14, 2, 0xffffff); }
    }
  },
  nieve: (b, front) => {
    const f = { rock: [0x545c94, 0x666fa6, 0x7f88ba, 0xa2a8d0], snow: [0xb4bce2, 0xffffff], line: 84, haze: 0xc4d4ec, back: [], front: [] };
    if (!front) {
      sky(b, [0x5a7cc8, 0x7ca0dc, 0xa4c4ec, 0xcce2f6, 0xf0f8fc], 80);
      orb(b, 560, 20, 10, 0xffffff, 0xfff4e0);
      for (const [i, p] of ([[60, 34, 1.2, 1.3], [186, 10, 1.1, 1.15], [330, 40, 1.2, 1.2], [486, 20, 1.15, 1.2], [630, 36, 1.2, 1.3]] as const).entries()) peak(b, p, H, f, 0.12, 40 + i * 13);
      const r = mulberry32(4);
      for (let x = 0; x < W; x += 12 + r() * 12) pine(b, Math.round(x), 88 + Math.round(r() * 4), 20 + r() * 9, Math.round(x), 0xc4d4ec);
      return;
    }
    hill(b, wave(88, [[4, 36, 0], [2, 14, 1]]), [0x94aad6, 0xb0c4e6, 0xcad9f2, 0xdfe9f9, 0xf1f6fd, 0xffffff], 6);
    const r = mulberry32(12);
    for (let x = 8; x < W; x += 32 + r() * 30) pine(b, Math.round(x), 94 + Math.round(r() * 6), 36 + r() * 18, Math.round(x) + 2);
    for (let i = 0; i < 120; i++) b.rect(r() * W, r() * H, r() < 0.3 ? 2 : 1, r() < 0.3 ? 2 : 1, 0xffffff);
  },
  pantano: (b, front) => {
    if (!front) {
      sky(b, [0x20302c, 0x304840, 0x486850, 0x6c8c5c, 0xa0b468, 0xd4d888], 84);
      orb(b, 250, 40, 13, 0xf8f4c0, 0xd8e08c);
      const r = mulberry32(3);
      for (let x = 0; x < W; x += 20 + r() * 18) { const y = 78 + r() * 5; for (let j = 0; j < 40 + r() * 18; j++) b.rect(x - 1 + Math.sin(j / 7 + x) * 2, y - j, 3 - j / 26, 1, 0x3c5444); crown(b, x, Math.round(y - 44 - r() * 12), 12 + r() * 5, haze(MOSS, 0x90a870, 0.42), Math.round(x)); }
      // Agua quieta con reflejos
      for (let y = 78; y < H; y++) for (let x = 0; x < W; x++) b.set(x, y, [0x2c4840, 0x3c5c4c, 0x547858, 0x809c64][b.step(3.2 - (y - 78) * 0.12 + (b.speck(x >> 4, y, 5) > 0.7 ? 0.8 : 0), x, y, 3, 0.6)]);
      for (let i = 0; i < 60; i++) b.rect(r() * W, 80 + r() * 24, 5 + r() * 14, 1, r() < 0.5 ? 0xb4c880 : 0x24403a);
      return;
    }
    const r = mulberry32(18);
    for (let x = 10; x < W; x += 74 + r() * 46) {
      // Árbol retorcido con las raíces fuera del agua y musgo colgando
      const px = Math.round(x);
      for (let j = 0; j < 62; j++) { const cx = px + Math.sin(j / 11 + x) * 5; const w = 5 - j / 16 + Math.max(0, 6 - j) * 0.9; b.rect(cx - w - 1, 98 - j, w * 2 + 3, 1, 0x141814); b.rect(cx - w, 98 - j, w * 2 + 1, 1, 0x4a4434); b.rect(cx - w, 98 - j, w, 1, 0x746a4c); }
      for (const [dx, dy, q] of [[-14, -58, 13], [13, -56, 12], [0, -68, 15]]) crown(b, px + dx, 98 + dy, q, MOSS, px + dx);
      for (let k = -5; k <= 5; k++) { const len = 6 + r() * 16; for (let j = 0; j < len; j++) b.set(px + k * 5 + (j > len - 3 ? 1 : 0), 46 + j + Math.abs(k), j < len - 3 ? 0x748c44 : 0x3c5430); }
    }
    for (let x = 0; x < W; x += 24 + r() * 26) {
      const px = Math.round(x);
      if (r() < 0.5) { b.oval(px, 100, 9, 3, 0x141c14); b.oval(px, 99, 8, 2.4, 0x6ca048); b.oval(px - 1, 98.4, 5, 1.4, 0xa0cc68); if (r() < 0.6) b.stamp(px - 2, 93, ['..p..', 'p.P.p', 'pPWPp', '.pPp.'], { p: 0xe078c0, P: 0xffa8e0, W: 0xfff0c0 }); }
      else for (let k = -2; k <= 2; k++) { const h = 15 + r() * 13; b.rect(px + k * 3, 104 - h, 1, h, k % 2 ? 0x4c7438 : 0x7ca04c); if (k % 2 === 0) { b.rect(px + k * 3 - 1, 101 - h, 3, 6, 0x3c2418); b.rect(px + k * 3 - 1, 101 - h, 1, 6, 0x8c5c38); } }
    }
    for (let i = 0; i < 14; i++) { const [x, y] = [r() * W, 50 + r() * 44]; b.oval(x, y, 4, 4, 0xe8ff8c, 0.24); b.rect(x, y, 1, 1, 0xffffff); }
  },
  cumbre: (b, front) => {
    const f = { rock: [0x3c3468, 0x4e4680, 0x6a629c, 0x9a92c8], snow: [0xb0a8e0, 0xffffff], line: 40, haze: 0xc8b8ec, back: [], front: [] };
    if (!front) {
      sky(b, [0x141440, 0x24206c, 0x443c9c, 0x7c68c4, 0xbc9cdc, 0xf4d4e4], 92);
      starfield(b, 80, 56, 31);
      for (const [i, p] of ([[60, 40, 1, 1.1], [200, 26, 1, 1.1], [500, 5, 0.9, 1], [620, 34, 1, 1.05]] as const).entries()) peak(b, p, H, f, 0.1, 70 + i * 17);
      // Mar de nubes
      for (const [y, k] of [[80, 0], [92, 1]]) for (let x = -20 + k * 30; x < W + 40; x += 62) cloud(b, x, y, 96, 24, [0x8c80cc, 0xb0a4e0, 0xd4c8f0, 0xf0e8fc, 0xffffff], x + k * 7 + 90);
      return;
    }
    const r = mulberry32(23);
    for (let x = -10; x < W + 40; x += 74) cloud(b, x, 104, 110, 22, [0xa498d8, 0xc8bcec, 0xe4dcf8, 0xf8f4ff, 0xffffff], x + 200);
    for (let x = 24; x < W; x += 104 + r() * 60) {
      const px = Math.round(x);
      boulder(b, px, 96, 20 + r() * 8, 15, 0x5a528c, 0xa8a0d8, px, undefined, false);
      shards(b, px + 14, 94, [[-0.5, 16, 7, 0xc09aff, -5], [0.5, 14, 7, 0x86d0ff, 5], [0.04, 28, 10, 0x9cc8ff, 0]]);
    }
  },
};

/** Fondo (`front` false, opaco) o primer plano (con huecos) de un bioma. */
export function panoPixels(biome: string, front: boolean): Painted {
  const b = new Board(W, H, true);
  (PANOS[biome] ?? PANOS.bosque)(b, front);
  return { w: W, h: H, px: b.px };
}

/** Placa del rótulo: azul noche con doble marco de oro y las puntas en flecha. */
export function namePlate(w: number, h: number): Painted {
  const b = new Board(w, h, true);
  const tip = Math.floor(h / 2);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = Math.min(x, w - 1 - x) - Math.abs(y - (h - 1) / 2) * 0.55;
    const e = Math.min(dx, y, h - 1 - y);
    if (e < 0) continue;
    const c = e < 1 ? K : e < 2 ? 0xfff0a8 : e < 4 ? (y > h / 2 ? 0xc8862c : 0xf6c440) : e < 5 ? K : e >= 7 && e < 8 ? 0x5a6cb4 : mixColor(0x1a2250, 0x2c3a7c, clamp(1 - y / h, 0, 1));
    b.set(x, y, c, e < 5 || (e >= 7 && e < 8) ? 1 : 0.9);
  }
  // Remate en las dos puntas
  for (const x of [tip - 6, w - tip + 5]) b.stamp(x - 4, tip - 5, ['....k....', '...kWk...', '..kWgok..', '.kWggook.', 'kWgggoook', '.kggook..'.padEnd(9, '.'), '..kgok...', '...kok...', '....k....'], { k: K, W: 0xfffbd8, g: 0xffd24a, o: 0xe08c2c });
  return { w, h, px: b.px };
}
/** Marco de oro que cruza la pantalla por el borde de la panorámica. */
export const RAIL_H = 6;
export function railPixels(): Painted {
  const b = new Board(PANO_W, RAIL_H, true);
  for (let x = 0; x < PANO_W; x++) [K, 0xfff0a8, 0xf6c440, 0xc8862c, 0x7c4c1c, K].forEach((c, y) => b.set(x, y, x % 24 === 0 && y > 0 && y < 5 ? 0x7c4c1c : c));
  return { w: PANO_W, h: RAIL_H, px: b.px };
}
