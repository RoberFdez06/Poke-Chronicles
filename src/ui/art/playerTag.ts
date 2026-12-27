// Nombre y vida encima de tu Pokémon (con dedos): en plena pelea se mira ahí y no a la esquina.
import Phaser from 'phaser';
import { FONT, hpColor } from '../theme';
import { gauge } from './skillArt';

const W = 168;
const H = 24;

export class PlayerTag {
  private box: Phaser.GameObjects.Container;
  private g: Phaser.GameObjects.Graphics;
  private name: Phaser.GameObjects.Text;
  private hp: Phaser.GameObjects.Text;
  private shown = '';
  /** Rastro claro de lo que se acaba de perder. */
  private trail = 1;

  constructor(scene: Phaser.Scene, adopt: (o: Phaser.GameObjects.GameObject) => void) {
    const text = (y: number, size: number) =>
      scene.add.text(0, y, '', { fontFamily: FONT, fontSize: `${size}px`, fontStyle: 'bold', color: '#ffffff' }).setOrigin(0.5).setStroke('#0b1120', 7);
    this.g = scene.add.graphics();
    this.name = text(-H - 30, 27);
    this.hp = text(-H / 2 - 7, 28);
    this.box = scene.add.container(0, 0, [this.g, this.name, this.hp]);
    adopt(this.box);
  }

  /** (x, y): justo encima de la cabeza, en la pantalla. */
  update(o: { x: number; y: number; name: string; hp: number; max: number; alpha: number }) {
    this.box.setPosition(Math.round(o.x), Math.round(o.y)).setAlpha(o.alpha);
    const r = Math.max(0, Math.min(1, o.hp / Math.max(1, o.max)));
    this.trail = Math.max(r, this.trail - 0.012);
    if (r >= this.trail) this.trail = r;
    const key = `${o.name}:${Math.ceil(o.hp)}:${o.max}:${this.trail.toFixed(2)}`;
    if (key === this.shown) return;
    this.shown = key;
    if (this.name.text !== o.name) this.name.setText(o.name);
    this.hp.setText(String(Math.max(0, Math.ceil(o.hp))));
    gauge(this.g.clear(), -W / 2, -H - 6, W, H, r, hpColor(r), { ghost: this.trail });
  }
}
