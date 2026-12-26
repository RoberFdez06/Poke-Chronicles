// El suelo de los mapas de la Defensa de torres, píxel a píxel (sin Phaser): el camino de cada bioma, las casillas donde
// se puede colocar, el tinte y las marcas del tipo en los niveles temáticos y cada terreno especial. Se pinta una vez por
// nivel, encima del suelo del bioma. Una casilla son 32 píxeles.
import type { Cell, TdMap } from '../../data/towerDefense/maps.ts';
import { baseCell, buildableCells, TD_COLS, TD_ROWS } from '../../data/towerDefense/maps.ts';
import type { TerrainCell, TerrainKind } from '../../data/towerDefense/variants.ts';
import { typeColor } from '../../data/types.ts';
import { mulberry32 } from '../../level/floorGen.ts';
import { Board, clamp, hyp, type Painted, remember } from './board.ts';
import { DECAL_FOOT, DECALS, decalPixels } from './groundArt.ts';
import { shards } from './outsideArt.ts';
import { mixColor } from './tint.ts';
import { glyphColors, TYPE_GLYPH } from './typeGlyph.ts';

export const TD_ART = 32;
const W = TD_COLS * TD_ART;
const H = TD_ROWS * TD_ART;
/** Lo que el suelo de la sala sobresale del mapa por cada lado (píxeles), hasta el hueco de las puertas. */
export interface TdMargin { left: number; right: number; top: number; bottom: number }
/** Lienzo del mapa con su margen: las casillas siguen empezando en (0, 0). */
class Ground extends Board {
  readonly m: TdMargin;
  constructor(m: TdMargin) {
    super(W + m.left + m.right, H + m.top + m.bottom, true);
    this.m = m;
    [this.ox, this.oy] = [m.left, m.top];
  }
}
const TAU = Math.PI * 2;
/** Medio ancho del camino. */
const R = 12.5;
const DARK = 0x0c0a18;

type Kind = 'tierra' | 'roca' | 'arena' | 'lava' | 'losas' | 'adoquin' | 'nieve' | 'tablas' | 'cristal';
/** De qué es el camino en cada bioma y sus tonos, de oscuro a claro. */
const ROAD: Readonly<Record<string, { kind: Kind; t: readonly number[] }>> = {
  bosque: { kind: 'tierra', t: [0x6b4426, 0x8a5c34, 0xa87645, 0xc08f5a, 0xd5aa74, 0xe6c592] },
  cueva: { kind: 'roca', t: [0x2e231c, 0x574536, 0x705a46, 0x8a725a, 0xa58c72, 0xc0a98e] },
  mar: { kind: 'arena', t: [0xa98350, 0xc9a368, 0xdfbd82, 0xeed39c, 0xf8e6ba, 0xfff4d4] },
  volcan: { kind: 'lava', t: [0x170b0a, 0x2a1614, 0x402320, 0x58322c, 0x74453c, 0x8f5c50] },
  torre: { kind: 'losas', t: [0x241c3c, 0x463a66, 0x5e5086, 0x786aa2, 0x9486bc, 0xb0a4d2] },
  ciudad: { kind: 'adoquin', t: [0x2c303a, 0x4b515e, 0x626977, 0x7a8190, 0x949ba8, 0xaeb5c0] },
  nieve: { kind: 'nieve', t: [0x6f8eae, 0x94b2ce, 0xb4cce2, 0xcfe1f0, 0xe6f2fa, 0xffffff] },
  pantano: { kind: 'tablas', t: [0x281c12, 0x4f3a26, 0x6c5034, 0x8a6944, 0xa88458, 0xc4a070] },
  cumbre: { kind: 'cristal', t: [0x2c2250, 0x584a86, 0x7466a6, 0x9084c0, 0xaea2d8, 0xcfc4ee] },
};
const roadOf = (biome: string) => ROAD[biome] ?? ROAD.bosque;
/** Color de las flechas que avanzan por el camino: lo bastante distinto del suelo. */
export const roadArrow = (biome: string) => (biome === 'volcan' ? 0xffc060 : mixColor(roadOf(biome).t[0], DARK, 0.35));

