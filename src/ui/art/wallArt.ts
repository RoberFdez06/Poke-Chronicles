// Luces de las paredes de las salas, píxel a píxel: la antorcha y su llama, el farol y el charco de luz que dejan en el suelo
// (las paredes, en roomWalls.ts). Sin Phaser: se prueba con node --test.
import { Board, CLEAR, type Painted, veil } from './board.ts';

type Ramp = readonly number[];
const K = 0x151b28;

const TORCH = ['..kkkkkkkk..', '.kiIIIIIIik.', '.kkiiiiiikk.', '..kkkkkkkk..', '...kwWwdk...', '...kwWwdk...', '..kkkkkkkk..', '..kiIIIiik..', '..kkkkkkkk..', '...kwwddk...', '...kwwddk...', '....kddk....', '.....kk.....'];
const LAMP = ['.....kk.....', '....kiik....', '...kiIIik...', '..kiIIIIik..', '.kkkkkkkkkk.', '..kyYYYYyk..', '..kyYWWYyk..', '..kYWWWWYk..', '..kYWWWWYk..', '..kyYWWYyk..', '..kyYYYYyk..', '.kkkkkkkkkk.', '..kiIIIIik..', '...kiiiik...', '....kkkk....', '.....ii.....', '.....ii.....', '.....kk.....'];

export type WallProp = 'torch' | 'lamp';
/** El palo de la antorcha (sin llama) o el farol. */
export function wallPropPixels(what: WallProp): Painted {
  const art = what === 'torch' ? TORCH : LAMP;
  const b = new Board(art[0].length, art.length);
  b.px.fill(CLEAR);
  b.stamp(0, 0, art, what === 'torch' ? { k: K, i: 0x555f74, I: 0x8c98ae, w: 0x8a5a36, W: 0xb47c4c, d: 0x5e3a24 } : { k: K, i: 0x4a5468, I: 0x8c98ae, y: 0xf0a030, Y: 0xffd860, W: 0xfffbe0 });
  return { w: b.s, h: b.h, px: b.px };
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
