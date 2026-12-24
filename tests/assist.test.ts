// Ejecutar con `npm test`. Ayudas y accesibilidad.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assistedDamage, DEFAULT_ASSIST, parseAssist, slowClock, SPEED_STEPS, stepOf } from '../src/data/assist.ts';

test('ayudas: por defecto apagadas y a prueba de datos rotos', () => {
  assert.deepEqual(parseAssist(null), DEFAULT_ASSIST);
  assert.deepEqual(parseAssist('{malo'), DEFAULT_ASSIST);
  assert.deepEqual(parseAssist(JSON.stringify({ damage: 0, speed: 5, aim: 'sí', shake: -1 })), DEFAULT_ASSIST);
  assert.deepEqual(parseAssist(JSON.stringify({ damage: 0.5, speed: 0.8, aim: true, shake: 0 })), { damage: 0.5, speed: 0.8, aim: true, shake: 0 });
});

test('daño recibido: se reduce, nunca baja de 1 y en el Desafío diario no cambia', () => {
  const a = { ...DEFAULT_ASSIST, damage: 0.25 };
  assert.equal(assistedDamage(20, a), 5);
  assert.equal(assistedDamage(1, a), 1);
  assert.equal(assistedDamage(20, a, true), 20);
});

test('las opciones dan la vuelta', () => {
  assert.equal(stepOf(SPEED_STEPS, 1, -1), 0.7);
  assert.equal(stepOf(SPEED_STEPS, 0.7), 1);
});

test('el reloj lento no salta al cambiar de velocidad ni va hacia atrás', () => {
  let v = 1;
  const c = slowClock(() => v);
  assert.equal(c(1000), 1000);
  assert.equal(c(1100), 1100);
  v = 0.5;
  assert.equal(c(1200), 1150);
  v = 1;
  assert.equal(c(1300), 1250);
  assert.equal(c(1290), 1250);
});
