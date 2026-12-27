// Crea el juego y pone el título; con él ya pintado, trae por detrás las demás pantallas (ver lateScenes.ts).
import Phaser from 'phaser';
import { installAssist } from '../ui/assistHooks';
import { installScreenFit } from '../ui/screenFit';
import { installTouchSanity } from '../ui/touchSanity';
import { initialWideWidth, installWideScreen } from '../ui/wideScreen';
import { TitleScene } from '../scenes/TitleScene';
import { trackInput } from '../ui/inputMode';
import { installKeyGuard } from '../ui/keyGuard';
import { installMenuPointer } from '../ui/menuPointer';
import { COLORS, hex, setLowFxProbe } from '../ui/theme';
import { loadFx } from '../data/save';
import { initAudio, playMusic, reloadAudioSettings } from '../ui/audio';
import { refreshControls, touchOnlyDevice } from '../data/controls';
import { boostedSize, mobileUi, parseFontPx, setMobileUi, viewportCssPerPx } from '../ui/uiScale';
import { H, U } from '../ui/layout';
import { PLACEHOLDER_SPRITE } from '../data/offline';
import { ACCOUNT_PENDING, installErrorScreen } from '../ui/errorScreen';
import { accountInfo } from '../net/cloud';
import type { Ahead } from './ahead';
import { LateScenes, loadScenes } from './lateScenes';
import '../ui/spriteFallback'; // antes de crear el juego: cada pantalla copia el cargador al nacer

// T30: los menús se escalan ×1,6875 desde su diseño de 960×640; para que el texto no se vea borroso, todos los
// textos se generan a doble resolución (Phaser los rasteriza en un canvas aparte).
const TEXT_RESOLUTION = Math.ceil(U);
const makeText = Phaser.GameObjects.GameObjectFactory.prototype.text;
Phaser.GameObjects.GameObjectFactory.prototype.text = function (this: Phaser.GameObjects.GameObjectFactory, ...args: Parameters<typeof makeText>) {
  // Modo móvil: las letras pequeñas se agrandan (con tope) para que se lean; en escritorio no cambia nada
  if (mobileUi() && args[3]) {
    const px = parseFontPx(args[3].fontSize);
    if (px !== null) {
      const size = boostedSize(px, viewportCssPerPx());
      if (size !== px) args[3] = { ...args[3], fontSize: `${size}px` };
    }
  }
  return makeText.apply(this, args).setResolution(TEXT_RESOLUTION);
};

// Escribir en un texto ya borrado (un reloj o un letrero de una sala que se acaba de dejar) paraba el juego: no se hace nada
const updateText = Phaser.GameObjects.Text.prototype.updateText;
Phaser.GameObjects.Text.prototype.updateText = function (this: Phaser.GameObjects.Text) {
  return this.canvas && this.scene ? updateText.call(this) : this;
};

// T42: si una imagen no carga (sin conexión o servidor caído), se pone la Poké Ball genérica con la misma clave,
// así ninguna pantalla se queda sin sprite. Vale para todas las escenas.
const loadImage = Phaser.Loader.LoaderPlugin.prototype.image;
Phaser.Loader.LoaderPlugin.prototype.image = function (this: Phaser.Loader.LoaderPlugin & { offlineHook?: boolean }, ...args: Parameters<typeof loadImage>) {
  if (!this.offlineHook) {
    this.offlineHook = true;
    this.on(Phaser.Loader.Events.FILE_LOAD_ERROR, (file: Phaser.Loader.File) => {
      if (file.type !== 'image' || typeof file.key !== 'string' || String(file.url).endsWith(PLACEHOLDER_SPRITE)) return;
      console.warn(`[Poké Chronicles] imagen sin cargar, uso la genérica: ${file.key}`);
      loadImage.call(this, file.key, PLACEHOLDER_SPRITE);
    });
  }
  return loadImage.apply(this, args);
};

/** Último «efectos bajos» de quien tiene la sesión abierta aquí: el título sale antes de leer su progreso. */
const LOW_FX_HINT = 'pokeisaacFxBajos';
function lowHint(next?: boolean): boolean {
  try {
    if (next) localStorage.setItem(LOW_FX_HINT, '1');
    else if (next === false) localStorage.removeItem(LOW_FX_HINT);
    return localStorage.getItem(LOW_FX_HINT) === '1';
  } catch {
    return false;
  }
}

/** Lo más que se espera a los dibujos del título. */
const AHEAD_WAIT_MS = 250;

export interface BootWork {
  /** La fuente de letra (o su plazo). */
  font: Promise<unknown>;
  /** Cuando se sabe dónde se guarda: navegador, invitado o la nube. */
  account: Promise<unknown>;
  /** Los dibujos del título, pintados por delante. */
  ahead: Ahead;
  /** Con el título pintado y todas las pantallas traídas. `untouched`: nadie ha pulsado nada todavía. */
  settled(untouched: () => boolean): void;
}

