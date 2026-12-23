// Capturas de cada pantalla a 1920×1080 para revisarlas a ojo (se guardan en test-results/screens/).
// También comprueba que no hay errores en consola por el camino. El recorrido con teclado lo prueba flow.spec.ts.
import { test, expect } from '@playwright/test';
import { advance, collectErrors, game, mockPokeApi, press, toGame, waitGone, waitScene } from './helpers';

test.use({ viewport: { width: 1920, height: 1080 } });

const SCREENS: [string, string, object?][] = [
  ['Title', '01-titulo'], ['Menu', '02-menu'], ['Mode', '02b-modos'], ['Slots', '03-huecos', { mode: 'normal' }],
  ['Missions', '03b-misiones', { from: 'Slots', mode: 'normal' }], ['FirstStarter', '04-region', { slot: 0, mode: 'normal' }],
  ['Starter', '07-coleccion', { slot: 0, mode: 'normal' }], ['Gacha', '11-gacha'], ['Pokedex', '12-pokedex'], ['Upgrades', '13-mejoras'],
  ['Garden', '13b-huerto'], ['Settings', '14-ajustes'], ['Keys', '14c-teclas'], ['Legal', '14d-legal', { from: 'Menu' }],
];

test('capturas de todas las pantallas', async ({ page }) => {
  test.setTimeout(300_000);
  await mockPokeApi(page);
  const errors = collectErrors(page);
  const shot = (name: string) => page.screenshot({ path: `test-results/screens/${name}.png` });
  await toGame(page);
  await advance(page, 2); // que se vaya el cartel del piso
  await shot('08-partida');
  // Primer consejo del tutorial (Moverse): T lo cierra y queda guardado como visto
  await press(page, 't');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('pokeisaac.tutorial') ?? '{}').seen)).toContain('move');
  expect(await game(page, 'return g.tipObjects.length')).toBe(0);
  await press(page, 'Escape');
  await waitScene(page, 'Pause');
  await shot('09-pausa');
  await press(page, 'Escape');
  await waitGone(page, 'Pause');
  for (const [key, name, data] of SCREENS) {
    await page.evaluate(([k, d]) => {
      const g = (window as unknown as { __POKEISAAC__: Phaser.Game }).__POKEISAAC__;
      g.scene.getScenes(true).forEach((s) => s.scene.key !== 'PadLegend' && g.scene.stop(s.scene.key));
      g.scene.start(k as string, d as object);
    }, [key, data ?? {}] as const);
    await waitScene(page, key, 1500);
    await shot(name);
  }
  expect(errors, errors.join('\n')).toEqual([]);
});
