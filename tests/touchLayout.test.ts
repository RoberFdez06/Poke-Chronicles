// Ejecutar con `npm test`. Ancho del lienzo en móvil y tableta.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { touchLogicalWidth, TOUCH_MAX_W } from '../src/data/touchLayout.ts';

test('el lienzo llena la pantalla del móvil, sin franjas a los lados', () => {
  // iPhone apaisado, con las barras de Safari, Galaxy y Pixel
  for (const [w, h] of [[844, 390], [667, 258], [915, 412], [740, 320]]) {
    const lw = touchLogicalWidth(w, h);
    assert.ok(Math.abs(lw / 1080 - w / h) < 0.01, `${w}×${h}: ${lw}`);
    assert.equal(lw % 2, 0, 'par, para centrar sin medios píxeles');
  }
});

test('de 16:9 para abajo (tabletas) se queda en 1920, y con un tope en pantallas larguísimas', () => {
  for (const [w, h] of [[667, 375], [1024, 768], [390, 844], [0, 0], [500, NaN]]) assert.equal(touchLogicalWidth(w, h), 1920);
  assert.equal(touchLogicalWidth(2000, 300), TOUCH_MAX_W);
});
