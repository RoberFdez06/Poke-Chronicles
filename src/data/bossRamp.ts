// Rampa de los jefes: cuánto aprieta cada uno según el piso y la dificultad, de 0 (el primero de una partida) a 1 (todo
// lo que tienen). Antes todos peleaban igual: el primer jefe del juego ya soltaba tormentas de diez segundos y ráfagas de
// siete disparos cada 0,6 s, y casi nadie pasaba de él. Lógica pura, con tests en tests/bossRamp.test.ts.
import type { Difficulty } from './difficulty.ts';

/** Piso en el que un jefe pelea ya con todo (en Normal). */
export const RAMP_FULL_FLOOR = 5;

/** 0 = el jefe más suave; 1 = el más feroz. Fácil no pasa de 0,55 y Difícil empieza a medio camino. */
export function bossRamp(floor: number, diff: Difficulty = 'normal'): number {
  const r = Math.min(1, Math.max(0, (Math.floor(floor) - 1) / (RAMP_FULL_FLOOR - 1)));
  if (diff === 'easy') return r * 0.55;
  if (diff === 'hard') return Math.min(1, 0.55 + r * 0.6);
  return r;
}

/** Valor entre `soft` (rampa 0) y `full` (rampa 1). */
export const ramped = (soft: number, full: number, r: number): number => soft + (full - soft) * r;
