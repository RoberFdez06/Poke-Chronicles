// Baldosa del suelo de cada bioma, para repetir con TileSprite (el dibujo está en floorArt.ts).
import type Phaser from 'phaser';
import { FLOOR_ART, floorPixels } from './floorArt';
import { tileTexture } from './pixTexture';

/** Lo mínimo que hace falta de un bioma (coincide con `Biome` de src/level/biomes.ts). */
export interface BiomeLook {
  id: string;
  colors: { floor: number; wall: number; rock: number; rockTop: number; bush: number; puddle: number; hole: number };
}

/** Píxeles de una casilla. */
export const TILE = 32;

/** Aclara (f > 0) u oscurece (f < 0) un color. */
export function shade(c: number, f: number): number {
  const ch = (v: number) => Math.max(0, Math.min(255, Math.round(f >= 0 ? v + (255 - v) * f : v * (1 + f))));
  return (ch((c >> 16) & 255) << 16) | (ch((c >> 8) & 255) << 8) | ch(c & 255);
}

/** Crea (una vez) el suelo del bioma y devuelve su clave. */
export const bakeFloor = (scene: Phaser.Scene, { id, colors }: BiomeLook): string => tileTexture(scene, `tile-${id}-floor`, FLOOR_ART, () => floorPixels(id, colors.floor));
