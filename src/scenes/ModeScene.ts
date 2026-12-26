import Phaser from 'phaser';
import { addHelpBar } from '../ui/helpBar';
import { fitTextBox, fitTextLine, setFitLine } from '../ui/fitText';
import { mobileUi } from '../ui/uiScale';
import { padHit } from '../ui/hitArea';
import { DCX, fitDesign, fromLeft, fromRight } from '../ui/layout';
import { emptyRecords, MODES, MODE_LABEL, modeDesc, recordText, Records, type GameMode } from '../data/modes';
import { loadCandies, loadDaily, loadRecords } from '../data/save';
import { loadAllRuns } from '../data/runSave';
import { towerCheckpointOptions } from '../level/towerExtras';
import { dailyText } from '../data/daily';
import { dayNumber } from '../data/gacha';
import { FLOOR_COUNT } from '../level/progression';
import { DIFFICULTIES, DIFFICULTY_DESC, DIFFICULTY_LABEL, type Difficulty } from '../data/difficulty';
import { type RunPlan } from '../data/runPlan';
import { NavInput, PadButtons, UI } from '../ui/nav';
import { addBackButton } from '../ui/cards';
import { addTitle, drawBox, fadeIn, goTo, lowFx } from '../ui/theme';
import { addMenuBackdrop } from '../ui/art/landscape';
import { MODE_FRAMES, modePixels } from '../ui/art/modeArt';
import { boardTexture } from '../ui/art/pixTexture';
import { WIDE_RESIZED } from '../ui/wideScreen';
import { sfx } from '../ui/audio';
import { loadTdProgress, totalStars } from '../data/towerDefense/progress';
import { currentPlan } from './runLaunch';
import { loadTutorial, saveTutorial } from '../data/save';
import { knowsBasics, markPracticed, practiced, shouldOfferTutorial, tutorialModeFor, TUTORIAL_STARTER, type LessonMode } from '../data/bossTutorial';
import { currentInput } from '../ui/inputMode';

/** Margen tras abrir la pantalla en el que se ignora confirmar (el Enter que pulsó «Jugar» no elige modo). */
const INPUT_DELAY_MS = 350;

export interface ModeData {
  /** Tarjeta que sale elegida al llegar (p. ej. al volver de la Defensa de torres). */
  select?: ModeCardId;
}

type ModeCardId = GameMode | 'daily' | 'code';

interface CardDef {
  id: ModeCardId;
  name: string;
  desc: string;
  /** Qué viene después de elegirla. */
  next: string;
}

/** Cuadros: el dibujo a dos unidades por píxel, su marco y el nombre debajo. */
const CARD = { w: 256, h: 180, gap: 12, cols: 4, top: 84, art: 6, bar: 159 };
const cardX = (i: number) => DCX + ((i % CARD.cols) - (CARD.cols - 1) / 2) * (CARD.w + CARD.gap);
const cardY = (i: number) => CARD.top + CARD.h / 2 + Math.floor(i / CARD.cols) * (CARD.h + CARD.gap);
/** Panel de abajo: lo que es el modo elegido, tu récord y la dificultad. */
const INFO = { w: CARD.cols * CARD.w + (CARD.cols - 1) * CARD.gap, h: 122, y: 464 };
const INFO_X = DCX - INFO.w / 2;
/** Cada cuánto cambia de momento el cuadro elegido (ms). */
const STEP = 190;

const CARDS: CardDef[] = [
  ...MODES.map((m): CardDef => ({
    id: m,
    name: MODE_LABEL[m],
    desc: modeDesc(m),
    next: m === 'towerdef' ? 'Entra directo' : 'Luego: hueco y Pokémon',
  })),
  { id: 'daily', name: 'Desafío diario', desc: 'Los mismos pisos, jefes, objetos y Pokémon para todos hoy. Siempre en Normal.', next: 'Luego: hueco' },
  { id: 'code', name: 'Partida con código', desc: 'Escribe el código de otra partida y juega exactamente lo mismo.', next: 'Luego: hueco y código' },
];

/** La tarjeta elegida la última vez (para volver a ella). */
let lastCard = 0;

/**
 * Pantalla de modos (lo primero al pulsar «Jugar»): ocho cuadros, cada uno con su escena (ui/art/modeArt.ts). El elegido
 * se enciende y se mueve, y abajo se lee lo que es, tu récord y la dificultad. La Defensa de torres entra directa; el resto pide después hueco y, si hace falta, Pokémon. Teclado (flechas, Enter, Q/E
 * dificultad, C continuar, Esc), ratón (pasar, clic, ◀ ▶) y mando (cruceta, A, LB/RB, X, B) por separado.
 */
