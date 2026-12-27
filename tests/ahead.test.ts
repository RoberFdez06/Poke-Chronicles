// Ejecutar con `npm test`. aheadWorker.ts pinta por delante el paisaje y el logo del título. Si landscape.ts o logo.ts
// cambian sus claves no se rompería nada, pero ese trabajo se tiraría y el título volvería a tardar lo de antes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p: string) => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8');
const worker = read('boot/aheadWorker.ts');

test('las claves de las texturas son las que busca el título', () => {
  for (const key of ['`vista-${art.id}-${layer}`', '`vista-${art.id}-sol${beat}`']) {
    assert.ok(read('ui/art/landscape.ts').includes(`boardTexture(scene, ${key}`), key);
    assert.ok(worker.includes(`send(${key}`), key);
  }
  assert.ok(read('ui/art/logo.ts').includes("boardTexture(scene, 'logo', logoPixels)"));
  assert.ok(worker.includes("send('logo', logoPixels())"));
});

test('están todas las capas del paisaje y los tres latidos del sol', () => {
  const layers = [.../\['sky'[^\]]*\]/.exec(worker)![0].matchAll(/'(\w+)'/g)].map((m) => m[1]).sort();
  const strips = [...read('ui/art/landscape.ts').matchAll(/\['(\w+)', \d+, -\d+\]/g)].map((m) => m[1]).sort();
  assert.deepEqual(layers, strips);
  assert.ok(worker.includes('[0, 1, 2]'));
});

test('el paisaje se sortea por la clave que mira landscape.ts', () => {
  assert.ok(read('ui/art/landscape.ts').includes("registry.get('landscapeIdx')"));
  assert.ok(read('boot/ahead.ts').includes("registry.set('landscapeIdx'"));
});
