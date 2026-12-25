import { MOVE_RARITY_COLOR, MOVE_RARITY_LABEL, moveRarity } from '../data/items';
import { skillLook } from '../data/skillInfo';
import { decimal } from '../data/decimal';
import Phaser from 'phaser';
import { addHelpBar } from '../ui/helpBar';
import { COVER_H, COVER_W, DCX, DCY, fitDesign } from '../ui/layout';
import { MenuList, NavInput } from '../ui/nav';
import { FONT, lowFx } from '../ui/theme';
import { fitTextLine } from '../ui/fitText';
import { mobileUi } from '../ui/uiScale';
import { rampFor } from '../ui/art/pixelPalette';
import { stageCell, stageGraphics } from '../ui/art/pixelStage';
import { chip, metalPanel, moveIcon, statBar } from '../ui/art/skillArt';
import { drawRays, drawSun } from '../ui/art/strokes';
import { sfx } from '../ui/audio';
import { typeColor, typeNameEs } from '../data/types';
import type { MovePower } from '../data/items';
import { canFuseOnPickup, LOSE_FUSION_WARNING, replaceLosesFusion } from '../data/fusion';
import { openConfirm } from './ConfirmScene';

/** onChoice: el jugador quiere fusionar (se abre FusionScene con las ranuras y el nuevo). */
export const SLOT_SWAP_FUSE = -2;

export interface SlotSwapData {
  /** El poder nuevo. */
  move: MovePower;
  /** Lo que llevas ahora en cada ranura (todas llenas). */
  slots: (MovePower | null)[];
  /** Ranura elegida (0 a 3), -1 si prefieres quedarte como estás o SLOT_SWAP_FUSE para fusionar. */
  onChoice: (slot: number) => void;
}

const pretty = (s: string) => s.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase());

/**
 * Llevas 4 poderes y te ofrecen uno nuevo (suelo, tienda o mercader): aquí eliges cuál sustituir o lo dejas.
 * Teclado (flechas + Enter o 1-4), ratón y mando; Esc o B = dejarlo.
 */
export class SlotSwapScene extends Phaser.Scene {
  private args!: SlotSwapData;
  private nav!: NavInput;
  private menu!: MenuList;
  private done = false;
  private busy = false;
  private fuseAt = -1;

  constructor() {
    super('SlotSwap');
  }

  init(data: SlotSwapData) {
    this.args = data;
    this.done = false;
    this.busy = false;
    this.sys.settings.data = {};
  }

  create() {
    fitDesign(this);
    this.nav = new NavInput(this);
    this.add.rectangle(DCX, DCY, COVER_W + 4, COVER_H + 4, 0x080a1a, 0.86).setInteractive();
    this.newCard();
    const { slots, move: m } = this.args;
    const text = (x: number, y: number, str: string, size: number, color = '#ffffff') =>
      this.add.text(x, y, str, { fontFamily: FONT, fontSize: `${size}px`, fontStyle: 'bold', color }).setOrigin(0, 0.5);
    text(392, 74, '¿Cuál quieres sustituir?', 26);
    const typeOf = (s: MovePower) => (s.fusion ? s.fusion.types.map(typeNameEs).join('/') + ' · fusión' : typeNameEs(s.type));
    const labels = slots.map((s, i) => (s ? `${i + 1} · ${pretty(s.name)} (${typeOf(s)}, pot. ${s.power})` : `${i + 1} · vacío`));
    this.fuseAt = canFuseOnPickup(slots, m) ? labels.length : -1;
    if (this.fuseAt >= 0) labels.push('Fusionar dos poderes (F)');
    labels.push('Dejarlo como está');
    const W = 516;
    const H = 66;
    this.menu = new MenuList(this, 650, 140, labels, (i) => this.pick(i), {
      w: W, h: H, gap: 10,
      row: (box, bg, i) => {
        const s = slots[i];
        const add = <T extends Phaser.GameObjects.GameObject>(o: T): T => (box.add(o), o);
        const L = -W / 2;
        if (i >= slots.length || !s) {
          const fuse = i === this.fuseAt;
          add(text(0, 0, labels[i], 19, fuse ? '#ffe07a' : '#d8dcf4').setOrigin(0.5));
          return (sel) => metalPanel(bg, L, -H / 2, W, H, fuse ? 0xf8c030 : 0x7a84b8, sel);
        }
        add(this.add.image(L + 38, 0, moveIcon(this, s)).setDisplaySize(52, 52));
        add(this.add.text(L + 74, -13, pretty(s.name), { fontFamily: FONT, fontSize: '20px', fontStyle: 'bold', color: '#ffffff' }).setOrigin(0, 0.5));
        fitTextLine(box.last as Phaser.GameObjects.Text, 270, 13);
        const look = skillLook(s);
        fitTextLine(add(text(L + 74, 14, `${typeOf(s)} · ${look.form} · recarga ${decimal(look.secs, 1)} s`, 13, '#b8c0e8')), mobileUi() ? 350 : 290, 9);
        // Lo que ganas o pierdes de potencia si lo cambias por el nuevo, con su signo
        const d = m.power - s.power;
        add(text(W / 2 - 18, -13, `Potencia ${s.power}`, 15).setOrigin(1, 0.5));
        add(text(W / 2 - 18, 13, d === 0 ? 'igual' : `${d > 0 ? '+' : '−'}${Math.abs(d)}${mobileUi() ? '' : ' con el nuevo'}`, 13, d > 0 ? '#7cf08a' : d < 0 ? '#ff9a90' : '#b8c0e8').setOrigin(1, 0.5));
        return (sel) => metalPanel(bg, L, -H / 2, W, H, typeColor(s.type), sel);
      },
    });
    this.input.keyboard?.on('keydown-F', () => this.fuseAt >= 0 && this.pick(this.fuseAt));
    addHelpBar(this, 480, 612, 'Flechas o ratón · Enter o clic · 1-4 elige · Esc: dejarlo', { fontFamily: FONT, fontSize: '13px', color: '#c8d0f0' }).setOrigin(0.5);
    (['ONE', 'TWO', 'THREE', 'FOUR'] as const).forEach((k, i) => this.input.keyboard?.on(`keydown-${k}`, () => this.pick(i)));
    sfx('select');
  }

