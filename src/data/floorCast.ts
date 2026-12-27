// Quién sale en un piso: enemigos, minijefe, guardián, jefe y ayudantes, todo a partir de la semilla. Lo usa la partida al
// montar el piso y también un poco antes, mientras caes por la trampilla, para ir pidiendo los dibujos del siguiente.
// Lógica pura, sin Phaser ni red, para poder testearla.
import { biomeBossPool, biomeEnemyPool, pickBossWeighted, pickMixedFoes, type Biome } from '../level/biomes.ts';
import { mulberry32 } from '../level/floorGen.ts';
import { ARCEUS_ID, arceusHelperIds, pickArceusCompanions } from './arceus.ts';
import { pickFloorEnemies } from './enemies.ts';
import type { SpeciesFact } from './gacha.ts';
import { pickGuardian } from './guardians.ts';
import type { GameMode } from './modes.ts';
import { applyRegionalForms } from './regionalForms.ts';

/** Lo que decide las especies de un piso. */
export interface CastSpot {
  mode: GameMode;
  level: number;
  biome: Biome;
  floorSeed: number;
}
/** Filtra las que se pueden usar (sin conexión, solo las guardadas). */
type Keep = (ids: number[]) => number[];
type Ok = (id: number) => boolean;
const all: Keep = (ids) => ids;

/** Azar de las especies enemigas (en Oleadas cambia con el nivel, en el resto con el piso). */
export function foeRng(mode: GameMode, floorSeed: number, level: number): () => number {
  const base = floorSeed ^ 0x5bd1e995;
  return mulberry32(mode === 'waves' ? base + level * 7919 : base);
}

/**
 * Enemigos: una especie del tipo del bioma y el resto de cualquier tipo (biomes.ts). Alguno puede salir en su forma regional
 * (T83; más si encaja con el bioma).
 */
export const castFoes = (index: readonly SpeciesFact[], { mode, level, biome, floorSeed }: CastSpot, keep: Keep = all): number[] =>
  applyRegionalForms(pickMixedFoes(index, level, biome, foeRng(mode, floorSeed, level), keep), biome.types, foeRng(mode, floorSeed, level + 131));

/** Minijefe y guardián de la Mega Piedra: pseudolegendarios y ultraentes (guardians.ts), con su propia semilla. */
export function castGuardians(floorSeed: number, ok?: Ok): [number, number] {
  const rng = mulberry32((floorSeed ^ 0x51ed27a3) >>> 0);
  const mini = pickGuardian(rng, [], ok);
  return [mini, pickGuardian(rng, [mini], ok)];
}

/** Ayudantes que invoca el jefe, de sus tipos. */
export const castSummons = (index: readonly SpeciesFact[], { mode, level, biome, floorSeed }: CastSpot, types: string[], keep: Keep = all): number[] =>
  pickFloorEnemies(keep(biomeEnemyPool(index, level, { ...biome, types })), foeRng(mode, floorSeed, level + 77), 3);

/** Ayudantes de Arceus (legendarios, singulares y ultraentes). */
export const castArceusHelpers = (floorSeed: number, ok?: Ok): number[] => arceusHelperIds(mulberry32((floorSeed ^ 0x493a7c15) >>> 0), 6, ok);

export interface FloorCast {
  /** El jefe, o los del reto final. */
  bosses: number[];
  foes: number[];
  /** Los que salen siempre con sus colores: solo ayudan a Arceus. */
  helpers: number[];
}

/**
 * Todos los de un piso que aún no se ha montado, con conexión. `bossRng` es el azar de su jefe sin estrenar y `seen`, los que
 * ya han salido. `final`: el reto de Normal (Arceus y dos más) o el de la Torre (solo Arceus).
 */
export function castFloor(
  index: readonly SpeciesFact[],
  spot: CastSpot,
  bossRng: () => number,
  seen: readonly number[],
  typesOf: (id: number) => readonly string[],
  final: 'trio' | 'giant' | null = null,
): FloorCast {
  const bosses =
    final === 'giant' ? [ARCEUS_ID]
    : final === 'trio' ? [ARCEUS_ID, ...pickArceusCompanions(bossRng)]
    : [pickBossWeighted(biomeBossPool(index, spot.biome), bossRng, seen, spot.biome, index)];
  const types = [...new Set(bosses.flatMap(typesOf))];
  return {
    bosses,
    foes: [...new Set([...castFoes(index, spot), ...castSummons(index, spot, types), ...castGuardians(spot.floorSeed)])],
    helpers: bosses.includes(ARCEUS_ID) ? castArceusHelpers(spot.floorSeed) : [],
  };
}
