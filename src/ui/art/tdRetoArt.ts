// Marcas de los retos de la Defensa de torres: enlaces de sinergia entre torres (y el Dúo, más vistoso) y las señales de
// los enemigos con truco. Con pocos efectos (lowFx) queda quieto. Solo dibujo: la partida es engine.ts.
import Phaser from 'phaser';
import { lowFx, pixOval, strokePixelOval } from '../theme';
import { darkOf, lightOf } from './pixelFx';

type G = Phaser.GameObjects.Graphics;
const OUT = 0x18202c;
const P = 3;
const snap = (v: number) => Math.round(v / P) * P;
const px = (g: G, c: number, x: number, y: number, w = P, h = P, a = 1) => g.fillStyle(c, a).fillRect(snap(x), snap(y), w, h);

/** Enlace de sinergia entre dos torres: puntos del color del combo que avanzan; el Dúo, doble y dorado. */
export function drawLink(g: G, x1: number, y1: number, x2: number, y2: number, color: number, duo: boolean, t: number) {
  const d = Math.hypot(x2 - x1, y2 - y1);
  const n = Math.max(3, Math.floor(d / 7));
  const still = lowFx();
  const head = still ? -1 : Math.floor(t / 90) % n;
  for (let i = 1; i < n; i++) {
    const k = i / n;
    const on = i === head || i === (head + Math.floor(n / 2)) % n;
    const c = on ? 0xffffff : duo ? (i % 2 ? 0xffd34d : color) : color;
    px(g, OUT, x1 + (x2 - x1) * k - 1, y1 + (y2 - y1) * k - 1, P + 2, P + 2, 0.6);
    px(g, c, x1 + (x2 - x1) * k, y1 + (y2 - y1) * k, P, P, duo ? 1 : 0.85);
  }
  if (duo && !still) {
    const p = (Math.sin(t / 200) + 1) / 2;
    pixOval(g.fillStyle(0xffd34d, 0.15 + 0.15 * p), (x1 + x2) / 2, (y1 + y2) / 2, 16 + p * 8, undefined, P);
  }
}

/** Distintivo del combo sobre una torre: rombo pequeño del color (dorado si es Dúo). */
export function drawSynergyGem(g: G, x: number, y: number, color: number, duo: boolean) {
  g.fillStyle(OUT, 1).fillRect(x - 5, y - 2, 10, 4).fillRect(x - 2, y - 5, 4, 10).fillRect(x - 4, y - 4, 8, 8);
  g.fillStyle(duo ? 0xffd34d : color, 1).fillRect(x - 3, y - 1, 6, 2).fillRect(x - 1, y - 3, 2, 6).fillRect(x - 2, y - 2, 4, 4);
  g.fillStyle(0xffffff, 1).fillRect(x - 1, y - 2, 1, 1);
}

/** Marcas de los enemigos con truco (se dibujan junto a su barra de vida o alrededor). */
export function drawTrickMark(g: G, kind: string, x: number, y: number, sprX: number, sprY: number, t: number, color = 0xffffff) {
  const still = lowFx();
  if (kind === 'dodger') {
    // Estelas: copias desplazadas que parpadean
    if (!still) {
      const k = Math.floor(t / 120) % 3;
      g.fillStyle(0xf0f0ff, 0.35).fillRect(sprX - 18 - k * 2, sprY - 8, 4, 14).fillRect(sprX + 14 + k * 2, sprY - 8, 4, 14);
    }
    g.fillStyle(OUT, 1).fillRect(x - 12, y - 3, 10, 9);
    g.fillStyle(0xffffff, 1).fillRect(x - 11, y - 2, 2, 7).fillRect(x - 8, y - 1, 2, 5).fillRect(x - 5, y, 2, 3);
  } else if (kind === 'saboteur') {
    // Llave inglesa roja
    g.fillStyle(OUT, 1).fillRect(x - 12, y - 4, 11, 11);
    g.fillStyle(0xff5a4a, 1).fillRect(x - 11, y - 3, 3, 3).fillRect(x - 6, y - 3, 3, 3).fillRect(x - 10, y - 1, 6, 2).fillRect(x - 8, y + 1, 2, 5);
  } else if (kind === 'splitter') {
    // Dos bolitas (se parte en dos)
    g.fillStyle(OUT, 1).fillRect(x - 13, y - 3, 12, 8);
    g.fillStyle(0x7cf07a, 1).fillRect(x - 12, y - 2, 4, 6).fillRect(x - 6, y - 2, 4, 6);
  } else if (kind === 'adapter') {
    // Anillo del color del tipo que resiste
    const p = still ? 0.6 : 0.45 + 0.35 * Math.sin(t / 180);
    strokePixelOval(g.fillStyle(color, p), sprX, sprY + 6, 38, 16);
    g.fillStyle(OUT, 1).fillRect(x - 12, y - 3, 10, 10);
    g.fillStyle(color, 1).fillRect(x - 11, y - 2, 8, 8);
    g.fillStyle(darkOf(color), 1).fillRect(x - 11, y + 4, 8, 2);
    g.fillStyle(lightOf(color), 1).fillRect(x - 10, y - 1, 2, 2);
  }
}
