// El paisaje que hay detrás de cada Pokémon en las tarjetas y en la Pokédex: uno por tipo, pintado píxel a píxel al
// tamaño del hueco. Lo vistoso va a los lados: el centro lo tapa el Pokémon. Sin Phaser: se prueba con node --test.
import { mulberry32 } from '../../level/floorGen.ts';
import { Board, clamp, type Painted } from './board.ts';
import { boulder, crown, FOREST, FOREST_COLD, FOREST_WARM, pine, shards } from './outsideArt.ts';
import { orb, ridge, sky, starfield, wave } from './scenery.ts';
import { mixColor } from './tint.ts';
import { cloud } from './vistaArt.ts';

type Ramp = readonly number[];
const K = 0x0e1020;
const WHITE: Ramp = [0x86aede, 0xacccee, 0xd2e6f8, 0xeef7fe, 0xffffff];

/** Medidas del hueco: ancho, alto, línea del suelo, tamaño de las cosas (1 = tarjeta) y centro. */
interface Spot { w: number; h: number; g: number; k: number; cx: number }
type Draw = (b: Board, s: Spot) => void;

/** Suelo: bandas de lejos a cerca, motas y un corro más claro donde pisa el Pokémon. */
function floor(b: Board, s: Spot, t: Ramp, seed: number, grain = 0.12) {
  const max = t.length - 1;
  for (let y = s.g; y < s.h; y++) for (let x = 0; x < s.w; x++) {
    const d = (y - s.g) / Math.max(1, s.h - s.g);
    const disc = 1 - Math.hypot((x - s.cx) / (s.w * 0.36), (y - (s.g + (s.h - s.g) * 0.5)) / ((s.h - s.g) * 0.4));
    const n = b.speck(x >> 1, y, seed);
    const v = max * 0.62 - d * max * 0.42 + clamp(disc * 3, 0, 1) * 1.3 + (n > 1 - grain ? 1 : n < grain * 0.6 ? -1 : 0);
    b.set(x, y, y === s.g ? t[max] : t[b.step(v, x, y, max, 0.8)]);
  }
}
/** Matas de hierba sueltas por el suelo. */
function tufts(b: Board, s: Spot, n: number, c: Ramp, seed: number) {
  const r = mulberry32(seed);
  for (let i = 0; i < n; i++) {
    const x = Math.floor(r() * s.w);
    const y = s.g + 3 + r() * (s.h - s.g - 4);
    if (Math.abs(x - s.cx) < s.w * 0.2) continue;
    b.stamp(x, y - 3, r() < 0.5 ? ['l.l', 'mlm', '.d.'] : ['.l..l', 'lm.ml', '.dmd.'], { l: c[2], m: c[1], d: c[0] });
  }
}
/** Puntos que flotan: chispas, copos, esporas, burbujas… */
function motes(b: Board, s: Spot, n: number, cs: Ramp, seed: number, big = 0.3) {
  const r = mulberry32(seed);
  for (let i = 0; i < n; i++) {
    const [x, y, c, q] = [r() * s.w, r() * s.g * 1.1, cs[Math.floor(r() * cs.length)], r()];
    if (q < big) b.rect(x, y, 2, 2, c);
    else b.set(x, y, c);
  }
}
/** Columna vertical con luz por la izquierda. */
function post(b: Board, x: number, y0: number, y1: number, w: number, t: Ramp) {
  for (let y = Math.round(y0); y < y1; y++) for (let i = -1; i <= w; i++) b.set(x + i, y, i < 0 || i === w ? K : t[clamp(Math.floor(3 - (i / w) * 3.4 + (b.speck(x + i, y >> 1, 3) > 0.9 ? -1 : 0)), 0, t.length - 1)]);
}
const day: Ramp = [0x3f8ae0, 0x62a6f0, 0x8cc4f8, 0xb8e0fa, 0xe0f4f4];

