import Phaser from 'phaser';
import { DARK_GACHA_ODDS, rollDark } from '../data/darkMon';
import { addHelpBar } from '../ui/helpBar';
import { DCX, DCY, COVER_W, COVER_H, fitDesign } from '../ui/layout';
import { fetchPokemonCard, type PokemonCard } from '../data/pokeapi';
import {
  dayNumber, PULL10_COST, PULL_COST, RARITIES, RARITY_LABEL, type PullResult, type Rarity, type RarityPools,
} from '../data/gacha';
import {
  ALL_BANNER, BANNER_ROWS, BANNERS, bannerById, bannerIndex, bannerShort, bannerVertical, bannerProgress, bannerTop, buildBannerPools, effectiveRates, featuredOf, FORMS_BANNER,
  formsProgress, loadBannerState, pityLeft, pityOf, poolIds, pullBanner, rememberBanner, saveBannerState,
} from '../data/gachaBanners';
import { FORM_REGIONS, FORM_REGION_LABEL } from '../data/regionalForms';
import { loadHistory, pushHistory, type HistoryEntry } from '../data/gachaHistory';
import { loadCollectionIndex } from '../data/speciesIndex';
import { openConfirm } from './ConfirmScene';
import { confirmText } from '../data/confirm';
import { addDark, addShiny, addTickets, loadShinies, loadTickets, loadUnlocked, spendTickets, unlockPokemon } from '../data/save';
import { rollShiny, SHINY_ODDS } from '../data/shiny';
import { takeKonamiShiny } from '../data/easterEggs';
import { sparkle } from '../ui/sparkle';
import { typeColor, typeNameEs } from '../data/types';
import { cry, sfx } from '../ui/audio';
import { ARROW, addTypeChip, fadeIn, FONT, goTo, hex, lowFx, RARITY_COLORS } from '../ui/theme';
import { fitTextLine, setFitLine } from '../ui/fitText';
import { mobileUi } from '../ui/uiScale';
import { addGachaHall, addMarquee, addPoster, BTN_LOOK, drawPanel, drawPixButton, type PixButtonLook } from '../ui/art/gachaHall';
import { addIcon, iconKey } from '../ui/art/icons';
import { NavInput, PadButtons } from '../ui/nav';
import { bakeBannerArt, bannerKey } from '../ui/art/bannerArt';
import { BANNER_COLORS } from '../ui/art/bannerEmblems';
import { addBurst, addMachineIdle, addRays, bakeGachaArt, ballKey, CRANK_KEY, MACHINE, MACHINE_KEY } from '../ui/art/gachaMachine';

/** Tickets que devuelve una tirada repetida. */
/** Tickets que devuelve un repetido: menos que una tirada (si no, tirar daría tickets gratis). */
const DUPLICATE_REFUND = Math.max(1, Math.round(PULL_COST * 0.5));
/** Botones (diseño 960×640): el ancho de cada uno, de izquierda a derecha. */
const BTN = { x: 380, y: 497, h: 56, gap: 14, w: [196, 214, 126] };
/** Máquina: posición (diseño 960×640) y escala de sus píxeles. */
const MAC = { x: 190, y: 344, s: 3 };
/** Color de cada rareza para letras sobre fondo oscuro. */
const LIGHT_RARITY: Record<Rarity, number> = { common: 0xc8d0dc, rare: 0x7ac0ff, epic: 0xd49aff, ultra: 0xff9ad0, legendary: 0xffd34d };
const RANK = (r: Rarity) => RARITIES.indexOf(r);

type Phase = 'menu' | 'anim' | 'result';
/** Lo que se espera a las imágenes de una tirada, como mucho (ms). */
const LOAD_WAIT_MS = 8000;
/** Selector de región (diseño 960×640): un botón por región, con su emblema y su nombre, en dos filas. */
const PICK = { x: 380, w: 564, rowY: 92, rowH: 36, gap: 6 };
/** Cartel de la región elegida (con su destacado a la derecha), historial y mensajes, debajo del selector. */
const CARD = { x: 380, y: 180, w: 564, h: 196 };
const STAR = { x: 812, y: 268, r: 92 };
const HIST = { y: 384, h: 52 };
const MSG_Y = 451;
/** Distancia mínima (px) para que un deslizamiento en la ficha cambie de banner (táctil). */
const SWIPE = 50;

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Una tirada ya resuelta (y ya guardada) lista para enseñarse. */
interface Reveal {
  res: PullResult;
  shiny: boolean;
  duplicate: boolean;
  note: string;
  card?: PokemonCard;
  key?: string;
}

/**
 * Gacha con máquina de bolas (supervisor): tirada x1 o x10 (con épico o mejor garantizado), la bola de la rareza
 * cae, tiembla y se abre con efectos según la rareza; escaparate con el legendario del día e historial.
 * Teclado, ratón y mando.
 */
