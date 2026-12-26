// Las cosas de la Defensa de torres, píxel a píxel (sin Phaser): el refugio que se defiende en cada bioma y sus daños, el
// remolino por el que llegan los enemigos, la peana de cada torre según su nivel, los obstáculos de los niveles
// temáticos, las barreras de las rutas y las trampas. Quién las coloca y las mueve: tdStage.ts.
import type { TrapKind } from '../../data/towerDefense/live.ts';
import { typeColor } from '../../data/types.ts';
import type { FallTheme } from '../../level/arenaPhase.ts';
import { relicPixels } from './arenaRelic.ts';
import { Board, clamp, type Painted } from './board.ts';
import { boulder } from './outsideArt.ts';
import { darkOf, mixColor } from './tint.ts';

const K = 0x161226;
const SHADE = 0x05060e;
const out = (b: Board): Painted => ({ w: b.s, h: b.h, px: b.px });
/** De oscuro a claro alrededor de un color, con las sombras frías y las luces cálidas. */
const ramp = (c: number) => [mixColor(c, 0x140c2c, 0.62), mixColor(c, 0x1c1438, 0.36), c, mixColor(c, 0xfff2d0, 0.3), mixColor(c, 0xfffaf0, 0.62)] as const;

// --- El refugio ---

interface BaseLook { roof: number; wall: number; trim: number; flag: number; snow?: boolean; stone?: boolean }
export const BASE_LOOK: Readonly<Record<string, BaseLook>> = {
  bosque: { roof: 0xd8463a, wall: 0xf0e6d2, trim: 0x9a643c, flag: 0x4cd964 },
  cueva: { roof: 0xa0683c, wall: 0xdccdb0, trim: 0x6a4428, flag: 0xffb347 },
  mar: { roof: 0x2f86cc, wall: 0xf6eed8, trim: 0xc8a468, flag: 0xffffff },
  volcan: { roof: 0x6a3a38, wall: 0x9a8a80, trim: 0xe06a2a, flag: 0xff5a1a, stone: true },
  torre: { roof: 0x6a4aa8, wall: 0xc8bede, trim: 0x4a3a6a, flag: 0x9affd0, stone: true },
  ciudad: { roof: 0x5a6680, wall: 0xdfe2ea, trim: 0xd8b040, flag: 0xf0d050 },
  nieve: { roof: 0x3a6ab0, wall: 0xe4ecf6, trim: 0x7c98b8, flag: 0xff5a5a, snow: true },
  pantano: { roof: 0x5a8a42, wall: 0xdcd6b4, trim: 0x6a5a34, flag: 0xd8f080 },
  cumbre: { roof: 0xc860a0, wall: 0xf2e8fc, trim: 0x8270b0, flag: 0xffd34d },
};
/** Lienzo del refugio; los pies están en BASE_FOOT. */
export const BASE_SIZE = [58, 62] as const;
export const BASE_FOOT = 56;
/** Ventanas (x, y) y corazón del cartel, en píxeles del dibujo: se encienden aparte. */
export const BASE_WINDOWS = [[13, 40], [38, 40]] as const;
export const BASE_HEART = [29, 29] as const;

