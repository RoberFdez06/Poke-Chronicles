import { HOME_SCREEN_TIP, homeScreenTipDue } from '../ui/screenFit';
import { ToastStack } from '../ui/toast';
import { clearCheatRun } from '../data/admin';
import Phaser from 'phaser';
import { addHelpBar } from '../ui/helpBar';
import { BAND, fitDesign, DCX, fromLeft, fromRight, U } from '../ui/layout';
import { fetchPokemonCard } from '../data/pokeapi';
import { loadUnlocked } from '../data/save';
import { openControls } from './ControlsScene';
import { accountInfo } from '../net/cloud';
import { drawBox, FADE_MS, fadeIn, FONT, goTo, HEX, lowFx, pixRound } from '../ui/theme';
import { addLandscape, nextLandscape, WALK_Y, type Landscape } from '../ui/art/landscape';
import { addLogo, type Logo } from '../ui/art/logo';
import { boardTexture } from '../ui/art/pixTexture';
import { addShadow, standOnFeet } from '../ui/art/shadow';
import { Plate, Town } from '../ui/art/town';
import { type Place, type SignIcon, signIcon } from '../ui/art/townArt';
import type { GlyphText } from '../ui/art/keyGlyphs';
import { sfx } from '../ui/audio';
import { mobileUi } from '../ui/uiScale';
import { WIDE_RESIZED } from '../ui/wideScreen';
import { NavInput } from '../ui/nav';

/** Altura de los carteles pequeños de abajo. */
const SIGN_Y = 612;

interface MenuItem {
  label: string;
  action: () => void;
  /** Edificio del pueblo… */
  place?: Place;
  /** …o cartel de abajo. */
  icon?: SignIcon;
}

interface Walker {
  img: Phaser.GameObjects.Image;
  shadow: Phaser.GameObjects.Image;
  vx: number;
  phase: number;
}

/**
 * Menú principal: un pueblo donde cada edificio es una opción (en el centro, el estadio para jugar) y, abajo, tres
 * carteles pequeños. Izquierda y derecha cambian de edificio o de cartel; abajo y arriba pasan de unos a otros, y más
 * arriba está la cuenta.
 */
