// Ejecutar con `npm test`. Lecciones de Nora en la Defensa de torres.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newTdCourse, shouldTeachTd, TD_COURSE, TD_LESSON_IDS, TD_LESSONS, TD_PERK_PAGES, tdCourseDone, tdCourseEvent, tdCourseHeard, tdCourseStep } from '../src/data/towerDefense/lessons.ts';
import { disableTips, emptyTutorial, markTipSeen, parseTutorial } from '../src/data/tutorial.ts';

test('cada lección sale una vez, se guarda y se puede quitar', () => {
  let s = emptyTutorial();
  for (const id of TD_LESSON_IDS) {
    assert.ok(shouldTeachTd(s, id));
    s = markTipSeen(s, id);
    assert.ok(!shouldTeachTd(s, id));
  }
  assert.deepEqual(parseTutorial(JSON.stringify(s)).seen.sort(), [...TD_LESSON_IDS].sort());
  assert.ok(TD_LESSON_IDS.every((id) => !shouldTeachTd(disableTips(emptyTutorial()), id)));
});

test('páginas cortas, sin teclas (van dibujadas en los botones), y entre todas cuentan cómo se juega', () => {
  const all = [...TD_LESSON_IDS.flatMap((id) => TD_LESSONS[id]), ...TD_COURSE.flatMap((s) => s.talk), ...TD_PERK_PAGES];
  for (const p of all) for (const t of [p.text, p.touch ?? '']) {
    assert.ok(t.length <= 125, `${t.length}: ${t}`);
    assert.doesNotMatch(t, /Enter|Espacio|clic|cruceta|\bLT\b|\bRT\b|tecla/, t);
  }
  const text = all.map((p) => p.text).join(' ');
  for (const w of ['camino', 'dinero', 'casilla libre', 'oleada', 'rama', 'evoluciona', 'habilidades', 'voladores']) assert.ok(text.includes(w), w);
});

test('tutorial de la Defensa: primero habla Nora, luego se hace, y se puede acabar jugando o saltando', () => {
  assert.deepEqual(TD_COURSE.map((s) => s.id), ['place', 'wave', 'upgrade', 'skill', 'hold', 'bye']);
  const c = newTdCourse();
  assert.equal(tdCourseEvent(c, 'place'), 'no'); // aún no la ha oído
  assert.equal(tdCourseHeard(c), false);
  assert.equal(tdCourseEvent(c, 'wave'), 'no');
  assert.equal(tdCourseEvent(c, 'place'), 'count');
  assert.equal(tdCourseEvent(c, 'place'), 'step');
  assert.equal(tdCourseStep(c)!.id, 'wave');
  for (const skip of [false, true]) {
    const d = newTdCourse();
    for (let i = 0; i < 40 && !tdCourseDone(d); i++) {
      const g = tdCourseStep(d)!.goal;
      if (!d.heard) tdCourseHeard(d);
      else tdCourseEvent(d, skip ? 'continue' : g!.until);
    }
    assert.ok(tdCourseDone(d));
    assert.equal(tdCourseEvent(d, 'continue'), 'no');
  }
  for (const s of TD_COURSE) assert.ok((s.goal?.text.length ?? 0) <= 42, s.id);
});
