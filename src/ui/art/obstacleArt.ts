// Obstáculos de las salas pintados píxel a píxel: rocas, columnas y matas de hierba alta, con lo propio de cada bioma (los
// de las arenas de jefe están en arenaObstacles.ts). Un píxel son 1,25 unidades del mundo y una casilla mide 32 × 32.
// Todos se apoyan en el borde de abajo de su casilla y sobresalen por arriba, así que se ven de pie.
// Sin Phaser: se prueba con node --test.
import { mulberry32 } from '../../level/floorGen.ts';
import { ARENA_MOVES, ARENA_PILLARS, ARENA_ROCKS, BIOME_OF } from './arenaObstacles.ts';
import { Board, clamp, type Painted } from './board.ts';
import { barrel, bowl, CAP, CAP_S, concrete, CORAL, crate, drum, fire, ground, K, type ObstacleLook, PILLAR_FOOT, PILLAR_SIZE, type PillarDraw, PX, type Ramp, ROCK_FOOT, ROCK_SIZE, type Path, type RockDraw, round, RUNE, shaft, snowCap, SPROUT, STAR, stone, tombstone, veins, WEED } from './obstacleParts.ts';
import { boulder, shards } from './outsideArt.ts';
import { mixColor } from './tint.ts';

export { PILLAR_FOOT, PILLAR_SIZE, ROCK_FOOT, ROCK_SIZE };
export type { ObstacleLook };
/** Lo que le toca a un bioma o a un tema de arena: lo suyo o, si no tiene, lo del bioma que más se le parece. */
const pick = <V>(id: string, own: Record<string, V>, arena: Partial<Record<string, V>>): V => arena[id] ?? own[id] ?? own[BIOME_OF[id]] ?? own.bosque;
const out = (b: Board): Painted => ({ w: b.s, h: b.h, px: b.px });
export const ROCK_KINDS = 3;