export class MenuScene extends Phaser.Scene {
  private items: MenuItem[] = [];
  private selected = 0;
  /** Último edificio elegido: a él se vuelve desde los carteles. */
  private lastPlace = 0;
  private town!: Town;
  private signs: { item: number; plate: Plate; zone: Phaser.GameObjects.Zone }[] = [];
  private account?: { box: Phaser.GameObjects.Container; paint: (on: boolean) => void };
  private help!: { bar: GlyphText; back: Phaser.GameObjects.Graphics };
  private logo!: Logo;
  /** Teclado y mando como en el resto de menús (ui/nav.ts): cada uno funciona solo. */
  private nav?: NavInput;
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
      { label: 'Pokédex', place: 'pokedex', action: () => goTo(this, 'Pokedex') },
      { label: 'Gacha', place: 'gacha', action: () => goTo(this, 'Gacha') },
      { label: 'Jugar', place: 'estadio', action: () => goTo(this, 'Mode') },
      { label: 'Mejoras', place: 'forja', action: () => goTo(this, 'Upgrades') },
      { label: 'Huerto', place: 'huerto', action: () => goTo(this, 'Garden') },
      { label: 'Controles', icon: 'mando', action: () => openControls(this) },
      { label: 'Ajustes', icon: 'ajustes', action: () => goTo(this, 'Settings') },
      { label: 'Créditos y legal', icon: 'legal', action: () => goTo(this, 'Legal', { from: 'Menu' }) },
    ];
    this.walkers = [];
    this.alive = true;
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => (this.alive = false));
    fadeIn(this);
    fitDesign(this);

    // Un paisaje distinto cada vez que vuelves al menú, con el pueblo encima
    const art = nextLandscape(this);
    this.land = addLandscape(this, art, true);
    this.logo = addLogo(this, DCX, 98);
    this.town = new Town(this, art, this.items.flatMap(({ place, label }) => (place ? [{ id: place, label }] : [])));
    this.town.homes.forEach((h) => this.listen(h.zone, this.items.findIndex((o) => o.place === h.id)));
    this.addSigns();
    this.addAccountBadge();
    this.addHelp();

    this.layout();
    this.game.events.on(WIDE_RESIZED, this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.game.events.off(WIDE_RESIZED, this.layout, this));

    // N23: NavInput ignora lo que ya estaba pulsado al llegar (una A que sigue apretada de la pantalla anterior)
    this.nav = new NavInput(this);
    this.selected = -1;
    this.select(this.items.findIndex((o) => o.place === 'estadio'));

    if (homeScreenTipDue()) new ToastStack(this, fromLeft(12), 14, 300, (c) => c.setDepth(20)).show(`Pantalla completa en el iPhone\n${HOME_SCREEN_TIP}`, { kind: 'info', ms: 12000 });

    // Pokémon de tu colección paseando por el camino. Se cargan en segundo plano.
    this.addWalkers().catch(() => undefined);
  }

  /** Con ratón: pasar por encima elige y el clic entra. */
  private listen(zone: Phaser.GameObjects.Zone, i: number) {
    zone.on('pointerover', () => this.select(i));
    zone.on('pointerdown', () => this.activate(i));
  }

  private addSigns() {
    this.signs = this.items.flatMap(({ icon, label }, item) => {
      if (!icon) return [];
      const key = boardTexture(this, `cartel-${icon}`, () => signIcon(icon));
      const plate = new Plate(this, label, mobileUi() ? 21 : 16, 'wood', 6, { icon: key, minH: mobileUi() ? 40 : 34 });
      const zone = this.add.zone(0, SIGN_Y, plate.w, plate.h + 10).setInteractive({ useHandCursor: true }).setDepth(9);
      this.listen(zone, item);
      return [{ item, plate, zone }];
    });
    const gap = 14;
    let x = DCX - (this.signs.reduce((a, s) => a + s.plate.w, 0) + gap * (this.signs.length - 1)) / 2;
    for (const s of this.signs) {
      s.plate.place(x + s.plate.w / 2, SIGN_Y);
      s.zone.setX(x + s.plate.w / 2);
      x += s.plate.w + gap;
    }
  }

  /** Arriba a la derecha (T45): invitado (no se guarda) o la cuenta conectada. Se entra desde los edificios con «arriba». */
  private addAccountBadge() {
    this.account = undefined;
    const a = accountInfo();
    if (a.mode === 'local') return;
    const guest = a.mode !== 'cloud';
    const bad = guest || !!a.notSaving;
    const lines = a.loadFailed
      ? ['No se pudo leer tu cuenta', 'Ahora no se guarda nada · Recarga la página']
      : guest
        ? ['Juegas como invitado', 'Tu progreso no se guardará · Crea una cuenta']
        : [`Cuenta: ${a.name || a.email || 'conectado'}`, a.notSaving ? 'No se está guardando · Revisa tu conexión' : 'Progreso guardado en la nube'];
    const [w, h] = [300, 46];
    const g = this.add.graphics();
    const text = (y: number, s: string, size: number, color: string, fontStyle = '') => this.add.text(0, y, s, { fontFamily: FONT, fontSize: `${size}px`, color, fontStyle }).setOrigin(0.5);
    const box = this.add.container(0, 12 + h / 2, [g, text(-8, lines[0], 15, bad ? HEX.bad : HEX.text, 'bold'), text(10, lines[1], 12, HEX.textSoft)]).setDepth(15);
    const paint = (on: boolean) => void drawBox(g.clear(), -w / 2, -h / 2, w, h, { radius: 4, border: bad ? 0xc0392b : undefined, selected: on });
    const zone = this.add.zone(0, 0, w, h).setInteractive({ useHandCursor: true });
    box.add(zone);
    this.items.push({ label: 'Cuenta', action: () => goTo(this, 'Account') });
    this.listen(zone, this.items.length - 1);
    this.account = { box, paint };
    paint(false);
  }

  /** Ayuda en la esquina, con su franja oscura para leerse sobre nieve o arena. */
  private addHelp() {
    const back = this.add.graphics().setDepth(20);
    const bar = addHelpBar(this, 0, 616, 'Flechas: elegir · Enter: entrar', { fontSize: 13, color: '#ffffff' }).setDepth(21);
    this.help = { bar, back };
  }

  /** Lo que va pegado a los bordes (también al cambiar el ancho de la ventana). */
  private layout() {
    this.town.layout();
    this.account?.box.setX(fromRight(12 + 150));
    const { bar, back } = this.help;
    const w = bar.displayW + 28;
    bar.setX(fromLeft(12) + w / 2);
    pixRound(back.clear().fillStyle(0x0b1222, 0.55), fromLeft(12), 602, w, 28, 6);
  }

  private select(i: number) {
    if (i === this.selected) return;
    if (this.selected >= 0) sfx('select');
    this.selected = i;
    const { place, icon } = this.items[i];
    if (place) this.lastPlace = i;
    this.town.select(place ?? null);
    this.signs.forEach((s) => s.plate.setTone(s.item === i ? 'gold' : 'wood'));
    this.account?.paint(!place && !icon);
  }

  private activate(i: number) {
    this.select(i);
    const { place, action } = this.items[i];
    if (place && !lowFx() && !this.data.get('leaving')) {
      // Se entra por la puerta: la cámara se acerca mientras se funde a negro
      const { x, y } = this.town.door(place);
      this.cameras.main.pan(x, y, FADE_MS + 60, 'Quad.easeIn').zoomTo(U * 1.5, FADE_MS + 60, 'Quad.easeIn');
    }
    action();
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
        const x = 40 + k * 250 + Math.random() * 60;
        const shadow = addShadow(this, x, WALK_Y, 54, 13).setDepth(4.9);
        const img = standOnFeet(this.add.image(x, WALK_Y, key)).setDepth(5).setFlipX(dir > 0);
        this.walkers.push({ img, shadow, vx: dir * (22 + Math.random() * 22), phase: Math.random() * 6 });
      });
    });
    this.load.start();
  }

  private moveWalkers(dt: number) {
    const s = dt / 1000;
    for (const w of this.walkers) {
      w.img.x += w.vx * s;
      w.phase += s * Math.abs(w.vx) * 0.22;
      // Pasitos: un saltito por paso, de 4 en 4 píxeles como en la GBA (la mitad del tiempo, en el suelo)
      w.img.y = WALK_Y + 2 - Math.round(Math.max(0, Math.sin(w.phase * 2)) * 1.3) * 4;
      if (w.img.x < -70 - BAND) w.img.x = 1030 + BAND;
      if (w.img.x > 1030 + BAND) w.img.x = -70 - BAND;
      w.shadow.x = w.img.x;
    }
  }

  // --- Entrada ---

  /** A dónde lleva una dirección desde lo elegido. */
  private step(dx: number, dy: number): number {
    const at = this.selected;
    const { place, icon } = this.items[at];
    const row = this.items.flatMap((o, i) => ((place ? o.place : icon ? o.icon : undefined) ? [i] : []));
    if (dx && row.length) return row[(row.indexOf(at) + dx + row.length) % row.length];
    if (dy > 0) {
      if (!place) return icon ? at : this.lastPlace;
      // Al cartel que queda más cerca por debajo
      return this.signs[at < 2 ? 0 : at === 2 ? 1 : 2].item;
    }
    if (dy < 0) return icon ? this.lastPlace : place && this.account ? this.items.length - 1 : at;
    return at;
  }

  update(_time: number, delta: number) {
    if (!lowFx()) this.land.update(delta);
    this.logo.update(delta);
    this.town.update(delta);
    this.moveWalkers(delta);
    this.help.back.setVisible(this.help.bar.visible);
    if (!this.nav) return;
    const s = this.nav.read();
    if (s.dx || s.dy) this.select(this.step(Math.sign(s.dx), Math.sign(s.dy)));
    if (s.ok) this.activate(this.selected);
  }
}
