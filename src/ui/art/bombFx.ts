// Bomba y explosión (supervisor): la bomba en el suelo es una bola de píxeles con mecha viva que chisporrotea, parpadea
// cada vez más rápido y marca en el suelo la zona que va a volar; la explosión es un fogonazo blanco, una bola de fuego en
// capas, onda de choque, columnas de humo, escombros, brasas y una marca de quemado que se apaga despacio.
import Phaser from 'phaser';
import { lowFx } from '../theme';
import { PX, animate, darkOf, lightOf, mixColor, pixDebris, pixRing, pixBlast, pixFlash } from './pixelFx';
import { HD, puff } from './hdFx';
import { lightPillar, scorch } from './flowFx';

const OUT = 0x18202c;
const snap = (v: number) => Math.round(v / PX) * PX;
const px = (g: Phaser.GameObjects.Graphics, x: number, y: number, c: number, a = 1, s = PX) =>
  g.fillStyle(c, a).fillRect(snap(x) - s / 2, snap(y) - s / 2, s, s);

/** Dibuja la bomba (cuerpo, brillo, tapa y mecha) con su centro en (x, y); `flash` 0-1 la pone al rojo vivo. */
function bombBody(g: Phaser.GameObjects.Graphics, x: number, y: number, flash: number, bob: number) {
  const r = PX * 2.5;
  const body = mixColor(0x3b4252, 0xe53935, flash);
  for (let dy = -r; dy <= r; dy += PX) {
    for (let dx = -r; dx <= r; dx += PX) {
      const d = Math.hypot(dx, dy);
      if (d > r + PX / 2) continue;
      let c = body;
      if (d > r - PX) c = OUT;
      else if (dx < 0 && dy < 0 && d > PX) c = lightOf(body);
      else if (dx > 0 && dy > 0) c = darkOf(body);
      px(g, x + dx, y + dy + bob, c);
    }
  }
  px(g, x - PX, y - PX * 1.5 + bob, 0xffffff, 0.9, PX); // brillo
  // tapa y mecha
  px(g, x + PX * 0.5, y - r - PX * 0.5 + bob, 0x6b7280, 1, PX * 1.5);
  px(g, x + PX * 1.5, y - r - PX * 1.5 + bob, 0x8d6e63, 1, PX);
  px(g, x + PX * 2.5, y - r - PX * 2 + bob, 0x8d6e63, 1, PX);
}

/**
 * Bomba encendida que se queda a tus pies hasta que estalla (`fuseMs`). Devuelve el Graphics (se destruye al estallar,
 * llamando a `.destroy()`). Parpadea al rojo cada vez más rápido y marca en el suelo el radio de la explosión.
 */
export function bombFuse(scene: Phaser.Scene, x: number, y: number, fuseMs: number, radius: number, depth = 3): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics().setDepth(depth);
  const t0 = scene.time.now;
  const low = lowFx();
  const tick = () => {
    if (!g.active) return;
    g.clear();
    const t = scene.time.now - t0;
    const k = Math.min(1, t / fuseMs);
    // aviso en el suelo: círculo de puntos que se va llenando
    if (!low) {
      const n = 28;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const on = i / n < k + 0.1 || Math.floor(t / 120) % 2 === 0;
        px(g, x + Math.cos(a) * radius, y + 8 + Math.sin(a) * radius * 0.55, 0xff7043, on ? 0.55 : 0.18);
      }
    }
    // parpadeo cada vez más rápido
    const period = 420 - 330 * k;
    const flash = Math.floor(t / period) % 2 === 0 ? 0 : 0.35 + 0.65 * k;
    const bob = low ? 0 : Math.round(Math.sin(t / 90) * 1) * 2;
    bombBody(g, x, y, flash, bob);
    // chispas de la mecha
    if (!low) {
      const sx = x + PX * 2.5;
      const sy = y - PX * 4.5 + bob;
      px(g, sx, sy, 0xffee58, 1, PX);
      px(g, sx, sy, 0xffffff, 1, PX / 2);
      for (let i = 0; i < 3; i++) {
        const ph = ((t / 240 + i / 3) % 1);
        px(g, sx + Math.sin(i * 7 + t / 90) * PX * 1.3, sy - ph * PX * 4, ph < 0.5 ? 0xffb300 : 0xff7043, 1 - ph, PX / 2 + 1);
      }
    }
  };
  tick();
  const ev = scene.time.addEvent({ delay: low ? 150 : 50, loop: true, callback: tick });
  g.once(Phaser.GameObjects.Events.DESTROY, () => ev.remove());
  return g;
}

/**
 * Explosión: fogonazo blanco, bola de fuego en capas, onda de choque, humo, escombros, brasas y marca de quemado.
 * `color` es el del fuego (naranja la bomba normal, otro para la bomba cebo). Con pocos efectos: bola + anillo.
 */
export function bombExplosion(scene: Phaser.Scene, x: number, y: number, radius: number, color = 0xff8a30, depth = 12) {
  if (lowFx()) {
    animate(scene, depth, 260, (g, k) => {
      const r = radius * (0.5 + 0.5 * k);
      for (let yy = -r; yy <= r; yy += PX) {
        const half = Math.sqrt(Math.max(0, r * r - yy * yy));
        g.fillStyle(color, 0.8 * (1 - k)).fillRect(snap(x - half), snap(y + yy * 0.8), snap(half * 2) || PX, PX);
      }
    });
    pixRing(scene, x, y, radius * 1.1, color, 300, depth);
    return;
  }
  // Quemadura en el suelo, explosión con humo, segunda onda blanca, pilar de luz y brasas que saltan
  scorch(scene, x, y + 8, radius * 0.95, color, 3200);
  pixBlast(scene, x, y, radius, color, depth);
  pixFlash(scene, x, y, radius * 1.1, color, 200, depth + 1);
  pixRing(scene, x, y, radius * 1.35, 0xffffff, 320, depth + 0.5);
  lightPillar(scene, x, y + 10, radius * 1.7, radius * 0.3, color, 380, depth + 0.4);
  pixDebris(scene, x, y, 0x8d6e63, 10, 1.3, depth + 1);
  pixDebris(scene, x, y, color, 10, 1.15, depth + 1);
  for (let i = 0; i < 6; i++) puff(scene, HD.smoke, x + (i - 2.5) * radius * 0.26, y - 6, { color: i % 2 ? 0x5a5468 : 0x37303f, size: radius * 0.7, to: radius * 1.7, ms: 1100, delay: 90, depth: depth - 1, alpha: 0.75, add: false, dy: -radius * (0.7 + (i % 3) * 0.25), spin: i % 2 ? 0.9 : -0.9 });
}
