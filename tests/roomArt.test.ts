// Ejecutar con `npm test`. Dibujos de las salas: puertas, suelo, paredes, obstáculos, fosos, charcas y arenas de jefe.
// Que estén todos, que salgan siempre iguales, que ocupen su casilla y que casen con los de al lado.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BIOMES } from '../src/level/biomes.ts';
import { FALL_HAZARD, FALL_THEMES } from '../src/level/arenaPhase.ts';
import type { Painted } from '../src/ui/art/board.ts';
import { CRACK_BACK, CRACK_DEEP, CRACK_LONG, crackPixels, crackStone, rubblePixels } from '../src/ui/art/crackArt.ts';
import { ARCH_BOX, archPixels, DOOR_LIGHT, type DoorKind, LEAF_DEEP, leafPixels, POST_BOX, postPixels, type Side, SILL_DEEP, sillPixels } from '../src/ui/art/doorArt.ts';
import { corridor, DECAL_SIZE, DECALS, decalPixels, type Patch, PATCH_SIZE, patchPixels, ROOM_H, ROOM_W, type ShadeCell, shadePixels, shadeSize, TRAIL_OF, trailPixels } from '../src/ui/art/groundArt.ts';
import { type Corner, type Edge, WALL_CORNER, WALL_L, WALL_OVER, WALL_T, WALL_TIP, wallCornerPixels, wallPixels, wallTipPixels } from '../src/ui/art/roomWalls.ts';
import { flamePixels, FLAME, wallPropPixels } from '../src/ui/art/wallArt.ts';
import { GRASS_FRAMES, GRASS_KINDS, grassPixels, PILLAR_FOOT, PILLAR_FRAMES, PILLAR_SIZE, pillarMoves, pillarPixels, ROCK_FOOT, ROCK_KINDS, ROCK_SIZE, rockPixels } from '../src/ui/art/obstacleArt.ts';
import { around, FISSURE_FRAMES, fissurePixels, pitPixels, POND_FRAMES, pondPixels, POOL_MARGIN, POOL_SIZE, warnPixels } from '../src/ui/art/poolArt.ts';
import { arenaRingPixels } from '../src/ui/art/arenaRing.ts';
import { ARENA_TILE, arenaFloorPixels } from '../src/ui/art/arenaFloor.ts';
import { AIR, airPixels, EMBLEM_FRAMES, emblemPixels, finalPillarPixels, RELIC_KINDS, relicPixels } from '../src/ui/art/arenaRelic.ts';

const seen = (c: number) => c >>> 24 < 128;
const at = (p: Painted, x: number, y: number) => p.px[y * p.w + x];
const count = (p: Painted) => p.px.reduce((n, c) => n + (seen(c) ? 1 : 0), 0);
/** Se pinta, no cambia de una vez a otra y no hay basura (cada píxel cabe en su lienzo). */
function sound(name: string, draw: () => Painted, min = 12) {
  const p = draw();
  assert.equal(p.px.length, p.w * p.h, `${name}: tamaño`);
  assert.ok(count(p) >= min, `${name}: casi vacío (${count(p)})`);
  assert.deepEqual(draw().px, p.px, `${name}: cambia de una vez a otra`);
  return p;
}

test('puertas: umbral, pilares, dintel, hojas y pared rota de cada tipo, lado y bioma', () => {
  for (const kind of Object.keys(DOOR_LIGHT) as DoorKind[]) {
    for (const side of ['up', 'down', 'left', 'right'] as Side[]) sound(`umbral ${kind}/${side}`, () => sillPixels(kind, side, 'bosque'), 200);
    for (const { id } of BIOMES) {
      sound(`pilar ${kind}/${id}`, () => postPixels(kind, id), 300);
      sound(`dintel ${kind}/${id}`, () => archPixels(kind, id), 900);
      for (const across of [true, false]) sound(`hoja ${kind}/${id}/${across}`, () => leafPixels(kind, across, id), 200);
    }
  }
  // Cada bioma, sus puertas (menos la del jefe, que es la misma en todos)
  assert.equal(new Set(BIOMES.map((b) => postPixels('normal', b.id).px.join())).size, BIOMES.length);
  assert.equal(new Set(BIOMES.map((b) => postPixels('boss', b.id).px.join())).size, 1);
  // El hueco puede ser más estrecho (las de los enemigos en la Defensa de torres)
  assert.equal(leafPixels('foe', true, 'mar', 48).w, 48);
  assert.equal(archPixels('foe', 'mar', 48).w, archPixels('foe', 'mar').w - 48);
});

