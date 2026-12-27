// Del jefe del último piso a la sala final: la escena se reinicia y aún tenía la sala grande del jefe, que en el piso nuevo
// (una sola sala) no existe. Se rompía justo al entrar.
import { expect, test } from '@playwright/test';
import { FLOOR_COUNT } from '../../src/level/progression';
import { collectErrors, game as run, mockPokeApi, runSaved, toGame, until } from './helpers';

test('del último jefe a la sala final, sin errores y con la partida guardada', async ({ page }) => {
  test.setTimeout(150_000);
  await mockPokeApi(page);
  const errors = collectErrors(page);
  await toGame(page);
  await run(page, `g.floorNum = ${FLOOR_COUNT}; const r = g.floor.rooms[g.floor.bossId], i = g.interior(r); g.invulnUntil = Infinity; g.player.body.reset(i.cx, i.y1 - 90); g.showRooms([r.id]); g.enterRoom(r)`);
  await until(page, "g.current.kind === 'boss'", 10);
  await run(page, 'g.descendBy(null)');
  await until(page, `g.floorNum === ${FLOOR_COUNT + 1} && g.player?.active && g.current && g.floor.rooms.includes(g.current)`, 40);
  expect(errors).toEqual([]);
  // Y al volver a entrar se sigue en la sala final
  expect(((await runSaved(page, 0)) as { floor: number }).floor).toBe(FLOOR_COUNT + 1);
});
