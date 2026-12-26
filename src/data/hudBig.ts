// Interfaz grande de la partida (pedida por Roberto el 23/12: «es muy pequeña y pasan muchas cosas, cuesta concentrarse»).
// La cámara ocupa toda la pantalla y la sala se acerca hasta que sus paredes llegan casi al borde; el HUD va encima de las
// paredes, en las cuatro esquinas, así que nunca tapa el suelo ni las puertas de una sala normal. Letra de 20 px o más.
// Lógica pura, sin Phaser: coordenadas del diseño de 1920 × 1080. Los tests (tests/hudBig.test.ts) comprueban que nada se
// pisa, ni tapa el suelo o una puerta.
import type { HudRect } from './hudLayout.ts';

export const BIG_W = 1920;
export const BIG_H = 1080;

/** Zoom de la cámara: sala normal (cabe entera), sala grande y arena de jefe (se sigue al jugador). */
export const BIG_ZOOM = { room: 1.9, big: 1.7, boss: 1.5 } as const;
export type BigRoomKind = keyof typeof BIG_ZOOM;

/** Una casilla del mundo: 960 × 640, con el suelo de 800 × 480 en el centro, paredes de 40 y puertas de 120. */
const CELL = { w: 960, h: 640 };
const FLOOR = { x: 80, y: 80, w: 800, h: 480 };
const DOOR = 120;
/** Marco de la puerta: lo que sobresale a cada lado del hueco (unidades del mundo). */
const DOOR_FRAME = 8;

/** Rectángulo del mundo (una sala normal, centrada en pantalla) en coordenadas del diseño. */
const onScreen = (z: number, x: number, y: number, w: number, h: number): HudRect => {
  return { x: BIG_W / 2 + (x - CELL.w / 2) * z, y: BIG_H / 2 + (y - CELL.h / 2) * z, w: w * z, h: h * z };
};

/** Suelo de una sala normal en pantalla. */
export const bigFloor = (z: number = BIG_ZOOM.room): HudRect => onScreen(z, FLOOR.x, FLOOR.y, FLOOR.w, FLOOR.h);

/** Las cuatro puertas, con su marco, desde el borde de la pantalla hasta el suelo. */
export function bigDoors(z: number = BIG_ZOOM.room): Record<'left' | 'right' | 'up' | 'down', HudRect> {
  const half = DOOR / 2 + DOOR_FRAME;
  const cx = CELL.w / 2;
  const cy = CELL.h / 2;
  return {
    left: onScreen(z, 0, cy - half, FLOOR.x, half * 2),
    right: onScreen(z, FLOOR.x + FLOOR.w, cy - half, CELL.w - FLOOR.x - FLOOR.w, half * 2),
    up: onScreen(z, cx - half, 0, half * 2, FLOOR.y),
    down: onScreen(z, cx - half, FLOOR.y + FLOOR.h, half * 2, CELL.h - FLOOR.y - FLOOR.h),
  };
}

const row = (x: number, y: number, w: number, h: number, n: number, gap: number): HudRect[] => Array.from({ length: n }, (_, i) => ({ x: x + i * (w + gap), y, w, h }));

/** Columnas de los lados (encima de las paredes) y franjas de arriba y de abajo, a los lados de las puertas. */
const COL = { left: 12, right: 1730, w: 178 };
/** Lo que queda a cada lado del suelo en una pantalla de 16:9 con el zoom `z`. */
const sideOf = (z: number): number => BIG_W / 2 - (FLOOR.w / 2) * z;
const SIDE = sideOf(BIG_ZOOM.room);
const TOP = { y: 8, h: 70 };
const BOTTOM = { y: 1002, h: 70 };
const TILE_W = 148;
const TILE_GAP = 8;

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
}