type Seg = readonly [number, number, number, number];
/** Tramos de todos los caminos, en píxeles; el primero sale de la puerta de su entrada, en el borde del margen. */
function segments(map: TdMap, m: TdMargin): Seg[] {
  const c = (q: Cell) => [(q.x + 0.5) * TD_ART, (q.y + 0.5) * TD_ART] as const;
  return map.paths.flatMap((p) => p.slice(1).map((q, i): Seg => {
    const [[ax, ay], [bx, by]] = [c(p[i]), c(q)];
    if (i) return [ax, ay, bx, by];
    if (ax !== bx) return [bx > ax ? -m.left - R : W + m.right + R, ay, bx, by];
    return [ax, by > ay ? -m.top - R : H + m.bottom + R, bx, by];
  }));
}
/** Distancia de un punto al camino, si el tramo más cercano va en horizontal y lo que lleva andado. */
function near(segs: readonly Seg[], x: number, y: number) {
  let d = Infinity;
  let flat = true;
  let along = 0;
  for (let k = 0; k < segs.length; k++) {
    const g = segs[k];
    const vx = g[2] - g[0];
    const vy = g[3] - g[1];
    const t = clamp(((x - g[0]) * vx + (y - g[1]) * vy) / (vx * vx + vy * vy || 1), 0, 1);
    const ex = x - g[0] - vx * t;
    const ey = y - g[1] - vy * t;
    // Más lejos en una sola dirección que lo mejor hasta ahora: no hace falta medir
    if (Math.abs(ex) >= d || Math.abs(ey) >= d) continue;
    const q = hyp(ex, ey);
    if (q >= d) continue;
    d = q;
    flat = Math.abs(vx) >= Math.abs(vy);
    along = flat ? x : y;
  }
  return { d, flat, along };
}

function road(b: Ground, map: TdMap, segs: readonly Seg[], floor: number) {
  const { kind, t } = roadOf(map.biome);
  const wob = b.noise(map.tier * 7 + 3, 34, 23);
  const n = b.noise(map.tier * 7 + 5, 50, 36);
  const fine = b.noise(map.tier * 7 + 9, 128, 88);
  const stony = kind === 'roca' || kind === 'lava' || kind === 'cristal';
  const cell = stony ? b.cells(kind === 'cristal' ? 34 : 40, kind === 'cristal' ? 24 : 28, 0.75, map.tier + 11, 1.15) : null;
  const soft = kind === 'tierra' || kind === 'arena' || kind === 'nieve' ? 3.4 : 0;
  // De cada píxel se mira también a los de alrededor: la distancia al camino se mide una vez
  const [x0, y0] = [-b.m.left - 1, -b.m.top - 6];
  const far = remember((x, y) => near(segs, x + 0.5, y + 0.5).d, x0, y0, b.s + 2, b.h + 12);
  const inset = (x: number, y: number) => R - far(x, y) + (wob(x, y) - 0.5) * soft;
  const rim = mixColor(t[0], DARK, 0.45);
  // Solo se mira lo que queda cerca del camino
  const box = segs.map(([ax, ay, bx, by]) => [Math.min(ax, bx) - 20, Math.min(ay, by) - 20, Math.max(ax, bx) + 20, Math.max(ay, by) + 20]);
  const close = new Uint8Array(b.s);
  for (let y = -b.m.top; y < H + b.m.bottom; y++) {
    close.fill(0);
    for (const [bx, by, ex, ey] of box) if (y >= by && y <= ey) close.fill(1, Math.max(0, Math.ceil(bx) + b.m.left), Math.max(0, Math.floor(ex) + b.m.left + 1));
    for (let x = -b.m.left; x < W + b.m.right; x++) if (close[x + b.m.left]) paint(x, y);
  }
  trim(b, map, inset);

  function paint(x: number, y: number) {
    const v = inset(x, y);
    if (v < -4) return;
    if (v < 0) {
      // Fuera: la sombra que deja el borde en el suelo
      if (v < -1) b.set(x, y, mixColor(floor, DARK, 0.7), v < -2.6 ? 0.14 : 0.3);
      else b.set(x, y, rim, kind === 'nieve' || kind === 'arena' ? 0.55 : 0.92);
      return;
    }
    const { d, flat, along } = near(segs, x + 0.5, y + 0.5);
    const up = inset(x, y - 3) < 0 ? -1.3 : inset(x, y - 5) < 0 ? -0.6 : 0;
    const low = inset(x, y + 2) < 0 ? 0.9 : 0;
    const tone = (k: number, fuzz = 0.6) => t[b.step(k + up + low, x, y, 5, fuzz)];
    if (kind === 'tierra' || kind === 'nieve') {
      const rut = Math.abs(d - 5) < 1.3 ? -0.8 : 0;
      b.set(x, y, tone(3.1 + (n(x, y) - 0.5) * 1.1 + (fine(x, y) - 0.5) * 1.3 + rut));
    } else if (kind === 'arena') {
      const wave = Math.sin((flat ? x : y) * 0.55 + Math.sin((flat ? y : x) * 0.4) * 1.4 + n(x, y) * 5);
      b.set(x, y, tone(3.3 + (n(x, y) - 0.5) * 1.4 + (wave > 0.82 ? -0.9 : 0)));
    } else if (cell) {
      const q = cell(x, y);
      if (q.gap < 0.75) {
        if (kind === 'lava' && n(x, y) > 0.56) b.set(x, y, n(x, y) > 0.72 ? 0xffc84a : 0xff6a1c);
        else b.set(x, y, t[0]);
      } else {
        const lit = q.gap < 1.9 ? (q.dx + q.dy < 0 ? 1.1 : -0.8) : 0;
        b.set(x, y, tone(1.9 + q.v * 1.8 + lit, 0.3));
      }
    } else if (kind === 'losas') {
      // Losas cuadradas con cenefa dorada en los lados
      if (v < 3.4 && v > 1.6) b.set(x, y, v > 2.5 ? 0xe8c060 : 0xa87c2c);
      else {
        const [u, w] = [((x % 16) + 16) % 16, ((y % 16) + 16) % 16];
        const seam = u === 0 || w === 0;
        const star = Math.abs(u - 8) + Math.abs(w - 8) < 3;
        b.set(x, y, seam ? t[1] : star ? 0x9affd0 : tone(2.3 + (((x >> 4) + (y >> 4)) % 2) * 0.8 + (u === 1 || w === 1 ? 1 : 0), 0.3));
      }
    } else if (kind === 'adoquin') {
      // Bordillo de piedra clara y adoquines al tresbolillo
      if (v < 3.6) {
        const joint = ((along % 12) + 12) % 12 < 1;
        b.set(x, y, joint || v > 3 ? t[0] : t[v < 1 ? 3 : 5]);
      } else {
        const row = Math.floor(y / 5);
        const u = (((x + (row % 2) * 4) % 8) + 8) % 8;
        const w = ((y % 5) + 5) % 5;
        const id = b.speck(Math.floor((x + (row % 2) * 4) / 8), row, 5);
        b.set(x, y, u < 1 || w < 1 ? t[1] : tone(2 + id * 1.6 + (w < 2 ? 0.9 : 0), 0.2));
      }
    } else {
      // Pasarela de tablas, de lado a lado, con sus clavos y largueros
      const k = ((along % 7) + 7) % 7;
      const id = b.speck(Math.floor(along / 7), flat ? 3 : 9, 21);
      if (v < 1.4 && k < 6 && id > 0.55) return;
      const nail = Math.abs(d - 8) < 0.8 && k > 2.4 && k < 3.6;
      b.set(x, y, k < 1 ? t[0] : nail ? 0xd8dce8 : tone(1.7 + id * 2 + (k < 2 ? 1.1 : k > 5.6 ? -0.9 : 0) + (n(flat ? x * 3 : x, flat ? y : y * 3) - 0.5), 0.3));
    }
  }
}

