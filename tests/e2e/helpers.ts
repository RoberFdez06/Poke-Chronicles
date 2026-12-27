// Ayudas de las pruebas en navegador: PokeAPI falsa, saber qué pantalla está activa y recoger errores de consola.
import { expect, type Page } from '@playwright/test';
import { BIG_HUD } from '../../src/data/hudBig';

/** PNG de 1 × 1 transparente: vale para todos los sprites. */
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
);
const SPRITE = 'https://pokeapi.test/sprite.png';

const idOf = (url: string) => Number(url.replace(/\/$/, '').split('/').pop());

const pokemon = (id: number) => ({
  id,
  name: `poke${id}`,
  types: [{ type: { name: id % 2 ? 'fire' : 'water' } }],
  sprites: { front_default: SPRITE, back_default: SPRITE, front_shiny: SPRITE, back_shiny: SPRITE, other: { 'official-artwork': { front_default: SPRITE } } },
  stats: ['hp', 'attack', 'defense', 'special-attack', 'special-defense', 'speed'].map((name) => ({ base_stat: 70, stat: { name } })),
  cries: { latest: null },
  abilities: [{ ability: { name: id % 2 ? 'blaze' : 'torrent' }, is_hidden: false, slot: 1 }, { ability: { name: 'solar-power' }, is_hidden: true, slot: 3 }],
  moves: [],
});

/**
 * Modo local de pruebas (T45): el progreso va al localStorage del navegador como antes de las cuentas, así las
 * pruebas pueden leerlo y no se conecta a Firebase. El tutorial de cada modo consta como ya ofrecido: si no, la primera
 * vez sale antes de los huecos («Primera vez») y las pruebas que van derechas a una partida se quedan en él. La prueba que
 * quiera verlo, que borre `pokeisaac.tutorial`.
 */
export const useLocalSave = (page: Page) =>
  page.addInitScript(() => {
    localStorage.setItem('pokeisaac.dev.local', '1');
    if (localStorage.getItem('pokeisaac.tutorial') === null) {
      localStorage.setItem('pokeisaac.tutorial', JSON.stringify({ seen: [], off: false, practice: ['normal', 'waves', 'endless', 'bossrush', 'tower', 'daily', 'code', 'towerdef'] }));
    }
  });

/** Responde a PokeAPI y a los sprites con datos falsos (las pruebas no dependen de internet). */
export async function mockPokeApi(page: Page) {
  await useLocalSave(page);
  // Sin el fichero compacto, el juego pregunta a PokeAPI (aquí, la falsa)
  await page.route(/\/data\/pokedata\.json/, (route) => route.fulfill({ status: 404, body: '' }));
  await page.route('https://pokeapi.co/**', async (route) => {
    const url = route.request().url();
    let body: unknown = {};
    if (/\/pokemon\/\d+/.test(url)) body = pokemon(idOf(url));
    else if (/\/pokemon-species\/\d+/.test(url)) {
      const id = idOf(url);
      body = {
        name: `poke${id}`,
        names: [{ name: `Poke${id}`, language: { name: 'es' } }],
        evolution_chain: { url: 'https://pokeapi.co/api/v2/evolution-chain/1/' },
      };
    } else if (url.includes('/evolution-chain/')) {
      body = { chain: { species: { name: 'x', url: 'https://pokeapi.co/api/v2/pokemon-species/99999/' }, evolves_to: [] } };
    } else if (url.includes('/type/')) body = { moves: [{ name: 'ember', url: 'https://pokeapi.co/api/v2/move/52/' }] };
    else if (url.includes('/move/')) {
      body = { id: 52, name: 'ember', names: [{ name: 'Ascuas', language: { name: 'es' } }], type: { name: 'fire' }, power: 40 };
    }
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body), headers: { 'access-control-allow-origin': '*' } });
  });
  for (const pattern of ['https://pokeapi.test/**', 'https://raw.githubusercontent.com/**']) {
    await page.route(pattern, (route) => {
      // Con REAL_SPRITES=1 se descargan de verdad los sprites de SpriteCollab (para revisar capturas)
      if (process.env.REAL_SPRITES && route.request().url().includes('/PMDCollab/')) return route.continue();
      // Sin sprite de SpriteCollab: el juego usa el de PokeAPI (aquí, un PNG de 1 px)
      if (route.request().url().endsWith('.xml')) return route.fulfill({ status: 404, body: '' });
      return route.fulfill({ status: 200, contentType: 'image/png', body: PNG, headers: { 'access-control-allow-origin': '*' } });
    });
  }
}