export function startGame(o: BootWork) {
  // El audio se desbloquea con el primer clic, tecla o botón; la música empieza entonces
  initAudio();
  playMusic();
  let accountReady = false;
  let hint = lowHint();
  // Efectos bajos (N21): fundidos y fondos animados de los menús se apagan
  setLowFxProbe(() => {
    if (!accountReady) return hint;
    const { low } = loadFx();
    const keep = low && accountInfo().mode === 'cloud';
    if (keep !== hint) lowHint((hint = keep));
    return low;
  });
  const account = o.account.then(() => {
    accountReady = true;
    // El volumen y las teclas, del almacenamiento que ha tocado (T45)
    reloadAudioSettings();
    refreshControls();
  });

  trackInput();
  // Modo móvil (letra mínima y filas de menú más fáciles de tocar): solo en móvil o tableta táctil
  setMobileUi(touchOnlyDevice());
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'game',
    // Pantallas anchas de escritorio: el lienzo crece hasta 2,4:1 (ver data/wideLayout.ts); en táctil, 1920
    width: initialWideWidth(),
    height: H,
    backgroundColor: hex(COLORS.bg),
    // Sin suavizar los bordes de las formas (cuatro muestras por píxel): en pixel art no aporta nada y en una gráfica
    // integrada es lo que más pesa. Las texturas y las letras no cambian
    render: { antialiasGL: false, powerPreference: 'high-performance' },
    // Los efectos de Phaser (brillos, desenfoques…) no se usan: prepararlos reservaba 100 lienzos en la gráfica (más de
    // 150 MB) y 14 programas en cada arranque. El filtro de la partida (ui/art/pixelStage.ts) se registra aparte
    disablePreFX: true,
    disablePostFX: true,
    // El sonido va por ui/audio.ts, con su propio contexto
    audio: { noAudio: true },
    physics: { default: 'arcade', arcade: { debug: false } },
    input: { gamepad: true },
    // Una imagen que tarda más de 8 s cuenta como fallida (y se usa la genérica)
    loader: { timeout: 8000 },
    // 16:9 o más ancho (hasta 2,4:1) en escritorio: llena la ventana; fuera de eso deja bandas
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    scene: [],
  });
  installAssist(game);
  lockEscapeInFullscreen(game);
  // Teclas que no se quedan pilladas (foco, pestaña, pausa, cambio de escena) y ratón fiable en los menús
  const READY = Phaser.Core.Events.READY;
  const known = game.events.listeners(READY);
  installKeyGuard(game);
  installMenuPointer(game);
  const late = new LateScenes(game, game.events.listeners(READY).filter((f) => !known.includes(f)) as (() => void)[]);
  // Móvil: dedos cuyo «touchend» se pierde no dejan punteros de Phaser pulsados; en vertical se pausa
  if (touchOnlyDevice()) installTouchSanity(game);
  // Pantalla completa automática en móvil y reajuste del lienzo al cambiar el tamaño real
  installScreenFit(game);
  installWideScreen(game);
  // T43: un error no deja el juego colgado: pantalla "Algo ha fallado" con vuelta al menú
  installErrorScreen(game);
  game.registry.set(ACCOUNT_PENDING, !accountReady);
  void account.then(() => game.registry.set(ACCOUNT_PENDING, false));
  // Para las pruebas de navegador (npm run e2e): saber qué pantalla está activa
  (window as Window & { __POKEISAAC__?: Phaser.Game }).__POKEISAAC__ = game;

  // El título, cuando están el juego y la fuente. Si aún no se sabe qué progreso toca (hay sesión y se está leyendo la
  // nube), sale ya, pero no deja pasar hasta saberlo
  const ready = new Promise<void>((ok) => void game.events.once(READY, () => ok()));
  void Promise.all([ready, o.font]).then(async () => {
    // Lo que quede por pintar en el otro hilo tarda menos que empezarlo aquí de cero; con un tope, por si se atasca
    await Promise.race([o.ahead.done, new Promise((r) => setTimeout(r, AHEAD_WAIT_MS))]);
    o.ahead.handOver(game);
    late.add([TitleScene]);
    game.scene.start('Title', accountReady ? {} : { account });
    // Barra con los botones del mando, siempre encima de los menús (se pone en cuanto llegue)
    game.scene.start('PadLegend');
    game.events.once(Phaser.Core.Events.POST_RENDER, () => void loadScenes(game, late).then(() => o.settled(() => title(game)?.untouched ?? false)));
  });
}

const title = (game: Phaser.Game) => (game.scene.isActive('Title') ? (game.scene.getScene('Title') as TitleScene) : undefined);

/**
 * En pantalla completa el navegador usa Esc para salir y el juego no lo recibe. En Chrome y Edge,
 * `navigator.keyboard.lock` deja que Esc llegue al juego (para salir de pantalla completa hay que mantenerlo pulsado).
 */
function lockEscapeInFullscreen(game: Phaser.Game) {
  type KeyboardLock = { lock?: (codes: string[]) => Promise<void>; unlock?: () => void };
  const kb = (navigator as Navigator & { keyboard?: KeyboardLock }).keyboard;
  if (!kb?.lock) return;
  game.scale.on(Phaser.Scale.Events.ENTER_FULLSCREEN, () => void kb.lock!(['Escape']).catch(() => undefined));
  game.scale.on(Phaser.Scale.Events.LEAVE_FULLSCREEN, () => kb.unlock?.());
}