/** Lo que crece o se amontona en los bordes del camino, y las piedrecillas de encima. */
function trim(b: Board, map: TdMap, inset: (x: number, y: number) => number) {
  const r = mulberry32(map.tier * 131 + 7);
  const { t } = roadOf(map.biome);
  const pebble = (x: number, y: number, c: number) => b.stamp(x, y, ['.hh.', 'hmmd', '.dd.'], { h: mixColor(c, 0xffffff, 0.4), m: c, d: mixColor(c, DARK, 0.5) });
  const edge = (n: number, put: (x: number, y: number, top: boolean) => void) => {
    for (let i = 0; i < n; i++) {
      const [x, y] = [Math.floor(r() * W), Math.floor(r() * H)];
      const v = inset(x, y);
      if (v > -1.4 && v < 1.6) put(x, y, inset(x, y + 3) > inset(x, y));
    }
  };
  const inside = (n: number, put: (x: number, y: number) => void) => {
    for (let i = 0; i < n; i++) {
      const [x, y] = [Math.floor(r() * W), Math.floor(r() * H)];
      if (inset(x, y) > 4) put(x, y);
    }
  };
  switch (map.biome) {
    case 'cueva':
      edge(900, (x, y) => pebble(x - 2, y - 1, r() < 0.5 ? 0x8a725a : 0x6e6a72));
      break;
    case 'mar':
      inside(120, (x, y) => (r() < 0.5 ? pebble(x, y, 0xe8a08a) : b.stamp(x, y, ['.w.w.', 'wpwpw', '.www.'], { w: 0xffffff, p: 0xf0b8c8 })));
      edge(500, (x, y) => pebble(x - 2, y - 1, 0xd8c08a));
      break;
    case 'volcan':
      edge(700, (x, y) => pebble(x - 2, y - 1, 0x4a2c28));
      inside(80, (x, y) => b.stamp(x, y, ['.o.', 'oyo', '.o.'], { o: 0xff6a1c, y: 0xffe28a }));
      break;
    case 'nieve':
      edge(1300, (x, y) => b.stamp(x - 3, y - 2, ['..www..', '.wwwwb.', 'wwbbbb.'], { w: 0xffffff, b: 0xc0d8ec }));
      inside(90, (x, y) => b.stamp(x, y, ['s..', 's..', '..s', '..s'], { s: t[1] }));
      break;
    case 'pantano':
      edge(700, (x, y, top) => top && b.stamp(x - 3, y - 6, ['..g....', '..g.h..', 'h.g.h.g', 'h.ghh.g', '.hghhg.', '.hhghg.'], { g: 0x4a6a2c, h: 0x6f9038 }));
      break;
    case 'cumbre':
      edge(260, (x, y) => b.stamp(x - 2, y - 5, ['..w..', '.wlm.', '.lmd.', 'wlmdd', 'lmmdd'], { w: 0xffffff, l: 0xe8d0ff, m: 0xb48af0, d: 0x6a48b0 }));
      break;
    case 'ciudad':
    case 'torre':
      break;
    default:
      // Hierba que se mete en el camino, más tupida en el borde de arriba
      edge(2300, (x, y, top) => {
        const c = r() < 0.5 ? { g: 0x4a8a36, h: 0x7cc04e } : { g: 0x3c7430, h: 0x64a842 };
        b.stamp(x - 2, y - (top ? 2 : 3), r() < 0.5 ? ['h..h.', 'g.hg.', 'ghgg.'] : ['.h..h', 'hg.hg', '.gghg'], c);
      });
      inside(200, (x, y) => pebble(x, y, r() < 0.6 ? t[1] : 0x9a948c));
  }
}