test('paredes agrietadas: cada bioma la suya, tapan el hueco de la puerta y la luz sale por las rajas', () => {
  const seen1 = new Set<string>();
  for (const b of BIOMES) {
    const look = { id: b.id, ...b.colors };
    for (const side of ['up', 'down', 'left', 'right'] as Side[]) {
      const flat = side === 'up' || side === 'down';
      const near = side === 'up' || side === 'left';
      const p = sound(`grieta ${b.id}/${side}`, () => crackPixels(look, side, 'wall'), 2400);
      const g = sound(`luz ${b.id}/${side}`, () => crackPixels(look, side, 'glow'), 200);
      sound(`cascotes ${b.id}/${side}`, () => rubblePixels(look, side), 60);
      assert.deepEqual([p.w, p.h], flat ? [CRACK_LONG, CRACK_DEEP] : [CRACK_DEEP, CRACK_LONG]);
      assert.deepEqual([g.w, g.h], [p.w, p.h]);
      // El muro no deja ver nada a través (de lado a lado, por dentro de sus bordes)
      for (let u = CRACK_LONG / 2 - 34; u < CRACK_LONG / 2 + 34; u++) for (let v = 1; v < WALL_T - 1; v++) {
        const w = near ? v + CRACK_BACK : CRACK_DEEP - 1 - CRACK_BACK - v;
        assert.ok(seen(flat ? at(p, u, w) : at(p, w, u)), `${b.id}/${side}: hueco en ${u},${v}`);
      }
      if (side === 'up') seen1.add(p.px.join());
    }
    assert.ok(crackStone(look).length >= 6);
  }
  assert.equal(seen1.size, BIOMES.length);
});

test('paredes de los nueve biomas: tapan su grosor, asoman al suelo y casan a lo largo', () => {
  const D = WALL_T + WALL_OVER;
  for (const b of BIOMES) {
    const look = { id: b.id, ...b.colors };
    for (const edge of ['up', 'down', 'left', 'right'] as Edge[]) {
      const p = sound(`pared ${b.id}/${edge}`, () => wallPixels(look, edge), 6000);
      const flat = edge === 'up' || edge === 'down';
      assert.deepEqual([p.w, p.h], flat ? [WALL_L, D] : [D, WALL_L]);
      /** (u, v): a lo largo y desde fuera hacia la sala. */
      const px = (u: number, v: number) => { const w = edge === 'up' || edge === 'left' ? v : D - 1 - v; return flat ? at(p, u, w) : at(p, w, u); };
      // Nada de huecos en lo que es pared: se vería el fondo
      for (let u = 0; u < WALL_L; u++) for (let v = 0; v < WALL_T - 8; v++) assert.ok(seen(px(u, v)), `${b.id}/${edge}: hueco en ${u},${v}`);
      let over = 0;
      for (let u = 0; u < WALL_L; u++) for (let v = WALL_T; v < D; v++) if (seen(px(u, v))) over++;
      assert.ok(over > 60 && over < WALL_L * WALL_OVER * 0.75, `${b.id}/${edge}: asoma ${over}`);
      // La costura no se nota más que cualquier otro corte
      const dist = (a: number, c: number) => [16, 8, 0].reduce((s, k) => s + Math.abs(((a >> k) & 255) - ((c >> k) & 255)), 0);
      const cut = (u: number) => { let s = 0; for (let v = 0; v < WALL_T - 8; v++) s += dist(px(u, v), px((u + 1) % WALL_L, v)); return s; };
      assert.ok(cut(WALL_L - 1) <= Math.max(...Array.from({ length: WALL_L - 1 }, (_, u) => cut(u))), `${b.id}/${edge}: se nota la costura`);
    }
    for (const c of ['nw', 'ne', 'sw', 'se'] as Corner[]) sound(`esquina ${b.id}/${c}`, () => wallCornerPixels(look, c), 900);
    sound(`saliente ${b.id}`, () => wallTipPixels(look), 700);
  }
});

test('caminos: llegan a cada puerta que hay y no asoman donde no la hay', () => {
  for (const [biome, kind] of Object.entries(TRAIL_OF)) {
    const p = sound(`camino ${biome}`, () => trailPixels(kind!, { up: true, left: true }, 7), 4000);
    const row = (y: number) => Array.from({ length: ROOM_W }, (_, x) => at(p, x, y)).filter(seen).length;
    const col = (x: number) => Array.from({ length: ROOM_H }, (_, y) => at(p, x, y)).filter(seen).length;
    assert.ok(row(0) > 20, `${biome}: no llega arriba`);
    assert.ok(col(0) > 20, `${biome}: no llega a la izquierda`);
    assert.equal(row(ROOM_H - 1), 0, `${biome}: sale por abajo sin puerta`);
    assert.equal(col(ROOM_W - 1), 0, `${biome}: sale por la derecha sin puerta`);
  }
  const near = corridor({ right: true }, 20);
  assert.ok(near(ROOM_W - 1, ROOM_H / 2) && near(ROOM_W / 2, ROOM_H / 2));
  assert.ok(!near(0, ROOM_H / 2) && !near(ROOM_W / 2, 0));
});

