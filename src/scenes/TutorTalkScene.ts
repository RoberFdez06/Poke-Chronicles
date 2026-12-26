import Phaser from 'phaser';
import type { HudRect } from '../data/hudLayout';
import { H, LW } from '../ui/layout';
import { drawBox, FONT, HEX, lowFx } from '../ui/theme';
import { GlyphText } from '../ui/art/keyGlyphs';
import { addHabitat } from '../ui/art/habitat';
import { boardTexture } from '../ui/art/pixTexture';
import { noraPixels, NORA_SIZE } from '../ui/art/tutorArt';
import { currentInput } from '../ui/inputMode';
import { NavInput } from '../ui/nav';
import { mobileUi } from '../ui/uiScale';
import { sfx } from '../ui/audio';

export interface TalkPage {
  text: string;
  /** Lo que se ilumina mientras habla, en coordenadas del lienzo. */
  spot?: HudRect;
}
export interface TutorTalkData {
  pages: readonly TalkPage[];
  /** Fin de la charla: quien la abrió para esta escena y reanuda la partida. */
  onDone: () => void;
  /** Salir del tutorial desde la charla (sin botón si falta). */
  onSkip?: () => void;
}

/** Letras por segundo. */
const SPEED = 62;

/**
 * Nora, la maestra del tutorial, habla con el juego parado: su retrato y el texto letra a letra en un cuadro grande, y la
 * parte de la pantalla de la que habla, iluminada y con una flecha. Se pasa con Enter, espacio, A, clic o toque: la
 * primera vez completa la frase y la segunda pasa a la siguiente. N o L3 salen del tutorial.
 */
export class TutorTalkScene extends Phaser.Scene {
  private args!: TutorTalkData;
  private page = 0;
  private at = 0;
  private shownLen = -1;
  private nav!: NavInput;
  private done = false;
  private body!: Phaser.GameObjects.Text;
  private box!: Phaser.GameObjects.Container;
  private nora!: Phaser.GameObjects.Image;
  private shade!: Phaser.GameObjects.Graphics;
  private more!: Phaser.GameObjects.Container;
  private keys!: GlyphText;
  private dots!: Phaser.GameObjects.Graphics;
  private keyExit?: Phaser.Input.Keyboard.Key;
  private padPrev = true;
  private size = { w: 0, h: 0 };

  constructor() {
    super('TutorTalk');
  }

  init(data: TutorTalkData) {
    this.args = data;
    this.page = 0;
    this.done = false;
    this.padPrev = true;
  }

