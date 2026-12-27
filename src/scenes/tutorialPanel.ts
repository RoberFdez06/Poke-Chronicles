import Phaser from 'phaser';
import type { HudRect } from '../data/hudLayout';
import { fitTextBox, fitTextLine } from '../ui/fitText';
import { advance, currentStep, enterStage, goalCount, newTutorial, skipAll, stageInfo, talkDone, tutButtons, type TutEvent, type TutorialMode, type TutProgress, type TutStage } from '../data/bossTutorial';
import { drawBox, FONT, HEX, lowFx } from '../ui/theme';
import { GlyphText } from '../ui/art/keyGlyphs';
import { hintGlyphs, TOUCH_HINT } from '../ui/tutHints';
import { currentInput } from '../ui/inputMode';
import { sfx } from '../ui/audio';

/**
 * Cartel del objetivo del tutorial (bossTutorial.ts): por qué sala vas, lo que hay que hacer con sus teclas y cuántas
 * veces llevas. Lo que explica Nora va aparte (TutorTalkScene). Un paso se salta con T o R3 y el tutorial con N o L3,
 * o con un clic o un toque en su letra.
 */
export class TutorialPanel {
  readonly progress: TutProgress;
  private objs: Phaser.GameObjects.GameObject[] = [];
  private keyNext?: Phaser.Input.Keyboard.Key;
  private keySkip?: Phaser.Input.Keyboard.Key;
  private padPrev = { next: false, skip: false };
  private device = '';

  constructor(
    private scene: Phaser.Scene,
    mode: TutorialMode,
    short: boolean,
    private opts: {
      touch: () => boolean;
      addHud: (o: Phaser.GameObjects.GameObject) => void;
      onSkip: () => void;
      /** Ha empezado otro paso (o ya no quedan). `prev`: el que se acaba. */
      onStep: (prev: string) => void;
      /** Franja donde va el cartel. */
      strip: HudRect;
    },
  ) {
    this.progress = newTutorial(mode, short);
    this.keyNext = scene.input.keyboard?.addKey('T', false);
    this.keySkip = scene.input.keyboard?.addKey('N', false);
  }

  private step(prev: string) {
    this.draw();
    this.opts.onStep(prev);
  }

  /** Ha pasado algo en la partida: si es lo que pide el objetivo, suma o pasa al siguiente. */
  event(ev: TutEvent) {
    const prev = currentStep(this.progress)?.id ?? '';
    const r = advance(this.progress, ev);
    if (r === 'no') return;
    sfx(ev === 'continue' ? 'select' : r === 'step' ? 'levelup' : 'coin');
    if (r === 'step') return this.step(prev);
    this.draw();
    // El contador da un salto
    const c = this.objs.find((o) => o.name === 'count') as Phaser.GameObjects.Text | undefined;
    if (c && !lowFx()) this.scene.tweens.add({ targets: c, scale: 1.35, duration: 110, yoyo: true });
  }

  /** Ha cambiado la cuenta por otro lado (otra ronda): se vuelve a pintar. */
  refresh() {
    this.draw();
  }

  /** Se ha cerrado la charla de Nora. */
  heard() {
    const prev = currentStep(this.progress)?.id ?? '';
    if (talkDone(this.progress)) this.step(prev);
    else this.draw();
  }

  /** El jugador entra en la sala de la etapa `stage`: la guía pasa a los pasos de esa sala si iba por una anterior. */
  enterStage(stage: TutStage) {
    const prev = currentStep(this.progress)?.id ?? '';
    if (!enterStage(this.progress, stage)) return;
    sfx('levelup');
    this.step(prev);
  }

  skip() {
    skipAll(this.progress);
    this.draw();
    this.opts.onSkip();
  }

  /** Teclas y mando (llamar en cada frame). */
  tick() {
    const J = Phaser.Input.Keyboard.JustDown;
    if (this.keyNext && J(this.keyNext)) this.event('continue');
    if (this.keySkip && J(this.keySkip)) return this.skip();
    const pad = this.scene.input.gamepad?.getPad(0);
    const next = !!pad?.connected && !!pad.buttons[11]?.pressed;
    const skip = !!pad?.connected && !!pad.buttons[10]?.pressed;
    if (next && !this.padPrev.next) this.event('continue');
    if (skip && !this.padPrev.skip) this.skip();
    this.padPrev = { next, skip };
    // Cambia de teclado a mando: las teclas dibujadas también
    if (currentInput() !== this.device) this.draw();
  }

