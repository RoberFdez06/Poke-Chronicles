// Contador del combo (placa en su esquina, nunca en el centro): número grande que late al subir, nombre del nivel (Racha,
// Frenesí, Imparable, Leyenda), barra pixel segmentada con el tiempo que queda (se rellena con cada golpe), cuatro marcas de
// nivel y la bonificación en letra pequeña si la placa es lo bastante alta. Al subir de nivel, destello y chispas pixel.
import Phaser from 'phaser';
import { COMBO_LEVELS, comboAlive, comboBonusText, comboLevel, comboTimeLeft, type ComboLevel, type ComboState } from '../../data/combo';
import type { HudRect } from '../../data/hudLayout';
import { lowFx } from '../theme';
import { metalPanel, STEEL_EDGE } from './skillArt';

/** A partir de cuántos golpes se enseña el contador. */
const SHOW_FROM = 2;
const SEG = 10;
const INK = 0x1d2848;

export class ComboHud {
  private num: Phaser.GameObjects.Text;
  private label: Phaser.GameObjects.Text;
  private bonus: Phaser.GameObjects.Text;
  private g: Phaser.GameObjects.Graphics;
  private shown = 0;
  private drawnKey = '';
  /** Dónde va el número. */
  private x: number;
  private y: number;
  /** La placa crece con lo que da el nivel, para que quepa entera. */
  private top: number;
  private h: number;

  constructor(
    private scene: Phaser.Scene,
    private r: HudRect,
    font: string,
    /** Mete un objeto en la capa de la interfaz (así sale en pantalla y no en el mundo). */
    private adopt: <T extends Phaser.GameObjects.GameObject>(o: T) => T = (o) => o,
    /** Hacia dónde crece: con el borde de abajo quieto (`up`) o con el de arriba. */
    private grow: 'up' | 'down' = 'up',
  ) {
    this.top = r.y;
    this.h = r.h;
    this.x = r.x + 18;
    this.y = r.y + 34;
    const text = (y: number, size: number, stroke: number) =>
      adopt(scene.add.text(this.x, y, '', { fontFamily: font, fontStyle: 'bold', color: '#ffffff', fontSize: `${size}px` }).setOrigin(0, 0.5).setStroke('#0b1120', stroke));
    this.g = adopt(scene.add.graphics());
    this.num = text(this.y, 46, 7);
    // En el móvil la placa es más ancha y la letra, mayor
    this.label = text(r.y + 64, r.w >= 230 ? 29 : 21, 5);
    this.bonus = text(r.y + 96, 17, 4).setOrigin(0, 0).setColor('#e8ecf6').setLineSpacing(-3);
    this.setVisible(false);
  }

  private setVisible(v: boolean) {
    for (const o of [this.num, this.label, this.g]) o.setVisible(v);
    this.bonus.setVisible(v && this.r.h >= 130);
  }

  destroy() {
    for (const o of [this.num, this.label, this.bonus, this.g]) o.destroy();
  }

  /** Dibuja el estado. Al subir el número, "late" (sube de tamaño y vuelve). */
  update(s: ComboState) {
    const alive = comboAlive(s);
    const show = alive && s.count >= SHOW_FROM;
    this.setVisible(show);
    if (!show) {
      this.shown = alive ? s.count : 0;
      this.drawnKey = '';
      return;
    }
    const lvl = comboLevel(s.count);
    const hex = lvl?.hex ?? '#ffffff';
    const color = lvl?.color ?? 0xffffff;
    this.num.setText(`x${s.count}`).setColor(hex);
    this.label.setText(lvl ? lvl.name : 'Combo').setColor(hex);
    // Columna estrecha: una ventaja por línea
    this.bonus.setText((lvl ? comboBonusText(lvl) : `Racha a x${COMBO_LEVELS[0].at}`).replace(/ · /g, '\n'));
    this.fit();
    if (s.count !== this.shown) {
      this.shown = s.count;
      this.scene.tweens.killTweensOf(this.num);
      this.num.setScale(1.3);
      this.scene.tweens.add({ targets: this.num, scale: 1, duration: 150, ease: 'Back.easeOut' });
    }
    // Barra segmentada (se redibuja solo cuando cambia un segmento) y marcas de nivel
    const left = comboTimeLeft(s);
    const lit = Math.ceil(left * SEG * 4) / 4;
    const idx = lvl ? COMBO_LEVELS.indexOf(lvl) : -1;
    // Casi agotado: parpadea en blanco para avisar
    const warn = left < 0.3 && Math.floor(this.scene.time.now / 120) % 2 === 0;
    const key = `${lit}:${idx}:${warn}:${this.h}`;
    if (key === this.drawnKey) return;
    this.drawnKey = key;
    const { r } = this;
    const g = this.g.clear();
    metalPanel(g, r.x + 3, this.top + 3, r.w - 6, this.h - 6, lvl ? lvl.color : STEEL_EDGE);
    const [bx, by, bw] = [this.x, this.top + 79, r.w - 36];
    const sw = bw / SEG;
    g.fillStyle(0x0b1120, 1).fillRect(bx - 2, by - 2, bw + 4, 11);
    for (let i = 0; i < SEG; i++) {
      const fill = Math.max(0, Math.min(1, lit - i));
      g.fillStyle(0x3a4560, 1).fillRect(bx + i * sw + 1, by, sw - 2, 7);
      if (fill > 0) g.fillStyle(warn ? 0xffffff : color, 1).fillRect(bx + i * sw + 1, by, (sw - 2) * fill, 7);
    }
    // Cuatro marcas de nivel (rombos pixel) a la derecha del número
    for (let k = 0; k < COMBO_LEVELS.length; k++) {
      const cx = r.x + r.w - 24;
      const cy = this.top + 57 - k * 13;
      g.fillStyle(0x0b1120, 1).fillRect(cx - 6, cy - 2, 12, 4).fillRect(cx - 2, cy - 6, 4, 12).fillRect(cx - 4, cy - 4, 8, 8);
      g.fillStyle(k <= idx ? COMBO_LEVELS[k].color : 0x3a4560, 1).fillRect(cx - 4, cy - 1, 8, 2).fillRect(cx - 1, cy - 4, 2, 8).fillRect(cx - 2, cy - 2, 4, 4);
    }
  }

