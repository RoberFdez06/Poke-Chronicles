import Phaser from 'phaser';
import { openTouchEdit } from './TouchEditScene';
import { shrinkTo } from '../data/columns';
import { enterFullscreen, exitFullscreen, HOME_SCREEN_TIP, needsHomeScreen, setAutoFullscreenPref } from '../ui/screenFit';
import { addHelpBar } from '../ui/helpBar';
import { fitDesign, COVER_H, COVER_W, DCX, DCY } from '../ui/layout';
import { openControls } from './ControlsScene';
import { loadFx, resetProgress, saveFx } from '../data/save';
import { TEXTS_LABEL, nextTexts } from '../data/fxSettings';
import { stepVolume } from '../data/sounds';
import { getAudioSettings, setAudioSettings, sfx } from '../ui/audio';
import { addPanel, MenuList, NavInput } from '../ui/nav';
import { addBackButton } from '../ui/cards';
import { ARROW, drawBox, fadeIn, FONT, goTo, HEX } from '../ui/theme';
import { addMenuBackdrop } from '../ui/art/landscape';
import { accountInfo } from '../net/cloud';
import { assist, DAMAGE_STEPS, saveAssist, SHAKE_STEPS, SPEED_STEPS, stepOf } from '../data/assist';
import { adminAllowed } from '../data/admin';
import { openAdmin } from './AdminScene';
import { currentRunAdminRows, generalAdminRows } from '../ui/adminPanel';
import { touchOnlyDevice } from '../data/controls';
import { AUTO_MODE_LABEL, loadAutoMode, saveAutoMode, stepAutoMode, withMode } from '../data/autoMode';
import { loadMobileView, MOBILE_VIEW_CHANGED, saveMobileView, stepPct } from '../data/mobileView';

export interface SettingsData {
  /**
   * Abierta encima de la pausa: al cerrar se vuelve a ella (y no al menú). `onReset` se llama tras borrar el
   * progreso, para salir de la partida sin guardarla.
   */
  overlay?: boolean;
  /** Página de ayudas y accesibilidad (se abre desde su fila). */
  assist?: boolean;
  onClose?: () => void;
  onReset?: () => void;
}