const PC: BigLayout = {
  touch: false,
  zoom: BIG_ZOOM.room,
  font: 1,
  // --- Arriba a la izquierda: retrato, nombre y vida, pausa; al lado, adrenalina y medidor de poder; debajo, contadores ---
  portrait: { x: 12, y: TOP.y, w: 82, h: TOP.h + 4 },
  hp: { x: 98, y: TOP.y, w: 424, h: TOP.h },
  hpBar: { x: 112, y: TOP.y + 33, w: 396, h: 24 },
  name: { x: 114, y: TOP.y + 19, maxW: 210 },
  progress: { x: 506, y: TOP.y + 19, maxW: 176 },
  pause: { x: 526, y: TOP.y, w: 52, h: TOP.h },
  adrenaline: { x: 582, y: TOP.y, w: 240, h: 33 },
  meter: { x: 582, y: TOP.y + 37, w: 240, h: 33 },
  counters: [...row(COL.left, 92, 85, 70, 2, 8), ...row(COL.left, 170, 85, 70, 2, 8)],
  status: { x: COL.left, y: 250, w: COL.w, h: 140 },
  // --- Arriba a la derecha: avisos y consejos (de uno en uno), minimapa y enemigos que quedan ---
  notice: { x: 1102, y: TOP.y, w: 616, h: TOP.h },
  map: { x: COL.right, y: TOP.y, w: COL.w, h: 200 },
  foes: { x: COL.right, y: 218, w: COL.w, h: 48 },
  chain: { x: COL.right, y: 276, w: COL.w, h: 34 },
  // --- Abajo a la izquierda: objetos, objeto activo y acciones ---
  itemsTitle: { x: COL.left, y: 692, w: COL.w, h: 24 },
  items: { x: COL.left, y: 720, w: COL.w, h: 172 },
  active: { x: COL.left, y: 900, w: COL.w, h: 172 },
  actions: row(202, BOTTOM.y, TILE_W, BOTTOM.h, 4, TILE_GAP),
  // --- Abajo a la derecha: los cuatro poderes, hasta la esquina, y encima el combo ---
  powers: row(1102, BOTTOM.y, 195.5, BOTTOM.h, 4, TILE_GAP),
  combo: { x: COL.right, y: 850, w: COL.w, h: 140 },
};

/** Desde aquí (px de diseño de más a cada lado) la ficha del Pokémon cabe entera en la columna de la izquierda. */
const WIDE_OFF = 150;
/** Lado máximo de un botón: tres filas caben entre la puerta y el borde de abajo. */
const TOUCH_BTN = 124;
/** Un botón más pequeño que esto (px CSS) no se acierta con el dedo. */
const TOUCH_MIN_CSS = 36;
/** Zoom de la sala cuando con el de siempre los botones se quedan por debajo (móviles de 16:9). */
const TOUCH_SMALL_ZOOM = 1.74;

/**
 * Colocación con dedos. `off`: lo que la pantalla tiene de más a cada lado del diseño de 1920 (0 en 16:9 y en tabletas,
 * unos 200 en un móvil alargado): ahí van los botones, grandes y pegados a los pulgares, sin tapar el suelo ni las puertas.
 * `ui`: «Tamaño de la interfaz» de Ajustes, para la letra. `css`: px CSS que mide un px del diseño.
 */
