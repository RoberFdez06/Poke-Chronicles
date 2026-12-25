import Phaser from 'phaser';
import { fitTextLine } from '../ui/fitText';
import { addHelpBar } from '../ui/helpBar';
import { fitDesign } from '../ui/layout';
import { classifyRarity, RARITY_LABEL } from '../data/gacha';
import { countByRegion, filterCollection, type CollectionEntry } from '../data/regions';
import { loadDarkSeen, loadDarks, loadShinies, loadUnlocked } from '../data/save';
import { drawDarkMark } from '../ui/art/darkFx';
import { loadCollectionIndex } from '../data/speciesIndex';
import { typeNameEs } from '../data/types';
import { cry } from '../ui/audio';
import { addBackButton } from '../ui/cards';
import { bookTexture } from '../ui/art/synergyArt';
import { FilterBar } from '../ui/collection';
import { NavInput, PadButtons } from '../ui/nav';
import { addTitle, COLORS, drawBox, fadeIn, FONT, goTo, hex, HEX, RARITY_COLORS, shorten, strokePixelFrame } from '../ui/theme';
import { addMenuBackdrop } from '../ui/art/landscape';
import { addTwinkles, DexCard, dexGround, drawDexTile } from '../ui/art/dexCard';
import { standOnFeet, visibleHeight } from '../ui/art/shadow';
import { fetchPokemonCard } from '../data/pokeapi';
import { sfx } from '../ui/audio';
import { addIcon } from '../ui/art/icons';

const COLS = 7;
const ROWS = 3;
const PAGE_SIZE = COLS * ROWS;
const TILE = { w: 106, h: 108, gap: 6 };
/** Centro de la primera fila: debajo de los filtros (que acaban en y ≈ 164). */
const GRID_TOP = 228;
/** Ancho del título, centrado en x = 480: acaba antes del botón «Sinergias» (que empieza en x = 808). */
const HEADER_W = 632;

/** Sprite pixel de frente del repositorio de PokeAPI (sin pedir /pokemon/{id} por cada uno). */
const spriteUrl = (id: number, shiny = false) =>
  `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${shiny ? 'shiny/' : ''}${id}.png`;
const dexKey = (e: { id: number; shiny: boolean }) => `dex-${e.id}${e.shiny ? '-s' : ''}`;

type Key = Phaser.Input.Keyboard.Key;

interface DexEntry extends CollectionEntry {
  owned: boolean;
  shiny: boolean;
  /** Lo tienes en su variante oscura (darkMon.ts). */
  dark: boolean;
}

/**
 * Pokédex: todos los Pokémon por región, los que tienes en color y los demás en silueta, con su rareza y filtros
 * por nombre, rareza, región y tipo. Teclado, ratón y mando.
 */
export class PokedexScene extends Phaser.Scene {
  private entries: DexEntry[] = [];
  private view: DexEntry[] = [];
  private filters?: FilterBar;
  private nav!: NavInput;
  private pad!: PadButtons;
  private keys!: Record<'Q' | 'E' | 'R' | 'T' | 'F' | 'G', Key>;
  private grid?: Phaser.GameObjects.Container;
  private tiles: { box: Phaser.GameObjects.Container; glow: Phaser.GameObjects.Graphics; sprite: Phaser.GameObjects.GameObject & { y: number }; rest: number }[] = [];
  /** Ficha grande abierta (Enter, A o clic sobre un Pokémon). */
  private card?: DexCard;
  private page = -1;
  private selected = 0;
  private pageToken = 0;
  private info!: Phaser.GameObjects.Text;
  private pageLabel!: Phaser.GameObjects.Text;
  private leaving = false;
  /** Cuántos tienes de cada región (para las pestañas). */
  private ownedCounts?: Record<string, number>;

  /** Modo elegir (desde Mejoras): solo los que tienes; Enter/A/clic vuelve a Mejoras con ese Pokémon. */
  private pickFor?: { returnTo: string; current?: number };

