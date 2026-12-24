// Lienzo de Pix → textura del juego (una vez por clave, sin suavizar).
import Phaser from 'phaser';
import { Pix } from './pix';

/** (ox, oy): dónde cae el (0, 0) del dibujo dentro del lienzo. */
export function pixTexture(scene: Phaser.Scene, key: string, w: number, h: number, ox: number, oy: number, draw: (p: Pix) => void): string {
  if (!scene.textures.exists(key)) {
    const t = scene.textures.createCanvas(key, w, h);
    if (!t) return key;
    t.context.setTransform(1, 0, 0, 1, ox, oy);
    draw(new Pix(t.context, w, h));
    t.context.setTransform(1, 0, 0, 1, 0, 0);
    t.refresh();
    t.setFilter(Phaser.Textures.FilterMode.NEAREST);
  }
  return key;
}
