// Defensa de torres (modo nuevo): mapas en rejilla con caminos fijos. Unos tienen un solo camino con curvas y otros
// dos o tres entradas que confluyen hacia la base. Lógica pura, sin Phaser, para poder testearla.

/** Tan anchos como una sala del modo Normal: el mapa llega de pared a pared. */
export const TD_COLS = 20;
export const TD_ROWS = 11;

export interface Cell {
  x: number;
  y: number;
}

export interface TdMap {
  id: string;
  name: string;
  /** Bioma del juego normal (colores, baldosas y Pokémon salvajes). */
  biome: string;
  /** Texto corto para el menú. */
  desc: string;
  /** Esquinas de cada camino, de la entrada a la base (tramos rectos en horizontal o vertical). */
  paths: Cell[][];
  /** Casillas con roca o agua donde no se puede colocar. */
  blocked: Cell[];
  /** Dificultad del mapa: 0 el primero, sube de uno en uno. */
  tier: number;
  /** Dinero al empezar cada nivel. */
  startMoney: number;
  /** Plantilla de la que sale (para el arte: decoración distinta). */
  layout: number;
  /** Plantilla volteada en horizontal. */
  mirrored: boolean;
  /** Niveles del mapa (de MIN_LEVELS a MAX_LEVELS, crecen con la dificultad); el último trae jefe legendario. */
  levels: number;
}

/** Niveles del primer y del último mapa. */
export const MIN_LEVELS = 10;
export const MAX_LEVELS = 15;
/** Niveles de un mapa según su dificultad: 10 en los dos primeros y 15 en los últimos, subiendo poco a poco. */
export const levelsForTier = (tier: number): number =>
  MIN_LEVELS + Math.max(0, Math.min(MAX_LEVELS - MIN_LEVELS, Math.round((Math.max(0, tier) * (MAX_LEVELS - MIN_LEVELS)) / 15 - 0.01)));

const c = (x: number, y: number): Cell => ({ x, y });
/**
 * Casilla de una plantilla. Están dibujadas en 16 columnas y se reparten en las TD_COLS del mapa: se añade una tras las
 * columnas 2, 6, 9 y 13, así los tramos rectos siguen rectos y lo que iba pegado sigue pegado.
 */
export const cell16 = (x: number, y: number): Cell => c(x + [2, 6, 9, 13].filter((k) => x > k).length, y);

const p = cell16;

/** Plantillas de camino: unas de un solo camino con curvas y otras de 2-3 entradas que confluyen. */
interface Layout {
  paths: Cell[][];
  blocked: Cell[];
  shape: string;
}

