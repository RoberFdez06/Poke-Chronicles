// Ejecutar con `npm test`. Las copias de PokeAPI del paquete sin conexión sirven de vara de medir: el fichero compacto tiene
// que decir lo mismo. (La comparación con todo PokeAPI y SpriteCollab: scripts/checkPokeData.ts.)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { ABILITY_EFFECTS, pickAbility } from '../src/data/abilities.ts';
import { evolutionsLeft, nextEvolutionIds } from '../src/data/evolution.ts';
import type { SpeciesFact } from '../src/data/gacha.ts';
import { idFromUrl, localName } from '../src/data/moves.ts';
import { cryFor, HAS, readPackedDex, spritesFor, type PackedDexFile } from '../src/data/packedDex.ts';
import { pmdAvailable, pmdMega, pmdShiny } from '../src/data/pmdForms.ts';
import { parseApiStats, statTotal } from '../src/data/pokeStats.ts';
import { GMAX_FORMS, megaFormName } from '../src/data/powerForm.ts';
import { withRegionalForms } from '../src/data/regionalForms.ts';

const read = (path: string) => JSON.parse(readFileSync(`public/data/${path}`, 'utf8'));
const file = read('pokedata.json') as PackedDexFile;
const dex = readPackedDex(file);
const list = (dir: string) => readdirSync(`public/data/offline/${dir}`).map((f) => read(`offline/${dir}/${f}`));

test('cada especie y forma regional del juego está, con sus tipos y sus estadísticas', () => {
  const index = withRegionalForms(read('species-index.json') as SpeciesFact[]);
  for (const s of index) {
    const m = dex.mon(s.id);
    assert.ok(m, `falta ${s.id}`);
    assert.deepEqual(m.types, s.types, `tipos de ${s.id}`);
    // La suma de las formas regionales va escrita a mano en regionalForms.ts
    if (s.id < 10000) assert.equal(statTotal(m.stats), s.bst, `estadísticas de ${s.id}`);
  }
  assert.equal(dex.mon(99999), undefined);
});

test('dice lo mismo que las fichas de PokeAPI del paquete sin conexión', () => {
  const chains = new Map(list('evolution-chain').map((c) => [c.id, c.chain]));
  const species = new Map(list('pokemon-species').map((s) => [s.id, s]));
  const abilities = new Map(list('ability').map((a) => [a.name, a]));
  let evolved = 0;
  for (const p of list('pokemon')) {
    const m = dex.mon(p.id)!;
    assert.deepEqual(m.types, p.types.map((t: { type: { name: string } }) => t.type.name));
    assert.deepEqual(m.stats, parseApiStats(p.stats));
    const name = pickAbility(p.abilities.map((a: { ability: { name: string }; is_hidden: boolean; slot: number }) => ({ name: a.ability.name, hidden: a.is_hidden, slot: a.slot })));
    const own = name !== null && !ABILITY_EFFECTS[name];
    assert.deepEqual(dex.ability(p.id), own ? { id: name, nameEs: localName(abilities.get(name)?.names, name) } : { id: name }, `habilidad de ${p.id}`);
    const chain = chains.get(idFromUrl(species.get(p.id).evolution_chain.url));
    if (!chain) continue;
    evolved++;
    assert.deepEqual(dex.nextEvolutions(p.id), nextEvolutionIds(chain, p.id));
    assert.equal(dex.evolutionsLeft(p.id), evolutionsLeft(chain, p.id));
  }
  assert.ok(evolved > 80);
  for (const m of list('move')) assert.deepEqual(dex.move(m.id), { id: m.id, name: localName(m.names, m.name), type: m.type.name, power: m.power });
});

test('los movimientos de cada tipo, todos con su ficha', () => {
  assert.equal(file.types.length, 18);
  for (const t of file.types) {
    const ids = dex.typeMoves(t)!;
    assert.ok(ids.length > 20, t);
    for (const id of ids) assert.equal(dex.move(id)?.type, t);
  }
  assert.equal(dex.typeMoves('nada'), undefined);
  assert.equal(dex.move(99999), undefined);
});

test('sprites: lo que falte se cubre con lo que haya', () => {
  const at = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon';
  assert.deepEqual(spritesFor(25, 15), { front: `${at}/25.png`, back: `${at}/back/25.png`, shinyFront: `${at}/shiny/25.png`, shinyBack: `${at}/back/shiny/25.png` });
  assert.deepEqual(spritesFor(25, HAS.front | HAS.shinyFront), { front: `${at}/25.png`, back: `${at}/25.png`, shinyFront: `${at}/shiny/25.png`, shinyBack: `${at}/shiny/25.png` });
  const art = `${at}/other/official-artwork/25.png`;
  assert.deepEqual(spritesFor(25, HAS.artwork), { front: art, back: art, shinyFront: art, shinyBack: art });
  assert.ok(cryFor(25, HAS.cry | HAS.oldCry)?.endsWith('/latest/25.ogg'));
  assert.ok(cryFor(25, HAS.oldCry)?.endsWith('/legacy/25.ogg'));
  assert.equal(cryFor(25, 0), null);
});

test('megas y Gigamax: las que PokeAPI tiene, con su sprite', () => {
  const names = [...GMAX_FORMS.values(), ...file.mon.map((r) => megaFormName(r[0])).filter((n) => n !== null)];
  for (const n of names) assert.notEqual(dex.form(n), undefined, n);
  assert.ok(dex.form('charizard-mega-x')?.front.endsWith('/10034.png'));
  assert.equal(dex.form('nada'), undefined);
});

test('hojas de SpriteCollab: están todas las que el juego puede pedir, y sin hoja shiny es null', () => {
  for (const r of file.mon) {
    for (const id of [r[0], pmdMega(r[0])]) {
      if (id === null || !pmdAvailable(id)) continue;
      const a = dex.anims(id);
      assert.ok(a?.Walk && a.Walk.frameWidth > 0 && a.Walk.durations.length > 0, `hoja ${id}`);
      assert.notEqual(dex.anims(pmdShiny(id)), undefined, `hoja shiny ${id}`);
    }
  }
  assert.deepEqual(dex.anims(25)?.Walk, { frameWidth: 32, frameHeight: 40, durations: [8, 10, 8, 10] });
  assert.equal(dex.anims(99999), undefined);
  assert.ok(file.pmd.some(([id]) => dex.anims(pmdShiny(id)) === null));
});