  constructor() {
    super('Pokedex');
  }

  init(data?: { pick?: { returnTo: string; current?: number } }) {
    this.pickFor = data?.pick;
    // Phaser reutiliza los datos del último arranque si el siguiente no trae: sin esto, la Pokédex normal
    // abierta después de elegir desde Mejoras seguiría en modo elegir
    this.sys.settings.data = {};
  }

  create() {
    fadeIn(this);
    fitDesign(this);
    addMenuBackdrop(this);
    this.tiles = [];
    this.grid = undefined;
    this.filters = undefined;
    this.page = -1;
    this.selected = 0;
    this.leaving = false;
    this.card = undefined;
    this.nav = new NavInput(this);
    this.pad = new PadButtons(this);
    this.keys = this.input.keyboard!.addKeys('Q,E,R,T,F,G', false) as PokedexScene['keys'];
    addBackButton(this, () => this.goBack());
    // Libro de sinergias: botón arriba a la derecha (clic), G en el teclado o pulsando el stick izquierdo (L3)
    if (!this.pickFor) {
      const bx = 960 - 82;
      const bg = this.add.graphics().setDepth(5);
      drawBox(bg, bx - 70, 22, 140, 36, { radius: 8 });
      this.add.image(bx - 50, 40, bookTexture(this)).setScale(2).setDepth(6);
      this.add.text(bx + 12, 40, 'Sinergias', { fontFamily: FONT, fontSize: '15px', fontStyle: 'bold', color: HEX.text }).setOrigin(0.5).setDepth(6);
      this.add.zone(bx, 40, 140, 36).setInteractive({ useHandCursor: true }).setDepth(7).on('pointerdown', () => this.openBook());
    }
    const loading = this.add.text(480, 320, 'Cargando Pokédex…', { fontFamily: FONT, fontSize: '28px', color: '#ffffff' }).setOrigin(0.5);
    this.boot(loading).catch((err) => loading.setText('No se pudo cargar la lista de Pokémon.\n' + String(err)));
  }

  private async boot(loading: Phaser.GameObjects.Text) {
    const index = await loadCollectionIndex();
    const owned = new Set(loadUnlocked());
    const shinies = new Set(loadShinies());
    const darks = new Set(loadDarks());
    const darkSeen = new Set([...loadDarkSeen(), ...darks]).size;
    const all = index.map((s) => ({
      id: s.id,
      name: s.nameEs ?? s.name,
      rarity: classifyRarity(s),
      types: s.types,
      owned: owned.has(s.id),
      shiny: shinies.has(s.id),
      dark: darks.has(s.id),
    }));
    this.entries = this.pickFor ? all.filter((e) => e.owned) : all;
    loading.destroy();

    const have = this.entries.filter((e) => e.owned);
    // Título y recuento caben entre «Volver» y «Sinergias» (en una sola línea de 30 px los pisaba a los dos)
    const header = (y: number, s: string, px: number) => fitTextLine(this.add.text(480, y, s, { fontFamily: FONT, fontSize: `${px}px`, color: '#ffffff' }).setOrigin(0.5), HEADER_W, 11);
    if (this.pickFor) header(40, `Elige un Pokémon para mejorar · Tienes ${have.length}`, 30);
    else {
      addTitle(this, 25, 'Pokédex', 30);
      header(52, `Tienes ${have.length} de ${all.length} · ${shinies.size} shiny${darkSeen ? ` · ${darks.size} oscuros (${darkSeen} descubiertos)` : ''}`, 16);
    }
    this.filters = new FilterBar(this, {
      tabsY: 92,
      buttonsY: 146,
      withType: true,
      countEntries: () => this.entries,
      onChange: () => this.applyFilters(),
    });
    // Las pestañas cuentan los que tienes de cada región
    this.ownedCounts = countByRegion(have);

    drawBox(this.add.graphics(), 100, 540, 760, 44, { radius: 12 });
    this.info = this.add.text(480, 562, '', { fontFamily: FONT, fontSize: '17px', color: HEX.text }).setOrigin(0.5);
    this.pageLabel = this.add.text(480, 596, '', { fontFamily: FONT, fontSize: '15px', color: '#ffffff' }).setOrigin(0.5);
    for (const [label, x, d] of [['◀', 50, -1], ['▶', 910, 1]] as const) {
      const t = this.add
        .text(x, GRID_TOP + TILE.h + TILE.gap, label, { fontFamily: FONT, fontSize: '44px', color: '#ffffff' })
        .setOrigin(0.5)
        .setPadding(12, 8)
        .setInteractive({ useHandCursor: true });
      t.on('pointerover', () => t.setColor(HEX.gold));
      t.on('pointerout', () => t.setColor('#ffffff'));
      t.on('pointerdown', () => !this.filters?.searching && this.turnPage(d));
    }
    addHelpBar(this, 480, 620, (this.pickFor ? 'Flechas: mover · Enter o clic: elegir · ' : 'Flechas: mover · Enter o clic: ficha · ') + 'Q E: región · R: rareza · T: tipo · F: buscar · G: sinergias · Esc: volver', {
        fontFamily: FONT,
        fontSize: '13px',
        color: '#ffffff',
      })
      .setOrigin(0.5)
      .setAlpha(0.75);
    this.applyFilters();
  }

