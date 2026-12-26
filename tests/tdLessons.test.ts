// Ejecutar con `npm test`. Lecciones de Nora en la Defensa de torres.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shouldTeachTd, TD_LESSON_IDS, TD_LESSONS } from '../src/data/towerDefense/lessons.ts';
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
  const all = TD_LESSON_IDS.flatMap((id) => TD_LESSONS[id]);
  for (const p of all) for (const t of [p.text, p.touch ?? '']) {
    assert.ok(t.length <= 125, `${t.length}: ${t}`);
    assert.doesNotMatch(t, /Enter|Espacio|clic|cruceta|\bLT\b|\bRT\b|tecla/, t);
  }
  const text = all.map((p) => p.text).join(' ');
  for (const w of ['camino', 'dinero', 'casilla libre', 'oleada', 'rama', 'evoluciona', 'habilidades', 'voladores']) assert.ok(text.includes(w), w);
});
