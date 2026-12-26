// Adornos de las paredes de cada bioma y su luz, pintados píxel a píxel: enredaderas, antorchas, faroles, estalactitas,
// carámbanos, estandartes, telarañas, redes… Un píxel son 1,25 unidades del mundo, como en las baldosas. La cara de la
// pared de arriba mide 22 píxeles y su canto, 10. Sin Phaser: se prueba con node --test.
import { mulberry32 } from '../../level/floorGen.ts';
import { Board, clamp, CLEAR, type Painted, veil } from './board.ts';
import { shards } from './outsideArt.ts';
import { mixColor } from './tint.ts';

type Ramp = readonly number[];
const K = 0x151b28;

export type WallProp = 'vine' | 'moss' | 'torch' | 'lamp' | 'stalactite' | 'vein' | 'banner' | 'web' | 'pipe' | 'icicles' | 'snowcap' | 'kelp' | 'net' | 'crystal' | 'ice' | 'shroom' | 'shell';
const SIZE: Record<WallProp, readonly [number, number]> = {
  vine: [18, 34], moss: [18, 34], torch: [12, 13], lamp: [12, 18], stalactite: [14, 26], vein: [16, 24], banner: [18, 28], web: [28, 26], pipe: [704, 11], icicles: [26, 20], snowcap: [672, 9],
  kelp: [12, 26], net: [44, 24], crystal: [30, 28], ice: [30, 28], shroom: [18, 13], shell: [14, 10],
};

/** Rama que cuelga: tallo que serpentea, hojas a los dos lados y a veces una flor en la punta. */
function vine(b: Board, seed: number, [d, m, l]: Ramp, bloom?: Ramp) {
  const r = mulberry32(seed);
  const len = 18 + Math.floor(r() * 13);
  const p = r() * 6;
  const x = (y: number) => Math.round(b.s / 2 - 1 + Math.sin(y / 5 + p) * 2.4);
  for (let y = 0; y < len; y++) {
    b.rect(x(y), y, 2, 1, d);
    b.set(x(y), y, m);
  }
  for (let y = 2, side = r() < 0.5; y < len - 1; y += 3 + Math.floor(r() * 2), side = !side) {
    const big = y < len * 0.7;
    const art = big ? ['.lmm.', 'lmmmd', 'mmmdd', '.mdd.', '..d..'] : ['.lm.', 'lmmd', '.md.'];
    const w = art[0].length;
    b.stamp(side ? x(y) + 2 : x(y) - w, y - 1, side ? art : art.map((row) => [...row].reverse().join('')), side ? { d, m, l } : { d: m, m: mixColor(m, l, 0.3), l });
  }
  if (bloom && r() < 0.75) b.stamp(x(len) - 2, len - 3, ['.pP.', 'pPPp', 'PyyP', 'pPPp', '.pp.'], { p: bloom[0], P: bloom[1], y: bloom[2] });
}

const TORCH = ['..kkkkkkkk..', '.kiIIIIIIik.', '.kkiiiiiikk.', '..kkkkkkkk..', '...kwWwdk...', '...kwWwdk...', '..kkkkkkkk..', '..kiIIIiik..', '..kkkkkkkk..', '...kwwddk...', '...kwwddk...', '....kddk....', '.....kk.....'];
const LAMP = ['.....kk.....', '....kiik....', '...kiIIik...', '..kiIIIIik..', '.kkkkkkkkkk.', '..kyYYYYyk..', '..kyYWWYyk..', '..kYWWWWYk..', '..kYWWWWYk..', '..kyYWWYyk..', '..kyYYYYyk..', '.kkkkkkkkkk.', '..kiIIIIik..', '...kiiiik...', '....kkkk....', '.....ii.....', '.....ii.....', '.....kk.....'];

/** Carámbano o estalactita: un cono con la luz a la izquierda. */
function spike(b: Board, x: number, y: number, w: number, h: number, [d, m, l, hi]: Ramp, edge: number) {
  for (let j = 0; j < h; j++) {
    const half = Math.max(0.5, (w / 2) * (1 - (j / h) ** 1.2) + Math.sin(j * 0.9 + x) * 0.3);
    const x0 = Math.round(x - half);
    const n = Math.max(1, Math.round(half * 2));
    b.set(x0 - 1, y + j, edge);
    b.set(x0 + n, y + j, edge);
    for (let k = 0; k < n; k++) b.set(x0 + k, y + j, k === 0 ? hi : k < n * 0.4 ? l : k < n * 0.72 ? m : d);
  }
  b.set(x, y + h, edge);
}