const ROCKS: Record<string, RockDraw> = {
  bosque: (b, k, look) => {
    stone(b, k, look, 31, 0x5aa040);
    b.stamp([9, 31, 8][k], ROCK_FOOT - 4, SPROUT, { l: 0x9cd870, m: 0x56a048, d: 0x2f6a34 });
    b.stamp([31, 7, 33][k], ROCK_FOOT - 5, CAP_S, { l: 0xff8a6a, m: 0xd8443c, d: 0x8a2430, s: 0xf4e8cc, S: 0xbca888 });
    if (k !== 1) b.stamp([27, 0, 15][k], ROCK_FOOT - 3, ['.w.', 'wyw', '.w.'], { w: 0xffffff, y: 0xffd84a });
  },
  pantano: (b, k, look) => {
    stone(b, k, look, 47, 0x74843a);
    b.stamp([27, 27, 8][k], ROCK_FOOT - [8, 7, 7][k], CAP, { l: 0xf08a6a, m: 0xb84a3a, d: 0x702a2c, w: 0xffe0c8, s: 0xe8dcc0, S: 0xb0a080 });
    b.stamp([8, 8, 30][k], ROCK_FOOT - 4, CAP_S, { l: 0xd8b070, m: 0xa87c48, d: 0x6a4a30, s: 0xe8dcc0, S: 0xb0a080 });
  },
  cueva: (b, k, look) => {
    const c = [0x7ca8f0, 0xb08af4];
    if (k === 2) shards(b, 12, ROCK_FOOT - 13, [[0.28, 14, 6, c[0], 3], [-0.24, 15, 6, c[1], -2]]);
    stone(b, k, look, 63);
    if (k === 0) shards(b, 11, ROCK_FOOT - 2, [[-0.5, 9, 5, c[1], -1], [0.3, 8, 4, c[0], 3]]);
    else if (k === 1) shards(b, 26, ROCK_FOOT - 3, [[-0.25, 15, 6, c[0], 0], [0.45, 11, 5, c[1], 4], [-0.75, 8, 4, c[1], -3]]);
    else shards(b, 34, ROCK_FOOT - 2, [[0.5, 9, 5, c[0], 0], [-0.1, 11, 5, c[1], -3]]);
  },
  mar: (b, k, look) => {
    stone(b, k, look, 21, k === 1 ? 0x4a9a72 : undefined);
    const [pink, gold] = [{ l: 0xffc0d0, m: 0xf0709a, d: 0xa83c6a }, { l: 0xffd890, m: 0xf49a3c, d: 0xb05a20 }];
    b.stamp([27, 5, 5][k], ROCK_FOOT - 9, CORAL, k === 1 ? gold : pink);
    b.stamp([9, 27, 24][k], ROCK_FOOT - [12, 9, 11][k], STAR, k === 1 ? pink : gold);
    // Percebes
    for (const [x, y] of [[[14, 22], [18, 19], [21, 24]], [[16, 24], [21, 26], [13, 28]], [[24, 14], [28, 18], [22, 20]]][k]) b.stamp(x, y, ['.w.', 'wkw', 'sss'], { w: 0xf4f0e4, k: 0x3a4656, s: 0xb4b0a4 });
  },
  volcan: (b, k, look) => {
    b.oval(22, ROCK_FOOT - 2, 20, 5, 0xff5a1a, 0.16);
    stone(b, k, { ...look, colors: { ...look.colors, rock: 0x4c3a3c, rockTop: 0x7c6460 } }, 83);
    const cracks: Path[][] = [
      [[[17, 20], [20, 25], [18, 30], [22, 35], [21, 40]], [[20, 25], [26, 27], [29, 33]], [[18, 30], [12, 33]]],
      [[[14, 20], [18, 26], [16, 32], [19, 38]], [[18, 26], [24, 28]], [[30, 38], [34, 40]]],
      [[[25, 17], [28, 22], [25, 28], [29, 34], [27, 40]], [[28, 22], [33, 26]], [[25, 28], [19, 31]], [[9, 37], [12, 40]]],
    ];
    veins(b, cracks[k]);
  },
  torre: (b, k) => {
    const t = [0x2c2644, 0x474062, 0x6a6288, 0x8c84ac, 0xb8b0d4];
    if (k === 2) {
      // Obelisco partido y su trozo caído
      tombstone(b, 28, ROCK_FOOT, 18, 34, t, 3);
      boulder(b, 12, ROCK_FOOT - 7, 9, 9, t[2], t[3], 91);
    } else tombstone(b, k ? 24 : 22, ROCK_FOOT, k ? 24 : 28, k ? 34 : 32, t, k ? -2 : 1);
    b.stamp([19, 20, 26][k], ROCK_FOOT - [24, 26, 27][k], RUNE, { w: 0xe8d8ff, v: 0x9a70f0 });
    for (const x of [[4, 34], [7, 35], [35, 17]][k]) b.stamp(x, ROCK_FOOT - 5, WEED, { l: 0xb496e8, m: 0x8468b8, d: 0x4c3a80 });
  },
  ciudad: (b, k) => {
    if (k === 0) concrete(b, 5, ROCK_FOOT - 31, 34, 31);
    else if (k === 1) [crate(b, 6, ROCK_FOOT - 31, 30), crate(b, 22, ROCK_FOOT - 17, 17)];
    else [barrel(b, 20, ROCK_FOOT - 33, 20, 33, [0x7a2430, 0xb03c3c, 0xd85c4c, 0xf49878]), barrel(b, 5, ROCK_FOOT - 25, 18, 25, [0x1e4a6a, 0x2f6c92, 0x4c92b8, 0x90cce0])];
  },
  nieve: (b, k, look) => {
    b.oval(25, ROCK_FOOT - 1, 18, 4, 0x6c8cb8, 0.45);
    stone(b, k, { ...look, colors: { ...look.colors, rock: 0x74859a, rockTop: 0xa8b8ca } }, 101, undefined, false);
    snowCap(b, 8, 5 + k);
    b.oval(21, ROCK_FOOT - 1, 18, 2.6, 0xffffff);
    b.oval(20, ROCK_FOOT, 16, 1.6, 0xd6e4f4);
  },
  cumbre: (b, k, look) => {
    const c = [0xffb4e0, 0xc8a0ff];
    stone(b, k, look, 117);
    snowCap(b, 3, 9 + k, 27);
    if (k === 2) shards(b, 12, ROCK_FOOT - 2, [[-0.35, 13, 6, c[0], 0], [0.3, 10, 5, c[1], 4], [-0.8, 7, 4, c[1], -3]]);
    else shards(b, [32, 9][k], ROCK_FOOT - 2, [[k ? -0.4 : 0.4, 12, 5, c[0], 0], [k ? 0.3 : -0.2, 9, 5, c[1], k ? 4 : -4]]);
  },
};

export function rockPixels(look: ObstacleLook, kind: number): Painted {
  const b = new Board(...ROCK_SIZE, true);
  pick(look.id, ROCKS, ARENA_ROCKS)(b, kind % ROCK_KINDS, look);
  return out(b);
}

// --- Columnas ---