  private openBook() {
    if (this.leaving || this.pickFor || this.filters?.searching) return;
    this.leaving = true;
    goTo(this, 'SynergyBook', { from: 'Pokedex' });
  }

  private goBack() {
    if (this.leaving) return;
    if (this.filters?.closeSearch()) return;
    this.leaving = true;
    if (this.pickFor) goTo(this, this.pickFor.returnTo, { id: this.pickFor.current });
    else goTo(this, 'Menu');
  }

  private applyFilters() {
    if (!this.filters) return;
    this.view = filterCollection(this.entries, this.filters.filter());
    this.filters.refresh(this.view.length, this.ownedCounts);
    this.page = -1;
    this.select(0);
  }

  private pages() {
    return Math.max(1, Math.ceil(this.view.length / PAGE_SIZE));
  }

  private turnPage(d: number) {
    if (this.view.length === 0) return;
    const page = (this.page + d + this.pages()) % this.pages();
    this.select(page * PAGE_SIZE);
  }

  private select(i: number) {
    this.selected = Math.max(0, Math.min(i, this.view.length - 1));
    const page = Math.floor(this.selected / PAGE_SIZE);
    if (page !== this.page) void this.buildPage(page);
    else this.highlight();
  }

  /** Carga los sprites que falten de esta página (los que fallan se quedan con un "?"). */
  private loadSprites(entries: DexEntry[]): Promise<void> {
    return new Promise((resolve) => {
      this.load.crossOrigin = 'anonymous';
      let queued = 0;
      for (const e of entries) {
        if (this.textures.exists(dexKey(e))) continue;
        this.load.image(dexKey(e), spriteUrl(e.id, e.shiny));
        queued++;
      }
      if (queued === 0) return resolve();
      this.load.once(Phaser.Loader.Events.COMPLETE, () => {
        for (const e of entries) if (this.textures.exists(dexKey(e))) this.textures.get(dexKey(e)).setFilter(Phaser.Textures.FilterMode.NEAREST);
        resolve();
      });
      this.load.start();
    });
  }