type AssistRow = 'aDamage' | 'aSpeed' | 'aAim' | 'aShake';
type Row = AssistRow | 'assist' | 'music' | 'sfx' | 'fullscreen' | 'effects' | 'fps' | 'texts' | 'guide' | 'roomZoom' | 'uiSize' | 'autoMode' | 'buttons' | 'controls' | 'account' | 'credits' | 'reset' | 'admin' | 'back';
const ROWS: Row[] = ['music', 'sfx', 'fullscreen', 'effects', 'texts', 'guide', 'assist', 'fps', 'controls', 'account', 'credits', 'reset', 'back'];
/** Página de ayudas. En el móvil el apuntado automático ya está en «Modo automático». */
const ROWS_ASSIST: Row[] = ['aDamage', 'aSpeed', 'aAim', 'aShake', 'back'];
const ROW_ASSIST = { w: 560, h: 52, gap: 14, top: 170 };
/** Solo en el móvil: van detrás de las flechas guía. Los FPS, en cambio, son solo del ordenador. */
const ROWS_MOBILE: Row[] = [...ROWS.slice(0, 6), 'roomZoom', 'uiSize', 'buttons', 'autoMode', ...ROWS.slice(6).filter((r) => r !== 'fps')];
/** En dos columnas: en una sola ya no cabían con un tamaño cómodo (y en el móvil no se podían tocar bien). */
const ROW = { w: 430, h: 44, gap: 7, top: 132, cols: 2 };
const ROW_MOBILE = { w: 430, h: 50, gap: 4, top: 128, cols: 2 };
/** Qué hace la opción elegida, en una línea debajo de las filas. */
const HINT: Partial<Record<Row, string>> = {
  assist: 'Menos daño, juego más lento, apuntado automático y menos sacudidas.',
  aDamage: 'Cuánto daño te hacen los enemigos. No cambia los premios.',
  aSpeed: 'Todo va más despacio, tú y los enemigos, para tener más tiempo de reaccionar.',
  aAim: 'Si no apuntas con nada, tu Pokémon dispara al enemigo más cercano.',
  aShake: 'Sacudidas de la cámara y destellos de pantalla.',
  effects: 'Bajos: menos partículas, destellos y sacudidas. Va más suave en ordenadores flojos.',
  texts: 'Cuántos números y rótulos salen durante la pelea.',
  guide: 'Flechas en el borde que señalan al jefe y a la trampilla.',
  fps: 'Fotogramas por segundo, en una esquina de la partida.',
  roomZoom: 'Cuánto se acerca la cámara. A 100 % se ve más sala y todo más pequeño.',
  uiSize: 'Tamaño de la letra de los datos de la partida.',
  buttons: 'Mueve cada botón de la partida a donde te venga bien y cambia su tamaño.',
  autoMode: 'Completo: se mueve, dispara, lanza poderes, esquiva y bebe pociones solo.',
  reset: 'Borra Pokémon, tickets, monedas y récords. Pide confirmación dos veces.',
};
type RowGeo = { w: number; h: number; gap: number; top: number; cols?: number };
/** Centro de la fila `i` de `n` (en una o dos columnas, de arriba abajo y luego a la derecha). */
function rowPos(geo: RowGeo, i: number, n: number): { x: number; y: number } {
  const cols = geo.cols ?? 1;
  const per = Math.ceil(n / cols);
  const col = Math.floor(i / per);
  const x = cols === 1 ? 480 : 480 + (col - (cols - 1) / 2) * (geo.w + 20);
  return { x, y: geo.top + (i % per) * (geo.h + geo.gap) };
}

/** Créditos (T31): de dónde salen los datos, los sprites y la fuente. */
const CREDITS: [string, string][] = [
  ['Datos de Pokémon', 'PokeAPI (pokeapi.co): nombres, tipos, estadísticas, movimientos, sprites y gritos'],
  ['Sprites animados', 'PMDCollab SpriteCollab (sprites.pmdcollab.org), licencia CC BY-NC 4.0'],
  ['Fuente', 'Pixelify Sans, de Stefie Justprince, licencia SIL Open Font License (OFL)'],
  ['Pokémon', 'Pokémon es de Nintendo, Game Freak y The Pokémon Company. Fan game gratuito, sin ánimo de lucro'],
];

/** Ajustes: volumen de música y efectos, pantalla completa, controles y borrar progreso. Teclado, ratón y mando. */
export class SettingsScene extends Phaser.Scene {
  private args: SettingsData = {};
  private nav!: NavInput;
  private selected = 0;
  private hint!: Phaser.GameObjects.Text;
  /** Al volver de las ayudas, la fila elegida sigue siendo la suya. */
  private fromAssist = false;
  private rows: { bg: Phaser.GameObjects.Graphics; text: Phaser.GameObjects.Text; arrow: Phaser.GameObjects.Text; x: number; y: number }[] = [];
  /** Diálogo de confirmación o panel de controles abierto encima. */
  private dialog?: { layer: Phaser.GameObjects.Container; list?: MenuList };
  private closing = false;
  private list: Row[] = ROWS;
  private geo: RowGeo = ROW;

  constructor() {
    super('Settings');
  }

  init(data?: SettingsData) {
    this.args = data ?? {};
    // Phaser guarda los datos del último arranque y los reutiliza si el siguiente no trae: sin esto, abrir Ajustes
    // desde el menú después de abrirlos desde la pausa creía estar encima de la pausa (y Esc "reanudaba" una vieja)
    this.sys.settings.data = {};
  }

