// Dibujos del tutorial: Nora, la maestra (habla y parpadea), y las cosas de sus salas (marcas del suelo, dianas, muñeco de
// paja, cañón de prácticas y postes de la valla). Pintado píxel a píxel; sin Phaser: se prueba con node --test.
import { Board, clamp, type Painted, veil } from './board.ts';
import { mixColor } from './tint.ts';

const K = 0x141424;
type Ramp = readonly number[];
const SKIN: Ramp = [0x9c5448, 0xd88868, 0xf4b48c, 0xffd4ac, 0xffe8cc];
const HAIR: Ramp = [0x3c1828, 0x642438, 0x943c40, 0xc45c48, 0xec9060];
const HAT: Ramp = [0x5c3414, 0x8c5820, 0xc48430, 0xe8b04c, 0xffdc88];
const COAT: Ramp = [0x103844, 0x1a5860, 0x2c8080, 0x4cac9c, 0x8cdcbc];
const SCARF: Ramp = [0x7c1c2c, 0xb42c38, 0xe04c48, 0xff8468];

export const NORA_SIZE = 64;
/** `mouth`: 0 cerrada, 1 abierta, 2 sonrisa. */
export function noraPixels(mouth: 0 | 1 | 2 = 0, blink = false): Painted {
  const b = new Board(64, 64, true);
  /** Óvalo con volumen: luz arriba a la izquierda, tramada. */
  const ball = (cx: number, cy: number, rx: number, ry: number, t: Ramp, keep?: (x: number, y: number) => boolean) => {
    for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
      const [u, v] = [(x + 0.5 - cx) / rx, (y + 0.5 - cy) / ry];
      if (u * u + v * v > 1 || (keep && !keep(x, y))) continue;
      b.set(x, y, t[b.step(t.length * 0.62 - (u * 0.5 + v * 0.8) * t.length * 0.42, x, y, t.length - 1, 0.7)]);
    }
  };
  // Melena por detrás
  ball(32, 32, 19, 19, HAIR);
  for (const s of [-1, 1]) ball(32 + s * 15, 42, 6, 9, HAIR);
  // Chaqueta, con solapas y mochila
  for (let y = 48; y < 64; y++) {
    const w = 11 + Math.min(15, (y - 48) * 2.6);
    for (let x = Math.round(32 - w); x < 32 + w; x++) { const u = (x - 32) / w; b.set(x, y, COAT[b.step(2.9 - u * 1.5 - (y - 48) * 0.05 - (Math.abs(u) > 0.86 ? 1 : 0), x, y, 4, 0.6)]); }
  }
  for (const s of [-1, 1]) for (let y = 50; y < 64; y++) b.rect(32 + s * (13 + (y - 50) * 0.24) - 1.5, y, 4, 1, s < 0 ? 0xb87840 : 0x8c5428);
  b.rect(31, 56, 2, 8, COAT[1]);
  for (const y of [58, 62]) b.set(34, y, 0xffe08a);
  // Cuello y pañuelo
  b.rect(27, 43, 10, 8, SKIN[1]);
  ball(32, 50, 11, 4.4, SCARF);
  for (let j = 0; j < 8; j++) b.rect(35 + j * 0.3, 51 + j, 6 - j * 0.4, 1, SCARF[j < 2 ? 3 : j < 6 ? 2 : 1]);
  // Cara
  ball(32, 33, 13, 14, SKIN);
  for (const s of [-1, 1]) { b.oval(32 + s * 13, 35, 2.4, 3.2, SKIN[s < 0 ? 3 : 1]); b.set(32 + s * 13, 35, SKIN[0]); }
  // Flequillo a mechones
  for (let x = 18; x < 47; x++) {
    const h = 26 + Math.abs(((x + 3) % 7) - 3) * 1.1 + (Math.abs(x - 32) > 10 ? (Math.abs(x - 32) - 10) * 1.6 : 0) - (x > 29 && x < 35 ? 2 : 0);
    for (let y = 18; y < h; y++) if (Math.hypot((x - 32) / 15.5, (y - 31) / 16) < 1) b.set(x, y, HAIR[clamp(b.step(3.4 - (x - 20) * 0.06 - ((x + 3) % 7 === 0 ? 1.2 : 0) + (y > h - 2 ? -1 : 0), x, y, 4, 0.7), 0, 4)]);
  }
  // Sombrero de guardabosques: ala, copa, cinta e insignia
  ball(32, 13, 13, 10, HAT, (_x, y) => y < 17);
  for (let x = 20; x < 45; x++) b.rect(x, 15 + Math.abs(x - 32) * 0.02, 1, 3, x < 32 ? 0x2c6858 : 0x1c4844);
  for (let y = 17; y < 23; y++) for (let x = 8; x < 57; x++) {
    const [u, v] = [(x + 0.5 - 32) / 23.5, (y + 0.5 - 19.6) / 3.2];
    if (u * u + v * v <= 1) b.set(x, y, HAT[b.step(3.4 - u * 0.8 - v * 1.5, x, y, 4, 0.6)]);
  }
  b.rect(19, 23, 26, 1, HAIR[0], 0.5);
  b.stamp(29, 12, ['.kkkk.', 'kYyyok', 'kyWyok', 'kyyook', '.kook.', '..kk..'], { k: K, Y: 0xfffbd0, y: 0xffd34d, o: 0xc88a28, W: 0xffffff });
  // Ojos, cejas, colorete y nariz
  for (const s of [-1, 1]) {
    const x = 32 + s * 6 - 1;
    if (blink) b.rect(x - 1, 35, 4, 1, K);
    else {
      b.rect(x - 1, 31, 4, 6, K);
      b.rect(x, 33, 2, 3, 0x3c7058);
      b.rect(x, 35, 2, 1, 0x70b888);
      b.rect(x + (s < 0 ? 0 : 0), 31, 2, 2, 0xffffff);
      b.set(x - 1, 31, SKIN[2]);
      b.set(x + 2, 31, SKIN[2]);
    }
    b.rect(x - 1, 28, 4, 1, HAIR[1]);
    b.rect(32 + s * 9 - 1, 38, 3, 2, 0xff9080, 0.55);
  }
  b.set(32, 37, SKIN[1]);
  b.set(33, 38, SKIN[1]);
  // Boca
  if (mouth === 1) { b.rect(29, 41, 7, 1, K); b.rect(29, 42, 7, 2, 0x8c2434); b.rect(30, 43, 5, 1, 0xf07070); b.rect(30, 44, 5, 1, K); b.rect(30, 42, 5, 1, 0xffffff); }
  else if (mouth === 2) { b.set(28, 40, K); b.set(35, 40, K); b.rect(29, 41, 6, 1, K); b.rect(30, 42, 4, 1, SKIN[1]); }
  else b.rect(30, 41, 4, 1, K);
  b.outline(K);
  return { w: 64, h: 64, px: b.px };
}