  create() {
    const mob = mobileUi();
    this.nav = new NavInput(this);
    this.keyExit = this.input.keyboard?.addKey('N', false);
    this.shade = this.add.graphics();
    // Se traga los toques: nada de lo de debajo se pulsa
    this.add.zone(0, 0, LW, H).setOrigin(0).setInteractive().on('pointerdown', () => this.next());

    const w = Math.min(LW - 60, mob ? 1640 : 1360);
    const h = mob ? 330 : 268;
    this.size = { w, h };
    this.box = this.add.container((LW - w) / 2, H - h - 24);
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.35).fillRect(6, 10, w, h);
    drawBox(g, 0, 0, w, h);
    const side = h - 48;
    const view = addHabitat(this, 24 + side / 2, h / 2, side, side, 'grass', { shadow: 0 });
    // Seis por cada cuatro píxeles del dibujo: llena la ventana y el sombrero queda entero
    const k = side / NORA_SIZE;
    this.nora = this.add.image(24 + side / 2, 24 + side, this.face(0)).setOrigin(0.5, 1).setScale(k);
    const tx = 24 + side + 34;
    const name = this.add.text(tx, 26, 'Nora', { fontFamily: FONT, fontSize: `${mob ? 40 : 32}px`, fontStyle: 'bold', color: HEX.gold });
    this.body = this.add.text(tx, 26 + name.height + 8, '', { fontFamily: FONT, fontSize: `${mob ? 40 : 32}px`, color: HEX.text, lineSpacing: 6, wordWrap: { width: w - tx - 40 } });
    this.dots = this.add.graphics();
    // Tecla de seguir, con una flecha que bota
    const arrow = this.add.graphics();
    for (let i = 0; i < 5; i++) arrow.fillStyle(0xffd34d, 1).fillRect(-15 + i * 3, i * 3, 30 - i * 6, 3);
    this.keys = new GlyphText(this, -28, 6, '', { size: mob ? 30 : 24, color: HEX.textSoft, originX: 1, auto: false });
    this.more = this.add.container(w - 48, h - 40, [arrow, this.keys]);
    if (!lowFx()) this.tweens.add({ targets: arrow, y: 6, duration: 360, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.box.add([g, ...view, this.nora, name, this.body, this.dots, this.more]);
    if (this.args.onSkip) {
      const touch = currentInput() === 'touch' || mob;
      const out = this.add.text(w - 30, 30, touch ? 'Salir del tutorial' : 'Salir (N · L3)', { fontFamily: FONT, fontSize: `${mob ? 30 : 22}px`, color: HEX.muted }).setOrigin(1, 0).setPadding(12, 10).setInteractive({ useHandCursor: true });
      out.on('pointerover', () => out.setColor(HEX.text));
      out.on('pointerout', () => out.setColor(HEX.muted));
      out.on('pointerdown', (_p: unknown, _x: unknown, _y: unknown, ev: Phaser.Types.Input.EventData) => {
        ev?.stopPropagation?.();
        this.quit();
      });
      this.box.add(out);
    }
    this.show();
  }

  private face(mouth: 0 | 1 | 2, blink = false) {
    return boardTexture(this, `nora-${mouth}${blink ? 'b' : ''}`, () => noraPixels(mouth, blink));
  }

  private get text() {
    return this.args.pages[this.page]?.text ?? '';
  }

  private show() {
    this.at = this.time.now;
    this.shownLen = -1;
    const spot = this.args.pages[this.page]?.spot;
    // El cuadro va al lado contrario de lo que se ilumina
    const top = !!spot && spot.y + spot.h / 2 > H * 0.5;
    const y = top ? 24 : H - this.size.h - 24;
    if (lowFx() || this.page > 0) this.box.setY(y);
    else {
      this.box.setY(y + (top ? -60 : 60)).setAlpha(0);
      this.tweens.add({ targets: this.box, y, alpha: 1, duration: 220, ease: 'Back.easeOut' });
    }
    this.dots.clear();
    const n = this.args.pages.length;
    if (n > 1) for (let i = 0; i < n; i++) this.dots.fillStyle(i === this.page ? 0xffd34d : 0x4a5c9c, 1).fillRect(this.body.x + i * 21, this.size.h - 36, 12, 12);
    this.keys.setText(currentInput() === 'gamepad' ? '{pad:A}' : currentInput() === 'touch' ? '' : '{key:Enter}');
    this.paintShade();
  }

  /** Oscurece todo menos lo que se explica, con un marco de oro que late y una flecha. */
  private paintShade() {
    const g = this.shade.clear();
    const s = this.args.pages[this.page]?.spot;
    if (!s) return void g.fillStyle(0x05070f, 0.34).fillRect(0, 0, LW, H);
    const m = 10;
    const [x0, y0, x1, y1] = [Math.max(0, s.x - m), Math.max(0, s.y - m), Math.min(LW, s.x + s.w + m), Math.min(H, s.y + s.h + m)];
    g.fillStyle(0x05070f, 0.68).fillRect(0, 0, LW, y0).fillRect(0, y1, LW, H - y1).fillRect(0, y0, x0, y1 - y0).fillRect(x1, y0, LW - x1, y1 - y0);
    const t = lowFx() ? 0 : Math.round((Math.sin(this.time.now / 170) + 1) * 2) * 3;
    const ring = (d: number, w: number, c: number) => {
      g.fillStyle(c, 1).fillRect(x0 - d, y0 - d, x1 - x0 + d * 2, w).fillRect(x0 - d, y1 + d - w, x1 - x0 + d * 2, w);
      g.fillRect(x0 - d, y0 - d, w, y1 - y0 + d * 2).fillRect(x1 + d - w, y0 - d, w, y1 - y0 + d * 2);
    };
    ring(9 + t, 9, 0x0a0e20);
    ring(6 + t, 3, 0xffd34d);
    // Flecha hacia el hueco: desde el centro de la pantalla
    const [cx, cy] = [(x0 + x1) / 2, (y0 + y1) / 2];
    const wide = Math.abs(cx - LW / 2) / LW > Math.abs(cy - H / 2) / H;
    const dir = wide ? [Math.sign(cx - LW / 2) || 1, 0] : [0, Math.sign(cy - H / 2) || 1];
    const [tx, ty] = [wide ? (dir[0] > 0 ? x0 : x1) - dir[0] * (26 + t) : cx, wide ? cy : (dir[1] > 0 ? y0 : y1) - dir[1] * (26 + t)];
    const u = 6;
    const bar = (i: number, half: number, c: number, grow = 0) => {
      const [a, b] = [i * u, half * u + grow];
      if (wide) g.fillStyle(c, 1).fillRect(dir[0] > 0 ? tx - a - u - grow : tx + a - grow, ty - b, u + grow * 2, b * 2);
      else g.fillStyle(c, 1).fillRect(tx - b, dir[1] > 0 ? ty - a - u - grow : ty + a - grow, b * 2, u + grow * 2);
    };
    const halves = [0.5, 1.5, 2.5, 3.5, 4.5, 1.5, 1.5, 1.5, 1.5];
    halves.forEach((v, i) => bar(i, v, 0x0a0e20, 5));
    halves.forEach((v, i) => bar(i, v, i < 5 ? 0xffd34d : 0xf6b93c));
  }

  private next() {
    if (this.done || this.time.now - this.at < 160) return;
    // Aún está hablando: se enseña la frase entera
    if (this.shownLen < this.text.length) {
      this.at = -1e9;
      return;
    }
    sfx('select');
    if (this.page < this.args.pages.length - 1) {
      this.page++;
      return this.show();
    }
    this.done = true;
    this.args.onDone();
  }

  private quit() {
    if (this.done || !this.args.onSkip) return;
    this.done = true;
    sfx('select');
    this.args.onSkip();
  }

  update(time: number) {
    if (this.done) return;
    const s = this.nav.read();
    const pad = this.input.gamepad?.getPad(0);
    const l3 = !!pad?.connected && !!pad.buttons[10]?.pressed;
    if ((this.keyExit && Phaser.Input.Keyboard.JustDown(this.keyExit)) || (l3 && !this.padPrev)) return this.quit();
    this.padPrev = l3;
    if (s.ok) return this.next();
    const n = Math.min(this.text.length, Math.floor(((time - this.at) / 1000) * SPEED));
    const talking = n < this.text.length;
    if (n !== this.shownLen) {
      this.shownLen = n;
      this.body.setText(this.text.slice(0, n));
      this.more.setVisible(!talking);
    }
    const blink = Math.floor(time / 130) % 29 === 0;
    const key = this.face(talking ? (Math.floor(time / 95) % 2 ? 1 : 0) : 2, blink);
    if (this.nora.texture.key !== key) this.nora.setTexture(key);
    if (this.args.pages[this.page]?.spot && !lowFx()) this.paintShade();
  }
}

/** Abre la charla encima de `host`, que queda en pausa. Devuelve false si no se puede ahora. */
export function openTalk(host: Phaser.Scene, pages: readonly TalkPage[], onDone: () => void, onSkip?: () => void): boolean {
  const mgr = host.scene.manager;
  if (!mgr.keys['TutorTalk'] || host.scene.isActive('TutorTalk') || pages.length === 0) return false;
  const close = (then: () => void) => {
    host.scene.stop('TutorTalk');
    host.scene.resume();
    // Lo que se soltó aquí no lo ve la escena de debajo
    host.input.keyboard?.resetKeys();
    then();
  };
  host.scene.launch('TutorTalk', { pages, onDone: () => close(onDone), onSkip: onSkip && (() => close(onSkip)) } satisfies TutorTalkData);
  host.scene.bringToTop('TutorTalk');
  host.scene.pause();
  return true;
}
