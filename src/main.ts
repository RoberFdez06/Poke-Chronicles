import Phaser from 'phaser';
import { installAssist } from './ui/assistHooks';
import { installScreenFit } from './ui/screenFit';
import { installTouchSanity } from './ui/touchSanity';
import { initialWideWidth, installWideScreen } from './ui/wideScreen';
import { TitleScene } from './scenes/TitleScene';
import { MenuScene } from './scenes/MenuScene';
import { StarterScene } from './scenes/StarterScene';
import { GameScene } from './scenes/GameScene';
import { GachaScene } from './scenes/GachaScene';
import { SlotsScene } from './scenes/SlotsScene';
import { FirstStarterScene } from './scenes/FirstStarterScene';
import { ModeScene } from './scenes/ModeScene';
import { SettingsScene } from './scenes/SettingsScene';
import { PokedexScene } from './scenes/PokedexScene';
import { UpgradeScene } from './scenes/UpgradeScene';
import { MissionsScene } from './scenes/MissionsScene';
import { GardenScene } from './scenes/GardenScene';
import { RunDexScene } from './scenes/RunDexScene';
import { SummaryScene } from './scenes/SummaryScene';
import { HistoryScene } from './scenes/HistoryScene';
import { KeysScene } from './scenes/KeysScene';
import { ControlsScene } from './scenes/ControlsScene';
import { SecondChanceScene } from './scenes/SecondChanceScene';
import { PauseScene } from './scenes/PauseScene';
import { AccountScene } from './scenes/AccountScene';
import { BossIntroScene } from './scenes/BossIntroScene';
import { GymPuzzleScene } from './scenes/GymPuzzleScene';
import { FloorIntroScene } from './scenes/FloorIntroScene';
import { FinalPromptScene } from './scenes/FinalPromptScene';
import { RouteScene } from './scenes/RouteScene';
import { SlotSwapScene } from './scenes/SlotSwapScene';
import { ItemChoiceScene } from './scenes/ItemChoiceScene';
import { ConfirmScene } from './scenes/ConfirmScene';
import { FusionScene } from './scenes/FusionScene';
import { PadLegendScene } from './scenes/PadLegendScene';
import { SeedCodeScene } from './scenes/SeedCodeScene';
import { TowerDefenseMenuScene } from './scenes/TowerDefenseMenuScene';
import { TowerDefenseScene } from './scenes/TowerDefenseScene';
import { AdminScene } from './scenes/AdminScene';
import { SynergyBookScene } from './scenes/SynergyBookScene';
import { TutorTalkScene } from './scenes/TutorTalkScene';
import { LegalScene } from './scenes/LegalScene';
import { trackInput } from './ui/inputMode';
import { installKeyGuard } from './ui/keyGuard';
import { installMenuPointer } from './ui/menuPointer';
import { COLORS, hex, loadThemeFont, setLowFxProbe } from './ui/theme';
import { loadFx } from './data/save';
import { initAudio, playMusic, reloadAudioSettings } from './ui/audio';
import { initAccount } from './net/cloud';
import { refreshControls, touchOnlyDevice } from './data/controls';
import { boostedSize, mobileUi, parseFontPx, setMobileUi, viewportCssPerPx } from './ui/uiScale';
import { H, U } from './ui/layout';
import { PLACEHOLDER_SPRITE } from './data/offline';
import { installErrorScreen } from './ui/errorScreen';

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

// T42: caché persistente de PokeAPI, sprites y gritos (sirve lo ya visto al instante y sin conexión)
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => void navigator.serviceWorker.register('sw.js').catch(() => undefined));
}

// El audio se desbloquea con el primer clic, tecla o botón; la música empieza entonces
initAudio();
playMusic();

// La fuente pixel se carga antes de crear el juego (Phaser no espera a las fuentes al dibujar texto). A la vez se
// decide dónde se guarda (T45): invitado (memoria), cuenta (nube) o pruebas (navegador); luego se releen el
// volumen y las teclas de ese almacenamiento.
// Efectos bajos (N21): fundidos y fondos animados de los menús se apagan
setLowFxProbe(() => loadFx().low);

void Promise.all([loadThemeFont(), initAccount()]).then(() => {
  reloadAudioSettings();
  refreshControls();
  startGame();
});

function startGame() {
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
    // La primera escena es la que arranca; añade las nuevas (p. ej. GachaScene) al final
    // PauseScene va la última para dibujarse encima de la partida
    scene: [TitleScene, MenuScene, SlotsScene, StarterScene, GameScene, GachaScene, FirstStarterScene, ModeScene, SettingsScene, PokedexScene, UpgradeScene, MissionsScene, GardenScene, RunDexScene, SummaryScene, HistoryScene, KeysScene, BossIntroScene, GymPuzzleScene, FloorIntroScene, FinalPromptScene, RouteScene, SlotSwapScene, FusionScene, ItemChoiceScene, ConfirmScene, ControlsScene, SecondChanceScene, SeedCodeScene, PauseScene, AccountScene, PadLegendScene, TowerDefenseMenuScene, TowerDefenseScene, AdminScene, SynergyBookScene, LegalScene, TutorTalkScene],
  });
  installAssist(game);
  lockEscapeInFullscreen(game);
  // Teclas que no se quedan pilladas (foco, pestaña, pausa, cambio de escena) y ratón fiable en los menús
  installKeyGuard(game);
  installMenuPointer(game);
  // Móvil: dedos cuyo «touchend» se pierde no dejan punteros de Phaser pulsados; en vertical se pausa
  if (touchOnlyDevice()) installTouchSanity(game);
  // Pantalla completa automática en móvil y reajuste del lienzo al cambiar el tamaño real
  installScreenFit(game);
  installWideScreen(game);
  // T43: un error no deja el juego colgado: pantalla "Algo ha fallado" con vuelta al menú
  installErrorScreen(game);
  // Para las pruebas de navegador (npm run e2e): saber qué pantalla está activa
  (window as Window & { __POKEISAAC__?: Phaser.Game }).__POKEISAAC__ = game;
  // Barra con los botones del mando, siempre encima de los menús
  game.events.once(Phaser.Core.Events.READY, () => game.scene.start('PadLegend'));
}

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