/** El refugio con `hurt` de 0 (entero) a 3 (a punto de caer). */
export function basePixels(biome: string, hurt: number): Painted {
  const L = BASE_LOOK[biome] ?? BASE_LOOK.bosque;
  const [w, h] = BASE_SIZE;
  const b = new Board(w, h, true);
  const cx = w / 2;
  const F = BASE_FOOT;
  const wall = ramp(L.wall);
  const roof = ramp(L.roof);
  const trim = ramp(L.trim);
  b.oval(cx + 2, F, 27, 5, SHADE, 0.42);
  // Zócalo de piedra
  for (let y = F - 4; y <= F; y++) for (let x = 8; x < 50; x++) {
    const edge = x === 8 || x === 49 || y === F;
    const joint = (x + (y > F - 3 ? 3 : 0)) % 7 === 0;
    b.set(x, y, edge ? K : y === F - 4 ? 0xcfc8bc : joint ? 0x6e6a78 : y === F - 1 ? 0x847e8c : 0xa8a2a4);
  }
  // Fachada: tablas o sillares, con la sombra del alero
  const top = 34;
  for (let y = top; y < F - 4; y++) for (let x = 10; x < 48; x++) {
    if (x === 10 || x === 47) {
      b.set(x, y, K);
      continue;
    }
    let k = y < top + 3 ? 1 : x > 43 ? 1 : 3;
    if (L.stone) {
      const row = Math.floor((y - top) / 4);
      if ((y - top) % 4 === 3 || (x + (row % 2) * 4) % 8 === 0) k = Math.max(0, k - 2);
      else if ((y - top) % 4 === 0 && k === 3) k = 4;
    } else if ((y - top) % 4 === 3) k = Math.max(1, k - 1);
    b.set(x, y, k === 3 && b.speck(x, y, 4) > 0.86 ? wall[2] : wall[k]);
  }
  // Esquinas y viga de madera
  for (const x of [11, 45]) for (let y = top; y < F - 4; y++) (b.set(x, y, trim[x === 11 ? 3 : 2]), b.set(x + 1, y, trim[1]));
  b.rect(11, top + 2, 36, 1, trim[1]);
  // Ventanas con repisa y flores
  BASE_WINDOWS.forEach(([x, y], i) => {
    b.rect(x - 1, y - 1, 9, 9, K);
    b.rect(x, y, 7, 7, 0x2a3450);
    b.set(x + 1, y + 1, 0x5a6c98);
    b.set(x + 2, y + 1, 0x5a6c98);
    b.set(x + 1, y + 2, 0x5a6c98);
    b.rect(x - 2, y + 8, 11, 2, trim[2]);
    b.rect(x - 2, y + 8, 11, 1, trim[4]);
    if (L.stone || L.snow) return;
    for (let k = 0; k < 9; k++) {
      b.set(x - 1 + k, y + 7, k % 2 ? 0x3c8a3a : 0x68b84a);
      if (k % 3 === i) b.set(x - 1 + k, y + 6, biome === 'mar' ? 0xffffff : 0xff7a9a);
    }
  });
  // Puerta de cristal con marco y felpudo
  b.rect(23, 38, 12, 15, K);
  b.rect(24, 39, 10, 13, 0x3a7ec0);
  for (let y = 39; y < 52; y++) for (let x = 24; x < 34; x++) {
    const s = x + y;
    if (x === 28 || x === 29) b.set(x, y, x === 28 ? K : 0x8cc8f0);
    else b.set(x, y, s % 11 < 3 ? 0xa8e0ff : y > 48 ? 0x2c68a8 : 0x4e9ada);
  }
  b.rect(22, 53, 14, 2, trim[2]);
  b.rect(22, 53, 14, 1, trim[3]);
  // Tejado de tejas a dos aguas, con el alero más ancho que la casa
  const [y0, y1] = [15, 35];
  for (let y = y0; y <= y1; y++) {
    const half = 15 + ((y - y0) / (y1 - y0)) * 11.5;
    for (let x = Math.ceil(cx - half); x <= Math.floor(cx + half) - 1; x++) {
      const e = Math.min(x - (cx - half), cx + half - 1 - x);
      if (e < 1 || y === y0 || y === y1) {
        b.set(x, y, K);
        continue;
      }
      const row = Math.floor((y - y0 - 1) / 4);
      const j = (y - y0 - 1) % 4;
      const i = (((x + (row % 2) * 2) % 5) + 5) % 5;
      let k = j === 3 ? 0 : i === 0 ? 1 : j === 0 ? 3 : 2;
      if (x > cx + half * 0.45) k = Math.max(0, k - 1);
      if (y === y0 + 1) k = 4;
      if (L.snow && (y < y0 + 4 || (y > y1 - 4 && (x * 7) % 5 < y1 - y)) ) b.set(x, y, k < 2 ? 0xc4d8ec : 0xffffff);
      else b.set(x, y, roof[k]);
    }
  }
  b.rect(5, y1 - 1, 48, 1, roof[0]);
  // Chimenea
  b.rect(40, 9, 6, 11, K);
  b.rect(41, 10, 4, 10, 0x9a6a58);
  b.rect(41, 10, 1, 10, 0xc89880);
  for (const y of [13, 16]) b.rect(41, y, 4, 1, 0x6a4038);
  b.rect(39, 8, 8, 3, K);
  b.rect(40, 9, 6, 1, L.snow ? 0xffffff : 0xd8c0a8);
  // Frontón con el cartel del corazón
  const [sx, sy] = BASE_HEART;
  for (let y = -13; y <= 7; y++) for (let x = -10; x <= 10; x++) {
    const lid = -13 + Math.abs(x) * 0.75;
    if (y < lid) continue;
    const edge = y < lid + 1.2 || Math.abs(x) === 10 || y === 7;
    b.set(sx + x, sy + y, edge ? K : y < lid + 3.4 ? roof[y < lid + 2.3 ? 4 : 2] : wall[y > 5 ? 2 : 3]);
  }
  for (let y = -6; y <= 6; y++) for (let x = -6; x <= 6; x++) {
    const d = Math.hypot(x, y);
    if (d < 6.4) b.set(sx + x, sy + y, d > 5.3 ? K : d > 4.4 ? 0xd0d4e4 : 0xffffff);
  }
  b.stamp(sx - 4, sy - 3, ['.rr...rr.', 'rwrr.rrrr', 'rwrrrrrrd', 'rrrrrrrdd', '.rrrrrdd.', '..rrrdd..', '...rdd...', '....d....'], { r: 0xe8404e, w: 0xffc8c8, d: 0xa82438 });
  if (L.snow) for (let x = -10; x <= 10; x++) b.rect(sx + x, sy - 13 + Math.round(Math.abs(x) * 0.75), 1, 2, 0xffffff);
  // Farol de la cumbrera
  b.rect(sx - 2, 10, 5, 6, K);
  b.rect(sx - 1, 11, 3, 4, 0x58d86a);
  b.set(sx - 1, 11, 0xe0ffe0);
  b.rect(sx - 3, 9, 7, 1, K);
  corner(b, biome, F);
  if (hurt > 0) harm(b, hurt, roof, y0);
  return out(b);
}

