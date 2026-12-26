// Formas de sala: los muros 'X' se unen. El borde que da al suelo es la pared del bioma y el resto, el paisaje de fuera, así
// una sala en L o en cruz se ve como una sala de verdad recortada.
import type Phaser from 'phaser';
import { addOutside } from './roomDecor';
import type { Corner } from './roomWalls';
import type { BiomeLook } from './tiles';
import { addWallCorner, addWallStrip, addWallTip } from './wallSet';

type Cell = string;
type Grid = readonly (readonly Cell[])[];

/**
 * Dibuja las casillas 'X'. `room` es el interior (suelo), `tile` el lado de una casilla, `wall` el grosor de la pared de la
 * sala, `px` las unidades por píxel y `cell` la celda de la sala en el mapa (para que el paisaje case con el de fuera).
 */
export function drawShapedWalls(scene: Phaser.Scene, grid: Grid, room: { x0: number; y0: number }, tile: number, wall: number, b: BiomeLook, px: number, cell: { x: number; y: number }) {
  const rows = grid.length;
  const cols = grid[0]?.length ?? 0;
  // Fuera de la cuadrícula cuenta como muro (se funde con la pared de la sala)
  const solid = (x: number, y: number) => x < 0 || y < 0 || x >= cols || y >= rows || grid[y][x] === 'X';
  const X = (tx: number) => room.x0 + tx * tile;
  const Y = (ty: number) => room.y0 + ty * tile;
  // Lo de dentro del muro: paisaje de fuera, que también tapa la pared de la sala si está pegado a ella
  for (let ty = 0; ty < rows; ty++) for (let tx = 0; tx < cols; tx++) {
    if (grid[ty][tx] !== 'X') continue;
    const [x0, y0] = [tx === 0 ? X(0) - wall : X(tx), ty === 0 ? Y(0) - wall : Y(ty)];
    const [x1, y1] = [tx === cols - 1 ? X(cols) + wall : X(tx + 1), ty === rows - 1 ? Y(rows) + wall : Y(ty + 1)];
    addOutside(scene, b, x0, y0, x1 - x0, y1 - y0, 0.62, cell);
  }
  /** Tramos seguidos de una línea de la cuadrícula en los que de un lado hay muro y del otro suelo. */
  const runs = (n: number, on: (i: number) => boolean, f: (a: number, z: number) => void) => {
    for (let i = 0; i < n; i++) if (on(i)) {
      const a = i;
      while (i < n && on(i)) i++;
      f(a, i);
    }
  };
  // De los lados primero; encima, las de abajo y las de arriba, que son las que enseñan la cara
  for (let tx = 1; tx < cols; tx++) {
    runs(rows, (y) => solid(tx - 1, y) && !solid(tx, y), (a, z) => addWallStrip(scene, b, 'left', Y(a), Y(z), X(tx), 0.63, px));
    runs(rows, (y) => !solid(tx - 1, y) && solid(tx, y), (a, z) => addWallStrip(scene, b, 'right', Y(a), Y(z), X(tx), 0.63, px));
  }
  for (let ty = 1; ty < rows; ty++) {
    runs(cols, (x) => !solid(x, ty - 1) && solid(x, ty), (a, z) => addWallStrip(scene, b, 'down', X(a), X(z), Y(ty), 0.632, px));
    runs(cols, (x) => solid(x, ty - 1) && !solid(x, ty), (a, z) => addWallStrip(scene, b, 'up', X(a), X(z), Y(ty), 0.634, px));
  }
  // Los vértices: con un solo hueco es una esquina de la sala; con un solo muro, un saliente
  for (let ty = 0; ty <= rows; ty++) for (let tx = 0; tx <= cols; tx++) {
    const q = [solid(tx - 1, ty - 1), solid(tx, ty - 1), solid(tx - 1, ty), solid(tx, ty)];
    const n = q.filter(Boolean).length;
    // Las cuatro de siempre ya las pone roomDecor
    const usual = (tx === 0 || tx === cols) && (ty === 0 || ty === rows);
    if (n === 3 && !usual) addWallCorner(scene, b, (['se', 'sw', 'ne', 'nw'] as Corner[])[q.indexOf(false)], X(tx), Y(ty), 0.636, px);
    else if (n === 1) {
      const i = q.indexOf(true);
      addWallTip(scene, b, X(tx), Y(ty), i % 2 ? 1 : -1, i > 1 ? 1 : -1, 0.638, px);
    }
  }
}
