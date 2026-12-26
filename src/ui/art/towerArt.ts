// Piezas de la Torre: el puesto de suministros, los pinchos del suelo y la columna de luz en reposo. Con pocos efectos se
// quedan quietos. El salón de descanso está en towerHall.ts; la lava y el hielo son los de las arenas (obstacles.ts). Solo
// dibujo: la lógica sigue en GameScene.
import Phaser from 'phaser';
import { lowFx } from '../theme';
import { barrel, crate, css, dark, INK, lite, mix, type Pix, pot } from './pix';
import { pixTexture } from './pixTexture';
import { Q, stageAnim } from './stage';

/** Cambia de dibujo a saltos mientras el objeto exista. */
function flip(scene: Phaser.Scene, im: Phaser.GameObjects.Image, keys: readonly string[], ms: number, from = 0) {
  if (lowFx() || keys.length < 2) return;
  let k = from;
  const ev = scene.time.addEvent({ delay: ms, loop: true, callback: () => im.active && im.setTexture(keys[++k % keys.length]) });
  im.once(Phaser.GameObjects.Events.DESTROY, () => ev.remove());
}

/** Puesto de suministros (centrado en x, y): mesa con mantel, toldo pequeño y, encima, la poción, la llave y la baya. */
export function buildSupplyStall(scene: Phaser.Scene, x: number, y: number): Phaser.GameObjects.Container {
  const key = pixTexture(scene, 'torre-suministros', 150, 96, 75, 62, (p) => {
    crate(p, 42, 2);
    crate(p, 50, 14, 16, 13);
    barrel(p, -52, 20, '#4a6a9a');
    pot(p, -64, 28);
    p.prop(() => {
      for (const px of [-38, 34]) p.box(px, -44, 4, 58, '#8a5630');
      const c = '#3f7f5a';
      p.box(-36, 2, 72, 18, '#a8713c').r(-38, -2, 76, 6, c).r(-38, -2, 76, 1, lite(c, 0.4));
      for (let i = 0; i < 76; i++) p.r(-38 + i, 4, 1, 3 + Math.round(Math.sin(((i % 9) / 9) * Math.PI) * 4), Math.floor(i / 9) % 2 ? '#d6ffd8' : c);
      for (let i = 0; i < 86; i++) {
        const s = Math.floor(i / 9) % 2 ? '#fdf3dc' : c;
        p.r(-43 + i, -52, 1, 10, s).r(-43 + i, -52, 1, 1, lite(s, 0.4)).r(-43 + i, -42, 1, 2 + Math.round(Math.sin(((i % 9) / 9) * Math.PI) * 3), dark(s, 0.18));
      }
      p.box(-44, -55, 88, 4, '#a8713c');
    }, [0, 21, 42]);
    // Poción
    p.prop(() => p.ball(-22, -9, 7, '#b06ad0').r(-24, -19, 5, 5, '#e8e0f4').box(-25, -22, 7, 3, '#8a5a2e').r(-26, -12, 2, 3, '#ffffff'));
    // Llave
    p.prop(() => p.ring(-4, -9, 5, 5, 2, '#ffd34d').r(1, -10, 12, 3, '#ffd34d').r(1, -10, 12, 1, '#fff6d8').r(8, -7, 2, 4, '#e8b84a').r(12, -7, 2, 3, '#e8b84a'));
    // Baya
    p.prop(() => p.ball(25, -8, 7, '#4f8fe0').oval(25, -15, 4, 2, '#3f9d4a').r(25, -18, 1, 3, '#2e7d32'));
  });
  const im = scene.add.image(0, 0, key).setOrigin(0.5, 62 / 96).setScale(Q);
  const c = scene.add.container(x, y, [im]).setDepth(1.6);
  const sparks = stageAnim(scene, x, y, [{ k: 'spark', x: -32, y: -24, w: 66, h: 22, c: 0xfff0a0, n: 5 }], 2.4);
  c.once(Phaser.GameObjects.Events.DESTROY, () => sparks.destroy());
  return c;
}

