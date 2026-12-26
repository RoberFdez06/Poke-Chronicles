// Pantallas anchas (más de 16:9) en escritorio: el lienzo crece a lo ancho en vez de dejar franjas vacías.
// Lógica pura, sin Phaser, para poder testearla.
//
// La altura lógica sigue siendo 1080 y todo se diseña en 1920 de ancho (BASE_W). Si la ventana es más ancha, el
// lienzo pasa a medir LW = 1080 × aspecto (hasta MAX_ASPECT; con más ancho, Scale.FIT deja franjas como antes).
// Los menús quedan centrados con más fondo a los lados; en la partida la sala se ve igual (mismo tamaño y zoom), con más
// bosque o cueva alrededor. En táctil no se aplica: el lienzo del móvil llena siempre la pantalla (touchLayout.ts).

export const BASE_W = 1920;
export const BASE_H = 1080;
/** Tope de aspecto: 21:9 «real» (2,4:1). */
export const MAX_ASPECT = 2.4;
export const MAX_W = Math.round(BASE_H * MAX_ASPECT);
/** Por debajo de este sobrante (px lógicos) no merece la pena ensanchar: se queda en 16:9. */
export const MIN_EXTRA = 32;

/** Ancho lógico del lienzo para una ventana de cssW × cssH (par, entre BASE_W y MAX_W). */
export function logicalWidth(cssW: number, cssH: number, touch: boolean): number {
  if (touch || !(cssW > 0) || !(cssH > 0)) return BASE_W;
  const want = Math.round((BASE_H * cssW) / cssH);
  if (want - BASE_W < MIN_EXTRA) return BASE_W;
  const w = Math.min(MAX_W, want);
  return w - (w % 2);
}

/** Desplazamiento para centrar el diseño de 1920 en un lienzo de ancho lw. */
export const centerOffset = (lw: number): number => Math.max(0, (lw - BASE_W) / 2);

/**
 * Menús de dos columnas (p. ej. la Pausa): cuánto se separa cada columna hacia su lado, en unidades de diseño,
 * a partir del ancho de cada banda lateral. La mitad de la banda, con tope, y 0 en 16:9.
 */
export const MENU_SPREAD_MAX = 90;
export function menuSpread(band: number): number {
  const base = (BASE_W / BASE_H) * 640; // ancho visible del diseño 960×640 en 16:9 (≈ 1137,8)
  const extra = band - (base - 960) / 2;
  return extra > 4 ? Math.min(MENU_SPREAD_MAX, Math.floor(extra / 2)) : 0;
}
