// T35: pantalla de Controles por secciones desde la pausa, y controles táctiles solo en móvil.
import { test, expect, type Page } from '@playwright/test';
import { activeScenes, advance, collectErrors, game, mockPokeApi, pick, press, toGame, until, waitGone, waitScene, waitSceneProp } from './helpers';

type Game = { touch?: { move: { x: number; y: number } }; player: { body: { velocity: { x: number; y: number } } } };
const gameProp = <T>(page: Page, f: (g: Game) => T) =>
  page.evaluate(
    (src) => {
      const g = (window as unknown as { __POKEISAAC__: { scene: { getScene(k: string): unknown } } }).__POKEISAAC__.scene.getScene('Game');
      return new Function('g', `return (${src})(g)`)(g);
    },
    f.toString(),
  ) as Promise<T>;

test.describe('PC', () => {
  test.use({ viewport: { width: 1920, height: 1080 } });

  test('Controles por secciones desde la pausa, con teclado; sin controles táctiles', async ({ page }) => {
    test.setTimeout(120_000);
    await mockPokeApi(page);
    const errors = collectErrors(page);
    await toGame(page);
    expect(await gameProp(page, (g) => g.touch === undefined)).toBe(true);
    await press(page, 'Escape');
    await waitScene(page, 'Pause');
    await pick(page, 'Pause', 'Controles');
    await waitScene(page, 'Controls');
    // Jugando con teclado: Teclado y Ratón (sin Mando ni Táctil; el supervisor enseña solo lo del dispositivo en uso)
    await waitSceneProp(page, 'Controls', 'tab', 0);
    expect(await page.evaluate(() => (window as unknown as { __POKEISAAC__: { scene: { getScene(k: string): { modes: string[] } } } }).__POKEISAAC__.scene.getScene('Controls').modes)).toEqual(['keyboard', 'mouse']);
    await press(page, 'ArrowRight');
    await waitSceneProp(page, 'Controls', 'tab', 1);
    await page.screenshot({ path: 'test-results/screens/21-controles.png' });
    await press(page, 'ArrowLeft');
    await waitSceneProp(page, 'Controls', 'tab', 0);
    // Esc cierra solo los Controles: la pausa sigue
    await press(page, 'Escape');
    await waitGone(page, 'Controls');
    expect(await activeScenes(page)).toContain('Pause');
    await press(page, 'Escape');
    await waitGone(page, 'Pause');
    expect(errors).toEqual([]);
  });
});

test.describe('Móvil', () => {
  test.use({ viewport: { width: 960, height: 540 }, hasTouch: true, isMobile: true });

  test('joysticks táctiles: el izquierdo mueve al Pokémon', async ({ page }) => {
    test.setTimeout(120_000);
    await mockPokeApi(page);
    const errors = collectErrors(page);
    await toGame(page);
    expect(await gameProp(page, (g) => g.touch !== undefined)).toBe(true);
    await page.screenshot({ path: 'test-results/screens/22-tactil.png' });
    // El joystick sale donde se pone el dedo, en la mitad izquierda y fuera de los botones; se arrastra hacia la derecha
    const box = (await page.locator('canvas').boundingBox())!;
    const at = (x: number, y: number) => [box.x + (x * box.width) / 1920, box.y + (y * box.height) / 1080] as const;
    const [sx, sy] = at(480, 640);
    const [ex, ey] = at(560, 640);
    await page.mouse.move(sx, sy);
    await page.mouse.down();
    await page.mouse.move(ex, ey, { steps: 4 });
    await until(page, 'g.player.body.velocity.x > 50');
    await page.mouse.up();
    await until(page, 'Math.abs(g.player.body.velocity.x) < 1');
    expect(errors).toEqual([]);
  });
});