export const LAYOUTS: readonly Layout[] = [
  { shape: 'Un camino con curvas', paths: [[p(0, 2), p(5, 2), p(5, 7), p(10, 7), p(10, 3), p(15, 3)]], blocked: [p(2, 8), p(13, 8), p(8, 1), p(14, 10)] },
  { shape: 'Un túnel en zigzag', paths: [[p(0, 1), p(13, 1), p(13, 4), p(2, 4), p(2, 8), p(15, 8)]], blocked: [p(7, 6), p(8, 6), p(15, 4), p(0, 10)] },
  {
    shape: 'Dos entradas que se juntan',
    paths: [[p(0, 2), p(7, 2), p(7, 5), p(15, 5)], [p(0, 9), p(7, 9), p(7, 5), p(15, 5)]],
    blocked: [p(12, 1), p(13, 1), p(12, 9), p(13, 9), p(3, 5)],
  },
  { shape: 'Un sendero largo que sube y baja', paths: [[p(3, 0), p(3, 8), p(8, 8), p(8, 2), p(12, 2), p(12, 10)]], blocked: [p(0, 5), p(15, 1), p(15, 6), p(6, 10)] },
  {
    shape: 'Dos entradas que se cruzan',
    paths: [
      [p(6, 0), p(6, 4), p(11, 4), p(11, 8), p(15, 8)],
      [p(0, 9), p(4, 9), p(4, 4), p(11, 4), p(11, 8), p(15, 8)],
    ],
    blocked: [p(1, 2), p(9, 1), p(14, 3), p(8, 9), p(13, 10)],
  },
  {
    shape: 'Tres entradas en paralelo',
    paths: [
      [p(0, 1), p(8, 1), p(8, 5), p(15, 5)],
      [p(0, 5), p(8, 5), p(15, 5)],
      [p(0, 9), p(8, 9), p(8, 5), p(15, 5)],
    ],
    blocked: [p(4, 3), p(4, 7), p(12, 2), p(12, 8)],
  },
  { shape: 'Una espiral hacia el centro', paths: [[p(0, 1), p(14, 1), p(14, 9), p(1, 9), p(1, 3), p(12, 3), p(12, 7), p(4, 7), p(4, 5), p(9, 5)]], blocked: [p(15, 5), p(0, 6)] },
  {
    shape: 'Tres entradas que confluyen',
    paths: [
      [p(0, 2), p(6, 2), p(6, 5), p(15, 5)],
      [p(6, 10), p(6, 7), p(10, 7), p(10, 5), p(15, 5)],
      [p(12, 0), p(12, 3), p(10, 3), p(10, 5), p(15, 5)],
    ],
    blocked: [p(2, 7), p(14, 9), p(3, 0), p(14, 1)],
  },
  // Mapas avanzados: bucles que se cruzan, bifurcaciones y cuatro entradas
  { shape: 'Un camino con un bucle que se cruza', paths: [[p(0, 3), p(10, 3), p(10, 8), p(6, 8), p(6, 1), p(14, 1), p(14, 9)]], blocked: [p(2, 8), p(12, 5), p(3, 0), p(8, 10)] },
  {
    shape: 'Una entrada que se bifurca',
    paths: [
      [p(0, 5), p(4, 5), p(4, 1), p(11, 1), p(11, 5), p(15, 5)],
      [p(0, 5), p(4, 5), p(4, 9), p(11, 9), p(11, 5), p(15, 5)],
    ],
    blocked: [p(2, 2), p(13, 8), p(7, 0), p(7, 10)],
  },
  {
    shape: 'Cuatro entradas que confluyen',
    paths: [
      [p(0, 1), p(5, 1), p(5, 5), p(15, 5)],
      [p(0, 9), p(5, 9), p(5, 5), p(15, 5)],
      [p(10, 0), p(10, 2), p(8, 2), p(8, 5), p(15, 5)],
      [p(10, 10), p(10, 8), p(8, 8), p(8, 5), p(15, 5)],
    ],
    blocked: [p(2, 5), p(12, 2), p(12, 8), p(2, 7)],
  },
  {
    shape: 'Un bucle doble con dos entradas',
    paths: [
      [p(0, 2), p(7, 2), p(7, 8), p(3, 8), p(3, 5), p(12, 5), p(12, 9), p(15, 9)],
      [p(10, 0), p(10, 5), p(12, 5), p(12, 9), p(15, 9)],
    ],
    blocked: [p(1, 0), p(13, 7), p(5, 0), p(9, 9)],
  },
  // Fases añadidas (Psíquico y Normal): dos entradas enfrentadas que bajan juntas al centro y una serpentina con tres entradas
  {
    shape: 'Dos entradas enfrentadas que bajan juntas al centro',
    paths: [
      [p(0, 1), p(6, 1), p(6, 4), p(3, 4), p(3, 8), p(12, 8), p(12, 6), p(8, 6)],
      [p(15, 1), p(9, 1), p(9, 4), p(3, 4), p(3, 8), p(12, 8), p(12, 6), p(8, 6)],
    ],
    blocked: [p(1, 6), p(14, 4), p(7, 10), p(11, 2)],
  },
  {
    shape: 'Una serpentina con tres entradas',
    paths: [
      [p(0, 2), p(13, 2), p(13, 5), p(2, 5), p(2, 8), p(15, 8)],
      [p(7, 0), p(7, 2), p(13, 2), p(13, 5), p(2, 5), p(2, 8), p(15, 8)],
      [p(15, 6), p(4, 6), p(4, 8), p(15, 8)],
    ],
    blocked: [p(4, 0), p(10, 4), p(0, 9), p(14, 10)],
  },
];

/**
 * Los 18 mapas (una fase por tipo, themes.ts), de principiante a experto: nombre, bioma, plantilla y si va volteada.
 * Ningún mapa repite la plantilla del anterior y los últimos usan las más enrevesadas (bucles, bifurcaciones, cuatro
 * entradas, serpentina). Los ids y el orden no cambian (el guardado va por id): los mapas nuevos van al final. Cada
 * nivel además cambia el mapa (variants.ts).
 */
const MAP_LIST: readonly [string, string, string, number, boolean][] = [
  ['pradera', 'Pradera Verde', 'bosque', 0, false],
  ['gruta', 'Gruta Honda', 'cueva', 1, false],
  ['arboleda', 'Arboleda Brisa', 'bosque', 3, false],
  ['costa', 'Costa Coral', 'mar', 2, false],
  ['cantera', 'Cantera Roja', 'cueva', 9, false],
  ['nevada', 'Ladera Nevada', 'nieve', 8, false],
  ['ciudad', 'Ciudad Voltio', 'ciudad', 4, false],
  ['cienaga', 'Ciénaga Turbia', 'pantano', 5, false],
  ['glaciar', 'Glaciar Eterno', 'nieve', 6, false],
  ['volcan', 'Cráter Ígneo', 'volcan', 7, false],
  ['arrecife', 'Arrecife Hondo', 'mar', 9, true],
  ['torre', 'Torre Espectral', 'torre', 8, true],
  ['fundicion', 'Fundición', 'ciudad', 10, false],
  ['lodazal', 'Lodazal Negro', 'pantano', 11, false],
  ['caldera', 'Caldera Final', 'volcan', 10, true],
  ['cumbre', 'Cumbre Celeste', 'cumbre', 11, true],
  ['templo', 'Templo Mental', 'ciudad', 12, false],
  ['origen', 'Sala del Origen', 'cumbre', 13, false],
];

