// El pueblo del menú principal: el estadio (jugar), la máquina de cápsulas (gacha), el laboratorio (Pokédex), la forja
// (mejoras) y el invernadero (huerto), pintados píxel a píxel. Cada uno tiene cuatro momentos (banderas, humo, luces…) y
// una versión encendida para cuando está elegido. Sin Phaser: se prueba con node --test.
import { mulberry32 } from '../../level/floorGen.ts';
import { Board, clamp, CLEAR, type Painted } from './board.ts';
import { FLAMES } from './obstacleParts.ts';
import { mixColor } from './tint.ts';

type Ramp = readonly number[];
export type Place = 'pokedex' | 'gacha' | 'estadio' | 'forja' | 'huerto';
export const TOWN_FRAMES = 4;
/** Medidas de cada dibujo y altura del suelo dentro de él. */
export const PLACE_SIZE: Record<Place, readonly [number, number]> = { pokedex: [86, 104], gacha: [80, 114], estadio: [144, 126], forja: [86, 124], huerto: [88, 96] };
/** Píxeles que quedan por debajo del suelo (sombra y lo que hay delante de la puerta). */
export const PLACE_FOOT = 8;

const K = 0x1c2034;
const GLASS: Ramp = [0x2c4a78, 0x4478b0, 0x7cb8e4, 0xc4ecfc];
const LIT: Ramp = [0xb86a28, 0xf0a03c, 0xffd46a, 0xfff4b8];
const STONE: Ramp = [0x3c4258, 0x5a6280, 0x7c86a4, 0xa2acc6, 0xc8d0e2, 0xecf0fa];
const WOOD: Ramp = [0x4a2c1c, 0x6e4428, 0x94603a, 0xb88250, 0xd8a870, 0xf0cc98];

/** Pared con su contorno: ladrillo, tablas, sillares o lisa. La luz viene de la izquierda y arriba hay sombra del alero. */
function wall(b: Board, x: number, y: number, w: number, h: number, t: Ramp, kind: 'brick' | 'plank' | 'stone' | 'plain', eave = 3) {
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    if (i === 0 || i === w - 1 || j === h - 1) {
      b.set(x + i, y + j, K);
      continue;
    }
    let v = i < 3 ? 4 : i > w - 5 ? 2 : 3;
    if (kind === 'brick') {
      const r = Math.floor(j / 4);
      if (j % 4 === 3 || (i + (r % 2) * 4) % 8 === 0) v -= 1;
      else if (b.speck((i + (r % 2) * 4) >> 3, r, 3) > 0.72) v += 0.8;
    } else if (kind === 'plank') {
      if (i % 6 === 0) v -= 1.4;
      else if (i % 6 === 1) v += 0.6;
      if (b.speck(i, j >> 2, 5) > 0.92) v -= 0.8;
    } else if (kind === 'stone') {
      const r = Math.floor(j / 6);
      const u = (i + (r % 2) * 5 + Math.floor(b.speck(0, r, 9) * 4)) % 11;
      v += j % 6 === 5 || u === 0 ? -1.5 : j % 6 === 0 || u === 1 ? 0.7 : (b.speck(Math.floor((i + (r % 2) * 5) / 11), r, 7) - 0.5) * 1.6;
    }
    if (j < eave) v -= 1.6;
    b.set(x + i, y + j, t[clamp(Math.round(v), 0, 5)]);
  }
}
/** Tejado visto de frente: hileras de tejas, más ancho abajo. `slope`: lo que se mete cada lado arriba. */
function roof(b: Board, x: number, y: number, w: number, h: number, t: Ramp, slope: number) {
  for (let j = 0; j < h; j++) {
    const inset = Math.round(slope * (1 - j / (h - 1)));
    for (let i = inset; i < w - inset; i++) {
      if (j === 0 || j === h - 1 || i === inset || i === w - inset - 1) {
        b.set(x + i, y + j, K);
        continue;
      }
      const row = Math.floor((j - 1) / 4);
      const cy = (j - 1) % 4;
      const cx = (i + (row % 2) * 3) % 6;
      let v = cy === 3 ? 1 : cx === 0 ? 1.6 : cy === 0 && cx < 4 ? 4 : 3;
      if (cy === 2 && (cx === 1 || cx === 5)) v = 2;
      if (j < 3) v = 5;
      if (i > w * 0.7) v -= 0.8;
      if (i < inset + 4) v += 0.6;
      b.set(x + i, y + j, t[clamp(Math.round(v), 0, 5)]);
    }
  }
}
function pane(b: Board, x: number, y: number, w: number, h: number, lit: boolean, bars = true) {
  const g = lit ? LIT : GLASS;
  b.rect(x, y, w, h, K);
  for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) b.set(x + i, y + j, bars && ((w > 7 && i === Math.floor(w / 2)) || (h > 8 && j === Math.floor(h / 2))) ? K : i + j < 4 ? g[3] : (i - j + 20) % 9 < 2 ? g[2] : lit ? g[2] : g[1]);
  b.rect(x - 1, y + h, w + 2, 2, 0xe8e0d0);
  b.rect(x - 1, y + h + 1, w + 2, 1, 0x8c8478);
}
/** Puerta con arco y luz dentro si está encendida. */
function arch(b: Board, x: number, y: number, w: number, h: number, inside: Ramp, trim: Ramp) {
  const r = w / 2;
  for (let j = -2; j < h; j++) for (let i = -2; i < w + 2; i++) {
    const dx = i + 0.5 - r;
    const top = r - Math.sqrt(Math.max(0, (r + 2) ** 2 - dx * dx));
    if (j < top) continue;
    const inTop = r - Math.sqrt(Math.max(0, r * r - dx * dx));
    const hole = i >= 0 && i < w && j >= inTop;
    const rim = !hole && (i === -2 || i === w + 1 || j < top + 1);
    b.set(x + i, y + j, hole ? inside[clamp(Math.round((j / h) * (inside.length - 1) + (b.dither(i, j) - 0.5) * 0.8), 0, inside.length - 1)] : rim ? K : trim[dx < -r * 0.3 ? 4 : dx < r * 0.6 ? 3 : 2]);
  }
}
const ground = (b: Board, cx: number, y: number, r: number) => b.oval(cx + 3, y, r, 4, 0x10182c, 0.4);
/** Luz que sale por la puerta y se tumba en el suelo. */
const spill = (b: Board, cx: number, y: number, r: number, c = 0xffd46a) => {
  for (let j = 0; j < 6; j++) for (let i = -r - j * 2; i <= r + j * 2; i++) if (b.dither(cx + i, y + j) > j * 0.15) b.set(cx + i, y + j, c, 0.55 - j * 0.07);
};
const BUSH = ['...lll....', '.llmmlll..', 'lmmlmmmml.', 'mlmmmlmmmd', 'mmmdmmmmdd', '.dmmddmdd.', '..dddddd..'];
const bush = (b: Board, x: number, y: number) => b.stamp(x, y - 6, BUSH, { l: 0xa0dc68, m: 0x5cac4c, d: 0x2c6c3c });

