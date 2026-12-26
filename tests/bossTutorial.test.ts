// Ejecutar con `npm test`. Tutorial (bossTutorial.ts): el curso de Nora por salas, las lecciones cortas y Arceus.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  advance, bossHpFloor, currentStep, enterSandbox, enterStage, goalCount, hasTutorial, inSandbox, isLesson, knowsBasics, leaveSandbox, LOOT_ROCKS,
  markPracticed, newTutorial, nextWave, pageText, pendingTalk, practiced, PRACTICE_FOES, refillHp, shortCooldown, shouldOfferTutorial, skipAll,
  stageInfo, stageOf, stageOfRoom, storageCopy, talkDone, TUTORIAL_ACTIVE, TUTORIAL_BONUS, TUTORIAL_MODES, tutButtons, tutorialFloor,
  tutorialModeFor, tutorialPlan, tutorialStats, tutorialSteps, type TutProgress,
} from '../src/data/bossTutorial.ts';
import { DIR_DELTA, DIRS, OPPOSITE, repairBossArena, BOSS_ARENA_MIN } from '../src/level/floorGen.ts';
import { COLS, layoutFor, ROWS } from '../src/level/roomLayouts.ts';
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

const LESSONS = TUTORIAL_MODES.flatMap((m) => [false, true].map((short) => ({ m, short, tag: `${m}${short ? ' corta' : ''}` })));
/** Lleva la guía hasta el paso `id`, escuchando a Nora y saltando los objetivos. */
const goTo = (p: TutProgress, id: string) => {
  for (let i = 0; i < 80 && currentStep(p) && currentStep(p)!.id !== id; i++) if (pendingTalk(p).length) talkDone(p) || advance(p, 'continue'); else advance(p, 'continue');
  assert.equal(currentStep(p)?.id, id);
};

test('el curso enseña a jugar entero antes del jefe, y la lección corta solo lo que cambia', () => {
  const ids = (m: (typeof TUTORIAL_MODES)[number], short = false) => tutorialSteps(m, short).map((s) => s.id);
  for (const m of TUTORIAL_MODES) {
    for (const id of ['move', 'shoot', 'power', 'active', 'dash', 'parry', 'key', 'chest', 'item', 'bomb', 'potion', 'fight', 'map', 'mode', 'form', 'win']) assert.ok(ids(m).includes(id), `${m}: ${id}`);
    assert.equal(new Set(ids(m)).size, ids(m).length);
    const all = tutorialSteps(m).flatMap((s) => (s.talk ?? []).map((t) => t.text)).join(' ');
    for (const word of ['poderes', 'parry', 'esquiva', 'llave', 'bomba', 'poción', 'mapa', 'Poké Ball', 'escudo azul', 'fusionar']) assert.ok(all.includes(word), `${m}: habla de ${word}`);
  }
  // Normal no tiene lección corta: es donde se aprende todo
  assert.deepEqual(ids('normal', true), ids('normal'));
  assert.deepEqual(ids('waves', true), ['mode', 'door1', 'fight', 'bye']);
  assert.deepEqual(ids('endless', true), ['mode', 'door1', 'fight', 'bye']);
  assert.deepEqual(ids('bossrush', true), ['mode', 'door1', 'form', 'win']);
  assert.deepEqual(ids('tower', true), ['mode', 'door1', 'form', 'win']);
  // Lo que se cuenta del modo cambia de uno a otro
  const text = (m: (typeof TUTORIAL_MODES)[number]) => tutorialSteps(m).find((s) => s.id === 'mode')!.talk!.map((t) => t.text).join(' ');
  assert.equal(new Set(TUTORIAL_MODES.map(text)).size, TUTORIAL_MODES.length);
});

test('las salas van en orden y cada una acaba con su puerta', () => {
  for (const { m, short, tag } of LESSONS) {
    const plan = tutorialPlan(m, short);
    const steps = tutorialSteps(m, short);
    const order = steps.map((s) => plan.indexOf(s.stage));
    assert.ok(order.every((n) => n >= 0), tag);
    assert.deepEqual(order, [...order].sort((a, b) => a - b), tag);
    assert.deepEqual([...new Set(steps.map((s) => s.stage))], [...plan], tag);
    for (const st of plan.slice(0, -1)) assert.equal(steps.filter((s) => s.stage === st).at(-1)!.goal?.until, 'room', `${tag}: ${st}`);
    // Todo paso explica algo o pide algo, y nada de antes del jefe pide algo que solo pasa contra él
    assert.ok(steps.every((s) => s.talk?.length || s.goal), tag);
    assert.ok(steps.filter((s) => s.stage !== 'boss').every((s) => s.goal?.until !== 'transform' && s.goal?.until !== 'win'), tag);
  }
  // Solo hay enemigos en la sala de combate; las demás nacen limpias
  for (const st of tutorialPlan('normal', false)) assert.equal(PRACTICE_FOES[st] > 0, st === 'fight', st);
  assert.deepEqual(tutorialPlan('normal', false).filter((s) => !isLesson(s)), ['fight', 'boss']);
  assert.ok(activeById(TUTORIAL_ACTIVE), 'el objeto activo del tutorial existe');
});