/** Lo que hay a los lados de la puerta en cada bioma. */
function corner(b: Board, biome: string, F: number) {
  if (biome === 'nieve') {
    b.oval(9, F - 1, 6, 4, 0xb4cce2);
    b.oval(8, F - 2, 5, 3, 0xffffff);
    b.oval(49, F, 6, 3, 0xffffff);
  } else if (biome === 'volcan' || biome === 'cueva' || biome === 'torre') {
    const c = biome === 'volcan' ? 0x4a302c : biome === 'cueva' ? 0x7a6a58 : 0x6a5a8a;
    boulder(b, 6, F - 3, 5, 4, darkOf(c), c, 5, undefined, false);
    boulder(b, 51, F - 2, 4, 3, darkOf(c), c, 9, undefined, false);
  } else {
    const [d, m, l] = biome === 'cumbre' ? [0x6a4a90, 0xa07ac8, 0xe0c0f4] : biome === 'pantano' ? [0x3a5228, 0x5c7c38, 0x90ac54] : [0x2a6a34, 0x46a044, 0x8ad85c];
    for (const [x, r] of [[6, 5], [51, 5]]) {
      b.oval(x, F - 3, r + 1, r, K);
      b.oval(x, F - 3, r, r - 1, d);
      b.oval(x - 1, F - 4, r - 1, r - 2, m);
      for (const [i, j] of [[-3, -5], [-1, -6], [1, -4], [-2, -3]]) b.set(x + i, F + j + 0, l);
    }
  }
}

/** Desperfectos: grietas y tejas caídas; luego, tablas en una ventana y un boquete. */
function harm(b: Board, hurt: number, roof: readonly number[], y0: number) {
  const crack = (x: number, y: number, way: string) => {
    for (const c of way) {
      if (c === 'd') y++;
      else if (c === 'r') x++;
      else x--;
      b.set(x, y, K);
      b.set(x + 1, y, 0xffffff, 0.25);
    }
  };
  const hole = (x: number, y: number, rx: number, ry: number) => {
    for (let j = -ry; j <= ry; j++) for (let i = -rx; i <= rx; i++) {
      const d = (i / rx) ** 2 + (j / ry) ** 2 + (b.speck(x + i, y + j, 7) - 0.5) * 0.5;
      if (d < 0.75) b.set(x + i, y + j, j > 0 && (i + 20) % 4 === 0 ? 0x5a3c28 : 0x120e1e);
      else if (d < 1.05) b.set(x + i, y + j, roof[0]);
    }
  };
  crack(12, 36, 'drdrddlddrd');
  hole(14, y0 + 13, 4, 2);
  if (hurt > 1) {
    crack(43, 36, 'dlddlddrdd');
    hole(43, y0 + 9, 5, 3);
    const [x, y] = BASE_WINDOWS[1];
    for (let i = 0; i < 9; i++) for (const s of [0, 1]) {
      b.set(x - 1 + i, y + i * 0.6 + s, s ? 0x7a5230 : 0xc08c54);
      b.set(x - 1 + i, y + 6 - i * 0.6 + s, s ? 0x7a5230 : 0xc08c54);
    }
  }
  if (hurt > 2) {
    hole(24, y0 + 15, 5, 3);
    crack(20, 48, 'ldlddl');
    crack(37, 40, 'rdddlddd');
    for (const [x, y] of [[18, 56], [39, 57], [44, 55]]) boulder(b, x, y, 3, 2, 0x6e6a78, 0xa8a2a4, x, undefined, false);
  }
}

