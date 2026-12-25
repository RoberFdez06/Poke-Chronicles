import Phaser from 'phaser';
import { addHelpBar } from '../ui/helpBar';
import { fitTextBox, fitTextLine } from '../ui/fitText';
import { mobileUi } from '../ui/uiScale';
import { padHit, setHitRect } from '../ui/hitArea';
import { fitDesign } from '../ui/layout';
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
import { COLORS, drawBox, fadeIn, goTo, strokePixelFrame } from '../ui/theme';
import { addMenuBackdrop } from '../ui/art/landscape';
import { addModeIcon } from '../ui/art/modeIcons';
import { sfx } from '../ui/audio';
import { loadTdProgress, totalStars } from '../data/towerDefense/progress';
import { currentPlan } from './runLaunch';
import { loadTutorial, saveTutorial } from '../data/save';
import { markPracticed, practiced, shouldOfferTutorial, tutorialModeFor, TUTORIAL_STARTER, type TutorialMode } from '../data/bossTutorial';
import { currentInput } from '../ui/inputMode';
import { containerHitRect } from '../data/menuPointer';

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

const CARD = { w: 212, h: 212, gap: 14, cols: 4, top: 92 };
const cardX = (i: number) => (960 - (CARD.cols * CARD.w + (CARD.cols - 1) * CARD.gap)) / 2 + (i % CARD.cols) * (CARD.w + CARD.gap);
const cardY = (i: number) => CARD.top + Math.floor(i / CARD.cols) * (CARD.h + CARD.gap);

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
 * Pantalla de modos (lo primero al pulsar «Jugar»): tarjetas grandes con icono, descripción y récord. La Defensa de
 * torres entra directa; el resto pide después hueco y, si hace falta, Pokémon. Teclado (flechas, Enter, Q/E
 * dificultad, C continuar, Esc), ratón (pasar, clic, ◀ ▶) y mando (cruceta, A, LB/RB, X, B) por separado.
 */
export class ModeScene extends Phaser.Scene {
  private nav!: NavInput;
  private pad!: PadButtons;
  private keys!: Record<'Q' | 'E' | 'C' | 'T', Phaser.Input.Keyboard.Key>;
  private tutBtn!: Phaser.GameObjects.Text;
  private cards: { frame: Phaser.GameObjects.Graphics; box: Phaser.GameObjects.Container; record: Phaser.GameObjects.Text; desc: Phaser.GameObjects.Text; next: Phaser.GameObjects.Text }[] = [];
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
    addBackButton(this, () => this.back());
    this.add.text(480, 48, '¿A qué quieres jugar?', { fontFamily: UI.FONT, fontSize: '34px', fontStyle: 'bold', color: '#ffd34d' })
      .setOrigin(0.5).setStroke('#2b3a67', 8);

    // Continuar una partida guardada, sin tener que elegir modo (solo si hay alguna)
    this.hasRuns = loadAllRuns().some((r) => !!r);
    if (this.hasRuns) {
      const c = this.add
        .text(930, 48, '▶ Continuar partida', { fontFamily: UI.FONT, fontSize: '18px', fontStyle: 'bold', color: '#ffffff', backgroundColor: '#2b3a67' })
        .setOrigin(1, 0.5).setPadding(10, 6).setInteractive({ useHandCursor: true });
      if (mobileUi()) padHit(c, c.width + 16, 64);
      c.on('pointerover', () => c.setColor('#ffd34d'));
      c.on('pointerout', () => c.setColor('#ffffff'));
      c.on('pointerdown', () => this.resume());
    }

    // Tutorial de práctica del modo elegido (bossTutorial.ts): sala de entrenamiento, dos combates, Arceus y nada se guarda
    this.tutBtn = this.add
      .text(480, 79, '', { fontFamily: UI.FONT, fontSize: '14px', fontStyle: 'bold', color: '#ffffff', backgroundColor: '#2b3a67' })
      .setOrigin(0.5).setPadding(10, 3).setDepth(5).setInteractive({ useHandCursor: true });
    this.tutBtn.on('pointerdown', () => this.tutorialSelected());

    const prev = currentPlan();
    this.diff = prev.kind === 'mode' ? prev.difficulty : 'normal';
    this.records = loadRecords(undefined, this.diff);
    CARDS.forEach((def, i) => this.cards.push(this.buildCard(def, i)));

