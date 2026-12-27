// Salir en la sala de un jefe y empezar otra partida: el juego usaba un momento la sala de la anterior y se rompía.
import { expect, test } from '@playwright/test';
import { collectErrors, game as run, mockPokeApi, toGame, until } from './helpers';

test('de la sala de un jefe a una partida de Olas, sin errores', async ({ page }) => {
  test.setTimeout(150_000);
  await mockPokeApi(page);
  const errors = collectErrors(page);
  await toGame(page);
  await run(page, "const r = g.floor.rooms.find((q) => q.kind === 'boss'), i = g.interior(r); g.invulnUntil = Infinity; g.player.body.reset(i.cx, i.y1 - 90); g.showRooms([r.id]); g.enterRoom(r)");
  await until(page, "g.current.kind === 'boss'", 10);
  await run(page, "g.scene.start('Game', { starterId: 4, slot: 0, mode: 'waves', difficulty: 'normal' })");
  await until(page, "g.mode === 'waves' && g.player?.active && g.current?.id === g.floor.startId", 40);
  expect(errors).toEqual([]);
});
