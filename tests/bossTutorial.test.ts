// Ejecutar con `npm test`. Tutorial de práctica (bossTutorial.ts): sala de entrenamiento, dos combates y Arceus.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  advance, bossHpFloor, currentStep, enterSandbox, enterStage, hasTutorial, inSandbox, leaveSandbox, markPracticed, needsMoreFoes,
  newTutorial, practiced, PRACTICE_FOES, refillHp, shortCooldown, shouldOfferTutorial, skipAll, stageCounter, stageOf, stageOfRoom,
  stepCounter, stepText, storageCopy, TUT_ROOM, TUT_STAGES, TUTORIAL_ACTIVE, TUTORIAL_BONUS, TUTORIAL_MODES, tutButtons, tutorialFloor,
  tutorialModeFor, tutorialStats, tutorialSteps,
} from '../src/data/bossTutorial.ts';
import { DIR_DELTA, DIRS, OPPOSITE, repairBossArena, BOSS_ARENA_MIN } from '../src/level/floorGen.ts';
import { layoutFor } from '../src/level/roomLayouts.ts';
import { activeById } from '../src/data/synergies.ts';
import { activeStorage, MemoryStorage, setActiveStorage } from '../src/data/storage.ts';
import { emptyTutorial, parseTutorial } from '../src/data/tutorial.ts';

test('modos con tutorial: todos los de GameScene; el diario y el código usan el de Normal; la Defensa no', () => {
  assert.deepEqual([...TUTORIAL_MODES], ['normal', 'waves', 'endless', 'bossrush', 'tower']);
  assert.equal(tutorialModeFor('daily'), 'normal');
  assert.equal(tutorialModeFor('code'), 'normal');
  assert.equal(tutorialModeFor('tower'), 'tower');
  assert.equal(tutorialModeFor('towerdef'), null);
  assert.equal(hasTutorial('towerdef'), false);
});

test('los pasos cubren jefe, escudo, fases, frenesí, parry, esquiva, formas, fusiones, guía y el modo', () => {
  for (const m of TUTORIAL_MODES) {
    const ids = tutorialSteps(m).map((s) => s.id);
    for (const id of ['move', 'shoot', 'power', 'active', 'fight', 'bars', 'phases', 'frenzy', 'parry', 'dash', 'transform', 'fusion', 'guide', 'mode', 'finish']) assert.ok(ids.includes(id), `${m}: ${id}`);
    assert.equal(new Set(ids).size, ids.length);
    const all = tutorialSteps(m).map((s) => s.text).join(' ');
    assert.match(all, /33 %/);
    assert.match(all, /Mega Piedra/);
  }
  // El paso del modo cambia según el modo
  const modeText = (m: (typeof TUTORIAL_MODES)[number]) => tutorialSteps(m).find((s) => s.id === 'mode')!.text;
  assert.equal(new Set(TUTORIAL_MODES.map(modeText)).size, TUTORIAL_MODES.length);
});

test('en táctil los pasos no hablan de teclas ni del mando', () => {
  for (const s of tutorialSteps('normal')) {
    const t = stepText(s, true);
    assert.doesNotMatch(t, /W A S D|stick|cruceta|Mayús|\bRT\b|\bF,|\bLB\b|Espacio|teclas|clic/, s.id);
  }
  assert.doesNotMatch(Object.values(tutButtons(true)).join(' '), /R3|L3|\bT\b|\bN\b/);
  assert.match(tutButtons(false).next, /T/);
});

test('avance: los pasos de acción esperan su acción; continuar avanza cualquiera; saltar acaba', () => {
  const p = newTutorial('waves');
  assert.equal(currentStep(p)!.id, 'intro');
  assert.equal(advance(p, 'parry'), false);
  assert.equal(advance(p, 'continue'), true);
  assert.equal(currentStep(p)!.id, 'move');
  assert.equal(advance(p, 'shoot'), false);
  assert.equal(advance(p, 'move'), true);
  assert.equal(advance(p, 'shoot'), true);
  assert.equal(stepCounter(p), `Paso 4/${tutorialSteps('waves').length}`);
  assert.equal(currentStep(p)!.id, 'power');
  assert.equal(advance(p, 'active'), false);
  assert.equal(advance(p, 'power'), true);
  assert.equal(advance(p, 'active'), true);
  assert.equal(advance(p, 'dash'), true);
  assert.equal(currentStep(p)!.id, 'door');
  while (currentStep(p)?.id !== 'parry') advance(p, 'continue');
  assert.equal(advance(p, 'dash'), false);
  assert.equal(advance(p, 'clear'), false);
  assert.equal(advance(p, 'parry'), true);
  assert.equal(currentStep(p)!.id, 'finishoff');
  assert.equal(advance(p, 'clear'), true);
  while (!p.done) advance(p, 'continue');
  assert.equal(currentStep(p), null);
  assert.equal(advance(p, 'continue'), false);
  const q = newTutorial('tower');
  skipAll(q);
  assert.ok(q.done);
});

