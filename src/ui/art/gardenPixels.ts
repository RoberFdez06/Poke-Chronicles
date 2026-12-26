// El huerto, píxel a píxel (sin Phaser): el bancal de madera, cada mata según lo crecida que está y las tres bayas. Los
// monta y los mueve berryArt.ts.
import type { GardenBerryId } from '../../data/berries.ts';
import { mulberry32 } from '../../level/floorGen.ts';
import { Board, clamp, type Painted } from './board.ts';
import { crown, FOREST, FOREST_COLD, FOREST_WARM, type Leaf } from './outsideArt.ts';
import { mixColor } from './tint.ts';

const K = 0x161226;
const out = (b: Board): Painted => ({ w: b.s, h: b.h, px: b.px });

interface Look { t: readonly number[]; leaf: Leaf; stem: number }
const LOOK: Readonly<Record<GardenBerryId, Look>> = {
  aranja: { t: [0x16245c, 0x2648a0, 0x3f78d8, 0x68a4f4, 0xa8d4ff, 0xffffff], leaf: FOREST, stem: 0x4a7a34 },
  gonlan: { t: [0x2c1a58, 0x543a98, 0x8462cc, 0xac90ec, 0xd8c4ff, 0xffffff], leaf: FOREST_COLD, stem: 0x3a6a4a },
  aslac: { t: [0x1c4a1c, 0x3a842c, 0x68b83c, 0x9cde54, 0xd8f890, 0xffffff], leaf: FOREST_WARM, stem: 0x5a7a30 },
};

export const BERRY_SIZE = [24, 28] as const;
/** La baya centrada en (cx, cy) con radio `r`; `ripe` false: aún verde. */
function berry(b: Board, id: GardenBerryId, cx: number, cy: number, r: number, ripe = true) {
  const L = LOOK[id];
  const T = ripe ? L.t : L.t.map((c, i) => mixColor(c, [0x24401c, 0x3c6a28, 0x5c9438, 0x84bc50, 0xb8e07c, 0xffffff][i], 0.72));
  const inside = (x: number, y: number) => {
    if (id === 'aranja') return Math.hypot(x, y * 1.05) <= 1;
    if (id === 'gonlan') return Math.hypot(x * 1.16, y * 0.92) <= 1 + 0.12 * Math.max(0, Math.cos(Math.atan2(y, x) * 8)) ** 3;
    return y <= 0 ? Math.hypot(x * 0.94, y) <= 1 : Math.abs(x) <= Math.cos((y / 1.42) * (Math.PI / 2)) ** 0.8 * 1.06 && y <= 1.4;
  };
  const m = Math.ceil(r * 1.6);
  const at = (px: number, py: number) => inside((px + 0.5 - cx) / r, (py + 0.5 - cy) / r);
  for (let py = Math.floor(cy - m); py <= cy + m; py++) for (let px = Math.floor(cx - m); px <= cx + m; px++) {
    if (!at(px, py)) {
      if (at(px + 1, py) || at(px - 1, py) || at(px, py + 1) || at(px, py - 1)) b.set(px, py, K);
      continue;
    }
    const [x, y] = [(px + 0.5 - cx) / r, (py + 0.5 - cy) / r];
    let k = 2.6 - x * 1.1 - y * 1.3;
    if (id === 'aranja') {
      // Gajos: surcos que se juntan arriba y abajo
      const g = Math.abs(((Math.asin(clamp(x / Math.sqrt(Math.max(0.02, 1 - y * y)), -1, 1)) / Math.PI) * 5 + 10.5) % 1 - 0.5);
      if (g < 0.1 && r > 5) k -= 1.1;
    } else if (id === 'gonlan') {
      if (r > 5 && (px * 3 + py * 5) % 11 === 0) k += 1.6;
      else if (r > 5 && (px * 3 + py * 5 + 3) % 11 === 0) k -= 1.2;
    } else if (r > 5 && Math.abs(Math.sin(x * 5.2 + 0.6)) > 0.9 && y > -0.5) k += 1.3;
    b.set(px, py, T[b.step(k, px, py, 4, 0.5)]);
  }
  const s = Math.max(1, Math.round(r / 5));
  b.rect(Math.round(cx - r * 0.5), Math.round(cy - r * 0.56), s + (r > 5 ? 1 : 0), s, T[5]);
}