// --- El remolino de entrada ---

export const PORTAL_SIZE = [40, 30] as const;
export const PORTAL_FRAMES = 12;
export function portalPixels(frame: number): Painted {
  const [w, h] = PORTAL_SIZE;
  const b = new Board(w, h, true);
  const R = [0x0a0618, 0x1e1040, 0x3c2080, 0x6a3ec8, 0xa07af4, 0xe0ccff];
  const [cx, cy] = [w / 2, h / 2 + 1];
  const turn = (frame / PORTAL_FRAMES) * Math.PI;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const [u, v] = [(x + 0.5 - cx) / 16, (y + 0.5 - cy) / 10.5];
    const r = Math.hypot(u, v);
    if (r > 1.16) continue;
    if (r > 1) {
      b.set(x, y, 0x8a5cf0, 0.45 * (1.16 - r) * 6);
      continue;
    }
    // Dos brazos que se enroscan hacia el centro
    const a = Math.atan2(v, u);
    const arm = Math.cos(2 * a - 7.5 * Math.sqrt(r) + 2 * turn);
    const k = 0.4 + r * 2.4 + arm * 1.7 + (r > 0.9 ? 1.6 : 0);
    b.set(x, y, R[b.step(clamp(k, 0, 5), x, y, 5, 0.7)]);
  }
  // Piedras del borde
  for (const [a, s] of [[0.5, 3], [1.35, 2.4], [2.3, 3], [3.3, 2.2], [4.1, 2.6], [5.2, 2.6], [5.95, 2.1]]) {
    const [x, y] = [cx + Math.cos(a) * 17, cy + Math.sin(a) * 11.5];
    boulder(b, x, y, s, s * 0.8, 0x54486e, 0x8a7ca8, Math.round(a * 50), undefined, false);
  }
  return out(b);
}

// --- La peana de una torre ---

