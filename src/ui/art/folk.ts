// Los vecinos que hacen encargos (missions.ts): cada uno con su ropa y sus trastos. Respiran, parpadean y llevan un
// bocadillo encima mientras tienen algo que pedir. Se ven en el Centro, en la tienda y en la pantalla de misiones.
import Phaser from 'phaser';
import { lowFx } from '../theme';
import { dark, INK, lite, person, pokeball, type Look, type Pix } from './pix';
import { pixTexture } from './pixTexture';

interface Folk {
  look: Look;
  /** Lo que lleva a la espalda (debajo) y en las manos (encima); los pies están en (0, 0). */
  back?: (p: Pix) => void;
  hold?: (p: Pix) => void;
}
const pole = (p: Pix, x0: number, y0: number, x1: number, y1: number, c = '#a8713c') => p.line(x0, y0, x1, y1, c, 2).line(x0, y0, x1, y1, lite(c, 0.3));

const FOLK: Readonly<Record<string, Folk>> = {
  // Pescador Tomás: sombrero de paja, caña y cubo
  'npc-agua': {
    look: { hair: '#8a8078', coat: '#4a8a58', accent: '#e8c878', hat: 'ala', beard: true, pants: '#5a4a38' },
    hold: (p) => {
      p.prop(() => pole(p, 8, -8, 17, -42));
      p.line(18, -42, 20, -14, '#e8ecf8').oval(20, -12, 2, 2, '#e8434a').r(19, -12, 3, 1, '#ffffff');
      p.prop(() => p.box(-18, -9, 10, 9, '#7a8cb0').r(-18, -9, 10, 2, '#4a90d8').r(-16, -9, 3, 1, '#c8ecff'), [-13, 0, 6]);
    },
  },
  // Bombera Lidia: casco, chaquetón con bandas y hacha
  'npc-fuego': {
    look: { hair: '#7a3a24', coat: '#c8402a', accent: '#ffd34d', pants: '#3a3440' },
    hold: (p) => {
      p.r(-6, -12, 12, 2, '#ffd34d').r(-9, -13, 3, 1, '#ffd34d').r(6, -13, 3, 1, '#ffd34d');
      p.prop(() => p.oval(0, -31, 8, 5, '#e8b020').r(-11, -30, 22, 2, '#c08818').r(-1, -36, 3, 6, '#ffe48a').r(-3, -33, 6, 4, '#c8402a').r(-2, -32, 4, 2, '#fff0d2'));
      p.prop(() => { pole(p, 11, 0, 11, -26); p.r(12, -28, 6, 7, '#c8d0e0').r(17, -29, 1, 9, '#ffffff').r(8, -27, 4, 4, '#c8402a'); });
    },
  },
  // Cazabichos Leo: niño con red y tarrito
  'npc-bicho': {
    look: { hair: '#5a4020', coat: '#f0f0e0', accent: '#4aa848', hat: 'ala', pants: '#4a78b8' },
    hold: (p) => {
      p.prop(() => {
        pole(p, 9, -7, 15, -34);
        p.ring(17, -40, 6, 6, 2, '#c8d0e0');
      });
      p.oval(17, -40, 5, 5, '#ffffff', 0.35).line(14, -43, 20, -37, '#ffffff').line(20, -43, 14, -37, '#ffffff');
      p.prop(() => p.box(-14, -15, 6, 8, '#a8dcf0').r(-14, -16, 6, 2, '#c98f52').r(-12, -11, 2, 2, '#e8434a'));
    },
  },
  // Montañera Sara: mochilón con saco enrollado y bastón
  'npc-piso8': {
    look: { hair: '#c86a30', coat: '#3a8ac0', accent: '#ff8a3a', hat: 'cinta', pants: '#6a5238' },
    back: (p) => p.prop(() => p.box(-12, -30, 24, 21, '#c85a2a').r(-10, -20, 20, 2, dark('#c85a2a')).box(-13, -36, 26, 7, '#e8c060').r(-8, -36, 2, 7, '#8a5a28').r(6, -36, 2, 7, '#8a5a28')),
    hold: (p) => p.prop(() => pole(p, 11, 0, 9, -24, '#8a6038')),
  },
  // Enfermera en prácticas: cofia y carpeta
  'npc-piso4': {
    look: { hair: '#5a3a68', coat: '#fdf6fa', accent: '#ff8ab0', hat: 'cofia', pants: '#f4c8d8' },
    hold: (p) => p.prop(() => p.box(-6, -15, 12, 10, '#a8713c').r(-5, -14, 10, 8, '#ffffff').r(-2, -16, 4, 2, '#8c93a8').r(-3, -12, 6, 1, '#8c93a8').r(-3, -10, 4, 1, '#8c93a8').r(-3, -8, 6, 1, '#e8505b')),
  },
  // Granjera Rosa: trenzas, peto y cesta de bayas
  'npc-baya': {
    look: { hair: '#d89038', coat: '#e87a8a', accent: '#e8c878', apron: '#4a70b0', hat: 'ala', pants: '#4a70b0' },
    hold: (p) => {
      for (const s of [-1, 1]) p.prop(() => p.r(s * 8 - 1, -26, 3, 9, '#d89038').r(s * 8 - 1, -23, 3, 1, '#a86820').r(s * 8 - 1, -18, 3, 2, '#e8434a'));
      p.prop(() => {
        p.box(-9, -11, 18, 7, '#c08848').r(-9, -8, 18, 1, '#8a5a28');
        ['#e8434a', '#5a78e0', '#ff9ac0', '#e8434a', '#5a78e0'].forEach((c, k) => p.ball(-7 + k * 3.5, -12 - (k % 2), 2, c));
      });
    },
  },
  // Arqueólogo Iván: barba, pala y farol
  'npc-cofres': {
    look: { hair: '#6a4a30', coat: '#c8a878', accent: '#8a5a34', hat: 'ala', beard: true, pants: '#6a5a40' },
    hold: (p) => {
      p.prop(() => { pole(p, 11, -4, 11, -30); p.box(8, -4, 8, 6, '#9aa4b8').r(9, 2, 6, 1, '#9aa4b8').r(9, -31, 6, 2, '#a8713c'); });
      p.prop(() => p.box(-15, -13, 7, 9, '#ffd878').r(-15, -14, 7, 2, '#5a5f78').r(-15, -5, 7, 2, '#5a5f78').r(-13, -17, 3, 3, '#5a5f78').r(-13, -11, 3, 4, '#fff8d8'));
      p.glow(-12, -9, 9, '#ffe48a', 0.14);
    },
  },
  // Entrenador Álex: gorra, chaleco y una Poké Ball lista
  'npc-jefe': {
    look: { hair: '#2a2430', coat: '#d83a40', accent: '#ffffff', hat: 'gorra', pants: '#3a5a9a' },
    hold: (p) => {
      p.prop(() => pokeball(p, 10, -10, 4));
      p.prop(() => p.box(-12, -14, 5, 7, '#5a78b0').r(-11, -13, 3, 3, '#a8e8c0'));
    },
  },
};
const IDS = Object.keys(FOLK);
/** Alguien fijo para una semilla, cuando no hay encargo que lo decida. */
export const anyFolk = (seed: number): string => IDS[(seed >>> 0) % IDS.length];