function banner(b: Board) {
  const [D, M, L, G, GD] = [0x3c1450, 0x5c2478, 0x7e3ea0, 0xe0b450, 0x9a6c2c];
  b.rect(1, 0, 16, 3, K);
  b.rect(2, 1, 14, 1, GD);
  b.set(1, 1, G);
  b.set(16, 1, G);
  for (let x = 3; x < 15; x++) {
    const len = 19 + [0, 2, 4, 1, 3, 5, 5, 3, 2, 4, 1, 0][x - 3];
    for (let y = 3; y < 3 + len; y++) b.set(x, y, x === 3 || x === 14 ? GD : y > 1 + len ? D : x < 6 ? L : x > 11 ? D : M);
    b.set(x, 3 + len, K);
  }
  b.rect(2, 3, 1, 18, K);
  b.rect(15, 3, 1, 18, K);
  // Ojo de fantasma
  b.stamp(5, 8, ['..GGGG..', '.GkkkkG.', 'GkWkkWkG', 'GkkkkkkG', '.GkkkkG.', '..GkkG..', '...GG...'], { G, k: 0x24083a, W: 0xffffff });
}

/** Telaraña de esquina: arriba a la izquierda. */
function web(b: Board) {
  const c = 0xe8e2f4;
  for (const a of [0.04, 0.42, 0.79, 1.15, 1.53]) for (let d = 0; d < 26; d += 0.7) b.set(Math.cos(a) * d, Math.sin(a) * d, veil(c, 0.62));
  for (const R of [7, 12, 17, 23]) for (let a = 0.02; a < 1.55; a += 0.03) {
    // Cada hilo cuelga entre radio y radio
    const sag = 1 - 0.1 * Math.abs(Math.sin((a / 1.55) * Math.PI * 4));
    b.set(Math.cos(a) * R * sag, Math.sin(a) * R * sag, veil(c, R > 20 ? 0.3 : 0.5));
  }
}

function pipe(b: Board) {
  const t = [0x3c4254, 0x5c6478, 0x868ea4, 0xb8c0d0, 0xe4eaf2, 0xa0a8bc, 0x707890, 0x4a5164];
  for (let x = 0; x < b.s; x++) {
    b.set(x, 0, K);
    for (let y = 0; y < 8; y++) b.set(x, y + 1, t[y]);
    b.set(x, 9, K);
    b.set(x, 10, veil(0x0a0c14, 0.35));
  }
  for (let x = 24; x < b.s; x += 58) {
    b.rect(x, 0, 6, 10, K);
    for (let y = 0; y < 8; y++) b.rect(x + 1, y + 1, 4, 1, mixColor(t[y], 0xc87a3a, 0.4));
    b.set(x + 2, 3, 0xffe0b0);
  }
  // Una fuga oxidada
  for (const x of [178, 455]) for (let k = 0; k < 6; k++) b.rect(x + k * 2, 5 + (k % 3), 2, 2, 0x8a5236, 0.7);
}

function net(b: Board) {
  for (let y = 0; y < 20; y++) for (let x = 2; x < 42; x++) {
    const sag = Math.sin(((x - 2) / 40) * Math.PI) * 5;
    const v = y - sag;
    if (v < 0 || v > 13) continue;
    if ((((x + Math.round(v)) % 6) + 6) % 6 === 0 || (((x - Math.round(v)) % 6) + 6) % 6 === 0) b.set(x, y, v < 1 ? 0xe8d8ac : 0xc4b080);
  }
  for (let x = 1; x < 43; x++) b.rect(x, Math.round(Math.sin(((x - 1) / 42) * Math.PI) * 5), 1, 1, 0xf0e2b8);
  // Corchos y un flotador
  for (const x of [6, 14, 30, 38]) b.stamp(x - 1, Math.round(Math.sin(((x - 1) / 42) * Math.PI) * 5) - 1, ['kkk', 'kok', 'kOk', 'kkk'], { k: 0x5a3420, o: 0xf0a060, O: 0xc87040 });
  b.stamp(18, 9, ['..kkkk..', '.kwrrwk.', 'kwr..rwk', 'krr..rrk', 'krr..rrk', 'kwr..rwk', '.kwrrwk.', '..kkkk..'], { k: 0x5a2430, w: 0xffffff, r: 0xe85a4a });
}