/** Marca del suelo: baldosa de luz con una huella. `on`: ya pisada. Cuatro momentos. */
export const MARK = { w: 34, h: 22, frames: 4 } as const;
export function markPixels(on: boolean, f = 0): Painted {
  const b = new Board(MARK.w, MARK.h, true);
  const c = on ? 0x6cf08c : 0x6cd0ff;
  const p = [0, 1, 2, 1][f % 4];
  b.oval(17, 11, 16, 10, c, 0.16 + p * 0.05);
  for (let a = 0; a < 6.283; a += 0.02) {
    const seg = Math.floor(((a + f * 0.4) / 6.283) * 12) % 2 === 0;
    if (seg || on) for (const [r, col] of [[1, c], [0.9, 0xffffff]] as const) b.set(17 + Math.cos(a) * (15 - p) * r, 11 + Math.sin(a) * (9 - p * 0.6) * r, col, r === 1 ? 1 : 0.5);
  }
  if (on) b.stamp(12, 7, ['........W', '.......WW', 'W.....WW.', 'WW...WW..', '.WW.WW...', '..WWW....', '...W.....'], { W: 0xffffff });
  else b.stamp(13, 5 + (p >> 1), ['..WWW..', '..WWW..', '..WWW..', 'WWWWWWW', '.WWWWW.', '..WWW..', '...W...'], { W: 0xffffff });
  return { w: MARK.w, h: MARK.h, px: b.px };
}

/** Diana en su caballete. Pisa en la última fila. */
export const TARGET = { w: 30, h: 38 } as const;
export function targetPixels(): Painted {
  const b = new Board(TARGET.w, TARGET.h, true);
  for (const s of [-1, 1]) for (let j = 0; j < 14; j++) b.rect(15 + s * (4 + j * 0.45) - 1, 23 + j, 3, 1, s < 0 ? 0xb87840 : 0x7c4828);
  b.rect(9, 30, 13, 2, 0x9c6434);
  for (const [r, c] of [[13, 0xf4f0e4], [10.4, 0xe04848], [7.6, 0xf4f0e4], [4.8, 0xe04848], [2.2, 0xffd34d]] as const) for (let y = -13; y <= 13; y++) for (let x = -13; x <= 13; x++) if (Math.hypot(x + 0.5, y + 0.5) <= r) b.set(15 + x, 14 + y, x + y < -9 ? mixColor(c, 0xffffff, 0.45) : x + y > 9 ? mixColor(c, K, 0.28) : c);
  b.outline(K);
  return { w: TARGET.w, h: TARGET.h, px: b.px };
}