test('detalles del suelo de los nueve biomas y luces de la pared', () => {
  for (const b of BIOMES) {
    assert.ok(DECALS[b.id].length >= 5, b.id);
    DECALS[b.id].forEach((_, i) => sound(`detalle ${b.id}/${i}`, () => decalPixels(b.id, i, b.colors.floor), 0));
  }
  for (const w of ['torch', 'lamp'] as const) sound(w, () => wallPropPixels(w));
  const flames = Array.from({ length: FLAME.steps }, (_, k) => flamePixels([0xff0000, 0xff8800, 0xffff00, 0xffffff], k).px.join());
  assert.equal(new Set(flames).size, FLAME.steps, 'la llama no se mueve');
});

test('rocas, columnas y hierba: llenan su casilla y se apoyan en ella', () => {
  for (const id of [...BIOMES.map((b) => b.id), ...FALL_THEMES, 'oceano']) {
    const look = { id, colors: BIOMES.find((b) => b.id === id)?.colors ?? BIOMES[0].colors };
    for (let k = 0; k < ROCK_KINDS; k++) {
      const p = sound(`roca ${id}/${k}`, () => rockPixels(look, k), 420);
      const wide = Array.from({ length: p.w }, (_, x) => x).filter((x) => seen(at(p, x, ROCK_FOOT - 4)));
      assert.ok(Math.max(...wide) - Math.min(...wide) >= 18, `roca ${id}/${k}: más estrecha que lo que estorba`);
    }
    const frames = Array.from({ length: PILLAR_FRAMES }, (_, f) => {
      const p = sound(`columna ${id}/${f}`, () => pillarPixels(look, f), 700);
      assert.ok(seen(at(p, 22, PILLAR_FOOT - 3)), `columna ${id}: no se apoya`);
      return p.px.join();
    });
    assert.equal(new Set(frames).size > 1, pillarMoves(id), `columna ${id}: ¿se mueve?`);
    for (let k = 0; k < GRASS_KINDS; k++) {
      const p = sound(`hierba ${id}/${k}`, () => grassPixels(look, k, 0), 500);
      assert.ok(Array.from({ length: 28 }, (_, i) => at(p, 8 + i, ROCK_FOOT - 6)).filter(seen).length > 24, `hierba ${id}/${k}: con calvas`);
      assert.notDeepEqual(grassPixels(look, k, GRASS_FRAMES / 4).px, p.px, `hierba ${id}: no se mece`);
    }
  }
});

test('fosos y charcas: las casillas que se tocan se unen y la orilla la pinta una sola', () => {
  const grid = ['.....', '.HH..', '.H...', '.....'].map((r) => r.split(''));
  assert.equal(around(grid, 1, 1), 0b010110000);
  // Contra la pared, el agua llega hasta ella; por un lado abierto a otra sala, no
  const edge = [['W', '.']];
  assert.equal(around(edge, 0, 0) & 0b001000, 0b001000);
  assert.equal(around(edge, 0, 0, { left: true }) & 0b001000, 0);
  for (const b of BIOMES) {
    const owner = new Map<string, number>();
    grid.forEach((row, y) => row.forEach((c, x) => {
      if (c !== 'H') return;
      const p = sound(`foso ${b.id}`, () => pitPixels(b, around(grid, x, y), (x & 1) * 32, (y & 1) * 32), 300);
      assert.equal(p.w, POOL_SIZE);
      for (let j = 0; j < p.h; j++) for (let i = 0; i < p.w; i++) if (at(p, i, j) >>> 24 < 255) {
        const k = `${x * 32 + i - POOL_MARGIN},${y * 32 + j - POOL_MARGIN}`;
        owner.set(k, (owner.get(k) ?? 0) + 1);
      }
    }));
    assert.ok([...owner.values()].every((n) => n === 1), `${b.id}: dos casillas pintan el mismo sitio`);
    const ponds = Array.from({ length: POND_FRAMES }, (_, f) => sound(`charca ${b.id}/${f}`, () => pondPixels(b, 511, 0, 32, f), 1000).px.join());
    assert.ok(new Set(ponds).size > 1, `charca ${b.id}: agua parada`);
  }
  for (let f = 0; f < FISSURE_FRAMES; f++) sound(`fisura ${f}`, () => fissurePixels(1, f), 100);
  for (const k of ['grieta', 'charco', 'escombro'] as const) sound(`aviso ${k}`, () => warnPixels(k), 100);
});

