// Sin conexión (T42): PokeAPI, sprites y SpriteCollab cortados. El juego tiene que poder empezar una partida con
// los datos de public/data/offline/ y avisar con una tarjeta, sin quedarse en "Cargando…".
import { test, expect } from '@playwright/test';
import { game as run, toGame, until, useLocalSave } from './helpers';

test.use({ viewport: { width: 1920, height: 1080 } });

test('sin conexión: se juega con los datos guardados y se avisa', async ({ page }) => {
  test.setTimeout(180_000);
  await useLocalSave(page);
  await page.route(/pokeapi\.co|raw\.githubusercontent\.com/, (route) => route.abort('internetdisconnected'));
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => {
    // Los recursos que no cargan son lo esperado aquí
    if (m.type() === 'error' && !/Failed to load resource|ERR_|status of 404/.test(m.text())) errors.push(m.text());
  });

  await toGame(page, 200);

  type Item = { text?: string; list?: Item[] };
  type G = { player?: { active: boolean }; bossName: string; children: { list: Item[] } };
  const game = () => page.evaluate(() => {
    const g = (window as unknown as { __POKEISAAC__: { scene: { getScene(k: string): G } } }).__POKEISAAC__.scene.getScene('Game');
    // El aviso puede salir en una tarjeta suelta o en la franja de avisos de la interfaz grande: se busca su texto
    const says = (list: Item[]): boolean => list.some((o) => /Sin conexión/.test(o.text ?? '') || (!!o.list && says(o.list)));
    return { playing: !!g.player?.active, boss: g.bossName, warned: says(g.children.list) };
  });
  await expect.poll(async () => (await game()).playing, { timeout: 20_000 }).toBe(true);
  const st = await game();
  expect(st.boss).toBeTruthy();
  await expect.poll(async () => (await game()).warned, { timeout: 20_000, message: 'aviso de «Sin conexión»' }).toBe(true);
  await page.screenshot({ path: 'test-results/screens/18-sin-conexion.png' });
  // Nadie sin dibujo, tampoco en los pisos siguientes (cada piso vuelve a abrir la misma pantalla)
  const noArt = () => run(page, "return [g.playerKey, g.bossKey, ...[...g.foeKinds, ...g.summonKinds, g.minibossKind, g.guardianKind].filter(Boolean).map((k) => k.key)].filter((k) => !g.textures.exists(k + '-front'))");
  expect(await noArt()).toEqual([]);
  for (const floor of [2, 3]) {
    await run(page, 'g.descendBy(null)');
    await until(page, `g.player?.active && g.floorNum === ${floor} && !g.transitioning`, 40);
    expect(await noArt(), `dibujos del piso ${floor}`).toEqual([]);
  }
  expect(errors).toEqual([]);
});