test('orden de las salas: lo básico se aprende sin enemigos y Arceus no sale hasta la última', () => {
  for (const m of TUTORIAL_MODES) {
    const steps = tutorialSteps(m);
    // Las etapas van seguidas y en orden: entrenamiento, primer combate, defensa y jefe
    const order = steps.map((s) => TUT_STAGES.indexOf(s.stage));
    assert.deepEqual(order, [...order].sort((a, b) => a - b), m);
    assert.deepEqual([...new Set(steps.map((s) => s.stage))], [...TUT_STAGES], m);
    const stage = (id: string) => steps.find((s) => s.id === id)!.stage;
    for (const id of ['intro', 'move', 'shoot', 'power', 'active', 'dash']) assert.equal(stage(id), 'calm', id);
    assert.equal(stage('fight'), 'fight');
    assert.equal(stage('parry'), 'defend');
    for (const id of ['bars', 'phases', 'frenzy', 'transform', 'mode', 'finish']) assert.equal(stage(id), 'boss', id);
    // La guía empieza en la sala sin enemigos y ya no dice que sea un combate contra el jefe
    assert.equal(steps[0].stage, 'calm');
    assert.match(steps[0].text, /no hay enemigos/);
    // Cada sala menos la última acaba con «cruza la puerta» (espera a entrar en la siguiente)
    for (const st of ['calm', 'fight', 'defend'] as const) assert.equal(steps.filter((s) => s.stage === st).at(-1)!.until, 'room', st);
    // Ningún paso anterior a la sala del jefe se gatea a algo que solo pasa contra un jefe
    assert.ok(steps.filter((s) => s.stage !== 'boss').every((s) => s.until !== 'transform'));
    // Solo el parry necesita enemigos vivos, y está en una sala de combate de práctica
    assert.deepEqual(steps.filter((s) => s.needsFoes).map((s) => s.id), ['parry']);
  }
  assert.equal(PRACTICE_FOES.calm, 0);
  assert.ok(PRACTICE_FOES.fight >= 1 && PRACTICE_FOES.fight <= PRACTICE_FOES.defend && PRACTICE_FOES.defend <= 4);
  assert.ok(activeById(TUTORIAL_ACTIVE), 'el objeto activo del tutorial existe');
});

test('piso del tutorial: tres salas en fila y la arena del jefe al final, con las puertas emparejadas', () => {
  const f = tutorialFloor(1234);
  assert.equal(f.startId, TUT_ROOM.calm);
  assert.equal(f.bossId, TUT_ROOM.boss);
  assert.deepEqual(f.rooms.map((r) => r.id), f.rooms.map((_, i) => i));
  assert.deepEqual(f.rooms.slice(0, 3).map((r) => r.kind), ['start', 'combat', 'combat']);
  const boss = f.rooms.filter((r) => r.kind === 'boss');
  assert.ok(boss.length >= BOSS_ARENA_MIN);
  assert.deepEqual(f.groups, [boss.map((r) => r.id)]);
  assert.ok(boss.every((r) => r.group === 0));
  assert.ok(f.rooms.filter((r) => r.kind !== 'boss').every((r) => r.group === undefined));
  // La arena ya es una sola sala grande: el seguro de GameScene no la toca
  assert.equal(repairBossArena(f), f);
  const at = new Map(f.rooms.map((r) => [`${r.gx},${r.gy}`, r.id]));
  assert.equal(at.size, f.rooms.length);
  for (const r of f.rooms) {
    assert.ok(r.gx >= 0 && r.gx < f.cols && r.gy >= 0 && r.gy < f.rows);
    for (const d of DIRS) {
      const to = r.doors[d];
      if (to === undefined) continue;
      // Cada puerta da a la casilla vecina de ese lado y esa casilla tiene la puerta de vuelta
      assert.equal(at.get(`${r.gx + DIR_DELTA[d].dx},${r.gy + DIR_DELTA[d].dy}`), to, `${r.id}:${d}`);
      assert.equal(f.rooms[to].doors[OPPOSITE[d]], r.id, `${to}:${OPPOSITE[d]}`);
    }
  }
  // Camino único de izquierda a derecha: inicio → combate → combate → jefe
  assert.deepEqual(f.rooms[0].doors, { right: 1 });
  assert.deepEqual(f.rooms[1].doors, { left: 0, right: 2 });
  assert.deepEqual(f.rooms[2].doors, { left: 1, right: TUT_ROOM.boss });
  // A la arena solo se entra desde la sala de defensa
  const outside = boss.flatMap((r) => Object.values(r.doors)).filter((id) => f.rooms[id!].kind !== 'boss');
  assert.deepEqual(outside, [TUT_ROOM.defend]);
  // Etapa de cada sala
  assert.deepEqual(f.rooms.map((r) => stageOfRoom(r)), ['calm', 'fight', 'defend', 'boss', 'boss', 'boss', 'boss']);
  // La sala de entrenamiento no tiene obstáculos (solo las de combate los llevan)
  assert.ok(layoutFor(f.seed, f.startId, f.rooms[f.startId].kind).every((row) => row.every((c) => c === '.')));
});