export const PILLAR_FRAMES = 4;
const MOVES: readonly string[] = ['volcan', 'torre', 'ciudad', 'cumbre'];
/** ¿Se mueve la columna de ese bioma o tema? (llama, luz, reloj o cristal que flota) */
export const pillarMoves = (id: string) => (id in ARENA_PILLARS ? (ARENA_MOVES as readonly string[]).includes(id) : MOVES.includes(PILLARS[id] ? id : BIOME_OF[id]));
const IVY = ['.ll.', 'lmmd', 'mmdd', '.dd.'];

const PILLARS: Record<string, PillarDraw> = {
  // Ruina de piedra, partida por arriba, con hiedra enroscada
  bosque: (b) => {
    const t = [0x3c4440, 0x59645a, 0x7c8874, 0xa2ab90, 0xc8ccb0, 0xe6e6cc];
    ground(b);
    shaft(b, 13, 62, 11, 12, t, 5, 7, (x) => Math.round(4 + Math.sin(x * 0.55 + 0.8) * 2.4 + (x > 2 ? (x - 2) * 1.2 : 0)));
    drum(b, 58, 14, 7, t);
    drum(b, 64, 17, 9, t);
    b.stamp(PX + 9, PILLAR_FOOT - 7, ['.kkkkk.', 'kLLMMDk', 'kLMMDDk', 'kMMDDDk', 'kkkkkkk'], { k: K, L: t[4], M: t[2], D: t[1] });
    // Musgo en lo roto y hiedra que da vueltas
    for (let x = -10; x < 11; x++) for (let y = 12; y < 40; y++) if (b.has(PX + x, y)) {
      const h = 2 + Math.floor(b.speck(x, 1, 4) * 4);
      for (let k = 0; k < h; k++) b.set(PX + x, y + k, k === 0 ? 0x9cd870 : k === h - 1 ? 0x2f6a34 : 0x56a048);
      break;
    }
    for (let k = 0; k < 34; k++) {
      const a = k * 0.33;
      if (Math.cos(a) < -0.15) continue;
      const [x, y] = [PX + Math.round(Math.sin(a) * 11.5), 62 - Math.round(k * 1.2)];
      b.stamp(x - 2, y - 2, IVY, { l: 0x9cd870, m: 0x4c9c44, d: 0x2c6a38 });
    }
    b.stamp(PX - 9, 46, ['.p.', 'pyp', '.p.'], { p: 0xffb0d0, y: 0xffe080 });
    b.stamp(PX + 5, 30, ['.p.', 'pyp', '.p.'], { p: 0xffb0d0, y: 0xffe080 });
  },
  // Tronco seco, hueco y con hongos de repisa
  pantano: (b) => {
    const t = [0x2a2018, 0x443424, 0x624c32, 0x826844, 0xa48a5e, 0xc4ac7c];
    ground(b, 20);
    const lean = (y: number) => Math.round(Math.sin((y - 10) / 17) * 2);
    // Astillas de lo alto: un pico a cada lado y el centro hundido
    const jag = (x: number) => 9 + Math.abs(((x + 30) % 7) - 3) * 1.6 + (Math.abs(x + 1) < 5 ? 5 : 0) + (x > 4 ? 6 : 0);
    for (let y = 8; y < PILLAR_FOOT; y++) {
      const k = Math.max(0, (y - 56) / 17);
      const r = 10.5 + Math.sin(y / 9) + k * k * 8;
      const n = Math.round(r);
      const gone = (x: number, yy: number) => x < -n || x >= n || yy < jag(x);
      for (let x = -n; x < n; x++) {
        if (gone(x, y)) continue;
        const u = (x + 0.5) / r;
        const bark = b.speck((x + Math.round(Math.sin(y / 6) * 1.2)) >> 1, y >> 3, 8);
        const v = round(u) + (bark - 0.5) * 2.6 + (b.speck(x, y >> 1, 9) - 0.5) * 0.7;
        const edge = gone(x - 1, y) || gone(x + 1, y) || gone(x, y - 1);
        b.set(PX + x + lean(y), y, edge ? K : gone(x, y - 2) ? t[5] : t[clamp(Math.round(v), 0, 5)]);
      }
    }
    b.oval(PX - 1, 38, 5.4, 7.4, t[4]);
    b.oval(PX - 0.4, 38.5, 4.6, 6.6, 0x120c0a);
    b.stamp(PX - 3, 37, ['w..w', 'wk.w'], { w: 0xf4e88a, k: 0x3a2a10 });
    // Hongos de repisa
    for (const [x, y, art] of [[-17, 26, 0], [-16, 49, 1], [8, 23, 2], [7, 45, 3]] as const) {
      const rows = art % 2 ? ['..llll', '.lmmmm', 'lmmmmm', 'dddddd', '.ssss.'] : ['...lllll', '.llmmmmm', 'lmmmwmmm', 'mmmmmmmm', 'dddddddd', '.ssssss.'];
      b.stamp(PX + x, y, art > 1 ? rows.map((o) => [...o].reverse().join('')) : rows, { l: 0xffd098, m: 0xe08a48, w: 0xffe8c8, d: 0x9a4c28, s: 0x5a3018 });
    }
    // Musgo que cuelga de lo alto
    for (const [x, h] of [[-9, 9], [-7, 14], [-4, 7], [3, 9], [6, 13], [8, 8]]) {
      const y = Math.ceil(jag(x));
      for (let k = 0; k < h; k++) b.set(PX + x + lean(y) + (k > h - 3 ? 1 : 0), y + k, k === 0 ? 0xc4d070 : k > h - 3 ? 0x4c5e2c : 0x8a9c48);
    }
  },
  // Estalagmitas pegadas, con cristales en la base
  cueva: (b, _f, look) => {
    const { rock, rockTop } = look.colors;
    ground(b, 20);
    const t = [mixColor(rock, 0x0c1024, 0.55), mixColor(rock, 0x141832, 0.3), rock, rockTop, mixColor(rockTop, 0xfff4d8, 0.34), mixColor(rockTop, 0xfff8e8, 0.62)];
    const spire = (cx: number, foot: number, h: number, w: number, seed: number) => {
      // Cuánto sale cada lado a la altura k (0: punta), con mordiscos
      const edge = (y: number, s: number) => {
        const k = (y - (foot - h)) / h;
        return 1.4 + (w - 1.4) * k ** 0.72 + (b.speck(y >> 2, s, seed) - 0.5) * 2.4 * Math.min(1, k * 3) + (b.speck(y, s, seed + 1) - 0.5) * 0.8;
      };
      for (let y = foot - h; y < foot; y++) {
        const [l, r] = [Math.round(edge(y, 1)), Math.round(edge(y, 2))];
        const ridge = -0.12 + Math.sin(y / 8 + seed) * 0.16;
        for (let x = -l; x < r; x++) {
          const u = x < 0 ? (x + 0.5) / l : (x + 0.5) / r;
          // Dos caras: la de la izquierda a la luz, con surcos que bajan
          const groove = Math.sin(u * 9 + Math.sin(y / 9 + seed) * 0.9);
          const v = (u < ridge ? 3.7 - (ridge - u) * 0.9 : 2.1 - (u - ridge) * 1.5) + (Math.abs(u - ridge) * w < 1.1 ? 1.4 : 0) + (groove < -0.75 ? -1.1 : groove > 0.8 ? 0.5 : 0) - ((y + Math.round(x * 0.35) + seed * 3) % 13 === 0 && Math.abs(u) > 0.3 ? 1.2 : 0) + (b.speck(cx + x, y, seed) - 0.5) * 0.7;
          b.set(cx + x, y, x === -l || x === r - 1 || y === foot - h ? K : t[b.step(v, cx + x, y, 5, 0.6)]);
        }
      }
    };
    spire(PX + 1, PILLAR_FOOT - 3, 62, 11, 4);
    spire(PX - 9, PILLAR_FOOT - 1, 36, 8, 9);
    spire(PX + 11, PILLAR_FOOT, 27, 7, 14);
    shards(b, PX + 1, PILLAR_FOOT - 1, [[-0.4, 11, 5, 0x7ca8f0, -2], [0.15, 15, 6, 0xb08af4, 1], [0.7, 8, 4, 0x7ca8f0, 4]]);
  },
  // Columna de templo hundido, con corales y una red
  mar: (b) => {
    const t = [0x46627a, 0x6a8ca2, 0x94b4c4, 0xbcd4dc, 0xdcecec, 0xf8fcf8];
    ground(b);
    shaft(b, 16, 62, 10.5, 12, t, 7, 7);
    drum(b, 6, 17, 7, t);
    drum(b, 12, 13, 6, t);
    drum(b, 59, 14, 6, t);
    drum(b, 64, 17, 9, t);
    b.stamp(PX - 17, PILLAR_FOOT - 17, CORAL, { l: 0xffc0d0, m: 0xf0709a, d: 0xa83c6a });
    b.stamp(PX + 7, PILLAR_FOOT - 11, CORAL.map((r) => [...r].reverse().join('')), { l: 0xffd890, m: 0xf49a3c, d: 0xb05a20 });
    b.stamp(PX - 4, 32, STAR, { l: 0xffd890, m: 0xf49a3c, d: 0xb05a20 });
    // Algas que cuelgan del capitel
    for (const [x, h, p] of [[-13, 26, 0], [-10, 17, 1.6], [9, 22, 3], [12, 14, 4.4]]) for (let k = 0; k < h; k++) {
      const sx = PX + x + Math.round(Math.sin(k / 3.2 + p) * 1.4);
      b.rect(sx, 12 + k, 2, 1, 0x2c6a58);
      b.set(sx, 12 + k, k % 5 === 0 ? 0x9ce0b0 : 0x4c9a78);
    }
  },
  // Haz de basalto con vetas de lava y un pebetero
  volcan: (b, f) => {
    const t = [0x241a20, 0x3a2c32, 0x54424a, 0x746066, 0x98848a, 0xbcaaaa];
    ground(b);
    b.oval(PX, PILLAR_FOOT - 1, 17, 4, 0xff5a1a, 0.18);
    const prism = (x0: number, w: number, top: number, foot: number) => {
      for (let y = top; y < foot; y++) for (let i = 0; i < w; i++) {
        const u = i / w;
        const edge = i === 0 || i === w - 1 || y === top || y === foot - 1;
        let c = u < 0.3 ? t[3] : u < 0.68 ? t[2] : t[1];
        if (y < top + 4) c = u < 0.5 ? t[5] : t[4];
        else if (y === top + 4) c = t[1];
        else if (Math.abs(u - 0.3) < 0.5 / w) c = t[4];
        const s = b.speck(x0 + i, y, 5);
        if (s > 0.95) c = t[1];
        b.set(x0 + i, y, edge ? K : c);
      }
    };
    prism(12, 20, 21, 68);
    prism(6, 13, 40, PILLAR_FOOT - 2);
    prism(27, 12, 47, PILLAR_FOOT - 1);
    prism(17, 12, 56, PILLAR_FOOT);
    veins(b, [[[20, 30], [23, 37], [20, 43], [24, 50]], [[23, 37], [28, 39]], [[10, 50], [13, 56], [10, 63]], [[33, 55], [31, 61], [34, 66]], [[22, 63], [24, 68]]]);
    bowl(b, 15, [0x2e2a34, 0x4c4654, 0x827a8c]);
    fire(b, 17, f, [0xd83c18, 0xff8a28, 0xffd060, 0xffffff]);
  },
  // Pilar gótico con fuego fatuo
  torre: (b, f) => {
    const t = [0x261c40, 0x40325e, 0x5e4c84, 0x8270ac, 0xaa9ad0, 0xd4c8f0];
    ground(b);
    // Cuatro baquetones pegados
    for (const [dx, r] of [[-7, 5], [7, 5], [0, 7]]) for (let y = 25; y < 62; y++) for (let x = -r; x < r; x++) {
      const u = (x + 0.5) / r;
      const s = b.speck(PX + dx + x, y, 5);
      b.set(PX + dx + x, y, x === -r || x === r - 1 ? K : t[clamp(Math.round(round(u) + (s > 0.94 ? -1 : 0) - (dx > 0 ? 0.7 : 0)), 0, 5)]);
    }
    for (const y of [25, 41]) drum(b, y, 13, 5, t);
    drum(b, 58, 15, 7, t);
    drum(b, 64, 18, 9, t);
    bowl(b, 18, [0x3a2c18, 0x8a6430, 0xe0b45c]);
    b.stamp(PX - 3, 46, ['..ww..', '.wvvw.', 'wv..vw', '.wvvw.', '..ww..', '..ww..', '.wwww.'], { w: 0xe8d8ff, v: 0x9a70f0 });
    fire(b, 20, f, [0x5a34c8, 0x9a70f0, 0xd8b8ff, 0xffffff]);
  },
  // Pilar de hormigón con aros de acero y la luz de aviso
  ciudad: (b, f) => {
    const t = [0x3a4054, 0x596178, 0x7e879c, 0xa4acbe, 0xc8cedc, 0xeceff6];
    ground(b);
    shaft(b, 20, 66, 12, 12, t, 9, 0);
    for (let y = 48; y < 58; y++) for (let x = -11; x < 11; x++) {
      const on = ((x + y + 40) % 10) < 5;
      const u = (x + 0.5) / 12;
      b.set(PX + x, y, y === 48 || y === 57 ? K : on ? (u < -0.2 ? 0xffe070 : u < 0.5 ? 0xf0b830 : 0xb07c1c) : u < -0.2 ? 0x4a5064 : 0x282c3c);
    }
    drum(b, 30, 13, 5, [0x2c3244, 0x4a5268, 0x747e96, 0xa8b2c8, 0xdce4f2, 0xffffff]);
    drum(b, 14, 15, 8, t);
    drum(b, 64, 16, 9, t);
    // Cartel pegado
    b.rect(PX - 8, 36, 10, 11, 0xf2ead8);
    b.rect(PX - 8, 46, 10, 1, 0xb8ac94);
    b.stamp(PX - 6, 38, ['.rrrr.', 'rrrrrr', 'kkwwkk', 'wwwwww', '.wwww.'], { r: 0xe04840, k: 0x202434, w: 0xffffff });
    const lit = f % 4 < 2;
    b.oval(PX, 11, lit ? 11 : 0, lit ? 9 : 0, 0xff4a3a, 0.2);
    b.stamp(PX - 4, 6, ['..kkkk..', '.kWrrrk.', 'kWrrrrRk', 'krrrrrRk', 'krrrrRRk', 'krrrRRRk', 'kkkkkkkk', 'kssssddk', 'kkkkkkkk'], lit ? { k: K, W: 0xffffff, r: 0xff6a54, R: 0xe03a34, s: 0xa8b2c8, d: 0x596178 } : { k: K, W: 0xd89088, r: 0x9a3434, R: 0x702430, s: 0xa8b2c8, d: 0x596178 });
  },
  // Pilar de hielo con caras talladas y su caperuza de nieve
  nieve: (b) => {
    const t = [0x3c76ac, 0x5c9ccc, 0x84c0e4, 0xacdcf4, 0xd4f0fc, 0xffffff];
    b.oval(PX + 3, PILLAR_FOOT - 1, 19, 4, 0x6c8cb8, 0.45);
    const face = [-1, -0.62, -0.1, 0.46, 1];
    for (let y = 14; y < PILLAR_FOOT - 1; y++) {
      const r = 9.5 + ((y - 14) / 59) * 4.5 + (y > 62 ? (y - 62) * 0.35 : 0);
      const n = Math.round(r);
      for (let x = -n; x < n; x++) {
        const u = (x + 0.5) / r;
        const i = Math.max(0, face.findIndex((q, j) => u >= q && u < face[j + 1]));
        let v = [3.4, 4.3, 2.4, 1.1][i] + Math.sin(y * 0.08 + i * 2) * 0.7 + (b.speck(x >> 2, (y + x) >> 2, 6) - 0.5) * 0.9;
        // Vetas de luz en diagonal
        if ((((x * 2 + y) % 23) + 23) % 23 < 2) v += 1.4;
        b.set(PX + x, y, x === -n || x === n - 1 ? 0x2c5688 : i > 0 && Math.abs(u - face[i]) * r < 1 ? t[5] : t[b.step(v, x + 40, y, 5, 0.7)]);
      }
    }
    for (const [x, w, h] of [[-10, 4, 12], [-4, 4, 7], [3, 5, 13], [8, 4, 8]]) for (let j = 0; j < h; j++) {
      const q = Math.max(1, Math.round(w * (1 - j / h)));
      for (let i = 0; i < q; i++) b.set(PX + x + i, 15 + j, i === 0 ? 0xffffff : i < q - 1 ? 0xc4e8fa : 0x5c9ccc);
    }
    for (let x = -13; x < 13; x++) {
      const u = (x + 0.5) / 13;
      const [y0, y1] = [Math.round(14 - Math.sqrt(1 - u * u) * 9), 16 + Math.round(Math.sin(x * 1.1) * 1.4)];
      for (let y = y0; y <= y1; y++) b.set(PX + x, y, y === y0 || x === -13 || x === 12 ? 0x7898c4 : y === y1 ? 0x9cbce0 : u > 0.45 || y > y1 - 3 ? 0xd6e4f4 : 0xffffff);
    }
    b.oval(PX - 1, PILLAR_FOOT - 1, 19, 3, 0xffffff);
    b.oval(PX - 2, PILLAR_FOOT, 17, 1.8, 0xd6e4f4);
  },
  // Columna de mármol con capitel dorado y un cristal que flota encima
  cumbre: (b, f) => {
    const t = [0x6a5a94, 0x8c7cb4, 0xb2a4d2, 0xd4caea, 0xece6f8, 0xffffff];
    const g = [0x7a4c1c, 0xa8742c, 0xd8a440, 0xf6d070, 0xfff0b0, 0xffffff];
    ground(b);
    shaft(b, 31, 62, 10, 11, t, 3, 7);
    drum(b, 20, 16, 6, g);
    drum(b, 25, 13, 7, t);
    drum(b, 59, 13, 5, g);
    drum(b, 63, 17, 10, t);
    const y = 19 - [0, 1, 2, 1][f % 4];
    b.oval(PX, y - 6, 12, 11, 0xffb4e0, 0.14);
    b.oval(PX, y - 6, 8, 8, 0xffb4e0, 0.16);
    b.stamp(PX - 5, y - 15, ['....kk....', '...kWpk...', '..kWWppk..', '.kWWppPPk.', 'kWWpppPPPk', 'kWpppPPPDk', '.kppPPPDk.', '.kpPPPDDk.', '..kPPDDk..', '..kPPDDk..', '...kDDk...', '...kDDk...', '....kk....'], { k: 0x5a2a78, W: 0xffffff, p: 0xffc8ec, P: 0xf08cd0, D: 0xb05cb0 });
  },
};

