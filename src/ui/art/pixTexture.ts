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

/** Baldosa pintada píxel a píxel (board.ts, colores 0xRRGGBB) → textura con la baldosa repetida `nx` × `ny` veces. */
export function tileTexture(scene: Phaser.Scene, key: string, side: number, paint: () => Uint32Array, nx = 1, ny = 1): string {
  if (!scene.textures.exists(key)) {
    const t = scene.textures.createCanvas(key, side * nx, side * ny);
    if (!t) return key;
    const tile = t.context.createImageData(side, side);
    paint().forEach((c, i) => tile.data.set([(c >> 16) & 255, (c >> 8) & 255, c & 255, 255], i * 4));
    for (let x = 0; x < nx; x++) for (let y = 0; y < ny; y++) t.context.putImageData(tile, x * side, y * side);
    t.refresh();
    t.setFilter(Phaser.Textures.FilterMode.NEAREST);
  }
  return key;
}