test('en táctil no se habla de teclas ni del mando, y en ninguno se nombran: van dibujadas', () => {
  for (const { m, short, tag } of LESSONS)
    for (const s of tutorialSteps(m, short))
      for (const t of [...(s.talk ?? []).flatMap((p) => [pageText(p, true), pageText(p, false)]), s.goal?.text ?? '']) assert.doesNotMatch(t, /W A S D|stick|cruceta|Mayús|\bRT\b|\bLB\b|Espacio|tecla|clic/, `${tag} ${s.id}`);
  assert.doesNotMatch(Object.values(tutButtons(true)).join(' '), /R3|L3|\bT\b|\bN\b/);
  assert.match(tutButtons(false).next, /T/);
  assert.equal(pageText({ text: 'a', touch: 'b' }, true), 'b');
  assert.equal(pageText({ text: 'a', touch: 'b' }, false), 'a');
  assert.equal(pageText({ text: 'a' }, true), 'a');
});

test('primero habla Nora y luego se hace: el objetivo no cuenta hasta haberla oído', () => {
  const p = newTutorial('normal');
  assert.equal(currentStep(p)!.id, 'move');
  assert.ok(pendingTalk(p).length > 1);
  assert.equal(advance(p, 'mark'), 'no');
  assert.equal(advance(p, 'continue'), 'no');
  assert.equal(talkDone(p), false); // tiene objetivo: no cambia de paso
  assert.deepEqual(pendingTalk(p), []);
  assert.deepEqual(goalCount(p), { n: 0, of: 3 });
  assert.equal(advance(p, 'target'), 'no');
  assert.equal(advance(p, 'mark'), 'count');
  assert.equal(advance(p, 'mark'), 'count');
  assert.deepEqual(goalCount(p), { n: 2, of: 3 });
  assert.equal(advance(p, 'mark'), 'step');
  assert.equal(currentStep(p)!.id, 'shoot');
  assert.deepEqual(goalCount(p), { n: 0, of: 3 });
  // Saltar el paso lo da por hecho entero
  talkDone(p);
  assert.equal(advance(p, 'continue'), 'step');
  assert.equal(currentStep(p)!.id, 'door1');
  // Cruzar la puerta cuenta aunque no haya dado tiempo a oírla
  assert.equal(advance(p, 'room'), 'step');
  assert.equal(currentStep(p)!.id, 'power');
  // Un paso sin objetivo acaba al cerrar la charla
  goTo(p, 'map');
  assert.equal(advance(p, 'continue'), 'no');
  assert.equal(talkDone(p), true);
  assert.equal(currentStep(p)!.id, 'mode');
});

test('cada lección se puede acabar jugando y también saltando pasos', () => {
  for (const { m, short, tag } of LESSONS) {
    const p = newTutorial(m, short);
    for (let i = 0; i < 200 && !p.done; i++) {
      const s = currentStep(p)!;
      if (pendingTalk(p).length) { talkDone(p); continue; }
      assert.ok(s.goal, `${tag} ${s.id}`);
      p.heard = true;
      advance(p, s.goal.until);
    }
    assert.ok(p.done, tag);
    assert.equal(currentStep(p), null);
    assert.equal(advance(p, 'continue'), 'no');
    assert.equal(talkDone(p), false);
    const q = newTutorial(m, short);
    skipAll(q);
    assert.ok(q.done && !pendingTalk(q).length);
  }
});

