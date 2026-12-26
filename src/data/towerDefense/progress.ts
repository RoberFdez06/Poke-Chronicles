// Defensa de torres: progreso. Cada mapa tiene sus niveles (de 10 a 15, TdMap.levels) que se superan en orden, con 1-3 estrellas
// según la vida de la base. El siguiente mapa se abre al superar al menos la mitad (redondeando hacia arriba) de
// los niveles del anterior, y el infinito de un mapa al superarlos todos. Premios fuera de la partida: tickets y
// caramelos (nunca monedas), con extra la primera vez que consigues cada estrella. Se guarda en su propia clave;
// como todo el guardado, pasa por activeStorage() (invitado: memoria que no se guarda; cuenta: nube).
import { activeStorage, type StorageLike } from '../storage.ts';
import { MAX_LEVELS, TD_MAPS, mapById } from './maps.ts';
import { CHIEF_TICKETS, CHIEF_TICKETS_MAX } from './chiefs.ts';

export const TD_KEY = 'pokeisaac.towerdef';
export const TD_VERSION = 2;

export interface MapProgress {
  /** Estrellas de cada nivel (0 = sin superar). */
  stars: number[];
  /** Mejor oleada del modo infinito en este mapa. */
  endless: number;
}

export interface TdProgress {
  maps: Record<string, MapProgress>;
}

export const emptyTdProgress = (): TdProgress => ({ maps: {} });
/** Niveles de un mapa por su id (el máximo si no existe). */
export const mapLevels = (id: string): number => mapById(id)?.levels ?? MAX_LEVELS;
const emptyMap = (levels: number): MapProgress => ({ stars: Array(levels).fill(0), endless: 0 });

const int = (v: unknown, lo: number, hi: number) => (typeof v === 'number' && Number.isInteger(v) ? Math.max(lo, Math.min(hi, v)) : lo);

export function parseTdProgress(raw: string | null): TdProgress {
  const out = emptyTdProgress();
  if (!raw) return out;
  try {
    const d: unknown = JSON.parse(raw);
    const maps = d && typeof d === 'object' ? (d as { maps?: unknown }).maps : null;
    if (!maps || typeof maps !== 'object') return out;
    for (const m of TD_MAPS) {
      const v = (maps as Record<string, unknown>)[m.id];
      if (!v || typeof v !== 'object') continue;
      const o = v as Record<string, unknown>;
      const arr = Array.isArray(o.stars) ? o.stars : [];
      const stars = Array.from({ length: m.levels }, (_, i) => int(arr[i], 0, 3));
      // Los niveles se superan en orden: lo que venga detrás de un hueco no cuenta
      const gap = stars.indexOf(0);
      if (gap >= 0) for (let i = gap; i < stars.length; i++) stars[i] = 0;
      out.maps[m.id] = { stars, endless: int(o.endless, 0, 9999) };
    }
  } catch {
    // corrupto: sin progreso
  }
  return out;
}

export const mapProgress = (p: TdProgress, id: string): MapProgress => p.maps[id] ?? emptyMap(mapLevels(id));

/** Niveles superados de un mapa. */
export const levelsCleared = (p: TdProgress, id: string): number => mapProgress(p, id).stars.filter((s) => s > 0).length;

/** Niveles que hay que superar de un mapa (con `total` niveles) para abrir el siguiente: la mitad, redondeando hacia arriba. */
export const levelsNeeded = (total: number): number => Math.ceil(total * 0.5);

/** El primer mapa siempre; cada uno al superar al menos la mitad de los niveles del anterior. */
export function isMapUnlocked(p: TdProgress, index: number): boolean {
  if (index <= 0) return true;
  const prev = TD_MAPS[index - 1];
  return !!prev && isMapUnlocked(p, index - 1) && levelsCleared(p, prev.id) >= levelsNeeded(prev.levels);
}

/** Nivel (1-based) abierto si el mapa lo está y el anterior está superado. */
export function isLevelUnlocked(p: TdProgress, mapIdx: number, level: number): boolean {
  const m = TD_MAPS[mapIdx];
  if (!m || level < 1 || level > m.levels || !isMapUnlocked(p, mapIdx)) return false;
  return level === 1 || mapProgress(p, m.id).stars[level - 2] > 0;
}

/** El infinito de un mapa se abre al superar TODOS sus niveles. */
export const isEndlessUnlocked = (p: TdProgress, id: string): boolean => levelsCleared(p, id) >= mapLevels(id);

/** Pantalla de niveles del menú: rejilla de LEVEL_COLS columnas encima del botón del infinito (en LEVEL_GRID_BOTTOM). */
export const LEVEL_COLS = 5;
export const LEVEL_GRID_BOTTOM = 364;
export function levelBox(i: number): { x: number; y: number; w: number; h: number } {
  const bw = 806 / LEVEL_COLS + 2;
  return { x: 72 + (i % LEVEL_COLS) * bw, y: 104 + Math.floor(i / LEVEL_COLS) * 82, w: bw - 10, h: 74 };
}

export const mapStars = (p: TdProgress, id: string): number => mapProgress(p, id).stars.reduce((a, b) => a + b, 0);
export const totalStars = (p: TdProgress): number => TD_MAPS.reduce((n, m) => n + mapStars(p, m.id), 0);

/** Estrellas al ganar: 3 sin perder más del 10 % de la base, 2 con más de la mitad, 1 si aguanta. */
export function starsFor(hp: number, maxHp: number, won: boolean): number {
  if (!won || hp <= 0) return 0;
  const r = hp / Math.max(1, maxHp);
  return r >= 0.9 ? 3 : r >= 0.5 ? 2 : 1;
}