export class GachaScene extends Phaser.Scene {
  private bannerPools: Record<string, RarityPools> | null = null;
  private bannerId = ALL_BANNER;
  /** Qué fila manejan el teclado y el mando: el selector de región o los botones. */
  private focus: 'banner' | 'buttons' = 'buttons';
  private cardBg?: Phaser.GameObjects.Image;
  private cardLayer?: Phaser.GameObjects.Container;
  private tabs: { id: string; x: number; y: number; w: number; frame: Phaser.GameObjects.Graphics; img: Phaser.GameObjects.Image; label: Phaser.GameObjects.Text }[] = [];
  private ratesText!: Phaser.GameObjects.Text;
  private pad?: PadButtons;
  private keyQ?: Phaser.Input.Keyboard.Key;
  private keyE?: Phaser.Input.Keyboard.Key;
  private swipeX: number | null = null;
  /** Sube al cambiar de banner: un destacado que llega tarde de otro banner no se pinta. */
  private cardToken = 0;
  private buttons: { box: Phaser.GameObjects.Container; bg: Phaser.GameObjects.Graphics; arrow: Phaser.GameObjects.Text; label: Phaser.GameObjects.Text; sub?: Phaser.GameObjects.Text; icon?: Phaser.GameObjects.Image; cost: number; w: number; look: PixButtonLook }[] = [];
  private actions: (() => void)[] = [];
  private selected = 0;
  private phase: Phase = 'menu';
  private leaving = false;
  /** Teclado y mando con la misma lectura que el resto de menús (ui/nav.ts). */
  private nav?: NavInput;
  private ticketsText!: Phaser.GameObjects.Text;
  private ownedText!: Phaser.GameObjects.Text;
  private message!: Phaser.GameObjects.Text;
  private crank!: Phaser.GameObjects.Image;
  private machine!: Phaser.GameObjects.Image;
  private historyLayer?: Phaser.GameObjects.Container;
  private overlay?: Phaser.GameObjects.Container;
  private alive = true;

  constructor() {
    super('Gacha');
  }

  create() {
    this.confirmOpen = false;
    this.bannerPools = null;
    this.bannerId = loadBannerState().last;
    this.focus = 'buttons';
    this.tabs = [];
    this.cardLayer = undefined;
    this.swipeX = null;
    this.buttons = [];
    this.selected = 0;
    this.phase = 'menu';
    this.leaving = false;
    this.overlay = undefined;
    this.historyLayer = undefined;
    this.alive = true;
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => (this.alive = false));
    fadeIn(this);
    fitDesign(this);
    addGachaHall(this, MAC.x);
    bakeGachaArt(this);
    bakeBannerArt(this);
    this.tweens.timeScale = 1;

    addMarquee(this, MAC.x, 84, 250, 74, 'Gacha');

    // Máquina de bolas con su manivela
    this.machine = this.add.image(MAC.x, MAC.y, MACHINE_KEY).setScale(MAC.s);
    const left = MAC.x - (MACHINE.w * MAC.s) / 2;
    const top = MAC.y - (MACHINE.h * MAC.s) / 2;
    this.crank = this.add.image(left + MACHINE.crankX * MAC.s, top + MACHINE.crankY * MAC.s, CRANK_KEY).setScale(MAC.s);
    addMachineIdle(this, this.machine, MAC.s);

    // Tickets y desbloqueados
    drawPanel(this.add.graphics(), 752, 42, 192, 42, 0x2a1f4a, 0x1a1626, 0xe0a82e);
    this.add.image(774, 63, iconKey('ticket')).setDisplaySize(28, 28);
    this.ticketsText = this.add.text(794, 63, '', { fontFamily: FONT, fontSize: '22px', fontStyle: 'bold', color: '#ffd34d' }).setOrigin(0, 0.5);
    this.ownedText = this.add.text(934, 64, '', { fontFamily: FONT, fontSize: '13px', color: '#d8ccf4' }).setOrigin(1, 0.5);

    // Selector de región, cartel de la elegida (se rellena al cargar la lista de especies) e historial
    this.cardBg = undefined;
    this.drawCardBg();
    fitTextLine(this.add.text(PICK.x + 2, 66, '¿De qué región quieres tirar?', { fontFamily: FONT, fontSize: '20px', fontStyle: 'bold', color: '#fff6d8' }).setOrigin(0, 0.5).setStroke('#1a1626', 5), 360, 12);
    this.buildTabs();
    drawPanel(this.add.graphics(), CARD.x, HIST.y, CARD.w, HIST.h, 0x2a1f4a, 0x1a1626, 0x5a4a8c);
    this.add.text(396, HIST.y + HIST.h / 2, 'Últimas\ntiradas', { fontFamily: FONT, fontSize: '14px', fontStyle: 'bold', color: '#d8ccf4' }).setOrigin(0, 0.5);

    // Mensajes: una línea suelta, sin cuadro
    this.message = this.add
      .text(662, MSG_Y, 'Cargando…', { fontFamily: FONT, fontSize: '17px', color: '#fff6d8', align: 'center' })
      .setOrigin(0.5).setStroke('#1a1626', 4);

    // Botones: x1, x10 y volver
    this.buildButton('Tirar 1 vez', BTN_LOOK.blue, () => this.doPull(1), PULL_COST);
    this.buildButton('Tirar 10 veces', BTN_LOOK.gold, () => this.doPull(10), PULL10_COST);
    this.buildButton('Volver', BTN_LOOK.grey, () => this.goBack());
    this.actions = [() => this.doPull(1), () => this.doPull(10), () => this.goBack()];

    // Probabilidades de la región elegida (se rellenan al cargar)
    this.ratesText = this.add.text(662, 543, '', { fontFamily: FONT, fontSize: '15px', color: '#ffffff' }).setOrigin(0.5).setShadow(1, 1, '#101828', 0);
    fitTextLine(this.add
      .text(662, 564, `Con 10 veces, al menos un Épico o mejor · Repetido: +${DUPLICATE_REFUND} tickets`, {
        fontFamily: FONT, fontSize: '14px', color: '#ffd34d',
      })
      .setOrigin(0.5).setShadow(1, 1, '#101828', 0), 560, 10);
    addHelpBar(
      this, 480, 616,
      'Flechas o ratón: elegir · Q/E: cambiar de región · Enter o clic: tirar · Esc: volver',
      { fontFamily: FONT, fontSize: '14px', color: '#ffffff' },
      'Toca una región y luego Tirar · También puedes deslizar la ficha para cambiar de región',
    ).setAlpha(0.8);

