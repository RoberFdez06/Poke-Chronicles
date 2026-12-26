// Dónde acaba el dibujo de un sprite por abajo (fila, ancho y centro de los píxeles de los pies), cacheado por
// fotograma. Sirve para poner la sombra pegada a los pies de verdad, no a una fracción fija: cada especie tiene un
// margen distinto. Lo usan las sombras del modo normal (GameScene) y las de la Defensa de torres.
import type Phaser from 'phaser';

export interface Feet { bottom: number; span: number; cx: number }
const cache = new Map<string, Feet | null>();

export function feetOf(s: Phaser.GameObjects.Sprite): Feet | null {
  const f = s.frame;
  if (!f || !f.source?.image) return null;
  const key = `${f.texture.key}|${f.name}`;
  const hit = cache.get(key);
  if (hit !== undefined) return hit;
  let res: Feet | null = null;
  try {
    const w = Math.max(1, f.cutWidth), h = Math.max(1, f.cutHeight);
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const cx = c.getContext('2d', { willReadFrequently: true });
    if (cx) {
      cx.drawImage(f.source.image as CanvasImageSource, f.cutX, f.cutY, w, h, 0, 0, w, h);
      const d = cx.getImageData(0, 0, w, h).data;
      const rowHas = (y: number) => { let n = 0; for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 40) n++; return n; };
      let bottom = -1;
      for (let y = h - 1; y >= 0; y--) if (rowHas(y) >= 2) { bottom = y; break; }
      if (bottom >= 0) {
        // Ancho de los pies: las filas más bajas del dibujo (un cuarto de su altura)
        let top = 0;
        for (let y = 0; y < h; y++) if (rowHas(y) >= 1) { top = y; break; }
        const from = Math.max(top, bottom - Math.max(2, Math.round((bottom - top) * 0.25)));
        let lo = w, hi = -1;
        for (let y = from; y <= bottom; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 40) { lo = Math.min(lo, x); hi = Math.max(hi, x); }
        if (hi >= lo) res = { bottom: bottom + 1, span: hi - lo + 1, cx: (lo + hi + 1) / 2 };
      }
    }
  } catch {
    res = null; // imagen de otro origen sin permiso de lectura: se usa el cálculo de siempre
  }
  cache.set(key, res);
  return res;
}
