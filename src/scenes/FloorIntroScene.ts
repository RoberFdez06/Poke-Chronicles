import Phaser from 'phaser';
import { W, H, LW, OFF } from '../ui/layout';
import { FONT, lowFx } from '../ui/theme';
import { sfx } from '../ui/audio';
import { namePlate, PANO_H, PANO_W, panoPixels, railPixels } from '../ui/art/panoArt';
import { boardTexture } from '../ui/art/pixTexture';

/** Datos del cartel de piso nuevo. */
export interface FloorIntroData {
  /** "Piso 2/5", "Piso 7"… */
  label: string;
  biomeId: string;
  biomeName: string;
  onDone: () => void;
}

const STAY = 1500;
/** Tamaño de un punto del dibujo en pantalla. */
const PX = 4;
const NIGHT = 0x0b0e1e;

/**
 * Cartel de piso nuevo (supervisor): sobre negro se abre una panorámica del bioma (ui/art/panoArt.ts) con «Piso N» y su
 * nombre en una placa, y luego la pantalla se parte como un telón. Se lanza encima de la partida en pausa y se va solo
 * (Enter/Esc/clic/A lo saltan).
 */
export class FloorIntroScene extends Phaser.Scene {
  private info!: FloorIntroData;
  private done = false;

  constructor() {
    super('FloorIntro');
  }

  init(data: FloorIntroData) {
    this.info = data;
    this.done = false;
  }

  create() {
    const { label, biomeId, biomeName } = this.info;
    const low = lowFx();
    // Pantalla ancha: el diseño de 1920 centrado y las franjas hasta los bordes
    this.cameras.main.setViewport(0, 0, LW, H).setScroll(-OFF, 0);
    const mid = PANO_H / 2;
    const back = boardTexture(this, `pano-${biomeId}-fondo`, () => panoPixels(biomeId, false));
    const front = boardTexture(this, `pano-${biomeId}-delante`, () => panoPixels(biomeId, true));
    const rail = boardTexture(this, 'pano-marco', railPixels);

    // Dos mitades (arriba y abajo), cada una con su trozo de panorámica: luego se abren como un telón
    const halves = [-1, 1].map((dir) => {
      const layers = [back, front].map((key, k) => {
        const img = this.add.image(W / 2, H / 2, key).setScale(PX).setCrop(0, dir < 0 ? 0 : mid, PANO_W, mid);
        // Lo de delante corre más que el fondo
        const run = low ? 0 : k ? 60 : 20;
        this.tweens.add({ targets: img, x: { from: W / 2 + run, to: W / 2 - run }, duration: STAY + 700 });
        return img;
      });
      const night = this.add.rectangle(W / 2, H / 2 + dir * (mid * PX + H / 4), LW + 8, H / 2, NIGHT);
      // Persiana del color del fondo que destapa la panorámica
      const lid = this.add.rectangle(W / 2, H / 2 + (dir * mid * PX) / 2, LW + 8, mid * PX + 2, NIGHT);
      this.tweens.add({ targets: lid, scaleY: 0, y: H / 2 + dir * mid * PX, duration: 340, delay: 60, ease: 'Cubic.easeOut' });
      const frame = this.add.image(W / 2, H / 2, rail).setScale(PX);
      this.tweens.add({ targets: frame, y: H / 2 + dir * mid * PX, duration: 340, delay: 60, ease: 'Cubic.easeOut' });
      return { dir, box: this.add.container(0, 0, [...layers, night, lid, frame]) };
    });

    // Placa con el piso y el nombre del bioma
    const text = (y: number, s: string, size: number, color: string) => this.add.text(0, y, s, { fontFamily: FONT, fontSize: `${size}px`, fontStyle: 'bold', color }).setOrigin(0.5).setStroke('#0c1022', 12).setShadow(0, 5, '#0c1022', 0, true, true);
    const title = text(-34, label.toUpperCase(), 84, '#ffd34d');
    const name = text(42, biomeName, 50, '#ffffff');
    const h = 49;
    const w = Math.ceil((Math.max(title.width, name.width) + 230) / PX);
    const board = this.add.image(0, 0, boardTexture(this, `pano-placa-${w}`, () => namePlate(w, h))).setScale(PX);
    const plate = this.add.container(W / 2, H / 2, [board, title, name]).setScale(0, 1).setDepth(5);
    this.tweens.add({ targets: plate, scaleX: 1, duration: 300, delay: 220, ease: 'Back.easeOut', easeParams: [1.2] });
    this.time.delayedCall(300, () => sfx('select'));

    // Se abre como un telón y deja ver la sala
    this.time.delayedCall(STAY, () => {
      this.tweens.add({ targets: plate, scaleX: 0, duration: 200, ease: 'Cubic.easeIn' });
      for (const { dir, box } of halves) this.tweens.add({ targets: box, y: dir * (H / 2 + 40), duration: 500, delay: 140, ease: 'Cubic.easeIn', onComplete: () => this.finish() });
    });
    // Por si el reloj del juego va lento: también en tiempo real
    const late = window.setTimeout(() => this.finish(), STAY + 1400);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => window.clearTimeout(late));

    const skip = () => this.finish();
    this.input.keyboard?.once('keydown-ENTER', skip);
    this.input.keyboard?.once('keydown-ESC', skip);
    this.input.keyboard?.once('keydown-SPACE', skip);
    this.input.once('pointerdown', skip);
  }

  update() {
    const pad = this.input.gamepad?.getPad(0);
    if (pad?.connected && (pad.A || pad.B)) this.finish();
  }

  private finish() {
    if (this.done) return;
    this.done = true;
    this.info.onDone();
  }
}
