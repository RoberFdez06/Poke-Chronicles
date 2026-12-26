// Recorrido completo solo con mando (T29), con un mando simulado (navigator.getGamepads falso): título → menú →
// huecos → primer inicial → modo → partida → moverse y disparar con los sticks → pausa (Start) → salir y guardar →
// continuar, y B para volver en cada pantalla. Sin teclado ni ratón. Falla si hay errores en consola.
import { test, expect, type Page } from '@playwright/test';
import { activeScenes, collectErrors, mockPokeApi, PAD, padAxes, padPress, pick, runSaved, toMenu, until, useFakePad, waitGone, waitScene, waitSceneProp } from './helpers';

test('con mando: se juega, se guarda, se continúa y B vuelve atrás', async ({ page }) => {
  test.setTimeout(240_000);
  await mockPokeApi(page);
  await useFakePad(page);
  const errors = collectErrors(page);
  await page.goto('/');
  await waitScene(page, 'Title', 1500);
  await toMenu(page, () => padPress(page, PAD.A));

  // Menú → Modos y B vuelve
  await padPress(page, PAD.A);
  await waitScene(page, 'Mode');
  await padPress(page, PAD.B);
  await waitScene(page, 'Menu');

  // Primera partida: modos (la cruceta cambia de tarjeta y vuelve) → hueco → región (B vuelve a los huecos) → inicial
  await padPress(page, PAD.A);
  await waitScene(page, 'Mode');
  await padPress(page, PAD.RIGHT);
  await waitSceneProp(page, 'Mode', 'selected', 1);
  await padPress(page, PAD.LEFT);
  await waitSceneProp(page, 'Mode', 'selected', 0);
  await padPress(page, PAD.A); // Normal
  await waitScene(page, 'Slots');
  await padPress(page, PAD.A);
  await waitScene(page, 'FirstStarter');
  await padPress(page, PAD.B);
  await waitScene(page, 'Slots');
  await padPress(page, PAD.A);
  await waitScene(page, 'FirstStarter');
  await padPress(page, PAD.A); // Kanto
  await waitSceneProp(page, 'FirstStarter', 'step', 'starter');
  await padPress(page, PAD.A); // inicial del medio
  await waitScene(page, 'Game', 3000);

  // Stick izquierdo: se mueve; stick derecho: dispara
  await padAxes(page, [1, 0, 0, 0]);
  await until(page, 'g.player.body.velocity.x > 50');
  await padAxes(page, [0, 0, 0, -1]);
  await until(page, 'g.shots.countActive(true) > 0');
  await until(page, 'Math.abs(g.player.body.velocity.x) < 1');
  await padAxes(page, [0, 0, 0, 0]);
  expect(await runSaved(page, 0)).not.toBeNull();

  // Start pausa y B reanuda; luego Start → cruceta hasta "Salir y guardar" → A
  await padPress(page, PAD.START);
  await waitScene(page, 'Pause');
  await padPress(page, PAD.B);
  await waitGone(page, 'Pause');
  await page.waitForTimeout(400);
  await padPress(page, PAD.START);
  await waitScene(page, 'Pause');
  await pick(page, 'Pause', 'Salir y guardar', () => padPress(page, PAD.DOWN), () => padPress(page, PAD.A));
  // N23 (arreglado): la A aún pulsada al llegar al menú ya no cuenta como otra pulsación
  await waitScene(page, 'Menu');
  expect(await runSaved(page, 0)).not.toBeNull();

  // Modos → Normal → hueco ocupado → diálogo; B lo cierra; A → Continuar
  await padPress(page, PAD.A);
  await waitScene(page, 'Mode');
  await padPress(page, PAD.A);
  await waitScene(page, 'Slots');
  await padPress(page, PAD.A);
  await page.waitForTimeout(300);
  await padPress(page, PAD.B);
  await page.waitForTimeout(300);
  expect(await activeScenes(page)).toContain('Slots');
  await padPress(page, PAD.A);
  await page.waitForTimeout(300);
  await padPress(page, PAD.A); // Continuar
  await waitScene(page, 'Game', 2500);
  expect(await activeScenes(page)).not.toContain('Slots');

  expect(errors, errors.join('\n')).toEqual([]);
});