/** Casillas libres: cuatro esquinas finas, sin llenar el suelo de cruces. */
function pads(b: Board, cells: readonly Cell[], floor: number) {
  const [d, l] = [mixColor(floor, DARK, 0.62), mixColor(floor, 0xffffff, 0.5)];
  for (const q of cells) {
    const [x, y] = [q.x * TD_ART, q.y * TD_ART];
    for (const [sx, sy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      const cx = x + (sx ? TD_ART - 4 : 3);
      const cy = y + (sy ? TD_ART - 4 : 3);
      const [ux, uy] = [sx ? -1 : 1, sy ? -1 : 1];
      for (let i = 0; i < 4; i++) {
        b.set(cx + ux * i, cy, d, 0.34);
        if (i) b.set(cx, cy + uy * i, d, 0.34);
        if (sy) b.set(cx + ux * i, cy + 1, l, 0.2);
      }
    }
  }
}

/** Plantas, conchas, brasas… del bioma por algunas casillas libres, como en las salas. */
function litter(b: Board, map: TdMap, cells: readonly Cell[], floor: number) {
  const r = mulberry32(map.tier * 131 + map.layout * 7 + (map.mirrored ? 3 : 0));
  const kinds = (DECALS[map.biome] ?? DECALS.bosque).length;
  for (const q of cells) {
    if (r() > 0.2) continue;
    const p = decalPixels(map.biome, Math.floor(r() * kinds), floor);
    const x = Math.round((q.x + 0.3 + r() * 0.4) * TD_ART - p.w / 2);
    const y = Math.round((q.y + 0.45 + r() * 0.35) * TD_ART - p.h * DECAL_FOOT);
    p.px.forEach((c, i) => c >>> 24 < 255 && b.set(x + (i % p.w), y + Math.floor(i / p.w), c & 0xffffff, 1 - (c >>> 24) / 255));
  }
}

// --- Niveles temáticos ---

/** Marca del suelo de cada tipo: dibujo y si va en claro (a), medio (b) u oscuro (c). */
const MARK: Readonly<Record<string, readonly string[]>> = {
  normal: ['.cc...', 'cbbc..', 'cbbc..', '.cc.cc', '...cbc', '....c.'],
  fire: ['..c.....', '.cac.c..', 'cabac.c.', '.cbbcac.', '..cc.c..'],
  water: ['..cccc..', '.cbbbbc.', 'cbaabbbc', '.cbbbbc.', '..cccc..'],
  electric: ['a..a..a', '.b.b.b.', '..bab..', 'aba.aba', '..bab..', '.b.b.b.', 'a..a..a'],
  grass: ['a...a..', '.a.b..a', '.b.b.a.', 'c.bcb.b', '.cbcbc.', '..ccc..'],
  ice: ['...a...', '.a.a.a.', '..aba..', 'aabcbaa', '..aba..', '.a.a.a.', '...a...'],
  fighting: ['c.c.c...', 'bcbcb...', 'bbbbbc..', '.bbbbbc.', '..bbbc..'],
  poison: ['..ccc...', '.cbbbc.a', 'cbabbbc.', 'cbbbabc.', '.cbbbc..', '..ccc.b.'],
  ground: ['c....c..', '.c..c...', '..cc.cc.', '..c....c', '.c......'],
  flying: ['.....aa.', '...aabb.', '..abbbc.', '.abbbc..', 'abcc....', 'c.......'],
  psychic: ['..aaaa..', '.a....a.', 'a..bb..a', 'a.b..b.a', 'a.b.bb.a', '.a.b....', '..a.....'],
  bug: ['a..a..a', '.a.a.a.', '..aaa..', 'aaa.aaa', '..aaa..', '.a.a.a.', 'a..a..a'],
  rock: ['.aa....', 'abbc.a.', 'bbbcabc', '.cc.bbc', '.....c.'],
  ghost: ['..aa....', '.abba...', '.ab.ba..', '..a..ba.', '.....ba.', '...bba..'],
  dragon: ['.aa.aa.', 'abbabbc', 'abbabbc', '.cabbcc', '..abbc.', '...cc..'],
  dark: ['..ccc...', '.cbbbcc.', 'cbbabbbc', '.ccbbcc.', '...cc...'],
  steel: ['.aaaaa.', 'abbbbbc', 'abaabcc', 'ab.abbc', 'abbbbbc', '.ccccc.'],
  fairy: ['..a.a..', '.abab..', '..bcb..', '.abab..', '..a.a..'],
};

function theme(b: Board, type: string, cells: readonly Cell[], seed: number) {
  const c = typeColor(type);
  const r = mulberry32(seed);
  const n = b.noise(seed + 3, 7, 5);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const k = b.step(n(x, y) * 3.4, x, y, 3, 0.8);
    if (k) b.set(x, y, c, 0.05 + k * 0.045);
  }
  const rows = MARK[type] ?? MARK.normal;
  const pal = { a: mixColor(c, 0xffffff, 0.55), b: c, c: mixColor(c, DARK, 0.45) };
  for (const q of cells) if (r() < 0.36) stampSoft(b, q.x * TD_ART + 4 + Math.floor(r() * 16), q.y * TD_ART + 4 + Math.floor(r() * 18), rows, pal, 0.62);
}
function stampSoft(b: Board, x: number, y: number, rows: readonly string[], pal: Record<string, number>, a: number) {
  rows.forEach((row, j) => [...row].forEach((ch, i) => ch in pal && b.set(x + i, y + j, pal[ch], a)));
}

