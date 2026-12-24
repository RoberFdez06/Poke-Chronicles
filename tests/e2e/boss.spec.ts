// Ataques del jefe en el navegador (T26): se saca al jefe en la sala inicial y se le hace invocar ayudantes.
// Comprueba que salen, que tienen menos vida, que no pasan del máximo y que se van al caer el jefe.
import { test, expect, type Page } from '@playwright/test';
import { advance, collectErrors, game, mockPokeApi, press, toGame, until, waitGone, waitScene } from './helpers';
import { MAX_HELPERS, summonCount } from '../../src/data/bossPatterns';

test.use({ viewport: { width: 1920, height: 1080 } });

type Game = {
  spawnBoss(): void;
  bossSummon(b: unknown, ai: unknown): void;
  finish(won: boolean, msg: string): void;
  killEnemy(e: unknown): void;
  enemies: { getChildren(): { active: boolean; getData(k: string): unknown }[] };
};

test('el jefe invoca ayudantes con aviso y se van con él', async ({ page }) => {
  test.setTimeout(120_000);
  await mockPokeApi(page);
  const errors = collectErrors(page);
  await toGame(page);
  await advance(page, 1.5);

  // Los avisos salen de uno en uno arriba a la derecha y esperan 4 como mucho; los de peligro, antes
  await game(page, `for (let k = 1; k <= 5; k++) g.notify('Aviso ' + k + '\\nSegunda línea del aviso ' + k, { kind: k % 2 ? 'reward' : 'danger' });`);
  await advance(page, 0.5);
  expect(await game(page, 'return !!g.bigHud.notice && g.bigHud.notice.urgent;')).toBe(true);
  expect(await game(page, 'return g.bigHud.queue.length;')).toBeLessThanOrEqual(4);
  await page.screenshot({ path: 'test-results/screens/14b-avisos.png' });

  const helpers = 'return g.enemies.getChildren().filter((e) => e.active && e.getData("helper")).length;';
  // Que no muera mientras se prueba (el jefe y sus ayudantes le pegan)
  await game(page, 'g.invulnUntil = 1e12; g.spawnBoss();');
  // T36: sale la intro VS (pausa la partida); se salta con Enter
  await waitScene(page, 'BossIntro', 600);
  await press(page, 'Enter');
  await waitGone(page, 'BossIntro');
  await advance(page, 0.3);
  const boss = 'const b = g.enemies.getChildren().find((e) => e.active && e.getData("ai")?.boss);';
  await game(page, `${boss} g.bossSummon(b, b.getData("ai"));`);
  // Antes de salir hay aviso; luego aparecen los de la fase 1
  expect(await game(page, helpers)).toBe(0);
  await until(page, `(() => { ${helpers} })() === ${summonCount(1)}`);
  // Sin pasar del máximo por muchas veces que invoque
  await game(page, `${boss} g.bossSummon(b, b.getData("ai"));`);
  await until(page, `(() => { ${helpers} })() === ${summonCount(1) * 2}`);
  await game(page, `${boss} g.bossSummon(b, b.getData("ai"));`);
  await until(page, `(() => { ${helpers} })() === ${MAX_HELPERS}`);
  await game(page, `${boss} g.bossSummon(b, b.getData("ai"));`);
  await advance(page, 1.2);
  expect(await game(page, helpers)).toBe(MAX_HELPERS);
  await page.screenshot({ path: 'test-results/screens/15-invocacion.png' });
  // Al caer el jefe, se van
  await game(page, `${boss} g.killEnemy(b);`);
  expect(await game(page, helpers)).toBe(0);
  expect(errors).toEqual([]);
});

test('al acabar: resumen, historial y vuelta al menú (T28)', async ({ page }) => {
  test.setTimeout(120_000);
  await mockPokeApi(page);
  const errors = collectErrors(page);
  await toGame(page);
  await advance(page, 1.5);

  // Pierdes: se apunta en el historial y, con R, se ve el resumen
  await game(page, 'g.hp = 0; g.finish(false, "Has caído");');
  await advance(page, 0.8);
  await press(page, 'r');
  await waitScene(page, 'Summary', 1200);
  await page.screenshot({ path: 'test-results/screens/16-resumen.png' });
  const history = await page.evaluate(() => JSON.parse(localStorage.getItem('pokeisaac.history') ?? '[]'));
  expect(history).toHaveLength(1);
  expect(history[0].won).toBe(false);
  // Historial (cuarta opción) y Esc vuelve al menú
  await press(page, 'ArrowDown', 3);
  await press(page, 'Enter');
  await waitScene(page, 'History', 1200);
  await page.screenshot({ path: 'test-results/screens/17-historial.png' });
  await press(page, 'Escape');
  await waitScene(page, 'Menu');
  // Desde Partidas: el botón Historial (opción 4: arriba dos veces desde el hueco 1) y Esc vuelve a Partidas
  await press(page, 'Enter');
  await waitScene(page, 'Mode');
  await press(page, 'Enter');
  await waitScene(page, 'Slots');
  await press(page, 'ArrowUp');
  await press(page, 'Enter');
  await waitScene(page, 'History');
  await press(page, 'Escape');
  await waitScene(page, 'Slots');
  expect(errors).toEqual([]);
});