const [FW, FH] = [52, 58];
function texture(scene: Phaser.Scene, id: string, blink: boolean) {
  const f = FOLK[id] ?? FOLK[IDS[0]];
  return pixTexture(scene, `vecino-${id}-${blink ? 1 : 0}`, FW, FH, 24, 52, (p) => {
    f.back?.(p);
    person(p, 0, 0, f.look);
    if (blink) for (const x of [-4, 2]) p.r(x, -25, 2, 3, f.look.skin ?? '#f2c49b').r(x, -23, 2, 1, INK);
    f.hold?.(p);
  });
}
/** Bocadillo con un «!» dentro. */
const bubble = (scene: Phaser.Scene) => pixTexture(scene, 'vecino-aviso', 19, 22, 9, 21, (p) => {
  p.prop(() => p.oval(0, -12, 7, 7, '#ffffff').r(-2, -6, 5, 3, '#ffffff').r(-1, -3, 3, 2, '#ffffff').r(0, -1, 1, 1, '#ffffff'));
  p.oval(0, -8, 5, 2, '#c8d4ec').r(-1, -17, 3, 6, '#f08a1a').r(-1, -17, 1, 6, '#ffc84a').r(-1, -9, 3, 2, '#f08a1a');
});

/** Un vecino de pie: (x, y) son sus pies. */
export class Neighbour extends Phaser.GameObjects.Container {
  private body_: Phaser.GameObjects.Image;
  private tip: Phaser.GameObjects.Image;

  constructor(scene: Phaser.Scene, x: number, y: number, private who: string, o: { scale?: number; depth?: number; alert?: boolean } = {}) {
    super(scene, x, y);
    const s = o.scale ?? 2;
    this.body_ = scene.add.image(0, 0, texture(scene, who, false)).setOrigin(24 / FW, 52 / FH).setScale(s);
    this.tip = scene.add.image(s, -36 * s, bubble(scene)).setOrigin(0.5, 1).setScale(s).setVisible(o.alert ?? true);
    this.add([this.body_, this.tip]);
    scene.add.existing(this);
    this.setDepth(o.depth ?? 3);
    if (lowFx()) return;
    const t0 = scene.time.now - ((x * 37) % 3000);
    const ev = scene.time.addEvent({ delay: 90, loop: true, callback: () => {
      const t = scene.time.now - t0;
      this.body_.setTexture(texture(scene, this.who, t % 3600 < 130)).setScale(s, s * (1 + 0.014 * Math.sin(t / 420)));
      this.tip.y = -36 * s - Math.round(Math.abs(Math.sin(t / 320)) * 3) * s;
    } });
    this.once(Phaser.GameObjects.Events.DESTROY, () => ev.remove());
  }

  /** Quien habla ahora: su aviso salta más grande y se va. */
  speak(who: string): this {
    this.who = who;
    this.body_.setTexture(texture(this.scene, who, false));
    return this.hush();
  }
  /** Ya no tiene nada que pedir. */
  hush(): this {
    if (this.tip.visible) this.scene.tweens.add({ targets: this.tip, alpha: 0, delay: 1600, duration: 300, onComplete: () => this.tip.setVisible(false).setAlpha(1) });
    return this;
  }
}