  /** A la izquierda, el poder nuevo en grande: icono, tipo, rareza y lo que hace. */
  private newCard() {
    const m = this.args.move;
    const color = typeColor(m.type);
    const rar = moveRarity(m.power);
    const [x, y, w, h] = [40, 50, 310, 536];
    const cx = x + w / 2;
    metalPanel(this.add.graphics(), x, y, w, h, color, false, 4);
    const add = (dy: number, str: string, size: number, c = '#ffffff') =>
      fitTextLine(this.add.text(cx, y + dy, str, { fontFamily: FONT, fontSize: `${size}px`, fontStyle: 'bold', color: c }).setOrigin(0.5).setDepth(3), w - 40, 13);
    add(34, 'PODER NUEVO', 18, '#ffe07a');
    // Rayos de luz con el mismo tamaño de píxel que el icono
    stageCell(this, 4);
    const rays = stageGraphics(this, 1.6);
    const spin = () => {
      const t = lowFx() ? 0 : this.time.now;
      drawRays(rays.clear(), cx, y + 156, 138, color, -t);
      drawSun(rays, cx, y + 156, 114, color, t);
    };
    spin();
    const icon = this.add.image(cx, y + 156, moveIcon(this, m)).setDisplaySize(128, 128).setDepth(2);
    if (!lowFx()) {
      this.time.addEvent({ delay: 60, loop: true, callback: spin });
      this.tweens.add({ targets: icon, y: icon.y - 8, duration: 1300, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }
    add(262, pretty(m.name), 28);
    // Tipo y rareza, centrados juntos
    const a = chip(this, 0, y + 304, typeNameEs(m.type), color, 15);
    const b = chip(this, a.w + 10, y + 304, MOVE_RARITY_LABEL[rar], MOVE_RARITY_COLOR[rar], 15);
    this.add.container(cx - (a.w + 10 + b.w) / 2, 0, [...a.parts, ...b.parts]);
    const look = skillLook(m);
    const bar = (dy: number, label: string, value: string, f: number) => {
      const o = { fontFamily: FONT, fontSize: '16px', color: '#ffffff' };
      this.add.text(x + 28, y + dy, label, { ...o, color: '#c8d0f0' }).setOrigin(0, 0.5);
      this.add.text(x + w - 28, y + dy, value, { ...o, fontStyle: 'bold' }).setOrigin(1, 0.5);
      statBar(this.add.graphics(), x + 28, y + dy + 15, w - 56, 12, f, rampFor(color));
    };
    bar(356, 'Potencia', String(m.power), m.power / 150);
    bar(410, 'Rapidez', `cada ${decimal(look.secs, 1)} s`, 0.6 / Math.max(0.6, look.secs));
    add(476, look.form, 20, '#ffffff');
    add(502, 'Forma del ataque', 13, '#c8d0f0');
  }

  private pick(i: number) {
    if (this.done || this.busy) return;
    if (i === this.fuseAt) return this.finish(SLOT_SWAP_FUSE);
    if (i < this.args.slots.length && replaceLosesFusion(this.args.slots, i)) {
      // Reemplazar una fusión: alerta con confirmación (solo recibes el ataque nuevo; la fusión se pierde)
      this.busy = true;
      const old = this.args.slots[i]!;
      const ok = openConfirm(this, `${LOSE_FUSION_WARNING}\n${pretty(old.name)} desaparece y solo recibes ${pretty(this.args.move.name)}.`, (yes) => {
        this.nav = new NavInput(this);
        this.busy = false;
        if (yes) this.finish(i);
      }, '¡ALERTA!');
      if (!ok) this.busy = false;
      return;
    }
    this.finish(i >= this.args.slots.length ? -1 : i);
  }

  private finish(choice: number) {
    this.done = true;
    this.args.onChoice(choice);
  }

  update() {
    if (this.done || this.busy) return;
    const s = this.nav.read();
    if (s.back) return this.finish(-1);
    this.menu.move(s.dy || s.dx);
    if (s.ok) this.menu.activate();
  }
}