test('arenas de jefe: cada tema con su suelo sin costuras, su dibujo, sus cosas y su aire', () => {
  const dist = (a: number, b: number) => [16, 8, 0].reduce((s, k) => s + Math.abs(((a >> k) & 255) - ((b >> k) & 255)), 0);
  const floors = new Set<string>();
  for (const t of FALL_THEMES) {
    const px = arenaFloorPixels(t);
    assert.equal(px.length, ARENA_TILE ** 2, t);
    assert.ok(px.every((c) => c >>> 24 === 0), `${t}: agujero en el suelo`);
    floors.add(px.subarray(0, 4000).join());
    const col = (x: number) => { let s = 0; for (let y = 0; y < ARENA_TILE; y++) s += dist(px[y * ARENA_TILE + x], px[y * ARENA_TILE + ((x + 1) % ARENA_TILE)]); return s; };
    const row = (y: number) => { let s = 0; for (let x = 0; x < ARENA_TILE; x++) s += dist(px[y * ARENA_TILE + x], px[((y + 1) % ARENA_TILE) * ARENA_TILE + x]); return s; };
    for (const f of [col, row]) assert.ok(f(ARENA_TILE - 1) <= Math.max(...Array.from({ length: ARENA_TILE - 1 }, (_, i) => f(i))), `${t}: se nota la costura`);
    const n = EMBLEM_FRAMES[t] ?? 1;
    const looks = Array.from({ length: n }, (_, f) => sound(`emblema ${t}/${f}`, () => emblemPixels(t, f), 1500).px.join());
    assert.equal(new Set(looks).size, n, `emblema ${t}: no gira`);
    for (let k = 0; k < RELIC_KINDS; k++) sound(`reliquia ${t}/${k}`, () => relicPixels(t, k), 60);
    AIR[t].art.forEach((_, i) => sound(`aire ${t}/${i}`, () => airPixels(t, i), 1));
    assert.ok(t in FALL_HAZARD);
  }
  assert.equal(floors.size, FALL_THEMES.length, 'dos temas con el mismo suelo');
  sound('sello final', () => emblemPixels('final'), 1500);
  for (const gold of [false, true]) sound(`ruedo ${gold}`, () => arenaRingPixels(BIOMES[0].colors, gold), 20000);
  assert.notDeepEqual(finalPillarPixels(-1).px, finalPillarPixels(0).px, 'el pilar final no se enciende');
});

test('las medidas que se dan sin pintar son las de verdad (las salas lejanas se montan antes de pintarse)', () => {
  const same = (name: string, p: Painted, size: readonly number[]) => assert.deepEqual([p.w, p.h], [...size], name);
  const b = BIOMES[0];
  const look = { id: b.id, ...b.colors };
  for (const k of Object.keys(PATCH_SIZE) as Patch[]) same(k, patchPixels(k, 37, b.colors.floor), PATCH_SIZE[k]);
  same('detalle', decalPixels(b.id, 0, b.colors.floor), DECAL_SIZE);
  same('camino', trailPixels('dirt', { up: true }, 7), [ROOM_W, ROOM_H]);
  for (const cell of [undefined, { gapX: 64, gapY: 40 }, { left: true, down: true, tips: ['sw'], gapX: 64, gapY: 40 }] as (ShadeCell | undefined)[]) same('sombra', shadePixels(0, 1, cell), shadeSize(cell));
  same('esquina', wallCornerPixels(look, 'nw'), [WALL_CORNER, WALL_CORNER]);
  same('saliente', wallTipPixels(look), [WALL_TIP, WALL_TIP]);
  same('roca', rockPixels(b, 0), ROCK_SIZE);
  same('columna', pillarPixels(b, 0), PILLAR_SIZE);
  same('hierba', grassPixels(b, 0, 0), ROCK_SIZE);
  same('foso', pitPixels(b, 16, 0, 0), [POOL_SIZE, POOL_SIZE]);
  same('charca', pondPixels(b, 16, 0, 0, 0), [POOL_SIZE, POOL_SIZE]);
  same('hojas', leafPixels('normal', true, b.id, 96), [96, LEAF_DEEP]);
  same('hojas de lado', leafPixels('normal', false, b.id, 96), [LEAF_DEEP, 96]);
  same('umbral', sillPixels('normal', 'up', b.id, 96), [96, SILL_DEEP]);
  same('umbral de lado', sillPixels('normal', 'left', b.id, 96), [SILL_DEEP, 96]);
  same('pilar', postPixels('normal', b.id), [POST_BOX.w, POST_BOX.h]);
  same('dintel', archPixels('normal', b.id, 96), [96 + ARCH_BOX.extra, ARCH_BOX.h]);
  same('grieta', crackPixels(look, 'up', 'wall'), [CRACK_LONG, CRACK_DEEP]);
  same('grieta de lado', crackPixels(look, 'left', 'glow'), [CRACK_DEEP, CRACK_LONG]);
});