/** Bandera al viento, con el asta. */
function flag(b: Board, x: number, y: number, h: number, c: readonly [number, number], f: number, dir = 1) {
  b.rect(x, y, 1, h, 0xd8dcea);
  b.rect(x + 1, y, 1, h, 0x5a6280);
  b.set(x, y - 1, 0xffe49a);
  for (let k = 0; k < 12; k++) {
    const u = y + 1 + Math.round(Math.sin(k * 0.65 - f * 1.57) * 1.3 * Math.min(1, k / 4));
    b.rect(x + (dir > 0 ? 2 + k : -1 - k), u, 1, 7, c[(k + (f % 2)) % 6 < 3 ? 0 : 1]);
  }
}

const SHIELD = [
  'kkkkkkkkkkkkkkkkkk', 'kllllllllllllllbBk', 'klbbbbbbWgbbbbbbBk', 'klbbbbbkWgkbbbbbBk', 'klbbkkkkWgkkkkbbBk', 'klbbkWWWWgggGkbbBk', 'klbbbkWWWgggkbbbBk', 'klbbbbkWWggkbbbbBk',
  'kbbbbkWWggGGkbbbBk', '.kbbbkWgkkgGkbbBk.', '.kbbbkkkbbkkkbbBk.', '..kbbbbbbbbbbbBk..', '...kbbbbbbbbbBk...', '....kkbbbbbBkk....', '......kkBBkk......', '........kk........',
];
const STAR = ['......k......', '.....kWk.....', '.....kWk.....', 'kkkkkWWgkkkkk', 'kWWWWWWggggGk', '.kWWWWWgggGk.', '..kkWWWggkk..', '...kWWggGk...', '..kWWWggGGk..', '..kWgkkkgGk..', '.kWgk...kgGk.', '.kkk.....kkk.'];
type Draw = (b: Board, f: number, lit: boolean, foot: number) => void;
const PLACES: Record<Place, Draw> = {
  // Estadio: anillo de arcos, torre de entrada, focos y banderas
  estadio: (b, f, lit, y) => {
    const cx = 72;
    ground(b, cx, y, 70);
    const cream: Ramp = [0x6c5c58, 0x94807a, 0xbca898, 0xdccab4, 0xf0e4d0, 0xfffaf0];
    // Focos a los lados
    for (const [x, s] of [[9, 1], [131, -1]]) {
      b.rect(x, y - 92, 4, 93, K);
      b.rect(x + 1, y - 92, 1, 92, STONE[4]);
      b.rect(x + 2, y - 92, 1, 92, STONE[2]);
      for (let k = 0; k < 8; k++) b.rect(x + 1, y - 84 + k * 11, 2, 1, STONE[1]);
      b.rect(x - 2, y - 3, 8, 4, K);
      b.rect(x - 1, y - 2, 6, 2, STONE[3]);
      b.rect(x - 6, y - 102, 16, 12, K);
      for (let j = 0; j < 2; j++) for (let i = 0; i < 3; i++) {
        b.rect(x - 4 + i * 4 + (i > 0 ? 1 : 0), y - 100 + j * 5, 4, 4, lit ? 0xfff4b8 : 0xc4d4ec);
        b.rect(x - 4 + i * 4 + (i > 0 ? 1 : 0), y - 100 + j * 5, 2, 2, 0xffffff);
      }
      if (lit) for (let k = 0; k < 44; k++) for (let i = 0; i < 4 + k * 0.6; i++) b.set(x + 2 + s * (8 + k), y - 97 + i + Math.round(k * 0.5), 0xfff4b8, (i < 1 + k * 0.1 || i > 3 + k * 0.5 ? 0.12 : 0.24) * (k > 32 ? 0.5 : 1));
    }
    // Cuerpo ovalado: dos pisos de arcos
    const half = 58;
    for (let j = 0; j < 58; j++) for (let i = -half; i < half; i++) {
      const u = (i + 0.5) / half;
      const rim = Math.round((1 - Math.sqrt(1 - u * u)) * 9);
      if (j < rim) continue;
      const jj = j - rim;
      let v = u < -0.72 ? 3.2 : u < -0.2 ? 4.4 : u < 0.5 ? 3.4 : 2.2;
      const edge = i === -half || i === half - 1 || jj === 0;
      // Cornisas
      if (jj < 5) v += jj < 2 ? 1 : 0;
      if (jj === 5 || jj === 30) v = 0.6;
      if (jj === 31 || jj === 6) v += 1;
      b.set(cx + i, y - 58 + j, edge ? K : cream[clamp(Math.round(v + (b.speck(i + 80, j, 4) > 0.95 ? -1 : 0)), 0, 5)]);
    }
    // Arcos en dos pisos: más estrechos y más altos hacia los lados, como en un cilindro
    for (let k = -6; k <= 6; k++) {
      const u = Math.sin(k / 5.1);
      const [ax, hw] = [Math.round(cx + half * u), Math.max(1, Math.round(3.7 * Math.cos(k / 5.1)))];
      const drop = Math.round((1 - Math.sqrt(1 - u * u)) * 9);
      const tone = u < -0.2 ? 5 : u < 0.5 ? 4 : 3;
      for (const [top, h] of [[10, 17], [35, 23]]) {
        const y0 = y - 58 + top + drop;
        for (let j = -1; j < h; j++) for (let i = -hw - 1; i <= hw + 1; i++) {
          const cut = (d: number) => Math.max(0, Math.abs(i) - (hw - d));
          if (y0 + j >= y - 1 || (j < 1 && cut(1 - Math.min(0, j)) > 1)) continue;
          const hole = Math.abs(i) <= hw && j >= cut(1);
          b.set(ax + i, y0 + j, !hole ? cream[tone] : lit ? (j < 3 ? LIT[1] : j < 9 ? LIT[2] : LIT[3]) : j < 3 || i === -hw ? 0x1c1630 : j < 10 ? 0x352a4c : 0x463a5e);
        }
        // Barandilla
        if (top < 20) b.rect(ax - hw, y0 + h - 4, hw * 2 + 1, 1, cream[tone]);
      }
    }
    // Toldo de colores que asoma por arriba
    for (let i = -54; i < 54; i++) {
      const u = i / 58;
      const top = y - 58 + Math.round((1 - Math.sqrt(1 - u * u)) * 9);
      const s = Math.floor((i + 60) / 9) % 2;
      for (let k = 1; k < 7; k++) b.set(cx + i, top - k, k === 6 ? K : s ? [0xfff4ec, 0xe4d4d0][u > 0.3 ? 1 : 0] : [0xf0584c, 0xbc3440][u > 0.3 ? 1 : 0]);
    }
    flag(b, 25, y - 84, 26, [0x4c8cf0, 0x8cc0ff], f + 1);
    flag(b, 112, y - 86, 26, [0x4c8cf0, 0x8cc0ff], f);
    // Torre de entrada
    wall(b, cx - 23, y - 77, 46, 77, cream, 'plain', 5);
    // Sillares en las esquinas y escudo con la estrella
    for (let k = 0; k < 8; k++) for (const [x, w] of [[cx - 17, k % 2 ? 6 : 4], [cx + 17 - (k % 2 ? 6 : 4), k % 2 ? 6 : 4]]) {
      b.rect(x, y - 70 + k * 9, w, 7, cream[x < cx ? 5 : 4]);
      b.rect(x, y - 64 + k * 9, w, 1, cream[2]);
    }
    b.stamp(cx - 9, y - 70, SHIELD, { k: K, b: 0x4c8cf0, B: 0x2c5cc0, l: 0x9cccff, W: 0xfff8d0, g: 0xffd046, G: 0xd8942c });
    for (const x of [cx - 25, cx + 17]) {
      wall(b, x, y - 80, 8, 80, [0x5c2c3c, 0x84384a, 0xb04858, 0xd86468, 0xf08c80, 0xffc4b0], 'plain', 0);
      b.rect(x - 1, y - 83, 10, 4, K);
      b.rect(x, y - 82, 8, 2, 0xffd46a);
      b.rect(x, y - 82, 8, 1, 0xfff4b8);
    }
    // Frontón con la copa
    for (let j = 0; j < 14; j++) for (let i = -j * 2 - 2; i <= j * 2 + 1; i++) if (Math.abs(i) <= 27) b.set(cx + i, y - 88 + j, i <= -j * 2 - 1 || i >= j * 2 || j === 13 ? K : j < 3 || i < -j * 2 + 3 ? 0xf08c80 : i > j * 2 - 5 ? 0x84384a : 0xd86468);
    b.stamp(cx - 6, y - 84, ['.gggggggggG.', 'g.gWgggggG.G', 'g.gWgggggG.G', '.ggWgggggGG.', '...gggggG...', '....gggG....', '.....gG.....', '....gggG....'], { g: 0xffd046, G: 0xc88a28, W: 0xfff8d0 });
    flag(b, cx - 1, y - 115, 27, [0xf0584c, 0xff9a80], f + 2);
    // Puerta grande
    arch(b, cx - 12, y - 42, 24, 42, lit ? [0xf0a03c, 0xffd46a, 0xfff4b8, 0xffffff] : [0x181428, 0x2a2244, 0x40345c, 0x5c4c78], cream);
    // Hojas de la puerta abiertas y escalones
    for (const [x, d] of [[cx - 12, 1], [cx + 7, -1]]) {
      b.rect(x, y - 30, 5, 30, K);
      b.rect(x + (d > 0 ? 0 : 1), y - 29, 4, 29, WOOD[2]);
      b.rect(x + (d > 0 ? 0 : 1), y - 29, 1, 29, WOOD[4]);
      for (const k of [-22, -10]) b.rect(x + (d > 0 ? 0 : 1), y + k, 4, 2, 0x5a6280);
    }
    for (let k = 0; k < 3; k++) {
      b.rect(cx - 18 - k * 3, y - 2 + k * 2, 36 + k * 6, 3, K);
      b.rect(cx - 17 - k * 3, y - 2 + k * 2, 34 + k * 6, 1, 0xfffaf0);
      b.rect(cx - 17 - k * 3, y - 1 + k * 2, 34 + k * 6, 1, 0xbca898);
    }
    if (lit) spill(b, cx, y + 3, 12);
    bush(b, 26, y + 1);
    bush(b, 108, y + 1);
  },
  // Máquina de cápsulas gigante
  gacha: (b, f, lit, y) => {
    const cx = 40;
    ground(b, cx, y, 34);
    const red: Ramp = [0x681c3c, 0x942848, 0xc83c54, 0xec5c64, 0xff8c80, 0xffc8b0];
    const gold: Ramp = [0x7a4c1c, 0xa8742c, 0xd8a440, 0xf6d070, 0xfff0b0, 0xffffff];
    // Bola de cristal llena
    const R = 29;
    const by = y - 62;
    const r = mulberry32(5);
    const caps: { x: number; y: number; c: number; t: number }[] = [];
    for (let row = 0; row < 7; row++) for (let i = -4; i <= 4; i++) {
      const [x, yy] = [i * 9 + (row % 2) * 4.5, 22 - row * 7.4];
      if (Math.hypot(x, yy) < R - 5 && row < 5) caps.push({ x, y: yy, c: Math.floor(r() * 6), t: r() * 6.3 });
    }
    for (let j = -R - 1; j <= R + 1; j++) for (let i = -R - 1; i <= R + 1; i++) {
      const d = Math.hypot(i, j);
      if (d > R + 1) continue;
      b.set(cx + i, by + j, d > R ? K : d > R - 1.6 ? 0xc4ecfc : j < -8 ? mixColor(0x9cd4f4, 0xe8f8ff, clamp(-j / R, 0, 1)) : 0x8cc4ea);
    }
    const tint = [0xf0584c, 0x4c9cf0, 0x5cc460, 0xf4c440, 0xb870e0, 0xf08cb8];
    for (const c of caps) {
      // Encendida, las cápsulas botan
      const up = lit ? Math.round(Math.abs(Math.sin(f * 1.57 + c.t)) * 3) : 0;
      for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) {
        const d = Math.hypot(i, j);
        if (d > 4.6 || Math.hypot(c.x + i, c.y + j - up) > R - 2) continue;
        const base = j < 0 ? tint[c.c] : 0xf4f4f8;
        b.set(cx + c.x + i, by + c.y + j - up, d > 3.8 ? mixColor(base, K, 0.62) : j === 0 ? 0x4c5068 : i + j < -3 ? 0xffffff : i + j > 3 ? mixColor(base, 0x30305c, 0.3) : base);
      }
    }
    // Brillo del cristal
    for (let k = 0; k < 26; k++) {
      const a = Math.PI * (1.08 + k * 0.014);
      for (const q of [0, 1, 2]) b.set(cx + Math.cos(a) * (R - 5 - q), by + Math.sin(a) * (R - 5 - q), 0xffffff, 0.85);
    }
    b.oval(cx + 16, by + 15, 3, 2, 0xffffff, 0.5);
    // Tapa con estrella
    for (let j = 0; j < 8; j++) {
      const w = [7, 12, 15, 17, 18, 19, 20, 20][j];
      for (let i = -w; i < w; i++) b.set(cx + i, by - R - 3 + j, i === -w || i === w - 1 || j === 0 || j === 7 ? K : j === 6 ? gold[3] : red[i < -w * 0.4 ? 4 : i < w * 0.4 ? 3 : 2]);
    }
b.stamp(cx - 6, by - R - 14, STAR, { k: K, W: 0xfff8d0, g: 0xffd046, G: 0xd8942c });
    // Cuerpo de la máquina, con ranura, manivela y puerta
    const top = y - 38;
    for (let j = 0; j < 38; j++) {
      const w = j < 4 ? 26 : j > 33 ? 30 : 25;
      for (let i = -w; i < w; i++) {
        const u = i / w;
        b.set(cx + i, top + j, i === -w || i === w - 1 || j === 0 || j === 37 || j === 4 || j === 33 ? K : j < 4 || j > 33 ? gold[u < -0.4 ? 4 : u < 0.4 ? 3 : 2] : red[u < -0.8 ? 3 : u < -0.3 ? 4 : u < 0.5 ? 3 : u < 0.85 ? 2 : 1]);
      }
    }
    // Bombillas alrededor, que corren
    for (let k = 0; k < 9; k++) {
      const on = lit ? (k + f) % 2 === 0 : (k + f) % 4 === 0;
      b.rect(cx - 21 + k * 5, top + 6, 3, 3, K);
      b.rect(cx - 20 + k * 5, top + 6, 2, 2, on ? 0xfff8c0 : 0xb8742c);
    }
    arch(b, cx - 8, top + 13, 16, 25, lit ? [0xf0a03c, 0xffd46a, 0xfff4b8] : [0x2a1430, 0x3c1c40, 0x542850], gold);
    // La cápsula que acaba de caer
    const drop = lit && f % 2 ? 1 : 0;
    for (let j = -5; j <= 5; j++) for (let i = -5; i <= 5; i++) {
      const d = Math.hypot(i, j);
      if (d <= 5.6) b.set(cx + i, y - 7 + j - drop, d > 4.7 ? K : j === 0 ? 0x4c5068 : j < 0 ? (i + j < -4 ? 0xffffff : i > 2 ? 0xd8942c : 0xffd046) : i > 2 ? 0xc4c8dc : 0xf8f8fc);
    }
    // Manivela, que gira al encenderla
    const [mx, my] = [cx + 17, top + 21];
    b.oval(mx, my, 6, 6, K);
    b.oval(mx, my, 5, 5, gold[3]);
    b.oval(mx - 1, my - 1, 3, 3, gold[4]);
    const a = lit ? f * 0.785 : 0.4;
    for (let d = -5; d <= 5; d++) for (const q of [0, 1]) b.set(mx + Math.round(Math.cos(a) * d - Math.sin(a) * q), my + Math.round(Math.sin(a) * d + Math.cos(a) * q), Math.abs(d) > 4 ? K : 0x8a3c28);
    b.rect(cx - 21, top + 15, 9, 13, K);
    b.rect(cx - 20, top + 16, 7, 11, gold[2]);
    b.rect(cx - 17, top + 18, 1, 6, K);
    b.set(cx - 19, top + 17, 0xffffff);
    for (let k = 0; k < 2; k++) {
      b.rect(cx - 12 - k * 3, y - 1 + k * 2, 24 + k * 6, 3, K);
      b.rect(cx - 11 - k * 3, y - 1 + k * 2, 22 + k * 6, 1, 0xfff0b0);
      b.rect(cx - 11 - k * 3, y + k * 2, 22 + k * 6, 1, 0xa8742c);
    }
    if (lit) spill(b, cx, y + 2, 8);
  },
  // Laboratorio con observatorio: aquí se apunta todo lo que encuentras
  pokedex: (b, f, lit, y) => {
    const cx = 43;
    ground(b, cx, y, 38);
    const teal: Ramp = [0x143c54, 0x1c5c74, 0x2c8498, 0x4cb0b8, 0x8cdcd4, 0xdcfcf0];
    const white: Ramp = [0x7c88a0, 0xa0acc0, 0xc4cede, 0xdfe6f0, 0xf4f8fc, 0xffffff];
    // Cúpula abierta con el telescopio
    const dy = y - 58;
    for (let j = -24; j <= 0; j++) for (let i = -24; i <= 24; i++) {
      const d = Math.hypot(i, j);
      if (d > 24) continue;
      const slit = Math.abs(i + 7 + j * 0.12) < 5 && j < -5;
      const v = 3.4 - (i / 24) * 1.7 - (j / 24 + 0.5) * 1.2;
      b.set(cx + i, dy + j, d > 23 || j === 0 ? K : slit ? (Math.abs(i + 7 + j * 0.12) > 4 ? K : lit ? 0xffd46a : 0x182440) : (i + 48) % 10 === 0 ? teal[1] : teal[clamp(Math.round(v), 1, 5)]);
    }
    for (let k = 0; k < 24; k++) for (let q = -3; q <= 3; q++) {
      // Tubo del telescopio, en diagonal hacia arriba
      const [x, yy] = [cx - 6 - k * 0.72, dy - 12 - k * 0.7];
      const w = k > 19 ? 3 : k < 6 ? 1.6 : 2.3;
      if (Math.abs(q) <= w + 0.6) b.set(x + q * 0.7, yy - q * 0.7, Math.abs(q) > w - 0.5 || k === 23 ? K : k > 19 ? 0xf6d070 : q < 0 ? white[4] : white[1]);
    }
    if (lit) b.stamp(cx - 31, dy - 38, ['..W..', '..W..', 'WWWWW', '..W..', '..W..'], { W: 0xffffff });
    // Antena con su luz
    b.rect(cx + 28, dy - 14, 2, 20, K);
    b.rect(cx + 24, dy - 10, 10, 1, K);
    b.rect(cx + 26, dy - 6, 6, 1, K);
    b.oval(cx + 29, dy - 15, 2.6, 2.6, K);
    b.oval(cx + 29, dy - 15, 1.7, 1.7, (f & 1) === 0 ? 0xff6a5c : 0x7c2c34);
    if ((f & 1) === 0) b.oval(cx + 29, dy - 15, 5, 5, 0xff6a5c, 0.25);
    // Cuerpo blanco con franja
    b.rect(cx - 36, y - 58, 72, 6, K);
    b.rect(cx - 35, y - 57, 70, 4, teal[3]);
    b.rect(cx - 35, y - 57, 70, 1, teal[4]);
    wall(b, cx - 34, y - 52, 68, 52, white, 'plain', 3);
    b.rect(cx - 33, y - 12, 66, 11, teal[2]);
    b.rect(cx - 33, y - 12, 66, 1, teal[4]);
    for (let i = 0; i < 66; i += 8) b.rect(cx - 33 + i, y - 11, 1, 10, teal[1]);
    // Ventanas con estanterías de libros
    for (const x of [cx - 30, cx + 13]) {
      b.rect(x, y - 44, 18, 28, K);
      b.rect(x + 1, y - 43, 16, 26, lit ? 0xf0a03c : 0x243c60);
      const rr = mulberry32(x);
      for (const row of [0, 1, 2]) {
        for (let i = 0; i < 14;) {
          const w = 1 + Math.floor(rr() * 3);
          const h = 5 + Math.floor(rr() * 2);
          b.rect(x + 2 + i, y - 36 + row * 9 - h, Math.min(w, 14 - i), h, [0xf0645c, 0x5cb8f0, 0xf4d060, 0x7cd080, 0xc48cf0, 0xf4f0e4][Math.floor(rr() * 6)]);
          i += w + (rr() < 0.3 ? 1 : 0);
        }
        b.rect(x + 1, y - 36 + row * 9, 16, 1, WOOD[1]);
      }
      for (let k = 0; k < 9; k++) b.set(x + 3 + k, y - 24 - k, 0xffffff, 0.45);
      b.rect(x - 1, y - 16, 20, 2, teal[4]);
      b.rect(x - 1, y - 15, 20, 1, teal[1]);
    }
    // Puerta de cristal y el libro del rótulo
    b.rect(cx - 9, y - 28, 18, 28, K);
    for (const x of [cx - 8, cx + 1]) {
      b.rect(x, y - 27, 7, 27, lit ? 0xffd46a : 0x5c9ccc);
      b.rect(x + 1, y - 26, 2, 24, lit ? 0xfff8d8 : 0xa8dcf8);
      b.rect(x + (x < cx ? 5 : 1), y - 14, 1, 4, 0xf6d070);
    }
    b.oval(cx, y - 38, 9, 8, K);
    b.oval(cx, y - 38, 8, 7, teal[2]);
    b.stamp(cx - 6, y - 42, ['.WWWW.WWWW..', 'WssssWssssW.', 'WWWWWWWWWWW.', 'WssssWssssW.', 'WWWWWWWWWWW.', '.rrrrrrrrr..'].map((q) => q.slice(0, 11)), { W: 0xffffff, s: 0x9cb4cc, r: 0xf0645c });
    for (let k = 0; k < 2; k++) {
      b.rect(cx - 12 - k * 3, y - 1 + k * 2, 24 + k * 6, 3, K);
      b.rect(cx - 11 - k * 3, y - 1 + k * 2, 22 + k * 6, 1, 0xffffff);
      b.rect(cx - 11 - k * 3, y + k * 2, 22 + k * 6, 1, 0xa0acc0);
    }
    if (lit) spill(b, cx, y + 2, 8);
    bush(b, cx - 38, y + 1);
    bush(b, cx + 28, y + 1);
  },
  // Forja: chimenea con humo, horno encendido y yunque
  forja: (b, f, lit, y) => {
    const cx = 43;
    ground(b, cx, y, 38);
    const brick: Ramp = [0x4c241c, 0x743428, 0x9c4a38, 0xbc6248, 0xd88464, 0xf4b490];
    const slate: Ramp = [0x20283c, 0x303c58, 0x445478, 0x5c7098, 0x88a0c4, 0xc0d4ec];
    // Chimenea y humo
    wall(b, cx + 14, y - 82, 16, 50, brick, 'brick', 0);
    b.rect(cx + 12, y - 86, 20, 6, K);
    b.rect(cx + 13, y - 85, 18, 4, STONE[3]);
    b.rect(cx + 13, y - 85, 18, 1, STONE[5]);
    for (let k = 0; k < 4; k++) {
      const p = (k + f / 4) / 4;
      const [x, yy, r] = [cx + 22 + Math.sin(p * 5 + 1) * 4 + p * 5, y - 88 - p * 15, 2.6 + p * 4];
      b.oval(x, yy, r + 0.8, r + 0.8, 0x6c7490, 0.8 - p * 0.6);
      b.oval(x - 0.6, yy - 0.6, r, r, 0xd4d8e8, 0.8 - p * 0.6);
    }
    if (lit) for (const [x, k] of [[cx + 18, 0], [cx + 25, 2], [cx + 22, 1]]) b.rect(x, y - 90 - ((f + k) % 4) * 4, 2, 2, (f + k) % 2 ? 0xffd060 : 0xff8a30);
    roof(b, cx - 39, y - 64, 78, 24, slate, 9);
    // Tragaluz
    b.rect(cx - 20, y - 60, 14, 11, K);
    b.rect(cx - 19, y - 59, 12, 9, lit ? 0xffd46a : 0x3c5c88);
    b.rect(cx - 13, y - 59, 1, 9, K);
    b.rect(cx - 18, y - 58, 3, 2, 0xffffff, 0.8);
    wall(b, cx - 35, y - 41, 70, 41, STONE, 'stone', 4);
    // Vigas
    for (const x of [cx - 35, cx + 31]) { b.rect(x, y - 41, 4, 41, K); b.rect(x + 1, y - 41, 2, 41, WOOD[2]); b.rect(x + 1, y - 41, 1, 41, WOOD[4]); }
    // Horno abierto con el fuego
    arch(b, cx - 13, y - 32, 26, 32, [0x2a100c, 0x4c1810, 0x7c2814, 0xb84018], brick);
    b.oval(cx, y - 6, 12, 7, 0xe85c1c);
    b.oval(cx, y - 5, 9, 5, 0xffa030);
    for (const [x, q] of [[-12, 0], [-4, 2], [4, 1]]) b.stamp(cx + x, y - 17 - (q === 2 ? 4 : 0), FLAMES[(f + q) % 4], { r: 0xe04a28, o: 0xff9030, y: 0xffd860, w: 0xfff4b8, W: 0xffffff });
    b.rect(cx - 13, y - 5, 26, 5, K);
    b.rect(cx - 12, y - 4, 24, 3, STONE[2]);
    b.rect(cx - 12, y - 4, 24, 1, STONE[4]);
    if (lit) b.oval(cx, y - 12, 20, 18, 0xffa030, 0.22);
    pane(b, cx + 18, y - 32, 11, 11, lit);
    // Rótulo del martillo
    b.rect(cx - 31, y - 34, 14, 2, K);
    b.rect(cx - 30, y - 32, 1, 3, K);
    b.rect(cx - 20, y - 32, 1, 3, K);
    b.rect(cx - 33, y - 29, 17, 15, K);
    b.rect(cx - 32, y - 28, 15, 13, WOOD[3]);
    b.rect(cx - 32, y - 28, 15, 1, WOOD[5]);
    b.stamp(cx - 30, y - 27, ['.kkkkkkk...', 'kWsssssdk..', 'kWsssssdk..', '.kkkwkkkk..', '...kwbk....', '...kwbk....', '...kwbk....', '...kwbk....', '....kk.....'], { k: K, W: 0xffffff, s: 0xb8c4d8, d: 0x6c7890, w: 0xe0a868, b: 0x94603a });
    // Yunque con la pieza al rojo, delante
    b.stamp(cx + 15, y - 9, ['...rRRr......', 'kkkkkkkkkkkkk', 'kWWsssssssddk', '.kkkssssddkk.', '....kssdk....', '....kssdk....', '..kksssddkk..', '.kWsssssdddk.', '.kkkkkkkkkkk.'], { k: K, W: 0xe4ecf8, s: 0x8c98b4, d: 0x4c5874, r: 0xf0681c, R: lit && f % 2 ? 0xffffff : 0xffc040 });
    if (lit && f % 2) for (const [x, yy] of [[14, -14], [19, -18], [25, -15], [29, -19]]) b.rect(cx + x, y + yy, 2, 2, 0xffe470);
    if (lit) spill(b, cx, y + 1, 13, 0xffa030);
  },
  // Invernadero lleno de plantas, bancales de bayas y un girasol
  huerto: (b, f, lit, y) => {
    const cx = 41;
    ground(b, cx, y, 38);
    const frame: Ramp = [0x2c5c48, 0x3c8060, 0x5cac7c, 0x90d4a0, 0xc8f4c8, 0xf4fff0];
    const [w, h, peak] = [35, 42, 25];
    const roofAt = (i: number) => -peak + Math.abs(i) * (peak / w);
    // Dentro: aire con luz, estante con macetas, plantas altas y cestas colgadas
    for (let j = -peak; j < h; j++) for (let i = -w; i <= w; i++) if (j >= roofAt(i)) {
      const u = clamp((j + peak) / (h + peak), 0, 1);
      b.set(cx + i, y - h + j, lit ? mixColor(0xfff4c0, 0xf0b448, u) : mixColor(0xdcf6fc, 0x84bcd0, u));
    }
    const [l, m, d] = lit ? [0xc8e870, 0x7cb848, 0x4c8038] : [0xa0dc68, 0x4ca458, 0x2c7048];
    const leaf = { l, m, d, k: 0x24503c };
    const FERN = ['...l...l...', 'l..ml.lm..l', 'ml.mm.mm.lm', '.mlmmlmmlm.', '.dmmmmmmmd.', 'l.dmmdmmd.l', 'mldmmdmmdlm', '.dmmddmmmd.', '..ddmmdd...'];
    for (const x of [-32, 21]) b.stamp(cx + x, y - 15, FERN, leaf);
    for (const x of [-26, 15]) b.stamp(cx + x, y - 20, FERN, leaf);
    for (const x of [-32, 11]) {
      // Estante con macetas de barro
      b.rect(cx + x, y - 24, 22, 2, 0x94603a);
      b.rect(cx + x, y - 24, 22, 1, 0xd8a870);
      const r = mulberry32(x + 50);
      for (let k = 0; k < 3; k++) {
        const px = cx + x + 1 + k * 7;
        const c = [0xf0645c, 0xffd060, 0xf08cd0, 0xffffff, 0xb488f0][Math.floor(r() * 5)];
        b.stamp(px, y - 32, ['.lcl..', 'cmlmc.', 'mcmml.', '.dmd..', 'okkko.', 'oOOoo.', '.Ooo..'], { ...leaf, c, o: 0xb8583c, O: 0xe08860, k: 0x6c3424 });
      }
    }
    for (const x of [-20, 14]) {
      b.rect(cx + x + 2, y - h - 6, 1, 6, 0x4c5c50);
      b.stamp(cx + x - 1, y - h - 1, ['.lmlm..', 'lmmlmml', 'mlmmlmd', 'd.md.dl', 'm..d..m', 'd.....d'], leaf);
    }
    // Fachada: cristal con reflejos y armazón
    for (let j = -peak; j < h; j++) for (let i = -w; i <= w; i++) {
      const top = roofAt(i);
      if (j < top) continue;
      const out = j < top + 1 || Math.abs(i) === w || j === h - 1;
      const edge = j < top + 3 || Math.abs(i) > w - 3 || j > h - 4 || j === 0 || j === 1;
      const bar = Math.abs(i) % 11 < 1.5 && !(j > 6 && Math.abs(i) < 8);
      if (out) b.set(cx + i, y - h + j, K);
      else if (edge || bar) b.set(cx + i, y - h + j, frame[j === 1 || (j > h - 3) || i > w * 0.6 ? 2 : i < 0 ? 4 : 3]);
      else {
        const q = (i - j * 0.8 + 100) % 23;
        if (q < 3 || q > 21.5) b.set(cx + i, y - h + j, 0xffffff, 0.5);
        else b.set(cx + i, y - h + j, lit ? 0xffe8a0 : 0xb4e4f4, 0.14);
      }
    }
    b.stamp(cx - 2, y - h - peak - 6, ['.kkk.', 'kWgGk', 'kggGk', '.kkk.', '.kkk.', '.kFk.'], { k: K, W: 0xfff8d0, g: 0xffd046, G: 0xd8942c, F: frame[3] });
    // Puerta, con el tirador
    b.rect(cx - 8, y - 32, 17, 32, K);
    b.rect(cx - 7, y - 31, 15, 31, frame[3]);
    b.rect(cx - 7, y - 31, 1, 31, frame[4]);
    b.rect(cx - 5, y - 29, 11, 15, lit ? 0xffe49a : 0xbce8f4);
    b.rect(cx - 4, y - 28, 3, 6, 0xffffff, 0.8);
    b.rect(cx, y - 29, 1, 15, frame[2]);
    b.rect(cx - 5, y - 12, 11, 10, frame[2]);
    b.rect(cx - 5, y - 12, 11, 1, frame[1]);
    b.rect(cx + 4, y - 16, 2, 3, 0xffd060);
    // Rótulo redondo con un brote
    b.oval(cx + 0.5, y - 46, 9, 9, K);
    b.oval(cx + 0.5, y - 46, 8, 8, 0xd8a870);
    b.oval(cx + 0.5, y - 46, 7, 7, 0xf8f4e0);
    b.stamp(cx - 4, y - 50, ['.ll...ll.', 'lmml.lmml', 'lmmmlmmml', '.lmmdmml.', '...ddd...', '....d....', '....d....', '..bbbbb..'], { l: 0xa0dc68, m: 0x5cac4c, d: 0x2c6c3c, b: 0x94603a });
    // Bancales con bayas a los lados
    for (const [x, c] of [[1, 0xf0584c], [58, 0x5c8cf0]]) {
      b.rect(x, y - 7, 23, 9, K);
      b.rect(x + 1, y - 6, 21, 7, WOOD[2]);
      b.rect(x + 1, y - 6, 21, 1, WOOD[4]);
      for (const i of [8, 15]) b.rect(x + i, y - 5, 1, 6, WOOD[1]);
      b.rect(x + 1, y - 9, 21, 3, 0x4c2e1e);
      for (let k = 0; k < 3; k++) {
        const s = Math.round(Math.sin(f * 1.57 + k + x) * 0.7);
        b.stamp(x + 1 + k * 7 + s, y - 17, ['..ll..', '.lmml.', 'lmcmml', 'mCcmcm', '.mmmCd', '..mmd.', '..dd..', '..dd..'], { l: 0xa0dc68, m: 0x5cac4c, d: 0x2c6c3c, c: c, C: mixColor(c, 0xffffff, 0.5) });
      }
    }
    // Girasol que se mece
    const s = Math.round(Math.sin(f * 1.57));
    for (let k = 0; k < 40; k++) b.rect(80 + Math.round(s * (k / 40)), y + 1 - k, 2, 1, k % 3 ? 0x4c9c48 : 0x357a3c);
    b.stamp(75, y - 14, ['ll....', 'lmm...', '.mmmd.', '..ddd.'], { l: 0xa0dc68, m: 0x5cac4c, d: 0x2c6c3c });
    b.stamp(81, y - 22, ['...ll.', '..mml.', '.dmm..', '.dd...'], { l: 0xa0dc68, m: 0x5cac4c, d: 0x2c6c3c });
    b.stamp(74 + s, y - 46, ['...kkkkkk...', '..kyykyyYk..', '.kyyYyyYyyk.', 'kyYkbbbbkyYk', 'kyybBbBbbyyk', 'kYybbBbBbyYk', 'kyybBbBbbyyk', 'kYykbbbbkyYk', '.kyyYyyYyyk.', '..kYykyyYk..', '...kkkkkk...'], { k: 0x5c3818, y: 0xffd848, Y: 0xf0a030, b: 0x6c4424, B: 0xa8743c });
    // Regadera
    b.stamp(24, y - 8, ['....kkkk..', '...k....k.', 'kk.kkkkkk.', 'kskkbBBBdk', '.kksbBBBdk', '...kbBBBdk', '...kbBBBdk', '...kkkkkkk'], { k: K, b: 0xa8d8f8, B: 0x5c9cd8, d: 0x3464a0, s: 0x8cc0e8 });
    if (lit) spill(b, cx, y + 1, 8);
  },
};