  create() {
    this.rows = [];
    this.dialog = undefined;
    this.closing = false;
    this.selected = 0;
    const base = touchOnlyDevice() ? ROWS_MOBILE : ROWS;
    if (this.args.assist) {
      this.list = touchOnlyDevice() ? ROWS_ASSIST.filter((r) => r !== 'aAim') : ROWS_ASSIST;
      this.geo = ROW_ASSIST;
    } else {
      this.list = adminAllowed() ? [...base.slice(0, -1), 'admin', 'back'] : base;
      this.geo = base === ROWS_MOBILE ? ROW_MOBILE : ROW;
      if (this.fromAssist) this.selected = this.list.indexOf('assist');
      this.fromAssist = false;
    }
    this.nav = new NavInput(this);
    fitDesign(this);
    if (this.args.overlay) {
      // Encima de la pausa: tapa lo de debajo y sus clics
      this.add.rectangle(DCX, DCY, COVER_W + 4, COVER_H + 4, 0x0d1425, 0.92).setInteractive();
    } else {
      fadeIn(this);
      addMenuBackdrop(this);
    }

    this.add
      .text(480, 70, this.args.assist ? 'Ayudas' : 'Ajustes', { fontFamily: FONT, fontSize: '48px', fontStyle: 'bold', color: HEX.gold })
      .setOrigin(0.5)
      .setStroke('#2b3a67', 10);
    addBackButton(this, () => this.close());

    const geo = this.geo;
    this.list.forEach((row, i) => {
      const { x, y } = rowPos(geo, i, this.list.length);
      const bg = this.add.graphics();
      const text = this.add.text(x, y, '', { fontFamily: FONT, fontSize: '20px', fontStyle: 'bold', color: HEX.text }).setOrigin(0.5);
      const arrow = this.add.text(x - geo.w / 2 + 16, y, ARROW, { fontFamily: FONT, fontSize: '20px', color: HEX.text }).setOrigin(0, 0.5);
      // Ratón: clic en la fila la usa; en las de volumen, la mitad izquierda baja y la derecha sube
      const zone = this.add.zone(x, y, geo.w, geo.h).setInteractive({ useHandCursor: true });
      zone.on('pointerover', () => !this.dialog && this.select(i));
      zone.on('pointerdown', (p: Phaser.Input.Pointer) => {
        if (this.dialog) return;
        this.select(i);
        const d = p.worldX < x ? -1 : 1;
        if (row === 'music' || row === 'sfx') this.adjust(row, d);
        else if (row === 'roomZoom' || row === 'uiSize') this.stepView(row, d);
        else if (row === 'autoMode') this.stepAuto(d);
        else if (this.isAssist(row)) this.stepAssist(row, d);
        else this.activate();
      });
      this.rows.push({ bg, text, arrow, x, y });
    });

    this.hint = this.add.text(480, 562, '', { fontFamily: FONT, fontSize: '17px', color: '#ffffff', align: 'center', wordWrap: { width: 860 } })
      .setOrigin(0.5).setStroke('#101828', 5);
    addHelpBar(this, 480, 604, '↑/↓: elegir · ←/→ o clic en ◀ ▶: cambiar valor · Enter o clic: usar · Esc: volver', {
        fontFamily: FONT,
        fontSize: '14px',
        color: '#ffffff',
      })
      .setOrigin(0.5)
      .setAlpha(0.7);
    this.refresh();
  }