export const PLINTH_SIZE = [38, 26] as const;
/** Centro de la cara de arriba. */
export const PLINTH_TOP = [19, 11] as const;
/** Piedra en bruto, piedra pulida, con cerco de metal y, en los niveles altos, de oro. */
export function plinthPixels(rarity: number, level: number, branch: 'a' | 'b' | null): Painted {
  const [w, h] = PLINTH_SIZE;
  const b = new Board(w, h, true);
  const [cx, cy] = PLINTH_TOP;
  const [rx, ry, DEEP] = [16.5, 7.6, 6];
  const S = level >= 5 ? [0x4a3410, 0x8a6420, 0xc89a38, 0xf0cc64, 0xfff2b0] : level >= 3 ? [0x30364a, 0x565e78, 0x8790a8, 0xb4bccf, 0xe6ebf5] : [0x383640, 0x5c5a66, 0x84828e, 0xa8a6b0, 0xcfcdd4];
  const G = ramp(rarity);
  b.oval(cx + 1, cy + DEEP + 2, rx + 1.4, ry + 0.6, SHADE, 0.4);
  const at = (x: number, y: number) => ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const d = at(x, y);
    if (d <= 1) {
      const u = (x + 0.5 - cx) / rx;
      const lit = -(u + (y + 0.5 - cy) / ry) * 0.7;
      // Borde, aro de la rareza y losa de arriba con las juntas en estrella
      let c = S[b.step(2.5 + lit + (level < 3 ? (b.speck(x, y, 9) - 0.5) * 1.2 : 0), x, y, 4, 0.4)];
      if (at(x - 1, y) > 1 || at(x + 1, y) > 1 || at(x, y - 1) > 1) c = K;
      else if (d > 0.8) c = S[lit > 0 ? 4 : 3];
      else if (d > 0.56) c = G[lit > 0.3 ? 4 : lit > -0.4 ? 2 : 1];
      else if (d > 0.48) c = S[0];
      else if (Math.abs(Math.sin(Math.atan2((y + 0.5 - cy) * 2.1, x + 0.5 - cx) * 3)) < 0.14 && d > 0.05) c = S[1];
      b.set(x, y, c);
      continue;
    }
    let k = 0;
    while (k <= DEEP && at(x, y - k) > 1) k++;
    if (k > DEEP || y - k < cy - 1) continue;
    const u = (x + 0.5 - cx) / rx;
    const side = at(x - 1, y - k) > 1 || at(x + 1, y - k) > 1 || Math.abs(u) > 0.97;
    b.set(x, y, side || k === DEEP ? K : S[clamp(Math.round(2.4 - Math.abs(u + 0.25) * 2.4 + (k === 1 ? 1 : 0)), 0, 3)]);
  }
  // Una gema por nivel en el canto; la última es la de la evolución
  const n = Math.min(6, level);
  for (let i = 0; i < n; i++) {
    const x = Math.round(cx - (n * 5) / 2 + i * 5);
    const y = Math.round(cy + Math.sqrt(Math.max(0, 1 - ((x + 2 - cx) / rx) ** 2)) * ry) + 1;
    const c = i >= 4 ? [0xb83a9a, 0xff8ae0, 0xffe0f8] : [0xb07a14, 0xffd34d, 0xfffae0];
    b.stamp(x, y, ['.kk.', 'khck', 'kcdk', '.kk.'], { k: K, h: c[2], c: c[1], d: c[0] });
  }
  if (branch) {
    // Escudo de la rama: espada (daño) o diana (alcance y táctica)
    const c = ramp(branch === 'a' ? 0xe04a3a : 0x3a8ad0);
    b.stamp(cx + 11, 0, ['.kkkkkkk.', 'kllmmmmmk', 'klmmmmmmk', 'kmmmmmmdk', 'kmmmmmmdk', 'kmmmmmddk', '.kmmmddk.', '..kmddk..', '...kkk...'], { k: K, l: c[4], m: c[2], d: c[1] });
    b.stamp(cx + 13, 2, branch === 'a' ? ['....w', '...w.', 'w.w..', '.w...', 'w.w..'] : ['.www.', 'w...w', 'w.w.w', 'w...w', '.www.'], { w: 0xffffff });
  }
  return out(b);
}

// --- Obstáculos ---