test.describe('Móvil alargado (iPhone con la barra de Safari)', () => {
  test.use({ viewport: { width: 750, height: 340 }, hasTouch: true, isMobile: true });

  /** Centro de un botón en px CSS de la página (`path`: dónde está en `layout`, un BigLayout). */
  const spot = (page: Page, scene: string, path: string) =>
    page.evaluate(
      ([k, p]) => {
        const g = (window as unknown as { __POKEISAAC__: Phaser.Game }).__POKEISAAC__;
        const l = new Function('s', `return s.${p}`)(g.scene.getScene(k)) as { x: number; y: number; w: number; h: number };
        const css = g.scale.displaySize.width / g.scale.gameSize.width;
        const box = g.canvas.getBoundingClientRect();
        return { x: box.x + (l.x + l.w / 2 + (g.scale.gameSize.width - 1920) / 2) * css, y: box.y + (l.y + l.h / 2) * css };
      },
      [scene, path] as const,
    );
  const uses = (page: Page) => gameProp(page, (g) => (g as unknown as { dash: { uses: number } }).dash.uses);
  const COUNT = 'g.nShots = 0; const f = g.fireTear.bind(g); g.fireTear = (d, c) => { g.nShots++; g.lastDir = { x: d.x, y: d.y }; return f(d, c); }; g.casts = []; const c = g.castSlot.bind(g); g.castSlot = (i, t, d) => { g.casts.push([i, d && { x: d.x, y: d.y }]); return c(i, t, d); }';

  test('mover con la izquierda y atacar con la derecha: un toque dispara y arrastrando se apunta, también los poderes', async ({ page }) => {
    test.setTimeout(150_000);
    await mockPokeApi(page);
    const errors = collectErrors(page);
    await toGame(page);
    await until(page, 'g.bigHud && g.touch', 20);
    await game(page, COUNT);
    // En px CSS: el lienzo llena la ventana
    const box = (await page.locator('canvas').boundingBox())!;
    expect(box.height).toBeGreaterThan(330);
    const [x, y] = [box.x + 100, box.y + box.height - 60];
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 45, y, { steps: 4 });
    await until(page, 'g.player.body.velocity.x > 50');
    await page.mouse.up();
    await until(page, 'Math.abs(g.player.body.velocity.x) < 1');
    // Sin AUTO, un toque al botón grande ataca y no esquiva
    const before = await uses(page);
    const a = await spot(page, 'Game', 'bigHud.layout.attack');
    await page.touchscreen.tap(a.x, a.y);
    await until(page, 'g.nShots > 0', 5);
    expect(await uses(page)).toBe(before);
    // Arrastrándolo hacia arriba, dispara hacia arriba
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    await page.mouse.move(a.x, a.y - 40, { steps: 4 });
    await until(page, 'g.lastDir && g.lastDir.y < -0.95', 5);
    await page.mouse.up();
    // Un poder: se arrastra hacia la izquierda y sale al soltar; volviendo al centro no sale
    await game(page, "g.slotReady = [0, 0, 0, 0]; g.slots[0] = { id: 52, name: 'Ascuas', type: 'fire', power: 40, shape: 'bolt', cooldown: 900 }");
    await advance(page, 0.2);
    const p = await spot(page, 'Game', 'bigHud.layout.powers[0]');
    await page.mouse.move(p.x, p.y);
    await page.mouse.down();
    await page.mouse.move(p.x - 40, p.y, { steps: 4 });
    await advance(page, 0.2);
    expect(await game(page, 'return g.casts.length')).toBe(0);
    await page.mouse.up();
    await until(page, 'g.casts.length === 1', 5);
    expect(await game(page, 'return g.casts[0][0] === 0 && g.casts[0][1].x < -0.95')).toBe(true);
    await game(page, 'g.slotReady = [0, 0, 0, 0]');
    await page.mouse.move(p.x, p.y);
    await page.mouse.down();
    await page.mouse.move(p.x - 40, p.y, { steps: 4 });
    await page.mouse.move(p.x, p.y, { steps: 4 });
    await page.mouse.up();
    await advance(page, 0.3);
    expect(await game(page, 'return g.casts.length')).toBe(1);
    // La cámara va cerca de serie, pero sin perder al Pokémon
    await until(page, 'g.cameras.main.worldView.contains(g.player.x, g.player.y)');
    expect(errors).toEqual([]);
  });

  test('con AUTO, un toque al botón grande esquiva', async ({ page }) => {
    test.setTimeout(150_000);
    await mockPokeApi(page);
    await page.addInitScript(() => localStorage.setItem('pokeisaac.autoMode', JSON.stringify({ v: 2, mode: 'shoot', last: 'shoot' })));
    const errors = collectErrors(page);
    await toGame(page);
    await until(page, 'g.bigHud && g.touch', 20);
    const before = await uses(page);
    const a = await spot(page, 'Game', 'bigHud.layout.attack');
    await page.touchscreen.tap(a.x, a.y);
    await until(page, `g.dash.uses === ${before + 1}`, 5);
    expect(errors).toEqual([]);
  });

  test('colocar los botones: se arrastran desde la pausa y la partida los pone ahí', async ({ page }) => {
    test.setTimeout(150_000);
    await mockPokeApi(page);
    const errors = collectErrors(page);
    await toGame(page);
    await until(page, 'g.bigHud && g.touch', 20);
    const old = await spot(page, 'Game', 'bigHud.layout.attack');
    await press(page, 'Escape');
    await waitScene(page, 'Pause');
    await pick(page, 'Pause', 'Ajustes');
    await waitScene(page, 'Settings');
    await pick(page, 'Settings', 'buttons');
    await waitScene(page, 'TouchEdit');
    await page.screenshot({ path: 'test-results/screens/23-colocar-botones.png' });
    const a = await spot(page, 'TouchEdit', 'layout.attack');
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    await page.mouse.move(a.x - 60, a.y - 30, { steps: 5 });
    await advance(page, 0.1);
    await page.mouse.up();
    await advance(page, 0.1);
    // Con teclado o mando: Esc cierra (ya está guardado)
    await press(page, 'Escape');
    await waitGone(page, 'TouchEdit');
    await press(page, 'Escape');
    await waitGone(page, 'Settings');
    await press(page, 'Escape');
    await waitGone(page, 'Pause');
    const now = await spot(page, 'Game', 'bigHud.layout.attack');
    expect(Math.abs(now.x - old.x + 60)).toBeLessThan(3);
    expect(Math.abs(now.y - old.y + 30)).toBeLessThan(3);
    expect(errors).toEqual([]);
  });
});