/** `lit`: elegido (ventanas encendidas y todo en marcha). `snow`: con los tejados nevados. */
export function placePixels(id: Place, frame: number, lit: boolean, snow = false): Painted {
  const [w, h] = PLACE_SIZE[id];
  const b = new Board(w, h, true);
  PLACES[id](b, frame, lit, h - PLACE_FOOT);
  if (snow) {
    // Nieve en todo lo que mira hacia arriba
    const src = b.px.slice();
    const solid = (x: number, y: number) => y >= 0 && y < h && src[y * w + x] >>> 24 === 0;
    for (let x = 0; x < w; x++) for (let y = 1; y < h - PLACE_FOOT - 12; y++) {
      if (!solid(x, y) || solid(x, y - 1) || !solid(x, y + 3)) continue;
      const deep = 2 + Math.round(b.speck(x >> 1, 1, 6) * 2 + Math.sin(x * 0.7));
      for (let k = 0; k < deep; k++) if (solid(x, y + k)) b.set(x, y + k, k === deep - 1 ? 0xa6c0e2 : k > 1 ? 0xdfeaf6 : 0xffffff);
      b.set(x, y - 1, 0xffffff);
    }
  }
  return { w, h, px: b.px };
}

/** Halo de quien está elegido: un borde de dos píxeles alrededor de todo el edificio. */
export function placeGlow(id: Place, frame = 0): Painted {
  const [w, h] = PLACE_SIZE[id];
  const src = placePixels(id, frame, false);
  const out = new Uint32Array(w * h).fill(CLEAR);
  const solid = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && src.px[y * w + x] >>> 24 < 40;
  for (let y = 0; y < h - PLACE_FOOT + 1; y++) for (let x = 0; x < w; x++) {
    if (solid(x, y)) continue;
    let near = 9;
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) if (solid(x + i, y + j)) near = Math.min(near, Math.abs(i) + Math.abs(j));
    if (near <= 2) out[y * w + x] = near === 1 ? 0xfff4b8 : 0xffc840;
  }
  return { w, h, px: out };
}

