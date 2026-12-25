// Arte de la megaevolución de las torres (Defensa de torres, nivel 6): el destello de la transformación (la crisálida
// y el símbolo mega de megaFx) y el aura mega que llevan siempre: aro de tres colores a los pies que gira, gemas mega que
// suben y el símbolo mega flotando sobre la cabeza. Con pocos efectos (lowFx) queda quieto. Solo dibujo: la lógica está en
// src/data/towerDefense/towers.ts y engine.ts.
import Phaser from 'phaser';
import { lowFx } from '../theme';
import { drawMegaSymbol, playerMegaFx } from './megaFx';
import { megaGems, megaHoop } from './strokes';

type G = Phaser.GameObjects.Graphics;

/** Destello de la megaevolución de una torre: el de megaFx (piedra, rayos, crisálida y símbolo). Devuelve los ms. */
export function towerMegaFx(scene: Phaser.Scene, x: number, y: number, feetY: number, color: number, depth = 40): number {
  return playerMegaFx(scene, x, y, feetY, color, depth);
}

/** Aura mega de una torre de nivel 6. `g` va en el escenario de píxel y se redibuja en cada fotograma. */
export function drawMegaAura(g: G, x: number, y: number, t0: number) {
  const still = lowFx();
  const t = still ? 0 : t0;
  megaHoop(g, x, y, 26, t, 1.7);
  megaGems(g, x, y - 2, 22, 56, still ? 4 : 8, t, 5.5);
  drawMegaSymbol(g, x + 20, y - 60 + (still ? 0 : Math.sin(t / 300) * 2), 11, t);
}