  /** Alto de la placa según las ventajas que enseña. */
  private fit() {
    if (this.r.h < 130) return;
    const h = Math.max(this.r.h, Math.ceil(96 + this.bonus.height + 18));
    if (h === this.h) return;
    this.h = h;
    this.top = this.grow === 'up' ? this.r.y + this.r.h - h : this.r.y;
    this.y = this.top + 34;
    this.num.setY(this.y);
    this.label.setY(this.top + 64);
    this.bonus.setY(this.top + 96);
  }

  /** Subida de nivel: destello del contador, chispas pixel y el nombre encima de la placa (en la esquina, no en el centro). */
  levelUp(l: ComboLevel) {
    const sc = this.scene;
    const t = this.adopt(sc.add.text(this.r.x + this.r.w - 4, this.top - 16, `¡${l.name}!`, { fontFamily: this.num.style.fontFamily, fontStyle: 'bold', fontSize: this.r.w >= 230 ? '38px' : '26px', color: l.hex })
      .setOrigin(1, 0.5).setDepth(12).setStroke('#1d2848', 6));
    sc.tweens.add({ targets: t, y: t.y - 26, alpha: { from: 1, to: 0 }, duration: 1100, ease: 'Quad.easeIn', onComplete: () => t.destroy() });
    if (lowFx()) return;
    const g = this.adopt(sc.add.graphics().setDepth(12));
    const cx = this.x + 40;
    const cy = this.y;
    const parts = Array.from({ length: 14 }, (_, i) => ({ a: (i / 14) * Math.PI * 2, v: 60 + (i % 3) * 30 }));
    const t0 = sc.time.now;
    const ev = sc.time.addEvent({
      delay: 40,
      loop: true,
      callback: () => {
        const k = Math.min(1, (sc.time.now - t0) / 520);
        g.clear();
        // Destello: rectángulo pixel que se abre y se apaga
        const r = 18 + 50 * k;
        g.fillStyle(0xffffff, 0.5 * (1 - k)).fillRect(cx - r, cy - r * 0.5, r * 2, r);
        for (const p of parts) {
          const d = p.v * k;
          const s = k < 0.6 ? 6 : 4;
          g.fillStyle(INK, 1 - k).fillRect(Math.round(cx + Math.cos(p.a) * d) - s / 2 - 1, Math.round(cy + Math.sin(p.a) * d * 0.7) - s / 2 - 1, s + 2, s + 2);
          g.fillStyle(p.v > 80 ? 0xffffff : l.color, 1 - k).fillRect(Math.round(cx + Math.cos(p.a) * d) - s / 2, Math.round(cy + Math.sin(p.a) * d * 0.7) - s / 2, s, s);
        }
        if (k >= 1) {
          ev.remove();
          g.destroy();
        }
      },
    });
  }

  /** Se acaba: el número cae y se desvanece. */
  broke(was: number) {
    this.shown = 0;
    if (was < SHOW_FROM) return;
    const t = this.adopt(this.scene.add.text(this.x, this.y, `x${was}`, { fontFamily: this.num.style.fontFamily, fontStyle: 'bold', fontSize: '44px', color: '#9aa4b8' })
      .setOrigin(0, 0.5).setDepth(11).setStroke('#1d2848', 7));
    this.scene.tweens.add({ targets: t, y: this.y + 40, alpha: 0, duration: 520, ease: 'Quad.easeIn', onComplete: () => t.destroy() });
  }
}
