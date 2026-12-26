// La cacería legendaria en la sala: la guarida (el dibujo es de lairPixels.ts; aquí late la luz, sube el polvo y se
// arrastra la niebla), la columna de luz que revela al legendario y las pistas del rastro. Con pocos efectos queda
// quieta. Solo dibujo: la lógica sigue en GameScene.
import Phaser from 'phaser';
import { typeColor } from '../../data/types';
import { lowFx, pixOval } from '../theme';
import { starBurst } from './combatFx';
import { type Clue, CLUE_FOOT, CLUE_SIZE, cluePixels, lairGlowPixels, lairPixels } from './lairPixels';
import { animate, pixRing } from './pixelFx';
import { boardTexture } from './pixTexture';
import { beacon } from './strokes';
import { lightOf, mixColor } from './tint';

/** Unidades del mundo por píxel del dibujo, como en el suelo de las salas. */
const GP = 1.25;
const snap = (v: number) => Math.round(v / GP) * GP;

/** Monta la guarida en el centro de la sala (debajo de todo). Devuelve el objeto para borrarlo al salir. */
export function buildLegendLair(scene: Phaser.Scene, cx: number, cy: number, type: string, depth = 1.3): Phaser.GameObjects.Container {
  const color = typeColor(type);
  const base = scene.add.image(0, 0, boardTexture(scene, `guarida-${type}`, () => lairPixels(type))).setScale(GP);
  const glow = scene.add.image(0, 0, boardTexture(scene, `guarida-luz-${type}`, () => lairGlowPixels(type))).setScale(GP);
  const g = scene.add.graphics();
  const c = scene.add.container(cx, cy, [base, glow, g]).setDepth(depth);
  if (lowFx()) return c;
  const light = lightOf(color);
  const mist = mixColor(0xe4eaf6, color, 0.2);
  const t0 = scene.time.now;
  const draw = () => {
    const t = scene.time.now - t0;
    glow.setAlpha(0.8 + 0.2 * Math.sin(t / 420));
    g.clear();
    // Bancos de niebla que dan la vuelta al claro
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * Math.PI * 2 + t / 11000;
      const [x, y] = [Math.cos(a) * 232, Math.sin(a) * 136];
      const w = 44 + (k % 3) * 18 + Math.sin(t / 900 + k) * 8;
      for (const [dx, dy, s] of [[0, 0, 1], [-w * 0.3, 5, 0.62], [w * 0.34, -4, 0.55]]) pixOval(g.fillStyle(mist, 0.1 + 0.03 * Math.sin(t / 700 + k)), snap(x + dx), snap(y + dy), snap(w * s) * 1.6, 15 * s, GP);
    }
    // Motas que salen del nido y se apagan
    for (let k = 0; k < 18; k++) {
      const f = (t / 2600 + k * 0.137) % 1;
      const [x, y] = [Math.sin(k * 2.4 + f * 1.4) * (26 + ((k * 13) % 92)), Math.cos(k * 1.7) * 44 - f * 100];
      const s = f < 0.6 ? GP * 2 : GP;
      g.fillStyle(k % 3 ? light : 0xffffff, 0.9 * (1 - f)).fillRect(snap(x), snap(y), s, s);
      if (k % 4 === 0) g.fillStyle(light, 0.4 * (1 - f)).fillRect(snap(x) - GP * 2, snap(y), GP * 6, s).fillRect(snap(x), snap(y) - GP * 2, s, GP * 6);
    }
  };
  draw();
  const ev = scene.time.addEvent({ delay: 60, loop: true, callback: draw });
  c.once(Phaser.GameObjects.Events.DESTROY, () => ev.remove());
  return c;
}

/** Columna de luz que baja sobre el legendario y lo revela (una vez, al entrar). Con pocos efectos, nada. */
export function legendReveal(scene: Phaser.Scene, x: number, y: number, color: number, depth = 8) {
  if (lowFx()) return;
  const base = y + 44;
  animate(scene, depth, 1500, (g, k, t) => {
    const grow = Phaser.Math.Easing.Cubic.Out(Math.min(1, k / 0.22));
    beacon(g, x, base, 620 * grow, 118, color, t * 1.6, k > 0.6 ? 1 - (k - 0.6) / 0.4 : 1);
  });
  scene.time.delayedCall(320, () => {
    pixRing(scene, x, base, 130, lightOf(color), 560, depth - 1);
    starBurst(scene, x, y, 0xffffff, 9, 1.3, depth + 1);
  });
  scene.time.delayedCall(620, () => pixRing(scene, x, base, 210, color, 700, depth - 1));
}

/** Pista del rastro: huellas en la tierra, una mata que se agita o una pluma dorada que flota. */
export function buildClue(scene: Phaser.Scene, x: number, y: number, kind: Clue, depth = 3): Phaser.GameObjects.Container {
  const halo = scene.add.graphics();
  const im = scene.add.image(0, 0, boardTexture(scene, `pista-${kind}`, () => cluePixels(kind))).setScale(GP).setOrigin(0.5, CLUE_FOOT / CLUE_SIZE[1]);
  im.y = (CLUE_FOOT - CLUE_SIZE[1] / 2) * GP;
  const foot = im.y;
  const fx = scene.add.graphics();
  const c = scene.add.container(x, y, [halo, im, fx]).setDepth(depth);
  const paint = (t: number) => {
    const still = lowFx();
    const pulse = still ? 0.8 : 0.65 + 0.35 * Math.sin(t / 300);
    halo.clear();
    for (const [w, a] of [[104, 0.09], [76, 0.13], [48, 0.16]]) pixOval(halo.fillStyle(0xffd34d, a * pulse), 0, 4, w, w * 0.72, GP);
    fx.clear();
    if (kind === 'ruido') {
      // Se agita a ratos y suelta arcos de sonido
      const shake = !still && t % 1700 < 520;
      im.setX(shake ? Math.round(Math.sin(t / 24)) * GP : 0);
      for (let k = 0; k < 3; k++) for (const s of [-1, 1]) {
        const f = still ? 0.3 + k * 0.25 : (t / 1000 + k / 3) % 1;
        const r = 24 + f * 22;
        for (let a = -0.62; a <= 0.62; a += 0.07) fx.fillStyle(0xbfe8ff, 0.9 * (1 - f)).fillRect(snap(s * Math.cos(a) * r), snap(Math.sin(a) * r - 6), GP * 2, GP * 2);
      }
    } else if (kind === 'pluma' && !still) im.setY(foot - 4 - Math.sin(t / 520) * 4).setAngle(Math.sin(t / 740) * 5);
    // Destellos
    for (let k = 0; k < 4; k++) {
      const f = still ? 0.5 : (t / 1500 + k * 0.27) % 1;
      const s = Math.round(Math.sin(f * Math.PI) * 4) * GP;
      const [px, py] = [snap(Math.sin(k * 2.7 + 1) * 26), snap(Math.cos(k * 3.9) * 18 - 2)];
      fx.fillStyle(0xfff0a8, 1).fillRect(px - s, py, s * 2 + GP, GP).fillRect(px, py - s, GP, s * 2 + GP);
      fx.fillStyle(0xffffff, 1).fillRect(px, py, GP, GP);
    }
  };
  paint(0);
  if (!lowFx()) {
    const t0 = scene.time.now;
    const ev = scene.time.addEvent({ delay: 60, loop: true, callback: () => paint(scene.time.now - t0) });
    c.once(Phaser.GameObjects.Events.DESTROY, () => ev.remove());
  }
  return c;
}