  private label(row: Row): string {
    const a = getAudioSettings();
    const pct = (v: number) => `${Math.round(v * 100)} %`;
    switch (row) {
      case 'music':
        return `Música   ◀ ${pct(a.music)} ▶`;
      case 'sfx':
        return `Efectos   ◀ ${pct(a.sfx)} ▶`;
      case 'fullscreen':
        return needsHomeScreen() ? 'Pantalla completa: cómo ponerla' : `Pantalla completa: ${this.scale.isFullscreen ? 'Sí' : 'No'}`;
      case 'assist':
        return 'Ayudas y accesibilidad';
      case 'aDamage':
        return `Daño que recibes   ◀ ${pct(assist().damage)} ▶`;
      case 'aSpeed':
        return `Velocidad del juego   ◀ ${pct(assist().speed)} ▶`;
      case 'aAim':
        return `Apuntado automático   ◀ ${assist().aim ? 'Sí' : 'No'} ▶`;
      case 'aShake':
        return `Sacudidas y destellos   ◀ ${assist().shake === 0 ? 'Ninguno' : assist().shake < 1 ? 'Suaves' : 'Normales'} ▶`;
      case 'effects':
        return `Efectos visuales: ${loadFx().low ? 'Bajos' : 'Altos'}`;
      case 'fps':
        return `Mostrar FPS: ${loadFx().showFps ? 'Sí' : 'No'}`;
      case 'guide':
        return `Flechas guía: ${loadFx().guideArrows ? 'Sí' : 'No'}`;
      case 'texts':
        return `Textos en pantalla   ◀ ${TEXTS_LABEL[loadFx().texts]} ▶`;
      case 'roomZoom':
        return `Zoom de la sala   ◀ ${loadMobileView().roomZoom} % ▶`;
      case 'uiSize':
        return `Tamaño de la interfaz   ◀ ${loadMobileView().uiSize} % ▶`;
      case 'buttons':
        return 'Colocar los botones';
      case 'autoMode':
        return `Modo automático   ◀ ${AUTO_MODE_LABEL[loadAutoMode().mode]} ▶`;
      case 'account': {
        const a = accountInfo();
        if (this.args.overlay) return 'Cuenta (desde el menú)';
        return a.mode === 'cloud' ? `Cuenta: ${a.name || a.email || 'conectado'}` : a.mode === 'local' ? 'Cuenta: modo local' : 'Cuenta: invitado';
      }
      case 'credits':
        return this.args.overlay ? 'Créditos' : 'Créditos y legal';
      case 'admin':
        return 'Panel admin (F9 en partida)';
      case 'controls':
        return this.args.overlay ? 'Mostrar controles' : 'Controles y teclas';
      case 'reset':
        return 'Borrar progreso';
      case 'back':
        return 'Volver';
    }
  }

  private refresh() {
    this.rows.forEach((r, i) => {
      const sel = i === this.selected;
      r.bg.clear();
      drawBox(r.bg, r.x - this.geo.w / 2, r.y - this.geo.h / 2, this.geo.w, this.geo.h, {
        selected: sel,
        border: this.list[i] === 'reset' ? 0xc0392b : undefined,
      });
      r.text.setText(this.label(this.list[i])).setColor(this.list[i] === 'reset' ? HEX.bad : HEX.text);
      // En móvil las letras crecen: el texto no pisa la flecha de la izquierda ni se sale de la fila
      r.text.setScale(1).setScale(shrinkTo(r.text.width, this.geo.w - 84));
      r.arrow.setVisible(sel);
    });
    const row = this.list[this.selected];
    // Con la partida en pausa, estos cambios se ven al cargar el siguiente piso
    const later = this.args.overlay && (row === 'effects' || row === 'fps');
    this.hint.setText(`${row === 'fullscreen' && needsHomeScreen() ? HOME_SCREEN_TIP : (HINT[row] ?? '')}${later ? ' Se aplica en el siguiente piso.' : ''}`);
  }

  private select(i: number) {
    this.selected = (i + this.list.length) % this.list.length;
    this.refresh();
  }

  /** Efectos visuales altos/bajos y contador de FPS (T41): se aplican al empezar el siguiente piso o partida. */
  private toggleFx(row: 'effects' | 'fps' | 'texts' | 'guide', d = 1) {
    const fx = loadFx();
    if (row === 'texts') fx.texts = nextTexts(fx.texts, d);
    else if (row === 'effects') fx.low = !fx.low;
    else if (row === 'guide') fx.guideArrows = !fx.guideArrows;
    else fx.showFps = !fx.showFps;
    saveFx(fx);
    this.refresh();
  }

