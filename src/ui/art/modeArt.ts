// Los ocho cuadros de la pantalla de modos, pintados píxel a píxel. Cada uno tiene cuatro momentos (antorchas, olas de
// enemigos, disparos, runas…): quieto si no está elegido y en marcha si lo está. Sin Phaser: se prueba con node --test.
import { mulberry32 } from '../../level/floorGen.ts';
import { Board, clamp, type Painted } from './board.ts';
import { FLAMES } from './obstacleParts.ts';
import { crown, FOREST, FOREST_COLD } from './outsideArt.ts';
import { orb, ridge, sky, starfield, wave } from './scenery.ts';
import { mixColor } from './tint.ts';
import { cloud, hill } from './vistaArt.ts';

export type ModeSceneId = 'normal' | 'waves' | 'endless' | 'bossrush' | 'tower' | 'towerdef' | 'daily' | 'code';
export const MODE_W = 122;
export const MODE_H = 68;
export const MODE_FRAMES = 4;
const [W, H] = [MODE_W, MODE_H];
const K = 0x0e1020;
const TAU = Math.PI * 2;
const FIRE = { r: 0xe04a28, o: 0xff9030, y: 0xffd860, w: 0xfff4b8, W: 0xffffff };

/** Sillares en hileras, con luz arriba y junta oscura. */
function blocks(b: Board, x0: number, y0: number, w: number, h: number, t: readonly number[], seed: number, light?: (x: number, y: number) => number) {
  for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) {
    const r = Math.floor((y + 40) / 7);
    const u = (x + (r % 2) * 7 + Math.floor(b.speck(0, r, seed) * 5) + 40) % 14;
    const j = (y + 40) % 7;
    const id = Math.floor((x + (r % 2) * 7 + 40) / 14);
    let v = 2 + (b.speck(id, r, seed + 1) - 0.5) * 1.2;
    if (j === 6 || u === 0) v = 0;
    else if (j === 0 || u === 1) v += 1;
    else if (b.speck(x, y, seed) > 0.95) v -= 1;
    v += light ? light(x, y) : 0;
    b.set(x, y, t[b.step(v + 0.5, x, y, t.length - 1, 0.5)]);
  }
}
/** Monstruo a contraluz: bola con cuernos, púas u orejas, el filo encendido por el sol, ojos y dientes. */
function shade(b: Board, x: number, y: number, r: number, kind: number, body: number, rim: number, eye: number, blink: boolean) {
  const inside = (i: number, j: number) => {
    if (Math.hypot(i / r, j / (r * 0.95)) < 1) return true;
    const a = Math.abs(i) / r;
    const u = -j / r;
    if (kind === 0) return u > 0.6 && u < 1.5 && Math.abs(a - (0.5 + (u - 0.6) * 0.42)) < 0.24 * (1.55 - u);
    if (kind === 1) return u > 0.7 && u < 1.42 && [0, 0.55].some((q) => Math.abs(a - q) < 0.26 * (1.45 - u));
    return u > 0.3 && u < 1.5 && Math.abs(a - 0.72) < 0.34 * Math.sqrt(Math.max(0, 1 - ((u - 0.75) / 0.75) ** 2));
  };
  const R = Math.ceil(r * 1.6);
  for (let j = -R; j <= r; j++) for (let i = -R; i <= R; i++) {
    if (!inside(i, j)) {
      if (inside(i + 1, j) || inside(i - 1, j) || inside(i, j + 1) || inside(i, j - 1)) b.set(x + i, y + j, K);
      continue;
    }
    const top = !inside(i, j - 1) || !inside(i, j - 2) || !inside(i - 1, j) || !inside(i + 1, j);
    b.set(x + i, y + j, top && j < r * 0.3 ? rim : j > r * 0.35 ? mixColor(body, K, 0.45) : body);
  }
  if (!blink) for (const q of [-1, 1]) {
    const e = Math.max(2, Math.round(r * 0.34));
    const ex = Math.round(x + q * r * 0.42 - e / 2);
    const ey = Math.round(y - r * 0.28);
    b.rect(ex, ey, e, Math.max(1, e - 1), eye);
    b.set(q < 0 ? ex + e - 1 : ex, ey, 0xffffff);
    if (r > 6) b.rect(q < 0 ? ex : ex, ey - 1, e, 1, K);
  }
  if (r > 6) for (let i = -Math.round(r * 0.5); i <= r * 0.5; i++) b.rect(x + i, y + Math.round(r * 0.3), 1, (i + 40) % 3 === 0 ? 1 : 2, (i + 40) % 3 === 0 ? K : 0xffe8c0);
}
const chest = (b: Board, x: number, y: number) => b.stamp(x, y - 10, ['.kkkkkkkkkkkk.', 'kLWWLLLLLLLLLk', 'kLwwwwwwwwwwDk', 'kLwwwwwwwwwwDk', 'kGGGGkYYkGGGGk', 'kkkkkkYYkkkkkk', 'kwwwwkkkkwwwDk', 'kwwwwwwwwwwwDk', 'kGwwwwwwwwwGDk', 'kkkkkkkkkkkkkk'], { k: K, W: 0xffe0a0, L: 0xd89050, w: 0xa86030, D: 0x6c3820, G: 0xe8b040, Y: 0xfff0a0 });