/** Una baya suelta, con su rabito y sus hojas. */
export function berryPixels(id: GardenBerryId): Painted {
  const b = new Board(...BERRY_SIZE, true);
  const [d, m, l] = [LOOK[id].leaf.t[1], LOOK[id].leaf.t[3], LOOK[id].leaf.t[5]];
  berry(b, id, 12, id === 'aslac' ? 14 : 17, id === 'aslac' ? 8.5 : 9);
  const pal = { k: K, d, m, l, s: 0x7a5230, S: 0xa8784a };
  if (id === 'aranja') b.stamp(4, 1, ['......kk........', '...kkkSskkkk....', '..klllkskmlmk...', '.kllmmkkkmmmdk..', 'klmmmdkmkdmmmdk.', '.kkddkmmmkddkkk.', '...kkkdddkkk....', '.....kkkk.......'], pal);
  else if (id === 'gonlan') b.stamp(5, 0, ['......kk......', '......kSsk....', '..kkkk.kSk....', '.kllmmkkSkkk..', 'kllmmmdksklmk.', '.kdddddkskmmdk', '..kkkkkkkkddk.', '....kkkkkkkk..'], pal);
  else b.stamp(2, 0, ['.........kSk........', '...kkkk..kSk..kkkk..', '.kkllllkkkSkkkllmmkk', 'kllmmmmmmkskmmmmmmdk', '.kddmmmmmdkdmmmmddk.', '..kkkddddkkkddddkk..', '.....kkkk...kkkk....'], pal);
  return out(b);
}

export const PLANT_SIZE = [64, 56] as const;
/** Altura de la tierra en el lienzo de la mata. */
export const PLANT_FOOT = 52;
export type Stage = 0 | 1 | 2 | 3;
/** Cómo se ve una plantación: recién sembrada, brote, mata con bayas verdes y mata con las bayas hechas. */
export const stageOf = (runs: number, need: number): Stage => (runs >= need ? 3 : runs <= 0 ? 0 : runs / need < 0.6 ? 1 : 2);

export function plantPixels(id: GardenBerryId, stage: Stage): Painted {
  const b = new Board(...PLANT_SIZE, true);
  const { leaf, stem } = LOOK[id];
  const [d, m, l, h] = [leaf.t[1], leaf.t[3], leaf.t[4], leaf.t[6]];
  const F = PLANT_FOOT;
  const line = (x0: number, y0: number, x1: number, y1: number, w = 1) => {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * 1.5;
    for (let i = 0; i <= n; i++) {
      const [x, y] = [x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n];
      b.rect(Math.round(x) - 1, Math.round(y), w + 2, 1, K);
    }
    for (let i = 0; i <= n; i++) {
      const [x, y] = [x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n];
      b.rect(Math.round(x), Math.round(y), w, 1, stem);
      b.set(Math.round(x), Math.round(y), mixColor(stem, 0xe8ffa0, 0.35));
    }
  };
  const two = (x: number, y: number) => b.stamp(x - 9, y - 6, ['..kkk.......kkk...', '.klllkk...kklhhk..', 'kllmmmmk.kmmmllhk.', '.kddmmmmkmmmmddk..', '..kkkddmmmddkkk...', '.....kkkmkkk......'], { k: K, d, m, l, h });
  // Montoncito de tierra recién removida
  b.oval(32, F, 13, 3, 0x2a1810);
  b.oval(32, F - 1, 12, 2, 0x6a4426);
  b.oval(30, F - 2, 6, 1, 0x8e6238);
  if (stage === 0) {
    line(32, F - 2, 32, F - 6);
    b.stamp(27, F - 11, ['..kk.kkk..', '.klmkmlhk.', '..kmmmmk..', '...kkkk...'], { k: K, m, l, h });
    return out(b);
  }
  if (stage === 1) {
    line(32, F - 2, 31, F - 17);
    two(32, F - 9);
    two(31, F - 17);
    return out(b);
  }
  // Mata: tallos que se abren y copas de hojas; las bayas cuelgan por delante
  line(32, F - 2, 32, F - 18, 2);
  line(32, F - 8, 20, F - 18);
  line(33, F - 8, 45, F - 18);
  const big = stage === 3;
  const r = mulberry32(id.length * 31 + 7);
  for (const [x, y, s] of [[32, F - 32, big ? 12 : 9.5], [18, F - 21, big ? 11 : 9], [46, F - 21, big ? 11 : 9], [32, F - 19, big ? 10 : 8]] as const) crown(b, x, y, s, leaf, Math.floor(r() * 999));
  const hang = big ? [[17, F - 14, 5.6], [47, F - 14, 5.6], [32, F - 12, 6.4], [25, F - 28, 5], [40, F - 29, 5]] : [[19, F - 15, 3.4], [45, F - 15, 3.4], [32, F - 13, 3.6]];
  for (const [x, y, s] of hang) berry(b, id, x, y, s, big);
  return out(b);
}

