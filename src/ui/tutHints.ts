// Teclas, botones o gestos de cada acción del tutorial, con el dispositivo que se está usando.
import type { TutHint } from '../data/bossTutorial';
import { keyLabel } from '../data/keybinds';
import { loadKeys } from '../data/save';
import { currentInput } from './inputMode';

const PAD: Record<TutHint, string> = { move: 'stickL', shoot: 'stickR', power: 'A|B|X|Y', active: 'LB', dash: 'dpad-down', parry: 'RT', use: 'A', bomb: 'RB', potion: 'L3', form: 'dpad-up' };
const MOUSE: Partial<Record<TutHint, string>> = { move: '{mouse:right}', shoot: '{mouse:left}', dash: '{mouse:right}{mouse:right}', parry: '{mouse:middle}' };
/** En táctil no hay teclas: se dice con palabras. */
export const TOUCH_HINT: Readonly<Record<TutHint, string>> = {
  move: 'Arrastra el dedo por la izquierda',
  shoot: 'Arrastra el dedo por la derecha',
  power: 'Toca un poder',
  active: 'Toca la estrella',
  dash: 'Toca la flecha',
  parry: 'Toca el escudo',
  use: 'Písalo',
  bomb: 'Toca la bomba',
  potion: 'Toca el frasco',
  form: 'Toca una forma y luego su icono',
};

/** Glifos para GlyphText («{key:W}{key:A}…»); vacío en táctil. */
export function hintGlyphs(h: TutHint): string {
  const dev = currentInput();
  if (dev === 'touch') return '';
  if (dev === 'gamepad') return PAD[h].split('|').map((b) => `{pad:${b}}`).join('');
  const k = loadKeys();
  const keys: Record<TutHint, string[]> = {
    move: [k.up, k.left, k.down, k.right], shoot: [], power: [k.power1, k.power2, k.power3, k.power4], active: [k.active], dash: [k.dash], parry: [k.parry],
    use: [k.accept], bomb: [k.bomb], potion: [k.potion], form: [k.mega],
  };
  const arrows = k.shootUp === 'UP' && k.shootDown === 'DOWN' && k.shootLeft === 'LEFT' && k.shootRight === 'RIGHT';
  const list = h === 'shoot' ? (arrows ? '{key:arrows}' : [k.shootUp, k.shootLeft, k.shootDown, k.shootRight].map((x) => `{key:${keyLabel(x)}}`).join('')) : keys[h].map((x) => `{key:${keyLabel(x)}}`).join('');
  return MOUSE[h] ? `${list} o ${MOUSE[h]}` : list;
}
