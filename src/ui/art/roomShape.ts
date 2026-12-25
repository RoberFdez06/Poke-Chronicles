// Formas de sala: los muros 'X' se unen. El borde que da al suelo es pared (con canto, contorno y sombra) y el resto es
// el paisaje de fuera, así una sala en L o en cruz se ve como una sala de verdad recortada.
import Phaser from 'phaser';
import { addOutside } from './roomDecor';
import { shade, type BiomeLook } from './tiles';

type Cell = string;
type Grid = readonly (readonly Cell[])[];
const OUTLINE = 0x18202c;

const at = (grid: Grid, x: number, y: number): Cell | undefined => grid[y]?.[x];

/**
 * Dibuja las casillas 'X'. `room` es el interior (suelo), `tile` el lado de una casilla, `wall` el grosor de la
 * pared de la sala y `cell` la celda de la sala en el mapa (para que el paisaje case con el de fuera).
 */
export function drawShapedWalls(
  scene: Phaser.Scene,
  grid: Grid,
  room: { x0: number; y0: number },
  tile: number,
  wall: number,
  b: BiomeLook,
  wallKey: string,
  wallScale: number,
  cell: { x: number; y: number },
) {
  const rows = grid.length;
  const cols = grid[0]?.length ?? 0;
  // Fuera de la cuadrícula cuenta como muro (se funde con la pared de la sala)
  const solid = (x: number, y: number) => x < 0 || y < 0 || x >= cols || y >= rows || at(grid, x, y) === 'X';
  const edge = (x: number, y: number) => {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (!solid(x + dx, y + dy)) return true;
    return false;
  };
  const lip = shade(b.colors.wall, 0.4);
  const g = scene.add.graphics().setDepth(0.64);
  const shadow = scene.add.graphics().setDepth(0.31);
  for (let ty = 0; ty < rows; ty++) {
    for (let tx = 0; tx < cols; tx++) {
      if (at(grid, tx, ty) !== 'X') continue;
      const x = room.x0 + tx * tile;
      const y = room.y0 + ty * tile;
      if (!edge(tx, ty)) {
        // Hueco: paisaje de fuera, que también tapa la pared de la sala si está pegado a ella
        const ex0 = tx === 0 ? x - wall : x;
        const ey0 = ty === 0 ? y - wall : y;
        const ex1 = tx === cols - 1 ? x + tile + wall : x + tile;
        const ey1 = ty === rows - 1 ? y + tile + wall : y + tile;
        addOutside(scene, b, ex0, ey0, ex1 - ex0, ey1 - ey0, 0.62, cell);
        continue;
      }
      // Borde: pared del bioma
      scene.add.tileSprite(x, y, tile, tile, wallKey).setOrigin(0).setTileScale(wallScale).setTilePosition((x - room.x0) / wallScale, (y - room.y0) / wallScale).setDepth(0.63);
      // Contorno y canto en los lados que dan al suelo; sombra sobre el suelo de abajo y de los lados
      if (!solid(tx, ty + 1)) {
        g.fillStyle(shade(b.colors.wall, -0.45), 1).fillRect(x, y + tile - 8, tile, 6);
        g.fillStyle(OUTLINE, 1).fillRect(x, y + tile - 2, tile, 2);
        for (let s = 0; s < 4; s++) shadow.fillStyle(0x000000, 0.2 - s * 0.045).fillRect(x, y + tile + s * 4, tile, 4);
      }
      if (!solid(tx, ty - 1)) {
        g.fillStyle(OUTLINE, 1).fillRect(x, y, tile, 2);
        g.fillStyle(lip, 1).fillRect(x, y + 2, tile, 3);
      }
      if (!solid(tx - 1, ty)) {
        g.fillStyle(OUTLINE, 1).fillRect(x, y, 2, tile);
        g.fillStyle(lip, 0.8).fillRect(x + 2, y, 2, tile);
        for (let s = 0; s < 3; s++) shadow.fillStyle(0x000000, 0.12 - s * 0.035).fillRect(x - (s + 1) * 4, y, 4, tile);
      }
      if (!solid(tx + 1, ty)) {
        g.fillStyle(OUTLINE, 1).fillRect(x + tile - 2, y, 2, tile);
        g.fillStyle(shade(b.colors.wall, -0.35), 1).fillRect(x + tile - 5, y, 3, tile);
        for (let s = 0; s < 3; s++) shadow.fillStyle(0x000000, 0.12 - s * 0.035).fillRect(x + tile + s * 4, y, 4, tile);
      }
    }
  }
}
