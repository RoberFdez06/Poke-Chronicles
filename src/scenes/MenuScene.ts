import { clearCheatRun } from '../data/admin';
import Phaser from 'phaser';
import { fitTextLine } from '../ui/fitText';
import { addHelpBar } from '../ui/helpBar';
import { BAND, fitDesign, COVER_W, DCX } from '../ui/layout';
import { fetchPokemonCard } from '../data/pokeapi';
import { loadRecords, loadUnlocked } from '../data/save';
import { RUN_MODES, MODE_LABEL } from '../data/modes';
import { loadTdProgress } from '../data/towerDefense/progress';
import { openControls } from './ControlsScene';
import { accountInfo } from '../net/cloud';
import { FONT, drawBox, fadeIn, goTo } from '../ui/theme';
import { addLandscape, nextLandscape, WALK_Y, type Landscape } from '../ui/art/landscape';
import { addShadow, standOnFeet } from '../ui/art/shadow';
import { addPixelText, drawPixelArrow } from '../ui/art/pixel';
import { NavInput } from '../ui/nav';

/** Récord de cada modo en una línea: "Normal 2 · Oleadas 7 · …". */
const recordsLine = () => {
  const r = loadRecords();
  const td = Object.values(loadTdProgress().maps).reduce((a, m) => Math.max(a, m.endless), 0);
  const parts = RUN_MODES.map((m) => `${MODE_LABEL[m]} ${r[m]}`);
  if (td > 0) parts.push(`Torres ${td}`);
  return parts.join(' · ');
};

/** Menú en un único cuadro, como en la GBA: filas de texto y la flecha ▶ en la elegida. */
const MENU = { x: 480, top: 200, w: 340, row: 42, pad: 18 };
const TEXT = '#303848';
const TEXT_SHADOW = '#c8c8c0';


interface MenuItem {
  label: string;
  action: () => void;
}

interface Walker {
  img: Phaser.GameObjects.Image;
  shadow: Phaser.GameObjects.Image;
  vx: number;
  phase: number;
}

/** Menú principal con fondo pixel art animado al estilo de la GBA. */
export class MenuScene extends Phaser.Scene {
  private items: MenuItem[] = [];
  private rows: Phaser.GameObjects.Text[] = [];
  private arrow!: Phaser.GameObjects.Graphics;
  /** Teclado y mando como en el resto de menús (ui/nav.ts): cada uno funciona solo. */
  private nav?: NavInput;
  private selected = 0;
  private overlay?: Phaser.GameObjects.Container;
  private toast!: Phaser.GameObjects.Container;
  private toastText!: Phaser.GameObjects.Text;
  private toastTimer?: Phaser.Time.TimerEvent;
  private alive = true;
  private land!: Landscape;
  private walkers: Walker[] = [];

  constructor() {
    super('Menu');
  }

  create() {
    // Modo admin: al volver al menú la siguiente partida vuelve a contar
    clearCheatRun();
    this.items = [
      { label: 'Jugar', action: () => goTo(this, 'Mode') },
      { label: 'Gacha', action: () => this.openGacha() },
      { label: 'Pokédex', action: () => goTo(this, 'Pokedex') },
      { label: 'Mejoras', action: () => goTo(this, 'Upgrades') },
      { label: 'Huerto', action: () => goTo(this, 'Garden') },
      { label: 'Controles', action: () => openControls(this) },
      { label: 'Ajustes', action: () => goTo(this, 'Settings') },
      { label: 'Créditos y legal', action: () => goTo(this, 'Legal', { from: 'Menu' }) },
    ];
    this.rows = [];
    this.walkers = [];
    this.selected = 0;
    this.overlay = undefined;
    this.toastTimer = undefined;
    this.alive = true;
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => (this.alive = false));
    fadeIn(this);
    fitDesign(this);

    // Fondo: un ambiente distinto cada vez que vuelves al menú
    this.land = addLandscape(this, nextLandscape(this));

