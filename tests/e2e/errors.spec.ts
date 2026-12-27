// Pantalla de error (T43): un fallo dentro de una escena no deja el juego colgado.
import { test, expect, type Page } from '@playwright/test';
import { activeScenes, mockPokeApi, press, toGame, toMenu, waitScene } from './helpers';

/** Hace que la escena falle en su próximo fotograma (y quita el fallo, para que vuelva a funcionar luego). */
const breakScene = (page: Page, key: string) =>
  page.evaluate((k) => {
    type S = { sys: { sceneUpdate: (...a: unknown[]) => void } };
    const s = (window as unknown as { __POKEISAAC__: { scene: { getScene(k: string): S } } }).__POKEISAAC__.scene.getScene(k);
    // Phaser llama a sys.sceneUpdate (el update de la escena) en cada fotograma
    const original = s.sys.sceneUpdate;
    s.sys.sceneUpdate = () => {
      s.sys.sceneUpdate = original;
      throw new Error('Fallo de prueba en ' + k);
    };
  }, key);

test('un error saca "Algo ha fallado" y se vuelve al menú (teclado y ratón)', async ({ page }) => {
  test.setTimeout(90_000);
  await mockPokeApi(page);
  await page.goto('/');
  await waitScene(page, 'Title', 2500);
  await toMenu(page);
  await press(page, 'Enter');
  await waitScene(page, 'Mode');
  await press(page, 'Enter');
  await waitScene(page, 'Slots');

  // Teclado: Enter sobre "Volver al menú"
  await breakScene(page, 'Slots');
  const dialog = page.getByRole('alertdialog');
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('Algo ha fallado');
  await expect(dialog).toContainText('Fallo de prueba en Slots');
  await page.screenshot({ path: 'test-results/screens/19-error.png' });
  await press(page, 'Enter');
  await expect(dialog).toHaveCount(0);
  await waitScene(page, 'Menu');
  // El juego sigue vivo: el menú responde
  await press(page, 'Enter');
  await waitScene(page, 'Mode');
  await press(page, 'Enter');
  await waitScene(page, 'Slots');
  expect(await activeScenes(page)).toContain('Slots');

  // Ratón: clic en "Volver al menú"
  await breakScene(page, 'Slots');
  await expect(dialog).toBeVisible();
  await page.getByRole('button', { name: 'Volver al menú' }).click();
  await expect(dialog).toHaveCount(0);
  await waitScene(page, 'Menu');
});

test('si la pantalla rota sigue fallando, se vuelve al menú sin recargar la página', async ({ page }) => {
  test.setTimeout(120_000);
  await mockPokeApi(page);
  await toGame(page);
  // La partida falla en todos sus fotogramas, como cuando buscaba una sala que ya no existe
  await page.evaluate(() => {
    (window as unknown as { sinRecargar: boolean }).sinRecargar = true;
    const g = (window as unknown as { __POKEISAAC__: Phaser.Game }).__POKEISAAC__.scene.getScene('Game') as unknown as { current: unknown };
    g.current = { id: 99, group: 9 };
  });
  await expect(page.getByRole('alertdialog')).toBeVisible();
  await page.getByRole('button', { name: 'Volver al menú' }).click();
  await waitScene(page, 'Menu');
  expect(await page.evaluate(() => (window as unknown as { sinRecargar?: boolean }).sinRecargar)).toBe(true);
  expect(await activeScenes(page)).not.toContain('Game');
  // La partida sigue guardada y se puede continuar
  await press(page, 'Enter');
  await waitScene(page, 'Mode');
  await press(page, 'Enter');
  await waitScene(page, 'Slots');
  await press(page, 'Enter');
  await page.waitForTimeout(400);
  await press(page, 'Enter'); // «Continuar esta»
  await waitScene(page, 'Game');
});
