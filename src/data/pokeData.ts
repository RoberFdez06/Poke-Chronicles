// Carga public/data/pokedata.json (lo genera scripts/buildPokeData.ts), una sola vez para todo el juego.
import { PACK_VERSION, readPackedDex, type PackedDex, type PackedDexFile } from './packedDex';
import { NETWORK_TIMEOUT_MS, withTimeout } from './offline';
import { loadSpeciesNames } from './speciesIndex';

let cached: Promise<PackedDex> | null = null;
/** Si no ha podido ser, cuánto se tarda en volver a probar (mientras, cada dato se pregunta a PokeAPI sin esperar otra vez). */
const RETRY_MS = 60_000;
let failedAt = -Infinity;

function load(): Promise<PackedDex> {
  cached ??= (async () => {
    // El plazo cuenta hasta tenerlo entero: una descarga que se queda a medias tampoco puede dejar la partida esperando
    const get = async () => {
      const res = await fetch(`${import.meta.env.BASE_URL}data/pokedata.json?v=${PACK_VERSION}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return (await res.json()) as PackedDexFile;
    };
    return readPackedDex(await withTimeout(get(), NETWORK_TIMEOUT_MS, 'pokedata.json'));
  })().catch((err) => {
    cached = null; // se podrá reintentar
    failedAt = performance.now();
    throw err;
  });
  return cached;
}

/** Lo que diga el fichero, o undefined si no lo tiene (o no ha cargado): entonces se pregunta a la red. */
export async function packed<T>(read: (d: PackedDex) => T | undefined): Promise<T | undefined> {
  if (!cached && performance.now() - failedAt < RETRY_MS) return undefined;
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