test('piso del tutorial: las salas del plan en fila, con las puertas emparejadas, y la arena del jefe al final', () => {
  for (const { m, short, tag } of LESSONS) {
    const plan = tutorialPlan(m, short);
    const f = tutorialFloor(1234, plan);
    assert.equal(f.startId, 0);
    assert.deepEqual(f.rooms.map((r) => r.id), f.rooms.map((_, i) => i), tag);
    const at = new Map(f.rooms.map((r) => [`${r.gx},${r.gy}`, r.id]));
    assert.equal(at.size, f.rooms.length, tag);
    for (const r of f.rooms) {
      assert.ok(r.gx >= 0 && r.gx < f.cols && r.gy >= 0 && r.gy < f.rows, tag);
      for (const d of DIRS) {
        const to = r.doors[d];
        if (to === undefined) continue;
        // Cada puerta da a la casilla vecina de ese lado y esa casilla tiene la puerta de vuelta
        assert.equal(at.get(`${r.gx + DIR_DELTA[d].dx},${r.gy + DIR_DELTA[d].dy}`), to, `${tag} ${r.id}:${d}`);
        assert.equal(f.rooms[to].doors[OPPOSITE[d]], r.id, `${tag} ${to}:${OPPOSITE[d]}`);
      }
    }
    plan.forEach((st, i) => assert.equal(stageOfRoom(f.rooms[i], plan), st, tag));
    const boss = f.rooms.filter((r) => r.kind === 'boss');
    if (plan.at(-1) === 'boss') {
      assert.equal(f.bossId, plan.length - 1);
      assert.ok(boss.length >= BOSS_ARENA_MIN);
      assert.deepEqual(f.groups, [boss.map((r) => r.id)]);
      // La arena ya es una sola sala grande: el seguro de GameScene no la toca
      assert.equal(repairBossArena(f), f);
      // Se entra solo desde la sala de antes
      assert.deepEqual(boss.flatMap((r) => Object.values(r.doors)).filter((id) => f.rooms[id!].kind !== 'boss'), [plan.length - 2], tag);
    } else assert.equal(boss.length, 0);
    // El cofre, en la sala del botín
    assert.deepEqual(f.chestRooms ?? [], plan.includes('loot') ? [plan.indexOf('loot')] : [], tag);
    // Las salas donde se explica no tienen obstáculos
    for (const r of f.rooms.filter((x) => x.kind !== 'boss' && isLesson(stageOfRoom(x, plan)))) assert.ok(layoutFor(f.seed, r.id, r.kind).every((row) => row.every((c) => c === '.')), `${tag} ${r.id}`);
  }
});

test('las rocas de la bomba no tapan el camino, el cofre ni la llave', () => {
  for (const [x, y] of LOOT_ROCKS) {
    assert.ok(x > 11 && x < COLS - 2 && y > 7 && y < ROWS - 1, `${x},${y}`);
  }
});

test('entrar en una sala lleva la guía a sus pasos; nunca retrocede', () => {
  const p = newTutorial('normal');
  assert.equal(stageOf(p), 'calm');
  assert.deepEqual(stageInfo(p), { n: 1, of: 6, label: 'Moverse y disparar' });
  assert.equal(enterStage(p, 'calm'), false);
  goTo(p, 'door1');
  assert.equal(enterStage(p, 'skills'), true);
  assert.equal(currentStep(p)!.id, 'power');
  assert.ok(pendingTalk(p).length);
  assert.equal(stageInfo(p).n, 2);
  // Volver a la sala de antes no deshace nada
  assert.equal(enterStage(p, 'calm'), false);
  assert.equal(currentStep(p)!.id, 'power');
  // Cruzar sin acabar los pasos de una sala salta a los de la nueva: la guía no explica lo que queda atrás
  assert.equal(enterStage(p, 'loot'), true);
  assert.equal(currentStep(p)!.id, 'key');
  skipAll(p);
  assert.equal(enterStage(p, 'boss'), false);
  assert.equal(stageOf(p), 'boss');
  assert.equal(stageOf(Object.assign(newTutorial('waves', true), { done: true })), 'fight');
});

test('la lección de Oleadas enseña tres rondas seguidas; las demás, una', () => {
  const p = newTutorial('waves', true);
  assert.equal(nextWave(p, 'fight'), false); // aún está en la sala de las reglas
  enterStage(p, 'fight');
  assert.equal(nextWave(p, 'fight'), true);
  assert.equal(nextWave(p, 'fight'), true);
  assert.equal(nextWave(p, 'fight'), false);
  const q = newTutorial('normal');
  enterStage(q, 'fight');
  assert.equal(nextWave(q, 'fight'), false);
  skipAll(p);
  assert.equal(nextWave(p, 'fight'), false);
});

test('el jefe no cae hasta que Nora ha acabado de explicar', () => {
  const p = newTutorial('normal');
  assert.ok(bossHpFloor(p) > 1 / 3, 'ni siquiera llega a sacar el escudo');
  enterStage(p, 'boss');
  assert.ok(bossHpFloor(p) > 0);
  goTo(p, 'win');
  assert.ok(bossHpFloor(p) > 0);
  talkDone(p);
  assert.equal(bossHpFloor(p), 0);
  skipAll(p);
  assert.equal(bossHpFloor(p), 0);
});

test('lo básico se da por sabido después de cualquier tutorial', () => {
  const s = emptyTutorial();
  assert.equal(knowsBasics(s), false);
  assert.equal(knowsBasics(markPracticed(s, 'tower')), true);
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

test('poco texto por página: se lee de un vistazo', () => {
  for (const { m, short, tag } of LESSONS)
    for (const s of tutorialSteps(m, short)) {
      for (const p of s.talk ?? []) for (const t of [p.text, p.touch ?? '']) assert.ok(t.length <= 150, `${tag} ${s.id}: ${t.length} letras`);
      assert.ok((s.talk?.length ?? 0) <= 6, `${tag} ${s.id}: demasiadas páginas`);
      assert.ok((s.goal?.text.length ?? 0) <= 42, `${tag} ${s.id}`);
    }
});