export function pillarPixels(look: ObstacleLook, frame: number): Painted {
  const b = new Board(...PILLAR_SIZE, true);
  pick(look.id, PILLARS, ARENA_PILLARS)(b, frame, look);
  return out(b);
}

// --- Hierba alta ---

export const GRASS_KINDS = 3;
export const GRASS_FRAMES = 4;

interface Tuft { t: Ramp; edge: number; tips?: readonly (readonly [readonly string[], Record<string, number>])[]; snow?: true }
const BUD = ['.pp.', 'pPPp', 'pPPp', '.pp.'];
const DROP = ['.P.', 'pPp', 'ppp', '.p.'];
const CATTAIL = ['.b.', 'bBb', 'bBb', 'bBb', 'bbb', '.g.'];
const PLUME = ['..l.', '.lW.', '.WWl', 'lWW.', '.Wl.', '.l..'];
const GRASSES: Record<string, Tuft> = {
  bosque: { edge: 0x123a28, t: [0x1c5a34, 0x2c7c3c, 0x449c44, 0x6cc050, 0xa4e068, 0xd8f898], tips: [[BUD, { p: 0xf0709a, P: 0xffd0e0 }], [BUD, { p: 0xf4b83a, P: 0xfff0a0 }]] },
  pantano: { edge: 0x242a14, t: [0x38441e, 0x505e28, 0x6c7c34, 0x8e9c48, 0xb4be66, 0xd8dc94], tips: [[CATTAIL, { b: 0x6a4024, B: 0x9c6438, g: 0x8e9c48 }]] },
  cueva: { edge: 0x3a2c1a, t: [0x5c4a2c, 0x7c663c, 0x9c844e, 0xbca468, 0xd8c48a, 0xf0e4b8], tips: [[DROP, { p: 0x5aa8e8, P: 0xe0f8ff }]] },
  mar: { edge: 0x123c44, t: [0x1c5c5c, 0x2a7c74, 0x449c8c, 0x6cbca4, 0xa0dcc0, 0xd4f8e0], tips: [[BUD, { p: 0xf07a6a, P: 0xffd0b8 }]] },
  volcan: { edge: 0x2c1210, t: [0x48241c, 0x6c3824, 0x90502c, 0xb87038, 0xdc9850, 0xffc880], tips: [[DROP, { p: 0xff6a1a, P: 0xffe88a }]] },
  torre: { edge: 0x241a3c, t: [0x3a2c5c, 0x54427c, 0x725c9c, 0x9480bc, 0xb8a6dc, 0xdcd0f8], tips: [[DROP, { p: 0x9a70f0, P: 0xf4ecff }]] },
  ciudad: { edge: 0x243424, t: [0x34502c, 0x4a6c38, 0x688c4a, 0x8cac64, 0xb4cc88, 0xdce8b4], tips: [[BUD, { p: 0xf4d83a, P: 0xfff8b8 }], [BUD, { p: 0xd8dce8, P: 0xffffff }]] },
  nieve: { edge: 0x2c4a60, t: [0x446c7c, 0x608c98, 0x80acb4, 0xa8ccd0, 0xd0e8ea, 0xffffff], snow: true },
  // Arenas de jefe: zarzas con bayas y el prado dorado del salón del origen
  raices: { edge: 0x1c140e, t: [0x2e2016, 0x4a3422, 0x5a5a2a, 0x748436, 0x9cb04c, 0xd0dc88], tips: [[DROP, { p: 0xc83040, P: 0xff9a8a }]] },
  creacion: { edge: 0x6a4a1c, t: [0x8a6428, 0xb08838, 0xd0ac4c, 0xe8cc6c, 0xf8e8a0, 0xffffff], tips: [[BUD, { p: 0xffd0e4, P: 0xffffff }], [BUD, { p: 0xb8dcff, P: 0xffffff }]] },
  cumbre: { edge: 0x5a2c5c, t: [0x7c4478, 0xa06094, 0xc480b0, 0xe0a4c8, 0xf4c8e0, 0xffecf6], tips: [[PLUME, { l: 0xffd8ee, W: 0xffffff }]] },
};

