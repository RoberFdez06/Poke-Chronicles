// Ejecutar con `npm test`. Joysticks táctiles de la partida (los botones: tests/hudBig.test.ts).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dragAim, stickVector, stickZone, STICK_DEAD, STICK_FULL, STICK_R, tapOf, TAP_MS, type PadRect } from '../src/data/touchPad.ts';

const W = 1920;
const SLOTS: PadRect = { x: 1720, y: 780, w: 200, h: 300 };

test('joystick: zona muerta, dirección y tope', () => {
  const o = { x: 500, y: 500 };
  assert.deepEqual({ ...stickVector(o, { x: 505, y: 500 }) }.x, 0);
  const full = stickVector(o, { x: 500 + STICK_R, y: 500 });
  assert.ok(Math.abs(full.x - 1) < 1e-9 && full.y === 0);
  assert.equal(full.knobX, 500 + STICK_R);
  const half = stickVector(o, { x: 500, y: 500 - (STICK_R * (STICK_DEAD + STICK_FULL)) / 2 });
  assert.ok(half.y < -0.45 && half.y > -0.55, String(half.y));
  // Más allá del radio: largo 1 y el pomo se queda en el borde
  const far = stickVector(o, { x: 500 + STICK_R * 1.2, y: 500 });
  assert.equal(far.x, 1);
  assert.equal(far.knobX, 500 + STICK_R);
  assert.equal(far.baseX, 500);
});

test('joystick: si el dedo se va muy lejos la base lo sigue', () => {
  const v = stickVector({ x: 0, y: 0 }, { x: STICK_R * 3, y: 0 });
  assert.equal(v.x, 1);
  assert.ok(v.baseX > 0);
  assert.ok(Math.abs(STICK_R * 3 - v.baseX - STICK_R * 1.35) < 1e-6);
});

test('joystick: el dedo justo en el centro no da NaN', () => {
  const v = stickVector({ x: 10, y: 10 }, { x: 10, y: 10 });
  assert.deepEqual([v.x, v.y, v.knobX, v.knobY], [0, 0, 10, 10]);
});

test('zonas: izquierda mueve, derecha apunta, las reservadas no', () => {
  assert.equal(stickZone(300, 800, W), 'move');
  assert.equal(stickZone(1500, 300, W), 'aim');
  assert.equal(stickZone(1800, 900, W, [SLOTS]), null);
  assert.equal(stickZone(NaN, 1, W), null);
});

test('joystick: va a tope antes de llegar al borde', () => {
  assert.equal(stickVector({ x: 0, y: 0 }, { x: STICK_R * STICK_FULL, y: 0 }).x, 1);
  assert.ok(stickVector({ x: 0, y: 0 }, { x: STICK_R * 0.4, y: 0 }).x < 0.6);
});

test('toque rápido (sin dirección), gesto (con ella) o dedo que apunta (nada)', () => {
  const at = { x: 1500, y: 600 };
  assert.equal(tapOf(at, { x: 1508, y: 604 }, 90), null);
  const d = tapOf(at, { x: 1500, y: 600 - STICK_R }, 120)!;
  assert.deepEqual([Math.round(d.x), Math.round(d.y)], [0, -1]);
  assert.equal(tapOf(at, at, TAP_MS + 1), undefined);
});

test('poder: sin arrastrar no apunta; arrastrando, sí', () => {
  const at = { x: 1700, y: 900 };
  assert.equal(dragAim(at, { x: 1710, y: 905 }), null);
  const d = dragAim(at, { x: 1700, y: 900 - STICK_R })!;
  assert.deepEqual([Math.round(d.x), Math.round(d.y)], [0, -1]);
});

test('un botón redondo solo tapa su círculo: en la esquina de su cuadro sí nace el joystick', () => {
  const btn: PadRect = { x: 1500, y: 700, w: 200, h: 200, round: true };
  assert.equal(stickZone(1600, 800, W, [btn]), null);
  assert.equal(stickZone(1508, 708, W, [btn]), 'aim');
});
