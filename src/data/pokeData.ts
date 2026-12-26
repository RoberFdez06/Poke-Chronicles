// Carga public/data/pokedata.json (lo genera scripts/buildPokeData.ts), una sola vez para todo el juego.
import { readPackedDex, type PackedDex, type PackedDexFile } from './packedDex';
import { NETWORK_TIMEOUT_MS, withTimeout } from './offline';
import { loadSpeciesNames } from './speciesIndex';

let cached: Promise<PackedDex> | null = null;

function load(): Promise<PackedDex> {
  cached ??= (async () => {
    const res = await withTimeout(fetch(`${import.meta.env.BASE_URL}data/pokedata.json`), NETWORK_TIMEOUT_MS, 'pokedata.json');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return readPackedDex((await res.json()) as PackedDexFile);
  })().catch((err) => {
    cached = null; // se podrá reintentar
    throw err;
  });
  return cached;
}

/** Lo que diga el fichero, o undefined si no lo tiene (o no ha cargado): entonces se pregunta a la red. */
export async function packed<T>(read: (d: PackedDex) => T | undefined): Promise<T | undefined> {
  try {
    return read(await load());
  } catch {
    return undefined;
  }
}

// Se va pidiendo con la portada ya en pantalla, sin quitarle sitio al arranque: la primera partida no tiene que esperarlo
if (typeof window !== 'undefined') {
  const soon = () => setTimeout(() => void Promise.all([load(), loadSpeciesNames()]).catch(() => undefined), 800);
  if (document.readyState === 'complete') soon();
  else window.addEventListener('load', soon, { once: true });
}