/** Errores de consola y de página: las pruebas fallan si hay alguno. */
export function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (m) => {
    // Un 404 de recurso es normal: los Pokémon sin sprite en SpriteCollab usan el de PokeAPI
    if (m.type() === 'error' && !m.text().includes('status of 404')) errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(String(e)));
  return errors;
}

/** Pantallas (escenas) activas ahora mismo. */
export function activeScenes(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const g = (window as unknown as { __POKEISAAC__?: { scene: { getScenes(active: boolean): { scene: { key: string } }[] } } }).__POKEISAAC__;
    return g ? g.scene.getScenes(true).map((s) => s.scene.key) : [];
  });
}

/**
 * Adelanta el juego `sec` segundos sin dibujar, o hasta que se cumpla `until` (código con `g` = la partida y `game` = el
 * Phaser.Game). Sin tarjeta gráfica el juego va a 4-10 fotogramas por segundo y su reloj, a cámara lenta: una intro de 5 s
 * tardaba más de un minuto y las pruebas fallaban por tiempo sin que hubiera ningún fallo.
 */
export async function advance(page: Page, sec: number, until = ''): Promise<boolean> {
  // Phaser llega un poco después que la página (boot/startGame.ts)
  await page.waitForFunction(() => (window as unknown as { __POKEISAAC__?: Phaser.Game }).__POKEISAAC__?.isRunning);
  return page.evaluate(
    async ([s, code]) => {
      const game = (window as unknown as { __POKEISAAC__: Phaser.Game }).__POKEISAAC__;
      const cond = code ? (new Function('g', 'game', `return !!(${code})`) as (g: unknown, game: Phaser.Game) => boolean) : null;
      const done = () => !!cond && cond(game.scene.getScene('Game'), game);
      const r = game.renderer as unknown as Record<string, unknown>;
      const loop = game.loop as unknown as { time: number; lastTime: number; _target: number; forceSetTimeOut: boolean; step(t: number): void; raf: { stop(): void; start(f: (t: number) => void, b: boolean, n: number): void } };
      const keys = ['preRender', 'render', 'postRender'] as const;
      loop.raf.stop();
      keys.forEach((k) => (r[k] = () => undefined));
      let t = loop.lastTime;
      let ok = done();
      for (let i = 0; !ok && i < s * 60; i++) {
        t += 1000 / 60;
        loop.step(t);
        if (i % 20 === 19) await new Promise((x) => setTimeout(x));
        if (i % 5 === 4) ok = done();
      }
      keys.forEach((k) => delete r[k]);
      // Un fotograma de verdad para acabar: Phaser decide qué botón queda encima por el orden en que se pintó lo último, y
      // sin nada pintado el ratón le daba al fondo del menú
      t += 1000 / 60;
      loop.step(t);
      // El reloj sigue desde donde se ha quedado: si volviera a la hora real iría hacia atrás, y los menús esperan un
      // momento (según ese reloj) antes de hacer caso a una pulsación
      const off = t - performance.now();
      loop.raf.start((now) => loop.step(now + off), loop.forceSetTimeOut, loop._target);
      return ok;
    },
    [sec, until] as const,
  );
}

