// Defensa de torres con ratón, teclado o mando: el mapa es una sala que llena la pantalla de lado a lado, como en el modo
// Normal, y los datos van pequeños encima de sus paredes. Sobre el suelo solo flota la ficha de lo elegido, y siempre en el
// lado contrario. Parte pura (sin Phaser), con pruebas en tests/tdDesk.test.ts. Unidades de diseño (960 × 640, ver ui/layout.ts).
import type { Rect } from './touchTd.ts';

/** Lo que se ve de las paredes, como poco. Arriba, más: debajo de los datos asoman las puertas de los enemigos. */
export const TD_WALL = { side: 57, top: 58, bottom: 37 } as const;
/** Alto de los cuadros de datos de arriba y de abajo. */
const BOX = 32;
const EDGE = 4;
const GAP = 5;
/** Ficha de la torre, del camino o del Pokémon que se va a colocar. */
export const TD_PANEL = { w: 160, h: 440 } as const;

export interface TdDeskLayout {
  view: Rect;
  /** Dónde se ve el mapa entero. */
  map: Rect;
  // Pared de arriba
  title: Rect;
  stats: Rect;
  wave: Rect;
  call: Rect;
  boss: Rect;
  // Pared izquierda
  pause: Rect;
  speed: Rect;
  abilities: Rect[];
  // Pared derecha
  teamHead: Rect;
  team: Rect[];
  // Pared de abajo
  /** Lo que trae la oleada. */
  info: Rect;
  help: Rect;
  /** Encima del suelo, junto a la pared de arriba. */
  event: Rect;
}

/** Colocación para lo que se ve del diseño (`view`, más ancha en pantallas anchas) y un mapa de `mapW` × `mapH`. */
export function tdDeskLayout(view: Rect, mapW: number, mapH: number, teamN = 6, abilitiesN = 4): TdDeskLayout {
  const { side } = TD_WALL;
  const [x0, y0, x1, y1] = [view.x, view.y, view.x + view.w, view.y + view.h];
  const k = Math.min((view.w - side * 2) / mapW, (view.h - TD_WALL.top - TD_WALL.bottom) / mapH);
  const map: Rect = { x: x0 + (view.w - mapW * k) / 2, y: y0 + TD_WALL.top + (view.h - TD_WALL.top - TD_WALL.bottom - mapH * k) / 2, w: mapW * k, h: mapH * k };
  // En fila por la pared de arriba
  let x = x0 + EDGE;
  const top = (w: number): Rect => {
    const r = { x, y: y0 + EDGE, w, h: BOX };
    x += w + GAP;
    return r;
  };
  const [title, stats, wave, call] = [top(168), top(228), top(196), top(166)];
  const tile = side - EDGE * 2 + 2;
  const step = tile + GAP;
  const teamY = y0 + 62;
  const low = y1 - EDGE - BOX + 1;
  const half = (view.w - side * 2 - GAP * 3) / 2;
  return {
    view,
    map,
    title,
    stats,
    wave,
    call,
    boss: { x, y: y0 + EDGE, w: x1 - EDGE - x, h: BOX },
    pause: { x: x0 + EDGE, y: y0 + 44, w: tile, h: 32 },
    speed: { x: x0 + EDGE, y: y0 + 44 + 32 + GAP, w: tile, h: 32 },
    abilities: Array.from({ length: abilitiesN }, (_, i) => ({ x: x0 + EDGE, y: y1 - EDGE - tile - (abilitiesN - 1 - i) * step, w: tile, h: tile })),
    teamHead: { x: x1 - EDGE - tile, y: y0 + 42, w: tile, h: 18 },
    team: Array.from({ length: teamN }, (_, i) => ({ x: x1 - EDGE - tile, y: teamY + i * step, w: tile, h: tile })),
    info: { x: x0 + side + GAP, y: low, w: half, h: BOX },
    help: { x: x1 - side - GAP - half, y: low, w: half, h: BOX },
    event: { x: x1 - side - 6 - 300, y: y0 + TD_WALL.top + 6, w: 300, h: 44 },
  };
}

/** Dónde flota la ficha: junto a la pared izquierda o a la derecha, por debajo de los avisos. */
export function tdPanelRect(l: TdDeskLayout, left: boolean): Rect {
  const x = left ? l.view.x + TD_WALL.side + 6 : l.view.x + l.view.w - TD_WALL.side - 6 - TD_PANEL.w;
  return { x, y: l.view.y + 154, w: TD_PANEL.w, h: TD_PANEL.h };
}
/** ¿Ficha a la izquierda? Solo se cambia de lado cuando la casilla `col` (de `cols`) quedaría debajo o pegada a ella. */
export const tdPanelLeft = (col: number, cols: number, was: boolean): boolean => (col >= cols - 5 ? true : col < 5 ? false : was);

/**
 * El suelo de la sala (unidades del mapa): el mapa y, si la pantalla es más ancha o más alta, lo que falte hasta que sus
 * paredes lleguen a los bordes de lo que se ve (`seen`). `wall`: cuánto se ve de cada pared.
 */
export function tdFloor(map: Rect, seen: Rect, wall: { side: number; top: number; bottom: number }): Rect {
  const x0 = Math.min(map.x, seen.x + wall.side);
  const y0 = Math.min(map.y, seen.y + wall.top);
  const x1 = Math.max(map.x + map.w, seen.x + seen.w - wall.side);
  const y1 = Math.max(map.y + map.h, seen.y + seen.h - wall.bottom);
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/** Lo que se dibuja encima de las paredes (para las pruebas). */
export const deskRects = (l: TdDeskLayout): Record<string, Rect> => ({
  title: l.title, stats: l.stats, wave: l.wave, call: l.call, boss: l.boss, pause: l.pause, speed: l.speed, teamHead: l.teamHead, info: l.info, help: l.help,
  ...Object.fromEntries(l.abilities.map((r, i) => [`ability${i}`, r])),
  ...Object.fromEntries(l.team.map((r, i) => [`team${i}`, r])),
});
