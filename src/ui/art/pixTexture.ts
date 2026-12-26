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
function paintedTexture(scene: Phaser.Scene, key: string, w: number, h: number, px: Uint32Array, nx: number, ny: number): string {
  // El lienzo se pinta antes de dárselo al juego: así sube a la gráfica una vez y no dos (vacío y pintado)
  const canvas = Phaser.Display.Canvas.CanvasPool.create(scene.textures, w * nx, h * ny, Phaser.CANVAS, true);
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const tile = ctx.createImageData(w, h);
  const to = new Uint32Array(tile.data.buffer);
  for (let i = 0; i < px.length; i++) {
    const c = px[i];
    to[i] = ((255 - (c >>> 24)) << 24) | ((c & 255) << 16) | (c & 0xff00) | ((c >> 16) & 255);
  }
  for (let x = 0; x < nx; x++) for (let y = 0; y < ny; y++) ctx.putImageData(tile, x * w, y * h);
  scene.textures.addCanvas(key, canvas)?.setFilter(Phaser.Textures.FilterMode.NEAREST);
  return key;
}
/** Baldosa cuadrada pintada píxel a píxel (board.ts) → textura con la baldosa repetida `nx` × `ny` veces. */
export const tileTexture = (scene: Phaser.Scene, key: string, side: number, paint: () => Uint32Array, nx = 1, ny = 1) => (scene.textures.exists(key) ? key : paintedTexture(scene, key, side, side, paint(), nx, ny));
/** Dibujo pintado píxel a píxel, con huecos → textura. Solo se pinta la primera vez que se pide la clave. */
export function boardTexture(scene: Phaser.Scene, key: string, draw: () => Painted): string {
  if (scene.textures.exists(key)) return key;
  const { w, h, px } = draw();
  return paintedTexture(scene, key, w, h, px, 1, 1);
}

type Wrapper = Phaser.Renderer.WebGL.Wrappers.WebGLTextureWrapper;
/** Lo de TileSprite que no está en sus tipos. */
interface Inside { displayTexture: Phaser.Textures.Texture; displayFrame: Phaser.Textures.Frame; potWidth: number; potHeight: number; fillPattern: Wrapper | null; dirty: boolean }
/** La copia que se repite de cada dibujo: una para todos los trozos que lo usan, mientras exista su textura. */
const patterns = new WeakMap<Phaser.Textures.Texture, Wrapper>();
function patternOf(renderer: Phaser.Renderer.WebGL.WebGLRenderer, t: Inside): Wrapper {
  const known = patterns.get(t.displayTexture);
  if (known) return known;
  // Igual que la hace Phaser (medidas en potencias de dos), pero con los píxeles nítidos
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [t.potWidth, t.potHeight];
  const f = t.displayFrame;
  canvas.getContext('2d', { willReadFrequently: false })!.drawImage(f.source.image as CanvasImageSource, f.cutX, f.cutY, f.cutWidth, f.cutHeight, 0, 0, t.potWidth, t.potHeight);
  const made = renderer.canvasToTexture(canvas);
  renderer.setTextureFilter(made, Phaser.Textures.FilterMode.NEAREST);
  patterns.set(t.displayTexture, made);
  t.displayTexture.manager.once(`removetexture-${t.displayTexture.key}`, () => renderer.deleteTexture(made));
  return made;
}

/** TileSprite de los de siempre, pero sin un lienzo del tamaño del trozo ni una copia propia del dibujo: son cien por piso. */
class Tiled extends Phaser.GameObjects.TileSprite {
  constructor(scene: Phaser.Scene, x: number, y: number, w: number, h: number, key: string) {
    super(scene, x, y, 1, 1, key);
    this.setSize(Math.floor(w), Math.floor(h));
    this.frame.setSize(this.width, this.height);
    this.updateDisplayOrigin();
  }
  updateTileTexture() {
    const t = this as unknown as Inside;
    t.fillPattern = patternOf(this.scene.sys.renderer as Phaser.Renderer.WebGL.WebGLRenderer, t);
    t.dirty = false;
  }
  updateCanvas() {
    (this as unknown as Inside).dirty = false;
  }
  preDestroy() {
    // La copia es de todos: no se borra con uno
    (this as unknown as Inside).fillPattern = null;
    super.preDestroy();
  }
}

/**
 * Suelo o pared que se repite, con los píxeles nítidos: Phaser copia la baldosa a una textura suya y la suaviza, así que
 * salía borrosa al lado de lo demás (y en el borde se mezclaba con el lado contrario, una raya de un píxel).
 */
export function addTiled(scene: Phaser.Scene, x: number, y: number, w: number, h: number, key: string): Phaser.GameObjects.TileSprite {
  return scene.renderer.type === Phaser.WEBGL ? scene.add.existing(new Tiled(scene, x, y, w, h, key)) : scene.add.tileSprite(x, y, w, h, key);
}