/** Ejecuta código en la partida (`g` = GameScene). */
export const game = (page: Page, code: string): Promise<unknown> =>
  page.evaluate((c) => {
    const g = (window as unknown as { __POKEISAAC__: Phaser.Game }).__POKEISAAC__.scene.getScene('Game');
    return new Function('g', c)(g) as unknown;
  }, code);

/** Espera (adelantando el juego, como mucho `sec` segundos) a que `code` sea cierto en la partida. */
export async function until(page: Page, code: string, sec = 8) {
  for (let i = 0; i < 5; i++) {
    if (await advance(page, sec / 5, code)) return;
    await page.waitForTimeout(100);
  }
  throw new Error(`No se cumple: ${code}`);
}

/** Espera a que una pantalla esté activa (y deja pasar el fundido y el margen de entrada). */
export async function waitScene(page: Page, key: string, settleMs = 500) {
  await expect
    .poll(async () => {
      await advance(page, 1, `game.scene.isActive('${key}')`);
      return activeScenes(page);
    }, { timeout: 30_000, message: `pantalla ${key}` })
    .toContain(key);
  // La partida está activa mientras carga los Pokémon del piso: aún no hay jugador
  if (key === 'Game') await until(page, 'g.player?.active', 20);
  await page.waitForTimeout(Math.min(settleMs, 500));
  await advance(page, settleMs / 1000);
}

/** Espera a que una pantalla se cierre. */
export const waitGone = (page: Page, key: string) => until(page, `!game.scene.isActive('${key}')`);

/** Pulsa una tecla y espera a que el juego la lea en su update() (dos fotogramas). */
export async function press(page: Page, key: string, times = 1) {
  for (let i = 0; i < times; i++) {
    await page.keyboard.press(key);
    await waitFrames(page);
    await page.waitForTimeout(60);
  }
}

/** Va a la opción `label` de un menú (en Ajustes, el id de la fila) con `down` y la elige con `ok`: así da igual en qué puesto esté. */
export async function pick(page: Page, scene: 'Menu' | 'Pause' | 'Settings', label: string, down = () => press(page, 'ArrowDown'), ok = () => press(page, 'Enter')) {
  const at = () =>
    page.evaluate(
      ([k, l]) => {
        const sc = (window as unknown as { __POKEISAAC__: Phaser.Game }).__POKEISAAC__.scene.getScene(k) as unknown as { items?: { label: string }[]; list?: string[]; selected: number; menu?: { labels: string[]; selected: number } };
        const labels = sc.menu ? sc.menu.labels : (sc.list ?? (sc.items ?? []).map((i) => i.label));
        return { i: labels.indexOf(l), sel: sc.menu ? sc.menu.selected : sc.selected };
      },
      [scene, label] as const,
    );
  for (let n = 0; n < 20; n++) {
    const p = await at();
    if (p.i < 0) throw new Error(`No hay «${label}» en ${scene}`);
    if (p.i === p.sel) return ok();
    await down();
  }
  throw new Error(`No se llega a «${label}» en ${scene}`);
}

/** Clic en coordenadas del juego (960 × 640). */
export async function clickAt(page: Page, x: number, y: number) {
  const box = await page.locator('canvas').boundingBox();
  if (!box) throw new Error('sin canvas');
  await page.mouse.click(box.x + (x * box.width) / 960, box.y + (y * box.height) / 640);
  await page.waitForTimeout(150);
}

export const runSaved = (page: Page, slot: number) =>
  page.evaluate((s) => {
    const raw = localStorage.getItem(`pokeisaac.run.${s}`);
    return raw ? (JSON.parse(raw) as { version: number; floor: number }) : null;
  }, slot);

/** Espera a que una propiedad de una escena tenga un valor (p. ej. el paso de FirstStarter). */
export async function waitSceneProp(page: Page, key: string, prop: string, value: unknown, settleMs = 400) {
  await until(page, `game.scene.getScene('${key}')?.['${prop}'] === ${JSON.stringify(value)}`, 20);
  await page.waitForTimeout(settleMs);
}

