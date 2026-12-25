// Logo de Poké Chronicles (dibujado en logoArt.ts): flota a saltos de píxel y cada pocos segundos lo cruza un reflejo.
import Phaser from 'phaser';
import { lowFx } from '../theme';
import { logoPixels, SHINE_STEPS, shinePixels } from './logoArt';
import { boardTexture } from './pixTexture';

/** Unidades de diseño por píxel del dibujo. */
const PX = 2;
/** Cada cuánto cruza el reflejo y lo que dura cada paso (ms). */
const EVERY = 5200;
const STEP = 46;

export interface Logo {
  img: Phaser.GameObjects.Image;
  /** Llamar en update(), con el tiempo en milisegundos. */
  update(dt: number): void;
}

export function addLogo(scene: Phaser.Scene, x: number, y: number, depth = 6): Logo {
  const img = scene.add.image(x, y, boardTexture(scene, 'logo', logoPixels)).setScale(PX).setDepth(depth);
  const shine = scene.add.image(x, y, img.texture.key).setDepth(depth + 0.1).setVisible(false);
  let time = 0;
  return {
    img,
    update(dt) {
      if (lowFx()) return;
      time += dt;
      img.setY(y + Math.round(Math.sin(time / 640) * 1.6) * PX);
      const k = Math.floor((time % EVERY) / STEP) - 20;
      shine.setVisible(k >= 0 && k < SHINE_STEPS);
      if (shine.visible) shine.setTexture(boardTexture(scene, `logo-brillo${k}`, () => shinePixels(k))).setPosition(img.x, img.y).setScale(img.scaleX, img.scaleY);
    },
  };
}

/** Destellos de 4 puntas que parpadean alrededor de un rectángulo (el logo). */
export function addSparkles(scene: Phaser.Scene, area: Phaser.Geom.Rectangle, count = 6, u = 4) {
  const key = 'sparkle-star';
  if (!scene.textures.exists(key)) {
    const g = scene.make.graphics({}, false);
    g.fillStyle(0xffffff, 1);
    g.fillRect(2, 0, 1, 5).fillRect(0, 2, 5, 1);
    g.fillStyle(0xfff3a0, 1).fillRect(2, 2, 1, 1);
    g.generateTexture(key, 5, 5);
    g.destroy();
    scene.textures.get(key).setFilter(Phaser.Textures.FilterMode.NEAREST);
  }
  const stars: Phaser.GameObjects.Image[] = [];
  for (let i = 0; i < count; i++) {
    const s = scene.add.image(0, 0, key).setScale(u).setAlpha(0);
    stars.push(s);
    const blink = () => {
      const p = area.getRandomPoint();
      s.setPosition(Math.round(p.x), Math.round(p.y));
      scene.tweens.add({ targets: s, alpha: { from: 0, to: 1 }, duration: 260, yoyo: true, hold: 120, onComplete: () => {
        if (s.active) scene.time.delayedCall(300 + Math.random() * 1400, blink);
      } });
    };
    scene.time.delayedCall(i * 250, blink);
  }
  return stars;
}
