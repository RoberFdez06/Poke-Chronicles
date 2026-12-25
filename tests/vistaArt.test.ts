// Ejecutar con `npm test`. Paisajes del fondo de los menús (ui/art/vistaArt.ts): sin costura al deslizarse, sin huecos
// donde no toca y siempre iguales.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PATH_ROWS, sunPixels, sunSide, VISTA_H, VISTA_W, VISTAS, vistaPixels, vistaRows, type VistaLayer } from '../src/ui/art/vistaArt.ts';

const LAYERS: VistaLayer[] = ['sky', 'clouds', 'far', 'mid', 'near'];
const solid = (c: number) => c >>> 24 === 0;
const dist = (a: number, b: number) => [16, 8, 0].reduce((s, k) => s + Math.abs(((a >> k) & 255) - ((b >> k) & 255)), 0);

/** Salto medio entre una columna y la siguiente (de hueco a pintado cuenta como el máximo). */
function jump(px: Uint32Array, h: number, x: number) {
  let sum = 0;
  for (let y = 0; y < h; y++) {
    const [a, b] = [px[y * VISTA_W + x], px[y * VISTA_W + ((x + 1) % VISTA_W)]];
    sum += solid(a) !== solid(b) ? 400 : solid(a) ? dist(a, b) : 0;
  }
  return sum / h;
}

test('cada capa mide lo que dice, es siempre igual y casa por los lados', () => {
  assert.equal(new Set(VISTAS.map((v) => v.id)).size, VISTAS.length);
  for (const L of VISTAS) for (const layer of LAYERS) {
    const name = `${L.id}/${layer}`;
    const [, h] = vistaRows(L, layer);
    const px = vistaPixels(L, layer);
    assert.equal(px.length, VISTA_W * h, name);
    assert.deepEqual(vistaPixels(L, layer), px, `${name}: cambia de una vez a otra`);
    assert.ok(new Set(px).size > 5, `${name}: casi vacía`);
    // Al deslizarse, la unión no puede notarse más que cualquier otra pareja de columnas
    const inner = Math.max(...Array.from({ length: VISTA_W - 1 }, (_, x) => jump(px, h, x)));
    assert.ok(jump(px, h, VISTA_W - 1) <= inner, `${name}: se nota la costura`);
  }
});

test('no se ve ningún hueco: cielo entero, y el suelo llega de lado a lado hasta abajo', () => {
  for (const L of VISTAS) {
    assert.ok(vistaPixels(L, 'sky').every(solid), `${L.id}: agujero en el cielo`);
    const [row, h] = vistaRows(L, 'near');
    assert.equal(row + h, VISTA_H, `${L.id}: el suelo no llega abajo`);
    const near = vistaPixels(L, 'near');
    // Desde un poco por encima del camino, todo pintado; y el plano de detrás llega más abajo que el borde del suelo
    const from = PATH_ROWS[0] - 8 - row;
    assert.ok(near.subarray(from * VISTA_W).every(solid), `${L.id}: agujero en el suelo`);
    const [midRow, midH] = vistaRows(L, 'mid');
    const mid = vistaPixels(L, 'mid');
    for (let x = 0; x < VISTA_W; x++) {
      let edge = 0;
      while (!solid(near[edge * VISTA_W + x])) edge++;
      // Las palmeras y los pinos asoman por encima: se mira el borde del suelo solo hasta donde llega el plano de detrás
      const y = Math.min(midH - 1, edge + row - midRow);
      if (y > 100) assert.ok(solid(mid[y * VISTA_W + x]), `${L.id}: hueco entre planos en la columna ${x}`);
    }
  }
});

test('el sol cabe en su dibujo y late sin salirse', () => {
  for (const L of VISTAS) for (const beat of [0, 1, 2]) {
    const side = sunSide(L);
    const px = sunPixels(L, beat);
    assert.equal(px.length, side * side);
    for (let i = 0; i < side; i++) for (const e of [i, i * side, i * side + side - 1, (side - 1) * side + i]) assert.equal(px[e] >>> 24, 255, `${L.id}: el resplandor se corta en el borde`);
    assert.ok(solid(px[(side / 2) * side + side / 2]));
  }
});
