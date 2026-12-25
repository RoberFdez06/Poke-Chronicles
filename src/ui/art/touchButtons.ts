// Botones táctiles de la partida en pixel art: marco de metal de 24×24 con esquinas en escalera, cuerpo abombado del
// color de cada botón y su icono propio (touchIcons.ts) en el centro. Tres estados por botón: normal, pulsado (marco de
// oro, la luz al revés y el icono un píxel más abajo) y apagado (azul gris, para la recarga o sin cargas).
// Se hornean una vez como texturas de 1 px por celda y se escalan con NEAREST.
import Phaser from 'phaser';
import type { PadButton } from '../../data/touchPad';
import { TOUCH_BTN_COLOR, TOUCH_ICONS, greyOf, shade } from './touchIcons';

/** Lado del marco en celdas. */
export const TOUCH_FRAME = 24;
export type TouchBtnState = 'up' | 'down' | 'off';

export const touchBtnKey = (id: PadButton, s: TouchBtnState) => `tbtn-${id}-${s}`;

function bake(scene: Phaser.Scene, id: PadButton, state: TouchBtnState) {
  const key = touchBtnKey(id, state);
  if (scene.textures.exists(key)) return;
  const N = TOUCH_FRAME;
  const hue = TOUCH_BTN_COLOR[id];
  const base = state === 'off' ? 0x2c3558 : state === 'down' ? shade(hue, -0.25) : hue;
  // Marco de metal como el resto de la interfaz; pulsado, de oro
  const [hi, mid, lo] = state === 'down' ? [0xfffbd0, 0xf6b93c, 0xa8641c] : state === 'off' ? [0x8f9cc8, 0x59678f, 0x343e64] : [0xe4ecff, 0x8ea2d8, 0x4a5890];
  const g = scene.make.graphics({}, false);
  const px = (x: number, y: number, c: number) => g.fillStyle(c, 1).fillRect(x, y, 1, 1);
  /** Cuánto de metido está un píxel (0: contorno), con las esquinas en escalera. */
  const depth = (x: number, y: number) => {
    const [cx, cy] = [Math.min(x, N - 1 - x), Math.min(y, N - 1 - y)];
    return Math.min(cx, cy, cx + cy - 3);
  };
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const d = depth(x, y);
      if (d < 0) continue;
      const lit = x + y < N;
      if (d === 0) px(x, y, 0x07060f);
      else if (d === 1) px(x, y, lit ? hi : lo);
      else if (d === 2) px(x, y, mid);
      else if (d === 3) px(x, y, 0x07060f);
      else {
        // Cuerpo abombado: luz arriba, sombra abajo, con la frontera tramada
        const v = (y - 4) / (N - 9) + ((x + y) % 2 ? 0.05 : -0.05);
        const t = state === 'down' ? 1 - v : v;
        px(x, y, d === 4 && (state === 'down' ? !lit : lit) ? shade(base, 0.45) : t < 0.32 ? shade(base, 0.18) : t < 0.7 ? base : shade(base, -0.22));
      }
    }
  const icon = TOUCH_ICONS[id];
  const iw = icon.rows[0].length;
  const ih = icon.rows.length;
  const ox = Math.floor((N - iw) / 2);
  const oy = Math.floor((N - ih) / 2) + (state === 'down' ? 1 : 0);
  icon.rows.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) {
      const ch = row[i];
      if (ch === '.') continue;
      const c = icon.palette[ch];
      px(ox + i, oy + j, state === 'off' && ch !== 'k' ? greyOf(c) : c);
    }
  });
  g.generateTexture(key, N, N);
  g.destroy();
  scene.textures.get(key).setFilter(Phaser.Textures.FilterMode.NEAREST);
}

/** Crea (una vez) las texturas de todos los botones táctiles. */
export function bakeTouchButtons(scene: Phaser.Scene) {
  for (const id of Object.keys(TOUCH_ICONS) as PadButton[]) for (const s of ['up', 'down', 'off'] as const) bake(scene, id, s);
}