/** Un adorno de pared. `n`: variante; `rock`: piedra del bioma, de la sombra a la luz. */
export function wallPropPixels(what: WallProp, n: number, rock: Ramp): Painted {
  const [w, h] = SIZE[what];
  const b = new Board(w, h);
  b.px.fill(CLEAR);
  const r = mulberry32(n * 97 + 13);
  const draw: Record<WallProp, () => void> = {
    vine: () => vine(b, n * 31, [0x2a6a38, 0x3f9444, 0x8ad05c], [[0xe8608c, 0xff9cba, 0xffe070], [0xe0a030, 0xffe078, 0xc86a20], [0x8c7ae0, 0xc4b4ff, 0xffe070]][n % 3]),
    moss: () => vine(b, n * 31 + 7, [0x46582c, 0x627a3a, 0x98a856]),
    torch: () => b.stamp(0, 0, TORCH, { k: K, i: 0x555f74, I: 0x8c98ae, w: 0x8a5a36, W: 0xb47c4c, d: 0x5e3a24 }),
    lamp: () => b.stamp(0, 0, LAMP, { k: K, i: 0x4a5468, I: 0x8c98ae, y: 0xf0a030, Y: 0xffd860, W: 0xfffbe0 }),
    stalactite: () => { spike(b, 7, 0, 7 + (n % 3) * 2, 15 + ((n * 5) % 9), rock, mixColor(rock[0], 0x05060e, 0.55)); if (n % 2) spike(b, 11, 0, 4, 8, rock, mixColor(rock[0], 0x05060e, 0.55)); },
    vein: () => {
      let x = 7;
      for (let y = 0; y < 24; y++) {
        b.set(x - 1, y, 0x2a0c0c);
        b.set(x + 2, y, 0x2a0c0c);
        b.rect(x, y, 2, 1, y % 5 === 2 ? 0xffc860 : 0xf0702a);
        if (y % 3 === 1) x = clamp(x + (r() < 0.5 ? 1 : -1), 3, 12);
        if (y === 8 || y === 15) for (let k = 1; k < 5; k++) b.set(x + (y === 8 ? k + 1 : -k), y + (k >> 1), k > 3 ? 0xa8341a : 0xe05a24);
      }
    },
    banner: () => banner(b),
    web: () => web(b),
    pipe: () => pipe(b),
    icicles: () => { for (const [x, len] of [[4, 9 + n * 2], [10, 15 - n], [16, 7 + n], [22, 12 - n * 2]]) spike(b, x, 2, 4.4, len, [0x86b8dc, 0xb4dcf4, 0xe0f4ff, 0xffffff], 0x6c94bc); b.rect(1, 0, 24, 3, 0xffffff); b.rect(2, 3, 22, 1, 0xd4e6f6); },
    snowcap: () => { for (let x = 0; x < b.s; x++) { const d = 4 + Math.round(Math.sin(x / 11) * 1.3 + Math.sin(x / 4.7) * 1.1); b.rect(x, 0, 1, d, 0xffffff); b.set(x, d, 0xdcebf8); b.set(x, d + 1, 0x9cbcde); } },
    kelp: () => { const p = r() * 6; const len = 14 + Math.floor(r() * 11); for (let y = 0; y < len; y++) { const x = 5 + Math.round(Math.sin(y / 3 + p) * 1.6); b.rect(x, y, 2, 1, 0x2f7a5c); b.set(x, y, 0x62b48c); if (y % 4 === 1) b.stamp(y % 8 === 1 ? x + 2 : x - 3, y, ['lmm', '.d.'], { l: 0x8cd4a4, m: 0x4a9a74, d: 0x2f7a5c }); } },
    net: () => net(b),
    crystal: () => shards(b, 15, 25, [[-0.6, 13, 6, 0x9cd4ff, -5], [0.62, 12, 6, 0x9cd4ff, 5], [0.05, 19, 8, 0xc09aff, 0], [-0.25, 9, 5, 0xe8d0ff, -3]]),
    ice: () => shards(b, 15, 25, [[-0.6, 12, 6, 0xc09aff, -5], [0.62, 13, 6, 0xc09aff, 5], [0.05, 18, 8, 0x86d0ff, 0], [0.3, 9, 5, 0xe0f4ff, 3]]),
    shroom: () => { for (const [x, big] of [[1, 1], [10, 0]]) b.stamp(x, big ? 3 : 7, big ? ['..mllm..', '.mlwlwm.', 'mlllllwm', 'dmmllmmd', '.dddddd.', '...sS...', '...sS...', '..ssSS..'] : ['.mlm.', 'mlwlm', 'ddddd', '..s..'], n % 2 ? { d: 0x4a3890, m: 0x7a5cc8, l: 0xa88cf0, w: 0xffffff, s: 0xf0e2c4, S: 0xc0aa88 } : { d: 0x8a2c28, m: 0xc44438, l: 0xec7058, w: 0xfff4e0, s: 0xf0e2c4, S: 0xc0aa88 }); },
    shell: () => b.stamp(2, 1, ['...lll...', '.lwPlPwl.', 'lPlPlPlPl', 'PlPwPlPlP', '.pPlPlPp.', '..pPlPp..', '..dpppd..'], n % 2 ? { d: 0xb06a7c, p: 0xe094a4, P: 0xf6bcc2, l: 0xffe4e2, w: 0xffffff } : { d: 0x9c7a4a, p: 0xccaa78, P: 0xecd4a4, l: 0xfff4dc, w: 0xffffff }),
  };
  draw[what]();
  return { w, h, px: b.px };
}

