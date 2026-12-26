// Arte suelto del mundo: la Poké Ball del HUD y la insignia de la cadena shiny.
// Con pocos efectos todo queda quieto. Solo dibujo: la lógica sigue en GameScene y las escenas.
import Phaser from 'phaser';
import { lowFx } from '../theme';
import { lightOf } from './pixelFx';

const OUT = 0x18202c;
const PX = 4;
const px = (g: Phaser.GameObjects.Graphics, x: number, y: number, c: number, a = 1, w = PX, h = PX) => g.fillStyle(c, a).fillRect(x, y, w, h);

/** Poké Ball del HUD (centro x, y; radio r ≈ 14). `caught` pone una marca dorada: ya capturaste en este piso. */
export function drawBallIcon(g: Phaser.GameObjects.Graphics, x: number, y: number, alpha: number, caught = false, r = 14) {
  const s = 2;
  for (let dy = -r; dy <= r; dy += s) {
    for (let dx = -r; dx <= r; dx += s) {
      const d = Math.hypot(dx, dy);
      if (d > r) continue;
      const top = dy < -1;
      const band = Math.abs(dy) <= 2;
      const rim = d > r - 3;
      let c = top ? 0xe8423c : 0xf4f4f4;
      if (band || rim) c = OUT;
      else if (top && dx < -2 && dy < -3 && d < r - 5) c = lightOf(0xe8423c);
      else if (!top && dx > 2 && dy > 3) c = 0xc8c8c8;
      px(g, x + dx, y + dy, c, alpha, s, s);
    }
  }
  px(g, x - 4, y - 4, OUT, alpha, 8, 8);
  px(g, x - 2, y - 2, caught ? 0xffd34d : 0xffffff, alpha, 4, 4);
  px(g, x - 9, y - 9, 0xffffff, alpha * 0.8, 3, 3);
}

/** Insignia de la cadena shiny: estrella pixelada dorada con el número (dibuja la estrella; el texto lo pone la escena). */
export function drawShinyBadge(g: Phaser.GameObjects.Graphics, x: number, y: number, t = 0) {
  const spin = lowFx() ? 0 : Math.sin(t / 300);
  const col = 0xffd34d;
  for (const [dx, dy, w, h] of [[-2, -10, 4, 20], [-10, -2, 20, 4], [-6, -6, 12, 12]] as const) {
    px(g, x + dx - 1, y + dy - 1, OUT, 1, w + 2, h + 2);
  }
  for (const [dx, dy, w, h] of [[-2, -10, 4, 20], [-10, -2, 20, 4], [-6, -6, 12, 12]] as const) px(g, x + dx, y + dy, col, 1, w, h);
  px(g, x - 2, y - 2, 0xffffff, 0.7 + 0.3 * spin, 4, 4);
}
