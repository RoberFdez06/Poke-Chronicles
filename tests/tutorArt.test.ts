// Ejecutar con `npm test`. Dibujos del tutorial: Nora y las cosas de las salas de prácticas.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CANNON, cannonPixels, DUMMY, dummyPixels, MARK, markPixels, NORA_SIZE, noraPixels, POST, postPixels, TARGET, targetPixels } from '../src/ui/art/tutorArt.ts';

const solid = (c: number) => c >>> 24 === 0;

test('Nora sale de busto (el fondo va aparte), habla y parpadea sin mover nada más que la cara', () => {
  const mouths = ([0, 1, 2] as const).map((m) => noraPixels(m, false));
  for (const p of mouths) {
    assert.deepEqual([p.w, p.h, p.px.length], [NORA_SIZE, NORA_SIZE, NORA_SIZE ** 2]);
    const n = p.px.filter(solid).length;
    assert.ok(n > 2000 && n < 3600, `${n} píxeles`);
    assert.ok(p.px.slice(-NORA_SIZE).some(solid), 'el busto llega abajo');
  }
  assert.equal(new Set(mouths.map((p) => p.px.join())).size, 3);
  const changed = (a: ArrayLike<number>, b: ArrayLike<number>) => Array.from(a).filter((c, i) => c !== b[i]).length;
  for (const p of [mouths[1], mouths[2], noraPixels(0, true)]) {
    const n = changed(mouths[0].px, p.px);
    assert.ok(n > 2 && n < 160, `cambian ${n} píxeles`);
  }
  assert.deepEqual(noraPixels(1, false).px, mouths[1].px);
});

test('lo de las salas cabe en su medida, no toca los bordes de más y cada estado se distingue', () => {
  const sized: [string, { w: number; h: number; px: ArrayLike<number> }, { w: number; h: number }][] = [
    ['marca', markPixels(false, 0), MARK], ['marca pisada', markPixels(true, 0), MARK], ['diana', targetPixels(), TARGET], ['muñeco', dummyPixels(), DUMMY],
    ['cañón', cannonPixels(0), CANNON], ['cañón cargando', cannonPixels(1), CANNON], ['cañón disparando', cannonPixels(2), CANNON], ['poste', postPixels(true), POST], ['poste apagado', postPixels(false), POST],
  ];
  for (const [name, p, size] of sized) {
    assert.deepEqual([p.w, p.h], [size.w, size.h], name);
    const n = Array.from(p.px).filter(solid).length;
    assert.ok(n > 60 && n < size.w * size.h, `${name}: ${n} píxeles`);
  }
  assert.equal(new Set(sized.map(([, p]) => Array.from(p.px).join())).size, sized.length);
  assert.equal(new Set(Array.from({ length: MARK.frames }, (_, f) => Array.from(markPixels(false, f).px).join())).size, MARK.frames);
});