export function touchLayoutBig(off: number, ui = 1, css = 0.36): BigLayout {
  const o = Math.max(0, off);
  const zoom = ((SIDE + o - 26 - TILE_GAP) / 2) * css < TOUCH_MIN_CSS ? TOUCH_SMALL_ZOOM : BIG_ZOOM.room;
  const side = sideOf(zoom);
  const L = 12 - o;
  const R = BIG_W + o - 12;
  const w = side + o - 26;
  const wide = o >= WIDE_OFF;
  const cols = wide ? 3 : 2;
  const s = Math.min(TOUCH_BTN, Math.floor((w - (cols - 1) * TILE_GAP) / cols));
  const base = BIG_H - 10;
  /** Botón de la columna `c` (0 = pegada al borde) y la fila `f` (0 = la de abajo). */
  const left = (c: number, f: number): HudRect => ({ x: L + c * (s + TILE_GAP), y: base - s - f * (s + TILE_GAP), w: s, h: s });
  const right = (c: number, f: number): HudRect => ({ x: R - s - c * (s + TILE_GAP), y: base - s - f * (s + TILE_GAP), w: s, h: s });
  const half = (w - 8) / 2;
  const chip = 56;
  const card = wide ? 104 : 0;
  const top = wide ? TOP.y + card + 8 : 92;
  const barX = wide ? side + 82 : L + 570;
  const mapW = Math.min(w, 300);
  const items = { x: L, y: top + chip + 36, w, h: 126 };
  return {
    touch: true,
    zoom,
    font: (wide ? 1.25 : 1.1) * Math.min(1.25, Math.max(1, ui)),
    ...(wide
      ? {
          portrait: { x: L, y: TOP.y, w: card, h: card },
          hp: { x: L + card + 4, y: TOP.y, w: w - card - 4, h: card },
          name: { x: L + card + 22, y: TOP.y + 27, maxW: w - card - 126 },
          progress: { x: L + w - 18, y: TOP.y + 27, maxW: 84 },
          hpBar: { x: L + card + 18, y: TOP.y + 50, w: w - card - 32, h: 36 },
          pause: { x: side + 4, y: TOP.y, w: 74, h: TOP.h },
        }
      : {
          portrait: { x: L, y: TOP.y, w: 82, h: TOP.h + 4 },
          hp: { x: L + 86, y: TOP.y, w: 400, h: TOP.h },
          name: { x: L + 102, y: TOP.y + 19, maxW: 200 },
          progress: { x: L + 470, y: TOP.y + 19, maxW: 160 },
          hpBar: { x: L + 100, y: TOP.y + 33, w: 372, h: 24 },
          pause: { x: L + 490, y: TOP.y, w: 74, h: TOP.h },
        }),
    adrenaline: { x: barX, y: TOP.y, w: 240, h: 33 },
    meter: { x: barX, y: TOP.y + 37, w: 240, h: 33 },
    counters: [{ x: L, y: top, w: half, h: chip }, { x: L + half + 8, y: top, w: half, h: chip }, left(1, 1), left(0, 1)],
    itemsTitle: { x: L, y: top + chip + 8, w, h: 24 },
    items,
    status: { x: L, y: items.y + items.h + 6, w: wide ? o + 30 : w, h: wide ? 200 : 402 - items.y - items.h },
    active: left(0, 0),
    use: left(1, 0),
    // Pegados al suelo de la sala (a mano del pulgar que apunta), Esquiva y Parry; al borde, los poderes
    actions: wide ? [right(2, 0), right(2, 1), left(2, 0), left(2, 1)] : [right(1, 2), right(0, 2), left(0, 2), left(1, 2)],
    powers: [right(1, 1), right(0, 1), right(1, 0), right(0, 0)],
    notice: { x: 1102, y: TOP.y, w: Math.min(616, R - mapW - 12 - 1102), h: TOP.h },
    map: { x: R - mapW, y: TOP.y, w: mapW, h: 200 },
    foes: { x: R - COL.w, y: 216, w: COL.w, h: 48 },
    chain: { x: R - COL.w, y: 270, w: COL.w, h: 34 },
    combo: { x: R - COL.w, y: 310, w: COL.w, h: wide ? 140 : 92 },
    auto: { x: BIG_W - side - 190, y: BOTTOM.y + 6, w: 176, h: 58 },
  };
}

/** Colocación en uso. Es un enlace vivo: la pone GameScene al montar la interfaz (ratón y mando, o dedos). */
export let BIG_HUD: BigLayout = PC;
export function setBigLayout(l: BigLayout | null) {
  BIG_HUD = l ?? PC;
  BIG_ZONES = zonesOf(BIG_HUD);
}

