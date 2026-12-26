// Sala a oscuras: todo negro menos un claro alrededor del jugador, que se apaga hacia fuera en escalones tramados.
import Phaser from 'phaser';
import { BIG_ZOOM } from '../../data/hudBig';
import { H, LW } from '../layout';
import { Board } from './board';

/** Lado de cada píxel del dibujo, en unidades del mundo. */
const PX = 2.5;
/** Escalones de sombra entre la luz y la oscuridad. */
const STEPS = 6;

/**
 * Una sola imagen centrada en el jugador y que tapa la pantalla entera esté donde esté: hecha de trozos (un círculo y
 * cuatro rectángulos) se veía la raya donde se juntaban. `alphaAt`: oscuridad a cada distancia, de 0 a `max`.
 */
export function addDarkness(scene: Phaser.Scene, radius: number, max: number, alphaAt: (d: number) => number): Phaser.GameObjects.Image {
  // El doble de lo que se ve, con algo de margen por si el zoom de la sala es menor
  const [w, h] = [LW, H].map((v) => 2 * Math.ceil((v * 1.25) / BIG_ZOOM.boss / PX));
  const n = Math.ceil(radius / PX);
  const key = `oscuridad-${w}-${alphaAt(radius * 0.75).toFixed(2)}`;
  if (!scene.textures.exists(key)) {
    const t = scene.textures.createCanvas(key, w, h)!;
    t.context.fillStyle = `rgba(0,0,0,${max})`;
    t.context.fillRect(0, 0, w, h);
    const hole = t.context.createImageData(n * 2, n * 2);
    const b = new Board(8);
    for (let y = 0; y < n * 2; y++) for (let x = 0; x < n * 2; x++) {
      const k = alphaAt(Math.hypot(x + 0.5 - n, y + 0.5 - n) * PX) / max;
      hole.data[(y * n * 2 + x) * 4 + 3] = Math.round(((k >= 1 ? STEPS : b.step(k * STEPS + 0.5, x, y, STEPS, 1)) / STEPS) * max * 255);
    }
    t.context.putImageData(hole, w / 2 - n, h / 2 - n);
    t.refresh();
    t.setFilter(Phaser.Textures.FilterMode.NEAREST);
  }
  return scene.add.image(0, 0, key).setScale(PX);
}
