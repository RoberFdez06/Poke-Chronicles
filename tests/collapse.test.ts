import test from 'node:test';
import assert from 'node:assert/strict';
import { COLLAPSE_STYLE, collapsePlan, DROP_FROM, DROP_TO, MAX_SLABS, slabPose } from '../src/level/collapse.ts';
import { FALL_THEMES } from '../src/level/arenaPhase.ts';

const plan = collapsePlan(704, 448, [[400, 200], [120, 380]], 7);

test('derrumbe: cada píxel del suelo es de una losa y ninguna queda vacía ni enana', () => {
  const area = plan.slabs.map(() => 0);
  for (const c of plan.cell) area[c]++;
  assert.equal(plan.cell.length, 704 * 448);
  assert.ok(plan.slabs.length > 30 && plan.slabs.length <= MAX_SLABS);
  assert.ok(Math.min(...area) > 900, `la más pequeña tiene ${Math.min(...area)} px`);
  for (const s of plan.slabs) assert.ok(s.x >= 0 && s.y >= 0 && s.x + s.w <= 704 && s.y + s.h <= 448);
});

test('derrumbe: las grietas salen del jefe y las losas caen de fuera hacia dentro', () => {
  const at = (x: number, y: number) => plan.slabs[plan.cell[y * 704 + x]];
  assert.ok(at(400, 200).crack < at(20, 20).crack);
  assert.ok(at(20, 20).drop < at(330, 200).drop);
  for (const s of plan.slabs) {
    assert.ok(s.crack < s.drop, 'primero se agrieta y luego cae');
    if (!s.held) assert.ok(s.drop >= DROP_FROM && s.drop <= DROP_TO + 1e-9);
  }
});

test('derrumbe: la losa que pisa alguien cae la última', () => {
  for (const [x, y] of [[400, 200], [120, 380]]) {
    const s = plan.slabs[plan.cell[y * 704 + x]];
    assert.ok(s.held && plan.slabs.every((o) => o.drop <= s.drop));
  }
  assert.equal(plan.slabs.filter((s) => s.held).length, 2);
});

test('derrumbe: en las salas grandes no hay más losas, son más grandes', () => {
  const big = collapsePlan(1408, 896, [[700, 400]], 3);
  assert.ok(big.slabs.length <= MAX_SLABS);
});

test('derrumbe: con la misma semilla sale igual y fuera de la sala no falla', () => {
  assert.deepEqual(collapsePlan(320, 240, [[-20, 900]], 5), collapsePlan(320, 240, [[-20, 900]], 5));
  assert.ok(collapsePlan(320, 240, [], 5).slabs.every((s) => !s.held));
});

test('derrumbe: cada tema tiene su estilo y toda losa empieza en su sitio y acaba desapareciendo', () => {
  for (const t of FALL_THEMES) {
    const { move } = COLLAPSE_STYLE[t];
    const a = slabPose(move, 0, 1, 50, 50);
    assert.deepEqual([a.dx, a.dy, a.scale, a.angle, a.alpha].map((v) => v + 0), [0, 0, 1, 0, 1]);
    assert.ok(Math.abs(slabPose(move, 1, 1, 50, 50).alpha) < 1e-9);
  }
});

test('derrumbe: Dialga rebobina: la losa vuelve casi a su sitio antes de caer del todo', () => {
  const down = slabPose('vuelve', 0.3, 0, 0, 0).dy;
  const back = slabPose('vuelve', 0.55, 0, 0, 0).dy;
  assert.ok(down > 20 && back < 2);
});