const flip = (q: Cell, m: boolean): Cell => (m ? c(TD_COLS - 1 - q.x, q.y) : q);

export const TD_MAPS: readonly TdMap[] = MAP_LIST.map(([id, name, biome, layout, mirrored], tier) => {
  const L = LAYOUTS[layout];
  const n = new Set(L.paths.map((p) => `${p[0].x},${p[0].y}`)).size;
  return {
    id, name, biome, tier, layout, mirrored,
    startMoney: 240 + tier * 10,
    levels: levelsForTier(tier),
    desc: `${L.shape}${n > 1 ? ` (${n} entradas)` : ''}. ${tier < 4 ? 'Para empezar.' : tier < 9 ? 'Dificultad media.' : tier < 13 ? 'Difícil.' : 'Solo para expertos.'}`,
    paths: L.paths.map((p) => p.map((q) => flip(q, mirrored))),
    blocked: L.blocked.map((q) => flip(q, mirrored)),
  };
});

export const mapById = (id: string): TdMap | undefined => TD_MAPS.find((m) => m.id === id);
export const mapIndex = (id: string): number => TD_MAPS.findIndex((m) => m.id === id);

const key = (x: number, y: number) => `${x},${y}`;

/** Casillas por las que pasa un camino, en orden (sin repetir la esquina al girar). */
export function pathCells(path: readonly Cell[]): Cell[] {
  const out: Cell[] = [];
  for (let i = 0; i < path.length - 1; i++) {
    const a = path[i];
    const b = path[i + 1];
    const dx = Math.sign(b.x - a.x);
    const dy = Math.sign(b.y - a.y);
    let x = a.x;
    let y = a.y;
    if (i === 0) out.push(c(x, y));
    while (x !== b.x || y !== b.y) {
      x += dx;
      y += dy;
      out.push(c(x, y));
    }
  }
  return out;
}

/** La base: el final común de todos los caminos. */
export const baseCell = (m: TdMap): Cell => m.paths[0][m.paths[0].length - 1];
/** Entradas distintas (una bifurcación comparte entrada entre dos caminos). */
export const entryCells = (m: TdMap): Cell[] => {
  const seen = new Set<string>();
  return m.paths.map((p) => p[0]).filter((q) => !seen.has(key(q.x, q.y)) && !!seen.add(key(q.x, q.y)));
};

/** Todas las casillas de camino (de cualquier entrada). */
export function roadSet(m: TdMap): Set<string> {
  const s = new Set<string>();
  for (const p of m.paths) for (const q of pathCells(p)) s.add(key(q.x, q.y));
  return s;
}

/** ¿Se puede colocar una torre en esta casilla? (dentro, sin camino, roca ni base). */
export function isBuildable(m: TdMap, x: number, y: number, road = roadSet(m)): boolean {
  if (x < 0 || y < 0 || x >= TD_COLS || y >= TD_ROWS) return false;
  if (road.has(key(x, y))) return false;
  return !m.blocked.some((b) => b.x === x && b.y === y);
}

export function buildableCells(m: TdMap): Cell[] {
  const road = roadSet(m);
  const out: Cell[] = [];
  for (let y = 0; y < TD_ROWS; y++) for (let x = 0; x < TD_COLS; x++) if (isBuildable(m, x, y, road)) out.push(c(x, y));
  return out;
}

/** Puntos (centros de casilla) que siguen los enemigos de tierra: las esquinas del camino. */
export const pathPoints = (path: readonly Cell[]): { x: number; y: number }[] => path.map((p) => ({ x: p.x + 0.5, y: p.y + 0.5 }));

/** Largo del recorrido en casillas. */
export function polyLength(pts: readonly { x: number; y: number }[]): number {
  let n = 0;
  for (let i = 1; i < pts.length; i++) n += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  return n;
}

/** Posición y dirección a `d` casillas del comienzo del recorrido. */
export function pointAt(pts: readonly { x: number; y: number }[], d: number): { x: number; y: number; dx: number; dy: number } {
  let left = Math.max(0, d);
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (left <= len || i === pts.length - 1) {
      const k = len > 0 ? Math.min(1, left / len) : 1;
      return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, dx: len > 0 ? (b.x - a.x) / len : 0, dy: len > 0 ? (b.y - a.y) / len : 0 };
    }
    left -= len;
  }
  const p = pts[pts.length - 1];
  return { x: p.x, y: p.y, dx: 0, dy: 0 };
}