export const PROP_SIZE = [44, 50] as const;
/** Altura de los pies de un obstáculo en su lienzo. */
export const PROP_FOOT = 45;
const FT = PROP_FOOT;
type Paint = (b: Board, c: number) => void;
/** Muñeco de entreno: un poste con saco de paja y una diana. */
const dummy: Paint = (b, c) => {
  const x = 22;
  b.oval(x + 1, FT, 11, 3, SHADE, 0.4);
  b.rect(x - 2, FT - 36, 5, 37, K);
  b.rect(x - 1, FT - 35, 3, 35, 0x8a5a34);
  b.rect(x - 1, FT - 35, 1, 35, 0xb8824e);
  b.rect(x - 14, FT - 26, 29, 5, K);
  b.rect(x - 13, FT - 25, 27, 3, 0x9a683c);
  b.rect(x - 13, FT - 25, 27, 1, 0xc89458);
  const straw = [0x8a6428, 0xc89a48, 0xe8c878];
  for (const [oy, rx, ry] of [[-17, 8, 9], [-34, 6, 5.5]]) for (let j = -ry; j <= ry; j++) for (let i = -rx; i <= rx; i++) {
    const d = Math.hypot((i + 0.5) / rx, (j + 0.5) / ry);
    if (d > 1) continue;
    const s = b.speck(x + i, Math.floor(j / 2), 3);
    b.set(x + i, FT + oy + j, d > 0.86 ? K : straw[i > rx * 0.4 ? 0 : s > 0.7 ? 2 : s < 0.2 ? 0 : 1]);
  }
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) b.set(x + s * 15 + (s > 0 ? -1 : 0), FT - 27 + i * 2, straw[1 + (i % 2)]);
  b.rect(x - 7, FT - 27, 15, 2, darkOf(c));
  b.rect(x - 7, FT - 27, 15, 1, c);
  for (const [r, col] of [[5, K], [4.2, 0xffffff], [3, 0xe04a3a], [1.6, 0xffffff]] as const) b.oval(x + 0.5, FT - 16, r, r, col);
  b.rect(x - 3, FT - 35, 2, 1, K);
  b.rect(x + 2, FT - 35, 2, 1, K);
  b.rect(x - 1, FT - 32, 3, 1, K);
};
/** Lápida con musgo y una vela. */
const grave: Paint = (b) => {
  const x = 20;
  b.oval(x + 3, FT, 15, 3.4, SHADE, 0.45);
  const S = [0x4a4660, 0x6c6886, 0x8e8aa8, 0xb4b0cc];
  for (let y = 0; y < 34; y++) for (let i = -10; i <= 10; i++) {
    const lid = 10 - Math.sqrt(Math.max(0, 110 - i * i));
    if (y < lid) continue;
    const edge = y < lid + 1.1 || Math.abs(i) === 10;
    b.set(x + i, FT - 34 + y, edge ? K : S[b.step(2.2 - i * 0.12 - y * 0.02 + (b.speck(i + 40, y, 2) - 0.5), i + 40, y, 3, 0.4)]);
    if (i === 10) for (let q = 1; q < 4; q++) b.set(x + i + q, FT - 34 + y + 1, q === 3 ? K : S[0]);
  }
  b.stamp(x - 4, FT - 27, ['..dddd...', '.d....d..', '.d.dd.d..', '.d....d..', '..dddd...', '.........', '.ddddddd.', '.........', '..ddddd..'], { d: 0x3a3650 });
  for (const [i, j] of [[-9, -5], [-8, -7], [-7, -3], [-9, -10], [6, -3], [8, -5], [-5, -2]]) b.stamp(x + i, FT + j, ['.gh', 'gg.', '.g.'], { g: 0x4a7a44, h: 0x84b85c });
  b.rect(x + 15, FT - 9, 4, 9, K);
  b.rect(x + 16, FT - 8, 2, 8, 0xf4ecd8);
  b.stamp(x + 15, FT - 14, ['.c..', '.cc.', 'cWc.', '.c..'], { c: 0x9a8aff, W: 0xffffff });
  b.oval(x + 17, FT - 11, 8, 8, 0x9a8aff, 0.16);
};
/** Termitero agujereado. */
const mound: Paint = (b, c) => {
  boulder(b, 22, FT - 9, 13, 11, mixColor(c, 0x3a2412, 0.35), mixColor(c, 0xfff0c0, 0.12), 21);
  boulder(b, 19, FT - 21, 8, 13, mixColor(c, 0x3a2412, 0.3), mixColor(c, 0xfff0c0, 0.16), 8, undefined, false);
  for (const [x, y, r] of [[17, -24, 2.4], [22, -15, 2.8], [29, -7, 2.2], [14, -9, 2]]) {
    b.oval(x, FT + y, r + 0.8, r + 0.6, mixColor(c, 0xfff4d0, 0.45));
    b.oval(x, FT + y + 0.4, r, r, 0x1c1020);
  }
};
/** Los mismos hongos de la arena, con otro sombrero. */
const caps = (to: (r: number, g: number, bl: number) => number): Paint => (b) => {
  const p = relicPixels('raices', 1);
  p.px.forEach((c, i) => {
    const [r, g, bl] = [(c >> 16) & 255, (c >> 8) & 255, c & 255];
    b.px[i] = r > g + 50 && r > bl + 50 && c >>> 24 === 0 ? to(r, g, bl) : c;
  });
};
const rgb = (r: number, g: number, bl: number) => (Math.min(255, r) << 16) | (Math.min(255, g) << 8) | Math.min(255, bl);
const crate: Paint = (b, c) => {
  const box = (x: number, y: number, s: number) => {
    const S = ramp(mixColor(c, 0x8894b0, 0.5));
    b.rect(x, y, s, s, K);
    for (let j = 1; j < s - 1; j++) for (let i = 1; i < s - 1; i++) {
      const rim = i < 3 || j < 3 || i > s - 4 || j > s - 4;
      const x1 = Math.abs(i - j) < 1.5 || Math.abs(i + j - s + 1) < 1.5;
      b.set(x + i, y + j, rim ? S[i === 1 || j === 1 ? 4 : i === s - 2 || j === s - 2 ? 1 : 3] : x1 ? S[3] : S[(i + j) % 6 === 0 ? 0 : 1]);
    }
    for (const [i, j] of [[2, 2], [s - 3, 2], [2, s - 3], [s - 3, s - 3]]) b.set(x + i, y + j, 0xffffff);
  };
  b.oval(23, FT, 17, 3.4, SHADE, 0.45);
  box(6, FT - 19, 19);
  box(24, FT - 14, 14);
  box(11, FT - 34, 16);
};
const relic = (theme: FallTheme, kind: number): Paint => (b) => relicPixels(theme, kind).px.forEach((c, i) => (b.px[i] = c));
const PROPS: Readonly<Record<string, readonly Paint[]>> = {
  normal: [dummy], fire: [relic('lava', 1), relic('lava', 0)], water: [relic('mar', 1), relic('mar', 0)], electric: [relic('tormenta', 0), relic('tormenta', 1)],
  grass: [relic('raices', 0), relic('raices', 1)], ice: [relic('hielo', 0), relic('hielo', 1)], fighting: [dummy], poison: [caps((r, g, b) => rgb(r * 0.68, g * 0.8, b * 0.4 + r * 0.8))],
  ground: [mound], flying: [relic('cielo', 1), relic('cielo', 0)], psychic: [relic('psique', 1), relic('psique', 0)], bug: [relic('raices', 1), relic('raices', 0)],
  rock: [relic('ruinas', 1)], ghost: [grave], dragon: [relic('espacio', 0)], dark: [relic('distorsion', 1), relic('distorsion', 0)], steel: [crate, relic('tiempo', 1)],
  fairy: [caps((r, g, b) => rgb(r + 20, g * 0.7 + r * 0.42, b * 0.5 + r * 0.68)), relic('arcoiris', 0)],
};
export const hasThemeProp = (type: string): boolean => !!PROPS[type];
/** Obstáculo del tipo tema; `v` elige entre los que haya. */
export function propPixels(type: string, v: number): Painted {
  const b = new Board(...PROP_SIZE, true);
  const list = PROPS[type];
  list[v % list.length](b, typeColor(type));
  return out(b);
}