  /** Zoom de la sala y tamaño de la interfaz (solo móvil): se guardan y la partida en curso (si la hay) los aplica ya. */
  private stepView(row: 'roomZoom' | 'uiSize', d: number) {
    const v = loadMobileView();
    v[row] = stepPct(v[row], d);
    saveMobileView(v);
    this.game.events.emit(MOBILE_VIEW_CHANGED, v);
    sfx('select');
    this.refresh();
  }

  /** Modo automático (solo móvil): Desactivado / Solo disparo / Completo. Se aplica en el acto. */
  private stepAuto(d: number) {
    const a = loadAutoMode();
    saveAutoMode(withMode(a, stepAutoMode(a.mode, d)));
    sfx('select');
    this.refresh();
  }

  private isAssist(row: Row): row is AssistRow {
    return row === 'aDamage' || row === 'aSpeed' || row === 'aAim' || row === 'aShake';
  }

  /** Ayudas: se guardan y se notan en el acto. */
  private stepAssist(row: AssistRow, d: number) {
    const a = { ...assist() };
    if (row === 'aDamage') a.damage = stepOf(DAMAGE_STEPS, a.damage, d);
    else if (row === 'aSpeed') a.speed = stepOf(SPEED_STEPS, a.speed, d);
    else if (row === 'aShake') a.shake = stepOf(SHAKE_STEPS, a.shake, d);
    else a.aim = !a.aim;
    saveAssist(a);
    sfx('select');
    this.refresh();
  }

  private adjust(row: 'music' | 'sfx', d: number) {
    const a = getAudioSettings();
    a[row] = stepVolume(a[row], d);
    setAudioSettings(a);
    sfx('select'); // para oír cómo queda
    this.refresh();
  }

  private activate() {
    const row = this.list[this.selected];
    sfx('select');
    if (row === 'music' || row === 'sfx') this.adjust(row, 1);
    else if (row === 'roomZoom' || row === 'uiSize') this.stepView(row, 1);
    else if (row === 'autoMode') this.stepAuto(1);
    else if (this.isAssist(row)) this.stepAssist(row, 1);
    else if (row === 'assist') this.scene.restart({ ...this.args, assist: true });
    else if (row === 'effects' || row === 'fps' || row === 'texts' || row === 'guide') this.toggleFx(row);
    else if (row === 'fullscreen' && needsHomeScreen()) this.refresh();
    else if (row === 'fullscreen') {
      // El navegador solo lo permite tras un gesto (Enter, A o clic lo son)
      // Si el jugador la quita a mano se guarda y no se vuelve a forzar en móvil; si la pone, vuelve a ser automática
      const wasFs = this.scale.isFullscreen;
      setAutoFullscreenPref(!wasFs);
      try {
        if (wasFs) exitFullscreen();
        else enterFullscreen();
      } catch {
        // no disponible
      }
      this.time.delayedCall(150, () => this.refresh());
    } else if (row === 'buttons') openTouchEdit(this);
    else if (row === 'controls') {
      // Desde el menú se pueden cambiar las teclas (T44); encima de la pausa solo se enseñan
      if (this.args.overlay) this.showControls();
      else {
        this.closing = true;
        goTo(this, 'Keys');
      }
    }
    else if (row === 'account') {
      // Entrar o salir recarga la página: a mitad de partida se perdería, así que solo desde el menú
      if (!this.args.overlay) {
        this.closing = true;
        goTo(this, 'Account');
      }
    }
    else if (row === 'credits') {
      if (this.args.overlay) this.showCredits();
      else {
        this.closing = true;
        goTo(this, 'Legal', { from: 'Settings' });
      }
    }
    else if (row === 'reset') this.confirmReset();
    else if (row === 'admin') openAdmin(this, () => [...generalAdminRows(), ...currentRunAdminRows()]);
    else this.close();
  }

  private close() {
    if (this.closing) return;
    if (this.dialog) return this.closeDialog();
    if (this.args.assist) {
      this.fromAssist = true;
      return void this.scene.restart({ ...this.args, assist: false });
    }
    this.closing = true;
    if (this.args.overlay) {
      this.args.onClose?.();
      this.scene.stop();
    } else goTo(this, 'Menu');
  }

