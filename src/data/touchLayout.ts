// Ancho del lienzo en móvil y tableta. Lógica pura (sin Phaser ni DOM): se prueba con node --test.
//
// El alto lógico es siempre 1080 y todo se diseña en 1920 de ancho. En una pantalla más ancha que 16:9 el lienzo la llena
// entera: en la partida, lo que sobra a los lados es para los botones de los pulgares (data/hudBig.ts: touchLayoutBig).

/** Tope de aspecto del lienzo en táctil. */
export const TOUCH_MAX_ASPECT = 3;
export const TOUCH_MAX_W = Math.round(1080 * TOUCH_MAX_ASPECT);

/** Ancho lógico del lienzo para una caja (ya sin zonas seguras) de cssW × cssH: par, entre 1920 y TOUCH_MAX_W. */
export function touchLogicalWidth(cssW: number, cssH: number, baseW = 1920, baseH = 1080): number {
  if (!(cssW > 0 && cssH > 0)) return baseW;
  const w = Math.min(TOUCH_MAX_W, Math.floor((baseH * cssW) / cssH));
  return Math.max(baseW, w - (w % 2));
}
