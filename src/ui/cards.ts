import Phaser from 'phaser';
import { pickSprites, type PokemonCard } from '../data/pokeapi';
import { typeColor, typeNameEs } from '../data/types';
import { addTypeChip, COLORS, drawBox, HEX, textStyle, strokePixelFrame } from './theme';
import { STAT_KEYS, STAT_LABEL, statBar, type BaseStats } from '../data/pokeStats';
import { mobileUi, touchPad, viewportCssPerPx } from './uiScale';
import { U } from './layout';
import { setHitRect } from './hitArea';
import { addIcon } from './art/icons';
import { addHabitat } from './art/habitat';
import { standOnFeet, visibleHeight } from './art/shadow';

export const CARD_SIZE = { w: 200, h: 270 };

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Clave de textura de un Pokémon en menús; GameScene la reutiliza para el jugador. */
export const starterKey = (id: number, side: 'front' | 'back' = 'front', shiny = false) =>
  `starter-${id}${shiny ? '-s' : ''}-${side}`;

/**
 * ¿Otra pantalla ya está cargando esta textura? (p. ej. el menú, los Pokémon que pasean). Pedirla otra vez a la
 * vez daba "Texture key already in use" al llegar la segunda.
 */
function loadingElsewhere(scene: Phaser.Scene, key: string): boolean {
  type Files = { key: string }[] | Phaser.Structs.Set<Phaser.Loader.File>;
  const has = (files: Files | undefined) => !!files && [...(Array.isArray(files) ? files : files.entries)].some((f) => f.key === key);
  return scene.sys.game.scene.scenes.some((sc) => {
    const l = (sc as Phaser.Scene).load as (Phaser.Loader.LoaderPlugin & { inflight?: Files; queue?: Files }) | undefined;
    return !!l && l !== scene.load && (has(l.list) || has(l.inflight) || has(l.queue));
  });
}

/**
 * Carga (si faltan) los sprites de frente y espalda de estos Pokémon (y los shiny de los que estén en `shiny`).
 * Se resuelve aunque alguno falle.
 */
export function loadCardTextures(scene: Phaser.Scene, cards: readonly PokemonCard[], shiny: ReadonlySet<number> = new Set()): Promise<void> {
  return new Promise((resolve) => {
    scene.load.crossOrigin = 'anonymous';
    let queued = 0;
    // Las que ya carga otra pantalla: se esperan (con tope) en vez de pedirlas otra vez
    const waiting: Promise<void>[] = [];
    const variants = (c: PokemonCard) => (shiny.has(c.id) ? [false, true] : [false]);
    for (const c of cards) {
      for (const sh of variants(c)) {
        const urls = pickSprites(c.sprites, sh);
        for (const side of ['front', 'back'] as const) {
          const key = starterKey(c.id, side, sh);
          if (scene.textures.exists(key)) continue;
          if (loadingElsewhere(scene, key)) {
            waiting.push(
              new Promise<void>((done) => {
                scene.textures.once(`${Phaser.Textures.Events.ADD_KEY}${key}`, () => done());
                scene.time.delayedCall(4000, done);
              }),
            );
            continue;
          }
          scene.load.image(key, urls[side]);
          queued++;
        }
      }
    }
    const finish = () => {
      // Sprites pixel: escalado sin suavizar para que se vean nítidos
      for (const c of cards) {
        for (const sh of variants(c)) {
          for (const side of ['front', 'back'] as const) {
            const key = starterKey(c.id, side, sh);
            if (scene.textures.exists(key)) scene.textures.get(key).setFilter(Phaser.Textures.FilterMode.NEAREST);
          }
        }
      }
      resolve();
    };
    const others = Promise.all(waiting);
    if (queued === 0) return void others.then(finish);
    scene.load.once(Phaser.Loader.Events.COMPLETE, () => void others.then(finish));
    scene.load.start();
  });
}

export interface CardOptions {
  scale?: number;
  /** Etiqueta extra bajo los tipos (p. ej. la rareza). */
  tag?: { text: string; color: string };
  /** Muestra las 6 estadísticas base en barras (la tarjeta crece STATS_EXTRA_H). */
  stats?: BaseStats;
  /** Lo tienes shiny: sprite shiny y estrella dorada (cargado con loadCardTextures). */
  shiny?: boolean;
}

/** Alto extra de la tarjeta cuando lleva las barras de estadísticas. */
export const STATS_EXTRA_H = 100;

/**
 * Tarjeta de Pokémon con sprite, nombre, tipos y (si se pide) las 6 estadísticas en barras. Devuelve el
 * contenedor (interactivo, área ya centrada) y el brillo de selección. Los sprites tienen que estar cargados
 * con loadCardTextures.
 */
