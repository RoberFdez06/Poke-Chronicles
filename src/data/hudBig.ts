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
const onScreen = (x: number, y: number, w: number, h: number): HudRect => {
  const z = BIG_ZOOM.room;
  return { x: BIG_W / 2 + (x - CELL.w / 2) * z, y: BIG_H / 2 + (y - CELL.h / 2) * z, w: w * z, h: h * z };
};

/** Suelo de una sala normal en pantalla. */
export const bigFloor = (): HudRect => onScreen(FLOOR.x, FLOOR.y, FLOOR.w, FLOOR.h);

/** Las cuatro puertas, con su marco, desde el borde de la pantalla hasta el suelo. */
export function bigDoors(): Record<'left' | 'right' | 'up' | 'down', HudRect> {
  const half = DOOR / 2 + DOOR_FRAME;
  const cx = CELL.w / 2;
  const cy = CELL.h / 2;
  return {
    left: onScreen(0, cy - half, FLOOR.x, half * 2),
    right: onScreen(FLOOR.x + FLOOR.w, cy - half, CELL.w - FLOOR.x - FLOOR.w, half * 2),
    up: onScreen(cx - half, 0, half * 2, FLOOR.y),
    down: onScreen(cx - half, FLOOR.y + FLOOR.h, half * 2, CELL.h - FLOOR.y - FLOOR.h),
  };
}

const row = (x: number, y: number, w: number, h: number, n: number, gap: number): HudRect[] => Array.from({ length: n }, (_, i) => ({ x: x + i * (w + gap), y, w, h }));

/** Columnas de los lados (encima de las paredes) y franjas de arriba y de abajo, a los lados de las puertas. */
const COL = { left: 12, right: 1730, w: 178 };
const TOP = { y: 8, h: 70 };
const BOTTOM = { y: 1002, h: 70 };
const TILE_W = 148;
const TILE_GAP = 8;

export const BIG_HUD = {
  // --- Arriba a la izquierda: pausa, nombre y vida; al lado, adrenalina y medidor de poder; debajo, contadores ---
  pause: { x: 12, y: TOP.y + 5, w: 60, h: 60 },
  hp: { x: 82, y: TOP.y, w: 438, h: TOP.h },
  hpBar: { x: 92, y: TOP.y + 30, w: 418, h: 32 },
  name: { x: 94, y: TOP.y + 16, maxW: 210 },
  progress: { x: 508, y: TOP.y + 16, maxW: 200 },
  adrenaline: { x: 530, y: TOP.y, w: 288, h: 32 },
  meter: { x: 530, y: TOP.y + 38, w: 288, h: 32 },
  counters: [...row(COL.left, 92, 85, 70, 2, 8), ...row(COL.left, 170, 85, 70, 2, 8)],
  /** Clima, huevo y cansancio: solo si hay. */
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
  /** Esquiva, parry, captura y forma de poder. */
  actions: row(202, BOTTOM.y, TILE_W, BOTTOM.h, 4, TILE_GAP),
  // --- Abajo a la derecha: los cuatro poderes, hasta la esquina, y encima el combo ---
  powers: row(1102, BOTTOM.y, 195.5, BOTTOM.h, 4, TILE_GAP),
  combo: { x: COL.right, y: 830, w: COL.w, h: 160 },
} as const;

/** Barra del jefe y nombre de su ataque: debajo de la franja de arriba y de un aviso de dos líneas (las arenas son grandes y la cámara deja sitio). */
export const BIG_BOSS = { bar: { x: 480, y: 104, w: 960, h: 60 }, callout: { x: 480, y: 188 } } as const;
/** Cartel del tutorial: toda la franja de arriba entre la vida y el minimapa (sus salas no tienen puerta arriba). */
export const BIG_TUTORIAL: HudRect = { x: 530, y: TOP.y, w: 1188, h: TOP.h };
/** Panel «Enter: comprar…»: centrado abajo. */
export const BIG_PROMPT = { x: 960, y: 966, maxW: 900 } as const;
/** Letra más pequeña de la interfaz grande (px de diseño; en un portátil de 1366 se ve a 14). */
export const BIG_MIN_FONT = 20;

