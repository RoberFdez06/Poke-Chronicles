import Phaser from 'phaser';
import type { TutEvent, TutHint } from '../data/bossTutorial';
import { GlyphText } from '../ui/art/keyGlyphs';
import { hintGlyphs } from '../ui/tutHints';
import { boardTexture } from '../ui/art/pixTexture';
import { pixDebris, pixRing } from '../ui/art/pixelFx';
import { addShadow } from '../ui/art/shadow';
import { CANNON, cannonPixels, DUMMY, dummyPixels, MARK, markPixels, POST, postPixels, TARGET, targetPixels } from '../ui/art/tutorArt';
import { lowFx } from '../ui/theme';
import { sfx } from '../ui/audio';

type Sprite = Phaser.Physics.Arcade.Sprite;
interface Rect { x0: number; y0: number; x1: number; y1: number; cx: number; cy: number }

export interface PropsHost {
  scene: Phaser.Scene;
  player: () => Sprite | undefined;
  /** Disparos del jugador que siguen en el aire. */
  shots: () => Sprite[];
  /** ¿Está en pleno impulso (o recién acabado)? */
  dashing: () => boolean;
  /** Dispara una bola de prácticas desde el cañón. */
  fire: (from: Phaser.GameObjects.Image, dir: Phaser.Math.Vector2) => void;
  event: (ev: TutEvent) => void;
}

/** Un píxel del dibujo, en unidades del mundo (como las salas). */
const GP = 1.25;
/** Cada cuánto dispara el cañón (ms). */
const CANNON_EVERY = 2600;

/** Lo que hay en las salas del tutorial: marcas, dianas, muñeco, valla y cañón, y las teclas encima del jugador. */
export class TutorialProps {
  private marks: { img: Phaser.GameObjects.Image; on: boolean }[] = [];
  private targets: { img: Phaser.GameObjects.Image; shadow: Phaser.GameObjects.Image }[] = [];
  private dummy?: { img: Phaser.GameObjects.Image; shadow: Phaser.GameObjects.Image };
  private fence?: { x: number; y0: number; y1: number; posts: Phaser.GameObjects.Image[]; g: Phaser.GameObjects.Graphics; side: number; warnAt: number };
  private cannon?: { img: Phaser.GameObjects.Image; shadow: Phaser.GameObjects.Image; at: number; balls: boolean };
  private hint?: GlyphText;
  private hintFor: TutHint | null = null;
  private drawn = '';

  constructor(private host: PropsHost) {}

  private put(x: number, y: number, key: string, draw: Parameters<typeof boardTexture>[2], oy = 1) {
    return this.host.scene.add.image(x, y, boardTexture(this.host.scene, key, draw)).setOrigin(0.5, oy).setScale(GP).setDepth(2);
  }
  private pop(img: Phaser.GameObjects.Image, delay = 0) {
    if (lowFx()) return;
    const k = img.scaleX;
    img.setScale(0);
    this.host.scene.tweens.add({ targets: img, scale: k, duration: 260, delay, ease: 'Back.easeOut' });
  }

  /** Monta lo que pide el paso `id` en la sala `r` (lo de los pasos anteriores que ya no hace falta se quita solo). */
  setup(id: string, r: Rect) {
    if (id === 'move') {
      this.marks = [[r.x0 + 150, r.y0 + 120], [r.x1 - 150, r.y0 + 150], [r.cx + 20, r.y1 - 80]].map(([x, y], i) => {
        const img = this.put(x, y, 'tut-marca-0-0', () => markPixels(false, 0), 0.5).setDepth(0.4);
        this.pop(img, i * 90);
        return { img, on: false };
      });
    }
    if (id === 'shoot') {
      this.targets = [[r.x0 + 130, r.y1 - 70], [r.x1 - 130, r.y1 - 90], [r.cx, r.y0 + 100]].map(([x, y], i) => {
        const img = this.put(x, y, 'tut-diana', targetPixels);
        this.pop(img, i * 90);
        return { img, shadow: addShadow(this.host.scene, x, y - 1, 42).setDepth(1.9) };
      });
    }
    if (id === 'power') {
      const [x, y] = [r.cx + 10, r.cy + 20];
      const img = this.put(x, y, 'tut-muneco', dummyPixels);
      this.pop(img);
      this.dummy = { img, shadow: addShadow(this.host.scene, x, y - 1, 50).setDepth(1.9) };
      // La valla ya se ve al entrar en la sala
      this.buildFence(r);
    }
    if (id === 'dash' && !this.fence) this.buildFence(r);
    if (id === 'parry') {
      const [x, y] = [r.x1 - 90, r.cy + 22];
      const img = this.put(x, y, 'tut-canon-0', () => cannonPixels(0));
      this.pop(img);
      this.cannon = { img, shadow: addShadow(this.host.scene, x, y - 2, 64).setDepth(1.9), at: this.host.scene.time.now + 1500, balls: true };
    }
  }