test('entrar en una sala lleva la guía a sus pasos; nunca retrocede', () => {
  const p = newTutorial('normal');
  assert.equal(stageOf(p), 'calm');
  assert.equal(stageCounter(p), 'Sala 1/4 · Entrenamiento');
  assert.equal(enterStage(p, 'calm'), false);
  // En el paso de «cruza la puerta», entrar en la sala siguiente pasa a su primer paso
  while (currentStep(p)?.id !== 'door') advance(p, 'continue');
  assert.equal(enterStage(p, 'fight'), true);
  assert.equal(currentStep(p)!.id, 'fight');
  assert.equal(stageCounter(p), 'Sala 2/4 · Primer combate');
  // Volver a la sala de entrenamiento no deshace nada
  assert.equal(enterStage(p, 'calm'), false);
  assert.equal(currentStep(p)!.id, 'fight');
  // Limpiar la sala pasa a «sala limpia», que espera a la puerta
  assert.equal(advance(p, 'clear'), true);
  assert.equal(currentStep(p)!.id, 'door2');
  assert.equal(enterStage(p, 'defend'), true);
  assert.equal(currentStep(p)!.id, 'parry');
  // Cruzar sin acabar los pasos de una sala salta a los de la nueva (la guía no explica lo que queda atrás)
  const q = newTutorial('bossrush');
  assert.equal(enterStage(q, 'boss'), true);
  assert.equal(currentStep(q)!.id, 'bars');
  assert.equal(stageOf(q), 'boss');
  // Con «Saltar paso» por delante de la sala, entrar no retrocede
  const r = newTutorial('tower');
  while (currentStep(r)?.id !== 'parry') advance(r, 'continue');
  assert.equal(enterStage(r, 'fight'), false);
  assert.equal(currentStep(r)!.id, 'parry');
  skipAll(r);
  assert.equal(enterStage(r, 'boss'), false);
  assert.equal(stageOf(r), 'boss');
});

test('la sala del parry no se queda sin enemigos hasta practicarlo (o saltar el paso)', () => {
  const p = newTutorial('normal');
  assert.equal(needsMoreFoes(p, 'fight'), false);
  enterStage(p, 'fight');
  // El primer combate se limpia sin más
  assert.equal(needsMoreFoes(p, 'fight'), false);
  advance(p, 'clear');
  enterStage(p, 'defend');
  assert.equal(currentStep(p)!.id, 'parry');
  assert.equal(needsMoreFoes(p, 'defend'), true);
  // Solo en su sala
  assert.equal(needsMoreFoes(p, 'fight'), false);
  assert.equal(advance(p, 'parry'), true);
  assert.equal(needsMoreFoes(p, 'defend'), false);
  // Saltando el paso tampoco encierra a nadie
  const q = newTutorial('waves');
  enterStage(q, 'defend');
  assert.equal(needsMoreFoes(q, 'defend'), true);
  advance(q, 'continue');
  assert.equal(needsMoreFoes(q, 'defend'), false);
  skipAll(q);
  assert.equal(needsMoreFoes(q, 'defend'), false);
});