// --- Terreno especial ---

/** Contorno irregular: 1 en el centro, 0 en la orilla y negativo fuera. */
function blot(cx: number, cy: number, rx: number, ry: number, seed: number) {
  const r = mulberry32(seed);
  const w = [2, 3, 5].map((k) => ({ k, a: (0.2 / k) * (0.7 + r() * 0.8), p: r() * TAU }));
  return remember((x, y) => {
    const [dx, dy] = [(x + 0.5 - cx) / rx, (y + 0.5 - cy) / ry];
    const a = Math.atan2(dy, dx);
    let s = 0;
    for (const o of w) s += o.a * Math.sin(o.k * a + o.p);
    return 1 - hyp(dx, dy) / (1 + s);
  }, Math.floor(cx) - 26, Math.floor(cy) - 30, 52, 60);
}

/** Charco hundido de lo que sea: `t` de lo hondo a la luz, con orilla, brillos y burbujas. */
function pool(b: Board, x0: number, y0: number, t: readonly number[], shore: number, seed: number, o: { bubbles?: number; ry?: number; glow?: boolean } = {}) {
  const [cx, cy] = [x0 + 16, y0 + 17];
  const f = blot(cx, cy, 12.2, o.ry ?? 10.5, seed);
  const n = b.noise(seed, 90, 60);
  for (let y = y0; y < y0 + 32; y++) for (let x = x0; x < x0 + 32; x++) {
    const v = f(x, y);
    if (v > 0) {
      const shade = o.glow ? 0 : f(x, y - 2) < 0 ? -1.6 : f(x, y - 4) < 0 ? -0.7 : 0;
      b.set(x, y, t[b.step((o.glow ? 1 + v * 3.4 : 2 + shade) + (n(x, y * 1.6) - 0.5) * 2, x, y, t.length - 1, 0.5)]);
    } else if (v > -0.14) b.set(x, y, shore);
    else if (v > -0.26) b.set(x, y, mixColor(shore, DARK, 0.4), 0.45);
  }
  const r = mulberry32(seed + 5);
  for (let i = 0; i < 4; i++) {
    const [x, y, w] = [cx - 9 + r() * 14, cy - 5 + r() * 9, 3 + Math.floor(r() * 4)];
    if (f(x, y) > 0.12 && f(x + w, y) > 0.12) b.rect(x, y, w, 1, t[t.length - 1], 0.85);
  }
  if (o.bubbles !== undefined) for (let i = 0; i < 3; i++) {
    const [x, y] = [cx - 7 + r() * 11, cy - 4 + r() * 6];
    if (f(x + 2, y + 2) > 0.1) b.stamp(x, y, ['.hh.', 'h..o', 'o..o', '.oo.'], { h: mixColor(o.bubbles, 0xffffff, 0.6), o: mixColor(o.bubbles, DARK, 0.35) });
  }
}