/** Muñeco de paja con cota de malla: solo cae con un poder. Pisa en la última fila. */
export const DUMMY = { w: 40, h: 52 } as const;
export function dummyPixels(): Painted {
  const b = new Board(DUMMY.w, DUMMY.h, true);
  const straw: Ramp = [0x7c5020, 0xb07c30, 0xd8a848, 0xf4d078, 0xfff0b0];
  const mail: Ramp = [0x343c5c, 0x5c6890, 0x8c9cc4, 0xc8d8f0];
  b.rect(18, 34, 4, 17, 0x8c5428);
  b.rect(18, 34, 1, 17, 0xc88848);
  b.rect(12, 49, 16, 3, 0x6c4020);
  b.rect(3, 23, 34, 4, 0x9c6434);
  const puff = (cx: number, cy: number, rx: number, ry: number, t: Ramp, weave: boolean) => {
    for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
      const [u, v] = [(x + 0.5 - cx) / rx, (y + 0.5 - cy) / ry];
      if (u * u + v * v > 1) continue;
      b.set(x, y, t[b.step(t.length * 0.62 - (u * 0.6 + v * 0.7) * t.length * 0.4 + (weave ? ((x + (y % 2)) % 2 ? 0.6 : -0.5) : b.speck(x, y >> 1, 3) - 0.5), x, y, t.length - 1, 0.5)]);
    }
  };
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) b.rect(20 + s * 17 + (s < 0 ? -2 : 0), 21 + i * 1.3, 4, 1, straw[1 + (i % 3)]);
  puff(20, 30, 11, 11, mail, true);
  puff(20, 12, 9, 9.5, straw, false);
  b.rect(12, 19, 16, 3, 0xb42c38);
  b.rect(12, 19, 16, 1, 0xe05850);
  for (const x of [15, 22]) b.stamp(x, 9, ['k.k', '.k.', 'k.k'], { k: K });
  b.stamp(15, 15, ['k.k.k.k', '.k.k.k.'], { k: K });
  b.outline(K);
  return { w: DUMMY.w, h: DUMMY.h, px: b.px };
}

/** Cañón de prácticas que mira a la izquierda. `f`: 0 en reposo, 1 a punto, 2 recién disparado. */
export const CANNON = { w: 52, h: 44, mouth: { x: 4, y: 17 } } as const;
export function cannonPixels(f: 0 | 1 | 2 = 0): Painted {
  const b = new Board(CANNON.w, CANNON.h, true);
  const iron: Ramp = [0x1c2038, 0x34406c, 0x5870a8, 0x8cacdc, 0xd4e8ff];
  const kick = f === 2 ? 4 : 0;
  // Tubo
  for (let x = 6 + kick; x < 42 + kick; x++) {
    const h = x < 12 + kick ? 9 : 7.4 + (x - 12) * 0.05;
    for (let y = Math.round(17 - h); y < 17 + h; y++) { const v = (y - 17) / h; b.set(x, y, x === 12 + kick || x === 30 + kick ? iron[0] : iron[b.step(3.2 - Math.abs(v + 0.45) * 3.2, x, y, 4, 0.6)]); }
  }
  b.oval(6 + kick, 17, 2.4, 8, iron[2]);
  b.oval(6 + kick, 17, 1.6, 6, f === 1 ? 0xff9a3c : 0x0c0e1c);
  if (f === 1) b.oval(6 + kick, 17, 1, 3.4, 0xffe88c);
  b.oval(43 + kick, 17, 3, 3, iron[2]);
  // Cureña y rueda
  for (let j = 0; j < 9; j++) b.rect(16 + j, 25 + j, 28 - j, 1, j < 1 ? 0xd89850 : 0x9c6030);
  b.oval(28, 33, 9.4, 9.4, 0x6c3c1c);
  b.oval(28, 33, 7.4, 7.4, 0xb87840);
  b.oval(28, 33, 5.6, 5.6, 0x4c2c18);
  for (let a = 0; a < 6.28; a += 0.785) for (let r = 0; r < 7; r++) b.set(28 + Math.cos(a) * r, 33 + Math.sin(a) * r, 0xd89850);
  b.oval(28, 33, 2.4, 2.4, iron[3]);
  b.outline(K);
  return { w: CANNON.w, h: CANNON.h, px: b.px };
}

/** Poste de la valla de energía. */
export const POST = { w: 16, h: 30 } as const;
export function postPixels(on: boolean): Painted {
  const b = new Board(POST.w, POST.h, true);
  b.oval(8, 27, 7, 2.4, 0x05060e, 0.4);
  for (let y = 8; y < 27; y++) for (let x = 4; x < 12; x++) b.set(x, y, [0xd4e0f8, 0x9cb0dc, 0x7488bc, 0x7488bc, 0x586a9c, 0x586a9c, 0x3c4a78, 0x2c365c][x - 4]);
  for (const y of [11, 19]) b.rect(4, y, 8, 2, 0x2c365c);
  b.oval(8, 6, 5, 5, on ? 0xff5ca8 : 0x59678f);
  b.oval(7, 5, 2.6, 2.6, on ? 0xffc8e8 : 0x8c9cc8);
  b.set(6, 4, 0xffffff);
  b.outline(K);
  if (on) for (let y = 0; y < 14; y++) for (let x = 0; x < 16; x++) if (!b.has(x, y) && Math.hypot(x - 7.5, y - 5.5) < 8) b.px[y * 16 + x] = veil(0xff5ca8, 0.22);
  return { w: POST.w, h: POST.h, px: b.px };
}
