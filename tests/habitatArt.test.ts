// Ejecutar con `npm test`. Paisajes por tipo de las tarjetas, la Pokédex y la elección de ruta.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HABITAT_TYPES, habitatPixels } from '../src/ui/art/habitatArt.ts';
import { TYPE_COLORS } from '../src/data/types.ts';

test('hay un paisaje por tipo, llena el hueco a cualquier tamaño y sale siempre igual', () => {
  assert.deepEqual([...HABITAT_TYPES].sort(), Object.keys(TYPE_COLORS).sort());
  for (const [w, h, ground] of [[45, 29, 0.64], [90, 73, 0.64], [96, 56, 0.64], [132, 182, 0.68]]) {
    const seen = new Set<string>();
    for (const type of HABITAT_TYPES) {
      const p = habitatPixels(type, w, h, ground);
      assert.deepEqual([p.w, p.h, p.px.length], [w, h, w * h]);
      assert.ok(p.px.every((c) => c >>> 24 === 0), `${type} ${w}×${h}: tiene agujeros`);
      assert.deepEqual(habitatPixels(type, w, h, ground).px, p.px, `${type}: cambia de una vez a otra`);
      seen.add(p.px.join());
    }
    assert.equal(seen.size, HABITAT_TYPES.length);
  }
});

test('un tipo que no existe usa la pradera', () => {
  assert.deepEqual(habitatPixels('???', 40, 30).px, habitatPixels('normal', 40, 30).px);
});