/** Losa con el símbolo de un tipo grabado. */
function plate(b: Board, x: number, y: number, type: string, bad = false) {
  const c = bad ? 0x3a3044 : typeColor(type);
  const [hi, mid, lo] = [mixColor(c, 0xffffff, 0.5), mixColor(c, 0xffffff, 0.1), mixColor(c, DARK, 0.5)];
  b.rect(x + 4, y + 28, 25, 2, DARK, 0.3);
  b.rect(x + 3, y + 3, 26, 25, mixColor(c, DARK, 0.78));
  b.rect(x + 4, y + 4, 24, 23, lo);
  b.rect(x + 4, y + 4, 24, 20, mid);
  b.rect(x + 4, y + 4, 24, 1, hi);
  b.rect(x + 4, y + 4, 1, 20, hi, 0.7);
  b.rect(x + 27, y + 5, 1, 19, lo, 0.7);
  // Marco hundido y remaches
  for (let i = 0; i < 18; i++) (b.set(x + 7 + i, y + 7, lo, 0.8), b.set(x + 7 + i, y + 21, hi, 0.45), b.set(x + 7, y + 7 + Math.min(14, i), lo, 0.6), b.set(x + 24, y + 7 + Math.min(14, i), hi, 0.35));
  for (const [i, j] of [[5, 5], [26, 5], [5, 22], [26, 22]]) b.set(x + i, y + j, bad ? 0xff5a4a : 0xffffff);
  const { w } = glyphColors(type);
  const ink = bad ? 0xd8485a : w;
  (TYPE_GLYPH[type] ?? TYPE_GLYPH.normal).forEach((row, j) => [...row].forEach((ch, i) => {
    if (ch === '.') return;
    const col = ch === 'W' ? ink : mixColor(ink, c, 0.55);
    b.rect(x + 9 + i * 2, y + 8 + j * 2, 2, 2, col);
    if ((TYPE_GLYPH[type] ?? TYPE_GLYPH.normal)[j + 1]?.[i] !== 'W' && ch === 'W') b.rect(x + 9 + i * 2, y + 9 + j * 2, 2, 1, mixColor(ink, c, 0.35));
  }));
}

const PLATE: Partial<Record<TerrainKind, string>> = { entreno: 'normal', generador: 'electric', dojo: 'fighting', termica: 'flying', runa: 'psychic', escamas: 'dragon', penumbra: 'dark', placa: 'steel', hadas: 'fairy' };

