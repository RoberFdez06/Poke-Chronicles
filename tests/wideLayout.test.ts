// Ejecutar con `npm test`. Ancho del lienzo en pantallas anchas de escritorio.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BASE_W, MAX_W, MENU_SPREAD_MAX, centerOffset, menuSpread, logicalWidth } from '../src/data/wideLayout.ts';

test('16:9 y ventanas estrechas se quedan en 1920', () => {
  assert.equal(logicalWidth(1600, 900, false), BASE_W);
  assert.equal(logicalWidth(1920, 1080, false), BASE_W);
  assert.equal(logicalWidth(800, 900, false), BASE_W);
  assert.equal(logicalWidth(1000, 400, true), BASE_W, 'en táctil nunca se ensancha');
  assert.equal(logicalWidth(0, 0, false), BASE_W);
  assert.equal(logicalWidth(1940, 1080, false), BASE_W, 'un sobrante mínimo no cuenta');
});

test('21:9 ensancha y respeta el tope de 2,4:1', () => {
  assert.equal(logicalWidth(2560, 1080, false), 2560);
  assert.equal(logicalWidth(3440, 1440, false), 2580);
  assert.equal(logicalWidth(5120, 1080, false), MAX_W);
  assert.equal(MAX_W, 2592);
  assert.equal(logicalWidth(2561, 1080, false) % 2, 0, 'siempre par para centrar sin medios píxeles');
});

test('el centro queda centrado', () => {
  assert.equal(centerOffset(1920), 0);
  assert.equal(centerOffset(2560), 320);
});

test('separación de columnas de menú: 0 en 16:9, con tope en 21:9', () => {
  const band = (lw: number) => (lw / (1080 / 640) - 960) / 2;
  assert.equal(menuSpread(band(1920)), 0);
  const wide = menuSpread(band(2560));
  assert.ok(wide > 0 && wide <= MENU_SPREAD_MAX);
  assert.equal(menuSpread(band(2592)), MENU_SPREAD_MAX);
  // las columnas de la Pausa (40..560 y 615..905) no salen de lo visible
  const b = band(2592);
  assert.ok(40 - MENU_SPREAD_MAX >= -b && 905 + MENU_SPREAD_MAX <= 960 + b);
});