/** Llama en cuatro pasos: lengua que se mece, con el corazón claro. `c`: de fuera adentro. */
export const FLAME = { w: 13, h: 17, steps: 4 } as const;
export function flamePixels(c: Ramp, step: number): Painted {
  const b = new Board(FLAME.w, FLAME.h);
  const tall = [13, 15, 12, 14][step];
  const lean = [-1, 0.6, 1, -0.4][step];
  const body = (k: number, col: number, dy: number) => {
    const h = tall * k;
    for (let j = 0; j < h; j++) {
      // Panza abajo y punta arriba
      const u = j / h;
      const half = 4.6 * k * Math.sin(Math.min(1, 0.24 + u) * Math.PI) ** 0.75 * (1 - u * 0.35) + Math.sin(j * 1.9 + step * 2) * 0.45;
      const x = FLAME.w / 2 + lean * u * u * 2.6 + Math.sin(j * 0.8 + step * 1.6) * 0.5;
      for (let i = Math.round(x - half); i < Math.round(x + half); i++) b.set(i, FLAME.h - 1 - j - dy, col);
    }
  };
  body(1, c[0], 0);
  body(0.72, c[1], 0);
  body(0.4, c[2], 1);
  // Chispa suelta
  b.set(3 + step * 2, [3, 1, 2, 0][step], c[1]);
  return { w: FLAME.w, h: FLAME.h, px: b.px };
}

/** Charco de luz bajo una lámpara: se apaga hacia fuera en escalones tramados. Va sumando color al suelo. */
export function poolPixels(c: number, w: number, h: number, power: number): Painted {
  const b = new Board(w, h === w ? h + 1 : h);
  for (let y = 0; y < b.h; y++) for (let x = 0; x < w; x++) {
    const d = Math.hypot((x + 0.5 - w / 2) / (w / 2), (y + 0.5 - h / 2) / (h / 2));
    const k = b.step((1 - d) ** 1.1 * 6, x, y, 5, 1);
    if (d < 1 && k) b.px[y * w + x] = veil(c, (k / 5) * power);
  }
  return { w, h: b.h, px: b.px };
}

/** Pilar de esquina visto desde arriba: losa biselada con molduras, desconchones y un rombo tallado. */
export const CORNER = 32;
export function cornerPixels(wall: number): Painted {
  const b = new Board(CORNER, CORNER, true);
  const t = [mixColor(wall, 0x05060f, 0.62), mixColor(wall, 0x05060f, 0.34), wall, mixColor(wall, 0xffffff, 0.16), mixColor(wall, 0xffffff, 0.32), mixColor(wall, 0xffffff, 0.5)];
  const n = CORNER;
  b.each((x, y) => {
    const d = Math.min(x, y, n - 1 - x, n - 1 - y);
    if (d === 0) return 0x101828;
    // A qué cara mira el bisel: arriba y a la izquierda, con luz; abajo y a la derecha, en sombra
    const lit = x + y < n - 1 ? 1 : -1;
    const grain = b.speck(x, y, 5) > 0.9 ? -1 : b.speck(x >> 1, y >> 1, 8) > 0.88 ? 1 : 0;
    if (d <= 2) return t[lit > 0 ? 5 - d : d - 1];
    if (d <= 5) return t[clamp((lit > 0 ? 3 : 2) + (d === 5 ? 1 : 0) + grain, 0, 5)];
    if (d === 6) return t[lit > 0 ? 0 : 1];
    if (d === 7) return t[lit > 0 ? 1 : 4];
    const [dx, dy] = [x - 15.5, y - 15.5];
    const r = Math.abs(dx) + Math.abs(dy);
    if (r < 7) return r > 5.4 ? t[0] : r > 3.6 ? t[dx + dy < 0 ? 5 : 1] : t[dx + dy < 0 ? 4 : 3];
    return t[clamp(2 + grain - (dx + dy > 9 ? 1 : 0), 0, 5)];
  });
  return { w: n, h: n, px: b.px };
}