/** Barra del jefe y nombre de su ataque: debajo de la franja de arriba y de un aviso de dos líneas (las arenas son grandes y la cámara deja sitio). */
export const BIG_BOSS = { bar: { x: 480, y: 104, w: 960, h: 60 }, callout: { x: 480, y: 188 } } as const;
/** Cartel del tutorial: toda la franja de arriba entre la vida y el minimapa (sus salas no tienen puerta arriba). */
export const bigTutorial = (l: BigLayout = BIG_HUD): HudRect => {
  const x = l.pause.x + l.pause.w + 6;
  return { x, y: TOP.y, w: l.map.x - 12 - x, h: TOP.h };
};
/** Panel «Enter: comprar…»: centrado abajo. */
export const BIG_PROMPT = { x: 960, y: 966, maxW: 900 } as const;
/** Letra más pequeña de la interfaz grande (px de diseño; en un portátil de 1366 se ve a 14). */
export const BIG_MIN_FONT = 20;

/** Rejilla de objetos: los que quepan por fila (4 en la columna de siempre); con muchos se aprietan las filas. */
export function bigItemGrid(n: number, area: HudRect = BIG_HUD.items): { x: number; y: number }[] {
  const { x, y, w, h } = area;
  const r = 20;
  const cols = Math.max(1, Math.floor((w - r * 2) / 44) + 1);
  const rows = Math.max(1, Math.ceil(n / cols));
  const stepX = cols > 1 ? Math.min(48, (w - r * 2) / (cols - 1)) : 0;
  const stepY = rows > 1 ? Math.min(44, (h - r * 2) / (rows - 1)) : 0;
  return Array.from({ length: Math.max(0, n) }, (_, i) => ({ x: x + r + (i % cols) * stepX, y: y + r + Math.floor(i / cols) * stepY }));
}

/**
 * Límites de la cámara en una sala que se recorre: el suelo (`floor`, en el mundo) más lo que tapa el HUD en cada borde,
 * para que en las esquinas se vea todo el suelo. Si la vista es mayor que la sala, se reparte lo que sobra a los dos lados.
 */
export function bigBounds(floor: { x0: number; y0: number; x1: number; y1: number }, kind: BigRoomKind, viewW = BIG_W, viewH = BIG_H, z: number = BIG_ZOOM[kind]): HudRect {
  const pad = 6;
  // A los lados cuenta el ancho de las columnas; en pantallas más anchas, además, lo que quede fuera del diseño
  const side = (sideOf(BIG_HUD.zoom) + Math.max(0, (viewW - BIG_W) / 2)) / z + pad;
  const top = (kind === 'boss' ? BIG_BOSS.bar.y + BIG_BOSS.bar.h : TOP.y + TOP.h) / z + pad;
  const bottom = (BIG_H - BOTTOM.y) / z + pad;
  let x = floor.x0 - side;
  let y = floor.y0 - top;
  let w = floor.x1 - floor.x0 + side * 2;
  let h = floor.y1 - floor.y0 + top + bottom;
  const vw = viewW / z;
  const vh = viewH / z;
  if (w < vw) {
    x -= (vw - w) / 2;
    w = vw;
  }
  if (h < vh) {
    y -= (vh - h) / 2;
    h = vh;
  }
  return { x, y, w, h };
}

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
  return {
    topLeft: [l.portrait, l.hp, l.pause, l.adrenaline, l.meter, l.counters[0], l.counters[1], l.status, ...(l.touch ? [l.itemsTitle, l.items] : [l.counters[2], l.counters[3]])],
    topRight: [l.notice, l.map, l.foes, l.chain, ...(l.touch ? [l.combo] : [])],
    bottomLeft: l.touch ? [l.counters[2], l.counters[3], l.active, l.actions[2], l.actions[3], ...(l.use ? [l.use] : [])] : [l.itemsTitle, l.items, l.active, ...l.actions],
    bottomRight: [...l.powers, ...(l.touch ? [l.actions[0], l.actions[1]] : [l.combo]), ...(l.auto ? [l.auto] : [])],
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
export function zoneAlpha(zone: BigZone, x: number, y: number, margin = 46): number {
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