    // Fila de la dificultad (solo para los modos que se juegan con un Pokémon)
    // Móvil: las flechas medían 14×17 px reales; zona de toque de 56×68 de diseño (~34×42 reales)
    const mob = mobileUi();
    const arrow = (x: number, label: string, d: number) => {
      const a = this.add.text(x, 0, label, { fontFamily: UI.FONT, fontSize: '26px', color: '#ffd34d' })
        .setOrigin(0.5).setInteractive({ useHandCursor: true }).on('pointerdown', () => this.changeDiff(d));
      if (mob) padHit(a, 56, 68);
      return a;
    };
    const lbl = this.add.text(260, 0, 'Dificultad:', { fontFamily: UI.FONT, fontSize: '20px', color: '#ffffff' }).setOrigin(1, 0.5);
    this.diffText = this.add.text(360, 0, '', { fontFamily: UI.FONT, fontSize: '22px', fontStyle: 'bold', color: '#ffffff' })
      .setOrigin(0.5).setInteractive({ useHandCursor: true }).on('pointerdown', () => this.changeDiff(1));
    this.diffDesc = this.add.text(470, 0, '', { fontFamily: UI.FONT, fontSize: '14px', color: '#ffffff', wordWrap: { width: 460 } }).setOrigin(0, 0.5);
    this.diffRow = this.add.container(0, 562, [lbl, arrow(285, '◀', -1), this.diffText, arrow(440, '▶', 1), this.diffDesc]);