  private closeDialog() {
    this.dialog?.layer.destroy();
    this.dialog?.list?.destroy();
    this.dialog = undefined;
  }

  private showCredits() {
    const layer = addPanel(this, 480, 330, 760, 420, 50);
    layer.add(this.add.text(480, 160, 'Créditos', { fontFamily: FONT, fontSize: '32px', fontStyle: 'bold', color: HEX.text }).setOrigin(0.5));
    CREDITS.forEach(([what, who], k) => {
      const y = 205 + k * 70;
      layer.add(this.add.text(130, y, what, { fontFamily: FONT, fontSize: '20px', fontStyle: 'bold', color: HEX.text }));
      layer.add(this.add.text(130, y + 26, who, { fontFamily: FONT, fontSize: '15px', color: HEX.textSoft, wordWrap: { width: 700 } }));
    });
    layer.add(this.add.text(480, 510, 'Esc, Enter, B, A o clic para cerrar', { fontFamily: FONT, fontSize: '15px', color: HEX.textSoft }).setOrigin(0.5));
    (layer.list[0] as Phaser.GameObjects.Rectangle).on('pointerdown', () => this.closeDialog());
    this.dialog = { layer };
  }

  private showControls() {
    // T35: pantalla de Controles por secciones (Teclado, Ratón, Mando y Táctil)
    openControls(this);
  }

  /** Doble confirmación: no se puede deshacer. */
  private confirmReset(step = 1) {
    this.closeDialog();
    const layer = addPanel(this, 480, 320, 600, 300, 50);
    const text =
      step === 1
        ? 'Se borrarán tus Pokémon, tickets,\nrécords y partidas guardadas.'
        : '¿Seguro del todo?\nNo se puede deshacer.';
    layer.add(
      this.add.text(480, 238, text, { fontFamily: FONT, fontSize: '22px', fontStyle: 'bold', color: HEX.bad, align: 'center' }).setOrigin(0.5),
    );
    const options = step === 1 ? ['No, volver', 'Sí, borrar'] : ['No, volver', 'Sí, borrarlo todo'];
    const list = new MenuList(
      this,
      480,
      320,
      options,
      (k) => {
        if (k === 0) return this.closeDialog();
        if (step === 1) return this.confirmReset(2);
        this.doReset();
      },
      { w: 320, h: 50, gap: 14, depth: 51 },
    );
    this.dialog = { layer, list };
  }

  private doReset() {
    resetProgress();
    this.closeDialog();
    this.closing = true;
    if (this.args.overlay) {
      this.args.onReset?.();
      this.scene.stop();
    } else goTo(this, 'Menu');
  }

  update() {
    if (this.closing) return;
    const s = this.nav.read();
    const d = this.dialog;
    if (d) {
      if (s.back) return this.closeDialog();
      if (!d.list) {
        if (s.ok) this.closeDialog();
        return;
      }
      if (s.dy || s.dx) d.list.move(s.dy || s.dx);
      if (s.ok) d.list.activate();
      return;
    }
    if (s.back) return this.close();
    if (s.dy) this.select(this.selected + Math.sign(s.dy));
    const row = this.list[this.selected];
    if (s.dx && (row === 'music' || row === 'sfx')) this.adjust(row, Math.sign(s.dx));
    if (s.dx && (row === 'effects' || row === 'fps' || row === 'guide')) this.toggleFx(row);
    if (s.dx && row === 'texts') this.toggleFx(row, Math.sign(s.dx));
    if (s.dx && (row === 'roomZoom' || row === 'uiSize')) this.stepView(row, Math.sign(s.dx));
    if (s.dx && row === 'autoMode') this.stepAuto(Math.sign(s.dx));
    if (s.dx && this.isAssist(row)) this.stepAssist(row, Math.sign(s.dx));
    if (s.ok) this.activate();
  }
}
