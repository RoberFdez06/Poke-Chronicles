// El ruedo de la sala del jefe: un círculo de losas de la piedra del bioma alrededor de un suelo gastado, con arañazos y
// grietas de otras peleas. Va debajo del dibujo del tema (arenaRelic.ts). Sin Phaser: se prueba con node --test.
import { mulberry32 } from '../../level/floorGen.ts';
import { Board, clamp, type Painted } from './board.ts';
import { mixColor } from './tint.ts';

export const RING = { w: 440, h: 312 } as const;
export interface RingLook { floor: number; rock: number; rockTop: number }

/** `gold`: el del reto final. */
export function arenaRingPixels(look: RingLook, gold = false): Painted {
  const { w, h } = RING;
  const b = new Board(w, h, true);
  const [cx, cy] = [w / 2, h / 2];
  const [rx, ry] = [w / 2 - 6, h / 2 - 8];
  const n = b.noise(7, 9, 7);
  const m = b.noise(8, 26, 19);
  const body = gold ? 0xb8862c : look.rock;
  const top = gold ? 0xffdc78 : look.rockTop;
  const t = [mixColor(body, 0x080a18, 0.62), mixColor(body, 0x101428, 0.34), body, mixColor(body, top, 0.55), top, mixColor(top, 0xffffff, 0.34)];
  const worn = [mixColor(look.floor, 0x3a2a20, 0.42), mixColor(look.floor, 0x3a2a20, 0.31), mixColor(look.floor, 0x4a3828, 0.22), mixColor(look.floor, 0x6a5440, 0.13)];
  const N = 44;
  const r = mulberry32(19);
  // Alguna losa falta y otras están hundidas
  const kind = Array.from({ length: N }, () => { const v = r(); return v < 0.09 ? 'falta' : v < 0.2 ? 'hundida' : ''; });
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const [ux, uy] = [(x + 0.5 - cx) / rx, (y + 0.5 - cy) / ry];
    const d = Math.hypot(ux, uy);
    if (d > 1.05) continue;
    // Distancia al borde en píxeles, más o menos
    const e = (1 - d) * Math.hypot(rx * ux, ry * uy) / Math.max(0.01, d);
    if (d > 1) {
      const q = b.step((1.05 - d) * 60, x, y, 3, 1);
      if (q) b.set(x, y, 0x0a0c18, q * 0.1);
      continue;
    }
    const a = (Math.atan2(uy, ux) / (Math.PI * 2) + 1) % 1;
    const i = Math.floor(a * N);
    const f = a * N - i;
    const arc = (Math.PI * (rx + ry)) / N;
    const side = Math.min(f, 1 - f) * arc;
    const band = e < 15;
    if (band && kind[i] !== 'falta') {
      const sunk = kind[i] === 'hundida' ? 1 : 0;
      if (e < 1.2 || e > 13.6 || side < 1) { b.set(x, y, t[0]); continue; }
      const lit = e < 2.6 ? (uy < 0.1 ? 1.2 : -0.8) : e > 12.2 ? (uy < 0 ? -1 : 0.9) : side < 2 ? (f < 0.5 === ux * uy < 0 ? 0.8 : -0.6) : 0;
      const own = (b.speck(i, 3, 5) - 0.5) * 1.3;
      const g = m(x, y) > 0.7 ? 0.7 : m(x, y) < 0.27 ? -0.8 : 0;
      b.set(x, y, t[clamp(Math.round(2.9 + lit + own + g - sunk * 1.3), 1, 5)]);
      continue;
    }
    // Dentro: tierra pisada, más oscura junto a las losas y con los bordes comidos hacia el centro
    const edge = band ? 0 : e - 15;
    const v = b.step((n(x, y) * 0.6 + m(x, y) * 0.4) * 5 - 0.8 - (edge < 6 ? 1.2 : 0), x, y, 3, 0.7);
    const fade = b.step(clamp(1.2 - Math.max(0, edge - 20) / 90, 0.36, 1) * 5, x, y, 5, 1);
    b.set(x, y, worn[v], fade * 0.18);
  }
  // Segundo anillo, fino, tallado en el suelo
  for (let k = 0; k < 1500; k++) {
    const a = (k / 1500) * Math.PI * 2;
    if (b.speck(Math.floor(k / 26), 1, 9) < 0.16) continue;
    const [px, py] = [cx + Math.cos(a) * (rx - 30), cy + Math.sin(a) * (ry - 28)];
    b.set(px, py, gold ? 0xd8a040 : worn[0]);
    b.set(px, py + 1, mixColor(look.floor, 0xffffff, 0.2), 0.45);
  }
  // Zarpazos de tres uñas y grietas
  for (let k = 0; k < 9; k++) {
    const a = r() * Math.PI * 2;
    const q = 0.3 + r() * 0.45;
    const [x0, y0] = [cx + Math.cos(a) * rx * q, cy + Math.sin(a) * ry * q];
    const s = r() < 0.5 ? 1 : -1;
    if (k < 5) for (let c = 0; c < 3; c++) for (let j = 0; j < 17 - Math.abs(c - 1) * 5; j++) {
      const [px, py] = [x0 + c * 6 + s * j * 0.8, y0 + j * 0.9 + c * 1.5];
      b.rect(px, py, j < 3 || j > 12 ? 1 : 2, 1, worn[0]);
      b.set(px + 2, py + 1, mixColor(look.floor, 0xffffff, 0.25), 0.5);
    } else for (let j = 0, [px, py] = [x0, y0]; j < 26; j++) {
      b.set(px, py, worn[0]);
      px += b.speck(j, k, 3) < 0.7 ? s : 0;
      if (b.speck(k, j, 4) < 0.6) py++;
    }
  }
  return { w, h, px: b.px };
}
