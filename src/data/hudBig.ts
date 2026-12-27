// Interfaz de la partida, a pantalla completa (Roberto, 26/12: «no quiero franjas laterales»). La cámara se acerca hasta que
// las paredes de la sala tocan los dos bordes de la pantalla, mida lo que mida: nunca se ve lo de fuera a los lados. En 16:9
// la sala entera, con sus puertas, cabe justa y la cámara no se mueve; en pantallas más alargadas sigue al jugador arriba y
// abajo. El HUD va encima, pequeño y pegado a los bordes y a las paredes; la esquina con el jugador debajo se apaga.
// Lógica pura, sin Phaser: coordenadas del diseño de 1920 × 1080. Los tests (tests/hudBig.test.ts) comprueban que nada se
// pisa, que las puertas quedan libres y que la sala llena la pantalla.
import type { HudRect } from './hudLayout.ts';
import { COLS, ROWS, TILE } from '../level/roomLayouts.ts';
import { STICK_R } from './touchPad.ts';

export const BIG_W = 1920;
export const BIG_H = 1080;

/** Zoom mínimo de cada clase de sala; `coverZoom` lo sube lo que haga falta para llenar la pantalla. */
export const BIG_ZOOM = { room: 2, big: 1.7, boss: 1.5 } as const;
export type BigRoomKind = keyof typeof BIG_ZOOM;

/** Suelo de una sala normal, paredes de 40, y la casilla del mundo que la contiene (con 40 de hueco alrededor). */
const FLOOR = { x: 80, y: 80, w: COLS * TILE, h: ROWS * TILE };
const CELL = { w: FLOOR.w + 160, h: FLOOR.h + 160 };
export const BIG_WALL = 40;
/** Lo que sube la cámara en una sala que cabe entera: se ve más pared de arriba, que es la que tiene las portadas. */
export const BIG_LIFT = 6;
const DOOR = 120;
/** Marco de la puerta: lo que sobresale a cada lado del hueco (unidades del mundo). */
const DOOR_FRAME = 8;

/**
 * Zoom con el que un suelo de `w` × `h`, con sus paredes, llena una vista de `viewW` × `viewH`. `k` acerca más la cámara
 * (móvil); contra un jefe, la mitad: sus ataques cubren la arena y hay que verlos venir.
 */
export const coverZoom = (kind: BigRoomKind, w: number, h: number, viewW = BIG_W, viewH = BIG_H, k = 1): number =>
  Math.max(BIG_ZOOM[kind], viewW / (w + BIG_WALL * 2), viewH / (h + BIG_WALL * 2)) * (kind === 'boss' ? 1 + (k - 1) / 2 : k);
/** Zoom de una sala normal en una pantalla con `off` de más a cada lado. */
const roomZoom = (off: number): number => coverZoom('room', FLOOR.w, FLOOR.h, BIG_W + off * 2);

/** Rectángulo del mundo (una sala normal, centrada en pantalla) en coordenadas del diseño. */
const onScreen = (z: number, x: number, y: number, w: number, h: number): HudRect => {
  return { x: BIG_W / 2 + (x - CELL.w / 2) * z, y: BIG_H / 2 + (y - CELL.h / 2 + BIG_LIFT) * z, w: w * z, h: h * z };
};

/** Suelo de una sala normal en pantalla. */
export const bigFloor = (z: number = BIG_ZOOM.room): HudRect => onScreen(z, FLOOR.x, FLOOR.y, FLOOR.w, FLOOR.h);

/** Las cuatro puertas, con su marco, desde el suelo hasta el final de la pared. */
export function bigDoors(z: number = BIG_ZOOM.room): Record<'left' | 'right' | 'up' | 'down', HudRect> {
  const half = DOOR / 2 + DOOR_FRAME;
  const cx = CELL.w / 2;
  const cy = CELL.h / 2;
  return {
    left: onScreen(z, FLOOR.x - BIG_WALL, cy - half, BIG_WALL, half * 2),
    right: onScreen(z, FLOOR.x + FLOOR.w, cy - half, BIG_WALL, half * 2),
    up: onScreen(z, cx - half, FLOOR.y - BIG_WALL, half * 2, BIG_WALL),
    down: onScreen(z, cx - half, FLOOR.y + FLOOR.h, half * 2, BIG_WALL),
  };
}

