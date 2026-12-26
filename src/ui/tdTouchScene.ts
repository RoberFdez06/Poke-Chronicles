// Ayudas para las pantallas de la Defensa de torres en táctil: medir la pantalla, soltar los dedos al cerrarse y encoger
// textos para que quepan en su botón.
import Phaser from 'phaser';
import { touchOnlyDevice } from '../data/controls';
import { cssPerUnit, designView, type Rect } from '../data/towerDefense/touchTd';
import { LW } from './layout';
import { releaseAllTouches } from './touchSanity';

/** Caja de la página donde va el juego (px CSS), como la mide wideScreen. */
export function tdTouchBox(): { w: number; h: number } {
  if (typeof document === 'undefined') return { w: 0, h: 0 };
  const r = document.getElementById('game')?.getBoundingClientRect();
  return { w: r && r.width > 0 ? r.width : window.innerWidth, h: r && r.height > 0 ? r.height : window.innerHeight };
}

/** px CSS por unidad de diseño y lo que se ve del diseño ahora mismo. */
export function tdTouchView(): { k: number; view: Rect } {
  const b = tdTouchBox();
  return { k: cssPerUnit(b.w, b.h, LW), view: designView(LW) };
}

/**
 * ¿Se usa la disposición táctil? Si es que sí, al cerrarse la escena se sueltan en Phaser todos los dedos (ninguno se queda
 * «pulsado» en la pantalla siguiente).
 */
export function useTdTouch(scene: Phaser.Scene): boolean {
  if (!touchOnlyDevice()) return false;
  const { game } = scene;
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => releaseAllTouches(game));
  return true;
}

/** Encoge `t` (con salto de línea al ancho `w`) desde `max` hasta `min` px hasta que quepa en `w`×`h`. */
export function fitTextIn(t: Phaser.GameObjects.Text | undefined, w: number, h: number, max: number, min: number) {
  if (!t) return;
  t.setWordWrapWidth(Math.max(1, w));
  for (let fs = Math.round(max); fs >= Math.round(min); fs--) {
    t.setFontSize(fs);
    if (t.width <= w + 0.5 && t.height <= h + 0.5) return;
  }
}