// --- Farolas, carteles y sus iconos ---

export const LAMP_SIZE = [21, 52] as const;
/** Farola de hierro; encendida, con su resplandor tramado. */
export function lampPixels(lit: boolean): Painted {
  const [w, h] = LAMP_SIZE;
  const b = new Board(w, h, true);
  const y = h - 3;
  b.oval(11, y, 6, 2, 0x10182c, 0.4);
  if (lit) for (const [r, a] of [[10, 0.16], [7, 0.24]]) b.oval(10.5, 11, r, r, 0xffd46a, a);
  b.rect(8, y - 3, 5, 4, K);
  b.rect(9, y - 3, 3, 3, STONE[2]);
  b.rect(9, 18, 3, y - 20, K);
  b.rect(10, 18, 1, y - 20, STONE[3]);
  b.rect(7, 19, 7, 1, K);
  b.stamp(6, 3, ['...kkk...', '..kSsdk..', '.kSsssdk.', 'kkkkkkkkk', '.kLLllgk.', '.kLLllgk.', '.kLlllgk.', '.kLllggk.', '..kLlgk..', '..kllgk..', '..kkkkk..', '...ksk...', '...ksk...', '...ksk...', '...ksk...'], { k: K, S: STONE[4], s: STONE[3], d: STONE[1], ...(lit ? { L: 0xffffff, l: 0xfff0a0, g: 0xffc040 } : { L: 0xe0f0fc, l: 0xa8c8e4, g: 0x7c9cc4 }) });
  return { w, h, px: b.px };
}

