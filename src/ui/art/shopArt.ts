// Sala de la tienda: interior completo (stage.ts) con luces y destellos. Solo dibujo: precios y compra siguen en
// GameScene (`buildShop` / `buy`).
import Phaser from 'phaser';
import { lowFx } from '../theme';
import { buildInterior, stageAnim } from './stage';
import { addBurst } from './gachaMachine';

export interface ShopArt {
  /** Destello dorado al comprar el artículo `k`. */
  sold(k: number): void;
  destroy(): void;
}

/** (x0, y0) = esquina del interior; `door`: hay puerta arriba (el tendero se pone a su izquierda). */
export function buildShopArt(scene: Phaser.Scene, x0: number, y0: number, cx: number, cy: number, offsets: readonly number[], door: boolean): ShopArt {
  const objs = [
    buildInterior(scene, 'shop', x0, y0, door),
    stageAnim(scene, cx, cy, offsets.map((o) => ({ k: 'spark' as const, x: o / 2 - 22, y: -22, w: 44, h: 26, c: 0xffe48a, n: 3 })), 2.2),
  ];
  return {
    sold: (k) => void (lowFx() || addBurst(scene, cx + offsets[k], cy - 8, [0xffd34d, 0xffffff, 0xfff0b0], 16, 6, 70)),
    destroy: () => objs.forEach((o) => o.destroy()),
  };
}