type Draw = (b: Board, f: number) => void;
const SCENES: Record<ModeSceneId, Draw> = {
  // Mazmorra: un pasillo de piedra con antorchas y una puerta de la que sale luz
  normal: (b, f) => {
    const cx = 61;
    const near = (x: number, y: number) => Math.max(0, 1.6 - Math.hypot(x - 27, y - 24) / 16) + Math.max(0, 1.6 - Math.hypot(x - 95, y - 24) / 16) + Math.max(0, 1.4 - Math.hypot(x - cx, (y - 40) * 1.2) / 22) - 0.7;
    blocks(b, 0, 0, W, 48, [0x12142c, 0x20264a, 0x343e6c, 0x4e5a8c, 0x747cac, 0xa09cc0], 3, near);
    // Suelo de losas en perspectiva con la luz de la puerta
    for (let y = 48; y < H; y++) for (let x = 0; x < W; x++) {
      const d = (y - 44) / 24;
      const u = (x - cx) / (0.4 + d) / 15;
      const line = Math.abs(u - Math.round(u)) < 0.05 / (0.3 + d) || [48, 52, 58, 66].includes(y);
      const beam = Math.max(0, 1 - Math.abs(x - cx) / (9 + (y - 48) * 1.1));
      const v = (line ? 0.4 : 1.8) + beam * 2.6 + (b.speck(x >> 1, y, 5) > 0.9 ? 0.6 : 0);
      b.set(x, y, [0x181c38, 0x2a3258, 0x3e487a, 0x7a6c88, 0xd8a878, 0xffe0a0][b.step(v, x, y, 5, 0.7)]);
    }
    // Arco con la puerta abierta
    for (let y = 10; y < 49; y++) for (let x = cx - 17; x <= cx + 17; x++) {
      const dx = Math.abs(x - cx);
      const top = (r: number) => 27 - Math.sqrt(Math.max(0, r * r - dx * dx));
      if (dx <= 11 && y >= top(11)) b.set(x, y, [0xffffff, 0xfff6c8, 0xffe08a, 0xf8b050, 0xd87838][b.step(clamp(dx / 4.6 + Math.abs(y - 40) / 16, 0, 4), x, y, 4, 0.7)]);
      else if (dx <= 16 && y >= top(16)) b.set(x, y, dx > 15 || y < top(15) || (dx === 12 && y > 27) ? K : [0xc8c0d8, 0xa49cc0, 0x746c98][Math.floor((y + (dx >> 2)) / 5) % 5 === 0 ? 2 : x < cx ? 0 : 1]);
    }
    b.stamp(cx - 4, 8, ['.kkkkkkk.', 'kWggggGGk', 'kWgrrrgGk', 'kWgrrrgGk', '.kWgggGk.', '..kkkkk..'], { k: K, W: 0xfff8d0, g: 0xffd046, G: 0xc88a28, r: 0xe0404c });
    for (const s of [-1, 1]) for (let y = 28; y < 48; y++) { const x = cx + s * (y % 6 < 5 ? 11 : 10); b.rect(s < 0 ? x : x - 3, y, 4, 1, y % 9 === 0 ? 0xb8c0d8 : 0x8a5430); b.rect(s < 0 ? x + 3 : x - 3, y, 1, 1, 0xd89050); }
    // Antorchas
    for (const [x, q] of [[27, 0], [95, 2]]) {
      for (const [r, a] of [[13, 0.1], [8, 0.16]]) b.oval(x, 22, r, r, 0xffa040, a);
      b.rect(x - 1, 27, 3, 11, K);
      b.rect(x, 27, 1, 10, 0xb87840);
      b.rect(x - 3, 25, 7, 3, K);
      b.rect(x - 2, 25, 5, 1, 0xc8d0e4);
      const s = FLAMES[(f + q) % 4];
      b.stamp(x - (s[0].length >> 1), 26 - s.length, s, FIRE);
    }
    // Telarañas, huesos, cofre y charquito de monedas
    b.stamp(0, 0, ['wwwwwwww', 'w.w..w.w', 'ww..w..w', 'w.ww..w.', 'ww..w...', 'w.w.....', 'ww......'], { w: 0x8c94bc });
    chest(b, 16, 63);
    for (const [x, y] of [[33, 62], [36, 64], [12, 64]]) b.stamp(x, y, ['.g.', 'gWG', '.G.'], { g: 0xffd046, W: 0xfff8d0, G: 0xb87820 });
    b.stamp(90, 57, ['.www..', 'wkwkw.', 'wwwww.', '.w.w..', '..wwww', '.ww..w'], { w: 0xe4e0d0, k: K });
    if (f % 2) b.stamp(cx - 1, 34, ['.W.', 'WWW', '.W.'], { W: 0xffffff });
  },
  // Oleadas: la horda llega por la loma al anochecer
  waves: (b, f) => {
    sky(b, [0x240c34, 0x4a1444, 0x8c2450, 0xd04848, 0xf88844, 0xffd070], 44);
    orb(b, 61, 36, 13, 0xfff0b0, 0xffb060);
    for (const [x, y, w, h] of [[22, 14, 46, 12], [98, 20, 40, 11]]) cloud(b, x, y, w, h, [0x4a1848, 0x702450, 0xa03c58, 0xd86060, 0xf89070], x);
    ridge(b, wave(38, [[3, 14, 0], [1.5, 5, 1]]), 0x5a1c44, 0xa8405c, 3);
    const r = mulberry32(7);
    const bob = (k: number) => ((k + f) % 4 < 2 ? 0 : 1);
    const skin = [0x6c2c58, 0x54306c, 0x7c3448];
    for (let k = 0; k < 9; k++) shade(b, 7 + k * 14, 40 - (k % 2) * 2 - bob(k), 5, k % 3, mixColor(skin[k % 3], 0x5a1c44, 0.4), 0xf08850, 0xffd860, (k * 3 + f) % 13 === 0);
    ridge(b, wave(46, [[2, 11, 2], [1, 4, 0]]), 0x44163c, 0xb0485c, 5);
    for (let k = 0; k < 6; k++) shade(b, 12 + k * 20 + (k % 2) * 2, 50 - bob(k + 1), 8, (k + 1) % 3, skin[(k + 1) % 3], 0xffa058, 0xffe070, (k * 5 + f) % 17 === 0);
    ridge(b, wave(59, [[1.4, 9, 1], [0.8, 3, 0]]), 0x260c2c, 0x7c2c50, 9);
    // Banderas de la horda
    for (const [x, c] of [[4, 0xf0505c], [116, 0xf0505c]]) {
      b.rect(x - 1, 14, 3, 54, K);
      b.rect(x, 15, 1, 53, 0xd89060);
      const dir = x < 60 ? 1 : -1;
      for (let k = 0; k < 15; k++) {
        const y = 16 + Math.round(Math.sin(k * 0.6 - f * 1.57) * 1.3);
        const q = k > 10 ? 2 : 0;
        b.rect(x + dir * (2 + k), y - 1 + q, 1, 14 - q * 2, K);
        b.rect(x + dir * (2 + k), y + q, 1, 12 - q * 2, k % 6 < 3 ? c : mixColor(c, K, 0.25));
      }
      b.stamp(x + dir * 7 - 2, 19, ['wwwww', 'wkwkw', 'wwwww', '.w.w.'], { w: 0xffe8c0, k: K });
    }
    for (let i = 0; i < 26; i++) b.oval((r() * W + f * 3) % W, 62 + r() * 6, 5 + r() * 6, 2, 0xc8785c, 0.14);
  },
  // Infinito: arcos dentro de arcos que se pierden en un remolino de estrellas
  endless: (b, f) => {
    const [cx, cy] = [61, 33];
    b.each((x, y) => {
      const [dx, dy] = [x - cx, (y - cy) * 1.25];
      const a = Math.atan2(dy, dx);
      const d = Math.hypot(dx, dy);
      const v = 4.6 - d / 16 + Math.sin(a * 3 - Math.log(d + 2) * 4.4 + (f * TAU) / 4) * 1.3;
      return [0x0a0a24, 0x18144c, 0x342484, 0x5c3cc0, 0x9c6cf0, 0xe0b8ff, 0xffffff][b.step(v, x, y, 6, 0.8)];
    });
    starfield(b, 34, H, 21);
    // Cinco arcos que se acercan: claros junto a la luz del fondo y a contraluz los de delante (al salir no dan un fogonazo)
    for (let k = 4; k >= 0; k--) {
      const z = 0.17 * 1.62 ** (4 - k + f / 4);
      const [hw, hh, t] = [44 * z, 46 * z, Math.max(1, 6 * z)];
      const c = [0xf0dcff, 0xb890f0, 0x7c58c8, 0x4c3494, 0x30205c];
      const tone = clamp(4.3 - (k - f / 4) * 0.95, 0.4, 4);
      for (let y = Math.floor(cy - hh * 1.2); y <= cy + hh * 0.86; y++) for (let x = Math.floor(cx - hw - t * 2); x <= cx + hw + t * 2; x++) {
        const dx = Math.abs(x + 0.5 - cx);
        const up = cy - hh * 0.2 - y;
        const d = up > 0 ? Math.hypot(dx, up) - hw : dx - hw;
        if (d < 0 || d > t * 1.6) continue;
        const lit = d < 1 ? -1.4 : d > t * 1.6 - 1 ? 2 : x < cx ? -0.4 : 0.5;
        b.set(x, y, d > t * 1.6 - Math.max(1, t * 0.2) ? K : c[clamp(Math.round(tone + lit), 0, 4)]);
      }
    }
    // Losas flotando hacia la puerta
    for (let k = 0; k < 6; k++) {
      const z = 0.24 * 1.44 ** (k + f / 4);
      const y = cy + 40 * z * 0.92;
      const w = Math.max(3, 20 * z);
      if (y > H + 4) continue;
      b.oval(cx + Math.sin(k * 1.9) * 5 * z, y, w, Math.max(1, 3.6 * z), K);
      b.oval(cx + Math.sin(k * 1.9) * 5 * z, y - 1, w - 1, Math.max(1, 3 * z), k > 3 ? 0x8c74d0 : 0xb898f0);
      b.oval(cx + Math.sin(k * 1.9) * 5 * z - 1, y - 1.5, w * 0.7, Math.max(0.6, 1.6 * z), 0xe8d4ff);
    }
    b.oval(cx, cy - 2, 5, 6, 0xffffff);
    b.oval(cx, cy - 2, 8, 9, 0xffffff, 0.3);
  },
  // Rush de jefes: una bestia enorme asoma entre las nubes de tormenta
  bossrush: (b, f) => {
    sky(b, [0x100818, 0x240c28, 0x481434, 0x7c1c38, 0xb83034, 0xf06030], 62);
    for (const [x, y, w, h] of [[14, 20, 56, 18], [106, 16, 60, 20], [60, 10, 70, 16]]) cloud(b, x + (f % 2), y, w, h, [0x180a20, 0x2c1230, 0x481c40, 0x6c2c4c, 0x984054], x);
    // Cabeza con cuernos, a contraluz
    const cx = 61;
    const skin = [0x0c0814, 0x1c1024, 0x301a34, 0x4c2844, 0x7c3c54, 0xc05c58];
    const horn = [0x4a3038, 0x8c6454, 0xd0a480, 0xffe4b4];
    for (const s of [-1, 1]) for (let k = 0; k < 40; k++) {
      const u = k / 40;
      const x = cx + s * (15 + Math.sin(u * 1.9) * 25);
      const y = 27 - u * 24 + Math.sin(u * 3) * 3;
      const r = 5.4 * (1 - u) + 0.8;
      b.oval(x, y, r + 1, r + 1, K);
    }
    for (const s of [-1, 1]) for (let k = 0; k < 40; k++) {
      const u = k / 40;
      const r = 5.4 * (1 - u) + 0.6;
      const [x, y] = [cx + s * (15 + Math.sin(u * 1.9) * 25), 27 - u * 24 + Math.sin(u * 3) * 3];
      b.oval(x, y, r, r, horn[k % 6 === 0 ? 0 : 1]);
      b.oval(x - 1, y - 1, r * 0.55, r * 0.55, horn[k % 6 === 0 ? 1 : k > 30 ? 3 : 2]);
    }
    for (let y = 17; y < H; y++) {
      const q = (y - 17) / 50;
      const half = y < 30 ? 9 + Math.sqrt((y - 17) * 13) : y < 46 ? 22 - (y - 30) * 0.42 : 15.3 + (y - 46) * 1.9;
      for (let x = Math.floor(cx - half); x <= cx + half; x++) {
        const u = (x + 0.5 - cx) / half;
        const scale = (x + (y >> 2) * 3 + 60) % 6 === 0 || y % 4 === 0 ? -0.7 : 0;
        const v = 2.3 - Math.abs(u) * 0.8 - u * 0.7 - q * 0.8 + scale + (y < 30 && Math.abs(u) < 0.3 ? 0.9 : 0);
        b.set(x, y, Math.abs(u) > 1 - 1.2 / half ? K : Math.abs(u) > 1 - 2.6 / half ? skin[4] : skin[b.step(v, x, y, 4, 0.5)]);
      }
    }
    // Ceño, ojos, hocico y colmillos
    for (const s of [-1, 1]) {
      for (let k = 0; k < 12; k++) b.rect(cx + s * (4 + k) - (s < 0 ? 0 : 0), 30 - Math.round(k * 0.45), 1, 3, K);
      const hot = f % 4 === 3 ? 0xfff0a0 : 0xffc040;
      b.oval(cx + s * 10, 33, 7, 5, 0xff5020, 0.25);
      b.stamp(cx + (s < 0 ? -14 : 6), 30, s < 0 ? ['oy......', 'oyyyy...', '.oywkyy.', '..oyyyyo', '....ooo.'] : ['......yo', '...yyyyo', '.yykwyo.', 'oyyyyo..', '.ooo....'], { o: 0xe04818, y: hot, w: 0xffffff, k: K });
      b.rect(cx + s * 3 - (s > 0 ? 0 : 1), 41, 2, 2, K);
    }
    for (let x = -11; x <= 11; x++) b.rect(cx + x, 46 - Math.round((x * x) / 40), 1, 2, K);
    for (const x of [-9, -5, 5, 9]) b.stamp(cx + x - 1, 47 - Math.round((x * x) / 40), ['wWw', 'wWw', '.w.', '.w.'], { w: 0xc8b8b0, W: 0xffffff });
    // Aliento de brasas
    const r = mulberry32(31);
    for (let i = 0; i < 44; i++) { const [x, y0] = [r() * W, r() * H]; const y = (y0 - f * 5 + H * 2) % H; b.rect(x, y, r() < 0.3 ? 2 : 1, 1, [0xffe080, 0xff9030, 0xff5020][i % 3]); }
    // Rocas y tres pedestales con las coronas ganadas
    ridge(b, wave(60, [[2.4, 13, 0], [1.2, 5, 1]]), 0x120a18, 0x6c2838, 4);
    for (const [x, on] of [[14, 1], [30, 1], [92, 1], [108, 0]]) {
      b.rect(x - 6, 57, 13, 11, K);
      b.rect(x - 5, 58, 11, 10, 0x5c4c68);
      b.rect(x - 5, 58, 11, 1, 0xa890b0);
      b.rect(x - 5, 58, 2, 10, 0x806c90);
      if (on) b.stamp(x - 4, 50, ['y...y...y', 'yy.yyy.yG', 'yWyyyyyGG', 'yryybyyrG', 'ggggggggG'], { y: 0xffd046, W: 0xfff8d0, g: 0xe0982c, G: 0xb87020, r: 0xf04c5c, b: 0x4c9cf0 });
    }
  },
  // Torre: se pierde entre las nubes, con la luna detrás
  tower: (b, f) => {
    sky(b, [0x0c1038, 0x18205c, 0x2c3c8c, 0x4c64b8, 0x7c98dc, 0xb0c8f0], 74);
    starfield(b, 40, 50, 5);
    orb(b, 92, 18, 11, 0xfff8dc, 0xc8d8ff);
    for (const [x, y, r] of [[88, 15, 2.4], [96, 21, 3], [94, 13, 1.4]]) b.oval(x, y, r, r * 0.8, 0xe0d8c8);
    cloud(b, 20, 34, 52, 14, [0x5468b0, 0x7088c8, 0x98b0e0, 0xc4d4f4, 0xe8f0ff], 3);
    cloud(b, 106, 44, 46, 13, [0x5468b0, 0x7088c8, 0x98b0e0, 0xc4d4f4, 0xe8f0ff], 8);
    const cx = 54;
    const st = [0x242a50, 0x3c4678, 0x5c68a0, 0x8490c4, 0xb4c0e4, 0xe4ecfc];
    for (let y = 16; y < H; y++) {
      const ring = (y + 2) % 18 < 4;
      const half = 9 + (y - 16) * 0.16 + (ring ? 3 : 0);
      for (let x = Math.floor(cx - half); x <= cx + half; x++) {
        const u = (x + 0.5 - cx) / half;
        const row = Math.floor((y + 40) / 4);
        const joint = (y + 40) % 4 === 3 || (Math.floor(u * 24 + (row % 2) * 2.5 + 40) % 5 === 0);
        const v = 3.4 - Math.abs(u + 0.35) * 2.4 + (ring ? 0.9 : joint ? -0.8 : 0) - ((y + 2) % 18 === 4 ? 1.6 : 0);
        b.set(x, y, Math.abs(u) > 1 - 1.1 / half ? K : (y + 2) % 18 === 3 ? st[1] : st[b.step(v, x, y, 5, 0.4)]);
      }
    }
    // Ventanas que se encienden subiendo, balcón con banderola y puerta
    // Tejado en punta con su bandera
    for (let j = 0; j < 15; j++) for (let i = -j; i <= j; i++) {
      const w = j * 0.96;
      if (Math.abs(i) > w + 0.6) continue;
      b.set(cx + i, 2 + j, Math.abs(i) > w - 0.9 || j === 14 ? K : j % 4 === 3 ? 0x7c2440 : i < -w * 0.2 ? 0xf0646c : i < w * 0.4 ? 0xcc3c50 : 0x942c48);
    }
    for (let k = 0; k < 9; k++) b.rect(cx + 1 + k, -3 + Math.round(Math.sin(k * 0.7 - f * 1.57)), 1, 5 - (k >> 2), 0xffd046);
    for (let k = 0; k < 3; k++) for (const dx of [-6, 3]) {
      const y = 22 + k * 18;
      const on = (k * 2 + (dx > 0 ? 1 : 0) + f) % 4 < 3;
      b.rect(cx + dx - 1, y - 1, 6, 9, K);
      b.rect(cx + dx, y, 4, 7, on ? 0xffc048 : 0x2c3464);
      b.rect(cx + dx, y, 2, 3, on ? 0xfff4b8 : 0x4c5890);
      b.rect(cx + dx, y + 7, 5, 1, st[5]);
    }
    for (const [y, c] of [[24, 0xffb830]]) for (let k = 0; k < 12; k++) b.rect(cx + 14 + k, y + Math.round(Math.sin(k * 0.6 - f * 1.57) * 1.2) + (k >> 2), 1, 7 - (k >> 1), k % 4 < 2 ? c : mixColor(c, K, 0.25));
    // Nubes por delante que la tapan por abajo y arriba
    cloud(b, 30 + f, 68, 70, 18, [0x8098d4, 0xa4b8e8, 0xc8d8f8, 0xe8f0ff, 0xffffff], 13);
    cloud(b, 92 - f, 70, 72, 17, [0x8098d4, 0xa4b8e8, 0xc8d8f8, 0xe8f0ff, 0xffffff], 17);
    cloud(b, 78 + f, 40, 30, 9, [0x8098d4, 0xa4b8e8, 0xc8d8f8, 0xe8f0ff, 0xffffff], 23);
    b.stamp(100, 52, ['k...k', '.k.k.', '..k..'], { k: 0x2c3464 });
  },
  // Defensa de torres: el camino con su fila de enemigos y las torretas disparando
  towerdef: (b, f) => {
    const g = [0x2c7440, 0x3c9048, 0x54ac50, 0x78c85c, 0xa4e074];
    const n = b.noise(4, 5);
    b.each((x, y) => g[b.step(n(((x % 60) + 60) % 60, y) * 5.4 - 0.8 + (b.speck(x, y, 3) > 0.93 ? 1 : 0), x, y, 4, 0.5)]);
    // Camino en S visto desde arriba
    const path = (x: number) => 33 + Math.sin((x - 8) / 17) * 17;
    for (let x = 0; x < W; x++) for (let y = 0; y < H; y++) {
      const slope = Math.cos((x - 8) / 17);
      const d = Math.abs(y - path(x)) / Math.sqrt(1 + slope * slope);
      if (d < 8.4) b.set(x, y, d > 7.4 ? 0x5c3c24 : d > 6.2 ? 0x8c6438 : [0xb88850, 0xd0a468, 0xe4c088, 0xf4dcac][b.step(2.4 - d * 0.16 + (b.speck(x >> 1, y >> 1, 6) - 0.5) * 1.6, x, y, 3, 0.5)]);
    }
    // Enemigos en fila
    for (let k = 0; k < 6; k++) {
      const x = -4 + k * 23 + f * 5.75;
      const y = path(x) - (((k + f) % 2) ? 1 : 0);
      const c = [0xe0505c, 0x8c5cd8, 0x4c8ce0][k % 3];
      b.oval(x + 1, path(x) + 4, 5, 2, 0x3c2418, 0.4);
      b.oval(x, y, 5, 5, K);
      b.oval(x, y, 4, 4, c);
      b.oval(x - 1, y - 1.4, 2.2, 1.8, mixColor(c, 0xffffff, 0.45));
      b.rect(x + 1, y - 1, 1, 2, 0xffffff);
      b.rect(x + 3, y - 1, 1, 2, 0xffffff);
      b.rect(x - 4, y - 8, 9, 2, K);
      b.rect(x - 3, y - 8, 7 - k, 1, 0x5ce070);
    }
    // Torretas: base de piedra, cañón y bola del color de su tipo
    for (const [x, y, c, tx, ty] of [[24, 17, 0xff8030, 1, 0.9], [61, 55, 0x40a8ff, 0.2, -1], [92, 20, 0xffd030, -0.3, 1]] as const) {
      b.oval(x + 2, y + 6, 11, 5, 0x143020, 0.45);
      b.oval(x, y + 4, 10, 6, K);
      b.oval(x, y + 3, 9, 5, 0x6c7898);
      b.oval(x, y + 2, 9, 5, 0xa8b4d0);
      b.oval(x, y + 2, 6, 3, 0x5c6484);
      b.rect(x - 5, y - 8, 11, 11, K);
      b.rect(x - 4, y - 7, 9, 9, 0x8894b8);
      b.rect(x - 4, y - 7, 3, 9, 0xc4d0e8);
      b.rect(x - 4, y - 1, 9, 1, 0x545c80);
      b.oval(x + 0.5, y - 10, 6, 6, K);
      b.oval(x + 0.5, y - 10, 5, 5, c);
      b.oval(x - 1, y - 12, 2, 2, mixColor(c, 0xffffff, 0.7));
      for (const q of [0, 1]) { const d = 9 + ((f + q * 2) % 4) * 4.6; const [px, py] = [x + tx * d, y - 8 + ty * d]; b.oval(px, py, 3, 3, c, 0.4); b.oval(px, py, 1.8, 1.8, 0xffffff); }
      if (f % 2 === 0) b.stamp(x + tx * 7 - 2, y - 10 + ty * 7, ['.w.w.', 'wWWWw', '.WWW.', 'wWWWw', '.w.w.'], { w: 0xffe080, W: 0xffffff });
    }
    for (const [x, y, r] of [[8, 58, 8], [116, 58, 9], [48, 6, 7], [118, 5, 7], [102, 64, 6]]) { b.oval(x + 2, y + 4, r, r * 0.7, 0x143020, 0.4); crown(b, x, y, r, x % 3 ? FOREST : FOREST_COLD, x); }
  },
  // Desafío diario: amanece detrás del calendario de piedra
  daily: (b, f) => {
    sky(b, [0x3c6cc8, 0x6c9ce4, 0xa8c8f0, 0xf8d8b0, 0xffc070, 0xff9850], 50);
    for (let y = 0; y < 52; y++) for (let x = 0; x < W; x++) {
      const a = (((Math.atan2(46 - y, x - 61) / TAU) * 20 + f / 4) % 1 + 1) % 1;
      if (a < 0.5 && Math.hypot(x - 61, y - 46) > 22) b.set(x, y, 0xfff4c0, 0.3 * clamp(1.5 - Math.hypot(x - 61, y - 46) / 62, 0, 1));
    }
    orb(b, 61, 44, 20, 0xfff0a0, 0xffd060);
    cloud(b, 14, 24, 40, 11, [0xc89890, 0xe8b8a0, 0xf8d4b8, 0xffecd4, 0xffffff], 4);
    cloud(b, 108, 18, 44, 12, [0xc89890, 0xe8b8a0, 0xf8d4b8, 0xffecd4, 0xffffff], 9);
    hill(b, wave(50, [[3, 15, 0], [1.5, 6, 1]]), [0x2c6c50, 0x3c8854, 0x54a458, 0x80c464, 0xb4e07c], 5, 18);
    // Calendario: hojas con argollas y la estrella de hoy
    const [x, y, w, h] = [40, 12, 43, 45];
    b.oval(63, 60, 27, 4, 0x143c30, 0.45);
    for (const px of [44, 74]) { b.rect(px, 52, 5, 12, K); b.rect(px + 1, 52, 3, 11, 0xa86c3c); b.rect(px + 1, 52, 1, 11, 0xd89c60); }
    b.rect(x + 2, y + 3, w, h, K);
    b.rect(x + 3, y + 3, w - 2, h - 1, 0xb8b0a0);
    b.rect(x, y, w, h, K);
    b.rect(x + 1, y + 1, w - 2, h - 2, 0xfcf8e8);
    b.rect(x + 1, y + 1, w - 2, 10, 0xe04450);
    b.rect(x + 1, y + 1, w - 2, 2, 0xff8c80);
    b.rect(x + 1, y + 10, w - 2, 1, 0x942838);
    for (let k = 0; k < 4; k++) { b.rect(x + 5 + k * 10, y - 3, 3, 8, K); b.rect(x + 6 + k * 10, y - 2, 1, 6, 0xe8ecf8); }
    for (let r = 0; r < 4; r++) for (let c = 0; c < 6; c++) {
      const [px, py] = [x + 3 + c * 6, y + 13 + r * 7];
      const k = r * 6 + c;
      if (r > 0 && r < 3 && c > 1 && c < 5) continue;
      b.rect(px, py, 5, 6, k < 10 ? 0xc4e0c0 : 0xe4e0d0);
      if (k < 10) b.stamp(px, py + 1, ['....g', '...gg', 'g.gg.', 'ggg..', '.g...'], { g: 0x38a050 });
    }
    b.stamp(61 - 8, 31, ['.......k.........', '......kWk........', '......kWk........', '.....kWWgk.......', 'kkkkkkWWgkkkkkk..', 'kWWWWWWWggggggk..', '.kWWWWWWggggGk...', '..kkWWWWgggGk....', '....kWWWggGk.....', '....kWWWggGk.....', '...kWWWggggGk....', '...kWWgkkggGk....', '..kWgkk..kkgGk...', '..kkk......kkk...'].map((q) => q.slice(0, 16)), { k: 0x8c4c14, W: f === 1 ? 0xffffff : 0xfff4a0, g: 0xffd046, G: 0xe89828 });
    for (const [px, py] of [[52, 29], [70, 36], [55, 46]]) if ((px + f) % 3 === 0) b.stamp(px, py, ['.W.', 'WWW', '.W.'], { W: 0xffffff });
    crown(b, 14, 58, 10, FOREST, 3);
    crown(b, 108, 60, 11, FOREST_COLD, 7);
  },
  // Partida con código: la puerta de piedra con runas que se encienden una a una
  code: (b, f) => {
    const cx = 61;
    const glow = [0x40e8d0, 0x9cfff0] as const;
    blocks(b, 0, 0, W, H, [0x0c1828, 0x14283c, 0x203c50, 0x305464, 0x487480], 11, (x, y) => Math.max(0, 1.5 - Math.hypot(x - cx, y - 32) / 26) - 0.5);
    for (let y = 56; y < H; y++) for (let x = 0; x < W; x++) b.set(x, y, [0x0c1624, 0x16283a, 0x24404e, 0x3c6c74][b.step(1.6 - Math.abs(x - cx) / 40 + ((y - 56) % 5 === 0 ? -0.8 : 0), x, y, 3, 0.8)]);
    // Puerta redonda de dos anillos
    for (let y = 2; y < 60; y++) for (let x = cx - 29; x <= cx + 29; x++) {
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - 31);
      if (d > 28.5) continue;
      const a = Math.atan2(y - 31, x - cx);
      const lit = -Math.cos(a - Math.PI * 0.28) * -1;
      const t = [0x1c2c3c, 0x34505c, 0x587c84, 0x84a8a8, 0xbcd8d0];
      let v = d > 21 ? 2 - lit * 1.5 : d > 19 ? 0 : 1.7 - lit * 0.6 + (b.speck(x >> 1, y >> 1, 9) - 0.5) * 0.7;
      if (d > 21 && Math.abs(((a / TAU) * 8 + 8.5) % 1 - 0.5) < 0.03) v = 0;
      b.set(x, y, d > 27.4 || (d > 20.4 && d < 21.4) ? K : t[b.step(v + 0.3, x, y, 4, 0.5)]);
    }
    // Ocho runas en el anillo: las encendidas avanzan
    const RUNES = [['x.x', '.x.', 'x.x'], ['.x.', 'xxx', '.x.'], ['xx.', '.xx', 'xx.'], ['x.x', 'xxx', 'x.x'], ['.x.', 'x.x', '.x.'], ['xxx', '..x', '.x.'], ['x..', 'xx.', 'x.x'], ['.xx', 'x..', '.xx']];
    for (let k = 0; k < 8; k++) {
      const a = ((k + 0.5) / 8) * TAU - Math.PI / 2;
      const [x, y] = [Math.round(cx + Math.cos(a) * 24), Math.round(31 + Math.sin(a) * 24)];
      const on = k <= f * 2 + 1;
      if (on) b.oval(x + 0.5, y + 0.5, 4, 4, glow[0], 0.3);
      b.stamp(x - 1, y - 1, RUNES[k], { x: on ? glow[1] : 0x24404a });
    }
    // Teclas con signos y la cerradura en medio
    for (let k = 0; k < 9; k++) {
      const [x, y] = [cx - 12 + (k % 3) * 9, 17 + Math.floor(k / 3) * 9];
      const on = (k * 4 + f * 3) % 9 < 3;
      b.rect(x - 1, y - 1, 8, 8, K);
      b.rect(x, y, 6, 6, on ? 0x2cb8a8 : 0x3c5c68);
      b.rect(x, y, 6, 1, on ? 0xb8fff0 : 0x6c949c);
      b.rect(x, y + 5, 6, 1, on ? 0x14746c : 0x24404a);
      b.stamp(x + 1, y + 2, RUNES[(k * 3) % 8].map((q) => q), { x: on ? 0xffffff : 0x9cc4c4 });
    }
    // Llave de oro flotando y luz que sale por debajo
    for (let j = 0; j < 8; j++) for (let x = cx - 22 - j * 2; x <= cx + 22 + j * 2; x++) if (b.dither(x, j) > 0.3 + j * 0.08) b.set(x, 59 + j, glow[0], 0.3);
    const up = f % 4 < 2 ? 0 : 1;
    b.oval(103.5, 32 - up, 11, 13, 0xffe080, 0.16);
    b.stamp(98, 20 - up, ['..kkkkkk..', '.kWWgggGk.', 'kWWkkkkgGk', 'kWgk..kgGk', 'kWggkkggGk', '.kWgggGGk.', '..kkWGkk..', '...kWGk...', '...kWGk...', '...kWGk...', '...kWGkkk.', '...kWGggk.', '...kWGkk..', '...kWGgGk.', '...kWGkkk.', '....kk....'], { k: K, W: 0xfff8d0, g: 0xffd046, G: 0xd08a24 });
    for (const [x, y] of [[96, 18], [112, 28], [97, 38]]) if ((x + f) % 2) b.stamp(x, y, ['.W.', 'WWW', '.W.'], { W: 0xffffff });
    for (const x of [4, 14]) { b.rect(x, 52, 7, 12, K); b.rect(x + 1, 53, 5, 10, 0xe8dcc0); b.oval(x + 3.5, 49.5, 3, 3.5, 0xffd860); b.oval(x + 3.5, 50, 1.6, 2, 0xffffff); b.oval(x + 3.5, 50, 8, 8, 0xffc860, 0.14); }
  },
};

export function modePixels(id: ModeSceneId, frame: number): Painted {
  const b = new Board(W, H, true);
  SCENES[id](b, frame);
  return { w: W, h: H, px: b.px };
}
