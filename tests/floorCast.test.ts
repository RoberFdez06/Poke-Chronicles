// Ejecutar con `npm test`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ARCEUS_ID, arceusHelperIds, pickArceusCompanions } from '../src/data/arceus.ts';
import { seedFloorSeed, seedRng } from '../src/data/daily.ts';
import { pickFloorEnemies } from '../src/data/enemies.ts';
import { castArceusHelpers, castFloor, castFoes, castGuardians, castSummons } from '../src/data/floorCast.ts';
import type { SpeciesFact } from '../src/data/gacha.ts';
import { pickGuardian } from '../src/data/guardians.ts';
import { applyRegionalForms } from '../src/data/regionalForms.ts';
import { biomeBossPool, biomeEnemyPool, biomeFor, pickBossWeighted, pickMixedFoes } from '../src/level/biomes.ts';
import { mulberry32 } from '../src/level/floorGen.ts';

const index = JSON.parse(readFileSync('public/data/species-index.json', 'utf8')) as SpeciesFact[];
const typesOf = (id: number) => index.find((s) => s.id === id)?.types ?? [];

test('las mismas semillas de siempre: enemigos, guardianes, ayudantes y jefe', () => {
  for (const mode of ['normal', 'endless', 'bossrush', 'waves'] as const) {
    for (let seed = 1; seed <= 25; seed++) {
      const n = 1 + (seed % 5);
      const floorSeed = seedFloorSeed(seed * 101, n);
      const biome = biomeFor(mode, n);
      const spot = { mode, level: n, biome, floorSeed };
      // Las cuentas tal como estaban escritas en la partida: una partida con código tiene que seguir saliendo igual
      const rng = (level: number) => mulberry32(mode === 'waves' ? (floorSeed ^ 0x5bd1e995) + level * 7919 : floorSeed ^ 0x5bd1e995);
      assert.deepEqual(castFoes(index, spot), applyRegionalForms(pickMixedFoes(index, n, biome, rng(n)), biome.types, rng(n + 131)));
      const g = mulberry32((floorSeed ^ 0x51ed27a3) >>> 0);
      const mini = pickGuardian(g);
      assert.deepEqual(castGuardians(floorSeed), [mini, pickGuardian(g, [mini])]);
      const boss = pickBossWeighted(biomeBossPool(index, biome), seedRng(seed * 101, n, 1), [150], biome, index);
      const types = typesOf(boss);
      assert.deepEqual(castSummons(index, spot, [...types]), pickFloorEnemies(biomeEnemyPool(index, n, { ...biome, types: [...types] }), rng(n + 77), 3));

      const cast = castFloor(index, spot, seedRng(seed * 101, n, 1), [150], typesOf);
      assert.deepEqual(cast.bosses, [boss]);
      assert.deepEqual(new Set(cast.foes), new Set([...castFoes(index, spot), ...castSummons(index, spot, [...types]), ...castGuardians(floorSeed)]));
      assert.deepEqual(cast.helpers, boss === ARCEUS_ID ? castArceusHelpers(floorSeed) : []);
    }
  }
});

test('reto final: Arceus con sus dos acompañantes, o solo en la Torre', () => {
  const spot = { mode: 'normal', level: 6, biome: biomeFor('normal', 6), floorSeed: 12345 } as const;
  const trio = castFloor(index, spot, seedRng(9, 6, 1), [], typesOf, 'trio');
  assert.deepEqual(trio.bosses, [ARCEUS_ID, ...pickArceusCompanions(seedRng(9, 6, 1))]);
  assert.deepEqual(trio.helpers, arceusHelperIds(mulberry32((12345 ^ 0x493a7c15) >>> 0), 6));
  assert.deepEqual(castFloor(index, spot, seedRng(9, 6, 1), [], typesOf, 'giant').bosses, [ARCEUS_ID]);
});

test('sin conexión solo salen los que hay guardados', () => {
  const saved = new Set((JSON.parse(readFileSync('public/data/offline/manifest.json', 'utf8')) as { pokemon: number[] }).pokemon);
  const spot = { mode: 'normal', level: 1, biome: biomeFor('normal', 1), floorSeed: 77 } as const;
  const keep = (ids: number[]) => ids.filter((id) => saved.has(id));
  for (const id of [...castSummons(index, spot, ['fire'], keep), ...castGuardians(77, (x) => saved.has(x)), ...castArceusHelpers(77, (x) => saved.has(x))]) assert.ok(saved.has(id), `${id}`);
});
