// T49: objetos activos nuevos y pociones de suelo en el navegador, sin errores en consola.
import { test, expect, type Page } from '@playwright/test';
import { advance, collectErrors, game, mockPokeApi, press, toGame, until } from './helpers';

test.use({ viewport: { width: 1920, height: 1080 } });

test('activos nuevos y pociones', async ({ page }) => {
  test.setTimeout(150_000);
  await mockPokeApi(page);
  const errors = collectErrors(page);
  await toGame(page);
  await advance(page, 1.2);

  // Poción de suelo: se coge (vuela al contador) y C la bebe
  await game(page, 'g.potions = 0; g.hp = 20; g.spawnLoot(g.current.id, g.player.x + 4, g.player.y, { kind: "potion" });');
  await until(page, 'g.potions === 1', 5);
  expect(await game(page, 'return g.bigHud.counts[3].text.text')).toBe('1');
  await press(page, 'c');
  await until(page, 'g.potions === 0', 5);
  expect((await game(page, 'return g.hp')) as number).toBeGreaterThan(20);
  await page.screenshot({ path: 'test-results/screens/34-pocion.png' });

  // Cada activo nuevo, cargado, con Espacio
  const use = async (id: string) => {
    await game(page, `g.active = { id: "${id}", charge: 9 };`);
    await press(page, 'Space');
    await advance(page, 0.3);
  };
  await game(page, 'g.hp = 20;');
  await use('pocion-activa');
  expect((await game(page, 'return g.hp')) as number).toBeGreaterThan(20);
  await use('caramelo-raro-activo');
  expect(await game(page, 'return g.dmgMul()')).toBe(2);
  await use('silbato');
  expect((await game(page, 'return g.invulnUntil - g.time.now')) as number).toBeGreaterThan(0);
  await game(page, 'g.spawnEnemies(3);');
  await advance(page, 0.8);
  await use('bomba-cebo');
  // En la sala de inicio el teletransporte no se gasta
  await use('teletransporte');
  expect(await game(page, 'return g.active.charge')).toBe(9);
  // Desde otra sala, vuelve a la de inicio
  // Sin minijefe ni guardián de la Mega Piedra: si les tocaba la sala de al lado, su presentación paraba el juego
  await game(page, 'g.minibossRoom = g.megaRoomId = undefined; const d = Object.values(g.current.doors)[0]; g.enemies.clear(true, true); g.cleared.add(g.current.id); g.transition(Object.keys(g.current.doors)[0]);');
  await advance(page, 1.5);
  await until(page, 'g.current.id !== g.floor.startId && !g.transitioning', 5);
  await advance(page, 0.5);
  await game(page, 'g.enemies.clear(true, true);');
  await use('teletransporte');
  await until(page, 'g.current.id === g.floor.startId', 5);
  await page.screenshot({ path: 'test-results/screens/35-activos.png' });

  // T52: coger los doce pasivos nuevos (y los que activan sus sinergias) no da errores. Con jefes vencidos, para que haya huecos
  const ids = [
    'mineral-evolutivo', 'cinta-experto', 'gafas-especiales', 'roca-del-rey', 'polvo-veloz', 'baya-lichi', 'seguro-debilidad',
    'bola-luminosa', 'cuerda-huida', 'hierba-mental', 'pua-toxica', 'piedra-lunar', 'garra-afilada', 'casco-dentado', 'panuelo-elegido',
  ];
  const got = (await game(
    page,
    `g.bossesBeaten = 9; const ids = ${JSON.stringify(ids)}; const pool = g.passivePool(); let n = 0;
     for (const id of ids) { const item = pool.find((i) => i.id === id); if (item) { g.gainItem({ kind: 'passive', item }); n++; } }
     return [n, g.synergies.length];`,
  )) as [number, number];
  expect(got[0]).toBe(ids.length);
  expect(got[1]).toBeGreaterThanOrEqual(5);

  expect(errors, errors.join('\n')).toEqual([]);
});