const row = (x: number, y: number, w: number, h: number, n: number, gap: number): HudRect[] => Array.from({ length: n }, (_, i) => ({ x: x + i * (w + gap), y, w, h }));

/** Franjas de arriba y de abajo, a los lados de las puertas. */
const TOP = { y: 4, h: 64 };
const BOTTOM = { y: 1012, h: 64 };
const BTN_W = 146;
const TILE_GAP = 6;
/** Medio hueco de una puerta en pantalla, con su marco. */
const doorHalf = (z: number): number => (DOOR / 2 + DOOR_FRAME) * z;

export interface BigLayout {
  /** Con dedos: botones cuadrados a los lados, sin teclas dibujadas. */
  touch: boolean;
  /** Zoom de una sala normal: el de siempre, o algo menos en móviles de 16:9, para que quepan los botones a los lados. */
  zoom: number;
  /** Cuánto crece la letra (en un móvil, 1080 px de diseño son 6 o 7 cm). */
  font: number;
  portrait: HudRect;
  hp: HudRect;
  hpBar: HudRect;
  name: { x: number; y: number; maxW: number };
  progress: { x: number; y: number; maxW: number };
  pause: HudRect;
  adrenaline: HudRect;
  meter: HudRect;
  /** Monedas, llaves, bombas y pociones (estas dos se tocan). */
  counters: HudRect[];
  /** Clima, huevo y cansancio: solo si hay. */
  status: HudRect;
  notice: HudRect;
  map: HudRect;
  foes: HudRect;
  chain: HudRect;
  itemsTitle: HudRect;
  items: HudRect;
  active: HudRect;
  /** Esquiva, parry, captura y forma de poder. */
  actions: HudRect[];
  powers: HudRect[];
  combo: HudRect;
  /** Con dedos: usar lo que haya al lado y modo automático. */
  use?: HudRect;
  auto?: HudRect;
  /** Barra del jefe y nombre de su ataque, si no van en el sitio de siempre (BIG_BOSS). */
  boss?: { bar: HudRect; callout: { x: number; y: number } };
  /** Con dedos: radio de los joysticks y dónde se insinúan (a mano de cada pulgar). */
  stick?: { r: number; move: { x: number; y: number }; aim: { x: number; y: number } };
}

/** Colocación con ratón o mando, pegada a los bordes de verdad de una pantalla con `off` de más a cada lado. */
export function pcLayoutBig(off = 0): BigLayout {
  const o = Math.max(0, off);
  const zoom = roomZoom(o);
  const L = 4 - o;
  const R = BIG_W + o - 4;
  // Lo de los lados cabe en la pared
  const w = Math.min(84, BIG_WALL * zoom - 8);
  const map = { x: R - 150, y: TOP.y, w: 150, h: 128 };
  const notice = BIG_W / 2 + doorHalf(zoom) + 10;
  let y = TOP.y + TOP.h + 14;
  const chip = (h: number): HudRect => {
    const r = { x: L, y, w, h };
    y += h + 4;
    return r;
  };
  return {
    touch: false,
    zoom,
    font: 1,
    // --- Arriba a la izquierda: retrato, nombre y vida, pausa, adrenalina y poder; por la pared, los contadores ---
    portrait: { x: L, y: TOP.y, w: 74, h: TOP.h + 4 },
    hp: { x: L + 76, y: TOP.y, w: 400, h: TOP.h },
    hpBar: { x: L + 89, y: TOP.y + 30, w: 374, h: 23 },
    name: { x: L + 92, y: TOP.y + 17, maxW: 200 },
    progress: { x: L + 460, y: TOP.y + 17, maxW: 160 },
    pause: { x: L + 479, y: TOP.y, w: 50, h: TOP.h },
    adrenaline: { x: L + 532, y: TOP.y, w: 236, h: 31 },
    meter: { x: L + 532, y: TOP.y + 33, w: 236, h: 31 },
    counters: [chip(48), chip(48), chip(66), chip(66)],
    status: { x: L + w + 10, y: TOP.y + TOP.h + 14, w: 260, h: 84 },
    // --- Arriba a la derecha: avisos (de uno en uno), minimapa y enemigos que quedan ---
    notice: { x: notice, y: TOP.y, w: map.x - 8 - notice, h: TOP.h },
    map,
    foes: { x: map.x, y: 138, w: map.w, h: 42 },
    chain: { x: map.x, y: 186, w: map.w, h: 32 },
    // --- Abajo a la izquierda: objetos por la pared, objeto activo y acciones ---
    itemsTitle: { x: L, y: 694, w, h: 22 },
    items: { x: L, y: 718, w, h: 246 },
    active: { x: L, y: 970, w: 106, h: 106 },
    actions: row(L + 112, BOTTOM.y, BTN_W, BOTTOM.h, 4, TILE_GAP),
    // --- Abajo a la derecha: los cuatro poderes, hasta la esquina, y encima el combo ---
    powers: row(R - 194 * 4 - TILE_GAP * 3, BOTTOM.y, 194, BOTTOM.h, 4, TILE_GAP),
    combo: { x: R - 170, y: 866, w: 170, h: 140 },
  };
}
const PC: BigLayout = pcLayoutBig();

