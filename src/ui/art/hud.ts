// Marcos del HUD clásico y del táctil: las mismas placas de metal que los poderes, ranuras del color del tipo y
// contadores con icono. Coordenadas reales de pantalla.
//
// Uso (en GameScene, franjas del HUD de layout.ts):
//   drawHudFrame(g, x, y, w, h);                        // panel
//   drawSlotFrame(g, x, y, w, h, typeColor(m.type), ready); // ranura de poder (apagada si recarga)
//   const c = addCounter(this, x, y, 'coin');  c.set(12);  // icono + número
import Phaser from 'phaser';
import { addIcon, type IconName } from './icons';
import { metalPanel, STEEL_EDGE } from './skillArt';
import { FONT } from '../theme';

/** Panel del HUD: placa de metal (skillArt.ts), de acero o del color que se le diga. */
export function drawHudFrame(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, edge = STEEL_EDGE) {
  metalPanel(g, x + 3, y + 3, w - 6, h - 6, edge);
  return g;
}

/** Ranura de poder: placa del color del tipo; de acero mientras recarga. */
export function drawSlotFrame(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, typeCol: number, ready = true) {
  return drawHudFrame(g, x, y, w, h, ready ? typeCol : 0x4a5474);
}

/** Contador con icono pixel (monedas, llaves, bombas, tickets…). Devuelve un objeto con set(n). */
export function addCounter(scene: Phaser.Scene, x: number, y: number, icon: IconName, scale = 3, size = 30) {
  const img = addIcon(scene, x, y, icon, scale).setScrollFactor(0);
  const text = scene.add
    .text(x + 8 * scale + 10, y, '0', { fontFamily: FONT, fontSize: `${size}px`, fontStyle: 'bold', color: '#ffffff' })
    .setOrigin(0, 0.5)
    .setStroke('#101828', 6)
    .setScrollFactor(0);
  let last = -1;
  return {
    img,
    text,
    set(n: number) {
      if (n === last) return;
      // Salto pequeño al cambiar, para que se note
      if (last >= 0) scene.tweens.add({ targets: [img, text], scale: '+=0.15', duration: 90, yoyo: true });
      last = n;
      text.setText(String(n));
    },
    setDepth(d: number) {
      img.setDepth(d);
      text.setDepth(d);
      return this;
    },
  };
}