function hill(b: Board, x: number, y: number, floor: number, rock: number) {
  const f = blot(x + 16, y + 13, 12, 8.5, x * 7 + y);
  const g = [mixColor(floor, DARK, 0.3), mixColor(floor, 0x3a6a2a, 0.15), floor, mixColor(floor, 0xffffff, 0.22), mixColor(floor, 0xfff8d0, 0.42)];
  const c = [mixColor(rock, DARK, 0.6), mixColor(rock, DARK, 0.35), rock, mixColor(rock, 0xffffff, 0.24)];
  b.oval(x + 17, y + 25, 14, 4, DARK, 0.3);
  const DEEP = 7;
  for (let j = 0; j < 32; j++) for (let i = 0; i < 32; i++) {
    const [px, py] = [x + i, y + j];
    const v = f(px, py);
    if (v > 0) {
      const top = f(px - 1, py - 1) < 0 ? 1.7 : f(px, py + 2) < 0 ? 0.9 : 0;
      b.set(px, py, g[b.step(1.8 + top + (b.speck(px, py, 3) - 0.5) * 0.8, px, py, 4, 0.5)]);
      continue;
    }
    // Pared de roca que baja del borde
    let k = 0;
    while (k <= DEEP && f(px, py - k) <= 0) k++;
    if (k > DEEP || py - k < y) continue;
    const strip = ((i + (j % 3)) % 5) === 0;
    b.set(px, py, k >= DEEP ? mixColor(rock, DARK, 0.8) : c[b.step(2.6 - k * 0.32 - (strip ? 1 : 0), px, py, 3, 0.4)]);
  }
  b.stamp(x + 10, y + 9, ['h..h.', 'g.hg.', 'ghgg.'], { g: g[1], h: g[4] });
  b.stamp(x + 19, y + 12, ['.h..h', 'hg.hg', '.gghg'], { g: g[1], h: g[4] });
}

