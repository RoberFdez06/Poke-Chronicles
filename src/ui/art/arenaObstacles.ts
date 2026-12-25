// Obstáculos propios de las arenas a las que se cae con el jefe: bloques con glifos, engranajes, columnas-reloj, obeliscos
// de cristal, la columna celeste, pilares sagrados, zarzas, flores doradas… Los temas que no salen aquí usan los de un
// bioma (ver `BIOME_OF`). Sin Phaser: se prueba con node --test.
import type { FallTheme } from '../../level/arenaPhase.ts';
import { type Board, clamp } from './board.ts';
import { bowl, drum, fire, ground, K, PILLAR_FOOT, type PillarDraw, PX, type Ramp, ROCK_FOOT, type RockDraw, round, shaft, stone, veins } from './obstacleParts.ts';
import { boulder, shards } from './outsideArt.ts';

/** De qué bioma se toma lo que un tema no tiene propio. «oceano» es el tema del mar (el bioma del mar es una playa). */
export const BIOME_OF: Readonly<Record<string, string>> = {
  lava: 'volcan', magma: 'volcan', inundada: 'mar', oceano: 'mar', hielo: 'nieve', raices: 'bosque', ruinas: 'cueva', tiempo: 'ciudad',
  espacio: 'cumbre', distorsion: 'torre', cielo: 'cumbre', creacion: 'cumbre', arcoiris: 'volcan', tormenta: 'cueva', psique: 'torre',
};

const SAND: Ramp = [0x4a3a28, 0x6e5a40, 0x927a58, 0xb49a72, 0xd4bc92, 0xf0dcb4];
const NAVY: Ramp = [0x141c34, 0x22304e, 0x34466c, 0x4c628c, 0x7088b0, 0xa4b8d8];
export const GOLD: Ramp = [0x6a4418, 0x966a28, 0xc8963c, 0xecc060, 0xffe49a, 0xffffff];

/** Sillar visto un poco desde arriba: tapa clara, cara con desconchones y, si se da, un dibujo grabado. */
function block(b: Board, x: number, y: number, w: number, h: number, t: Ramp, seed: number, glyph?: readonly string[]) {
  b.oval(x + w / 2 + 2, y + h, w * 0.62, 3, 0x05060e, 0.4);
  const lid = 7;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    // Esquinas comidas
    const cut = Math.min(i, w - 1 - i) + Math.min(j, h - 1 - j);
    if (cut < b.speck(i < w / 2 ? 0 : 1, j < h / 2 ? 0 : 1, seed) * 3.4) continue;
    const s = b.speck(x + i, y + j, seed + 1);
    const edge = i === 0 || i === w - 1 || j === 0 || j === h - 1 || cut < b.speck(i < w / 2 ? 0 : 1, j < h / 2 ? 0 : 1, seed) * 3.4 + 1;
    let v = j < lid ? (j < 2 ? 5 : 4) : j === lid ? 0.6 : i < 3 ? 3.6 : i > w - 5 ? 1.4 : 2.6 - ((j - lid) / h) * 0.9;
    v += s > 0.94 ? -1.3 : s < 0.05 ? 0.9 : 0;
    b.set(x + i, y + j, edge ? K : t[b.step(v, x + i, y + j, 5, 0.5)]);
  }
  if (!glyph) return;
  const [gx, gy] = [x + Math.floor((w - glyph[0].length) / 2), y + lid + Math.floor((h - lid - glyph.length) / 2)];
  b.stamp(gx + 1, gy + 1, glyph, { g: t[4] });
  b.stamp(gx, gy, glyph, { g: t[0] });
}

const EYE = ['...ggg...', '.gg...gg.', 'g..ggg..g', 'g..ggg..g', '.gg...gg.', '...ggg...'];
const SPIRAL = ['..ggggg..', '.g.....g.', 'g..ggg..g', 'g.g...g.g', 'g.g.gg..g', 'g..g...g.', '.g...gg..', '..ggg....'];

