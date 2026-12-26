// Poder nuevo con las 4 ranuras llenas: se elige ranura en SlotSwap y se recoge en el acto (antes tardaba ~1,2 s y
// se volvía a abrir la pantalla, porque pickItem miraba el enfriamiento que la propia elección acababa de poner).
import { test, expect } from '@playwright/test';
import { activeScenes, advance, mockPokeApi, press, toGame, waitScene } from './helpers';

test.use({ viewport: { width: 1920, height: 1080 } });

test('con las ranuras llenas, el poder elegido se recoge al momento', async ({ page }) => {
  test.setTimeout(120_000);
  await mockPokeApi(page);
  await toGame(page);
  await page.waitForTimeout(1500);
  await page.evaluate(() => {
    const g = (window as any).__POKEISAAC__.scene.getScene('Game');
    const mv = (n: string) => ({ id: 1, name: n, type: 'fire', power: 40, shape: 'bolt', cooldown: 900 });
    g.slots = [mv('a'), mv('b'), mv('c'), mv('d')];
    g.spawnPickup(g.current.id, g.player.x + 200, g.player.y, { kind: 'move', move: mv('nuevo') });
  });
  await page.waitForTimeout(300);
  await page.evaluate(() => {
    const g = (window as any).__POKEISAAC__.scene.getScene('Game');
    const s = g.pickups.getChildren().find((c: any) => c.active && c.getData('item')?.move?.name === 'nuevo');
    g.player.body.reset(s.x, s.y);
    (window as any).__opens = [];
    const ask = g.askSlot.bind(g);
    g.askSlot = (...a: unknown[]) => { const v = ask(...a); (window as any).__opens.push([Math.round(g.time.now), v]); return v; };
  });
  await waitScene(page, 'SlotSwap', 900);
  await press(page, 'Enter'); // ranura 1
  // Medio segundo de partida como mucho (el fallo tardaba 1,2 s)
  expect(await advance(page, 0.5, "g.slots[0].name === 'nuevo' && !g.pickups.getChildren().some((c) => c.active && c.getData('item')?.move?.name === 'nuevo')"), 'se recoge enseguida').toBe(true);
  expect(await page.evaluate(() => (window as any).__opens.length), 'la pantalla de cambio se abre una vez').toBe(1);
  expect(await page.evaluate(() => (window as any).__POKEISAAC__.scene.getScene('Game').slots[0].name)).toBe('nuevo');
  expect(await activeScenes(page)).not.toContain('SlotSwap');
});
