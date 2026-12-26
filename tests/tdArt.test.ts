// El arte de la Defensa de torres (tdGround.ts y tdThings.ts): que cada mapa, terreno, tipo y nivel tenga su dibujo y que
// el suelo no tape las casillas donde se coloca.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TD_COLS, TD_MAPS, TD_ROWS, buildableCells, pathCells } from '../src/data/towerDefense/maps.ts';
import { TERRAIN_INFO, type TerrainKind } from '../src/data/towerDefense/variants.ts';
import { TYPE_COLORS } from '../src/data/types.ts';
import type { Painted } from '../src/ui/art/board.ts';
import { TD_ART, tdGroundPixels } from '../src/ui/art/tdGround.ts';
import { BASE_LOOK, barricadePixels, basePixels, hasThemeProp, plinthPixels, PORTAL_FRAMES, portalPixels, propPixels, sealPixels, trapPixels } from '../src/ui/art/tdThings.ts';

const LOOK = { floor: 0x9cd67c, rock: 0x808890, rockTop: 0xa8b0b8, seed: 3 };
/** Parte de una casilla que queda pintada del todo (0 a 1). */
const solid = (p: Painted, cx: number, cy: number) => {
  let n = 0;
  for (let y = 0; y < TD_ART; y++) for (let x = 0; x < TD_ART; x++) if (p.px[(cy * TD_ART + y) * p.w + cx * TD_ART + x] >>> 24 === 0) n++;
  return n / TD_ART ** 2;
};
const ink = (p: Painted) => p.px.reduce((n, c) => n + (c >>> 24 < 255 ? 1 : 0), 0);

test('el camino se ve entero y las casillas libres dejan ver el suelo', () => {
  for (const id of new Set(TD_MAPS.map((m) => m.biome))) {
    const m = TD_MAPS.find((q) => q.biome === id)!;
    const p = tdGroundPixels(m, LOOK);
    assert.deepEqual([p.w, p.h], [TD_COLS * TD_ART, TD_ROWS * TD_ART]);
    // En la entrada, medio: empieza bajo su remolino
    for (const path of m.paths) for (const [i, c] of pathCells(path).entries()) assert.ok(solid(p, c.x, c.y) > (i ? 0.6 : 0.35), `${id}: camino en ${c.x},${c.y}`);
    const free = buildableCells(m);
    const mean = free.reduce((s, c) => s + solid(p, c.x, c.y), 0) / free.length;
    assert.ok(mean < 0.12, `${id}: las casillas libres salen tapadas (${mean.toFixed(2)})`);
  }
});

test('cada terreno especial tiene su dibujo', () => {
  const m = { ...TD_MAPS[0], paths: [[{ x: 0, y: 10 }, { x: 19, y: 10 }]], blocked: [] };
  const bare = tdGroundPixels(m, LOOK);
  for (const kind of Object.keys(TERRAIN_INFO) as TerrainKind[]) {
    const p = tdGroundPixels(m, { ...LOOK, terrain: [{ x: 6, y: 4, kind }] });
    let diff = 0;
    for (let y = 4 * TD_ART; y < 5 * TD_ART; y++) for (let x = 6 * TD_ART; x < 7 * TD_ART; x++) if (p.px[y * p.w + x] !== bare.px[y * p.w + x]) diff++;
    assert.ok(diff > 60, `${kind}: ${diff} píxeles`);
  }
});

test('cada tipo tiene obstáculo y no se sale del lienzo', () => {
  for (const type of Object.keys(TYPE_COLORS)) {
    assert.ok(hasThemeProp(type), type);
    for (const v of [0, 1]) assert.ok(ink(propPixels(type, v)) > 80, `${type} ${v}`);
  }
});

test('el refugio cambia al dañarse y cada peana enseña su nivel', () => {
  const key = (p: Painted) => p.px.join();
  for (const biome of Object.keys(BASE_LOOK)) assert.equal(new Set([0, 1, 2, 3].map((h) => key(basePixels(biome, h)))).size, 4, biome);
  assert.equal(new Set([1, 2, 3, 4, 5, 6].map((l) => key(plinthPixels(0x3a8ad8, l, null)))).size, 6);
  assert.notEqual(key(plinthPixels(0x3a8ad8, 4, 'a')), key(plinthPixels(0x3a8ad8, 4, 'b')));
  assert.equal(new Set(Array.from({ length: PORTAL_FRAMES }, (_, i) => key(portalPixels(i)))).size, PORTAL_FRAMES);
  assert.notEqual(key(sealPixels(true)), key(sealPixels(false)));
  assert.notEqual(key(barricadePixels(1)), key(barricadePixels(2)));
  assert.notEqual(key(trapPixels('red', 1, false)), key(trapPixels('red', 3, false)));
});