/** Engranaje de canto dentado visto de frente. */
export function gear(b: Board, cx: number, cy: number, r: number, t: Ramp, turn: number) {
  for (let y = Math.floor(-r - 4); y <= r + 4; y++) for (let x = Math.floor(-r - 4); x <= r + 4; x++) {
    const d = Math.hypot(x, y);
    const a = Math.atan2(y, x) + turn;
    const R = r + (Math.cos(a * 9) > 0.15 ? 3.4 : 0);
    if (d > R || d < r * 0.2) continue;
    const spoke = d > r * 0.42 && d < r * 0.72 && Math.cos(a * 4) < 0.35;
    if (spoke) continue;
    const lit = (-x - y) / (r * 1.4);
    const edge = d > R - 1.1 || d < r * 0.2 + 1.1 || (d > r * 0.42 - 1 && d < r * 0.72 + 1 && Math.cos(a * 4) < 0.62);
    b.set(cx + x, cy + y, edge ? K : t[clamp(Math.round(2.6 + lit * 1.8 + (d > r * 0.8 ? 0.6 : 0)), 0, 5)]);
  }
}

/** Esfera de reloj con sus agujas. */
function dial(b: Board, cx: number, cy: number, r: number, rim: Ramp, minute: number, hour: number) {
  for (let y = -r - 2; y <= r + 2; y++) for (let x = -r - 2; x <= r + 2; x++) {
    const d = Math.hypot(x, y);
    if (d > r + 1.6) continue;
    const a = Math.atan2(y, x);
    const mark = d > r - 3.4 && Math.abs(((a / Math.PI) * 6 + 12) % 1 - 0.5) > 0.36;
    b.set(cx + x, cy + y, d > r + 0.6 ? K : d > r - 1.2 ? rim[x + y < 0 ? 4 : 2] : mark ? 0x4a5878 : d > r - 2.2 ? 0xc8d4e4 : x + y < -r * 0.6 ? 0xffffff : 0xe8eef6);
  }
  const hand = (a: number, len: number, c: number) => {
    for (let k = 0; k <= len; k += 0.5) b.set(cx + Math.round(Math.sin(a) * k), cy - Math.round(Math.cos(a) * k), c);
  };
  hand(hour, r * 0.5, 0x202c48);
  hand(minute, r * 0.78, 0xc83c3c);
  b.set(cx, cy, rim[3]);
}

export const ARENA_ROCKS: Partial<Record<FallTheme, RockDraw>> = {
  ruinas: (b, k) => {
    if (k === 0) block(b, 6, ROCK_FOOT - 31, 32, 31, SAND, 3, EYE);
    else if (k === 1) [block(b, 9, ROCK_FOOT - 35, 24, 20, SAND, 5), block(b, 6, ROCK_FOOT - 20, 31, 20, SAND, 9, SPIRAL)];
    else {
      block(b, 18, ROCK_FOOT - 29, 21, 29, SAND, 11);
      // Tambor de columna caído
      b.oval(15, ROCK_FOOT - 1, 12, 3, 0x05060e, 0.4);
      for (let y = -9; y <= 9; y++) for (let x = -11; x <= 9; x++) {
        const face = Math.hypot(x + 3, y) <= 8.6;
        const body = Math.abs(y) <= 8.6 && x > -3 && x < 9 - (y * y) / 40;
        if (!face && !body) continue;
        const rim = face && Math.hypot(x + 3, y) > 7.4;
        b.set(14 + x, ROCK_FOOT - 10 + y, rim || (body && !face && (Math.abs(y) > 7.6 || x > 7)) ? K : face ? SAND[Math.hypot(x + 3, y) > 5.6 ? 3 : x + y < -4 ? 5 : 4] : SAND[clamp(Math.round(2.6 - y * 0.22 + (y % 4 === 0 ? -1 : 0)), 0, 5)]);
      }
    }
  },
  tiempo: (b, k, look) => {
    const blue = 0x6cc4f4;
    b.oval(24, ROCK_FOOT - 1, 18, 4, 0x05060e, 0.42);
    if (k === 0) {
      gear(b, 23, ROCK_FOOT - 17, 14, GOLD, 0.2);
      shards(b, 11, ROCK_FOOT - 1, [[-0.35, 13, 6, blue, 0], [0.3, 9, 5, 0xa8e4ff, 4]]);
    } else if (k === 1) {
      shards(b, 21, ROCK_FOOT - 1, [[-0.5, 18, 8, blue, -5], [0.55, 17, 8, 0x4c9cdc, 6], [0.02, 31, 11, 0xa8e4ff, 0], [-0.18, 13, 6, 0xd4f4ff, -4]]);
    } else {
      stone(b, 1, { ...look, colors: { ...look.colors, rock: 0x34466c, rockTop: 0x7088b0 } }, 41);
      gear(b, 30, ROCK_FOOT - 10, 8, GOLD, 0.6);
    }
  },
  distorsion: (b, k, look) => {
    stone(b, k, { ...look, colors: { ...look.colors, rock: 0x3c3450, rockTop: 0x6c6284 } }, 71);
    const glow: Ramp = [0x4a1c84, 0x8a3cd8, 0xc07aff, 0xf4e4ff];
    veins(b, [[[[16, 19], [19, 24], [15, 29], [20, 34], [17, 39]], [[19, 24], [26, 26], [29, 31]]], [[[13, 20], [17, 26], [14, 32], [18, 38]], [[17, 26], [23, 29]]], [[[25, 18], [29, 23], [25, 29], [28, 36]], [[29, 23], [34, 27]], [[9, 37], [13, 40]]]][k] as [number, number][][], glow);
    // Trozos que se quedan flotando encima
    for (const [x, y, r] of [[[9, 9, 3], [33, 12, 2.4]], [[8, 12, 2.6], [33, 21, 2.2]], [[11, 21, 3], [38, 9, 2]]][k]) boulder(b, x, y, r, r, 0x4a4060, 0x8478a0, k * 9 + x, undefined, false);
  },
  tormenta: (b, k, look) => {
    stone(b, k, { ...look, colors: { ...look.colors, rock: 0x3c4654, rockTop: 0x76849a } }, 53);
    const volt = [0xffe450, 0xfff8b0];
    if (k === 0) shards(b, 13, ROCK_FOOT - 1, [[-0.45, 11, 5, volt[0], -1], [0.2, 14, 6, volt[1], 3]]);
    else if (k === 1) shards(b, 27, ROCK_FOOT - 2, [[0.4, 12, 6, volt[0], 2], [-0.15, 15, 6, volt[1], -2]]);
    else shards(b, 35, ROCK_FOOT - 1, [[0.5, 10, 5, volt[0], 0], [-0.1, 12, 5, volt[1], -3]]);
  },
};