/** Desde aquí (px de diseño de más a cada lado) la pantalla es la de un móvil alargado: colocación propia (`phoneLayout`). */
const WIDE_OFF = 110;
/** Lado máximo de un botón: tres filas caben entre la puerta y el borde de abajo. */
const TOUCH_BTN = 124;
/** Un botón más pequeño que esto (px CSS) no se acierta con el dedo. */
const TOUCH_MIN_CSS = 36;
/** Ancho de cada grupo de botones: el de siempre, y el de las pantallas de 16:9, donde si no saldrían pequeños. */
const TOUCH_SIDE = { normal: 200, small: 264 } as const;

/** Entre `min` y `max`. */
const within = (v: number, min: number, max: number): number => Math.round(Math.min(max, Math.max(min, v)));

/**
 * Móvil alargado. Un px del diseño son 0,3 px CSS, así que todo se mide en px CSS y se pasa al diseño: letra de 11, botones
 * de 44 y la esquiva de 58. La esquina de abajo a la izquierda, donde descansa el pulgar, queda para el joystick: antes la
 * ocupaban seis botones y al ir a moverse se tiraba una bomba. Pegados a ese borde quedan los dos que urgen; el resto, a la
 * derecha, con la esquiva justo bajo el otro pulgar.
 */
function phoneLayout(o: number, ui: number, css: number, low: number): BigLayout {
  const mm = 1 / Math.max(0.2, css);
  const L = 12 - o;
  const R = BIG_W + o - 12;
  const base = BIG_H - 12 - Math.min(60, Math.max(0, low));
  const gap = 8;
  const pow = within(46 * mm, 124, 150);
  const dash = within(58 * mm, 150, 192);
  const parry = within(48 * mm, 130, 158);
  const extra = within(42 * mm, 112, 136);
  const font = Math.min(1.75, Math.max(1.25, (11.5 * mm) / 20)) * Math.min(1.15, Math.max(1, ui));
  const square = (x: number, y: number, s: number): HudRect => ({ x, y, w: s, h: s });
  /** Rejilla pegada a la esquina de abajo a la derecha: columna `c` (0 = al borde) y fila `f` (0 = la de abajo). */
  const power = (c: number, f: number): HudRect => square(R - pow - c * (pow + gap), base - pow - f * (pow + gap), pow);
  const dashX = R - (pow + gap) * 2 - 4 - dash;
  const more = (c: number, f: number): HudRect => square(dashX - 12 - extra - c * (extra + gap), base - extra - f * (extra + gap), extra);
  const edge = (f: number): HudRect => square(L, base - pow - f * (pow + gap), pow);
  // Arriba a la izquierda: retrato y vida, debajo las dos barras, monedas y llaves, y los objetos
  const face = 118;
  const w = Math.min(470, 470 - L - 262);
  const half = (w - gap) / 2;
  const bars = TOP.y + face + 6;
  const chips = bars + 44 + 6;
  const items = { x: L, y: chips + 54 + 6 + 24, w, h: 100 };
  const mapW = 300;
  const zoom = roomZoom(o);
  const notice = BIG_W / 2 + doorHalf(zoom) + 10;
  const side = 236;
  return {
    touch: true,
    zoom,
    font,
    portrait: square(L, TOP.y, face),
    hp: { x: L + face + 4, y: TOP.y, w: w - face - 4, h: face },
    name: { x: L + face + 22, y: TOP.y + 32, maxW: Math.max(90, w - face - 170) },
    progress: { x: L + w - 18, y: TOP.y + 32, maxW: Math.min(128, w - face - 136) },
    hpBar: { x: L + face + 18, y: TOP.y + 57, w: w - face - 32, h: 44 },
    pause: square(L + w + 10, TOP.y, 112),
    auto: { x: L + w + 130, y: TOP.y, w: 132, h: 112 },
    adrenaline: { x: L, y: bars, w: half, h: 44 },
    meter: { x: L + half + gap, y: bars, w: half, h: 44 },
    counters: [{ x: L, y: chips, w: half, h: 54 }, { x: L + half + gap, y: chips, w: half, h: 54 }, more(0, 1), edge(1)],
    itemsTitle: { x: L, y: chips + 60, w, h: 24 },
    items,
    status: { x: L, y: items.y + items.h + 6, w: Math.max(180, o + 30), h: 200 },
    active: edge(0),
    use: more(1, 0),
    actions: [square(dashX, base - dash, dash), square(dashX + (dash - parry) / 2, base - dash - gap - parry, parry), more(0, 0), more(1, 1)],
    // El primero, pegado a la esquiva: al empezar solo hay uno
    powers: [power(1, 0), power(1, 1), power(0, 0), power(0, 1)],
    boss: { bar: { x: 370, y: 122, w: 1180, h: 74 }, callout: { x: 370, y: 224 } },
    notice: { x: notice, y: TOP.y, w: Math.min(700, R - mapW - 12 - notice), h: TOP.h + 12 },
    map: { x: R - mapW, y: TOP.y, w: mapW, h: 200 },
    foes: { x: R - side, y: 212, w: side, h: 60 },
    chain: { x: R - side, y: 278, w: side, h: 40 },
    combo: { x: R - side, y: 324, w: side, h: 104 },
    stick: { r: within(46 * mm, STICK_R, 156), move: { x: L + pow + 36 + 46 * mm, y: base - 50 * mm }, aim: { x: R - 150 * mm, y: base - 135 * mm } },
  };
}