  private buildFence(r: Rect) {
    const s = this.host.scene;
    const x = r.x1 - 170;
    const posts = [r.y0 + 34, r.y1 - 8].map((y) => this.put(x, y, 'tut-poste-1', () => postPixels(true)).setDepth(y > r.cy ? 6 : 2));
    this.fence = { x, y0: r.y0 + 6, y1: r.y1 - 10, posts, g: s.add.graphics().setDepth(5), side: -1, warnAt: 0 };
    this.drawn = '';
  }

  /** Teclas que flotan encima del jugador mientras dura el paso (null: ninguna). */
  showHint(h: TutHint | null) {
    this.hintFor = h;
    this.hint?.destroy();
    this.hint = undefined;
    const text = h ? hintGlyphs(h) : '';
    if (text) this.hint = new GlyphText(this.host.scene, 0, 0, text, { size: 15, color: '#ffffff', originX: 0.5, stroke: '#0b1120', strokeWidth: 4, auto: false }).setDepth(60);
  }

  /** El jugador ha lanzado un poder: el muñeco cae un instante después, cuando el ataque llega. */
  powerCast() {
    const d = this.dummy;
    if (!d) return;
    this.dummy = undefined;
    const s = this.host.scene;
    s.time.delayedCall(420, () => {
      if (!d.img.active) return;
      pixRing(s, d.img.x, d.img.y - 30, 70, 0xffd34d, 360, 5);
      this.smash(d.img, d.shadow, [0xf4d078, 0xb07c30, 0x8c9cc4]);
      this.host.event('dummy');
    });
  }

  private smash(img: Phaser.GameObjects.Image, shadow: Phaser.GameObjects.Image, colors: number[]) {
    const s = this.host.scene;
    sfx('hit');
    for (const c of colors) pixDebris(s, img.x, img.y - img.displayHeight / 2, c, lowFx() ? 4 : 9, 1, 6);
    img.destroy();
    shadow.destroy();
  }

  /** Bola devuelta: el cañón da un respingo. */
  parried() {
    const c = this.cannon;
    if (!c) return;
    c.at = this.host.scene.time.now + 1500;
    if (!lowFx()) this.host.scene.tweens.add({ targets: c.img, x: c.img.x + 6, duration: 60, yoyo: true, repeat: 2, delay: 260 });
  }

  /** Se acabó el paso `id`: se retira lo suyo. */
  finish(id: string) {
    if (id === 'move') for (const m of this.marks.splice(0)) this.fadeOut(m.img);
    if (id === 'shoot') for (const t of this.targets.splice(0)) (this.fadeOut(t.img), t.shadow.destroy());
    if (id === 'power' && this.dummy) {
      this.fadeOut(this.dummy.img);
      this.dummy.shadow.destroy();
      this.dummy = undefined;
    }
    if (id === 'dash') this.openFence();
    if (id === 'parry' && this.cannon) {
      this.cannon.balls = false;
      this.cannon.img.setTexture(boardTexture(this.host.scene, 'tut-canon-0', () => cannonPixels(0)));
    }
  }

  private fadeOut(o: Phaser.GameObjects.Image) {
    this.host.scene.tweens.add({ targets: o, alpha: 0, duration: 400, delay: 200, onComplete: () => o.destroy() });
  }

  private openFence() {
    const f = this.fence;
    if (!f) return;
    this.fence = undefined;
    f.g.destroy();
    for (const p of f.posts) p.setTexture(boardTexture(this.host.scene, 'tut-poste-0', () => postPixels(false)));
  }

  update(time: number) {
    const p = this.host.player();
    if (!p?.active) return;
    const s = this.host.scene;
    // Marcas del suelo
    const f = lowFx() ? 0 : Math.floor(time / 160) % MARK.frames;
    for (const m of this.marks) {
      if (!m.on && Math.hypot(p.x - m.img.x, (p.y + 14 - m.img.y) * 1.4) < 34) {
        m.on = true;
        sfx('coin');
        pixRing(s, m.img.x, m.img.y, 60, 0x6cf08c, 320, 0.45);
        this.host.event('mark');
      }
      m.img.setTexture(boardTexture(s, `tut-marca-${m.on ? 1 : 0}-${m.on ? 0 : f}`, () => markPixels(m.on, m.on ? 0 : f)));
    }
    // Dianas: las rompe cualquier disparo tuyo
    if (this.targets.length) for (const shot of this.host.shots()) {
      const k = this.targets.findIndex((t) => Math.hypot(shot.x - t.img.x, shot.y - (t.img.y - 28)) < 30);
      if (k < 0) continue;
      const [t] = this.targets.splice(k, 1);
      shot.destroy();
      this.smash(t.img, t.shadow, [0xf4f0e4, 0xe04848, 0xb87840]);
      this.host.event('target');
    }
    this.updateFence(p, time);
    this.updateCannon(p, time);
    const h = this.hint;
    if (h) {
      const bob = lowFx() ? 0 : Math.sin(time / 200) * 3;
      h.setPosition(p.x, p.y - p.displayHeight * 0.55 - 24 + bob);
    }
  }