  private async buildPage(page: number) {
    this.page = page;
    const token = ++this.pageToken;
    this.grid?.destroy();
    this.grid = undefined;
    this.tiles = [];
    this.pageLabel.setText(this.pages() > 1 ? `Página ${page + 1} / ${this.pages()}` : '');
    if (this.view.length === 0) {
      this.info.setText('Ningún Pokémon con estos filtros');
      return;
    }
    const slice = this.view.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
    this.info.setText('Cargando…');
    await this.loadSprites(slice);
    if (token !== this.pageToken || !this.scene.isActive()) return;

    const left = 480 - ((COLS - 1) * (TILE.w + TILE.gap)) / 2;
    const parts = slice.map((e, k) => {
      const x = left + (k % COLS) * (TILE.w + TILE.gap);
      const y = GRID_TOP + Math.floor(k / COLS) * (TILE.h + TILE.gap);
      const t = this.buildTile(e, x, y);
      const index = page * PAGE_SIZE + k;
      t.box.on('pointerover', () => !this.filters?.searching && this.select(index));
      t.box.on('pointerdown', () => {
        if (this.filters?.searching) return;
        this.select(index);
        this.use();
      });
      this.tiles.push(t);
      return t.box;
    });
    this.grid = this.add.container(0, 0, parts);
    this.highlight();
  }

  private buildTile(e: DexEntry, x: number, y: number) {
    const { w, h } = TILE;
    const bg = drawDexTile(this.add.graphics(), w, h, { owned: e.owned, rarity: e.rarity, type: e.types?.[0] ?? 'normal' });
    const glow = this.add.graphics();
    strokePixelFrame(glow, -w / 2 - 6, -h / 2 - 6, w + 12, h + 12, COLORS.gold, 4).setVisible(false);
    const key = dexKey(e);
    const sprite = this.textures.exists(key)
      ? standOnFeet(this.add.image(0, dexGround(h), key)).setDisplaySize(84, 84)
      : this.add.text(0, -8, '?', { fontFamily: FONT, fontSize: '40px', color: e.owned ? HEX.text : '#5a6488' }).setOrigin(0.5);
    // De pie en el suelo de su ventana, sin salirse por arriba los más altos
    if (sprite instanceof Phaser.GameObjects.Image) sprite.setScale(sprite.scale * Math.min(1, 58 / visibleHeight(sprite)));
    // Los que no tienes, en silueta oscura
    if (!e.owned && sprite instanceof Phaser.GameObjects.Image) sprite.setTintFill(0x161d33).setAlpha(0.9);
    const num = this.add.text(-w / 2 + 8, -h / 2 + 5, `#${String(e.id).padStart(4, '0')}`, { fontFamily: FONT, fontSize: '11px', color: e.owned ? HEX.textSoft : '#8a94b8' });
    const name = this.add
      .text(0, h / 2 - 15, shorten(e.name, 12), { fontFamily: FONT, fontSize: '13px', fontStyle: 'bold', color: e.owned ? HEX.text : '#aab4d0' })
      .setOrigin(0.5);
    // En móvil la letra crece: el nombre no se sale de su casilla (se encoge lo justo)
    fitTextLine(name, w - 10, 10);
    const parts: Phaser.GameObjects.GameObject[] = [bg, glow, sprite, num, name];
    if (e.shiny) {
      parts.push(addIcon(this, w / 2 - 16, h / 2 - 40, 'star', 1.25));
    }
    // Oscuro: llama morada pixel arriba a la izquierda
    if (e.dark) {
      const mark = this.add.graphics();
      drawDarkMark(mark, -w / 2 + 14, -h / 2 + 30, 2);
      parts.push(mark);
    }
    // Legendarios y ultraentes que tienes: destellos
    if (e.owned && (e.rarity === 'legendary' || e.rarity === 'ultra')) parts.push(...addTwinkles(this, w, h, RARITY_COLORS[e.rarity], 2));
    const box = this.add.container(x, y, parts).setSize(w, h);
    box.setInteractive(new Phaser.Geom.Rectangle(0, 0, w, h) /* Phaser la centra solo */, Phaser.Geom.Rectangle.Contains);
    box.input!.cursor = 'pointer';
    return { box, glow, sprite, rest: sprite.y };
  }