// --- Barreras y trampas ---

export const GATE_SIZE = [36, 38] as const;
/** Ruta sin abrir: rocas con runas que laten (`lit`). */
export function sealPixels(lit: boolean): Painted {
  const b = new Board(...GATE_SIZE, true);
  boulder(b, 24, 23, 10, 10, 0x4c5064, 0x868ca4, 12);
  boulder(b, 11, 25, 10, 9, 0x555a70, 0x9298b0, 31);
  const [a, c] = lit ? [0xf0e0ff, 0xb48aff] : [0x8a68c8, 0x5c409a];
  for (const [x, y, art] of [[8, 21, ['.a.', 'aca', '.a.', '.c.', '.a.']], [22, 18, ['a.a', '.c.', 'aca', '.c.', 'a.a']]] as const) {
    b.oval(x + 1.5, y + 2.5, 5, 5, 0xa07af4, lit ? 0.3 : 0.12);
    b.stamp(x, y, art, { a, c });
  }
  return out(b);
}
/** Barricada tuya: tablas en aspa, con un farolillo por cada oleada que le queda. */
export function barricadePixels(left: number): Painted {
  const b = new Board(...GATE_SIZE, true);
  const W = [0x4a2e1a, 0x7a5230, 0xa87848, 0xd4a468];
  b.oval(19, 34, 17, 3, SHADE, 0.4);
  const plank = (x0: number, y0: number, x1: number, y1: number, t: number) => {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
    for (let pass = 0; pass < 2; pass++) for (let i = 0; i <= n; i++) {
      const [x, y] = [x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n];
      for (let j = pass ? 0 : -1; j < (pass ? t : t + 1); j++) b.set(x, y + j, pass ? W[j === 0 ? 3 : j === t - 1 ? 1 : i % 9 === 4 ? 1 : 2] : K);
    }
  };
  for (const x of [4, 28]) {
    b.rect(x, 9, 5, 26, K);
    b.rect(x + 1, 10, 3, 24, W[1]);
    b.rect(x + 1, 10, 1, 24, W[2]);
    b.stamp(x, 6, ['..k..', '.kwk.', 'kwwdk', 'kwddk'], { k: K, w: W[3], d: W[1] });
  }
  plank(3, 15, 33, 26, 4);
  plank(3, 26, 33, 15, 4);
  for (const [x, y] of [[6, 17], [30, 17], [6, 28], [30, 28]]) b.set(x, y, 0xe8ecf8);
  b.rect(13, 17, 11, 9, K);
  b.rect(14, 18, 9, 7, 0xe04a3a);
  b.rect(14, 18, 9, 1, 0xff9080);
  b.rect(16, 21, 5, 1, 0xffffff);
  b.rect(16, 22, 5, 1, 0xffd0c8);
  for (let i = 0; i < left; i++) b.stamp(18 - left * 4 + i * 8, 1, ['.kkkk.', 'kyyyyk', 'kyWyok', 'kyyook', '.kkkk.'], { k: K, y: 0xffd34d, W: 0xffffff, o: 0xd8901c });
  return out(b);
}