    this.nav = new NavInput(this);
    this.pad = new PadButtons(this);
    const kb = this.input.keyboard;
    this.keyQ = kb?.addKey(Phaser.Input.Keyboard.KeyCodes.Q, false);
    this.keyE = kb?.addKey(Phaser.Input.Keyboard.KeyCodes.E, false);
    this.keyQ?.reset();
    this.keyE?.reset();
    // Clic en cualquier sitio cierra el resultado; deslizar sobre la ficha cambia de región (táctil y ratón)
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (this.phase === 'result') return this.closeResult();
      this.swipeX = this.inCard(p) ? p.x : null;
    });
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => {
      const from = this.swipeX;
      this.swipeX = null;
      if (from === null || this.phase !== 'menu') return;
      const dx = p.x - from;
      if (Math.abs(dx) >= SWIPE) this.changeBanner(dx < 0 ? 1 : -1);
    });
    this.select(0);
    this.refreshHud();
    this.loadIndex().catch((err) => {
      console.warn('[Poké Chronicles] gacha sin lista de Pokémon (node scripts/buildSpeciesIndex.mjs):', err);
      this.say('No se ha podido cargar la lista de Pokémon. Vuelve a entrar para reintentarlo');
    });
  }

  private async loadIndex() {
    this.bannerPools = buildBannerPools(await loadCollectionIndex());
    if (!this.alive) return;
    this.say('Elige región y gira la manivela');
    this.buildBannerCard();
    this.buildHistory();
  }

  private get pools(): RarityPools | null {
    return this.bannerPools?.[this.bannerId] ?? null;
  }

  /** Mensaje de una línea: baja de letra si no cabe. */
  private say(text: string) {
    setFitLine(this.message, text, CARD.w - 28, 11);
  }

  // --- Regiones (banners) ---

  private inCard(p: Phaser.Input.Pointer): boolean {
    // Las coordenadas del puntero están en pantalla; la cámara de fitDesign las pasa a diseño
    const w = this.cameras.main.getWorldPoint(p.x, p.y);
    return w.x >= CARD.x && w.x <= CARD.x + CARD.w && w.y >= CARD.y && w.y <= CARD.y + CARD.h;
  }

  private drawCardBg() {
    const color = BANNER_COLORS[this.bannerId];
    if (this.cardBg?.getData('color') !== color) {
      this.cardBg?.destroy();
      this.cardBg = addPoster(this, CARD.x, CARD.y, CARD.w, CARD.h, color, STAR.x - CARD.x, STAR.y - CARD.y).setDepth(-1).setData('color', color);
    }
    this.paintTabs();
  }

  /** Un botón por región, con su emblema y su nombre. Antes eran once iconos sin rótulo y nadie sabía que eran regiones. */
  private buildTabs() {
    BANNER_ROWS.forEach((row, r) => {
      const w = (PICK.w - PICK.gap * (row.length - 1)) / row.length;
      const y = PICK.rowY + r * (PICK.rowH + PICK.gap);
      row.forEach((b, i) => {
        const x = PICK.x + i * (w + PICK.gap);
        const frame = this.add.graphics();
        const img = this.add.image(x + 16, y + PICK.rowH / 2, bannerKey(b.id)).setScale(1.25);
        const label = fitTextLine(
          this.add.text(x + 29, y + PICK.rowH / 2, bannerShort(b), { fontFamily: FONT, fontSize: '15px', fontStyle: 'bold', color: '#ffffff' }).setOrigin(0, 0.5),
          w - 33, 10,
        );
        const zone = this.add.zone(x + w / 2, y + PICK.rowH / 2, w + PICK.gap, PICK.rowH + PICK.gap).setInteractive({ cursor: 'pointer' });
        zone.on('pointerover', () => this.paintTabs(b.id));
        zone.on('pointerout', () => this.paintTabs());
        zone.on('pointerdown', (_p: unknown, _x: unknown, _y: unknown, ev: Phaser.Types.Input.EventData) => {
          ev?.stopPropagation?.();
          if (this.phase === 'result') return this.closeResult();
          this.setBanner(b.id);
        });
        this.tabs.push({ id: b.id, x, y, w, frame, img, label });
      });
    });
    this.paintTabs();
  }

  private paintTabs(hover?: string) {
    for (const t of this.tabs) {
      const sel = t.id === this.bannerId;
      const over = !sel && t.id === hover && this.phase === 'menu';
      // El elegido va en dorado; con el foco del teclado o el mando en esta fila, además con marco blanco
      const rim = sel && this.focus === 'banner' ? 0xffffff : sel ? 0xfff0a8 : over ? 0xffd34d : 0x5a4a8c;
      t.frame.clear();
      if (sel && this.focus === 'banner') drawPanel(t.frame, t.x - 3, t.y - 3, t.w + 6, PICK.rowH + 6, 0xffffff);
      drawPanel(t.frame, t.x, t.y, t.w, PICK.rowH, sel ? 0xffc83a : over ? 0x4a3a78 : 0x32265a, 0x1a1626, rim);
      t.label.setColor(sel ? '#4a2a1e' : '#ffffff');
      t.img.setAlpha(sel || over ? 1 : 0.9);
    }
  }

  private changeBanner(step: number) {
    const n = BANNERS.length;
    this.setBanner(BANNERS[(bannerIndex(this.bannerId) + step + n) % n].id);
  }

  private setBanner(id: string) {
    if (this.phase !== 'menu' || this.confirmOpen || !bannerById(id) || id === this.bannerId) return;
    this.bannerId = id;
    rememberBanner(id);
    sfx('select');
    this.drawCardBg();
    this.buildBannerCard();
    const b = bannerById(id)!;
    this.say(b.kind === 'all' ? 'Todas: puede salir cualquier Pokémon' : b.kind === 'forms' ? 'Formas regionales: de Alola, Galar, Hisui y Paldea' : `${b.name}: solo salen Pokémon de esta región`);
  }

  /** Contenido de la ficha: emblema, nombre, progreso X/Y, garantías, destacado de hoy y probabilidades. */
  private buildBannerCard() {
    this.cardLayer?.destroy();
    const token = ++this.cardToken;
    const pools = this.pools;
    const banner = bannerById(this.bannerId)!;
    const parts: Phaser.GameObjects.GameObject[] = [];
    const midY = STAR.y;
    const X = 418;
    const END = STAR.x - STAR.r;
    const text = (x: number, y: number, str: string, size: number, color = '#ffffff', bold = false) =>
      this.add.text(x, CARD.y + y, str, { fontFamily: FONT, fontSize: `${size}px`, fontStyle: bold ? 'bold' : '', color }).setOrigin(0, 0.5).setStroke('#1a1626', bold ? 5 : 4);

    // Flechas (ratón y táctil): triángulos dibujados con zona de toque alta
    const arrow = (x: number, dir: -1 | 1) => {
      const g = this.add.graphics();
      // La punta mira hacia fuera (estaban al revés: la de la izquierda apuntaba a la derecha)
      g.fillStyle(0x1a1626, 1).fillTriangle(x + 11 * dir, midY, x - 9 * dir, midY - 19, x - 9 * dir, midY + 19);
      g.fillStyle(0xffd34d, 1).fillTriangle(x + 6 * dir, midY, x - 6 * dir, midY - 12, x - 6 * dir, midY + 12);
      const zone = this.add.zone(x, midY, mobileUi() ? 56 : 40, 150).setInteractive({ cursor: 'pointer' });
      zone.on('pointerdown', (_p: unknown, _x: unknown, _y: unknown, ev: Phaser.Types.Input.EventData) => {
        ev?.stopPropagation?.();
        if (this.phase === 'menu') this.changeBanner(dir);
      });
      parts.push(g, zone);
    };
    arrow(CARD.x + 22, -1);
    arrow(CARD.x + CARD.w - 22, 1);

    const badge = drawPanel(this.add.graphics(), X, CARD.y + 16, 44, 44, 0x2a1f4a, 0x1a1626, 0xffd34d);
    parts.push(badge, this.add.image(X + 22, CARD.y + 38, bannerKey(banner.id)).setScale(2));
    parts.push(fitTextLine(text(X + 54, 38, banner.name, 32, '#ffffff', true), END - X - 54, 14));
    if (!pools) {
      parts.push(text(X, 80, 'Cargando…', 16));
      this.cardLayer = this.add.container(0, 0, parts);
      return;
    }

    // Progreso X/Y del banner (cuenta lo que ya tenías de antes)
    const owned = loadUnlocked();
    const prog = bannerProgress(pools, owned);
    const bar = this.add.graphics();
    // Móvil: barra más corta para que la cifra quepa con letra legible (si no, se encogía a 6 px reales)
    const mob = mobileUi();
    const bw = mob ? 120 : 170;
    drawPanel(bar, X, CARD.y + 70, bw + 6, 18, 0x2a1f4a);
    const frac = prog.total > 0 ? prog.got / prog.total : 0;
    bar.fillStyle(prog.got === prog.total ? 0xffd34d : 0x6ad05a, 1).fillRect(X + 4, CARD.y + 74, Math.max(prog.got ? 4 : 0, Math.round((bw - 2) * frac)), 10);
    bar.fillStyle(0xffffff, 0.45).fillRect(X + 4, CARD.y + 74, Math.round((bw - 2) * frac), 2);
    // Los textos acaban antes del destacado: con letra de móvil lo pisaban
    const minFit = mob ? 15 : 9;
    const progX = X + bw + 14;
    parts.push(bar, fitTextLine(text(progX, 80, mob ? `${prog.got}/${prog.total}` : `${prog.got}/${prog.total} tuyos`, 16, '#ffffff', true), END - progX, minFit));

    // Garantías de esta región (cada una lleva su cuenta)
    const top = bannerTop(pools);
    const left = pityLeft(pityOf(loadBannerState(), banner.id), top);
    const line = (y: number, str: string, size: number, color?: string) => fitTextLine(text(X, y, str, size, color), END - X, minFit);
    parts.push(line(107, left.top !== null ? `${RARITY_LABEL[top]} seguro en ${left.top} tiradas` : 'En esta región no hay legendarios', 16, '#ffe890'));
    parts.push(line(129, `Épico o mejor en ${left.epic} ${left.epic === 1 ? 'tirada' : 'tiradas'}`, 16));
    // Qué puede salir
    let info: string;
    if (banner.id === FORMS_BANNER) {
      const fp = formsProgress(pools, owned);
      info = FORM_REGIONS.map((r) => `${FORM_REGION_LABEL[r]} ${fp[r].got}/${fp[r].total}`).join(' · ');
    } else if (banner.kind === 'region') info = `Pokédex n.º ${banner.first}-${banner.last} · ${poolIds(pools).length} Pokémon`;
    else info = `Todas las regiones y formas · ${poolIds(pools).length} Pokémon`;
    parts.push(line(173, info, 13, '#e8e0ff'));
    const featText = text(X, 151, '', 15);
    parts.push(featText);
    this.cardLayer = this.add.container(0, 0, parts);

    // Probabilidades reales de la región (sin las rarezas que no tiene)
    const er = effectiveRates(pools);
    this.ratesText.setText(RARITIES.filter((r) => er[r] > 0).map((r) => `${RARITY_LABEL[r]} ${er[r]}%`).join(' · '));

    // Destacado de hoy (llega después: sprite de PokeAPI)
    const id = featuredOf(pools, dayNumber(), banner.id);
    if (id === null) return;
    void fetchPokemonCard(id)
      .then(async (card) => {
        const key = await this.loadSprite(card, false);
        if (!this.alive || token !== this.cardToken || !this.cardLayer?.active) return;
        fitTextLine(featText.setText(`Estrella de hoy: ${capitalize(card.name)}`), END - X, minFit);
        if (!key) return;
        const img = this.add.image(STAR.x, STAR.y - 6, key).setDisplaySize(176, 176);
        this.cardLayer.add(img);
        if (!lowFx()) this.tweens.add({ targets: img, y: STAR.y - 12, duration: 1500, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      })
      .catch(() => undefined);
  }

  private refreshHud() {
    // Saldos grandes (999999): bajan de letra en vez de salirse del cuadro
    setFitLine(this.ticketsText, `${loadTickets()}`, 70, 12);
    setFitLine(this.ownedText, `Tienes ${loadUnlocked().length}`, 76, 9);
    // Lo que no puedes pagar sale apagado, con lo que falta
    const have = loadTickets();
    for (const b of this.buttons) {
      if (!b.cost) continue;
      const ok = have >= b.cost;
      b.label.setAlpha(ok ? 1 : 0.5);
      b.sub?.setText(ok ? `${b.cost} tickets` : `Te faltan ${b.cost - have}`).setColor(ok ? '#fff6d8' : '#ffb0a8');
      // El ticket va pegado a la izquierda de su texto, mida lo que mida
      if (b.sub) b.icon?.setAlpha(ok ? 1 : 0.5).setX(12 - b.sub.width / 2 - 14);
    }
  }

  // --- Botones ---

  private buildButton(text: string, look: PixButtonLook, action: () => void, cost = 0) {
    const i = this.buttons.length;
    const w = BTN.w[i];
    const x = BTN.x + BTN.w.slice(0, i).reduce((a, b) => a + b + BTN.gap, 0) + w / 2;
    const bg = this.add.graphics();
    const label = fitTextLine(this.add.text(0, cost ? -12 : -3, text, { fontFamily: FONT, fontSize: '20px', fontStyle: 'bold', color: '#ffffff' }).setOrigin(0.5).setStroke('#1a1626', 5), w - 44, 12);
    // Lo que cuesta, con su palabra: «x1 · 10» no se entendía
    const sub = cost ? this.add.text(12, 10, `${cost} tickets`, { fontFamily: FONT, fontSize: '15px', color: '#fff6d8' }).setOrigin(0.5).setStroke('#1a1626', 4) : undefined;
    const icon = cost ? this.add.image(0, 10, iconKey('ticket')).setDisplaySize(20, 20) : undefined;
    const arrow = this.add.text(-w / 2 + 10, -3, ARROW, { fontFamily: FONT, fontSize: '18px', color: '#ffffff' }).setOrigin(0, 0.5).setStroke('#1a1626', 4);
    const box = this.add.container(x, BTN.y, [bg, label, ...(sub ? [sub] : []), ...(icon ? [icon] : []), arrow]).setSize(w, BTN.h);
    box.setInteractive(new Phaser.Geom.Rectangle(0, 0, w, BTN.h), Phaser.Geom.Rectangle.Contains);
    box.input!.cursor = 'pointer';
    box.on('pointerover', () => {
      if (this.phase !== 'menu') return;
      this.focus = 'buttons';
      this.drawCardBg();
      this.select(i);
    });
    box.on('pointerdown', (_p: unknown, _x: unknown, _y: unknown, ev: Phaser.Types.Input.EventData) => {
      if (this.phase !== 'menu') return;
      ev?.stopPropagation?.();
      this.focus = 'buttons';
      this.drawCardBg();
      this.select(i);
      action();
    });
    this.buttons.push({ box, bg, arrow, label, sub, icon, cost, w, look });
  }

  private select(i: number) {
    this.selected = i;
    this.buttons.forEach(({ box, bg, arrow, w, look }, k) => {
      const sel = k === i && this.focus === 'buttons';
      bg.clear();
      drawPixButton(bg, w, BTN.h, look, sel);
      arrow.setVisible(sel);
      box.setScale(sel ? 1.03 : 1);
    });
  }

  private goBack() {
    if (this.leaving || this.phase === 'anim') return;
    if (this.phase === 'result') return this.closeResult();
    this.leaving = true;
    goTo(this, 'Menu');
  }

  // --- Escaparate e historial ---

  private buildHistory() {
    this.historyLayer?.destroy();
    const list = loadHistory().slice(0, 10); // las que caben en la fila
    const parts: Phaser.GameObjects.GameObject[] = [];
    if (list.length === 0) {
      parts.push(this.add.text(700, HIST.y + HIST.h / 2, 'Todavía no has tirado', { fontFamily: FONT, fontSize: '15px', color: '#b8a8e0' }).setOrigin(0.5));
    }
    list.forEach((e: HistoryEntry, i) => {
      const x = 508 + i * 44;
      const y = HIST.y + HIST.h / 2 + 2;
      parts.push(this.add.image(x, y, ballKey(e.rarity)).setScale(2));
      if (e.shiny) parts.push(addIcon(this, x + 17, y - 12, 'star', 1));
      // El sprite tapa la bola cuando carga (si ya estaba en caché, al momento)
      void fetchPokemonCard(e.id)
        .then((card) => this.loadSprite(card, e.shiny))
        .then((key) => {
          if (!key || !this.alive || !this.historyLayer?.active) return;
          this.historyLayer.add(this.add.image(x, y - 2, key).setDisplaySize(44, 44));
        })
        .catch(() => undefined);
    });
    this.historyLayer = this.add.container(0, 0, parts);
  }

  /** Carga el sprite de frente (normal o shiny) y devuelve su clave, o undefined si falla. */
  private async loadSprite(card: PokemonCard, shiny: boolean): Promise<string | undefined> {
    const key = `starter-${card.id}${shiny ? '-s' : ''}-front`;
    if (!this.textures.exists(key)) {
      const url = shiny ? card.sprites.shinyFront : card.sprites.front;
      if (!url) return undefined;
      this.load.crossOrigin = 'anonymous';
      this.load.image(key, url);
      await new Promise<void>((resolve) => {
        this.load.once(Phaser.Loader.Events.COMPLETE, () => resolve());
        this.load.start();
      });
    }
    if (!this.textures.exists(key)) return undefined;
    this.textures.get(key).setFilter(Phaser.Textures.FilterMode.NEAREST);
    return key;
  }

  // --- Tirar ---

  /** Resuelve y guarda la tirada antes de animarla: así cerrar la página a medias no la pierde. */
  private resolve(results: PullResult[]): Reveal[] {
    const shinies = new Set(loadShinies());
    const out: Reveal[] = results.map((res, k) => {
      // Easter egg: el código Konami de la pantalla de título hace shiny la primera de la próxima tirada
      const shiny = (k === 0 && takeKonamiShiny()) || rollShiny(Math.random, SHINY_ODDS.gacha);
      const duplicate = shiny ? shinies.has(res.speciesId) : res.duplicate;
      let note: string;
      if (duplicate) {
        addTickets(DUPLICATE_REFUND);
        note = `Repetido: +${DUPLICATE_REFUND} tickets`;
      } else if (shiny) {
        addShiny(res.speciesId);
        shinies.add(res.speciesId);
        note = '¡Shiny nuevo!';
      } else {
        unlockPokemon(res.speciesId);
        note = '¡Nuevo!';
      }
      // Pokémon oscuro (darkMon.ts): muy raro; si es nuevo oscuro se guarda aparte (Pokédex y elegirlo oscuro)
      if (rollDark(Math.random, DARK_GACHA_ODDS) && addDark(res.speciesId)) note += ' · ¡Oscuro!';
      return { res, shiny, duplicate, note };
    });
    pushHistory(out.map((r) => ({ id: r.res.speciesId, rarity: r.res.rarity, shiny: r.shiny, at: Date.now(), banner: this.bannerId })));
    return out;
  }

  private confirmOpen = false;

  private doPull(n: 1 | 10, confirmed = false) {
    if (this.phase !== 'menu' || this.leaving) return;
    if (!this.pools) {
      this.say('La lista de Pokémon aún no está lista');
      return;
    }
    const cost = n === 1 ? PULL_COST : PULL10_COST;
    if (loadTickets() < cost) {
      this.say(`Te faltan ${cost - loadTickets()} tickets. Se ganan en cualquier partida`);
      return;
    }
    if (!confirmed) {
      if (this.confirmOpen) return;
      this.confirmOpen = true;
      const b = bannerById(this.bannerId)!;
      const where = b.kind === 'all' ? 'de todas las regiones' : b.kind === 'forms' ? 'de Formas regionales' : `de ${b.name}`;
      const ok = openConfirm(this, confirmText(`${n === 1 ? '1 tirada' : '10 tiradas'} ${where}`, cost, 'tickets'), (yes) => {
        this.confirmOpen = false;
        // El mando que se usó en el cuadro no cuenta aquí como pulsación nueva
        this.nav = new NavInput(this);
        if (yes) this.doPull(n, true);
      });
      if (!ok) this.confirmOpen = false;
      return;
    }
    if (!spendTickets(cost)) {
      this.say(`Te faltan ${cost - loadTickets()} tickets. Se ganan en cualquier partida`);
      return;
    }
    const owned = new Set(loadUnlocked());
    // Garantía de la región: se guarda con la tirada (antes de animarla)
    const state = loadBannerState();
    const { results, pity } = pullBanner(Math.random, this.pools, owned, pityOf(state, this.bannerId), n);
    state.banners[this.bannerId] = pity;
    state.last = this.bannerId;
    saveBannerState(state);
    const reveals = this.resolve(results);
    this.refreshHud();
    this.phase = 'anim';
    this.say(n === 1 ? '…' : '¡Diez bolas!');
    // Las imágenes se piden ya, mientras gira la manivela
    const all = Promise.all(
      reveals.map(async (r) => {
        r.card = await fetchPokemonCard(r.res.speciesId).catch(() => undefined);
        if (r.card) r.key = await this.loadSprite(r.card, r.shiny);
      }),
    );
    // Con mala conexión no se queda esperando: pasado el tope se enseña la bola en vez del dibujo
    const loaded = Promise.race([all, new Promise((r) => setTimeout(r, LOAD_WAIT_MS))]);
    const best = reveals.reduce((a, b) => (RANK(b.res.rarity) > RANK(a.res.rarity) ? b : a));
    this.playMachine(best.res.rarity, () => {
      void loaded.then(() => {
        if (!this.alive) return;
        if (n === 1) this.revealOne(reveals[0]);
        else this.revealTen(reveals, best);
      });
    });
  }

  /** Gira la manivela, la máquina tiembla y cae la bola de la mejor rareza, que tiembla y se abre. */
  private playMachine(rarity: Rarity, done: () => void) {
    sfx('select');
    this.tweens.add({ targets: this.crank, angle: this.crank.angle + 360, duration: 520, ease: 'Cubic.easeInOut' });
    this.tweens.add({ targets: this.machine, x: MAC.x + 3, duration: 50, yoyo: true, repeat: 5, delay: 360 });

    const left = MAC.x - (MACHINE.w * MAC.s) / 2;
    const top = MAC.y - (MACHINE.h * MAC.s) / 2;
    const ball = this.add
      .image(left + MACHINE.chuteX * MAC.s, top + MACHINE.chuteY * MAC.s, ballKey(rarity))
      .setScale(MAC.s)
      .setDepth(30)
      .setAlpha(0);
    const wiggles = 2 + Math.max(0, RANK(rarity) - 1);
    this.tweens.chain({
      targets: ball,
      tweens: [
        { alpha: 1, duration: 120, delay: 620 },
        { x: DCX, y: DCY - 20, scale: 7, duration: 520, ease: 'Quad.easeOut', onStart: () => sfx('coin') },
        { angle: { from: -16, to: 16 }, duration: 120, yoyo: true, repeat: wiggles, ease: 'Sine.easeInOut', onRepeat: () => sfx('hit') },
        {
          angle: 0, scale: 9, alpha: 0, duration: 160,
          onStart: () => this.openEffects(rarity, DCX, DCY - 20),
        },
      ],
      onComplete: () => {
        ball.destroy();
        done();
      },
    });
  }

  /** Destello, rayos, ráfaga y temblor según la rareza. */
  private openEffects(rarity: Rarity, x: number, y: number) {
    const color = RARITY_COLORS[rarity];
    const cam = this.cameras.main;
    const rank = RANK(rarity);
    if (rarity === 'legendary') {
      cam.flash(420, 255, 220, 90);
      cam.shake(500, 0.012);
      sfx('clear');
    } else {
      cam.flash(240, 255, 255, 255);
      sfx('boom');
    }
    if (rarity === 'ultra') cam.shake(420, 0.01);
    if (rank >= 2) addBurst(this, x, y, [color, 0xffffff, 0xffd34d], 18 + rank * 8, 6, 220 + rank * 30);
  }

  // --- Resultado ---

  private openOverlay(): Phaser.GameObjects.Container {
    const dim = this.add.rectangle(DCX, DCY, COVER_W + 4, COVER_H + 4, 0x0d1425, 0.82);
    const layer = this.add.container(0, 0, [dim]).setDepth(20);
    this.overlay = layer;
    return layer;
  }

  private revealOne(r: Reveal) {
    const layer = this.openOverlay();
    const rarity = r.res.rarity;
    const color = RARITY_COLORS[rarity];
    if (RANK(rarity) >= 2) layer.add(addRays(this, DCX, 236, color, 300, 14));
    const card = this.buildCard(r, 340, 300, 1);
    card.setPosition(DCX, 250).setScale(0.2).setAlpha(0);
    layer.add(card);
    this.tweens.add({ targets: card, scale: 1, alpha: 1, duration: 340, ease: 'Back.easeOut' });
    if (r.shiny) for (let k = 0; k < 4; k++) this.time.delayedCall(200 + k * 320, () => this.alive && sparkle(this, DCX, 200, 120, 40));
    layer.add(this.add.text(DCX, 470, 'Enter, clic o A para seguir', { fontFamily: FONT, fontSize: '18px', color: '#ffffff' }).setOrigin(0.5));
    if (r.card) void cry(r.card.id);
    this.say(`${RARITY_LABEL[rarity]}: ${r.card ? capitalize(r.card.name) : '#' + r.res.speciesId}`);
    this.phase = 'result';
  }

  private revealTen(rs: Reveal[], best: Reveal) {
    const layer = this.openOverlay();
    layer.add(this.add.text(DCX, 54, 'Tirada x10', { fontFamily: FONT, fontSize: '34px', fontStyle: 'bold', color: '#ffd34d' }).setOrigin(0.5).setStroke('#2b3a67', 8));
    const cw = 160;
    const ch = 200;
    rs.forEach((r, i) => {
      const x = DCX + ((i % 5) - 2) * (cw + 12);
      const y = 200 + Math.floor(i / 5) * (ch + 16);
      // Primero la bola de su rareza; luego se abre y sale la tarjeta
      const ball = this.add.image(x, y, ballKey(r.res.rarity)).setScale(0).setDepth(21);
      layer.add(ball);
      const delay = 120 + i * 170;
      this.tweens.add({ targets: ball, scale: 4, duration: 200, delay, ease: 'Back.easeOut' });
      this.time.delayedCall(delay + 420, () => {
        if (!this.alive || !layer.active) return;
        ball.destroy();
        if (RANK(r.res.rarity) >= 2) addBurst(this, x, y, [RARITY_COLORS[r.res.rarity], 0xffffff], 12, 5, 90);
        // Lo mejor de la tirada, con sus rayos detrás de todas las tarjetas
        if (RANK(r.res.rarity) >= 3) layer.addAt(addRays(this, x, y, RARITY_COLORS[r.res.rarity], 236, 14), 1);
        const card = this.buildCard(r, cw, ch, 0.5).setPosition(x, y).setScale(0.3);
        layer.add(card);
        this.tweens.add({ targets: card, scale: 1, duration: 220, ease: 'Back.easeOut' });
        if (r.shiny) sparkle(this, x, y - 30, 50, 40);
        sfx(RANK(r.res.rarity) >= 3 ? 'clear' : 'pickup');
      });
    });
    const end = 120 + rs.length * 170 + 600;
    this.time.delayedCall(end, () => {
      if (!this.alive || !layer.active) return;
      layer.add(this.add.text(DCX, 610, 'Enter, clic o A para seguir', { fontFamily: FONT, fontSize: '18px', color: '#ffffff' }).setOrigin(0.5));
      this.phase = 'result';
      if (best.card) void cry(best.card.id);
    });
    const nNew = rs.filter((r) => !r.duplicate).length;
    this.say(`Mejor: ${RARITY_LABEL[best.res.rarity]} · ${nNew} nuevos`);
  }

  /** Tarjeta de un resultado (centrada en 0,0). `k` escala los textos (1 = grande, 0,5 = la de x10). */
  private buildCard(r: Reveal, w: number, h: number, k: number) {
    const rarity = r.res.rarity;
    const color = RARITY_COLORS[rarity];
    const imgSize = h * 0.55;
    const imgY = -h / 2 + 12 + imgSize / 2;
    const poster = addPoster(this, -w / 2, -h / 2, w, h, color, w / 2, 12 + imgSize / 2, imgSize / 176);
    const bg = this.add.graphics();
    // Pie oscuro para el nombre, la rareza y el aviso
    const footY = -h / 2 + 12 + imgSize;
    bg.fillStyle(0x1a1626, 1).fillRect(-w / 2 + 9, footY, w - 18, h / 2 - footY - 9).fillStyle(0xe0a82e, 1).fillRect(-w / 2 + 9, footY, w - 18, 3);
    const parts: Phaser.GameObjects.GameObject[] = [poster, bg];
    if (r.key) parts.push(this.add.image(0, imgY, r.key).setDisplaySize(imgSize, imgSize));
    else parts.push(this.add.image(0, imgY, ballKey(rarity)).setScale(imgSize / 24));
    const name = r.card ? capitalize(r.card.name) : `#${r.res.speciesId}`;
    const fs = (n: number) => `${Math.round(n * (0.55 + 0.45 * k))}px`;
    // Cada línea se encoge si no cabe (nombres largos, letra de móvil); en la pequeña el aviso va algo más arriba del borde
    const line = (y: number, text: string, size: number, color: string, bold = true) =>
      fitTextLine(this.add.text(0, h * y, text, { fontFamily: FONT, fontSize: fs(size), fontStyle: bold ? 'bold' : '', color }).setOrigin(0.5), w - 18, 9);
    const small = k < 1;
    const title = line(small ? 0.17 : 0.2, name, 26, r.shiny ? '#ffd34d' : '#ffffff');
    if (r.shiny) {
      const s = small ? 1 : 1.5;
      title.setScale(title.scale * Math.min(1, (w - 18 - 20 * s) / title.displayWidth)).x += 9 * s;
      parts.push(addIcon(this, title.x - title.displayWidth / 2 - 10 * s, title.y - 1, 'star', s));
    }
    parts.push(
      title,
      line(small ? 0.285 : 0.32, RARITY_LABEL[rarity], 20, hex(LIGHT_RARITY[rarity])),
      line(small ? 0.39 : 0.43, r.note, 16, r.duplicate ? '#b8a8e0' : '#8af07a', false),
    );
    if (k >= 1 && r.card) {
      r.card.types.forEach((t, i) => {
        const cx = (i - (r.card!.types.length - 1) / 2) * 84;
        parts.push(...addTypeChip(this, cx, -h / 2 - 18, typeNameEs(t), typeColor(t), 78, 24));
      });
    }
    return this.add.container(0, 0, parts);
  }

  private closeResult() {
    if (this.phase !== 'result') return;
    this.overlay?.destroy();
    this.overlay = undefined;
    this.phase = 'menu';
    this.tweens.timeScale = 1;
    this.buildHistory();
    this.buildBannerCard();
    this.refreshHud();
    this.say(`¿Otra en ${bannerById(this.bannerId)!.name}? Gira la manivela`);
  }

  update() {
    if (this.leaving || !this.nav) return;
    const n0 = this.nav.read();
    const ok = n0.ok;
    const back = n0.back;
    const pb = this.pad?.read() ?? new Set();
    const J = Phaser.Input.Keyboard.JustDown;
    const prevBanner = (this.keyQ && J(this.keyQ)) || pb.has('LB');
    const nextBanner = (this.keyE && J(this.keyE)) || pb.has('RB');

    if (this.phase === 'anim') {
      // Acelerar la animación si tienes prisa
      if (ok || back) this.tweens.timeScale = 4;
      return;
    }
    if (this.phase === 'result') {
      if (ok || back) this.closeResult();
      return;
    }
    if (back) return this.goBack();
    if (this.confirmOpen) return;
    // Q/E (teclado) y LB/RB (mando) cambian de región desde cualquier fila
    if (prevBanner) this.changeBanner(-1);
    if (nextBanner) this.changeBanner(1);
    if (this.focus === 'banner') {
      if (n0.dx !== 0) this.changeBanner(Math.sign(n0.dx));
      const to = n0.dy !== 0 ? bannerVertical(this.bannerId, Math.sign(n0.dy) as -1 | 1) : null;
      if (to) this.setBanner(to);
      else if (n0.dy > 0 || ok) this.setFocus('buttons');
      return;
    }
    if (n0.dy < 0) return this.setFocus('banner');
    const n = this.buttons.length;
    if (n0.dx !== 0) this.select((this.selected + Math.sign(n0.dx) + n) % n);
    if (ok) this.actions[this.selected]();
  }

  private setFocus(f: 'banner' | 'buttons') {
    if (this.focus === f) return;
    this.focus = f;
    this.drawCardBg();
    this.select(this.selected);
    sfx('select');
  }
}