export class ModeScene extends Phaser.Scene {
  private nav!: NavInput;
  private pad!: PadButtons;
  private keys!: Record<'Q' | 'E' | 'C' | 'T', Phaser.Input.Keyboard.Key>;
  private tutBtn!: Phaser.GameObjects.Container;
  private cards: { frame: Phaser.GameObjects.Graphics; art: Phaser.GameObjects.Image; name: Phaser.GameObjects.Text; box: Phaser.GameObjects.Container }[] = [];
  /** Textos del panel de abajo. */
  private info!: Record<'name' | 'desc' | 'record' | 'next', Phaser.GameObjects.Text>;
  private time0 = 0;
  private selected = 0;
  private records: Records = emptyRecords();
  private readyAt = 0;
  private leaving = false;
  private diff: Difficulty = 'normal';
  private diffRow!: Phaser.GameObjects.Container;
  private diffText!: Phaser.GameObjects.Text;
  private diffDesc!: Phaser.GameObjects.Text;
  private hasRuns = false;

  constructor() {
    super('Mode');
  }

  init(data?: ModeData) {
    const k = data?.select ? CARDS.findIndex((c) => c.id === data.select) : -1;
    if (k >= 0) lastCard = k;
  }

  create() {
    fadeIn(this);
    fitDesign(this);
    addMenuBackdrop(this);
    this.leaving = false;
    this.cards = [];
    this.nav = new NavInput(this);
    this.pad = new PadButtons(this);
    this.keys = this.input.keyboard!.addKeys('Q,E,C,T', false) as ModeScene['keys'];
    const back = addBackButton(this, () => this.back());
    addTitle(this, 42, '¿A qué quieres jugar?', 38);

    // Continuar una partida guardada, sin tener que elegir modo (solo si hay alguna)
    this.hasRuns = loadAllRuns().some((r) => !!r);
    const again = this.hasRuns ? this.button('▶ Continuar partida', 17, () => this.resume()) : undefined;
    const layout = () => {
      back.setX(fromLeft(36));
      again?.setPosition(fromRight(24) - again.width / 2, 42);
    };
    layout();
    this.game.events.on(WIDE_RESIZED, layout);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.game.events.off(WIDE_RESIZED, layout));

    const prev = currentPlan();
    this.diff = prev.kind === 'mode' ? prev.difficulty : 'normal';
    this.records = loadRecords(undefined, this.diff);
    CARDS.forEach((def, i) => this.cards.push(this.buildCard(def, i)));

    this.buildInfo();