/** Rejilla de objetos: 4 por fila; con más de 16 se aprietan las filas para que quepan. */
export function bigItemGrid(n: number): { x: number; y: number }[] {
  const { x, y, w, h } = BIG_HUD.items;
  const cols = 4;
  const r = 20;
  const rows = Math.max(1, Math.ceil(n / cols));
  const stepX = (w - r * 2) / (cols - 1);
  const stepY = rows > 1 ? Math.min(44, (h - r * 2) / (rows - 1)) : 0;
  return Array.from({ length: Math.max(0, n) }, (_, i) => ({ x: x + r + (i % cols) * stepX, y: y + r + Math.floor(i / cols) * stepY }));
}

/**
 * Límites de la cámara en una sala que se recorre: el suelo (`floor`, en el mundo) más lo que tapa el HUD en cada borde,
 * para que en las esquinas se vea todo el suelo. Si la vista es mayor que la sala, se reparte lo que sobra a los dos lados.
 */
export function bigBounds(floor: { x0: number; y0: number; x1: number; y1: number }, kind: BigRoomKind, viewW = BIG_W, viewH = BIG_H): HudRect {
  const z = BIG_ZOOM[kind];
  const pad = 6;
  // A los lados cuenta el ancho de las columnas; en pantallas más anchas, además, lo que quede fuera del diseño
  const side = (BIG_HUD.map.w + 22 + Math.max(0, (viewW - BIG_W) / 2)) / z + pad;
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
 * Cuatro franjas alrededor de sus casillas y cada casilla que quede vacía en medio (salas en L).
 */
export function roomCovers(cells: readonly { gx: number; gy: number }[]): HudRect[] {
  if (cells.length === 0) return [];
  const gx = cells.map((c) => c.gx);
  const gy = cells.map((c) => c.gy);
  const [x0, x1, y0, y1] = [Math.min(...gx), Math.max(...gx) + 1, Math.min(...gy), Math.max(...gy) + 1];
  const at = (x: number, y: number, w: number, h: number): HudRect => ({ x: x * CELL.w, y: y * CELL.h, w: w * CELL.w, h: h * CELL.h });
  const out = [at(x0 - 1, y0 - 1, 1, y1 - y0 + 2), at(x1, y0 - 1, 1, y1 - y0 + 2), at(x0, y0 - 1, x1 - x0, 1), at(x0, y1, x1 - x0, 1)];
  for (let x = x0; x < x1; x++) for (let y = y0; y < y1; y++) if (!cells.some((c) => c.gx === x && c.gy === y)) out.push(at(x, y, 1, 1));
  return out;
}

/** Grupos del HUD (una esquina cada uno): se apagan si el jugador pasa por debajo en una sala que se recorre. */
export const BIG_ZONES = {
  topLeft: [{ x: 0, y: 0, w: 830, h: 86 }, { x: 0, y: 86, w: 200, h: 310 }],
  topRight: [{ x: 1092, y: 0, w: 828, h: 86 }, { x: 1720, y: 86, w: 200, h: 230 }],
  bottomLeft: [{ x: 0, y: 684, w: 200, h: 396 }, { x: 200, y: 994, w: 630, h: 86 }],
  bottomRight: [{ x: 1092, y: 994, w: 828, h: 86 }, { x: 1720, y: 820, w: 200, h: 174 }],
} as const satisfies Record<string, readonly HudRect[]>;
export type BigZone = keyof typeof BIG_ZONES;

/** Opacidad de una esquina: casi transparente con el jugador debajo (con margen), entera si no. */
export function zoneAlpha(zone: BigZone, x: number, y: number, margin = 46): number {
  return BIG_ZONES[zone].some((r) => x > r.x - margin && x < r.x + r.w + margin && y > r.y - margin && y < r.y + r.h + margin) ? 0.28 : 1;
}

/** Todo lo que se dibuja, para comprobar en los tests que nada se pisa ni tapa el suelo o las puertas. */
export function bigRects(): Record<string, HudRect> {
  const b = BIG_HUD;
  const out: Record<string, HudRect> = {
    pause: b.pause, hp: b.hp, adrenaline: b.adrenaline, meter: b.meter, status: b.status, notice: b.notice, map: b.map, foes: b.foes, chain: b.chain,
    itemsTitle: b.itemsTitle, items: b.items, active: b.active, combo: b.combo,
  };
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
