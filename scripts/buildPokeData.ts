// Genera public/data/pokedata.json: lo único que el juego usa de PokeAPI (tipos, estadísticas, habilidad, evoluciones, qué
// sprites y grito hay, movimientos en español) y de SpriteCollab (tamaño y duración de las animaciones de andar y reposo).
//   node scripts/buildPokeData.ts        (necesita internet; unos minutos la primera vez, lo bajado se queda en .bench/api)
// Conviene repetirlo cuando salga una generación nueva o cambien las hojas de SpriteCollab (borrando antes .bench/api).
// Después, `node scripts/checkPokeData.ts` comprueba que el juego recibe lo mismo que preguntando a PokeAPI.
import { deepStrictEqual } from 'node:assert';
import { writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { api, text } from './apiCache.ts';
import { ABILITY_EFFECTS, pickAbility } from '../src/data/abilities.ts';
import { evolutionsLeft, nextEvolutionIds } from '../src/data/evolution.ts';
import { bossMegaForm } from '../src/data/megaBoss.ts';
import { idFromUrl, localName, typeMoveIds } from '../src/data/moves.ts';
import { HAS, spritesFor, type PackedDexFile } from '../src/data/packedDex.ts';
import { animDataUrl, parseAnimData, type AnimInfo } from '../src/data/pmdAnim.ts';
import { pmdAvailable, pmdMega, pmdShiny } from '../src/data/pmdForms.ts';
import { parseApiStats } from '../src/data/pokeStats.ts';
import { gmaxFormName, megaFormName } from '../src/data/powerForm.ts';
import { REGIONAL_FORMS } from '../src/data/regionalForms.ts';

const OUT = 'public/data/pokedata.json';
const PARALLEL = 8;
const TYPES = ['normal', 'fire', 'water', 'grass', 'electric', 'ice', 'fighting', 'poison', 'ground', 'flying', 'psychic', 'bug', 'rock', 'ghost', 'dragon', 'dark', 'steel', 'fairy'];

/** Varias a la vez, sin pasarse, en el mismo orden. */
async function pool<T, R>(what: string, items: readonly T[], job: (x: T) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  let done = 0;
  await Promise.all(Array.from({ length: PARALLEL }, async () => {
    while (next < items.length) {
      const k = next++;
      out[k] = await job(items[k]);
      if (++done % 200 === 0 || done === items.length) console.log(`${what}: ${done}/${items.length}`);
    }
  }));
  return out;
}

/* eslint-disable @typescript-eslint/no-explicit-any */
function has(p: any): number {
  const s = p.sprites;
  return (s.front_default ? HAS.front : 0) | (s.back_default ? HAS.back : 0) | (s.front_shiny ? HAS.shinyFront : 0) | (s.back_shiny ? HAS.shinyBack : 0) |
    (s.other['official-artwork'].front_default ? HAS.artwork : 0) | (p.cries?.latest ? HAS.cry : 0) | (p.cries?.legacy ? HAS.oldCry : 0);
}

// --- Especies, evoluciones y formas ---
const names: { name: string; url: string }[] = (await api('pokemon')).results;
const species = ((await api('pokemon-species')).results as { url: string }[]).map((s) => idFromUrl(s.url));
const abilityIds = new Map(((await api('ability')).results as { name: string; url: string }[]).map((a) => [a.name, idFromUrl(a.url)]));

/** [nombre] o [nombre, nombre en español]: solo hace falta si no está en la tabla de abilities.ts. */
const abilityOf = async (p: any): Promise<string[] | null> => {
  const name = pickAbility((p.abilities ?? []).map((a: any) => ({ name: a.ability.name, hidden: a.is_hidden, slot: a.slot })));
  if (!name) return null;
  return ABILITY_EFFECTS[name] ? [name] : [name, localName((await api(`ability/${abilityIds.get(name)}`)).names, name)];
};

/** Los datos de un Pokémon; si sus sprites no están donde siempre, se para: habría que guardar su dirección. */
async function monRow(id: number): Promise<{ row: number[]; ability: string[] | null; evo: number[] }> {
  const p = await api(`pokemon/${id}`);
  const bits = has(p);
  const s = p.sprites;
  const front = s.front_default ?? s.other['official-artwork'].front_default;
  const shinyFront = s.front_shiny ?? front;
  deepStrictEqual(spritesFor(id, bits), { front, back: s.back_default ?? front, shinyFront, shinyBack: s.back_shiny ?? shinyFront });
  const types = p.types.map((t: any) => TYPES.indexOf(t.type.name));
  if (types.length > 2 || types.includes(-1)) throw new Error(`Tipos raros en ${id}`);
  const b = parseApiStats(p.stats);
  const row = [id, bits, types[0] ?? -1, types[1] ?? -1, b.hp, b.attack, b.defense, b.spAttack, b.spDefense, b.speed];
  const ability = await abilityOf(p);
  if (id > 10000) return { row, ability, evo: [-1] }; // PokeAPI no tiene la especie de una forma
  const url = (await api(`pokemon-species/${id}`)).evolution_chain?.url;
  if (!url) return { row, ability, evo: [0] };
  const { chain } = await api(`evolution-chain/${idFromUrl(url)}`);
  return { row, ability, evo: [evolutionsLeft(chain, id), ...nextEvolutionIds(chain, id)] };
}

const ids = [...species, ...REGIONAL_FORMS.map((r) => r.id)];
const rows = await pool('Pokémon', ids, monRow);
// Las listas se numeran al final, con todo bajado: así el fichero sale siempre igual
const abilities: string[][] = [];
const mon = rows.map(({ row, ability, evo }) => {
  if (!ability) return [...row, -1, ...evo];
  const k = abilities.findIndex((a) => a[0] === ability[0]);
  return [...row, k >= 0 ? k : abilities.push(ability) - 1, ...evo];
});

const formNames = new Set<string>();
for (const id of ids) for (const n of [megaFormName(id), gmaxFormName(id), bossMegaForm(id, () => 0), bossMegaForm(id, () => 0.99)]) if (n) formNames.add(n);
const forms: PackedDexFile['forms'] = {};
for (const n of [...formNames].sort()) {
  const hit = names.find((x) => x.name === n);
  if (!hit) { console.log(`Sin datos de la forma ${n}: se seguirá preguntando a la red`); continue; }
  const id = idFromUrl(hit.url);
  forms[n] = [id, has(await api(`pokemon/${id}`))];
}

// --- Movimientos de cada tipo ---
const typeList: { name: string; url: string }[] = (await api('type')).results;
const typeMoves = await pool('Tipos', TYPES, async (t) => typeMoveIds((await api(`type/${idFromUrl(typeList.find((x) => x.name === t)!.url)}`)).moves));
const moveIds = [...new Set(typeMoves.flat())].sort((a, b) => a - b);
const moves = await pool('Movimientos', moveIds, async (id): Promise<[number, number, number, string]> => {
  const m = await api(`move/${id}`);
  return [m.id, TYPES.indexOf(m.type.name), m.power ?? 0, localName(m.names, m.name.replace(/-/g, ' '))];
});

// --- Hojas de SpriteCollab ---
const anims = async (id: number): Promise<Record<string, AnimInfo> | null> => {
  const xml = await text(animDataUrl(id));
  return xml === null ? null : parseAnimData(xml);
};
const pmdIds = [...ids, ...species.flatMap((id) => pmdMega(id) ?? [])].filter(pmdAvailable);
const read = await pool('Hojas', pmdIds, async (id) => [await anims(id), await anims(pmdShiny(id))]);
const sheets: string[] = [];
const pack = (a: AnimInfo | undefined): number => {
  if (!a) return -1;
  const s = `${a.frameWidth},${a.frameHeight},${a.durations.join(' ')}`;
  const k = sheets.indexOf(s);
  return k >= 0 ? k : sheets.push(s) - 1;
};
const pmd = pmdIds.map((id, i) => [id, ...read[i].flatMap((a) => (a ? [pack(a.Walk), pack(a.Idle)] : [-2, -2]))]);

const file: PackedDexFile = { types: TYPES, typeMoves, abilities, mon, forms, moves, sheets, pmd };
const json = JSON.stringify(file);
writeFileSync(OUT, json);
console.log(`${OUT}: ${Math.round(json.length / 1024)} KB (${Math.round(gzipSync(json).length / 1024)} KB comprimido), ${mon.length} Pokémon, ${moves.length} movimientos, ${pmd.length} hojas`);