export function buildPokemonCard(scene: Phaser.Scene, card: PokemonCard, x: number, y: number, opts: CardOptions = {}) {
  const w = CARD_SIZE.w;
  const h = CARD_SIZE.h + (opts.stats ? STATS_EXTRA_H : 0);
  // Todo se sube lo que crece la tarjeta, para que siga centrada en (x, y)
  const dy = (CARD_SIZE.h - h) / 2;

  // Cuadro con el paisaje de su tipo detrás del sprite
  const bg = scene.add.graphics();
  drawBox(bg, -w / 2, -h / 2, w, h);
  const [vw, vh] = [w - 20, 146];
  const view = addHabitat(scene, 0, -h / 2 + 10 + vh / 2, vw, vh, card.types[0] ?? 'normal');

  const glow = scene.add.graphics();
  strokePixelFrame(glow, -w / 2 - 8, -h / 2 - 8, w + 16, h + 16, COLORS.gold, 6);
  glow.setVisible(false);

  const key = starterKey(card.id, 'front', !!opts.shiny && scene.textures.exists(starterKey(card.id, 'front', true)));
  const sprite = scene.textures.exists(key)
    ? standOnFeet(scene.add.image(0, -h / 2 + 10 + vh * 0.86, key)).setDisplaySize(150, 150)
    : scene.add.text(0, -50 + dy, '?', textStyle(64)).setOrigin(0.5);
  // De pie en su paisaje, sin salirse por arriba los más altos
  if (sprite instanceof Phaser.GameObjects.Image) sprite.setScale(sprite.scale * Math.min(1, (vh * 0.86 - 6) / visibleHeight(sprite)));
  const name = scene.add.text(0, 46 + dy, capitalize(card.name), textStyle(24, HEX.text, { fontStyle: 'bold' })).setOrigin(0.5);

  // Una etiqueta por tipo, centradas
  const chipW = 84;
  const chipGap = 8;
  const start = -((card.types.length * chipW + (card.types.length - 1) * chipGap) / 2) + chipW / 2;
  const chips = card.types.flatMap((t, k) => addTypeChip(scene, start + k * (chipW + chipGap), 85 + dy, typeNameEs(t), typeColor(t), chipW));
  const extra: Phaser.GameObjects.GameObject[] = opts.tag
    ? [scene.add.text(0, 112 + dy, opts.tag.text, textStyle(16, opts.tag.color, { fontStyle: 'bold' })).setOrigin(0.5)]
    : [];
  if (opts.stats) extra.push(...statBars(scene, opts.stats, -w / 2 + 16, 132 + dy, w - 32));
  if (opts.shiny) {
    extra.push(addIcon(scene, w / 2 - 22, -h / 2 + 22, 'star', 2));
  }

  const box = scene.add.container(x, y, [bg, ...view, glow, sprite, name, ...chips, ...extra]).setScale(opts.scale ?? 1);
  box.setSize(w, h);
  // En un contenedor con tamaño, Phaser ya desplaza el área al centro: va de (0,0) a (w,h)
  box.setInteractive(new Phaser.Geom.Rectangle(0, 0, w, h), Phaser.Geom.Rectangle.Contains);
  box.input!.cursor = 'pointer';
  return { box, glow };
}

/** Las 6 estadísticas en barras (nombre, barra y número), una por fila de 15 px. */
export function statBars(scene: Phaser.Scene, stats: BaseStats, x: number, y: number, w: number) {
  const g = scene.add.graphics();
  const out: Phaser.GameObjects.GameObject[] = [g];
  // Móvil: «Velocidad» se encogía más que el resto (~7,6 px reales); columna del nombre más ancha
  const labelW = mobileUi() ? 74 : 62;
  const numW = 26;
  const barW = w - labelW - numW - 6;
  STAT_KEYS.forEach((k, i) => {
    const ry = y + i * 15;
    // En móvil la letra crece: nombre y cifra se encogen para no pisar la barra ni la fila de al lado
    const fit = (t: Phaser.GameObjects.Text, maxW: number) => t.setScale(Math.min(1, maxW / Math.max(1, t.width), 16 / Math.max(1, t.height)));
    out.push(fit(scene.add.text(x, ry, STAT_LABEL[k], textStyle(12, HEX.textSoft)).setOrigin(0, 0.5), labelW - 3));
    out.push(fit(scene.add.text(x + w, ry, String(stats[k]), textStyle(12, HEX.text, { fontStyle: 'bold' })).setOrigin(1, 0.5), numW + 2));
    const bx = x + labelW;
    g.fillStyle(COLORS.hpTrack, 1).fillRect(bx, ry - 3, barW, 6);
    g.fillStyle(statColor(stats[k]), 1).fillRect(bx, ry - 3, barW * statBar(stats[k]), 6);
  });
  return out;
}

/** Color de la barra de una estadística: roja si es baja, amarilla si es normal, verde si es alta. */
const statColor = (v: number) => (v >= 90 ? COLORS.hpGreen : v >= 60 ? COLORS.hpYellow : COLORS.hpRed);

/** Botón de texto "← Volver" arriba a la izquierda, para jugar solo con ratón. */
export function addBackButton(scene: Phaser.Scene, onClick: () => void, x = 36, y = 40) {
  const back = scene.add
    .text(x, y, '← Volver', textStyle(22, HEX.white))
    .setOrigin(0, 0.5)
    .setPadding(8, 6)
    .setDepth(5)
    .setInteractive({ useHandCursor: true });
  // Móvil: la zona de toque crece (invisible) hasta ~56 px CSS; va en la esquina, donde no hay nada al lado
  if (mobileUi()) {
    const k = viewportCssPerPx() * U;
    const px = touchPad(back.width, k, undefined, 40);
    const py = touchPad(back.height, k, undefined, 40);
    if (px > 0 || py > 0) setHitRect(back, -px, -py, back.width + px * 2, back.height + py * 2);
  }
  back.on('pointerover', () => back.setColor('#ffd34d'));
  back.on('pointerout', () => back.setColor('#ffffff'));
  back.on('pointerdown', onClick);
  return back;
}
