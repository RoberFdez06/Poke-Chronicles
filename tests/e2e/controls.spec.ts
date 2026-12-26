// T35: pantalla de Controles por secciones desde la pausa, y controles táctiles solo en móvil.
import { test, expect, type Page } from '@playwright/test';
import { activeScenes, collectErrors, mockPokeApi, pick, press, toGame, until, waitGone, waitScene, waitSceneProp } from './helpers';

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
