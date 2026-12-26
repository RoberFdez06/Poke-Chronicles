// Sombra en el suelo de un Pokémon: óvalo de píxeles en dos tonos. Es una textura pequeña ampliada (hay varias
// medidas y se elige la que deja el píxel cerca del de los suelos), así que cambiarle el tamaño cada fotograma no cuesta nada.
import Phaser from 'phaser';
import { alphaBox } from '../../data/procLoco';

/** Ancho de cada textura, en píxeles de dibujo. */
const COLS = [12, 17, 24, 33, 45, 62, 86, 120, 168] as const;
/** Lado del píxel que se busca en pantalla. */
const TEXEL = 1.5;
/** Opacidad del centro y del borde. */
const CORE = 0.3;
const RIM = 0.16;

function shadowKey(scene: Phaser.Scene, w: number): string {
  const want = w / TEXEL;
  const cols = COLS.reduce<number>((a, b) => (Math.abs(b - want) < Math.abs(a - want) ? b : a), COLS[0]);
  const key = `sombra-${cols}`;
  if (scene.textures.exists(key)) return key;
  const rows = Math.max(4, Math.round(cols * 0.32));
  const tex = scene.textures.createCanvas(key, cols, rows)!;
  const inside = (x: number, y: number) => ((x + 0.5 - cols / 2) / (cols / 2)) ** 2 + ((y + 0.5 - rows / 2) / (rows / 2)) ** 2 <= 1.04;
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      if (!inside(x, y)) continue;
      const rim = !(inside(x - 2, y) && inside(x + 2, y) && inside(x, y - 1) && inside(x, y + 1));
      tex.context.fillStyle = `rgba(0,0,0,${rim ? RIM : CORE})`;
      tex.context.fillRect(x, y, 1, 1);
    }
  }
  tex.refresh();
  tex.setFilter(Phaser.Textures.FilterMode.NEAREST);
  return key;
}

export function addShadow(scene: Phaser.Scene, x: number, y: number, w: number, h = w * 0.3): Phaser.GameObjects.Image {
  return scene.add.image(x, y, shadowKey(scene, w)).setDisplaySize(w, h);
}

/** Cambia el tamaño de la sombra (y su textura si el píxel se quedaría muy grande o muy pequeño). */
export function sizeShadow(sh: Phaser.GameObjects.Image, w: number, h = w * 0.3) {
  const key = shadowKey(sh.scene, w);
  if (sh.texture.key !== key) sh.setTexture(key);
  return sh.setDisplaySize(w, h);
}

/** Dónde empieza y acaba el dibujo dentro del sprite, en tanto por uno de su alto. */
interface Span { top: number; feet: number }
const spanCache = new Map<string, Span>();

function spanOf(img: Phaser.GameObjects.Image): Span {
  const f = img.frame;
  const id = `${f.texture.key}|${f.name}`;
  let span = spanCache.get(id);
  if (!span) {
    span = { top: 0.08, feet: 0.92 };
    try {
      const c = document.createElement('canvas');
      c.width = Math.max(1, f.cutWidth);
      c.height = Math.max(1, f.cutHeight);
      const cx = c.getContext('2d', { willReadFrequently: true })!;
      cx.drawImage(f.source.image as CanvasImageSource, f.cutX, f.cutY, c.width, c.height, 0, 0, c.width, c.height);
      const box = alphaBox(cx.getImageData(0, 0, c.width, c.height).data, c.width, c.height);
      if (box) span = { top: box.top / c.height, feet: (box.bottom + 1) / c.height };
    } catch {
      // Imagen de otro origen sin permiso de lectura: se quedan las cifras de siempre
    }
    spanCache.set(id, span);
  }
  return span;
}

/**
 * Pone el origen de un sprite de PokeAPI en sus pies de verdad (la última fila con dibujo), para apoyarlo en el suelo:
 * cada uno trae un margen distinto por abajo y con un origen fijo unos flotaban y otros se hundían.
 */
export function standOnFeet<T extends Phaser.GameObjects.Image>(img: T): T {
  return img.setOrigin(0.5, spanOf(img).feet);
}

/** Alto del dibujo (sin los márgenes transparentes) con la escala que tenga puesta. */
export function visibleHeight(img: Phaser.GameObjects.Image): number {
  const { top, feet } = spanOf(img);
  return img.displayHeight * (feet - top);
}