export const TRAP_SIZE = [34, 28] as const;
export function trapPixels(kind: TrapKind, uses: number, blink: boolean): Painted {
  const b = new Board(...TRAP_SIZE, true);
  if (kind === 'mina') {
    b.oval(18, 18, 12, 5, SHADE, 0.4);
    // Disco de metal con púas, luz y franja de aviso
    for (let y = 0; y < 28; y++) for (let x = 0; x < 34; x++) {
      const [u, v] = [(x + 0.5 - 17) / 11, (y + 0.5 - 13) / 6.4];
      const d = u * u + v * v;
      const low = u * u + ((y + 0.5 - 16) / 6.4) ** 2;
      if (d > 1 && low <= 1) b.set(x, y, low > 0.86 ? K : (x + y) % 6 < 3 ? 0xe8b830 : 0x2a2834);
      if (d <= 1) b.set(x, y, d > 0.86 ? K : d > 0.66 ? (u + v < 0 ? 0xc8d0e0 : 0x5a6278) : d > 0.3 ? (u + v < -0.2 ? 0x98a2b8 : 0x747e96) : 0x3a4054);
    }
    for (const [x, y] of [[5, 12], [28, 12], [10, 6], [23, 6]]) b.stamp(x, y, ['.k.', 'kwk', 'kdk'], { k: K, w: 0xe8ecf8, d: 0x7a849c });
    b.oval(17, 12.5, 3.2, 2.4, blink ? 0xff4a3a : 0x7a2430);
    b.rect(15, 11, 2, 1, blink ? 0xffe0d8 : 0xc86a6a);
    if (blink) b.oval(17, 12, 8, 6, 0xff4a3a, 0.22);
    return out(b);
  }
  // Telaraña tendida de lado a lado
  const [cx, cy] = [17, 13];
  const T = Math.PI * 2;
  const ray = (k: number) => (k / 8) * T + 0.2;
  // Primero la sombra de los hilos, un píxel más abajo: si no, en la nieve no se vería
  for (const [down, thread, ring] of [[1, 0x3a3a5c, 0x3a3a5c], [0, 0xffffff, 0xdfe6f4]]) {
    for (let k = 0; k < 8; k++) for (let d = 0; d < 15; d++) b.set(cx + Math.cos(ray(k)) * d, cy + Math.sin(ray(k)) * d * 0.72 + down, thread);
    for (const r of [4, 8, 12]) for (let k = 0; k < 8; k++) for (let u = 0; u <= 1; u += 0.05) {
      const s = r * (1 - Math.sin(u * Math.PI) * 0.18);
      b.set(cx + (Math.cos(ray(k)) * (1 - u) + Math.cos(ray(k + 1)) * u) * s, cy + (Math.sin(ray(k)) * (1 - u) + Math.sin(ray(k + 1)) * u) * s * 0.72 + down, ring);
    }
  }
  for (let i = 0; i < uses; i++) b.stamp(Math.round(17 - uses * 2.5 + i * 5), 23, ['.kk.', 'kwwk', 'kwdk', '.kk.'], { k: K, w: 0xffffff, d: 0xb0bcd4 });
  return out(b);
}