  private highlight() {
    const local = this.selected - this.page * PAGE_SIZE;
    this.tiles.forEach((t, k) => {
      t.glow.setVisible(k === local);
      t.box.setScale(k === local ? 1.08 : 1).setDepth(k === local ? 1 : 0);
      // El elegido da saltitos
      this.tweens.killTweensOf(t.sprite);
      t.sprite.y = t.rest;
      if (k === local) this.tweens.add({ targets: t.sprite, y: t.rest - 8, duration: 260, yoyo: true, repeat: -1, repeatDelay: 220, ease: 'Quad.easeOut' });
    });
    const e = this.view[this.selected];
    if (!e) return;
    const types = (e.types ?? []).map(typeNameEs).join(' / ');
    const owned = e.shiny ? '¡Lo tienes shiny!' : e.owned ? '¡Lo tienes!' : 'Aún no lo tienes: sale en el gacha';
    const darkTag = e.dark ? ' · Oscuro' : '';
    this.info.setText(`#${e.id} ${e.name} · ${RARITY_LABEL[e.rarity]}${types ? ' · ' + types : ''} · ${owned}${darkTag}`);
    this.info.setColor(e.owned ? hex(RARITY_COLORS[e.rarity]) : HEX.textSoft);
  }

  /** Enter, A o clic: abre la ficha grande (y suena el grito de los que tienes). */
  private use() {
    if (this.pickFor) {
      const e = this.view[this.selected];
      if (!e || this.leaving) return;
      sfx('select');
      this.leaving = true;
      goTo(this, this.pickFor.returnTo, { id: e.id });
      return;
    }
    this.openCard(0);
  }

  private openCard(dir: number) {
    const e = this.view[this.selected];
    if (!e) return;
    this.card?.destroy();
    sfx('select');
    const card = new DexCard(
      this,
      { id: e.id, name: e.name, rarity: e.rarity, types: e.types?.length ? [...e.types] : ['normal'], owned: e.owned, shiny: e.shiny, texture: this.textures.exists(dexKey(e)) ? dexKey(e) : undefined },
      () => this.closeCard(),
      dir,
    );
    this.card = card;
    if (e.owned) {
      void cry(e.id);
      fetchPokemonCard(e.id)
        .then((c) => this.card === card && card.setStats(c.stats))
        .catch(() => undefined);
    }
  }

  private closeCard() {
    const c = this.card;
    this.card = undefined;
    c?.close();
  }

  /** Con la ficha abierta, ◀ ▶ pasan al anterior/siguiente (cargando su sprite si hace falta). */
  private async stepCard(d: number) {
    const n = this.view.length;
    if (n === 0) return;
    this.select((this.selected + d + n) % n);
    const e = this.view[this.selected];
    if (e && !this.textures.exists(dexKey(e))) await this.loadSprites([e]);
    if (this.card) this.openCard(d);
  }

  update() {
    if (this.leaving || !this.nav) return;
    const s = this.nav.read();
    const pad = this.pad.read();
    const J = Phaser.Input.Keyboard.JustDown;
    const k = this.keys;
    const keys = { q: J(k.Q), e: J(k.E), r: J(k.R), t: J(k.T), f: J(k.F) };
    if ((J(k.G) || pad.has('L3')) && !this.card && !this.filters?.searching) return this.openBook();
    if (!this.filters) {
      if (s.back) this.goBack();
      return;
    }
    if (this.card) {
      if (s.back || s.ok) this.closeCard();
      else if (s.dx) void this.stepCard(Math.sign(s.dx));
      return;
    }
    if (this.filters.handle(keys, pad)) return;
    if (s.back) return this.goBack();
    const n = this.view.length;
    if (n === 0) return;
    if (s.dx) this.select((this.selected + Math.sign(s.dx) + n) % n);
    if (s.dy) {
      const next = this.selected + Math.sign(s.dy) * COLS;
      if (next >= 0 && next < n) this.select(next);
    }
    if (s.ok) this.use();
  }
}