/**
 * Colocación con dedos. `off`: lo que la pantalla tiene de más a cada lado del diseño de 1920 (0 en 16:9 y en tabletas,
 * unos 200 en un móvil alargado). Los botones, grandes y pegados a los pulgares, van encima del suelo, algo transparentes.
 * `ui`: «Tamaño de la interfaz» de Ajustes, para la letra. `css`: px CSS que mide un px del diseño. `low`: lo que se suben los
 * botones de abajo para no pisar la raya de inicio del iPhone (px del diseño).
 */
export function touchLayoutBig(off: number, ui = 1, css = 0.36, low = 0): BigLayout {
  const o = Math.max(0, off);
  if (o >= WIDE_OFF) return phoneLayout(o, ui, css, low);
  const zoom = roomZoom(o);
  const side = ((TOUCH_SIDE.normal + o - 26 - TILE_GAP) / 2) * css < TOUCH_MIN_CSS ? TOUCH_SIDE.small : TOUCH_SIDE.normal;
  const L = 12 - o;
  const R = BIG_W + o - 12;
  const w = side + o - 26;
  const cols = 2;
  const s = Math.min(TOUCH_BTN, Math.floor((w - (cols - 1) * TILE_GAP) / cols));
  const base = BIG_H - 10;
  /** Botón de la columna `c` (0 = pegada al borde) y la fila `f` (0 = la de abajo). */
  const left = (c: number, f: number): HudRect => ({ x: L + c * (s + TILE_GAP), y: base - s - f * (s + TILE_GAP), w: s, h: s });
  const right = (c: number, f: number): HudRect => ({ x: R - s - c * (s + TILE_GAP), y: base - s - f * (s + TILE_GAP), w: s, h: s });
  const half = (w - 8) / 2;
  const chip = 56;
  const top = 92;
  const barX = L + 570;
  const mapW = Math.min(w, 300);
  const items = { x: L, y: top + chip + 36, w, h: 126 };
  const notice = BIG_W / 2 + doorHalf(zoom) + 10;
  return {
    touch: true,
    zoom,
    font: 1.1 * Math.min(1.25, Math.max(1, ui)),
    portrait: { x: L, y: TOP.y, w: 82, h: TOP.h + 4 },
    hp: { x: L + 86, y: TOP.y, w: 400, h: TOP.h },
    name: { x: L + 102, y: TOP.y + 19, maxW: 200 },
    progress: { x: L + 470, y: TOP.y + 19, maxW: 160 },
    hpBar: { x: L + 100, y: TOP.y + 33, w: 372, h: 24 },
    pause: { x: L + 490, y: TOP.y, w: 74, h: TOP.h },
    adrenaline: { x: barX, y: TOP.y, w: 240, h: 33 },
    meter: { x: barX, y: TOP.y + 37, w: 240, h: 33 },
    counters: [{ x: L, y: top, w: half, h: chip }, { x: L + half + 8, y: top, w: half, h: chip }, left(1, 1), left(0, 1)],
    itemsTitle: { x: L, y: top + chip + 8, w, h: 24 },
    items,
    status: { x: L, y: items.y + items.h + 6, w, h: 402 - items.y - items.h },
    active: left(0, 0),
    use: left(1, 0),
    // Pegados al suelo de la sala (a mano del pulgar que apunta), Esquiva y Parry; al borde, los poderes
    actions: [right(1, 2), right(0, 2), left(0, 2), left(1, 2)],
    powers: [right(1, 1), right(0, 1), right(1, 0), right(0, 0)],
    notice: { x: notice, y: TOP.y, w: Math.min(616, R - mapW - 12 - notice), h: TOP.h },
    map: { x: R - mapW, y: TOP.y, w: mapW, h: 200 },
    foes: { x: R - 178, y: 216, w: 178, h: 48 },
    chain: { x: R - 178, y: 270, w: 178, h: 34 },
    // Sin las ventajas en letra pequeña: más alta taparía la puerta de la derecha
    combo: { x: R - 178, y: 310, w: 178, h: 92 },
    auto: { x: BIG_W - side - 190, y: BOTTOM.y + 6, w: 176, h: 58 },
    stick: { r: STICK_R, move: { x: 385, y: 810 }, aim: { x: BIG_W - 385, y: 810 } },
  };
}