/** Del título a la primera partida (modo Normal, Kanto, inicial del medio) con el teclado. */
export async function toGame(page: Page, settleMs = 3500) {
  await page.goto('/');
  await waitScene(page, 'Title', 1500);
  await toMenu(page);
  await press(page, 'Enter');
  await waitScene(page, 'Mode');
  await press(page, 'Enter');
  await firstRun(page, settleMs);
}

/** De los huecos vacíos a la primera partida, con el teclado. */
export async function firstRun(page: Page, settleMs = 3500) {
  await waitScene(page, 'Slots');
  await press(page, 'Enter');
  await waitScene(page, 'FirstStarter');
  await press(page, 'Enter');
  await waitSceneProp(page, 'FirstStarter', 'step', 'starter');
  await press(page, 'Enter');
  await waitScene(page, 'Game', settleMs);
}

// --- Mando simulado (T29): Playwright no tiene mando, así que se cambia navigator.getGamepads por uno falso ---

/** Botones del mando estándar (como en Phaser): A, B, X, Y, LB, RB, LT, RT, Select, Start y la cruceta. */
export const PAD = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, SELECT: 8, START: 9, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 } as const;

/** Antes de cargar la página: un mando conectado que las pruebas mueven con padPress / padAxes. */
export const useFakePad = (page: Page) =>
  page.addInitScript(() => {
    const buttons = Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 }));
    const pad = { id: 'Mando de prueba (STANDARD GAMEPAD)', index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons, vibrationActuator: null };
    (window as unknown as { __pad: typeof pad }).__pad = pad;
    Object.defineProperty(navigator, 'getGamepads', { value: () => [pad, null, null, null], configurable: true });
    window.addEventListener('load', () => {
      const ev = new Event('gamepadconnected') as Event & { gamepad: typeof pad };
      ev.gamepad = pad;
      window.dispatchEvent(ev);
    });
  });

/** Espera a que el juego dibuje `n` fotogramas más (el mando se lee por sondeo, una vez por fotograma). */
export async function waitFrames(page: Page, n = 2) {
  const frame = () => page.evaluate(() => (window as unknown as { __POKEISAAC__: Phaser.Game }).__POKEISAAC__.loop.frame);
  const start = await frame();
  await expect.poll(frame, { timeout: 10_000, intervals: [30] }).toBeGreaterThanOrEqual(start + n);
}

/** Pulsa y suelta un botón del mando simulado (pulsado un fotograma, suelto dos). */
export async function padPress(page: Page, button: number, times = 1) {
  for (let i = 0; i < times; i++) {
    await page.evaluate((b) => {
      const p = (window as unknown as { __pad: { buttons: { pressed: boolean; value: number }[]; timestamp: number } }).__pad;
      p.buttons[b].pressed = true;
      p.buttons[b].value = 1;
      p.timestamp = performance.now();
    }, button);
    // Pulsado un solo fotograma (como un toque rápido): si no, la pantalla siguiente lo vería aún pulsado
    await waitFrames(page, 1);
    await page.evaluate((b) => {
      const p = (window as unknown as { __pad: { buttons: { pressed: boolean; value: number }[]; timestamp: number } }).__pad;
      p.buttons[b].pressed = false;
      p.buttons[b].value = 0;
      p.timestamp = performance.now();
    }, button);
    await waitFrames(page);
  }
}

/** Mueve los sticks del mando simulado: [izq. x, izq. y, der. x, der. y]. */
export const padAxes = (page: Page, axes: [number, number, number, number]) =>
  page.evaluate((a) => {
    const p = (window as unknown as { __pad: { axes: number[]; timestamp: number } }).__pad;
    p.axes.splice(0, 4, ...a);
    p.timestamp = performance.now();
  }, axes);

// --- Ratón (T29): clic sobre un texto de la pantalla, esté donde esté (cámaras con zoom y bandas incluidas) ---