export type PlateTone = 'night' | 'gold' | 'wood';
const PLATE: Record<PlateTone, readonly [edge: number, hi: number, body: number, low: number, rim: number]> = {
  night: [0x141a34, 0x5c74b4, 0x2c3c70, 0x1e2a54, 0xc4d4f4],
  gold: [0x4c2410, 0xfffbd0, 0xffd24a, 0xf0a030, 0xfff0a0],
  wood: [0x3c2014, 0xe8b878, 0xb87c48, 0x8c5830, 0xd89c60],
};
/** Cartel de `w` × `h`; con `tail`, un pico hacia abajo que señala el edificio. Los de madera llevan vetas, clavos y dos patas. */
export function platePixels(w: number, h: number, tone: PlateTone, tail = false): Painted {
  const [k, hi, body, low, rim] = PLATE[tone];
  const legs = tone === 'wood' ? 5 : 0;
  const H = h + (tail ? 6 : legs) + 1;
  const b = new Board(w, H, true);
  if (legs) for (const x of [7, w - 11]) {
    b.oval(x + 3, H - 1.5, 5, 1.6, 0x10182c, 0.4);
    b.rect(x, h - 2, 5, legs + 1, k);
    b.rect(x + 1, h - 2, 2, legs, body);
    b.rect(x + 3, h - 2, 1, legs, low);
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const [dx, dy] = [Math.min(x, w - 1 - x), Math.min(y, h - 1 - y)];
    if (dx + dy < 2) continue;
    let c = body;
    if (dx === 0 || dy === 0 || dx + dy === 2) c = k;
    else if (tone === 'wood') {
      if (y === 1 || (y === 2 && dx < 3)) c = hi;
      else if (y === h - 2 || x === w - 2) c = low;
      else if (y === Math.floor(h / 2)) c = low;
      else if (b.speck(x >> 3, y, 3) > 0.74) c = mixColor(body, rim, 0.4);
      else if (b.speck(x >> 2, y, 9) > 0.86) c = mixColor(body, low, 0.45);
    } else if (dx === 1 || dy === 1 || dx + dy === 3) c = rim;
    else if (y === 2) c = hi;
    else if (y > h * 0.58) c = low;
    b.set(x, y, c);
  }
  if (tone === 'wood') for (const [x, y] of [[4, 4], [w - 5, 4], [4, h - 5], [w - 5, h - 5]]) {
    b.set(x, y, 0xe4e8f0);
    b.set(x, y + 1, k);
  }
  if (tail) {
    const c = Math.floor(w / 2);
    for (let j = 0; j < 6; j++) for (let i = -5 + j; i <= 5 - j; i++) b.set(c + i, h - 2 + j, Math.abs(i) === 5 - j ? k : Math.abs(i) === 4 - j ? rim : low);
  }
  return { w, h: H, px: b.px };
}

