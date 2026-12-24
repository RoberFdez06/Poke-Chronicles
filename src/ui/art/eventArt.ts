// Forja del descanso de la Torre (supervisor); las demás salas de evento están en stage.ts. Todo en píxel gordo (PX) y con vida
// propia en reposo: luces que corren, ondas en el agua, llamas y chispas. Cada builder devuelve un Graphics que se
// puede guardar como cualquier objeto de sala; al destruirlo se para su temporizador. Con pocos efectos se dibuja
// un único fotograma y se refresca despacio.
import Phaser from 'phaser';
import { lowFx } from '../theme';
import { PX, darkOf, lightOf, mixColor } from './pixelFx';

const OUT = 0x18202c;
const snap = (v: number) => Math.round(v / PX) * PX;
const box = (g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, c: number, a = 1) =>
  g.fillStyle(c, a).fillRect(snap(x), snap(y), Math.max(PX, snap(w)), Math.max(PX, snap(h)));
/** Caja con contorno oscuro y un filo de luz arriba, el aspecto del resto del arte. */
const slab = (g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, c: number) => {
  box(g, x - PX / 2, y - PX / 2, w + PX, h + PX, OUT);
  box(g, x, y, w, h, c);
  box(g, x, y, w, PX, lightOf(c));
  box(g, x, y + h - PX, w, PX, darkOf(c));
};

function live(scene: Phaser.Scene, depth: number, draw: (g: Phaser.GameObjects.Graphics, t: number) => void, step = 90): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics().setDepth(depth);
  const tick = () => {
    g.clear();
    draw(g, lowFx() ? 0 : scene.time.now);
  };
  tick();
  const ev = scene.time.addEvent({ delay: lowFx() ? 600 : step, loop: true, callback: () => g.active && tick() });
  g.once(Phaser.GameObjects.Events.DESTROY, () => ev.remove());
  return g;
}

/**
 * Forja centrada en (x, y): yunque con una barra al rojo, horno a un lado con llamas de tres tonos que bailan,
 * chispas que suben y un temblor de calor encima. `g.setData('strike', t)` (en ms de escena) lanza una lluvia de chispas.
 */
export function buildForgeArt(scene: Phaser.Scene, x: number, y: number): Phaser.GameObjects.Graphics {
  return live(scene, 2, (g, t) => {
    // yunque
    const ax = x - 70;
    box(g, ax - PX * 7, y + 34, PX * 14, PX, 0x000000, 0.25);
    slab(g, ax - PX * 2, y + PX * 2, PX * 4, PX * 4, 0x4a4a55);
    slab(g, ax - PX * 3, y + PX * 6, PX * 6, PX * 2, 0x3a3a44);
    slab(g, ax - PX * 6, y - PX * 2, PX * 12, PX * 3, 0x6d6d78);
    box(g, ax + PX * 6, y - PX, PX * 3, PX, 0x6d6d78); // cuerno
    box(g, ax - PX * 5, y - PX * 2, PX * 10, PX / 2 + 2, 0xb8bcc8);
    // barra al rojo sobre el yunque: respira
    const heat = lowFx() ? 0.7 : (Math.sin(t / 500) + 1) / 2;
    const hot = mixColor(0xe65100, 0xffd54f, heat);
    slab(g, ax - PX * 4, y - PX * 4, PX * 7, PX * 2, hot);
    box(g, ax - PX * 4, y - PX * 4, PX * 7, PX, 0xfff3b0, 0.4 + heat * 0.3);
    // horno
    const hx = x + 40;
    slab(g, hx - PX * 6, y - PX * 6, PX * 12, PX * 12, 0x4e342e);
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) if ((r + c) % 2 === 0) box(g, hx - PX * 6 + PX * (1 + c * 3), y - PX * 5 + PX * (1 + r * 3), PX * 2, PX, darkOf(0x4e342e));
    slab(g, hx - PX * 4, y - PX * 2, PX * 8, PX * 6, 0x1c1010);
    // llamas en la boca del horno: tres capas que parpadean con el tiempo
    const f = Math.floor(t / 110);
    for (let i = 0; i < 6; i++) {
      const hgt = PX * (2 + ((f * 3 + i * 5) % 4));
      const fx = hx - PX * 3 + i * PX * 1.3;
      box(g, fx, y + PX * 4 - hgt, PX, hgt, 0xe65100);
      box(g, fx, y + PX * 4 - hgt * 0.7, PX, hgt * 0.7, 0xff9800);
      if (i % 2 === (f % 2)) box(g, fx, y + PX * 4 - hgt * 0.4, PX, hgt * 0.4, 0xfff176);
    }
    box(g, hx - PX * 4, y + PX * 4, PX * 8, PX, 0xffb74d, 0.5);
    // chimenea y humo
    slab(g, hx - PX * 2, y - PX * 10, PX * 4, PX * 4, 0x5d4037);
    if (!lowFx()) {
      for (let k = 0; k < 4; k++) {
        const age = ((t + k * 700) % 2800) / 2800;
        box(g, hx + Math.sin(age * 6 + k) * PX, y - PX * 10 - age * 90, PX * (1 + Math.round(age * 2)), PX * (1 + Math.round(age * 2)), 0xcfd8dc, (1 - age) * 0.5);
      }
      // chispas sueltas que suben del horno
      for (let k = 0; k < 6; k++) {
        const age = ((t + k * 380) % 2300) / 2300;
        box(g, hx - PX * 3 + ((k * 29) % 36) + Math.sin(age * 9 + k) * PX, y + PX * 2 - age * 70, PX / 2 + 2, PX / 2 + 2, age < 0.5 ? 0xffd54f : 0xff7043, 1 - age);
      }
      // golpe de martillo: lluvia de chispas desde la barra
      const strike = g.getData('strike') as number | undefined;
      if (strike !== undefined) {
        const a = (t - strike) / 700;
        if (a >= 0 && a <= 1) {
          for (let k = 0; k < 12; k++) {
            const ang = -Math.PI * (0.1 + (k / 12) * 0.8);
            const d = a * (30 + (k % 3) * 18);
            box(g, ax + Math.cos(ang) * d, y - PX * 4 + Math.sin(ang) * d + a * a * 40, PX / 2 + 2, PX / 2 + 2, k % 2 ? 0xfff176 : 0xff8a65, 1 - a);
          }
        }
      }
    }
  }, 90);
}
