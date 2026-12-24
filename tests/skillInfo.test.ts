import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FORM_LABEL, skillLook } from '../src/data/skillInfo.ts';
import { TYPE_STYLES } from '../src/data/movePatterns.ts';
import { MOTIFS } from '../src/data/moveSignatures.ts';

test('cada estilo de ataque tiene símbolo, nombre de forma y recarga', () => {
  for (const [type, list] of Object.entries(TYPE_STYLES)) for (const st of list) {
    const l = skillLook({ id: 1, name: st.id, type, power: 60, cooldown: 1000 });
    assert.ok(l.motif in MOTIFS, `${st.id}: ${l.motif}`);
    assert.ok(FORM_LABEL[l.kind], `${st.id}: ${l.kind}`);
    assert.ok(l.secs > 0);
  }
});

test('un poder fusionado usa el símbolo de su primer tipo y su recarga tal cual', () => {
  const l = skillLook({ id: 1, name: 'x', type: 'fire', power: 90, cooldown: 1500, fusion: { recipe: 'fire+water', types: ['fire', 'water'], from: ['a', 'b'] } });
  assert.equal(l.motif, 'llamas');
  assert.equal(l.form, 'Fusión');
  assert.equal(l.secs, 1.5);
});
