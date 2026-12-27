// Los datos de PokeAPI y de SpriteCollab que usa el juego, en un solo fichero propio (public/data/pokedata.json, lo genera
// scripts/buildPokeData.ts). PokeAPI manda 200-500 KB por Pokémon para usar 1 KB: aquí va solo ese KB, así que no hay que
// esperar a una tanda para saber qué pedir en la siguiente.
// Lógica pura, sin Phaser ni red, para poder testearla.
import type { BaseStats } from './pokeStats.ts';
import type { AnimInfo } from './pmdAnim.ts';

export interface PokemonSprites {
  front: string;
  back: string;
  shinyFront: string;
  shinyBack: string;
}

/** Qué trae PokeAPI de cada Pokémon (bits): sprites pixel, ilustración oficial y grito nuevo o antiguo. */
export const HAS = { front: 1, back: 2, shinyFront: 4, shinyBack: 8, artwork: 16, cry: 32, oldCry: 64 } as const;

/** Súbela si cambia el formato del fichero: va en su dirección, así un código nuevo nunca lee la copia vieja de una caché. */
export const PACK_VERSION = 1;

/** Fichero tal cual. Los números de tipo, habilidad y animación son posiciones en sus listas (-1 = no tiene). */
export interface PackedDexFile {
  /** Nombres de los tipos en PokeAPI. */
  types: string[];
  /** Movimientos de cada tipo, en el orden de PokeAPI. */
  typeMoves: number[][];
  /** [nombre en PokeAPI, nombre en español]; sin el segundo, no hizo falta pedirlo (está en abilities.ts). */
  abilities: string[][];
  /** [id, bits de HAS, tipo 1, tipo 2, PS, At, Def, At. Esp., Def. Esp., Vel, habilidad, evoluciones que le quedan (-1: no se sabe), ...siguientes]. */
  mon: number[][];
  /** Formas que solo cambian el dibujo (mega, primigenia, Gigamax): nombre → [id, bits de HAS]. */
  forms: Record<string, [number, number]>;
  /** [id, tipo, potencia, nombre en español]. */
  moves: [number, number, number, string][];
  /** Hojas distintas: "ancho,alto,duración duración…". */
  sheets: string[];
  /** [id de pmdForms.ts sin shiny, andar, reposo, andar shiny, reposo shiny]. -1: sin esa animación; -2: sin hoja. */
  pmd: number[][];
}

const SPRITES = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon';
const CRIES = 'https://raw.githubusercontent.com/PokeAPI/cries/main/cries/pokemon';

/** Sprites pixel de frente y de espalda, normales y shiny; lo que falte se cubre con lo que haya. */
export function spritesFor(id: number, has: number): PokemonSprites {
  const front = has & HAS.front ? `${SPRITES}/${id}.png` : `${SPRITES}/other/official-artwork/${id}.png`;
  const back = has & HAS.back ? `${SPRITES}/back/${id}.png` : front;
  const shinyFront = has & HAS.shinyFront ? `${SPRITES}/shiny/${id}.png` : front;
  return { front, back, shinyFront, shinyBack: has & HAS.shinyBack ? `${SPRITES}/back/shiny/${id}.png` : shinyFront };
}

/** URL del grito (el nuevo o, si no, el antiguo); null si no tiene. */
export const cryFor = (id: number, has: number): string | null =>
  has & HAS.cry ? `${CRIES}/latest/${id}.ogg` : has & HAS.oldCry ? `${CRIES}/legacy/${id}.ogg` : null;

export interface PackedMon {
  types: string[];
  sprites: PokemonSprites;
  stats: BaseStats;
}

/** Todo devuelve `undefined` si no está en el fichero (entonces se pregunta a la red). */
export interface PackedDex {
  mon(id: number): PackedMon | undefined;
  cry(id: number): string | null | undefined;
  /** null: no tiene habilidad. */
  ability(id: number): { id: string; nameEs?: string } | null | undefined;
  nextEvolutions(id: number): number[] | undefined;
  evolutionsLeft(id: number): number | undefined;
  /** null: la forma no tiene sprite pixel. */
  form(name: string): PokemonSprites | null | undefined;
  typeMoves(type: string): number[] | undefined;
  move(id: number): { id: number; name: string; type: string; power: number } | undefined;
  /** Animaciones de andar y reposo por su id de pmdForms.ts; null si no tiene hoja. */
  anims(id: number): Record<string, AnimInfo> | null | undefined;
}

const SHINY = 100_000_000;

export function readPackedDex(f: PackedDexFile): PackedDex {
  const mons = new Map(f.mon.map((r) => [r[0], r]));
  const moves = new Map(f.moves.map((m) => [m[0], m]));
  const pmd = new Map(f.pmd.map((r) => [r[0], r]));
  const forms = new Map(Object.entries(f.forms));
  const sheet = (k: number): AnimInfo => {
    const [frameWidth, frameHeight, durations] = f.sheets[k].split(',');
    return { frameWidth: Number(frameWidth), frameHeight: Number(frameHeight), durations: durations.split(' ').map(Number) };
  };
  return {
    mon(id) {
      const r = mons.get(id);
      if (!r) return undefined;
      const [, has, t1, t2, hp, attack, defense, spAttack, spDefense, speed] = r;
      return {
        types: [t1, t2].filter((t) => t >= 0).map((t) => f.types[t]),
        sprites: spritesFor(id, has),
        stats: { hp, attack, defense, spAttack, spDefense, speed },
      };
    },
    cry(id) {
      const r = mons.get(id);
      return r && cryFor(id, r[1]);
    },
    ability(id) {
      const k = mons.get(id)?.[10];
      if (k === undefined) return undefined;
      if (k < 0) return null;
      const [name, nameEs] = f.abilities[k];
      return nameEs === undefined ? { id: name } : { id: name, nameEs };
    },
    nextEvolutions(id) {
      const r = mons.get(id);
      return r && r[11] >= 0 ? r.slice(12) : undefined;
    },
    evolutionsLeft(id) {
      const left = mons.get(id)?.[11];
      return left !== undefined && left >= 0 ? left : undefined;
    },
    form(name) {
      const r = forms.get(name);
      return r && (r[1] & HAS.front ? spritesFor(r[0], r[1]) : null);
    },
    typeMoves(type) {
      const k = f.types.indexOf(type);
      return k < 0 ? undefined : f.typeMoves[k]?.slice();
    },
    move(id) {
      const m = moves.get(id);
      return m && { id, name: m[3], type: f.types[m[1]], power: m[2] };
    },
    anims(id) {
      const r = pmd.get(id % SHINY);
      if (!r) return undefined;
      const [walk, idle] = id >= SHINY ? [r[3], r[4]] : [r[1], r[2]];
      if (walk === -2) return null;
      const out: Record<string, AnimInfo> = {};
      if (walk >= 0) out.Walk = sheet(walk);
      if (idle >= 0) out.Idle = sheet(idle);
      return out;
    },
  };
}
