// Tamaños de pantalla en un solo sitio (T30).
//
// El juego se dibuja a 1920×1080 (16:9) y se adapta a la ventana con Scale.FIT. Las pantallas de menú están
// compuestas en un espacio de diseño de 960×640 (DW × DH) que la cámara escala sin suavizar (×1,6875) y centra:
// los cuadros y gráficos son vectoriales, el pixel art va con NEAREST y los textos se generan a doble resolución
// (ver main.ts), así que nada se ve borroso. Lo que sobra a los lados en 16:9 son las "bandas", que se rellenan con
// el fondo (COVER_*). La partida usa otra cámara, a pantalla completa, y su HUD va encima en el diseño de 1920 (data/hudBig.ts).
import type Phaser from 'phaser';

/** Pantalla real. */
export const W = 1920;
export const H = 1080;
export const CX = W / 2;
export const CY = H / 2;

/** Espacio de diseño de los menús. */
export const DW = 960;
export const DH = 640;
export const DCX = DW / 2;
export const DCY = DH / 2;

/** Cuánto se escala el diseño para ocupar todo el alto. */
export const U = Math.min(W / DW, H / DH);

/**
 * Ancho real del lienzo (ver data/wideLayout.ts): 1920, o más en ventanas anchas de escritorio. Todo se diseña en
 * W = 1920; OFF es lo que se desplaza ese diseño para quedar centrado. Son `let` exportados (enlaces vivos): se
 * actualizan con setLogicalWidth al redimensionar la ventana.
 */
export let LW = W;
export let OFF = 0;

/** Lo que se ve del espacio de diseño (con las bandas): para fondos y capas que tapan toda la pantalla. */
export let COVER_W = W / U;
export const COVER_H = H / U;
/** Ancho de cada banda lateral, en unidades de diseño. */
export let BAND = (COVER_W - DW) / 2;
/**
 * Banda que usan los menús para separar columnas (Pausa). Igual que BAND salvo en táctil con el lienzo ensanchado
 * solo para el HUD (data/touchLayout.ts: touchWideWidth), donde se queda la de 1920 para que ningún menú se mueva.
 */
export let MENU_BAND = BAND;

/** Cambia el ancho lógico del lienzo (lo llama main.ts al arrancar y al redimensionar). `menuLw`: ancho para MENU_BAND. */
export function setLogicalWidth(lw: number, menuLw = lw) {
  LW = lw;
  OFF = Math.max(0, (lw - W) / 2); // = centerOffset de data/wideLayout.ts
  COVER_W = LW / U;
  BAND = (COVER_W - DW) / 2;
  MENU_BAND = (menuLw / U - DW) / 2;
}

/** Coordenada de diseño pegada al borde izquierdo o derecho real de la pantalla (no al del diseño). */
export const fromLeft = (x: number): number => -BAND + x;
export const fromRight = (x: number): number => DW + BAND - x;

/** Pone la cámara de una pantalla de menú en el espacio de diseño 960×640, centrado y escalado. */
export function fitDesign(scene: Phaser.Scene) {
  const cam = scene.cameras.main;
  cam.setViewport(0, 0, LW, H);
  cam.setZoom(U);
  cam.centerOn(DCX, DCY);
}

/** Lo que ocupan las bandas de cine y los carteles a todo lo ancho, en las coordenadas del HUD: la pantalla entera. */
export const cineView = (): { x: number; y: number; w: number; h: number } => ({ x: -OFF, y: 0, w: LW, h: H });
/** Visor de la cámara de la sala: todo el lienzo (los zooms, en data/hudBig.ts). */
export const gameViewport = (): { x: number; y: number; w: number; h: number } => ({ x: 0, y: 0, w: LW, h: H });