/** Colocación en uso. Es un enlace vivo: la pone GameScene al montar la interfaz (ratón y mando, o dedos). */
export let BIG_HUD: BigLayout = PC;
export function setBigLayout(l: BigLayout | null) {
  BIG_HUD = l ?? PC;
  BIG_ZONES = zonesOf(BIG_HUD);
}

/** Barra del jefe y nombre de su ataque: debajo de la franja de arriba. Se apaga con el jugador debajo. */
export const BIG_BOSS = { bar: { x: 480, y: 80, w: 960, h: 60 }, callout: { x: 480, y: 164 } } as const;
export const bigBoss = (l: BigLayout = BIG_HUD): { bar: HudRect; callout: { x: number; y: number } } => l.boss ?? BIG_BOSS;
/** Cartel del tutorial: toda la franja de arriba entre la vida y el minimapa (sus salas no tienen puerta arriba). */
export const bigTutorial = (l: BigLayout = BIG_HUD): HudRect => {
  // En un móvil alargado, el botón del modo automático va al lado de la pausa
  const last = l.auto && l.auto.y === l.pause.y ? l.auto : l.pause;
  const x = last.x + last.w + 6;
  // En un móvil, más alto: su letra crece con él
  return { x, y: TOP.y, w: l.map.x - 12 - x, h: last === l.auto ? 112 : TOP.h };
};
/** Panel «Enter: comprar…»: centrado abajo. */
export const BIG_PROMPT = { x: 960, y: 966, maxW: 900 } as const;
/** Letra más pequeña de la interfaz grande (px de diseño; en un portátil de 1366 se ve a 14). */
export const BIG_MIN_FONT = 20;

/** Medio lado del hueco de un objeto. */
export const itemRadius = (area: HudRect = BIG_HUD.items): number => (area.w < 100 ? 18 : 20);
/** Rejilla de objetos: los que quepan por fila (dos, más pequeños, por la pared); con muchos se aprietan las filas. */
export function bigItemGrid(n: number, area: HudRect = BIG_HUD.items): { x: number; y: number }[] {
  const { x, y, w, h } = area;
  const r = itemRadius(area);
  const cols = Math.max(1, Math.floor((w - r * 2) / (r * 2)) + 1);
  const rows = Math.max(1, Math.ceil(n / cols));
  const stepX = cols > 1 ? Math.min(48, (w - r * 2) / (cols - 1)) : 0;
  const stepY = rows > 1 ? Math.min(r * 2 + 4, (h - r * 2) / (rows - 1)) : 0;
  return Array.from({ length: Math.max(0, n) }, (_, i) => ({ x: x + r + (i % cols) * stepX, y: y + r + Math.floor(i / cols) * stepY }));
}

