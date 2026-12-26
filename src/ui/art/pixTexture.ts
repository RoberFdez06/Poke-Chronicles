// Lienzo de Pix → textura del juego (una vez por clave, sin suavizar).
import Phaser from 'phaser';
import type { Painted } from './board';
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

/** Píxeles de board.ts (0xTTRRGGBB: el byte de arriba es lo transparente) en un lienzo, repetidos `nx` × `ny` veces. */
function paintedTexture(scene: Phaser.Scene, key: string, w: number, h: number, paint: () => Uint32Array, nx: number, ny: number): string {
  if (!scene.textures.exists(key)) {
    const t = scene.textures.createCanvas(key, w * nx, h * ny);
    if (!t) return key;
    const tile = t.context.createImageData(w, h);
    const to = tile.data;
    paint().forEach((c, i) => {
      to[i * 4] = (c >> 16) & 255;
      to[i * 4 + 1] = (c >> 8) & 255;
      to[i * 4 + 2] = c & 255;
      to[i * 4 + 3] = 255 - (c >>> 24);
    });
    for (let x = 0; x < nx; x++) for (let y = 0; y < ny; y++) t.context.putImageData(tile, x * w, y * h);
    t.refresh();
    t.setFilter(Phaser.Textures.FilterMode.NEAREST);
  }
  return key;
}
/** Baldosa cuadrada pintada píxel a píxel (board.ts) → textura con la baldosa repetida `nx` × `ny` veces. */
export const tileTexture = (scene: Phaser.Scene, key: string, side: number, paint: () => Uint32Array, nx = 1, ny = 1) => paintedTexture(scene, key, side, side, paint, nx, ny);
/** Dibujo pintado píxel a píxel, con huecos → textura. Solo se pinta la primera vez que se pide la clave. */
export function boardTexture(scene: Phaser.Scene, key: string, draw: () => Painted): string {
  if (scene.textures.exists(key)) return key;
  const { w, h, px } = draw();
  return paintedTexture(scene, key, w, h, () => px, 1, 1);
}

/**
 * Suelo o pared que se repite, con los píxeles nítidos: Phaser copia la baldosa a una textura suya y la suaviza, así que
 * salía borrosa al lado de lo demás (y en el borde se mezclaba con el lado contrario, una raya de un píxel).
 */
export function addTiled(scene: Phaser.Scene, x: number, y: number, w: number, h: number, key: string): Phaser.GameObjects.TileSprite {
  const t = scene.add.tileSprite(x, y, w, h, key);
  const own = (t as unknown as { fillPattern: Phaser.Renderer.WebGL.Wrappers.WebGLTextureWrapper | null }).fillPattern;
  if (own && scene.renderer.type === Phaser.WEBGL) (scene.renderer as Phaser.Renderer.WebGL.WebGLRenderer).setTextureFilter(own, Phaser.Textures.FilterMode.NEAREST);
  return t;
}
