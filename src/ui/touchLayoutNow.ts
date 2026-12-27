// La colocación táctil de esta pantalla ahora mismo: su ancho, la raya de inicio del iPhone, la letra elegida y lo que el
// jugador ha movido. La usan la partida y la pantalla de colocar los botones.
import type Phaser from 'phaser';
import { touchLayoutBig, type BigLayout, type TouchEdits } from '../data/hudBig';
import { loadMobileView } from '../data/mobileView';
import { loadTouchEdits } from '../data/touchEdits';
import { LW, OFF } from './layout';
import { homeBarCss } from './uiScale';

/** Px CSS que mide un px del diseño. */
export const cssPerUnit = (scene: Phaser.Scene): number => scene.scale.displaySize.width / LW;

export function touchLayoutNow(scene: Phaser.Scene, edits: Readonly<TouchEdits> = loadTouchEdits()): BigLayout {
  const css = cssPerUnit(scene);
  return touchLayoutBig(OFF, loadMobileView().uiSize / 100, css, Math.max(0, homeBarCss() - 4) / css, edits);
}
