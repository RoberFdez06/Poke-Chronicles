// Dibujos del huerto (gardenPixels.ts) y de la cacería legendaria (lairPixels.ts): que no falte ninguno y que cada cosa
// se distinga de las demás.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GARDEN_BERRIES, GARDEN_BERRY_IDS } from '../src/data/berries.ts';
import { TYPE_COLORS } from '../src/data/types.ts';
import type { Painted } from '../src/ui/art/board.ts';
import { bedPixels, berryPixels, PLANT_FOOT, plantPixels, stageOf, type Stage } from '../src/ui/art/gardenPixels.ts';
import { cluePixels, lairGlowPixels, lairPixels } from '../src/ui/art/lairPixels.ts';

const key = (p: Painted) => p.px.join();
const ink = (p: Painted) => p.px.reduce((n, c) => n + (c >>> 24 < 255 ? 1 : 0), 0);

test('la mata crece con cada partida y solo la madura enseña las bayas hechas', () => {
  for (const id of GARDEN_BERRY_IDS) {
    const need = GARDEN_BERRIES[id].growRuns;
    const seen = Array.from({ length: need + 1 }, (_, runs) => stageOf(runs, need));
    assert.equal(seen[0], 0);
    assert.equal(seen[need], 3);
    for (let i = 1; i < seen.length; i++) assert.ok(seen[i] > seen[i - 1], `${id}: ${seen.join()}`);
    const size = ([0, 1, 2, 3] as Stage[]).map((s) => ink(plantPixels(id, s)));
    for (let i = 1; i < 4; i++) assert.ok(size[i] > size[i - 1], `${id}: ${size.join()}`);
  }
  assert.ok(PLANT_FOOT < 56);
});

test('las tres bayas son distintas y la tierra mojada se nota', () => {
  assert.equal(new Set(GARDEN_BERRY_IDS.map((id) => key(berryPixels(id)))).size, GARDEN_BERRY_IDS.length);
  assert.notEqual(key(bedPixels(true)), key(bedPixels(false)));
});

test('hay guarida para cada tipo y su luz no se sale del dibujo', () => {
  for (const type of Object.keys(TYPE_COLORS)) {
    const [base, glow] = [lairPixels(type), lairGlowPixels(type)];
    assert.deepEqual([base.w, base.h], [glow.w, glow.h]);
    assert.ok(ink(glow) > 2000 && ink(glow) < ink(base), type);
    let stray = 0;
    glow.px.forEach((c, i) => c >>> 24 < 200 && base.px[i] >>> 24 === 255 && stray++);
    assert.equal(stray, 0, type);
  }
});

test('las tres pistas se distinguen', () => {
  const list = (['huella', 'ruido', 'pluma'] as const).map(cluePixels);
  assert.equal(new Set(list.map(key)).size, 3);
  for (const p of list) assert.ok(ink(p) > 250);
});