export interface TdOutcome {
  mapId: string;
  /** Nivel jugado (1..niveles del mapa) o 0 para el infinito. */
  level: number;
  /** Oleadas superadas. */
  waves: number;
  won: boolean;
  stars: number;
  /** Jefes de oleada vencidos (cada uno, tickets extra). */
  chiefs?: number;
}

export interface TdRewards {
  tickets: number;
  candies: number;
  /** Estrellas conseguidas por primera vez (premio extra). */
  newStars: number;
  /** Nuevo récord del infinito. */
  newRecord: boolean;
  /** Primera vez que se supera este nivel. */
  firstClear: boolean;
  /** Tickets extra por los jefes de oleada (ya sumados en `tickets`). */
  chiefTickets: number;
  /** Primera victoria del día (economy.ts): tickets ya sumados en `tickets` (y sus caramelos en `candies`). La pone la escena. */
  firstWin?: number;
}

/** Tickets por jefes de oleada vencidos (con tope). */
export const chiefTicketsFor = (n: number | undefined): number => Math.min(CHIEF_TICKETS_MAX, Math.max(0, Math.floor(n ?? 0)) * CHIEF_TICKETS);

/** Premio extra por cada estrella nueva. 23/12: los tickets de la Defensa de torres, el doble (como en los demás modos). */
export const STAR_TICKETS = 10;
export const STAR_CANDIES = 4;
/**
 * Economía (06/11): caramelos por cada ticket de oleadas y victoria (los de jefes de oleada y estrellas no cuentan),
 * como el CANDY_PER_TICKET del juego normal. Antes un nivel repetido no daba ningún caramelo.
 */
export const TD_CANDY_PER_TICKET = 2;
/** Tickets extra la primera vez que superas cada nivel. */
export const FIRST_CLEAR_TICKETS = 10;
/** Jefe final del mapa la primera vez: tickets y caramelos (antes 20 y 5). */
export const MAP_BOSS_TICKETS = 40;
export const MAP_BOSS_CANDIES = 15;
/** Infinito: tope de tickets por oleadas y caramelos extra por récord (desde la oleada 10; antes 2). */
export const ENDLESS_TICKETS_MAX = 80;
export const ENDLESS_RECORD_CANDIES = 5;

export function rewardsFor(o: TdOutcome, before: MapProgress, mapTier = 0): TdRewards {
  const w = Math.max(0, Math.floor(o.waves));
  if (o.level <= 0) {
    const newRecord = w > before.endless;
    const chiefTickets = chiefTicketsFor(o.chiefs);
    const base = Math.min(ENDLESS_TICKETS_MAX, w);
    return {
      tickets: base + chiefTickets,
      candies: base * TD_CANDY_PER_TICKET + (newRecord && w >= 10 ? ENDLESS_RECORD_CANDIES : 0),
      newStars: 0, newRecord, firstClear: false, chiefTickets,
    };
  }
  const stars = o.won ? Math.max(0, Math.min(3, o.stars)) : 0;
  const prev = before.stars[o.level - 1] ?? 0;
  const newStars = Math.max(0, stars - prev);
  const boss = o.level >= (mapById(o.mapId)?.levels ?? Math.max(1, before.stars.length));
  const chiefTickets = chiefTicketsFor(o.chiefs);
  const first = o.won && prev === 0;
  // Lo que se gana jugando (oleadas y victoria): da también caramelos, al cambio
  const played = Math.floor((w * 2) / 3) + (o.won ? 5 + Math.floor((mapTier * 2) / 3) : 0);
  return {
    chiefTickets,
    tickets: chiefTickets + played + newStars * STAR_TICKETS + (first ? FIRST_CLEAR_TICKETS : 0) + (boss && first ? MAP_BOSS_TICKETS : 0),
    candies: played * TD_CANDY_PER_TICKET + newStars * STAR_CANDIES + (boss && first ? MAP_BOSS_CANDIES : 0),
    newStars,
    newRecord: false,
    firstClear: o.won && prev === 0,
  };
}

export function withOutcome(p: TdProgress, o: TdOutcome): TdProgress {
  const cur = mapProgress(p, o.mapId);
  const next: MapProgress = { stars: [...cur.stars], endless: cur.endless };
  if (o.level <= 0) next.endless = Math.max(cur.endless, Math.floor(o.waves));
  else if (o.won && o.level <= cur.stars.length) next.stars[o.level - 1] = Math.max(cur.stars[o.level - 1], Math.min(3, Math.max(1, o.stars)));
  return { maps: { ...p.maps, [o.mapId]: next } };
}

export function loadTdProgress(storage: StorageLike | null = activeStorage()): TdProgress {
  try {
    return parseTdProgress(storage?.getItem(TD_KEY) ?? null);
  } catch {
    return emptyTdProgress();
  }
}

/** Guarda el resultado y devuelve los premios (quien llama los suma con addTickets/addCandies). */
export function submitTdOutcome(o: TdOutcome, storage: StorageLike | null = activeStorage()): TdRewards {
  const p = loadTdProgress(storage);
  const tier = TD_MAPS.find((m) => m.id === o.mapId)?.tier ?? 0;
  const rewards = rewardsFor(o, mapProgress(p, o.mapId), tier);
  try {
    storage?.setItem(TD_KEY, JSON.stringify({ v: TD_VERSION, ...withOutcome(p, o) }));
  } catch {
    // sin almacenamiento
  }
  return rewards;
}