const GEM = ['....kk....', '...kWpk...', '..kWWppk..', '.kWWppPPk.', 'kWWpppPPPk', 'kWpppPPPDk', '.kppPPPDk.', '.kpPPPDDk.', '..kPPDDk..', '..kPPDDk..', '...kDDk...', '...kDDk...', '....kk....'];

/** Columna de templo con remates de otro color y algo encima. */
const temple = (b: Board, t: Ramp, g: Ramp, seed: number) => {
  ground(b);
  shaft(b, 31, 62, 10, 11, t, seed, 7);
  drum(b, 20, 16, 6, g);
  drum(b, 25, 13, 7, t);
  drum(b, 59, 13, 5, g);
  drum(b, 63, 17, 10, t);
};

export const ARENA_PILLARS: Partial<Record<FallTheme, PillarDraw>> = {
  // Columna de arenisca partida, con una banda de glifos
  ruinas: (b) => {
    ground(b);
    shaft(b, 12, 62, 11, 12, SAND, 15, 7, (x) => Math.round(3 + (11 - x) * 0.42 + (Math.abs(x + 2) < 3 ? 2 : 0) + Math.sin(x * 0.9) * 0.9));
    for (let y = 38; y < 48; y++) for (let x = -11; x < 11; x++) if (b.has(PX + x, y)) b.set(PX + x, y, y === 38 || y === 47 ? SAND[0] : SAND[clamp(Math.round(round((x + 0.5) / 11.6) + 0.6), 0, 5)]);
    b.stamp(PX - 7, 40, ['.ggg...g.g...', 'g...g..ggg..g', 'g.g.g.g...g.g', 'g...g..ggg..g', '.ggg...g.g...'], { g: SAND[0] });
    drum(b, 58, 14, 7, SAND);
    drum(b, 64, 17, 9, SAND);
    // Arena amontonada a los pies
    for (let x = -18; x < 19; x++) {
      const h = Math.round(4 * Math.sqrt(Math.max(0, 1 - (x / 19) ** 2)) + Math.sin(x * 0.6) * 0.8);
      for (let k = 0; k < h; k++) b.set(PX + x, PILLAR_FOOT - k, k === h - 1 ? 0xf0dcb4 : 0xd4bc92);
    }
  },
  // Torre del reloj
  tiempo: (b, f) => {
    ground(b);
    shaft(b, 34, 62, 10, 11, NAVY, 21, 0);
    for (const y of [38, 46, 54]) for (let x = -8; x < 9; x += 8) b.stamp(PX + x - 2, y, ['.gg.', 'g..g', '.gg.'], { g: x > 2 ? GOLD[1] : GOLD[3] });
    drum(b, 58, 14, 6, GOLD);
    drum(b, 63, 17, 10, NAVY);
    drum(b, 30, 13, 5, GOLD);
    b.stamp(PX - 6, 3, ['.....kk.....', '....kGGk....', '...kGWgGk...', '..kGWggGGk..', '.kGWggggGGk.', 'kkkkkkkkkkkk'], { k: K, G: GOLD[2], g: GOLD[3], W: GOLD[4] });
    dial(b, PX, 20, 12, GOLD, (f / 4) * Math.PI * 2, 1.05);
  },
  // Obelisco de cristal con un anillo que gira
  espacio: (b, f) => {
    ground(b, 18);
    b.oval(PX, 40, 16, 34, 0xd070ff, 0.12);
    shards(b, PX, PILLAR_FOOT - 1, [[-0.42, 27, 11, 0x7c4cd8, -7], [0.45, 24, 11, 0x5c3cb8, 8], [0, 62, 16, 0xc890ff, 0], [-0.16, 30, 9, 0xffa8f0, -5], [0.24, 19, 8, 0xe8c8ff, 6]]);
    for (let k = 0; k < 40; k++) {
      const a = (k / 40) * Math.PI * 2 + f * 0.4;
      const [x, y] = [Math.cos(a) * 17, Math.sin(a) * 5];
      if (y < -1 && Math.abs(x) < 8) continue;
      b.rect(PX + x, 34 + y, 1, 2, k % 10 < 2 ? 0xffffff : y > 0 ? 0xffd0f8 : 0xa868d8);
    }
  },
  // La columna celeste: ladrillo verde con aros de oro, saliendo de una nube
  cielo: (b, f) => {
    const t: Ramp = [0x1e4a40, 0x2e6e5a, 0x489a78, 0x6cc498, 0xa4e8bc, 0xe0fcd8];
    for (let y = 10; y < 66; y++) for (let x = -12; x < 12; x++) {
      const u = (x + 0.5) / 12;
      const row = Math.floor(y / 5);
      const joint = y % 5 === 0 || ((x + 40 + (row % 2) * 4) % 8 === 0 && Math.abs(u) < 0.9);
      const v = round(u) + (joint ? -1.6 : y % 5 === 1 ? 0.6 : 0) + (b.speck(x + 20, y, 6) > 0.95 ? -1 : 0);
      b.set(PX + x, y, x === -12 || x === 11 || y === 10 ? K : t[clamp(Math.round(v), 0, 5)]);
    }
    for (const y of [9, 32]) drum(b, y, 14, 6, GOLD);
    b.stamp(PX - 3, 40, ['..gg..', '.gwwg.', 'gwggwg', 'gwggwg', '.gwwg.', '..gg..'], { g: 0x2e6e5a, w: 0xd8ffc0 });
    // Banderola que ondea
    b.rect(PX - 1, 0, 2, 10, 0x8a6a34);
    for (let k = 0; k < 13; k++) {
      const y = 1 + Math.round(Math.sin(k * 0.6 - f * 1.57) * 1.2);
      b.rect(PX + 1 + k, y, 1, 6 - Math.floor(k / 3), k % 4 < 2 ? 0xf4685c : 0xffb0a0);
    }
    for (const [x, r] of [[-15, 6], [-6, 8], [5, 8.6], [15, 6]]) b.oval(PX + x, PILLAR_FOOT - 3, r, r * 0.72, 0xa8ccf0);
    for (const [x, r] of [[-15, 5], [-6, 7], [5, 7.6], [15, 5]]) b.oval(PX + x, PILLAR_FOOT - 4, r, r * 0.72, 0xe8f3fd);
    for (const [x, r] of [[-7, 4.6], [4, 5]]) b.oval(PX + x, PILLAR_FOOT - 6, r, r * 0.6, 0xffffff);
  },
  // Mármol y oro, con una gema que flota
  creacion: (b, f) => {
    temple(b, [0x8a7c68, 0xb0a28a, 0xd0c4ae, 0xe8dfce, 0xf8f3ea, 0xffffff], GOLD, 5);
    const y = 19 - [0, 1, 2, 1][f % 4];
    b.oval(PX, y - 6, 12, 11, 0xffe49a, 0.2);
    b.stamp(PX - 5, y - 15, GEM, { k: 0x7a5420, W: 0xffffff, p: 0xfff4c8, P: 0xffd870, D: 0xd89c3c });
  },
  // Pilar rojo de la torre sagrada, con su fuego
  arcoiris: (b, f) => {
    const t: Ramp = [0x5a1418, 0x841e20, 0xb03028, 0xd84c38, 0xf47c58, 0xffc09a];
    ground(b);
    shaft(b, 30, 62, 11, 11, t, 17, 0);
    drum(b, 40, 12, 4, GOLD);
    drum(b, 52, 12, 4, GOLD);
    drum(b, 64, 17, 9, [0x4a3a3c, 0x6e5a58, 0x94807a, 0xb8a49a, 0xdccabc, 0xf4e8dc]);
    // Tejadillo de puntas levantadas
    for (let j = 0; j < 8; j++) {
      const w = 12 + j;
      for (let x = -w; x < w; x++) {
        const lift = Math.abs(x) > w - 4 ? 4 - (w - Math.abs(x)) : 0;
        const y = 22 + j - Math.max(0, lift);
        b.set(PX + x, y, j === 0 || j === 7 || x === -w || x === w - 1 ? K : j === 6 ? GOLD[3] : ((x + 40) % 4 === 0 ? 0x1c5a54 : x < 0 ? 0x3c9a88 : 0x2a7a6c));
      }
    }
    bowl(b, 15, [0x6a4418, 0xc8963c, 0xffe49a]);
    fire(b, 17, f, [0xe04a28, 0xffa030, 0xffe880, 0xffffff]);
  },
  // Pilón psíquico: una esfera que flota entre anillos
  psique: (b, f) => {
    const t: Ramp = [0x2a1640, 0x482a68, 0x6c4494, 0x9668bc, 0xc496e0, 0xf0d4ff];
    ground(b);
    drum(b, 64, 17, 9, t);
    drum(b, 58, 13, 7, t);
    shaft(b, 42, 58, 7, 10, t, 19, 0);
    drum(b, 38, 11, 5, [0x6a2c78, 0x9a48a4, 0xc86ccc, 0xf09cec, 0xffd0ff, 0xffffff]);
    const y = 22 - [0, 1, 2, 1][f % 4];
    b.oval(PX, y, 17, 16, 0xff70d0, 0.12);
    b.oval(PX, y, 13, 12, 0xff70d0, 0.16);
    for (let j = -9; j <= 9; j++) for (let i = -9; i <= 9; i++) {
      const d = Math.hypot(i, j);
      if (d > 9) continue;
      const lit = Math.hypot(i + 3.4, j + 3.6);
      b.set(PX + i, y + j, d > 8 ? 0x5a1c68 : lit < 1.8 ? 0xffffff : [0xffd8f8, 0xffa8ec, 0xf078d4, 0xc850b4, 0x943a94][b.step(lit / 2.7, PX + i, y + j, 4, 0.7)]);
    }
    for (let k = 0; k < 44; k++) {
      const a = (k / 44) * Math.PI * 2 - f * 0.4;
      const [x, dy] = [Math.cos(a) * 15, Math.sin(a) * 4.4];
      if (dy < 0 && Math.abs(x) < 9) continue;
      b.set(PX + x, y + 2 + dy, k % 11 < 2 ? 0xffffff : 0xffb0f0);
      b.set(PX + x, y + 3 + dy, 0x943a94);
    }
  },
};
/** Pilar del reto final: piedra oscura y oro, con su pebetero (apagado en el fotograma -1). */
export const finalPillar = (b: Board, f: number) => {
  temple(b, [0x1c1a2c, 0x322e4a, 0x4c4668, 0x6c6488, 0x948cac, 0xc4bcd8], GOLD, 13);
  bowl(b, 14, [0x6a4418, 0xc8963c, 0xffe49a]);
  if (f >= 0) fire(b, 16, f, [0xe04a28, 0xffa030, 0xffe880, 0xffffff]);
};
/** Temas cuya columna se mueve. */
export const ARENA_MOVES: readonly FallTheme[] = ['tiempo', 'espacio', 'cielo', 'creacion', 'arcoiris', 'psique'];
