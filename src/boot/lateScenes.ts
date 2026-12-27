// Pantallas que llegan después del título. El juego arranca solo con el título; las demás se traen por detrás en cuanto se
// ve y se añaden aquí en su sitio. Mientras una no ha llegado, abrirla (`start`, `run`, `switch`) queda apuntado y se hace al llegar.
import type Phaser from 'phaser';
import { withTimeout } from '../data/offline';
import { reportError } from '../ui/errorScreen';
import { SCENE_ORDER, SCENES_ADDED } from './sceneOrder';

/** En el orden en que harán falta; cada grupo va en su fichero. */
const GROUPS = [() => import('./scenesMenu'), () => import('./scenesOther'), () => import('./scenesRun'), () => import('./scenesTower')];
/** Esperas entre intentos si un fichero no llega (ms). */
const RETRIES = [400, 1500, 4000];
/** Sin red y sin menú: cada cuánto se prueba otra vez (ms). */
const NO_NET_RETRY_MS = 4000;

type SceneClass = new () => Phaser.Scene;
type Manager = Record<'start' | 'run' | 'switch' | 'stop', (...a: unknown[]) => unknown>;

/** Escenas de antes → después, como se dibujan: el orden de siempre, con la barra del mando encima de todas. */
const rank = (s: Phaser.Scene): number => (s.sys.settings.key === 'PadLegend' ? Infinity : SCENE_ORDER.indexOf(s.sys.settings.key));

export class LateScenes {
  private game: Phaser.Game;
  /** Lo que ui/keyGuard.ts y ui/menuPointer.ts enganchan a cada escena cuando el juego está listo. */
  private hooks: (() => void)[];
  private missing = new Set<string>(SCENE_ORDER);
  private waiting: { key: string; go: () => void }[] = [];
  /** Se pide una pantalla que no ha llegado. */
  onWanted: () => void = () => undefined;

  constructor(game: Phaser.Game, hooks: (() => void)[]) {
    this.game = game;
    this.hooks = hooks;
    const m = game.scene as unknown as Manager;
    for (const op of ['start', 'run', 'switch'] as const) {
      const original = m[op];
      m[op] = (...a) => {
        const key = a[op === 'switch' ? 1 : 0];
        if (typeof key !== 'string' || !this.missing.has(key)) return original.apply(m, a);
        this.waiting.push({ key, go: () => original.apply(m, a) });
        this.onWanted();
        return m;
      };
    }
    // Cerrarla antes de que llegue anula lo apuntado
    const stop = m.stop;
    m.stop = (...a) => {
      this.waiting = this.waiting.filter((w) => w.key !== a[0]);
      return stop.apply(m, a);
    };
  }

  has(key: string): boolean {
    return !this.missing.has(key);
  }

  /** Hay alguna pedida que no ha llegado; se olvida (no se va a poder abrir). */
  giveUp(): boolean {
    const some = this.waiting.length > 0;
    this.waiting = [];
    return some;
  }

  /** Añade pantallas a un juego ya en marcha (nunca en mitad de un fotograma). */
  add(classes: readonly SceneClass[]) {
    const m = this.game.scene;
    const before = [...m.scenes];
    for (const c of classes) m.add('', c, false);
    const fresh = m.scenes.filter((s) => !before.includes(s));
    // Cada una en su sitio, sin mover las que ya estaban
    const all = before;
    for (const s of fresh) {
      const at = all.findIndex((o) => rank(o) > rank(s));
      all.splice(at < 0 ? all.length : at, 0, s);
    }
    // Los enganches recorren la lista de escenas una sola vez: se les da la de las nuevas
    m.scenes = fresh;
    try {
      this.hooks.forEach((h) => h());
    } finally {
      m.scenes = all;
    }
    for (const s of fresh) this.missing.delete(s.sys.settings.key);
    const ready = this.waiting.filter((w) => this.has(w.key));
    this.waiting = this.waiting.filter((w) => !this.has(w.key));
    ready.forEach((w) => w.go());
    this.game.events.emit(SCENES_ADDED);
  }
}

/** Trae los grupos que faltan, uno detrás de otro. Si alguno no llega, se vuelve a intentar cuando haga falta. */
export async function loadScenes(game: Phaser.Game, late: LateScenes): Promise<void> {
  const left = [...GROUPS];
  let running = false;
  const run = async () => {
    if (running || !left.length) return;
    running = true;
    try {
      for (let fails = 0; left.length; ) {
        try {
          late.add((await left[0]()).default);
          left.shift();
          fails = 0;
        } catch (err) {
          if (fails >= RETRIES.length) throw err;
          await new Promise((r) => setTimeout(r, RETRIES[fails++]));
        }
      }
    } catch (err) {
      // Sin red se sigue intentando con el título puesto (recargar sería perder la página); si la web responde, es que se
      // ha publicado otra versión y ese fichero ya no está
      if (!late.has('Menu')) {
        if (!(await webAnswers())) return void setTimeout(run, NO_NET_RETRY_MS);
        if (reloadOnce()) return;
      }
      if (late.giveUp() || !late.has('Menu')) reportError(game, err);
    } finally {
      running = false;
    }
  };
  late.onWanted = () => void run();
  await run();
}

/** ¿Contesta la web? (sin mirar la caché) */
async function webAnswers(): Promise<boolean> {
  try {
    return (await withTimeout(fetch(location.href, { method: 'HEAD', cache: 'no-store' }), 6000)).ok;
  } catch {
    return false;
  }
}

/** Vuelve a cargar la página una sola vez (en el título aún no se ha jugado nada, así que no se pierde nada). */
function reloadOnce(): boolean {
  const KEY = 'pokeisaacRecargada';
  try {
    if (sessionStorage.getItem(KEY)) return false;
    sessionStorage.setItem(KEY, '1');
  } catch {
    return false;
  }
  location.reload();
  return true;
}
