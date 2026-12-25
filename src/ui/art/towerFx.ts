// Animación de subir de piso en la Torre (supervisor): una columna de luz te eleva y el suelo se aleja;
// al llegar, un destello te deja en la sala nueva. Cada 10 pisos la columna es el doble de ancha y dura más.
// Solo dibujo: el que la llama (GameScene) decide cuándo cargar el piso nuevo (`onDone` salta cuando termina la subida).
import Phaser from 'phaser';
import { starBurst } from './combatFx';
import { GPen, glint } from './cel';
import { animate, pixRing } from './pixelFx';
import { RAMPS } from './pixelPalette';
import { beacon } from './strokes';

const LIGHT = 0xffe85a;

/** Destellos que suben en espiral alrededor de la columna. */
function helixUp(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, t: number, a: number) {
  const p = new GPen(g);
  for (let i = 0; i < 14; i++) {
    const f = (t * 0.0008 + i / 14) % 1;
    const b = f * 9 + i * 1.3;
    glint(p, x + Math.cos(b) * w, y - f * 420 + Math.sin(b) * w * 0.3, (Math.sin(b) > 0 ? 13 : 8) * a * (1 - f * 0.6), i % 2 ? 0xffffff : RAMPS.voltio[5], 0, 0.24);
  }
}

export interface AscendOptions {
  /** Sprite del jugador: sube con la luz y se desvanece. */
  lift?: Phaser.GameObjects.Sprite;
  /** Piso redondo (10, 20, 30…): columna más ancha y más larga. Por defecto, si `floor` es múltiplo de 10. */
  milestone?: boolean;
  /** Modo de efectos bajos: una columna lisa y corta, sin anillos ni estrellas. */
  low?: boolean;
  depth?: number;
  onDone?: () => void;
}

/** Duración de la subida (ms); el que llama puede esperar este tiempo para cargar el piso nuevo. */
export const ascendMs = (milestone: boolean, low: boolean): number => (low ? 600 : milestone ? 1800 : 1200);

/** Sube de piso: la columna de luz crece desde los pies, el jugador se eleva y todo se apaga arriba. */
export function towerAscend(scene: Phaser.Scene, x: number, y: number, floor: number, o: AscendOptions = {}) {
  const milestone = o.milestone ?? floor % 10 === 0;
  const low = !!o.low;
  const depth = o.depth ?? 13;
  const ms = ascendMs(milestone, low);
  const wide = milestone ? 92 : 58;
  const base = y + 24; // los pies
  const top = y - 900; // se pierde por arriba de la pantalla
  if (!low) {
    pixRing(scene, x, base, wide * 1.6, LIGHT, 500, depth - 1);
    if (milestone) pixRing(scene, x, base, wide * 2.6, LIGHT, 700, depth - 1);
  }
  if (o.lift) scene.tweens.add({ targets: o.lift, y: y - 240, alpha: 0, duration: ms * 0.7, delay: ms * 0.2, ease: 'Cubic.easeIn' });
  animate(scene, depth, ms, (g, k, t) => {
    const grow = Phaser.Math.Easing.Cubic.Out(Math.min(1, k / 0.25));
    beacon(g, x, base, (base - top) * grow, wide, LIGHT, low ? 0 : t * 1.8, k > 0.75 ? 1 - (k - 0.75) / 0.25 : 1);
    if (!low) helixUp(g, x, base, wide * 0.78, t, Math.min(1, k * 4, (1 - k) * 4));
  });
  if (!low) {
    // Chispas que se escapan hacia arriba por los lados
    scene.time.delayedCall(ms * 0.3, () => starBurst(scene, x, y - 60, 0xffffff, milestone ? 10 : 5, milestone ? 1.4 : 1, depth + 1));
  }
  scene.time.delayedCall(ms, () => o.onDone?.());
}

/** Llegar al piso nuevo: un destello baja sobre el jugador y aparece con estrellas (el sprite entra desde transparente). */
export function towerArrive(scene: Phaser.Scene, x: number, y: number, o: { lift?: Phaser.GameObjects.Sprite; low?: boolean; depth?: number } = {}) {
  const depth = o.depth ?? 13;
  if (o.lift) {
    o.lift.setAlpha(0);
    scene.tweens.add({ targets: o.lift, alpha: 1, duration: 500, ease: 'Quad.Out' });
  }
  if (o.low) return;
  pixRing(scene, x, y + 24, 58, LIGHT, 420, depth - 1);
  starBurst(scene, x, y, 0xffffff, 7, 1.1, depth + 1);
}