  /** El cartel del objetivo está a la vista (ocupa el sitio de los avisos). */
  get showing(): boolean {
    return this.objs.length > 0;
  }

  destroy() {
    this.objs.forEach((o) => o.destroy());
    this.objs = [];
  }

  private draw() {
    this.destroy();
    this.device = currentInput();
    const step = currentStep(this.progress);
    // Mientras habla Nora no hay objetivo que enseñar
    if (!step?.goal || (step.talk && !this.progress.heard)) return;
    const touch = this.opts.touch();
    const { n, of } = goalCount(this.progress);
    const info = stageInfo(this.progress);
    const s = this.scene;
    const r = this.opts.strip;
    // En un móvil el cartel es más alto y la letra crece con él
    const k = Math.min(1.5, Math.max(1, r.h / 64));
    const size = Math.round(25 * k);
    const mid = r.y + r.h / 2;
    const g = drawBox(s.add.graphics(), r.x, r.y, r.w, r.h, { border: 0xe8b04c });
    const pad = 22;
    // A la izquierda, la sala
    const room = s.add.text(r.x + pad, mid, `Sala ${info.n} de ${info.of}\n${info.label}`, { fontFamily: FONT, fontSize: `${Math.round(size * 0.76)}px`, fontStyle: 'bold', color: HEX.gold, lineSpacing: -2 }).setOrigin(0, 0.5);
    fitTextBox(room, 210 * k, r.h - 12, 12);
    let x = r.x + pad + Math.max(190, room.width) + 16;
    g.fillStyle(0x4a5c9c, 1).fillRect(x, r.y + 14, 3, r.h - 28);
    x += 20;
    // A la derecha, saltar
    const btnW = 230 * k;
    const right = r.x + r.w - 12;
    const labels = tutButtons(touch);
    const button = (by: number, label: string, onClick: () => void) => {
      const b = s.add.text(right, by, label, { fontFamily: FONT, fontSize: `${Math.round(size * 0.74)}px`, fontStyle: 'bold', color: HEX.textSoft }).setOrigin(1, 0.5).setPadding(8, 5).setInteractive({ useHandCursor: true });
      b.on('pointerover', () => b.setColor(HEX.gold));
      b.on('pointerout', () => b.setColor(HEX.textSoft));
      b.on('pointerdown', (_p: unknown, _x: unknown, _y: unknown, ev: Phaser.Types.Input.EventData) => {
        ev?.stopPropagation?.();
        onClick();
      });
      return fitTextLine(b, btnW, 12);
    };
    const parts: Phaser.GameObjects.GameObject[] = [g, room, button(mid - r.h * 0.21, labels.next, () => this.event('continue')), button(mid + r.h * 0.21, labels.skip, () => this.skip())];
    // En medio, el objetivo con su cuenta y, debajo, cómo se hace
    const room2 = right - btnW - 10 - x;
    const count = of > 1 ? s.add.text(0, 0, `${n}/${of}`, { fontFamily: FONT, fontSize: `${Math.round(size * 1.25)}px`, fontStyle: 'bold', color: HEX.gold }).setOrigin(1, 0.5).setName('count') : undefined;
    const cw = count ? count.width + 18 : 0;
    count?.setPosition(x + room2, mid);
    const glyphs = step.goal.hint ? hintGlyphs(step.goal.hint) : '';
    const how = touch && step.goal.hint ? TOUCH_HINT[step.goal.hint] : '';
    const two = !!glyphs || !!how;
    const title = s.add.text(x, two ? mid - r.h * 0.2 : mid, step.goal.text, { fontFamily: FONT, fontSize: `${size}px`, fontStyle: 'bold', color: HEX.text }).setOrigin(0, 0.5);
    fitTextLine(title, room2 - cw, 13);
    parts.push(title);
    if (glyphs) parts.push(new GlyphText(s, x, mid + r.h * 0.22, glyphs, { size: Math.round(size * 0.78), color: HEX.textSoft, auto: false, maxWidth: room2 - cw }));
    else if (how) parts.push(fitTextLine(s.add.text(x, mid + r.h * 0.22, how, { fontFamily: FONT, fontSize: `${Math.round(size * 0.86)}px`, color: HEX.textSoft }).setOrigin(0, 0.5), room2 - cw, 12));
    if (count) parts.push(count);
    this.objs = parts;
    parts.forEach((o) => this.opts.addHud(o));
  }
}