  private updateFence(p: Sprite, time: number) {
    const f = this.fence;
    if (!f) return;
    // Rayo entre los postes: tres hebras que tiemblan
    const step = `${lowFx() ? 0 : Math.floor(time / 70)}`;
    if (step !== this.drawn) {
      this.drawn = step;
      const g = f.g.clear();
      const n = Number(step);
      for (const [amp, w, c, a, q] of [[7, 12, 0xff5ca8, 0.25, 0], [6, 5, 0xff5ca8, 1, 1], [4, 3, 0xffe0f0, 1, 2]] as const) {
        for (let y = f.y0; y < f.y1; y += 5) {
          const off = Math.round((Math.sin(y * 0.07 + n * 1.3 + q * 2) + Math.sin(y * 0.19 - n * 0.9)) * amp * 0.5);
          g.fillStyle(c, a).fillRect(f.x + off - w / 2, y, w, 5);
        }
      }
    }
    const side = p.x < f.x ? -1 : 1;
    const body = p.body as Phaser.Physics.Arcade.Body;
    if (this.host.dashing()) {
      if (side !== f.side && Math.abs(p.x - f.x) > 6) {
        f.side = side;
        if (side > 0) {
          pixRing(s0(p), f.x, p.y, 70, 0xffc8e8, 340, 5);
          sfx('levelup');
          this.host.event('fence');
          this.openFence();
        }
      }
      return;
    }
    // Andando no se cruza: te devuelve a tu lado con un calambre
    if (side !== f.side || Math.abs(p.x - f.x) < 20) {
      body.reset(f.x + f.side * 24, p.y);
      if (time > f.warnAt) {
        f.warnAt = time + 700;
        sfx('hurt');
        pixDebris(s0(p), f.x, p.y, 0xff5ca8, lowFx() ? 3 : 8, 1, 6);
      }
    }
  }

  private updateCannon(p: Sprite, time: number) {
    const c = this.cannon;
    if (!c?.balls) return;
    const s = this.host.scene;
    const left = c.at - time;
    const f = left < 450 ? 1 : left > CANNON_EVERY - 220 ? 2 : 0;
    c.img.setTexture(boardTexture(s, `tut-canon-${f}`, () => cannonPixels(f)));
    if (left > 0) return;
    c.at = time + CANNON_EVERY;
    const from = { x: c.img.x + (CANNON.mouth.x - CANNON.w / 2) * GP, y: c.img.y + (CANNON.mouth.y - CANNON.h) * GP };
    const muzzle = s.add.image(from.x, from.y, c.img.texture.key).setVisible(false);
    this.host.fire(muzzle, new Phaser.Math.Vector2(p.x - from.x, p.y - from.y).normalize());
    pixDebris(s, from.x, from.y, 0xffd34d, lowFx() ? 3 : 7, 1, 5);
    sfx('shot');
    // El cañón es quien lanza la bola: se queda como dueño hasta que se pierde
    s.time.delayedCall(6000, () => muzzle.destroy());
  }

  /** Se ha cambiado de teclado a mando (o al revés): las teclas flotantes se rehacen. */
  refreshHint() {
    if (this.hintFor) this.showHint(this.hintFor);
  }

  destroy() {
    for (const m of this.marks) m.img.destroy();
    for (const t of this.targets) (t.img.destroy(), t.shadow.destroy());
    this.dummy?.img.destroy();
    this.dummy?.shadow.destroy();
    this.openFence();
    this.cannon?.img.destroy();
    this.cannon?.shadow.destroy();
    this.hint?.destroy();
    this.marks = [];
    this.targets = [];
    this.dummy = this.cannon = this.hint = undefined;
  }
}
const s0 = (p: Sprite) => p.scene;
/** Tamaños que usa el juego para colocar las cosas (los comprueban las pruebas). */
export const PROP_SIZES = { TARGET, DUMMY, POST };
