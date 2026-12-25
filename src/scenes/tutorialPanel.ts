import Phaser from 'phaser';
import type { HudRect } from '../data/hudLayout';
import { fitTextBox, fitTextLine } from '../ui/fitText';
import { advance, currentStep, enterStage, newTutorial, skipAll, stageCounter, stepCounter, stepText, tutButtons, type TutEvent, type TutorialMode, type TutProgress, type TutStage } from '../data/bossTutorial';
import { GAME_VIEW, H } from '../ui/layout';
import { drawBox, FONT, HEX } from '../ui/theme';
import { hudFont } from '../ui/uiScale';
import { sfx } from '../ui/audio';

/**
 * Cartel del tutorial de práctica (bossTutorial.ts), abajo de la sala como los consejos. Avanza con la acción que pide
 * cada paso (también entrar en la sala siguiente o limpiar la sala) o con «Continuar» (T, R3 del mando, clic o toque) y se salta con «Saltar» (N, L3, clic o toque).
 * Teclado, ratón, mando y táctil funcionan cada uno por separado.
 */
export class TutorialPanel {
  readonly progress: TutProgress;
  private objs: Phaser.GameObjects.GameObject[] = [];
  private keyNext?: Phaser.Input.Keyboard.Key;
  private keySkip?: Phaser.Input.Keyboard.Key;
  private padPrev = { next: false, skip: false };

  constructor(
    private scene: Phaser.Scene,
    mode: TutorialMode,
    private opts: {
      touch: () => boolean;
      addHud: (o: Phaser.GameObjects.GameObject) => void;
      onSkip: () => void;
      /** Interfaz grande: el cartel cabe entero en esta franja (título, texto y botones, uno al lado del otro). */
      strip?: HudRect;
    },
  ) {
    this.progress = newTutorial(mode);
    this.keyNext = scene.input.keyboard?.addKey('T', false);
    this.keySkip = scene.input.keyboard?.addKey('N', false);
    this.draw();
  }

  /** Una acción del jugador (o «continue»): si es la que pide el paso, avanza y redibuja. */
  event(ev: TutEvent) {
    if (!advance(this.progress, ev)) return;
    sfx(ev === 'continue' ? 'select' : 'levelup');
    this.draw();
  }

  /** El jugador entra en la sala de la etapa `stage`: la guía pasa a los pasos de esa sala si iba por una anterior. */
  enterStage(stage: TutStage) {
    if (!enterStage(this.progress, stage)) return;
    sfx('levelup');
    this.draw();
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
  }

  destroy() {
    this.objs.forEach((o) => o.destroy());
    this.objs = [];
  }

  private draw() {
    this.destroy();
    const step = currentStep(this.progress);
    if (!step) return;
    const touch = this.opts.touch();
    const s = this.scene;
    const w = GAME_VIEW.w;
    const x = GAME_VIEW.x;
    const pad = 16;
    const btnW = 190;
    const title = s.add.text(x + pad, 0, `${stageCounter(this.progress)} · ${step.title} · ${stepCounter(this.progress)}`, {
      fontFamily: FONT, fontSize: `${hudFont(16)}px`, fontStyle: 'bold', color: HEX.prize,
    }).setOrigin(0, 0);
    const body = s.add.text(x + pad, 0, stepText(step, touch), {
      fontFamily: FONT, fontSize: `${hudFont(14)}px`, color: HEX.text, wordWrap: { width: w - pad * 2 - btnW },
    }).setOrigin(0, 0);
    const action = step.until !== 'continue';
    const strip = this.opts.strip;
    if (strip) return this.drawStrip(strip, title, body, action, touch);
    const h = Math.ceil(title.height + body.height + 26);
    const y = H - h - 2;
    const box = drawBox(s.add.graphics(), x, y, w, h, { radius: 12 }).setAlpha(0.97);
    title.setY(y + 8);
    body.setY(y + 14 + title.height);
    this.show([box, title, body, ...this.buttons(x + w - pad, y + h * 0.3, y + h * 0.72, hudFont(15), action, touch)]);
  }

  /** Interfaz grande: a la izquierda el título, en medio el texto y a la derecha los botones, sin salir de la franja. */
  private drawStrip(r: HudRect, title: Phaser.GameObjects.Text, body: Phaser.GameObjects.Text, action: boolean, touch: boolean) {
    const titleW = 232;
    const btnW = 236;
    const mid = r.y + r.h / 2;
    const box = drawBox(this.scene.add.graphics(), r.x, r.y, r.w, r.h, { radius: 12 });
    box.fillStyle(0xe0a800, 1).fillRect(r.x + 8, r.y + 10, 8, r.h - 20);
    // «Tutorial» arriba; el paso y su número, debajo
    title.setFontSize(20).setText(title.text.replace(' · ', '\n'));
    fitTextBox(title, titleW, r.h - 14, 14);
    title.setLineSpacing(-3).setOrigin(0, 0.5).setPosition(r.x + 28, mid);
    body.setFontSize(20).setLineSpacing(-3).setOrigin(0, 0.5).setPosition(r.x + 28 + titleW + 14, mid);
    fitTextBox(body, r.w - 28 - titleW - 14 - btnW - 20, r.h - 10, 15);
    const buttons = this.buttons(r.x + r.w - 10, mid - 15, mid + 15, 20, action, touch);
    buttons.forEach((b) => fitTextLine(b, btnW, 14));
    this.show([box, title, body, ...buttons]);
  }

  /** «Continuar» y «Saltar», alineados a la derecha en x. */
  private buttons(x: number, yNext: number, ySkip: number, size: number, action: boolean, touch: boolean): Phaser.GameObjects.Text[] {
    const labels = tutButtons(touch);
    const button = (by: number, label: string, onClick: () => void) => {
      const b = this.scene.add.text(x, by, label, { fontFamily: FONT, fontSize: `${size}px`, fontStyle: 'bold', color: HEX.prize })
        .setOrigin(1, 0.5).setPadding(8, 6).setInteractive({ useHandCursor: true });
      b.on('pointerover', () => b.setColor(HEX.text));
      b.on('pointerout', () => b.setColor(HEX.prize));
      b.on('pointerdown', (_p: unknown, _x: unknown, _y: unknown, ev: Phaser.Types.Input.EventData) => {
        ev?.stopPropagation?.();
        onClick();
      });
      return b;
    };
    // En los pasos de acción, «Continuar» también vale (por si no puedes hacerla), pero se ve más apagado
    const next = button(yNext, action ? labels.next.replace('Continuar', 'Saltar paso') : labels.next, () => this.event('continue'));
    if (action) next.setAlpha(0.7);
    return [next, button(ySkip, labels.skip, () => this.skip())];
  }

  private show(objs: Phaser.GameObjects.GameObject[]) {
    this.objs = objs;
    objs.forEach((o) => this.opts.addHud(o));
  }
}
