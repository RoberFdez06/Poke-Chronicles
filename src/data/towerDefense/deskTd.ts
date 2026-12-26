// Defensa de torres con ratón, teclado o mando: el mapa llena la pantalla con el paisaje del bioma alrededor, como las salas
// del modo Normal, y la interfaz va encima de los árboles y las paredes, a los lados. Parte pura (sin Phaser), con pruebas en
// tests/tdDesk.test.ts. Unidades de diseño (960 × 640, ver ui/layout.ts).
import type { Rect } from './touchTd.ts';

/** Ancho de cada columna y su margen al borde. */
export const TD_COL_W = 148;
const EDGE = 6;
const GAP = 6;
/** Franjas de arriba (jefe y evento) y de abajo (ayuda). */
const TOP = 36;
const BOTTOM = 36;

export interface TdDeskLayout {
  view: Rect;
  /** Dónde se ve el mapa entero. */
  map: Rect;
  // Izquierda: la partida
  title: Rect;
  stats: Rect;
  wave: Rect;
  call: Rect;
  speed: Rect;
  pause: Rect;
  /** Lo que trae la oleada. */
  info: Rect;
  abilities: Rect[];
  // Derecha: el equipo y lo elegido
  teamHead: Rect;
  team: Rect[];
  panel: Rect;
  // Arriba y abajo
  boss: Rect;
  event: Rect;
  help: Rect;
}

/** Colocación para lo que se ve del diseño (`view`, más ancha en pantallas anchas) y un mapa de `mapW` × `mapH`. */
export function tdDeskLayout(view: Rect, mapW: number, mapH: number, teamN = 6, abilitiesN = 4): TdDeskLayout {
  const lx = view.x + EDGE;
  const rx = view.x + view.w - EDGE - TD_COL_W;
  const cx = view.x + view.w / 2;
  const roomW = rx - EDGE - (lx + TD_COL_W + EDGE);
  const k = Math.min(roomW / mapW, (view.h - TOP - BOTTOM) / mapH);
  const map: Rect = { x: cx - (mapW * k) / 2, y: view.y + TOP + (view.h - TOP - BOTTOM - mapH * k) / 2, w: mapW * k, h: mapH * k };
  const tile = (TD_COL_W - GAP) / 2;
  const at = (x: number, y: number, i: number): Rect => ({ x: x + (i % 2) * (tile + GAP), y: y + Math.floor(i / 2) * (tile + GAP), w: tile, h: tile });
  const L = (y: number, h: number): Rect => ({ x: lx, y: view.y + y, w: TD_COL_W, h });
  const bottom = view.h - EDGE;
  const skillsH = Math.ceil(abilitiesN / 2) * (tile + GAP) - GAP;
  const teamY = view.y + 28;
  const teamH = Math.ceil(teamN / 2) * (tile + GAP) - GAP;
  const panelY = teamY + teamH + GAP;
  const half = map.w / 2 - 8;
  return {
    view,
    map,
    title: L(EDGE, 30),
    stats: L(42, 60),
    wave: L(108, 44),
    call: L(158, 38),
    speed: { x: lx, y: view.y + 202, w: tile, h: 30 },
    pause: { x: lx + tile + GAP, y: view.y + 202, w: tile, h: 30 },
    info: L(238, bottom - skillsH - GAP - 238),
    abilities: Array.from({ length: abilitiesN }, (_, i) => at(lx, view.y + bottom - skillsH, i)),
    teamHead: { x: rx, y: view.y + EDGE, w: TD_COL_W, h: 20 },
    team: Array.from({ length: teamN }, (_, i) => at(rx, teamY, i)),
    panel: { x: rx, y: panelY, w: TD_COL_W, h: view.y + bottom - panelY },
    boss: { x: map.x + 4, y: view.y + 5, w: half, h: TOP - 8 },
    event: { x: map.x + map.w - half - 4, y: view.y + 5, w: half, h: TOP - 8 },
    help: { x: map.x, y: view.y + view.h - BOTTOM + 3, w: map.w, h: BOTTOM - 6 },
  };
}

/** Todo lo que se dibuja encima del paisaje (para las pruebas). */
export const deskRects = (l: TdDeskLayout): Record<string, Rect> => ({
  title: l.title, stats: l.stats, wave: l.wave, call: l.call, speed: l.speed, pause: l.pause, info: l.info, teamHead: l.teamHead, panel: l.panel, boss: l.boss, event: l.event, help: l.help,
  ...Object.fromEntries(l.abilities.map((r, i) => [`ability${i}`, r])),
  ...Object.fromEntries(l.team.map((r, i) => [`team${i}`, r])),
});