/** Bancal de tablas con la tierra dentro; `wet`: regada. */
export const BED_SIZE = [112, 34] as const;
export function bedPixels(wet: boolean): Painted {
  const [w, h] = BED_SIZE;
  const b = new Board(w, h, true);
  const n = b.noise(7, 30, 12);
  const S = wet ? [0x1e120c, 0x3a2416, 0x4e321e, 0x644428, 0x7a5634] : [0x2a1a10, 0x543420, 0x70492c, 0x8c6040, 0xa87a54];
  const W = [0x3a2212, 0x6a4224, 0x94613a, 0xbc8650, 0xe0b078];
  b.rect(3, h - 2, w - 6, 2, 0x05060e, 0.35);
  b.rect(1, 2, w - 2, h - 4, K);
  // Tierra con surcos
  for (let y = 4; y < 20; y++) for (let x = 4; x < w - 4; x++) {
    const row = (y - 4 + Math.round(Math.sin(x * 0.22) * 0.8)) % 5;
    const k = 2.2 + (n(x, y) - 0.5) * 2 + (row === 0 ? -1.4 : row === 1 ? 0.8 : 0) + (y < 7 ? -1.1 : 0);
    b.set(x, y, S[b.step(k, x, y, 4, 0.7)]);
  }
  for (let i = 0; i < 34; i++) {
    const [x, y] = [6 + Math.floor(b.speck(i, 3, 5) * (w - 14)), 7 + Math.floor(b.speck(i, 9, 6) * 11)];
    b.set(x, y, i % 4 ? S[4] : wet ? 0x9ac4e8 : 0xb8b0a8);
    b.set(x, y + 1, S[0]);
  }
  // Tablas: la de atrás, las de los lados y la de delante con vetas y clavos
  const plank = (x: number, y: number, pw: number, ph: number, seed: number) => {
    for (let j = 0; j < ph; j++) for (let i = 0; i < pw; i++) {
      const v = b.speck(Math.floor((x + i) / 5), y + j, seed);
      b.set(x + i, y + j, W[j === 0 ? 4 : j === ph - 1 ? 1 : v > 0.72 ? 3 : v < 0.2 ? 1 : 2]);
    }
  };
  plank(2, 3, w - 4, 2, 2);
  plank(2, 3, 3, 17, 3);
  plank(w - 5, 3, 3, 17, 4);
  b.rect(1, 19, w - 2, 1, K);
  plank(2, 20, w - 4, 6, 5);
  b.rect(2, 26, w - 4, 1, W[0]);
  plank(2, 27, w - 4, 4, 6);
  for (const x of [5, w - 7]) for (const y of [22, 28]) b.stamp(x, y, ['wg', 'gk'], { w: 0xffffff, g: 0x9aa4b8, k: K });
  return out(b);
}
