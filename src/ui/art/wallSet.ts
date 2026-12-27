// Pone en la sala las paredes de roomWalls.ts: tiras a lo largo de cada lado, partidas donde hay puerta, y las esquinas.
// El dibujo casa con el mundo, así que dos tiras seguidas de una sala grande no enseñan la junta.
import Phaser from 'phaser';
import { addTiled, boardTexture } from './pixTexture';
import { type Corner, type Edge, WALL_CORNER, WALL_L, WALL_OVER, WALL_T, WALL_TIP, wallCornerPixels, type WallLook, wallPixels, wallTipPixels } from './roomWalls';
import type { BiomeLook } from './tiles';

const look = (b: BiomeLook): WallLook => ({ id: b.id, ...b.colors });
const D = WALL_T + WALL_OVER;
const EPS = 0.05;

/**
 * Tira de pared de `from` a `to` (a lo largo) con el borde del suelo en `line`. `gaps`: huecos de las puertas, en la misma
 * medida. `px`: unidades del mundo por píxel.
 */
export function addWallStrip(scene: Phaser.Scene, b: BiomeLook, edge: Edge, from: number, to: number, line: number, depth: number, px: number, gaps: readonly (readonly [number, number])[] = []): Phaser.GameObjects.TileSprite[] {
  const key = boardTexture(scene, `pared-${b.id}-${edge}`, () => wallPixels(look(b), edge));
  const flat = edge === 'up' || edge === 'down';
  // Dónde empieza el dibujo por la cara de fuera
  const at = edge === 'up' || edge === 'left' ? line - WALL_T * px : line - WALL_OVER * px;
  const cuts = [...gaps].filter(([a, z]) => z > from && a < to).sort((p, q) => p[0] - q[0]);
  const out: Phaser.GameObjects.TileSprite[] = [];
  let a = from;
  for (const [g0, g1] of [...cuts, [to, to] as const]) {
    const len = g0 - a;
    if (len > 0.5) {
      // A lo hondo no se repite, pero por un pelo el primer píxel leía el último y salía una raya: de ahí el margen
      const t = flat ? addTiled(scene, a, at, len, (D - 2 * EPS) * px, key).setTilePosition((a / px) % WALL_L, EPS) : addTiled(scene, at, a, (D - 2 * EPS) * px, len, key).setTilePosition(EPS, (a / px) % WALL_L);
      out.push(t.setOrigin(0).setTileScale(px).setDepth(depth));
    }
    a = Math.max(a, g1);
  }
  return out;
}

/** Esquina de la sala: (x, y) es donde se juntan los bordes del suelo. */
export function addWallCorner(scene: Phaser.Scene, b: BiomeLook, corner: Corner, x: number, y: number, depth: number, px: number): Phaser.GameObjects.Image {
  const k = WALL_T / WALL_CORNER;
  return scene.add.image(x, y, boardTexture(scene, `esquina-${b.id}-${corner}`, () => wallCornerPixels(look(b), corner), [WALL_CORNER, WALL_CORNER])).setOrigin(corner[1] === 'e' ? 1 - k : k, corner[0] === 's' ? 1 - k : k).setScale(px).setDepth(depth);
}

/** Saliente de la pared, con la punta en (x, y); `dx`, `dy`: hacia dónde queda la pared. */
export function addWallTip(scene: Phaser.Scene, b: BiomeLook, x: number, y: number, dx: number, dy: number, depth: number, px: number): Phaser.GameObjects.Image {
  return scene.add.image(x + dx * 9 * px, y + dy * 9 * px, boardTexture(scene, `saliente-${b.id}`, () => wallTipPixels(look(b)), [WALL_TIP, WALL_TIP])).setDisplaySize(WALL_TIP * px, WALL_TIP * px).setDepth(depth);
}
