// Cartel de madera con texto para las salas: se lee sobre cualquier fondo y se ajusta solo a lo que ponga.
import Phaser from 'phaser';
import { FONT } from '../theme';

export interface PlaqueOptions { size?: number; color?: string; tone?: 'wood' | 'gold' | 'dark'; depth?: number; icon?: string; minW?: number }

const TONE = {
  wood: { edge: 0x5a3220, body: 0xf0d8a8, hi: 0xfff4d8, low: 0xc99a5c, text: '#4a2a1e' },
  gold: { edge: 0x6b3a10, body: 0xffd34d, hi: 0xfff6c8, low: 0xc9942c, text: '#4a2a1e' },
  dark: { edge: 0x14101f, body: 0x3a3158, hi: 0x6a5d94, low: 0x251e3c, text: '#ffffff' },
} as const;

export class Plaque extends Phaser.GameObjects.Container {
  private g: Phaser.GameObjects.Graphics;
  private t: Phaser.GameObjects.Text;
  private img?: Phaser.GameObjects.Image;

  constructor(scene: Phaser.Scene, x: number, y: number, text: string, private o: PlaqueOptions = {}) {
    super(scene, x, y);
    const tone = TONE[o.tone ?? 'wood'];
    this.g = scene.add.graphics();
    this.t = scene.add.text(0, 0, text, { fontFamily: FONT, fontSize: `${o.size ?? 15}px`, fontStyle: 'bold', color: o.color ?? tone.text, align: 'center' }).setOrigin(0.5);
    this.add([this.g, this.t]);
    if (o.icon) this.add((this.img = scene.add.image(0, 0, o.icon).setDisplaySize(20, 20)));
    scene.add.existing(this);
    this.setDepth(o.depth ?? 4);
    this.paint();
  }

  setText(text: string): this {
    if (this.t.text !== text) {
      this.t.setText(text);
      this.paint();
    }
    return this;
  }

  setColor(color: string): this {
    this.t.setColor(color);
    return this;
  }

  private paint() {
    const c = TONE[this.o.tone ?? 'wood'];
    const extra = this.img ? 24 : 0;
    const w = Math.max(this.o.minW ?? 0, Math.ceil((this.t.width + extra + 22) / 2) * 2);
    const h = Math.ceil((this.t.height + 10) / 2) * 2;
    this.t.setX(extra / 2);
    this.img?.setX(-this.t.width / 2 - 2);
    const block = (i: number, col: number) => this.g.fillStyle(col, 1).fillRect(-w / 2 + i + 2, -h / 2 + i, w - i * 2 - 4, h - i * 2).fillRect(-w / 2 + i, -h / 2 + i + 2, w - i * 2, h - i * 2 - 4);
    this.g.clear().fillStyle(0x14101f, 0.3).fillRect(-w / 2 + 2, -h / 2 + 4, w, h);
    block(0, c.edge);
    block(2, c.body);
    this.g.fillStyle(c.hi, 1).fillRect(-w / 2 + 4, -h / 2 + 2, w - 8, 2).fillStyle(c.low, 1).fillRect(-w / 2 + 4, h / 2 - 4, w - 8, 2);
  }
}