function terrain(b: Board, q: TerrainCell, colors: { floor: number; rock: number; rockTop: number }) {
  const [x, y] = [q.x * TD_ART, q.y * TD_ART];
  const seed = q.x * 131 + q.y * 17 + q.kind.length;
  const r = mulberry32(seed);
  const type = PLATE[q.kind];
  if (type) return plate(b, x, y, type, q.kind === 'penumbra');
  switch (q.kind) {
    case 'alto': return hill(b, x, y, colors.floor, mixColor(colors.rock, 0x7a5a3a, 0.4));
    case 'cristal': return shards(b, x + 16, y + 26, [[-0.5, 14, 7, 0x4a9ae8, -5], [0.55, 13, 6, 0x5ab4ff, 6], [0.04, 22, 8, 0x8fe0ff, 0]]);
    case 'lodo': return pool(b, x, y, [0x33291c, 0x43361f, 0x574729, 0x6d5a36, 0x9a8258], 0x4a3a22, seed, { bubbles: 0x8a7448 });
    case 'barro': return pool(b, x, y, [0x3a2a1a, 0x4c3822, 0x61482c, 0x785c3a, 0x9c7c52], 0x54402a, seed, { ry: 8.5 });
    case 'lava': return pool(b, x, y, [0xc02a10, 0xe84818, 0xff7a20, 0xffb03a, 0xffe28a], 0x2a1410, seed, { bubbles: 0xffb03a, glow: true });
    case 'charca': return pool(b, x, y, [0x1c4a8a, 0x2a68b4, 0x3c86d4, 0x64aeea, 0xd8f4ff], 0xb8a878, seed);
    case 'toxico': return pool(b, x, y, [0x3c1a54, 0x5a2a7c, 0x7e3ea4, 0xa85cc8, 0xeab8ff], 0x3a2a40, seed, { bubbles: 0xc880e8 });
    case 'hielo': return pool(b, x, y, [0x7cb8e0, 0x9cd0ee, 0xbce4f8, 0xdcf4ff, 0xffffff], 0xf4fbff, seed, { ry: 11.5 });
    case 'arenas': {
      const t = [0x8a6030, 0xa87a42, 0xc89850, 0xdcb470, 0xf0d898];
      const f = blot(x + 16, y + 16, 14, 11.5, seed);
      for (let j = 0; j < 32; j++) for (let i = 0; i < 32; i++) {
        const v = f(x + i, y + j);
        if (v < 0) continue;
        const [dx, dy] = [i - 15.5, (j - 15.5) * 1.25];
        const swirl = Math.sin(Math.hypot(dx, dy) * 1.1 - Math.atan2(dy, dx) * 2);
        b.set(x + i, y + j, t[b.step(3.2 + swirl * 1.1 - (1 - Math.min(1, Math.hypot(dx, dy) / 11)) * 2.2, x + i, y + j, 4, 0.4)]);
      }
      return;
    }
    case 'hierba':
      for (let k = 0; k < 16; k++) {
        const [gx, gy] = [x + 1 + (k % 4) * 7 + Math.floor(r() * 4), y + 2 + (k >> 2) * 6 + Math.floor(r() * 3)];
        b.stamp(gx, gy, r() < 0.5 ? ['..h...', '..h.h.', 'h.gh.h', 'ghgg.g', 'gdgghg', '.dddd.'] : ['h....h', '.h.h.g', '.gh.hg', 'hgghgg', 'dggdgg', '.dddd.'], { h: 0x9cea6a, g: 0x4ab04a, d: 0x2a7a38 });
      }
      for (let k = 0; k < 3; k++) b.stamp(x + 5 + Math.floor(r() * 18), y + 5 + Math.floor(r() * 16), ['.p.', 'pyp', '.p.'], { p: 0xff9ac0, y: 0xfff0a0 });
      return;
    case 'seda': {
      const [cx, cy] = [x + 16, y + 16];
      for (let k = 0; k < 8; k++) for (let d = 0; d < 15; d++) b.set(cx + Math.cos((k / 8) * TAU + 0.2) * d, cy + Math.sin((k / 8) * TAU + 0.2) * d * 0.85, 0xffffff, 0.85);
      for (const rad of [4, 8, 12]) for (let k = 0; k < 8; k++) {
        const [a0, a1] = [(k / 8) * TAU + 0.2, ((k + 1) / 8) * TAU + 0.2];
        for (let u = 0; u <= 1; u += 0.06) {
          const sag = 1 - Math.sin(u * Math.PI) * 0.16;
          b.set(cx + (Math.cos(a0) * (1 - u) + Math.cos(a1) * u) * rad * sag, cy + (Math.sin(a0) * (1 - u) + Math.sin(a1) * u) * rad * sag * 0.85, 0xe8eef8, 0.8);
        }
      }
      return;
    }
    case 'losas':
      for (const [i, j] of [[4, 4], [17, 4], [4, 17], [17, 17]]) {
        const c = r() < 0.5 ? 0xa89a78 : 0x988a6c;
        b.rect(x + i, y + j, 12, 12, 0x4a4230);
        b.rect(x + i, y + j, 11, 11, c);
        b.rect(x + i, y + j, 11, 1, 0xd8cca4);
        b.rect(x + i, y + j, 1, 11, 0xc4b890);
        b.rect(x + i + 1, y + j + 10, 10, 1, 0x746a50);
        if (r() < 0.6) b.stamp(x + i + 3, y + j + 3, ['c....', '.c...', '.cc..', '...c.'], { c: 0x746a50 });
      }
      return;
    case 'almas':
      for (let j = 0; j < 32; j++) for (let i = 0; i < 32; i++) {
        const v = Math.sin(i * 0.32 + Math.sin(j * 0.5 + q.x) * 1.6) + Math.sin(j * 0.42 - i * 0.12) + 1.2 - Math.hypot(i - 16, j - 16) * 0.12;
        const k = b.step(v * 1.5, x + i, y + j, 4, 1);
        if (k) b.set(x + i, y + j, [0x5a4488, 0x7a62ac, 0xa08ad0, 0xd0c0f0][k - 1], 0.3 + k * 0.1);
      }
      return;
    default: {
      // Corriente: rachas curvas con la punta más viva
      const c = [0x8ccfe8, 0xc8f0ff, 0xffffff];
      for (let k = 0; k < 4; k++) for (let i = 0; i < 20; i++) {
        const [px, py] = [x + 3 + i + (k % 2) * 5, y + 6 + k * 6 + Math.sin(i * 0.38 + k) * 1.8];
        const e = i / 20;
        b.set(px, py, c[e > 0.75 ? 2 : e > 0.35 ? 1 : 0], 0.35 + e * 0.6);
        if (e > 0.5) b.set(px, py + 1, c[0], 0.5);
      }
    }
  }
}

export interface TdGroundOpts {
  floor: number;
  rock: number;
  rockTop: number;
  theme?: string;
  terrain?: readonly TerrainCell[];
  seed: number;
}

/** Todo el suelo de un nivel, con huecos donde se ve el del bioma. */
export function tdGroundPixels(map: TdMap, o: TdGroundOpts, m: TdMargin = { left: 0, right: 0, top: 0, bottom: 0 }): Painted {
  const b = new Ground(m);
  const free = buildableCells(map);
  if (o.theme) theme(b, o.theme, free, o.seed);
  const busy = new Set((o.terrain ?? []).map((q) => `${q.x},${q.y}`));
  litter(b, map, free.filter((q) => !busy.has(`${q.x},${q.y}`)), o.floor);
  pads(b, free, o.floor);
  const segs = segments(map, m);
  road(b, map, segs, o.floor);
  for (const q of o.terrain ?? []) terrain(b, q, o);
  // Explanada donde está la base
  const base = baseCell(map);
  const { t } = roadOf(map.biome);
  b.oval((base.x + 0.5) * TD_ART, (base.y + 0.5) * TD_ART + 5, 17, 9, mixColor(t[1], DARK, 0.3), 0.5);
  return { w: b.s, h: b.h, px: b.px };
}