    addHelpBar(this, 480, 604, 'Flechas o ratón: elegir · Enter o clic: jugar · Q/E o ◀ ▶: dificultad · T: tutorial' + (this.hasRuns ? ' · C: continuar' : '') + ' · Esc: menú', {
        fontFamily: UI.FONT, fontSize: '14px', color: '#ffffff',
      }, 'Toca una tarjeta para jugar · ◀ ▶: dificultad')
      .setOrigin(0.5).setAlpha(0.85);
    this.select(Math.min(lastCard, CARDS.length - 1));
    this.paintDiff();
    this.readyAt = this.time.now + INPUT_DELAY_MS;
  }

  private buildCard(def: CardDef, i: number) {
    const { w, h } = CARD;
    const bg = drawBox(this.add.graphics(), 0, 0, w, h, { radius: 16, fill: COLORS.panel });
    const frame = this.add.graphics();
    const icon = addModeIcon(this, def.id, w / 2, 40).setScale(0.8); // más pequeño y bajado: no toca el borde de la tarjeta
    icon.setPosition(w / 2 - 28 * 0.8, 40 - 28 * 0.8);
    const name = this.add.text(w / 2, 74, def.name, { fontFamily: UI.FONT, fontSize: '20px', fontStyle: 'bold', color: '#2b3a67', align: 'center' }).setOrigin(0.5);
    // Móvil: la letra crece (main.ts) y antes el nombre saltaba de línea y la descripción pisaba el récord. Cada
    // texto se encaja en su hueco: nombre en una línea, descripción hasta el récord y récord en una línea.
    const minPx = mobileUi() ? 15 : 10;
    fitTextLine(name, w - 16, minPx);
    const desc = this.add.text(w / 2, 92, def.desc, { fontFamily: UI.FONT, fontSize: '12px', color: '#4a5578', align: 'center', wordWrap: { width: w - 20 } }).setOrigin(0.5, 0);
    const record = this.add.text(w / 2, h - 38, '', { fontFamily: UI.FONT, fontSize: '13px', fontStyle: 'bold', color: '#b8860b', align: 'center' }).setOrigin(0.5);
    const next = this.add.text(w / 2, h - 18, def.next, { fontFamily: UI.FONT, fontSize: '12px', color: '#7a849e' }).setOrigin(0.5);
    fitTextLine(next, w - 16, minPx);
    // El borde mide 8 px: «Luego: …» se queda siempre 2 por encima, también con la letra de móvil
    next.setY(Math.min(h - 18, h - 10 - next.displayHeight / 2));
    // Hueco de la descripción: de y = 92 hasta encima del récord (centrado en h − 38), con 4 px de aire
    fitTextBox(desc, w - 20, h - 38 - record.height / 2 - 4 - 92, minPx);
    const box = this.add.container(cardX(i), cardY(i), [bg, frame, icon, name, desc, record, next]).setSize(w, h);
    // La tarjeta se dibuja desde su esquina (0..w) y Phaser centra la zona de un contenedor: hay que correrla medio
    // tamaño (antes el ratón en la mitad derecha o de abajo seleccionaba la tarjeta vecina)
    const hit = containerHitRect(w, h, 'corner');
    box.setInteractive(new Phaser.Geom.Rectangle(hit.x, hit.y, hit.w, hit.h), Phaser.Geom.Rectangle.Contains);
    box.input!.cursor = 'pointer';
    box.on('pointerover', () => !this.leaving && this.select(i));
    box.on('pointerdown', () => {
      if (this.leaving) return;
      this.select(i);
      this.pick(i);
    });
    return { frame, box, record, desc, next };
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
    this.cards.forEach((c, k) => {
      const on = k === i;
      c.frame.clear();
      if (on) strokePixelFrame(c.frame, -6, -6, CARD.w + 12, CARD.h + 12, UI.GOLD);
      c.box.setScale(on ? 1.04 : 1).setDepth(on ? 2 : 1);
      // Al crecer desde la esquina se descoloca: se corrige para que crezca desde el centro
      c.box.setPosition(cardX(k) - (on ? CARD.w * 0.02 : 0), cardY(k) - (on ? CARD.h * 0.02 : 0));
    });
    // La dificultad solo cuenta en los modos con Pokémon
    this.diffRow?.setAlpha(this.usesDiff() ? 1 : 0.35);
    this.paintTutorial();
  }

  /** Botón del tutorial del modo elegido: destacado si aún no lo has jugado; oculto en la Defensa de torres. */
  private paintTutorial() {
    if (!this.tutBtn) return;
    const tm = tutorialModeFor(CARDS[this.selected].id);
    this.tutBtn.setVisible(!!tm);
    if (!tm) return;
    const fresh = !practiced(loadTutorial(), tm);
    const touch = currentInput() === 'touch' || mobileUi();
    const base = `Tutorial de ${tm === 'normal' ? 'Normal' : CARDS.find((c) => c.id === tm)?.name ?? ''}`;
    this.tutBtn.setText(`${fresh ? 'Nuevo · ' : ''}${base}${touch ? '' : ' (T · Y)'}`).setColor(fresh ? '#ffd34d' : '#ffffff');
    // Móvil: medía 17 px reales de alto; la zona crece sobre todo hacia arriba (debajo empiezan las tarjetas, en y 92)
    if (mobileUi()) setHitRect(this.tutBtn, -8, this.tutBtn.height / 2 - 48, this.tutBtn.width + 16, 62);
  }

  private tutorialSelected() {
    const tm = tutorialModeFor(CARDS[this.selected].id);
    if (tm) this.startTutorial(tm);
  }

  private startTutorial(mode: TutorialMode) {
    if (this.leaving || this.time.now < this.readyAt) return;
    sfx('select');
    this.leaving = true;
    goTo(this, 'Game', { tutorial: mode, mode: 'bossrush', starterId: TUTORIAL_STARTER, slot: 0, difficulty: 'normal' });
  }

  /**
   * La primera vez que eliges un modo con tutorial se recomienda jugarlo. «Jugar ya» lo deja apuntado (no vuelve a
   * preguntar; el botón sigue ahí). Devuelve true si ha abierto la pregunta.
   */
  private offerTutorial(mode: TutorialMode, play: () => void): boolean {
    if (!shouldOfferTutorial(loadTutorial(), mode) || !this.scene.manager.keys['ItemChoice']) return false;
    this.leaving = true;
    this.scene.launch('ItemChoice', {
      title: 'PRIMERA VEZ',
      text: 'Hay un tutorial de práctica: una sala sin enemigos para probar los controles, dos combates contra enemigos normales (parry y esquiva) y, al final, un jefe. No puedes caer y no guarda nada.',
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
    const colors: Record<Difficulty, string> = { easy: '#8fe39a', normal: '#ffffff', hard: '#ff8a7a' };
    this.diffText.setText(DIFFICULTY_LABEL[this.diff]).setColor(colors[this.diff]);
    if (mobileUi()) padHit(this.diffText, 0, 68);
    this.diffDesc.setText(DIFFICULTY_DESC[this.diff]);
    // En una línea: si no cabe se encoge (no salta de línea ni pisa «Luego: …»)
    this.cards.forEach((c, k) => {
      c.record.setScale(1).setText(this.recordFor(CARDS[k].id));
      if (c.record.width > CARD.w - 16) c.record.setScale((CARD.w - 16) / c.record.width);
      // Encima de «Luego: …» y la descripción, encima del récord (con la letra de móvil se pisaban)
      const nextTop = c.next.y - c.next.displayHeight / 2;
      c.record.setY(Math.min(CARD.h - 38, nextTop - 1 - c.record.displayHeight / 2));
      const recTop = c.record.y - c.record.displayHeight / 2;
      if (c.desc.y + c.desc.displayHeight > recTop - 3) fitTextBox(c.desc, CARD.w - 20, recTop - 3 - c.desc.y, mobileUi() ? 14 : 9);
    });
  }

  private pick(i: number) {
    if (this.leaving || this.time.now < this.readyAt) return;
    const id = CARDS[i].id;
    sfx('select');
    if (id === 'towerdef') {
      // Defensa de torres: su propio menú de mapas, niveles y equipo (no usa hueco, inicial ni dificultad)
      this.leaving = true;
      goTo(this, 'TowerDefenseMenu', {});
      return;
    }
    if (id === 'daily') return this.toSlots({ kind: 'daily' });
    if (id === 'code') return this.toSlots({ kind: 'code' });
    const go = () => {
      if (id === 'tower' && this.askTowerStart()) return;
      this.toSlots({ kind: 'mode', mode: id, difficulty: this.diff });
    };
    const tm = tutorialModeFor(id);
    if (tm && this.offerTutorial(tm, go)) return;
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
