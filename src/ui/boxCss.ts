// El cuadro de los menús (theme.ts, drawBox) en CSS, para lo que se hace con HTML: cuenta y pantalla de error.
import { COLORS, HEX, hex } from './theme';
import { mixColor } from './art/tint';

const edge = (c: number) => `border:4px solid ${hex(c)};border-top-color:${hex(mixColor(c, 0xffffff, 0.5))};border-left-color:${hex(mixColor(c, 0xffffff, 0.3))};border-right-color:${hex(mixColor(c, 0x140c3c, 0.45))};border-bottom-color:${hex(mixColor(c, 0x140c3c, 0.5))};`;
const steps = (c: number) => { const [a, b, d, e] = [mixColor(c, 0xffffff, 0.09), c, mixColor(c, COLORS.ink, 0.2), mixColor(c, COLORS.ink, 0.36)].map(hex); return `background:linear-gradient(${a} 25%,${b} 25% 50%,${d} 50% 75%,${e} 75%);`; };
const ring = `0 0 0 2px ${hex(COLORS.ink)}, inset 0 0 0 2px ${hex(COLORS.ink)}`;

export const PANEL_CSS = `${steps(COLORS.panel)}color:${HEX.text};${edge(COLORS.frame)}box-shadow:${ring}, 0 10px 0 2px rgba(0,0,0,.35);`;
export const INPUT_CSS = `background:${hex(COLORS.well)};color:${HEX.text};${edge(COLORS.rule)}outline:none;`;
/** Botón: `on`, el elegido (marco de oro y fondo encendido); `main`, el principal. */
export const buttonCss = (on: boolean, main = false) => `${steps(on ? 0x4256a8 : main ? COLORS.goldSoft : COLORS.panel)}color:${HEX.text};${edge(on ? COLORS.gold : main ? 0xc89838 : COLORS.frame)}box-shadow:${ring};outline:none;`;
/** Aplica un trozo de CSS encima de lo que ya tenga el elemento. */
export function applyCss(el: HTMLElement, css: string) {
  for (const rule of css.split(';')) {
    const i = rule.indexOf(':');
    if (i > 0) el.style.setProperty(rule.slice(0, i).trim(), rule.slice(i + 1).trim());
  }
}