/** Placa de pinchos de 20 × 20: suben de golpe, aguantan y bajan. `up`: 0 (escondidos) a 3 (fuera del todo). */
function spikePlate(p: Pix, up: number) {
  const c = '#6e7488';
  p.r(0, 0, 20, 20, INK).box(1, 1, 18, 18, c).r(3, 3, 14, 14, dark(c, 0.22)).r(3, 3, 14, 1, dark(c, 0.5)).r(3, 3, 1, 14, dark(c, 0.4));
  for (const [x, y] of [[2, 2], [17, 2], [2, 17], [17, 17]]) p.r(x, y, 1, 1, '#cfd6e6');
  for (const [x, y] of [[7, 8], [13, 8], [7, 15], [13, 15]]) {
    p.oval(x, y, 2, 1, INK);
    if (!up) {
      p.r(x, y - 1, 1, 1, '#aab4c8');
      continue;
    }
    const h = [0, 3, 6, 8][up];
    for (let k = 0; k < h; k++) {
      const half = k < h * 0.45 ? 1 : 0;
      p.r(x - half - 1, y - k, half * 2 + 3, 1, INK).r(x - half, y - k, half * 2 + 1, 1, '#c3cbdc').r(x - half, y - k, 1, 1, '#f4f8ff');
      if (half) p.r(x + 1, y - k, 1, 1, '#7e88a0');
    }
    p.r(x, y - h, 1, 1, '#ffffff');
  }
}
const SPIKE_ORDER = [3, 3, 3, 3, 3, 3, 2, 1, 0, 0, 1, 3];

export interface HazardTile { x: number; y: number }
/** Pinchos en las casillas con centro en `tiles` (de 40 × 40): una placa por casilla, a destiempo. */
export function buildSpikes(scene: Phaser.Scene, tiles: readonly HazardTile[]): Phaser.GameObjects.Container {
  const keys = SPIKE_ORDER.map((up) => pixTexture(scene, `torre-pinchos-${up}`, 20, 24, 0, 4, (p) => spikePlate(p, up)));
  const list = tiles.map((t, n) => {
    const im = scene.add.image(t.x, t.y, keys[0]).setOrigin(0.5, 14 / 24).setScale(Q);
    flip(scene, im, keys, 150, (n * 5) % keys.length);
    return im;
  });
  return scene.add.container(0, 0, list).setDepth(0.5);
}

const BEAM_FRAMES = 6;
/**
 * Columna de luz para subir de piso (en reposo; la subida está en towerFx): disco de piedra con runas y un haz de franjas
 * que suben, con motas. `cx, cy` es el centro de la base; el haz llega a `height` por encima.
 */
export function buildLightColumn(scene: Phaser.Scene, cx: number, cy: number, wall: number, height = 130): Phaser.GameObjects.Container {
  const stone = mix('#8a90a8', css(wall), 0.35);
  const base = pixTexture(scene, `torre-disco-${wall.toString(16)}`, 64, 34, 32, 16, (p) => {
    p.oval(1, 5, 29, 11, '#1a1230', 0.3).oval(0, 3, 29, 11, INK).oval(0, 2, 28, 10, dark(stone, 0.4)).oval(0, 0, 29, 11, INK).oval(0, 0, 28, 10, stone).oval(-1, -1, 26, 8, lite(stone, 0.2)).oval(0, 0, 21, 7, dark(stone, 0.15));
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      p.r(Math.cos(a) * 24 - 1, Math.sin(a) * 8, 2, 1, i % 3 ? '#e8b84a' : '#fff6d8');
    }
    p.oval(0, 0, 15, 5, '#e8b84a').oval(0, 0, 13, 4, '#fff2a8').oval(0, 0, 8, 2, '#ffffff');
  });
  const h = Math.round(height / Q);
  const beams = Array.from({ length: BEAM_FRAMES }, (_, f) => pixTexture(scene, `torre-haz-${h}-${f}`, 32, h, 16, h - 2, (p) => {
    for (let y = 0; y < h - 2; y++) {
      const fade = (1 - y / h) ** 0.8;
      const wob = Math.round(Math.sin(y * 0.22 - (f / BEAM_FRAMES) * Math.PI * 2) * 1.4);
      p.r(-11 + wob, -y, 22 - wob * 2, 1, '#ffd34d', 0.2 * fade).r(-8, -y, 16, 1, '#fff2a8', 0.45 * fade).r(-4, -y, 8, 1, '#ffffff', 0.7 * fade);
      // Franjas que suben
      if ((y + BEAM_FRAMES * 2 - f * 2) % (BEAM_FRAMES * 2) < 2) p.r(-8, -y, 16, 1, '#ffffff', 0.55 * fade);
      p.r(-9 + wob, -y, 1, 1, '#fff6d8', 0.8 * fade).r(8 - wob, -y, 1, 1, '#fff6d8', 0.8 * fade);
    }
  }));
  const beam = scene.add.image(0, 0, beams[0]).setOrigin(0.5, (h - 2) / h).setScale(Q);
  flip(scene, beam, beams, 90);
  const c = scene.add.container(cx, cy, [scene.add.image(0, 0, base).setOrigin(0.5, 16 / 34).setScale(Q), beam]).setDepth(1);
  const motes = stageAnim(scene, cx, cy, [{ k: 'spark', x: -18, y: -h, w: 36, h: h, c: 0xffe48a, n: 6 }], 2.4);
  c.once(Phaser.GameObjects.Events.DESTROY, () => motes.destroy());
  return c;
}