    // Título con píxeles gordos y un leve balanceo
    const title = addPixelText(this, 480, 92, 'Poké Chronicles', {
      size: 22, scale: 3, color: '#f8d030', stroke: '#283068', strokeWidth: 3, shadow: '#101828',
    });
    this.tweens.add({ targets: title, y: 100, duration: 1400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    const sub = this.add.graphics();
    drawBox(sub, 480 - 170, 146, 340, 40, { radius: 4 });
    this.add.text(480, 166, 'Un roguelike de Pokémon', this.rowStyle(18)).setOrigin(0.5).setShadow(2, 2, TEXT_SHADOW, 0);

    this.buildMenu();
    this.addAccountBadge();

    // Franja de abajo: progreso y ayuda
    this.add.rectangle(DCX, 620, COVER_W + 4, 40, 0x101828, 0.85).setDepth(20);
    // Récords altos (99999 en todos los modos): la línea baja de letra en vez de salirse por los lados
    fitTextLine(
      this.add
        .text(480, 610, `Pokémon desbloqueados: ${loadUnlocked().length}   ·   Récords: ${recordsLine()}`, {
          fontFamily: FONT, fontSize: '14px', color: '#f8f8f8',
        })
        .setOrigin(0.5).setDepth(21),
      940,
      9,
    );
    addHelpBar(this, 480, 628, 'Flechas o W S, o ratón para moverte · Enter, Espacio o clic para elegir', { fontSize: 12, color: '#a8b0c8' }, 'Toca una opción para elegirla')
      .setDepth(21);

    // Aviso corto (por ejemplo, si el gacha no está)
    const tg = this.add.graphics();
    drawBox(tg, 480 - 200, 0, 400, 44, { radius: 4 });
    this.toastText = this.add.text(480, 22, '', this.rowStyle(18)).setOrigin(0.5);
    this.toast = this.add.container(0, 510, [tg, this.toastText]).setDepth(40).setVisible(false);

    // N23: NavInput ignora lo que ya estaba pulsado al llegar (una A que sigue apretada de la pantalla anterior)
    this.nav = new NavInput(this);
    this.select(0);

    // Pokémon de tu colección paseando por el camino. Se cargan en segundo plano.
    this.addWalkers().catch(() => undefined);
  }

  /** Arriba a la derecha (T45): invitado (no se guarda) o la cuenta conectada. Clic: pantalla de cuenta. */
  private addAccountBadge() {
    const a = accountInfo();
    if (a.mode === 'local') return;
    const guest = a.mode !== 'cloud';
    const lines = guest
      ? ['Juegas como invitado', 'Tu progreso no se guardará · Crea una cuenta']
      : [`Cuenta: ${a.name || a.email || 'conectado'}`, 'Progreso guardado en la nube'];
    const w = 300;
    const h = 46;
    const x = 960 - w - 12;
    const y = 12;
    const g = this.add.graphics().setDepth(15);
    drawBox(g, x, y, w, h, { radius: 4, border: guest ? 0xc0392b : undefined });
    this.add.text(x + w / 2, y + 15, lines[0], { ...this.rowStyle(15), fontStyle: 'bold', color: guest ? '#c0392b' : TEXT }).setOrigin(0.5).setDepth(16);
    this.add.text(x + w / 2, y + 33, lines[1], this.rowStyle(12)).setOrigin(0.5).setDepth(16);
    this.add.zone(x + w / 2, y + h / 2, w, h).setInteractive({ useHandCursor: true }).setDepth(17)
      .on('pointerdown', () => goTo(this, 'Account'));
  }

  private rowStyle(size: number) {
    return { fontFamily: FONT, fontSize: `${size}px`, color: TEXT };
  }

  private buildMenu() {
    const h = this.items.length * MENU.row + MENU.pad * 2;
    const left = MENU.x - MENU.w / 2;
    const g = this.add.graphics().setDepth(10);
    drawBox(g, left, MENU.top, MENU.w, h, { radius: 4 });
    this.arrow = this.add.graphics().setDepth(11);

    this.items.forEach((item, i) => {
      const y = MENU.top + MENU.pad + i * MENU.row + MENU.row / 2;
      const t = this.add
        .text(left + 64, y, item.label, { ...this.rowStyle(28), fontStyle: 'bold' })
        .setOrigin(0, 0.5)
        .setShadow(2, 2, TEXT_SHADOW, 0)
        .setDepth(11);
      this.rows.push(t);
      // Con ratón: cada fila es una zona (pasar = elegir, clic = entrar)
      const zone = this.add.zone(MENU.x, y, MENU.w - 24, MENU.row).setInteractive({ useHandCursor: true });
      zone.on('pointerover', () => !this.overlay && this.select(i));
      zone.on('pointerdown', () => !this.overlay && this.activate(i));
    });
    // La flecha "respira" de lado a lado
    this.tweens.add({ targets: this.arrow, x: 6, duration: 420, yoyo: true, repeat: -1, ease: 'Stepped', easeParams: [2] });
  }

  private select(i: number) {
    this.selected = i;
    const left = MENU.x - MENU.w / 2;
    const y = MENU.top + MENU.pad + i * MENU.row + MENU.row / 2;
    this.arrow.clear();
    drawPixelArrow(this.arrow, left + 30, y - 14);
    this.rows.forEach((t, k) => t.setColor(k === i ? '#2850b0' : TEXT));
  }

  private activate(i: number) {
    this.select(i);
    this.items[i].action();
  }

  private openGacha() {
    if (this.scene.manager.keys['Gacha']) goTo(this, 'Gacha');
    else this.showToast('El gacha llegará pronto');
  }

  private showToast(msg: string) {
    this.toastTimer?.remove();
    this.toastText.setText(msg);
    this.toast.setVisible(true);
    this.toastTimer = this.time.delayedCall(1800, () => this.toast.setVisible(false));
  }

  // --- Panel de controles ---

  private closeControls() {
    this.overlay?.destroy();
    this.overlay = undefined;
  }

  // --- Pokémon paseando ---

  private async addWalkers() {
    const unlocked = loadUnlocked();
    const pool = unlocked.length ? unlocked : [1, 4, 7, 25];
    const ids = Phaser.Utils.Array.Shuffle([...pool]).slice(0, 4);
    const cards = await Promise.all(ids.map((id) => fetchPokemonCard(id).catch(() => null)));
    if (!this.alive) return;

    this.load.crossOrigin = 'anonymous';
    for (const c of cards) {
      if (c && !this.textures.exists(`starter-${c.id}-front`)) this.load.image(`starter-${c.id}-front`, c.sprites.front);
    }
    this.load.once(Phaser.Loader.Events.COMPLETE, () => {
      if (!this.alive) return;
      cards.forEach((c, k) => {
        const key = c && `starter-${c.id}-front`;
        if (!key || !this.textures.exists(key)) return;
        this.textures.get(key).setFilter(Phaser.Textures.FilterMode.NEAREST);
        const dir = k % 2 ? 1 : -1;
        const x = 80 + k * 230 + Math.random() * 60;
        const shadow = addShadow(this, x, WALK_Y, 54, 13).setDepth(4.9);
        const img = standOnFeet(this.add.image(x, WALK_Y, key)).setDepth(5).setFlipX(dir > 0);
        this.walkers.push({ img, shadow, vx: dir * (36 + Math.random() * 30), phase: Math.random() * 6 });
      });
    });
    this.load.start();
  }

  private moveWalkers(dt: number) {
    const s = dt / 1000;
    for (const w of this.walkers) {
      // Camina por el camino, que a su vez se desplaza con el paisaje
      w.img.x += (w.vx - this.land.groundSpeed) * s;
      w.phase += s * Math.abs(w.vx) * 0.18;
      // Pasitos: un saltito por paso, de 4 en 4 píxeles como en la GBA (la mitad del tiempo, en el suelo)
      w.img.y = WALK_Y + 2 - Math.round(Math.max(0, Math.sin(w.phase * 2)) * 1.3) * 4;
      if (w.img.x < -70 - BAND) w.img.x = 1030 + BAND;
      if (w.img.x > 1030 + BAND) w.img.x = -70 - BAND;
      w.shadow.x = w.img.x;
    }
  }

  // --- Entrada ---

  update(_time: number, delta: number) {
    this.land?.update(delta);
    this.moveWalkers(delta);
    if (!this.nav) return;
    const s = this.nav.read();
    const dy = s.dy;
    const ok = s.ok;
    const back = s.back;

    if (this.overlay) {
      if (ok || back) this.closeControls();
      return;
    }
    const n = this.items.length;
    if (dy !== 0) this.select((this.selected + Math.sign(dy) + n) % n);
    if (ok) this.activate(this.selected);
  }
}