    addHelpBar(this, 480, 614, 'Flechas o ratón: elegir · Enter o clic: jugar · Q/E o ◀ ▶: dificultad · T: tutorial' + (this.hasRuns ? ' · C: continuar' : '') + ' · Esc: menú', {
        fontFamily: UI.FONT, fontSize: '14px', color: '#ffffff',
      }, 'Toca un cuadro para jugar · ◀ ▶: dificultad')
      .setOrigin(0.5).setAlpha(0.85);
    this.select(Math.min(lastCard, CARDS.length - 1));
    this.paintDiff();
    this.readyAt = this.time.now + INPUT_DELAY_MS;
  }

  /** Botón pequeño con el marco de siempre; al pasar por encima se pone de oro. */
  private button(label: string, size: number, onClick: () => void) {
    const text = this.add.text(0, 0, label, { fontFamily: UI.FONT, fontSize: `${size}px`, fontStyle: 'bold', color: UI.text }).setOrigin(0.5);
    const bg = this.add.graphics();
    const box = this.add.container(0, 0, [bg, text]).setDepth(5);
    const paint = (on: boolean) => {
      const [w, h] = [text.width + 32, text.height + 14];
      drawBox(bg.clear(), -w / 2, -h / 2, w, h, { selected: on });
      // Móvil: zona de toque de al menos 64 de alto
      const hitH = mobileUi() ? Math.max(h, 64) : h;
      box.setSize(w, h);
      // La zona crece con el texto: volver a llamar a setInteractive no cambia la que ya tiene
      if (box.input) (box.input.hitArea as Phaser.Geom.Rectangle).setTo(0, (h - hitH) / 2, w, hitH);
      else box.setInteractive({ hitArea: new Phaser.Geom.Rectangle(0, (h - hitH) / 2, w, hitH), hitAreaCallback: Phaser.Geom.Rectangle.Contains, useHandCursor: true });
    };
    paint(false);
    box.on('pointerover', () => paint(true));
    box.on('pointerout', () => paint(false));
    box.on('pointerdown', onClick);
    return box.setData('text', text).setData('paint', paint);
  }

  private buildCard(def: CardDef, i: number) {
    const { w, h } = CARD;
    const frame = this.add.graphics();
    const art = this.add.image(0, -h / 2 + CARD.art, this.artKey(def.id, 0)).setOrigin(0.5, 0).setScale(2);
    const name = this.add.text(0, -h / 2 + CARD.bar, def.name, { fontFamily: UI.FONT, fontSize: '21px', fontStyle: 'bold', color: UI.text }).setOrigin(0.5);
    fitTextLine(name, w - 24, mobileUi() ? 15 : 10);
    const box = this.add.container(cardX(i), cardY(i), [frame, art, name]).setSize(w, h);
    box.setInteractive({ hitArea: new Phaser.Geom.Rectangle(0, 0, w, h), hitAreaCallback: Phaser.Geom.Rectangle.Contains, useHandCursor: true });
    box.on('pointerover', () => !this.leaving && this.select(i));
    box.on('pointerdown', () => {
      if (this.leaving) return;
      this.select(i);
      this.pick(i);
    });
    return { frame, art, name, box };
  }

  private artKey(id: ModeCardId, f: number) {
    return boardTexture(this, `modo-${id}-${f}`, () => modePixels(id, f));
  }

  private buildInfo() {
    const mob = mobileUi();
    const g = this.add.graphics();
    drawBox(g, INFO_X, INFO.y, INFO.w, INFO.h);
    const split = INFO_X + 640;
    g.fillStyle(0x4a5c9c, 1).fillRect(split, INFO.y + 20, 2, INFO.h - 40);
    const text = (x: number, y: number, size: number, color: string, bold = false) =>
      this.add.text(x, y, '', { fontFamily: UI.FONT, fontSize: `${size}px`, fontStyle: bold ? 'bold' : '', color });
    const x = INFO_X + 28;
    this.info = {
      name: text(x, INFO.y + 13, 25, UI.gold, true),
      desc: text(x, INFO.y + 44, 16, UI.text),
      record: text(x, INFO.y + INFO.h - 13, 16, UI.prize, true).setOrigin(0, 1),
      next: text(split - 24, INFO.y + 20, 14, UI.textSoft).setOrigin(1, 0),
    };
    // Tutorial de práctica del modo elegido (bossTutorial.ts): sala de entrenamiento, dos combates, Arceus y nada se guarda
    this.tutBtn = this.button('', 15, () => this.tutorialSelected());

    // Dificultad (solo para los modos que se juegan con un Pokémon). Móvil: las flechas medían 14×17 px reales; zona de
    // toque de 56×68 de diseño (~34×42 reales)
    const mid = (split + INFO_X + INFO.w) / 2;
    const arrow = (ax: number, label: string, d: number) => {
      const a = this.add.text(ax, 0, label, { fontFamily: UI.FONT, fontSize: '26px', color: UI.gold })
        .setOrigin(0.5).setInteractive({ useHandCursor: true }).on('pointerdown', () => this.changeDiff(d));
      if (mob) padHit(a, 56, 68);
      return a;
    };
    const lbl = this.add.text(mid - 172, 0, 'Dificultad', { fontFamily: UI.FONT, fontSize: '18px', color: UI.textSoft }).setOrigin(0, 0.5);
    fitTextLine(lbl, 104, 12);
    this.diffText = this.add.text(mid + 66, 0, '', { fontFamily: UI.FONT, fontSize: '25px', fontStyle: 'bold', color: UI.text })
      .setOrigin(0.5).setInteractive({ useHandCursor: true }).on('pointerdown', () => this.changeDiff(1));
    this.diffDesc = this.add.text(mid, 24, '', { fontFamily: UI.FONT, fontSize: '15px', color: UI.text, align: 'center', wordWrap: { width: 360 } }).setOrigin(0.5, 0);
    this.diffRow = this.add.container(0, INFO.y + 36, [lbl, arrow(mid - 40, '◀', -1), this.diffText, arrow(mid + 172, '▶', 1), this.diffDesc]);
  }

  private recordFor(id: ModeCardId): string {
    if (id === 'daily') return dailyText(loadDaily(), dayNumber(), FLOOR_COUNT).replace(/ \(.*?\)/, '').replace('Hoy: aún sin jugar', 'Hoy: sin jugar');
    if (id === 'code') return 'No cuenta para récords';
    if (id === 'towerdef') return recordText(id, totalStars(loadTdProgress()));
    return recordText(id, this.records[id]);
  }

  private select(i: number) {
    this.selected = i;
    lastCard = i;
    const { w, h } = CARD;
    this.cards.forEach((c, k) => {
      const on = k === i;
      drawBox(c.frame.clear(), -w / 2, -h / 2, w, h, { selected: on });
      c.box.setScale(on ? 1.04 : 1).setDepth(on ? 2 : 1);
      c.name.setColor(on ? UI.gold : UI.text);
      // Los demás, a media luz
      c.art.setTexture(this.artKey(CARDS[k].id, 0)).setTint(on ? 0xffffff : 0x98a2cc);
    });
    this.time0 = this.time.now;
    this.paintInfo();
  }

  /** Panel de abajo del modo elegido: qué es, tu récord y lo que viene después. */
  private paintInfo() {
    if (!this.info) return;
    const def = CARDS[this.selected];
    const min = mobileUi() ? 15 : 11;
    const { name, desc, record, next } = this.info;
    name.setText(def.name);
    setFitLine(next, def.next, 250, min);
    desc.setFontSize(mobileUi() ? 18 : 16).setText(def.desc);
    fitTextBox(desc, 584, 40, min);
    this.paintTutorial();
    const room = this.tutBtn.visible ? 584 - this.tutBtn.width - 16 : 584;
    setFitLine(record, this.recordFor(def.id).replace('\n', ' · '), room, min);
    // La dificultad solo cuenta en los modos con Pokémon
    this.diffRow.setAlpha(this.usesDiff() ? 1 : 0.35);
  }

  /** Botón del tutorial del modo elegido: destacado si aún no lo has jugado. */
  private paintTutorial() {
    const tm = tutorialModeFor(CARDS[this.selected].id);
    const fresh = !practiced(loadTutorial(), tm);
    const touch = currentInput() === 'touch' || mobileUi();
    (this.tutBtn.getData('text') as Phaser.GameObjects.Text).setText(`Tutorial${fresh ? ' nuevo' : ''}${touch ? '' : ' (T · Y)'}`).setColor(fresh ? UI.gold : UI.text);
    (this.tutBtn.getData('paint') as (on: boolean) => void)(false);
    this.tutBtn.setPosition(INFO_X + 612 - this.tutBtn.width / 2, INFO.y + INFO.h - 13 - this.tutBtn.height / 2);
  }

  private tutorialSelected() {
    this.startTutorial(tutorialModeFor(CARDS[this.selected].id));
  }

  private startTutorial(mode: LessonMode) {
    if (this.leaving || this.time.now < this.readyAt) return;
    sfx('select');
    this.leaving = true;
    if (mode === 'towerdef') return void goTo(this, 'TowerDefense', { mapIdx: 0, level: 1, team: [], tutorial: true });
    goTo(this, 'Game', { tutorial: mode, mode: 'bossrush', starterId: TUTORIAL_STARTER, slot: 0, difficulty: 'normal' });
  }

  /**
   * La primera vez que eliges un modo con tutorial se recomienda jugarlo. «Jugar ya» lo deja apuntado (no vuelve a
   * preguntar; el botón sigue ahí). Devuelve true si ha abierto la pregunta.
   */
  private offerTutorial(mode: LessonMode, play: () => void): boolean {
    if (!shouldOfferTutorial(loadTutorial(), mode) || !this.scene.manager.keys['ItemChoice']) return false;
    this.leaving = true;
    this.scene.launch('ItemChoice', {
      title: 'PRIMERA VEZ',
      text: mode === 'towerdef'
        ? 'Aquí no luchas tú, luchan tus Pokémon desde donde los pongas. Nora te enseña a hacerlo en un par de minutos.'
        : knowsBasics(loadTutorial())
        ? 'Este modo cambia algunas cosas. Nora te las cuenta en un par de minutos y las pruebas allí mismo.'
        : 'Nora te enseña a jugar paso a paso: moverte, disparar, poderes, esquiva, parry, cofres y un jefe. No puedes perder y no se guarda nada.',
      options: ['Jugar el tutorial (recomendado)', 'Jugar ya'],
      cancel: 'Volver',
      onChoice: (k: number) => {
        this.scene.stop('ItemChoice');
        this.leaving = false;
        this.nav = new NavInput(this);
        this.readyAt = 0;
        if (k === 0) return this.startTutorial(mode);
        if (k === 1) {
          saveTutorial(markPracticed(loadTutorial(), mode));
          this.paintTutorial();
          return play();
        }
        this.readyAt = this.time.now + INPUT_DELAY_MS;
      },
    });
    return true;
  }

  private usesDiff(): boolean {
    const id = CARDS[this.selected].id;
    return id !== 'towerdef' && id !== 'daily' && id !== 'code';
  }

  private changeDiff(d: number) {
    if (this.leaving) return;
    const n = DIFFICULTIES.length;
    this.diff = DIFFICULTIES[(DIFFICULTIES.indexOf(this.diff) + d + n) % n];
    sfx('select');
    this.records = loadRecords(undefined, this.diff);
    this.paintDiff();
  }

  private paintDiff() {
    const colors: Record<Difficulty, string> = { easy: UI.good, normal: UI.text, hard: UI.bad };
    this.diffText.setText(DIFFICULTY_LABEL[this.diff]).setColor(colors[this.diff]);
    if (mobileUi()) padHit(this.diffText, 0, 68);
    this.diffDesc.setFontSize(mobileUi() ? 17 : 15).setText(DIFFICULTY_DESC[this.diff]);
    fitTextBox(this.diffDesc, 370, 54, mobileUi() ? 14 : 11);
    this.paintInfo();
  }

  private pick(i: number) {
    if (this.leaving || this.time.now < this.readyAt) return;
    const id = CARDS[i].id;
    sfx('select');
    const go = () => {
      if (id === 'towerdef') {
        // Defensa de torres: su propio menú de mapas, niveles y equipo (no usa hueco, inicial ni dificultad)
        this.leaving = true;
        return void goTo(this, 'TowerDefenseMenu', {});
      }
      if (id === 'daily' || id === 'code') return this.toSlots({ kind: id });
      if (id === 'tower' && this.askTowerStart()) return;
      this.toSlots({ kind: 'mode', mode: id, difficulty: this.diff });
    };
    if (this.offerTutorial(tutorialModeFor(id), go)) return;
    go();
  }

  private toSlots(plan: RunPlan) {
    this.leaving = true;
    goTo(this, 'Slots', { plan });
  }

  private resume() {
    if (this.leaving || !this.hasRuns || this.time.now < this.readyAt) return;
    this.toSlots({ kind: 'resume' });
  }

  /**
   * T72: puntos de control de la Torre. Si ya has vencido algún jefe, eliges desde qué descanso empiezas (los caramelos
   * se pagan al empezar la partida; el piso 1 es gratis). Devuelve false si no hay nada que elegir.
   */
  private askTowerStart(): boolean {
    const opts = towerCheckpointOptions(this.records.tower);
    if (opts.length <= 1 || !this.scene.manager.keys['ItemChoice']) return false;
    const candies = loadCandies();
    this.leaving = true;
    this.scene.launch('ItemChoice', {
      title: 'PUNTO DE CONTROL',
      text: `¿Desde qué piso empiezas la Torre?\nTienes ${candies} caramelos (se pagan al empezar)`,
      options: opts.map((o) => (o.cost > 0 ? `Piso ${o.floor} · ${o.cost} caramelos` : `Piso ${o.floor} · gratis`)),
      cancel: 'Volver',
      disabled: opts.map((o) => o.cost > candies),
      onChoice: (k: number) => {
        this.scene.stop('ItemChoice');
        const o = opts[k];
        if (!o || o.cost > candies) {
          this.leaving = false;
          this.readyAt = this.time.now + INPUT_DELAY_MS;
          this.nav = new NavInput(this);
          return;
        }
        this.leaving = false;
        this.toSlots({ kind: 'mode', mode: 'tower', difficulty: this.diff, towerStart: { floor: o.floor, cost: o.cost } });
      },
    });
    return true;
  }

  private back() {
    if (this.leaving) return;
    this.leaving = true;
    goTo(this, 'Menu');
  }

  update() {
    // El cuadro elegido, en marcha
    const now = this.cards[this.selected];
    if (now && !lowFx()) now.art.setTexture(this.artKey(CARDS[this.selected].id, Math.floor((this.time.now - this.time0) / STEP) % MODE_FRAMES));
    if (this.leaving) return;
    const s = this.nav.read();
    const pb = this.pad.read();
    const J = Phaser.Input.Keyboard.JustDown;
    if (s.back) return this.back();
    if (s.dx !== 0 || s.dy !== 0) {
      const n = CARDS.length;
      const next = (this.selected + s.dx + s.dy * CARD.cols + n) % n;
      sfx('select');
      this.select(next);
    }
    if (this.usesDiff()) {
      if (J(this.keys.Q) || pb.has('LB')) this.changeDiff(-1);
      if (J(this.keys.E) || pb.has('RB')) this.changeDiff(1);
    }
    if (J(this.keys.C) || pb.has('X')) return this.resume();
    if (J(this.keys.T) || pb.has('Y')) return this.tutorialSelected();
    if (s.ok) this.pick(this.selected);
  }
}
