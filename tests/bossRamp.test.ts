// Ejecutar con `npm test`. Fija la rampa de los jefes: el primero de una partida es suave y el del piso 5 pelea con todo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RAMP_FULL_FLOOR, bossRamp, ramped } from '../src/data/bossRamp.ts';
import { attackInterval, maxHelpers, MAX_HELPERS, phase2Speed, reinforceEvery, summonCount, volleyEvery, volleyShots } from '../src/data/bossPatterns.ts';
import { frenzyRest } from '../src/data/bossFrenzy.ts';

test('de 0 en el primer jefe a 1 en el piso 5, sin bajar nunca', () => {
  assert.equal(bossRamp(1), 0);
  assert.equal(bossRamp(RAMP_FULL_FLOOR), 1);
  assert.equal(bossRamp(99), 1);
  assert.equal(bossRamp(0), 0, 'sin piso válido, el más suave');
  for (const d of ['easy', 'normal', 'hard'] as const) for (let f = 1; f < 12; f++) assert.ok(bossRamp(f + 1, d) >= bossRamp(f, d), `${d} ${f}`);
});

test('Fácil siempre por debajo de Normal, y Difícil por encima hasta que los dos llegan al tope', () => {
  for (let f = 2; f < 12; f++) assert.ok(bossRamp(f, 'easy') < bossRamp(f), `piso ${f}`);
  for (let f = 1; f < RAMP_FULL_FLOOR; f++) assert.ok(bossRamp(f, 'hard') > bossRamp(f), `piso ${f}`);
  assert.ok(bossRamp(99, 'easy') <= 0.6 && bossRamp(99, 'hard') === 1);
});

test('con la rampa todo aprieta más: menos respiro, más disparos, más ayudantes y más velocidad', () => {
  assert.equal(ramped(10, 20, 0.5), 15);
  for (const ph of [1, 2] as const) {
    assert.ok(attackInterval(ph, 0) > attackInterval(ph, 1));
    assert.ok(volleyEvery(ph, 0) > volleyEvery(ph, 1));
    assert.ok(volleyShots(ph, 0) < volleyShots(ph, 1));
    assert.ok(reinforceEvery(ph, 0) > reinforceEvery(ph, 1));
    assert.ok(summonCount(ph, 0) < summonCount(ph, 1));
    assert.ok(frenzyRest(ph, 'cascade', 0) > frenzyRest(ph, 'cascade', 1) * 2);
  }
  assert.ok(phase2Speed(0) < phase2Speed(1));
  assert.deepEqual([maxHelpers(0), maxHelpers(1)], [3, MAX_HELPERS]);
  // Sin rampa (por defecto) se comportan como en el piso 5
  assert.equal(attackInterval(2), attackInterval(2, 1));
});