/**
 * Límites de la cámara: el suelo (`floor`, en el mundo) con sus paredes y nada más, así que a los lados nunca se ve lo de
 * fuera. `z` sale de `coverZoom`; si aun así la vista fuera mayor, la sala queda centrada.
 */
export function bigBounds(floor: { x0: number; y0: number; x1: number; y1: number }, z: number, viewW = BIG_W, viewH = BIG_H): HudRect {
  const fit = (a: number, b: number, view: number): [number, number] => {
    const size = b - a + BIG_WALL * 2;
    return size >= view ? [a - BIG_WALL, size] : [(a + b - view) / 2, view];
  };
  const [x, w] = fit(floor.x0, floor.x1, viewW / z);
  const [y, h] = fit(floor.y0, floor.y1, viewH / z);
  return { x, y, w, h };
}
/** Centro de cámara más cercano a (x, y) que, con zoom `z`, no enseña nada fuera de `b` (para las cinemáticas). */
export function keepInside(b: HudRect, x: number, y: number, z: number, viewW = BIG_W, viewH = BIG_H): { x: number; y: number } {
  const at = (v: number, from: number, size: number, view: number) => (size <= view ? from + size / 2 : Math.min(from + size - view / 2, Math.max(from + view / 2, v)));
  return { x: at(x, b.x, b.w, viewW / z), y: at(y, b.y, b.h, viewH / z) };
}
/** ¿Cabe una sala normal de una vez (todo el suelo y al menos media pared con sus puertas)? Entonces la cámara no se mueve. */
export const roomFits = (z: number, viewW = BIG_W, viewH = BIG_H): boolean => viewW / z >= FLOOR.w + BIG_WALL * 2 - 0.5 && viewH / z >= FLOOR.h + BIG_WALL;

/**
 * Lo que hay que tapar alrededor de una sala (o de dos, al cruzar una puerta), en unidades del mundo: la cámara llega más
 * allá de su casilla, sobre todo en pantallas anchas, y se veían los estantes y los premios de las salas de al lado.
 * Casilla a casilla: las de alrededor y las que queden vacías en medio (salas en L).
 */
export function roomCovers(cells: readonly { gx: number; gy: number }[]): HudRect[] {
  if (cells.length === 0) return [];
  const gx = cells.map((c) => c.gx);
  const gy = cells.map((c) => c.gy);
  const [x0, x1, y0, y1] = [Math.min(...gx), Math.max(...gx) + 1, Math.min(...gy), Math.max(...gy) + 1];
  const out: HudRect[] = [];
  for (let x = x0 - 1; x <= x1; x++)
    for (let y = y0 - 1; y <= y1; y++) if (!cells.some((c) => c.gx === x && c.gy === y)) out.push({ x: x * CELL.w, y: y * CELL.h, w: CELL.w, h: CELL.h });
  return out;
}

export type BigZone = 'topLeft' | 'topRight' | 'bottomLeft' | 'bottomRight';
/** Qué va en cada esquina. */
function zoneRects(l: BigLayout): Record<BigZone, HudRect[]> {
  const up = l.auto && l.auto.y < BIG_H / 2;
  /** Con dedos, cada botón se apaga con los de su lado. */
  const btns = [l.counters[2], l.counters[3], l.active, ...l.actions, ...l.powers, ...(l.use ? [l.use] : []), ...(l.auto && !up ? [l.auto] : [])];
  return {
    topLeft: [l.portrait, l.hp, l.pause, l.adrenaline, l.meter, l.counters[0], l.counters[1], l.status, ...(l.touch ? [l.itemsTitle, l.items, ...(l.auto && up ? [l.auto] : [])] : [l.counters[2], l.counters[3]])],
    topRight: [l.notice, l.map, l.foes, l.chain, ...(l.touch ? [l.combo] : [])],
    bottomLeft: l.touch ? btns.filter((r) => r.x <= BIG_W / 2) : [l.itemsTitle, l.items, l.active, ...l.actions],
    bottomRight: l.touch ? btns.filter((r) => r.x > BIG_W / 2) : [...l.powers, l.combo],
  };
}
/** De cada esquina, sus trozos con un poco de margen: se apagan si el jugador pasa por debajo en una sala que se recorre. */
const zonesOf = (l: BigLayout): Record<BigZone, HudRect[]> => {
  const z = zoneRects(l);
  for (const k of Object.keys(z) as BigZone[]) z[k] = z[k].map((r) => ({ x: r.x - 10, y: r.y - 10, w: r.w + 20, h: r.h + 20 }));
  return z;
};
export let BIG_ZONES: Record<BigZone, HudRect[]> = zonesOf(PC);