test('el jefe no cae hasta el último paso', () => {
  const p = newTutorial('normal');
  assert.ok(bossHpFloor(p) > 0);
  enterStage(p, 'boss');
  assert.ok(bossHpFloor(p) > 0);
  while (currentStep(p)?.id !== 'finish') advance(p, 'continue');
  assert.equal(bossHpFloor(p), 0);
  skipAll(p);
  assert.equal(bossHpFloor(p), 0);
});

test('bonos: muy potenciado, recargas cortas y no se cae', () => {
  const base = { damage: 3, fireDelay: 400, speed: 200, maxHp: 6, range: 500 };
  const s = tutorialStats(base);
  assert.ok(s.damage >= base.damage * 3);
  assert.ok(s.fireDelay < base.fireDelay);
  assert.ok(s.speed > base.speed);
  assert.ok(s.maxHp >= TUTORIAL_BONUS.minHp);
  assert.equal(s.range, 500);
  assert.equal(shortCooldown(5000, 1000, 150), 1150);
  assert.equal(shortCooldown(1100, 1000, 150), 1100);
  assert.equal(refillHp(5, 40), 40);
  assert.equal(refillHp(30, 40), 30);
  // En las salas de práctica solo sube la vida: daño, cadencia y velocidad son los de verdad
  const practice = tutorialStats(base, false);
  assert.equal(practice.damage, base.damage);
  assert.equal(practice.fireDelay, base.fireDelay);
  assert.equal(practice.speed, base.speed);
  assert.equal(practice.maxHp, s.maxHp);
  assert.equal(practice.range, 500);
});

test('sandbox: lo que se guarda en el tutorial se tira; solo queda el tutorial jugado', () => {
  const prev = activeStorage();
  try {
    const real = new MemoryStorage({ 'pokeisaac.tickets': '10', 'pokeisaac.tutorial': JSON.stringify({ seen: ['move'], off: false }) });
    setActiveStorage(real);
    enterSandbox();
    assert.ok(inSandbox());
    const box = activeStorage()!;
    assert.notEqual(box, real);
    assert.equal(box.getItem('pokeisaac.tickets'), '10');
    box.setItem('pokeisaac.tickets', '9999');
    box.setItem('pokeisaac.records', '{"normal":99}');
    enterSandbox(); // segunda vez: no cambia
    assert.equal(activeStorage(), box);
    leaveSandbox('bossrush');
    assert.equal(inSandbox(), false);
    assert.equal(activeStorage(), real);
    assert.equal(real.getItem('pokeisaac.tickets'), '10');
    assert.equal(real.getItem('pokeisaac.records'), null);
    const st = parseTutorial(real.getItem('pokeisaac.tutorial'));
    assert.deepEqual(st.seen, ['move']);
    assert.ok(practiced(st, 'bossrush'));
    leaveSandbox('normal'); // fuera del sandbox: nada
    assert.equal(practiced(parseTutorial(real.getItem('pokeisaac.tutorial')), 'normal'), false);
  } finally {
    setActiveStorage(prev);
  }
});

test('copia de un almacenamiento con claves (localStorage) y oferta la primera vez', () => {
  const m = new Map([['pokeisaac.a', '1'], ['otro', '2']]);
  const ls = { get length() { return m.size; }, key: (i: number) => [...m.keys()][i] ?? null, getItem: (k: string) => m.get(k) ?? null, setItem: () => {} };
  assert.deepEqual(storageCopy(ls), { 'pokeisaac.a': '1' });
  assert.deepEqual(storageCopy(null), {});
  const s = emptyTutorial();
  assert.equal(shouldOfferTutorial(s, 'normal'), true);
  assert.equal(shouldOfferTutorial(markPracticed(s, 'normal'), 'normal'), false);
  assert.equal(shouldOfferTutorial(s, null), false);
  assert.equal(markPracticed(markPracticed(s, 'tower'), 'tower').practice.length, 1);
});

test('poco texto en cada cartel: se lee mientras se juega', () => {
  for (const m of TUTORIAL_MODES) for (const s of tutorialSteps(m)) for (const t of [s.text, s.touch ?? '']) assert.ok(t.length <= 200, `${m} ${s.id}: ${t.length} letras`);
});
