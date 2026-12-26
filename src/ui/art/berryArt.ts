// El huerto en pantalla: bancal, mata y bayas (dibujos de gardenPixels.ts). Las matas se mecen, las que crecen se riegan
// y las maduras sueltan destellos. Con pocos efectos todo queda quieto. Solo dibujo.
import Phaser from 'phaser';
import type { GardenBerryId, Plot } from '../../data/berries';
import { GARDEN_BERRIES } from '../../data/berries';
import { lowFx } from '../theme';
import { BED_SIZE, bedPixels, berryPixels, PLANT_FOOT, PLANT_SIZE, plantPixels, stageOf } from './gardenPixels';
import { boardTexture } from './pixTexture';
import { lightOf } from './tint';

const U = 1.5;

/** Parcela completa; (cx, bottom) es el centro del canto de abajo del bancal. */
export function addGardenPlot(scene: Phaser.Scene, cx: number, bottom: number, plot: Plot | null, ripe: boolean): Phaser.GameObjects.Container {
  const need = plot ? GARDEN_BERRIES[plot.berry].growRuns : 1;
  const stage = plot ? (ripe ? 3 : stageOf(plot.runs, need)) : 0;
  const wet = !!plot && !ripe;
  const bed = scene.add.image(0, 0, boardTexture(scene, `huerto-bancal-${wet ? 1 : 0}`, () => bedPixels(wet))).setOrigin(0.5, 1).setScale(U);
  const c = scene.add.container(cx, bottom, [bed]);
  const soil = -(BED_SIZE[1] - 14) * U;
  if (!plot) return c;
  const plant = scene.add.image(0, soil, boardTexture(scene, `huerto-${plot.berry}-${stage}`, () => plantPixels(plot.berry, stage as 0 | 1 | 2 | 3))).setOrigin(0.5, PLANT_FOOT / PLANT_SIZE[1]).setScale(U);
  const fx = scene.add.graphics();
  c.add([plant, fx]);
  if (lowFx()) return c;
  const light = lightOf(GARDEN_BERRIES[plot.berry].color);
  const t0 = scene.time.now - cx * 7;
  const ev = scene.time.addEvent({ delay: 60, loop: true, callback: () => {
    const t = scene.time.now - t0;
    plant.setAngle(Math.sin(t / 700) * (stage > 1 ? 1.4 : 3));
    fx.clear();
    if (ripe) {
      for (let k = 0; k < 5; k++) {
        const f = (t / 1700 + k * 0.21) % 1;
        const s = Math.round(Math.sin(f * Math.PI) * 3) * U;
        const [x, y] = [Math.round(Math.sin(k * 2.3 + 0.4) * 24) * U, soil - Math.round(16 + Math.abs(Math.cos(k * 1.9)) * 26) * U];
        fx.fillStyle(k % 2 ? light : 0xfff3b0, 0.95).fillRect(x - s, y, s * 2 + U, U).fillRect(x, y - s, U, s * 2 + U);
        fx.fillStyle(0xffffff, 1).fillRect(x, y, U, U);
      }
      return;
    }
    // Lluvia fina de la regadera, con su salpicón en la tierra
    for (let k = 0; k < 9; k++) {
      const f = (t / 850 + k * 0.37) % 1;
      const x = Math.round(((k * 29) % 86) - 43) * U;
      if (f < 0.8) fx.fillStyle(0x9ad8ff, 0.75).fillRect(x, soil - 84 + Math.round((f / 0.8) * 52) * U, U, U * 3);
      else fx.fillStyle(0xd8f0ff, (1 - f) * 4).fillRect(x - U * 2, soil - U * 2, U, U).fillRect(x + U * 2, soil - U * 2, U, U).fillRect(x - U, soil, U * 3, U);
    }
  } });
  c.once(Phaser.GameObjects.Events.DESTROY, () => ev.remove());
  return c;
}

/** Icono de una baya para la lista de semillas; se mece un poco. */
export function addBerryIcon(scene: Phaser.Scene, id: GardenBerryId, x: number, y: number): Phaser.GameObjects.Image {
  const im = scene.add.image(x, y, boardTexture(scene, `baya-${id}`, () => berryPixels(id))).setScale(U);
  if (!lowFx()) scene.tweens.add({ targets: im, angle: { from: -5, to: 5 }, duration: 1300, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  return im;
}
