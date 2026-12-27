// PokeAPI y SpriteCollab con copia en disco (.bench/api), para los guiones que leen miles de fichas.
// Los datos salen de PokeAPI/api-data, que es lo mismo que sirve pokeapi.co, en ficheros.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';

const API = 'https://raw.githubusercontent.com/PokeAPI/api-data/master/data/api/v2';
const CACHE = '.bench/api';
mkdirSync(CACHE, { recursive: true });

/** Texto de una URL; null si no existe (404). */
export async function text(url: string, tries = 5): Promise<string | null> {
  const file = `${CACHE}/${createHash('sha1').update(url).digest('hex')}`;
  if (existsSync(file)) return gunzipSync(readFileSync(file)).toString() || null;
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(30_000) });
      if (!res.ok && res.status !== 404) throw new Error(`HTTP ${res.status}`);
      const body = res.ok ? await res.text() : '';
      writeFileSync(file, gzipSync(body, { level: 4 }));
      return body || null;
    } catch (err) {
      if (attempt >= tries) throw new Error(`${url}: ${(err as Error).message}`);
      await new Promise((r) => setTimeout(r, 700 * attempt));
    }
  }
}

/** Una ficha de PokeAPI por su ruta (`pokemon/25`; aquí solo valen los números, no los nombres). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function api(path: string): Promise<any> {
  const t = await text(`${API}/${path}/index.json`);
  if (t === null) throw new Error(`No existe ${path}`);
  return JSON.parse(t);
}
