// Paisaje de un tipo (habitatArt.ts) puesto en un hueco de la pantalla, con su filo hundido y una sombra para el Pokémon.
import type Phaser from 'phaser';
import { habitatPixels } from './habitatArt';
import { boardTexture } from './pixTexture';
import { addShadow } from './shadow';

/** `ground`: dónde empieza el suelo (tanto por uno del alto). El Pokémon pisa hacia el 86 % del alto; `shadow` 0: sin él. */
export function addHabitat(scene: Phaser.Scene, x: number, y: number, w: number, h: number, type: string, o: { ground?: number; shadow?: number } = {}): Phaser.GameObjects.GameObject[] {
  const [pw, ph] = [Math.round(w / 2), Math.round(h / 2)];
  const ground = o.ground ?? 0.64;
  const key = boardTexture(scene, `paisaje-${type}-${pw}x${ph}-${ground}`, () => habitatPixels(type, pw, ph, ground));
  const img = scene.add.image(x, y, key).setScale(2);
  const g = scene.add.graphics();
  const [l, t] = [x - pw, y - ph];
  g.fillStyle(0x0a0e20, 1).fillRect(l - 2, t - 2, w + 4, 2).fillRect(l - 2, t + h, w + 4, 2).fillRect(l - 2, t, 2, h).fillRect(l + w, t, 2, h);
  // Hundido: sombra arriba y a la izquierda
  g.fillStyle(0x0a0e20, 0.35).fillRect(l, t, w, 2).fillRect(l, t + 2, 2, h - 2);
  const wide = o.shadow ?? Math.min(w * 0.5, 96);
  return wide ? [img, g, addShadow(scene, x, y - ph + h * 0.86, wide)] : [img, g];
}
