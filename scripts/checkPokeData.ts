// ¿El juego recibe lo mismo de public/data/pokedata.json que preguntando a PokeAPI y a SpriteCollab? Llama a las mismas funciones
// del juego dos veces (con el fichero y sin él) para todos los Pokémon, formas, tipos, movimientos y hojas, y compara.
//   node scripts/buildPokeData.ts && node scripts/checkPokeData.ts [--antes otra/copia/del/juego]
// Con `--antes`, lo de la red lo responde el código de esa otra copia (p. ej. una versión anterior).
import { isDeepStrictEqual } from 'node:util';
import { readFileSync } from 'node:fs';
import { createServer } from 'vite';
import { api, text } from './apiCache.ts';
import { mulberry32 } from '../src/level/floorGen.ts';
import { readPackedDex, type PackedDexFile } from '../src/data/packedDex.ts';
import { animDataUrl, parseAnimData } from '../src/data/pmdAnim.ts';
import { idFromUrl } from '../src/data/moves.ts';

type Api = typeof import('../src/data/pokeapi.ts');
const at = process.argv.indexOf('--antes');
const before = at > 0 ? process.argv[at + 1] : '.';
const file = JSON.parse(readFileSync('public/data/pokedata.json', 'utf8')) as PackedDexFile;

// PokeAPI también responde por nombre: aquí se busca su número
const byName = new Map<string, number>();
for (const kind of ['pokemon', 'type', 'ability']) for (const x of (await api(kind)).results as { name: string; url: string }[]) byName.set(`${kind}/${x.name}`, idFromUrl(x.url));

const json = (body: string | null) => new Response(body ?? '', { status: body === null ? 404 : 200 });
let asked: string[] = [];
/** La red de mentira: los ficheros del juego (con o sin pokedata.json) y PokeAPI desde la copia en disco. */
const net = (withFile: boolean) => async (input: unknown): Promise<Response> => {
  const url = String(input);
  if (url.endsWith('data/pokedata.json')) return json(withFile ? readFileSync('public/data/pokedata.json', 'utf8') : null);
  if (url.endsWith('data/species-index.json')) return json(readFileSync('public/data/species-index.json', 'utf8'));
  const m = url.match(/^https:\/\/pokeapi\.co\/api\/v2\/([a-z-]+)\/([a-z0-9-]+)\/?$/);
  if (!m) return json(null);
  asked.push(`${m[1]}/${m[2]}`);
  const id = /^\d+$/.test(m[2]) ? Number(m[2]) : byName.get(`${m[1]}/${m[2]}`);
  const body = id === undefined ? null : await api(`${m[1]}/${id}`).then(JSON.stringify).catch(() => null);
  return json(body?.replaceAll('"/api/v2/', '"https://pokeapi.co/api/v2/') ?? null);
};

const ids = file.mon.map((r) => r[0]);
/** Todas las preguntas que hace el juego, con su respuesta (o «falla»). */
async function answers(root: string, withFile: boolean): Promise<Map<string, unknown>> {
  const server = await createServer({ root, configFile: false, logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true } });
  const real = globalThis.fetch;
  globalThis.fetch = net(withFile) as typeof fetch;
  asked = [];
  const out = new Map<string, unknown>();
  const ask = async (what: string, job: Promise<unknown>) => void out.set(what, await job.catch(() => 'falla'));
  try {
    const g = (await server.ssrLoadModule('/src/data/pokeapi.ts')) as Api;
    for (const id of ids) {
      await ask(`ficha ${id}`, g.fetchPokemonCard(id));
      await ask(`habilidad ${id}`, g.fetchAbility(id));
      await ask(`grito ${id}`, g.fetchCryUrl(id));
      await ask(`evoluciones ${id}`, g.fetchNextEvolutions(id));
      await ask(`le quedan ${id}`, g.fetchEvolutionsLeft(id));
    }
    for (const n of Object.keys(file.forms)) await ask(`forma ${n}`, g.fetchFormSprites(n));
    for (const t of file.types) await ask(`tipo ${t}`, g.fetchTypeMoveIds(t));
    for (const m of file.moves) await ask(`movimiento ${m[0]}`, g.fetchMoveInfo(m[0]));
    // Los poderes de cada pareja de tipos con la misma semilla, y cuánto azar se ha gastado
    for (const a of file.types) for (const b of file.types) {
      const rng = mulberry32(byName.get(`type/${a}`)! * 100 + byName.get(`type/${b}`)!);
      await ask(`poderes ${a} ${b}`, g.fetchAttackMovesForTypes(a === b ? [a] : [a, b], 10, rng).then((l) => [l, rng()]));
    }
    console.log(`${withFile ? 'Con' : 'Sin'} el fichero: ${out.size} respuestas, ${asked.length} peticiones a PokeAPI`);
  } finally {
    globalThis.fetch = real;
    await server.close();
  }
  return out;
}

const old = await answers(before, false);
const now = await answers('.', true);
if (asked.length) console.log('Con el fichero todavía preguntan a la red:', [...new Set(asked)].slice(0, 12).join(', '), asked.length > 12 ? '…' : '');

const dex = readPackedDex(file);
for (const [plain] of file.pmd) for (const id of [plain, plain + 100_000_000]) {
  const xml = await text(animDataUrl(id));
  const a = xml === null ? null : parseAnimData(xml);
  // Del AnimData el juego solo usa andar y reposo
  old.set(`hoja ${id}`, a && { ...(a.Walk && { Walk: a.Walk }), ...(a.Idle && { Idle: a.Idle }) });
  now.set(`hoja ${id}`, dex.anims(id));
}

const bad = [...old].filter(([k, v]) => !isDeepStrictEqual(v, now.get(k)));
for (const [k, v] of bad.slice(0, 20)) console.log(`DISTINTO ${k}\n  antes ${JSON.stringify(v)?.slice(0, 300)}\n  ahora ${JSON.stringify(now.get(k))?.slice(0, 300)}`);
console.log(`${old.size} respuestas comparadas, ${[...old.values()].filter((v) => v === 'falla').length} fallan en los dos, ${bad.length} distintas`);
process.exit(bad.length || old.size !== now.size ? 1 : 0);