export type SignIcon = 'mando' | 'ajustes' | 'legal';
const ICONS: Record<SignIcon, readonly string[]> = {
  mando: ['..kkk...kkk..', '.kWWWkkkWWsk.', 'kWWkWWWWWrWsk', 'kWkkkWWWbWysk', 'kWWkWWWWWgWsk', 'kWWWWWWWWWWsk', 'kWskkkkkkkWsk', 'kssk.....kssk', '.kk.......kk.'],
  ajustes: ['....kkk....', '.kk.kWk.kk.', 'kWWkWWWkWsk', '.kWWWWWWsk.', '.kWWkkkWsk.', 'kWWWk.kWWsk', '.kWWkkkWsk.', '.kWWWWWWsk.', 'kWskWWskssk', '.kk.ksk.kk.', '....kkk....'],
  legal: ['.kkkkkkkk..', 'kWWWWWWWsk.', 'kWrrrWWWsk.', 'kWWWWWWWsk.', 'kWbbbbbWsk.', 'kWWWWWWWsk.', 'kWbbbbWWsk.', 'kWWWWWkkkk.', 'kWbbbWkWsk.', 'kWWWWWksk..', '.kkkkkkk...'],
};
export function signIcon(kind: SignIcon): Painted {
  const rows = ICONS[kind];
  const b = new Board(rows[0].length, rows.length, true);
  b.stamp(0, 0, rows, { k: 0x2c1810, W: 0xffffff, s: 0xb8c4dc, r: 0xe8505c, b: 0x5c8cf0, y: 0xffc83c, g: 0x5cc460 });
  return { w: b.s, h: b.h, px: b.px };
}