/**
 * Hace clic en el centro del primer texto de la escena `key` que contiene `label` (también dentro de contenedores); si alguno
 * está dentro de un contenedor que se pulsa (un cuadro o un botón), en ese.
 * `cam`: nombre de la cámara que lo pinta (en la partida, el HUD va en la cámara 'hud').
 */
export async function clickText(page: Page, key: string, label: string, cam = '') {
  const pos = await page.evaluate(
    ([k, l, cn]) => {
      const g = (window as unknown as { __POKEISAAC__: Phaser.Game }).__POKEISAAC__;
      const sc = g.scene.getScene(k);
      const all: Phaser.GameObjects.GameObject[] = [];
      const walk = (list: Phaser.GameObjects.GameObject[]) =>
        list.forEach((o) => {
          all.push(o);
          if ((o as Phaser.GameObjects.Container).list) walk((o as Phaser.GameObjects.Container).list);
        });
      walk(sc.children.list);
      const found = all.filter((o) => o.type === 'Text' && (o as Phaser.GameObjects.Text).visible && (o as Phaser.GameObjects.Text).text.includes(l)) as Phaser.GameObjects.Text[];
      const t = found.find((o) => o.parentContainer?.input) ?? found[0];
      if (!t) return null;
      const b = t.getBounds();
      const cam = (cn && sc.cameras.getCamera(cn)) || sc.cameras.main;
      const sx = (b.centerX - cam.worldView.x) * cam.zoom + cam.x;
      const sy = (b.centerY - cam.worldView.y) * cam.zoom + cam.y;
      return { x: sx / g.scale.width, y: sy / g.scale.height };
    },
    [key, label, cam] as const,
  );
  if (!pos) throw new Error(`No hay texto "${label}" en ${key}`);
  const box = await page.locator('canvas').boundingBox();
  if (!box) throw new Error('sin canvas');
  await page.mouse.click(box.x + pos.x * box.width, box.y + pos.y * box.height);
  await page.waitForTimeout(200);
}

/** Clic en el botón de pausa de la partida, con la interfaz grande (la de por defecto). */
export async function clickPause(page: Page) {
  const w = await page.evaluate(() => (window as unknown as { __POKEISAAC__: Phaser.Game }).__POKEISAAC__.scale.width);
  const box = (await page.locator('canvas').boundingBox())!;
  const b = BIG_HUD.pause;
  // El HUD se diseña en 1920 de ancho y va centrado si el lienzo es más ancho
  await page.mouse.click(box.x + ((b.x + b.w / 2 + (w - 1920) / 2) * box.width) / w, box.y + ((b.y + b.h / 2) * box.height) / 1080);
  await page.waitForTimeout(200);
}

/** Textos visibles de una pantalla (para escribir las pruebas). */
export const sceneTexts = (page: Page, key: string) =>
  page.evaluate((k) => {
    const sc = (window as unknown as { __POKEISAAC__: Phaser.Game }).__POKEISAAC__.scene.getScene(k);
    const out: string[] = [];
    const walk = (list: Phaser.GameObjects.GameObject[]) =>
      list.forEach((o) => {
        if (o.type === 'Text' && (o as Phaser.GameObjects.Text).visible) out.push((o as Phaser.GameObjects.Text).text);
        if ((o as Phaser.GameObjects.Container).list) walk((o as Phaser.GameObjects.Container).list);
      });
    walk(sc.children.list);
    return out;
  }, key);

/**
 * Del título al menú. El título tiene portada (para activar el sonido), intro y "pulsa para empezar": se repite la
 * entrada (`act`: tecla, clic o botón) hasta que sale el menú.
 */
export async function toMenu(page: Page, act: () => Promise<void> = () => press(page, 'Enter')) {
  for (let i = 0; i < 12 && !(await activeScenes(page)).includes('Menu'); i++) {
    await act();
    await page.waitForTimeout(200);
    await advance(page, 0.6);
  }
  await waitScene(page, 'Menu', 1200);
}