/** Mata tupida que llena la casilla: tres filas de hojas, cada una con la base en sombra y la punta a la luz. */
/** De oscuro a claro, los tonos de la hierba alta de un bioma (para sus hojas al cortarla). */
export const grassTones = (look: ObstacleLook): readonly number[] => pick(look.id, GRASSES, {}).t;

export function grassPixels(look: ObstacleLook, kind: number, frame: number): Painted {
  const b = new Board(...ROCK_SIZE, true);
  const g = pick(look.id, GRASSES, {});
  const r = mulberry32(kind * 77 + 13);
  const tips: { x: number; y: number }[] = [];
  const blade = (x0: number, foot: number, h: number, lean: number, w: number, dim: number) => {
    const sway = Math.sin((frame / GRASS_FRAMES) * Math.PI * 2 + x0 * 0.16 + kind) * 1.5;
    for (let j = 0; j <= h; j++) {
      const t = j / h;
      const x = x0 + lean * t * t + sway * t * t;
      const half = w * (1 - t) ** 0.62;
      const [a, z] = [Math.round(x - half), Math.max(Math.round(x - half) + 1, Math.round(x + half))];
      for (let i = a; i < z; i++) {
        // El lado de la luz, más claro; pegado al suelo, en sombra
        const v = t * 4.4 - dim + (i === a ? 0.9 : i === z - 1 && z - a > 2 ? -0.8 : 0);
        b.set(i, foot - j, g.t[clamp(Math.round(v), 0, 5)]);
      }
      // Filo oscuro a la derecha: separa unas hojas de otras
      if (t < 0.86 && b.has(z, foot - j)) b.set(z, foot - j, g.t[0]);
    }
    tips.push({ x: Math.round(x0 + lean + sway), y: foot - h });
  };
  for (const [foot, n, h, dim] of [[ROCK_FOOT - 13, 8, 23, 1.2], [ROCK_FOOT - 6, 9, 20, 0.6], [ROCK_FOOT, 9, 17, 0]]) {
    const row = Array.from({ length: n }, (_, i) => ({ x: 7.5 + (i + 0.5) * (29 / n) + (r() - 0.5) * 2, h: h + (r() - 0.5) * 9, u: (i + 0.5) / n - 0.5, k: r() }));
    row.sort((p, q) => p.k - q.k).forEach((o) => blade(o.x, foot - Math.round(o.k * 2), Math.round(o.h - Math.abs(o.u) * 7), o.u * 13 + (o.k - 0.5) * 5, 2.1, dim));
  }
  // Briznas cortas delante, para que el pie no quede recto
  const tall = tips.length;
  for (let i = 0; i < 9; i++) blade(7 + i * 3.8 + r() * 2, ROCK_FOOT + Math.round(r() * 1.6), 5 + Math.floor(r() * 5), (i - 4) * 1.1, 1.4, -0.6);
  tips.length = tall;
  b.outline(g.edge);
  if (g.snow) for (const { x, y } of tips) b.stamp(x - 2, y - 1, ['.WW.', 'WWWs', 'sWWs', '.ss.'], { W: 0xffffff, s: 0xb8d4ec });
  g.tips?.forEach(([art, pal], k) => tips.filter((_, i) => (i * 7 + kind * 3 + k * 4) % 9 === 0).forEach(({ x, y }) => b.stamp(x - 2, y - Math.floor(art.length / 2), art, pal)));
  // Sombra en el suelo, por detrás de todo
  const shadow = new Board(...ROCK_SIZE, true);
  shadow.oval(24, ROCK_FOOT - 1, 18, 4, 0x05060e, 0.34);
  b.px.forEach((c, i) => c >>> 24 < 128 && (shadow.px[i] = c));
  return out(shadow);
}