const HABITATS: Record<string, Draw> = {
  // Pradera de día
  normal: (b, s) => {
    sky(b, [0x5a98dc, 0x80b8ee, 0xa8d4f6, 0xd0ecf8, 0xf4f4dc], s.g);
    orb(b, s.w * 0.8, s.g * 0.3, 5 * s.k, 0xfffbdc, 0xfff2b0);
    cloud(b, s.w * 0.2, s.g * 0.46, 34 * s.k, 13 * s.k, WHITE, 3);
    ridge(b, wave(s.g - 9 * s.k, [[4 * s.k, 13, 0], [2, 5, 1]]), 0x7cb890, 0xb0dcac, 3);
    ridge(b, wave(s.g - 4 * s.k, [[2.4 * s.k, 9, 2]]), 0x5ca068, 0x98cc84, 5);
    floor(b, s, [0x3c7440, 0x54944a, 0x74b454, 0x98d064, 0xc4e884], 1);
    tufts(b, s, 16, [0x2c5c34, 0x54944a, 0xc4e884], 2);
    const r = mulberry32(9);
    for (let i = 0; i < 9; i++) b.stamp(r() * s.w, s.g + 4 + r() * (s.h - s.g - 7), ['.w.', 'wyw', '.w.'], { w: i % 3 ? 0xffffff : 0xffc0d8, y: 0xffd040 });
  },
  // Falda de un volcán
  fire: (b, s) => {
    sky(b, [0x2c0e1c, 0x561826, 0x8c2828, 0xc84c28, 0xf88c3c, 0xffc860], s.g);
    const [vx, top] = [s.w * 0.72, s.g * 0.3];
    for (let y = Math.round(top); y < s.g; y++) {
      const half = 5 * s.k + (y - top) * 0.95 + Math.sin(y / 3) * 1.2;
      for (let x = Math.floor(vx - half); x <= vx + half; x++) { const q = (x - vx) / half; b.set(x, y, Math.abs(q) > 1 - 1.4 / half ? 0x180a14 : [0x26121c, 0x3a1c26, 0x542a30, 0x783e38][clamp(Math.round(1.6 - q * 1.8 + (b.speck(x >> 1, y >> 1, 4) - 0.5) * 1.4), 0, 3)]); }
      const m = vx + Math.sin(y / 3.4) * 2.4 * s.k + (y - top) * 0.16;
      b.rect(m - 1.5, y, 3, 1, 0xff6a20);
      b.set(m, y, 0xffe080);
    }
    for (let i = 0; i < 4; i++) b.oval(vx + 2 + i * 4 * s.k, top - 3 - i * 4 * s.k, (6 + i * 2.4) * s.k, (3.6 + i) * s.k, i ? 0x5a2a34 : 0xe06030, i ? 0.8 : 1);
    ridge(b, wave(s.g - 5 * s.k, [[3 * s.k, 6, 1], [1.4, 2.6, 0]]), 0x240e18, 0xf07030, 7);
    floor(b, s, [0x1c0e16, 0x321820, 0x4c262a, 0x6c3834, 0xa05838], 3);
    const r = mulberry32(4);
    for (const q of [0.1, 0.88, 0.62]) { const [x, y] = [s.w * q, s.g + (s.h - s.g) * (q === 0.62 ? 0.9 : 0.55)]; const w = (7 + r() * 5) * s.k; b.oval(x, y, w + 1, 2.8 * s.k + 1, 0x8a1810); b.oval(x, y, w, 2.8 * s.k, 0xff6a20); b.oval(x - 1, y - 0.6, w * 0.6, 1.3 * s.k, 0xffe080); }
    motes(b, s, 26 * s.k, [0xffe080, 0xff9a30, 0xff5a20], 6);
  },
  // Orilla del mar
  water: (b, s) => {
    sky(b, [0x2c7cd8, 0x4c9cec, 0x7cbef8, 0xb0dcfc, 0xe4f6fc], s.g * 0.62);
    orb(b, s.w * 0.24, s.g * 0.26, 5 * s.k, 0xfffbdc, 0xfff2b0);
    cloud(b, s.w * 0.76, s.g * 0.5, 40 * s.k, 15 * s.k, WHITE, 5);
    const [y0, t] = [Math.round(s.g * 0.6), [0x14508c, 0x1c68a8, 0x2c88c4, 0x4cacdc, 0x84d4f0, 0xd4f6fc]];
    for (let y = y0; y < s.h; y++) for (let x = 0; x < s.w; x++) {
      const q = (y - y0) / (s.g - y0);
      b.set(x, y, t[b.step(4.2 - q * 2.6 + (Math.sin(x / 5 + y * 1.7) > 0.8 ? 1.4 : 0) + (b.speck(x >> 2, y, 2) > 0.88 ? 1 : 0), x, y, 5, 0.5)]);
    }
    // Arena mojada con la espuma en el filo
    const edge = (x: number) => s.g + Math.sin(x / (8 * s.k)) * 2.2 * s.k + Math.sin(x / 3.1) * 0.8;
    for (let x = 0; x < s.w; x++) for (let y = Math.round(edge(x)); y < s.h; y++) {
      const d = y - edge(x);
      b.set(x, y, d < 1.6 ? 0xffffff : d < 3 ? 0xc89c6c : [0xc4a070, 0xe0c088, 0xf4dca4, 0xfff0c4][b.step(1.6 + (b.speck(x, y, 5) - 0.5) * 1.6 + clamp(1 - Math.hypot((x - s.cx) / (s.w * 0.34), (y - s.g - (s.h - s.g) * 0.5) / 8), 0, 1), x, y, 3, 0.6)]);
    }
    b.stamp(s.w * 0.12, s.h - 7, ['..o..', '.oOo.', 'oOOOo', '.oOo.', '.o.o.'], { o: 0xe06840, O: 0xffa060 });
    b.stamp(s.w * 0.84, s.h - 6, ['.www.', 'wpwpw', 'wpwpw', '.www.'], { w: 0xffffff, p: 0xf0a8c0 });
  },
  // Central eléctrica: bobinas con chispas
  electric: (b, s) => {
    sky(b, [0x1c2048, 0x2c3468, 0x4a4c84, 0x80708c, 0xc89c70, 0xf8d070], s.g);
    cloud(b, s.w * 0.5, s.g * 0.3, 60 * s.k, 16 * s.k, [0x242850, 0x343c6c, 0x4c5488, 0x6c70a0, 0x9890b0], 7);
    ridge(b, wave(s.g - 6 * s.k, [[2, 11, 0]]), 0x2c3058, 0x585c88, 3);
    for (const [q, tall] of [[0.12, 0.66], [0.88, 0.76], [0.31, 0.38], [0.7, 0.34]] as const) {
      const [x, y] = [Math.round(s.w * q), Math.round(s.g + 2 - s.g * tall)];
      const c = tall > 0.5;
      const u = c ? s.k : s.k * 0.62;
      post(b, x - 1, y, s.g + (c ? 3 : 0), Math.max(2, Math.round(3 * u)), [0x2c3454, 0x5c688c, 0x94a4c0, 0xd4e0f0]);
      for (let j = 0; j < 4; j++) { const [yy, hw] = [y + 5 * u + j * 5 * u, (6 - j * 0.3) * u]; b.oval(x + 0.5, yy, hw + 1, 1.7 * u + 1, K); b.oval(x + 0.5, yy, hw, 1.7 * u, 0xb86c30); b.oval(x - 0.5, yy - 0.5, hw * 0.7, Math.max(0.8, u), 0xffc060); }
      for (const [rr, a] of [[9, 0.14], [6, 0.24]]) b.oval(x + 0.5, y, rr * u, rr * u, 0xfff080, a);
      b.oval(x + 0.5, y, 4 * u, 4 * u, K); b.oval(x + 0.5, y, 3.2 * u, 3.2 * u, 0xffd840); b.oval(x - 0.5, y - 1, 1.6 * u, 1.6 * u, 0xffffff);
    }
    // Arcos de luz finos entre bobina y bobina
    const r = mulberry32(12);
    for (const seed of [0, 1]) { let y = s.g * 0.32; for (let x = Math.round(s.w * 0.17); x < s.w * 0.84; x++) { y += (r() - 0.5) * 3 + ((s.g * (0.32 + Math.sin(x / s.w * 6 + seed * 2) * 0.05)) - y) * 0.2; if (r() < 0.86) b.set(x, y, seed ? 0xffe060 : 0xfffbd8); } }
    floor(b, s, [0x2c3050, 0x40466c, 0x5c6288, 0x8488a4, 0xc4b890], 5, 0.06);
    for (let y = s.g + 3; y < s.h; y += 5) b.rect(0, y, s.w, 1, 0x343a5c);
    for (let x = 4; x < s.w; x += 13) b.rect(x, s.g + 3, 1, s.h - s.g, 0x343a5c);
  },
  // Claro del bosque con rayos de sol
  grass: (b, s) => {
    sky(b, [0x1c5040, 0x2c7450, 0x4ca05c, 0x88cc70, 0xd4f0a0], s.g);
    for (let i = 0; i < 9; i++) crown(b, (i + 0.4) * (s.w / 8), s.g * 0.24 + (i % 2) * 5 * s.k, 9 * s.k, { edge: 0x2c7450, t: [0x2c7450, 0x388858, 0x4c9c60, 0x64b068, 0x80c474, 0x9cd484, 0xbce498] }, i + 3);
    for (const q of [0.3, 0.46, 0.62, 0.76]) post(b, Math.round(s.w * q), s.g * 0.3, s.g + 1, Math.max(2, Math.round(3 * s.k)), [0x2c5c48, 0x3c7450, 0x5c9460, 0x84b470]);
    for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) { const u = x - y * 0.55; const v = (u + 400) % 34; if (v < 10 && b.dither(x, y) < 0.3) b.set(x, y, 0xfff8c0, 0.5); }
    for (const [q, w] of [[0.02, 9], [0.93, 8]] as const) post(b, Math.round(s.w * q), 0, s.g + 5 * s.k, Math.round(w * s.k), [0x2a1a1c, 0x5e3c2a, 0x8a5e3c, 0xb88850]);
    for (const [q, f, i] of [[0.04, FOREST, 1], [0.26, FOREST_COLD, 2], [0.78, FOREST_WARM, 3], [0.98, FOREST, 4]] as const) crown(b, s.w * q, 1 * s.k, 13 * s.k, f, i);
    floor(b, s, [0x1f5038, 0x2c7040, 0x44903c, 0x6cb44c, 0xb0dc6c], 2, 0.2);
    tufts(b, s, 22, [0x1f5038, 0x44903c, 0xb0dc6c], 5);
    b.stamp(s.w * 0.12, s.h - 9, ['..rrr..', '.rwrrr.', 'rrrrrwr', 'rrrwrrr', '..ccC..', '..ccC..'], { r: 0xe04848, w: 0xffffff, c: 0xf8e8c8, C: 0xc8a888 });
  },
  // Glaciar bajo la aurora
  ice: (b, s) => {
    sky(b, [0x101c48, 0x1c3470, 0x30589c, 0x5890c8, 0xa0d4ec], s.g);
    starfield(b, 16 * s.k, s.g * 0.6, 5);
    for (let x = 0; x < s.w; x++) { const y = s.g * 0.26 + Math.sin(x / (10 * s.k)) * 5 * s.k + Math.sin(x / 4) * 1.4; for (let j = 0; j < 15 * s.k; j++) if (b.dither(x, Math.round(y + j)) > j / (15 * s.k)) b.set(x, y + j, j < 4 * s.k ? 0xa8ffd8 : 0x50d8b8, 0.62); }
    for (const [q, hh, w] of [[0.02, 0.6, 15], [0.2, 0.4, 13], [0.4, 0.26, 12], [0.64, 0.3, 14], [0.82, 0.52, 14], [1, 0.72, 17]] as const) for (let y = Math.round(s.g - s.g * hh); y < s.g; y++) {
      const half = ((y - s.g + s.g * hh) / (s.g * hh)) * w * s.k;
      for (let x = Math.round(s.w * q - half); x <= s.w * q + half; x++) { const u = (x - s.w * q) / (half + 0.1); b.set(x, y, Math.abs(u) > 1 - 1.2 / (half + 1) ? 0x2c5c98 : u < -0.1 ? 0xe8fcff : u < 0.35 ? 0x9cdcf4 : 0x5ca8dc); }
    }
    floor(b, s, [0x78b0dc, 0x9cccec, 0xc0e4f6, 0xe0f6fc, 0xffffff], 4, 0.08);
    for (const q of [0.13, 0.86]) shards(b, Math.round(s.w * q), s.g + Math.round(8 * s.k), [[-0.5, 9 * s.k, 5 * s.k, 0x80c8f0, -3], [0.5, 10 * s.k, 5 * s.k, 0xa0e0ff, 3], [0, 16 * s.k, 6 * s.k, 0xc0f0ff, 0]]);
    motes(b, s, 22 * s.k, [0xffffff, 0xd8f4ff], 8, 0.2);
  },
  // Dojo de madera
  fighting: (b, s) => {
    b.each((x, y) => [0x4c241c, 0x7c4028, 0xa86038, 0xcc8850][b.step(1.5 + (b.speck(x >> 3, y, 2) - 0.5) * 1.2 + (x % 11 === 0 ? -2 : x % 11 === 1 ? 0.8 : 0) - Math.abs(x - s.cx) / s.w, x, y, 3, 0.7)]);
    // Ventanal de papel con el sol
    const [wx, wy, ww, wh] = [Math.round(s.w * 0.2), Math.round(s.g * 0.12), Math.round(s.w * 0.6), Math.round(s.g * 0.64)];
    b.rect(wx - 3, wy - 3, ww + 6, wh + 6, K); b.rect(wx - 2, wy - 2, ww + 4, wh + 4, 0x8c4c2c); b.rect(wx, wy, ww, wh, 0xffecc0);
    b.oval(s.cx, wy + wh * 0.55, wh * 0.4, wh * 0.4, 0xe84838);
    for (let i = 0; i <= 6; i++) b.rect(wx + (i * ww) / 6 - 0.5, wy, 1, wh, 0x6c3824);
    for (let i = 1; i < 3; i++) b.rect(wx, wy + (i * wh) / 3, ww, 1, 0x6c3824);
    // Saco y estandartes
    for (const [q, c] of [[0.09, 0xd03838], [0.91, 0xd03838]] as const) { const x = Math.round(s.w * q); const w = Math.round(9 * s.k); b.rect(x - w / 2 - 1, 0, w + 2, s.g * 0.7, K); b.rect(x - w / 2, 0, w, s.g * 0.7 - 1, c); b.rect(x - w / 2, 0, 1, s.g * 0.7 - 1, 0xff8070); b.oval(x, s.g * 0.36, w * 0.32, w * 0.32, 0xffecc0); b.oval(x, s.g * 0.36, w * 0.14, w * 0.14, c); }
    floor(b, s, [0x5c3020, 0x885030, 0xb47444, 0xd8a060, 0xf4cc8c], 3, 0.05);
    for (let y = s.g + 4; y < s.h; y += 6) b.rect(0, y, s.w, 1, 0x6c3824);
  },
  // Ciénaga con burbujas
  poison: (b, s) => {
    sky(b, [0x20103c, 0x3c1c5c, 0x643080, 0x9450a0, 0xc884b8], s.g);
    orb(b, s.w * 0.74, s.g * 0.28, 6 * s.k, 0xf4d8ff, 0xc070e0);
    ridge(b, wave(s.g - 7 * s.k, [[3 * s.k, 7, 0], [1.6, 3, 2]]), 0x482468, 0x8c50a4, 3);
    // Troncos muertos
    for (const [q, d] of [[0.1, 1], [0.9, -1], [0.27, -1]] as const) { const x0 = s.w * q; const tall = s.g * (q === 0.27 ? 0.44 : 0.74); for (let j = 0; j < tall; j++) { const w = (3.4 - (j / tall) * 2.4) * s.k + 0.6; const x = x0 + d * Math.sin(j / (8 * s.k)) * 2.4; b.rect(x - w - 1, s.g + 3 - j, w * 2 + 2, 1, K); b.rect(x - w, s.g + 3 - j, w * 2, 1, 0x3c2448); b.rect(x - w, s.g + 3 - j, Math.max(1, w * 0.7), 1, 0x785084); } for (const [u, l] of [[0.6, 1], [0.8, -1]]) for (let i = 0; i < 9 * s.k; i++) { const x = x0 + d * Math.sin((u * tall) / (8 * s.k)) * 2.4 + l * i; b.rect(x, s.g + 3 - u * tall - i * 0.8, 1, 2, 0x3c2448); } }
    floor(b, s, [0x3c1c58, 0x5c2c78, 0x844498, 0xac64b4, 0xe4a0dc], 6);
    const r = mulberry32(3);
    for (const q of [0.12, 0.84, 0.3]) { const [x, y] = [s.w * q, s.g + (s.h - s.g) * (q === 0.3 ? 0.86 : 0.5)]; b.oval(x, y, 10 * s.k + 1, 3 * s.k + 1, 0x2c1044); b.oval(x, y, 10 * s.k, 3 * s.k, 0x9ce040); b.oval(x - 1, y - 0.6, 6 * s.k, 1.4 * s.k, 0xdcff80); }
    for (let i = 0; i < 12 * s.k; i++) { const [x, y, q] = [r() * s.w, r() * s.g, 1 + r() * 1.8 * s.k]; b.oval(x, y, q, q, 0xc8f060, 0.7); b.set(x - q * 0.4, y - q * 0.5, 0xffffff); }
  },
  // Cañón al atardecer
  ground: (b, s) => {
    sky(b, [0x5898d8, 0x8cbce4, 0xd0d4c8, 0xf8d8a0, 0xffc478], s.g);
    orb(b, s.w * 0.5, s.g * 0.42, 6 * s.k, 0xfff8d0, 0xffe090);
    const strata = [0x8c4430, 0xb4643c, 0xd08448, 0xe8a860, 0xc87040, 0xa05434];
    for (const [q, w, tall, lit] of [[0.06, 15, 0.8, 0], [0.32, 8, 0.36, 1], [0.7, 10, 0.42, 1], [0.97, 17, 0.9, 0]] as const) for (let y = Math.round(s.g - s.g * tall); y < s.g; y++) {
      const half = (w + ((y - s.g + s.g * tall) / (s.g * tall)) * 5 + (Math.floor(y / 4) % 2) * 1.4) * s.k;
      for (let x = Math.round(s.w * q - half); x <= s.w * q + half; x++) { const u = (x - s.w * q) / half; const c = strata[(Math.floor(y / Math.max(1, 3.4 * s.k)) + (lit ? 2 : 0)) % 6]; b.set(x, y, Math.abs(u) > 1 - 1.2 / half ? 0x6c3428 : mixColor(c, u > 0.2 ? 0x5c2c34 : 0xffe0a0, u > 0.2 ? 0.42 : lit ? 0.4 : 0.12)); }
    }
    floor(b, s, [0xa06038, 0xc08044, 0xdca058, 0xf0c078, 0xffe0a4], 8);
    for (const [q, d] of [[0.14, 0.3], [0.85, 0.42], [0.72, 0.9]]) boulder(b, Math.round(s.w * q), Math.round(s.g + (s.h - s.g) * d), 7 * s.k, 6 * s.k, 0xa05c38, 0xe8a868, Math.round(q * 90));
    for (let i = 0; i < 5; i++) b.rect(((i * 37) % 90) / 90 * s.w, s.g + 5 + i * 3 * s.k, 5 * s.k, 1, 0x8c5030);
  },
  // Por encima de las nubes
  flying: (b, s) => {
    sky(b, [0x3064c8, 0x4c88e4, 0x78b0f4, 0xacd4fa, 0xe8f4fc], s.h * 0.9);
    orb(b, s.w * 0.78, s.g * 0.22, 6 * s.k, 0xffffff, 0xfff6c8);
    for (const [q, y, w, h] of [[0.12, 0.36, 34, 13], [0.6, 0.24, 26, 9], [0.94, 0.62, 36, 14], [0.3, 0.72, 38, 13]]) cloud(b, s.w * q, s.g * y, w * s.k, h * s.k, WHITE, Math.round(q * 50) + 1);
    // Isla que flota al fondo
    const [ix, iy] = [s.w * 0.36, s.g * 0.5];
    for (let j = 0; j < 9 * s.k; j++) b.rect(ix - (9 - j) * s.k * 0.9, iy + j, (9 - j) * s.k * 1.8, 1, j < 1 ? 0x6cc05c : j < 2.4 * s.k ? 0x4c9c50 : [0x94704c, 0x7c5c48][(j + 1) % 2]);
    for (let i = -1; i <= 6; i++) cloud(b, i * s.w * 0.2 + 3, s.g + 9 * s.k + (i % 2) * 2, 40 * s.k, 17 * s.k, WHITE, i + 20);
    for (let y = Math.round(s.g + 6 * s.k); y < s.h; y++) for (let x = 0; x < s.w; x++) b.set(x, y, WHITE[b.step(4.3 - ((y - s.g) / (s.h - s.g)) * 2 + (b.speck(x >> 2, y >> 1, 3) - 0.5), x, y, 4, 0.8)]);
    const r = mulberry32(7);
    for (let i = 0; i < 4; i++) b.stamp(r() * s.w * 0.9, r() * s.g * 0.4, ['w...w', '.w.w.', '..w..'], { w: 0x2c4c90 });
  },
  // Espacio de la mente: aros y esferas
  psychic: (b, s) => {
    b.each((x, y) => { const [dx, dy] = [x - s.cx, (y - s.g * 0.56) * 1.15]; const d = Math.hypot(dx, dy); const v = 4.8 - d / (13 * s.k) + Math.sin(Math.atan2(dy, dx) * 2 + d / (6 * s.k)) * 1.1; return [0x2c1048, 0x541c70, 0x8c3090, 0xc850a8, 0xf488b8, 0xffc8d8][b.step(v, x, y, 5, 0.9)]; });
    starfield(b, 18 * s.k, s.g, 9);
    for (let a = 0; a < 6.28; a += 0.012) for (const [rx, ry, c] of [[0.46, 0.4, 0xffd8f0], [0.36, 0.31, 0xc880f0]]) b.set(s.cx + Math.cos(a) * s.w * rx, s.g * 0.56 + Math.sin(a) * s.g * ry * 1.2, c);
    for (const [q, y, r, c] of [[0.1, 0.3, 5, 0x80d8ff], [0.9, 0.42, 6, 0xffd060], [0.2, 0.84, 3.4, 0xff80b8], [0.8, 0.86, 3, 0xa0ffd0]] as const) { b.oval(s.w * q, s.g * y, r * s.k + 1, r * s.k + 1, K); b.oval(s.w * q, s.g * y, r * s.k, r * s.k, mixColor(c, 0x2c1048, 0.35)); b.oval(s.w * q - r * 0.2 * s.k, s.g * y - r * 0.2 * s.k, r * 0.7 * s.k, r * 0.7 * s.k, c); b.oval(s.w * q - r * 0.4 * s.k, s.g * y - r * 0.4 * s.k, r * 0.22 * s.k + 0.4, r * 0.22 * s.k + 0.4, 0xffffff); }
    // Baldosas que flotan
    floor(b, s, [0x481868, 0x702c90, 0xa04cb4, 0xd080d0, 0xffc8f0], 5, 0.04);
    for (let y = s.g; y < s.h; y++) for (let x = 0; x < s.w; x++) { const u = (x - s.cx) / (0.45 + (y - s.g) / (s.h - s.g)) / (11 * s.k); if (Math.abs(u - Math.round(u)) < 0.07 || [0, 5, 12, 21].includes(Math.round((y - s.g) / s.k))) b.set(x, y, 0xffb0e8, 0.6); }
  },
  // Entre hojas gigantes
  bug: (b, s) => {
    sky(b, [0x5c9c2c, 0x84bc3c, 0xb0d854, 0xdcf084, 0xf8fcc0], s.g);
    const leaf = (x: number, y: number, len: number, a: number, t: Ramp) => { for (let i = 0; i < len; i++) { const u = i / len; const w = Math.sin(Math.min(1, u * 1.12) * Math.PI) ** 0.7 * len * 0.26; const [px, py] = [x + Math.cos(a) * i, y + Math.sin(a) * i + u * u * len * 0.22]; for (let j = -Math.ceil(w); j <= w; j++) b.set(px - Math.sin(a) * j, py + Math.cos(a) * j, Math.abs(j) > w - 1 ? t[0] : Math.abs(j) < 0.8 ? t[4] : t[b.step(j < 0 ? 2.6 : 1.6 + ((i + Math.abs(j)) % 5 === 0 ? -0.8 : 0), px, py, 3, 0.5)]); } };
    const [A, B]: Ramp[] = [[0x28541c, 0x3c7824, 0x5ca02c, 0x88c43c, 0xc8ec78], [0x4c7c24, 0x6ca030, 0x90c040, 0xb4d85c, 0xe4f8a0]];
    for (const [q, y, l, a] of [[0.36, 1.05, 30, -1.9], [0.66, 1.05, 32, -1.2]]) leaf(s.w * q, s.g * y, l * s.k, a, B);
    for (const [q, y, l, a] of [[-0.04, 0.9, 44, -0.95], [1.04, 0.86, 46, -2.2], [-0.05, 0.3, 32, 0.1], [1.05, 0.24, 30, 3.0]]) leaf(s.w * q, s.g * y, l * s.k, a, A);
    floor(b, s, [0x3c5c1c, 0x5c7c28, 0x84a038, 0xb0c450, 0xe0e880], 3, 0.18);
    tufts(b, s, 14, [0x34541c, 0x6c942c, 0xd8ec70], 4);
    motes(b, s, 16 * s.k, [0xffffff, 0xfff8a0], 11, 0.4);
    // Gotas de rocío
    for (const [q, y] of [[0.14, 0.5], [0.85, 0.46]]) { b.oval(s.w * q, s.g * y, 2.4 * s.k, 2.4 * s.k, 0x80d8e8); b.set(s.w * q - 1, s.g * y - 1, 0xffffff); }
  },
  // Cueva con estalactitas
  rock: (b, s) => {
    b.each((x, y) => [0x18141c, 0x2c2430, 0x443844, 0x64545c, 0x907c74][b.step((1 - Math.hypot((x - s.cx) / (s.w * 0.6), (y - s.g * 0.5) / (s.g * 0.8))) * 5 + (b.speck(x >> 2, y >> 1, 4) - 0.5) * 0.8, x, y, 4, 0.9)]);
    const r = mulberry32(6);
    const t: Ramp = [0x241c28, 0x4c3c44, 0x7c6660, 0xb09480];
    for (let i = 0; i < 9; i++) { const x = ((i + 0.3 + r() * 0.4) / 9) * s.w; const far = Math.abs(x - s.cx) / s.w; const len = (8 + far * 42 + r() * 8) * s.k; const w = (3 + far * 7) * s.k; for (let j = 0; j < len; j++) { const u = w * (1 - j / len) ** 0.8; b.rect(x - u - 1, j, u * 2 + 2, 1, K); for (let q = Math.floor(-u); q < u; q++) b.set(x + q, j, t[b.step(2.4 - ((q + u) / (u * 2 + 0.1)) * 2.4 + (j % 6 < 1 ? -0.7 : 0), x + q, j, 3, 0.6)]); } }
    floor(b, s, [0x3c3034, 0x5c4c48, 0x84705c, 0xac9474, 0xdcc498], 7, 0.16);
    for (const [q, w, h, d] of [[0.06, 12, 15, 0.2], [0.94, 13, 18, 0.24], [0.2, 6, 6, 0.7], [0.82, 6, 5, 0.8]]) boulder(b, Math.round(s.w * q), Math.round(s.g + (s.h - s.g) * d), w * s.k, h * s.k, 0x6c5850, 0xb89c80, Math.round(q * 77));
    shards(b, Math.round(s.w * 0.24), s.g + 2, [[-0.4, 8 * s.k, 4 * s.k, 0xe0a040, -2], [0.3, 12 * s.k, 5 * s.k, 0xffd070, 1]]);
  },
  // Cementerio con luna
  ghost: (b, s) => {
    sky(b, [0x14102c, 0x241c4c, 0x3c306c, 0x5c4c90, 0x8c78b4], s.g);
    starfield(b, 12 * s.k, s.g * 0.6, 3);
    orb(b, s.w * 0.7, s.g * 0.32, 9 * s.k, 0xf4ecff, 0x9880e0);
    b.oval(s.w * 0.7 + 2 * s.k, s.g * 0.36, 2 * s.k, 1.6 * s.k, 0xd4c8ec);
    ridge(b, wave(s.g - 6 * s.k, [[3 * s.k, 9, 0], [1, 3, 0]]), 0x241c44, 0x5c4c8c, 3);
    floor(b, s, [0x201838, 0x342850, 0x4c3c6c, 0x6c5890, 0xa08cc0], 4);
    for (const [q, h, d] of [[0.1, 15, 0.26], [0.9, 17, 0.3], [0.29, 9, 0.02], [0.72, 9, 0.02]]) { const [x, y, hh, w] = [Math.round(s.w * q), Math.round(s.g + 2 + (s.h - s.g) * d), Math.round(h * s.k), Math.round(h * 0.62 * s.k)]; for (let j = 0; j < hh; j++) { const u = j < w / 2 ? Math.sqrt(Math.max(0, (w / 2) ** 2 - (w / 2 - j) ** 2)) : w / 2; const yy = y - hh + j; b.rect(x - u - 1, yy, u * 2 + 2, 1, K); b.rect(x - u, yy, u * 2, 1, 0x6c6890); b.rect(x - u, yy, 1.4, 1, 0xb8b4d8); } b.rect(x - w * 0.2, y - hh * 0.62, w * 0.44, 1, 0x3c3860); b.rect(x - w * 0.2, y - hh * 0.42, w * 0.44, 1, 0x3c3860); }
    // Niebla y fuegos fatuos
    for (let y = Math.round(s.g - 3 * s.k); y < s.g + 5 * s.k; y++) for (let x = 0; x < s.w; x++) if (b.dither(x, y) < 0.3 + Math.sin(x / 9 + y) * 0.2) b.set(x, y, 0xb8a8e8, 0.4);
    for (const [q, y] of [[0.2, 0.5], [0.84, 0.62], [0.42, 0.24]]) { const [x, yy] = [s.w * q, s.g * y]; b.oval(x, yy, 5 * s.k, 5 * s.k, 0x9060ff, 0.3); b.oval(x, yy, 2.6 * s.k, 3 * s.k, 0xc0a0ff); b.oval(x, yy + 0.6, 1.3 * s.k, 1.5 * s.k, 0xffffff); b.rect(x, yy - 5 * s.k, 1, 2.4 * s.k, 0xc0a0ff); }
  },
  // Templo en ruinas sobre las nubes
  dragon: (b, s) => {
    sky(b, [0x181448, 0x2c2478, 0x5038ac, 0x8858d0, 0xd890d8, 0xffc8b8], s.g);
    starfield(b, 14 * s.k, s.g * 0.5, 7);
    orb(b, s.cx, s.g * 0.72, 11 * s.k, 0xfff0d0, 0xffb0c0);
    cloud(b, s.w * 0.3, s.g * 0.96, 46 * s.k, 13 * s.k, [0x5838a0, 0x7c50bc, 0xa870cc, 0xd498dc, 0xf8c8e8], 3);
    cloud(b, s.w * 0.74, s.g * 0.98, 48 * s.k, 15 * s.k, [0x5838a0, 0x7c50bc, 0xa870cc, 0xd498dc, 0xf8c8e8], 6);
    for (const [q, tall, w] of [[0.05, 0.94, 8], [0.93, 0.94, 8], [0.22, 0.62, 5], [0.78, 0.46, 5]]) { const x = Math.round(s.w * q); const wd = Math.max(3, Math.round(w * s.k)); const y = s.g + 4 * s.k - s.g * tall; post(b, x - (wd >> 1), y, s.g + 4 * s.k, wd, [0x2c2858, 0x4c4888, 0x7c78b8, 0xb8b4e8]); b.rect(x - wd * 0.8 - 1, y - 1, wd * 1.6 + 2, 3 * s.k + 2, K); b.rect(x - wd * 0.8, y, wd * 1.6, 3 * s.k, 0x7c78b8); b.rect(x - wd * 0.8, y, wd * 1.6, 1, 0xd8d4ff); }
    floor(b, s, [0x2c2860, 0x44408c, 0x6860b4, 0x948cd8, 0xd0c8ff], 5, 0.06);
    for (let y = s.g + 5; y < s.h; y += 7) b.rect(0, y, s.w, 1, 0x343070);
    for (let y = s.g; y < s.h; y++) for (let x = (Math.floor((y - s.g + 2) / 7) % 2) * 9 + 5; x < s.w; x += 18) b.set(x, y, 0x343070);
  },
  // Callejón de noche con luna roja
  dark: (b, s) => {
    sky(b, [0x0c0c1c, 0x18162c, 0x2c2040, 0x4c2c50, 0x7c4058], s.g);
    starfield(b, 10 * s.k, s.g * 0.5, 4);
    orb(b, s.w * 0.3, s.g * 0.3, 8 * s.k, 0xff8070, 0xc03048);
    b.oval(s.w * 0.3 + 4 * s.k, s.g * 0.3 - 2 * s.k, 7 * s.k, 7 * s.k, 0x18162c);
    const r = mulberry32(8);
    for (const [q, w, tall, c] of [[0.46, 14, 0.44, 0x221c38], [0.66, 13, 0.56, 0x221c38], [0.03, 17, 0.84, 0x14121f], [0.22, 12, 0.36, 0x1a1628], [0.86, 14, 0.7, 0x14121f], [1.02, 12, 0.94, 0x14121f]] as const) {
      const [x, y, ww] = [Math.round(s.w * q - (w * s.k) / 2), Math.round(s.g - s.g * tall), Math.round(w * s.k)];
      b.rect(x, y, ww, s.g - y, c); b.rect(x, y, ww, 1, 0x5c4468); b.rect(x + ww - 1, y, 1, s.g - y, 0x3c2c4c);
      for (let j = y + 3; j < s.g - 3; j += 5) for (let i = x + 2; i < x + ww - 3; i += 4) if (r() < 0.36) b.rect(i, j, 2, 2, r() < 0.7 ? 0xffc860 : 0xff8060);
    }
    floor(b, s, [0x18141f, 0x282232, 0x3c3246, 0x5a4a5c, 0x8c6c78], 5, 0.1);
    for (let y = s.g + 4; y < s.h; y += 5) b.rect(0, y, s.w, 1, 0x1f1a28);
    // Farola encendida
    const fx = Math.round(s.w * 0.8);
    for (let y = Math.round(s.g * 0.36); y < s.h; y++) for (let x = 0; x < s.w; x++) if (Math.abs(x - fx) < (y - s.g * 0.36) * 0.42) b.set(x, y, 0xffe0a0, 0.16);
    b.rect(fx - 1, s.g * 0.36, 3, s.g * 0.72, K); b.rect(fx, s.g * 0.38, 1, s.g * 0.68, 0x7c7090); b.rect(fx - 3 * s.k - 1, s.g * 0.3 - 1, 6 * s.k + 3, 4 * s.k + 2, K); b.rect(fx - 3 * s.k, s.g * 0.3, 6 * s.k + 1, 4 * s.k, 0xffe8a8);
  },
  // Fundición: tuberías y engranajes
  steel: (b, s) => {
    b.each((x, y) => [0x1c2438, 0x2c3850, 0x44546c, 0x647890][b.step(1.6 - Math.abs(x - s.cx) / s.w * 1.6 + (y % 12 === 0 || (x + (Math.floor(y / 12) % 2) * 9) % 18 === 0 ? -1.4 : 0) + (y % 12 === 1 ? 0.6 : 0), x, y, 3, 0.7)]);
    const gear = (x: number, y: number, r: number, c: Ramp) => { for (let j = -r - 3; j <= r + 3; j++) for (let i = -r - 3; i <= r + 3; i++) { const d = Math.hypot(i, j); const a = Math.atan2(j, i); const R = r + (Math.sin(a * 9) > 0 ? 2.4 * s.k : 0); if (d > R + 1 || d < r * 0.24) continue; b.set(x + i, y + j, d > R ? K : d < r * 0.34 ? c[0] : Math.abs(d - r * 0.66) < 0.8 ? c[0] : c[clamp(Math.round(1.8 - (i + j) / r), 1, 3)]); } };
    gear(s.w * 0.14, s.g * 0.36, 12 * s.k, [0x2c3448, 0x5c6c84, 0x8ca0b8, 0xd0e0f0]);
    gear(s.w * 0.86, s.g * 0.64, 13 * s.k, [0x4c2c20, 0x8c5434, 0xc88448, 0xffc878]);
    gear(s.w * 0.36, s.g * 0.16, 7 * s.k, [0x4c2c20, 0x8c5434, 0xc88448, 0xffc878]);
    // Colada al rojo
    const px = Math.round(s.w * 0.68);
    b.rect(px - 5 * s.k - 1, 0, 10 * s.k + 3, 8 * s.k + 1, K); b.rect(px - 5 * s.k, 0, 10 * s.k + 1, 8 * s.k, 0x8ca0b8); b.rect(px - 5 * s.k, 0, 2 * s.k, 8 * s.k, 0xd0e0f0);
    b.rect(px - 2 * s.k, 8 * s.k, 4 * s.k + 1, s.g - 8 * s.k, 0xff7020); b.rect(px - s.k, 8 * s.k, 2 * s.k + 1, s.g - 8 * s.k, 0xffe080);
    for (const [r, a] of [[14, 0.14], [9, 0.22]]) b.oval(px, s.g, r * s.k, r * 0.7 * s.k, 0xffa040, a);
    floor(b, s, [0x2c3448, 0x445068, 0x68788c, 0x94a8bc, 0xd4e4f4], 5, 0.04);
    for (let x = -6; x < s.w; x += 8) for (let j = 0; j < 3; j++) b.rect(x + j, s.g + j, 4, 1, 0xf8c83c);
    for (let x = 4; x < s.w; x += 15) for (let y = s.g + 8; y < s.h; y += 9) { b.set(x, y, 0xe8f4ff); b.set(x + 1, y + 1, 0x2c3448); }
  },
  // Claro de setas con estrellas
  fairy: (b, s) => {
    sky(b, [0x7c5cc8, 0xa87ce0, 0xd8a0ec, 0xf8c4e8, 0xffe8e8], s.g);
    starfield(b, 18 * s.k, s.g * 0.7, 6);
    for (const [rr, c] of [[0.5, 0xff90a8], [0.46, 0xffd080], [0.42, 0xb0f0a8], [0.38, 0x90d0ff]]) for (let a = Math.PI; a < 6.29; a += 0.008) for (const o of [0, 0.7]) b.set(s.cx + Math.cos(a) * (s.w * rr + o), s.g + Math.sin(a) * (s.g * rr * 1.7 + o), c, 0.7);
    cloud(b, s.w * 0.12, s.g * 0.98, 38 * s.k, 13 * s.k, [0xd890d8, 0xeca8e0, 0xfcc4e8, 0xffdcf0, 0xffffff], 4);
    cloud(b, s.w * 0.88, s.g * 0.98, 38 * s.k, 13 * s.k, [0xd890d8, 0xeca8e0, 0xfcc4e8, 0xffdcf0, 0xffffff], 8);
    floor(b, s, [0x5c9c88, 0x78b898, 0x98d0a4, 0xc0e8b8, 0xf0fcd8], 3);
    tufts(b, s, 12, [0x4c8c7c, 0x78b898, 0xf0fcd8], 4);
    for (const [q, d, u, c] of [[0.1, 0.36, 1, 0xf06098], [0.9, 0.42, 1.15, 0x9070e8], [0.23, 0.8, 0.6, 0x9070e8], [0.8, 0.86, 0.6, 0xf06098]] as const) { const [x, y, z] = [s.w * q, s.g + (s.h - s.g) * d, u * s.k]; b.rect(x - 2 * z - 1, y - 8 * z, 4 * z + 2, 8 * z + 1, K); b.rect(x - 2 * z, y - 8 * z, 4 * z, 8 * z, 0xfff0e0); b.rect(x + z, y - 8 * z, z, 8 * z, 0xd8b8c0); for (const o of [1, 0]) for (let j = 0; j < 7 * z; j++) { const w = Math.sqrt(1 - (1 - (j + 0.5) / (7 * z)) ** 2) * 8 * z; b.rect(x - w - o, Math.round(y - 14 * z) + j - o, w * 2 + o * 2, 1 + o * 2, o ? K : j < 2.4 * z ? mixColor(c, 0xffffff, 0.36) : c); } b.oval(x - 3 * z, y - 10 * z, 1.5 * z, 1.3 * z, 0xffffff); b.oval(x + 3 * z, y - 9.4 * z, 1.2 * z, 1 * z, 0xffffff); b.oval(x + 0.4 * z, y - 12.4 * z, 1.1 * z, 0.9 * z, 0xffffff); }
  },
};
export const HABITAT_TYPES = Object.keys(HABITATS);

/** Paisaje del tipo a `w` × `h` píxeles, con el suelo a partir del 64 % del alto (o donde diga `ground`). */
export function habitatPixels(type: string, w: number, h: number, ground = 0.64): Painted {
  const b = new Board(w, h, true);
  const g = Math.round(h * ground);
  (HABITATS[type] ?? HABITATS.normal)(b, { w, h, g, k: Math.min(w / 88, (h * ground) / 44), cx: w / 2 });
  return { w, h, px: b.px };
}