/** Opacidad de una esquina: casi transparente con el jugador debajo (con margen), entera si no. */
export function zoneAlpha(zone: BigZone, x: number, y: number, margin = 22): number {
  return BIG_ZONES[zone].some((r) => x > r.x - margin && x < r.x + r.w + margin && y > r.y - margin && y < r.y + r.h + margin) ? 0.28 : 1;
}

/** Todo lo que se dibuja, para comprobar en los tests que nada se pisa ni tapa el suelo o las puertas. */
export function bigRects(b: BigLayout = BIG_HUD): Record<string, HudRect> {
  const out: Record<string, HudRect> = {
    portrait: b.portrait, pause: b.pause, hp: b.hp, adrenaline: b.adrenaline, meter: b.meter, status: b.status, notice: b.notice, map: b.map, foes: b.foes, chain: b.chain,
    itemsTitle: b.itemsTitle, items: b.items, active: b.active, combo: b.combo,
  };
  if (b.use) out.use = b.use;
  if (b.auto) out.auto = b.auto;
  b.counters.forEach((r, i) => (out[`counter${i}`] = r));
  b.actions.forEach((r, i) => (out[`action${i}`] = r));
  b.powers.forEach((r, i) => (out[`power${i}`] = r));
  return out;
}

// --- Avisos: de uno en uno, y en plena pelea solo los que hacen falta ---

export interface Notice {
  text: string;
  /** Importa aunque haya enemigos delante (peligro, algo que no puedes hacer). */
  urgent: boolean;
  /** Cuándo se pidió (ms). */
  at: number;
}

/** Los que esperan como mucho: si llegan más, se van los más viejos que no corren prisa. */
export const NOTICE_QUEUE = 4;
/** Aunque siga la pelea, ninguno espera más de esto (ms). */
export const NOTICE_WAIT_MS = 15000;

/** Mete un aviso en la cola (sin repetir el mismo texto) y la recorta. */
export function queueNotice(queue: readonly Notice[], n: Notice): Notice[] {
  const out = [...queue.filter((q) => q.text !== n.text), n];
  while (out.length > NOTICE_QUEUE) {
    const i = out.findIndex((q) => !q.urgent);
    out.splice(i < 0 ? 0 : i, 1);
  }
  return out;
}

/** Título más largo que cabe a lo grande en la tarjeta del aviso. */
export const NOTICE_TITLE = 38;
/** Título y texto de un aviso: la primera línea es el título, salvo que sea una frase larga («Pescador: ¿me ayudas?»). */
export function noticeParts(text: string): { title: string; body: string } {
  const [title = '', ...rest] = text.split('\n').filter((l) => l.trim() !== '');
  if (title.length <= NOTICE_TITLE) return { title, body: rest.join('\n') };
  const i = title.indexOf(': ');
  if (i > 0 && i <= NOTICE_TITLE) return { title: title.slice(0, i), body: [title.slice(i + 2), ...rest].join('\n') };
  return rest.length > 0 && rest[0].length <= NOTICE_TITLE ? { title: rest[0], body: [title, ...rest.slice(1)].join('\n') } : { title: '', body: [title, ...rest].join('\n') };
}

/** El siguiente que toca enseñar (índice) o -1: los urgentes primero; el resto, sin pelea o si llevan mucho esperando. */
export function nextNotice(queue: readonly Notice[], fighting: boolean, now: number): number {
  const u = queue.findIndex((q) => q.urgent);
  if (u >= 0) return u;
  return queue.findIndex((q) => !fighting || now - q.at >= NOTICE_WAIT_MS);
}
