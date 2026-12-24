// Ayudas y accesibilidad (Ajustes > Ayudas): daño que recibes, velocidad del juego, apuntado automático y menos
// movimiento en pantalla. Lógica pura y guardado en localStorage. El Desafío diario se juega sin las que dan ventaja.

export interface Assist {
  /** Parte del daño que recibes: 1 = normal. */
  damage: number;
  /** Velocidad de la partida: 1 = normal. */
  speed: number;
  /** En ordenador: sin apuntar, dispara solo al enemigo más cercano. */
  aim: boolean;
  /** Sacudidas de cámara y destellos de pantalla: 1 = normal, 0 = ninguno. */
  shake: number;
}

export const DAMAGE_STEPS = [1, 0.75, 0.5, 0.25] as const;
export const SPEED_STEPS = [1, 0.9, 0.8, 0.7] as const;
export const SHAKE_STEPS = [1, 0.5, 0] as const;
export const DEFAULT_ASSIST: Readonly<Assist> = { damage: 1, speed: 1, aim: false, shake: 1 };
export const ASSIST_KEY = 'pokeisaac.assist';

const oneOf = (steps: readonly number[], v: unknown): number => (typeof v === 'number' && steps.includes(v) ? v : steps[0]);

export function parseAssist(raw: string | null): Assist {
  try {
    const d = raw ? (JSON.parse(raw) as Partial<Assist> | null) : null;
    if (!d || typeof d !== 'object') return { ...DEFAULT_ASSIST };
    return { damage: oneOf(DAMAGE_STEPS, d.damage), speed: oneOf(SPEED_STEPS, d.speed), aim: d.aim === true, shake: oneOf(SHAKE_STEPS, d.shake) };
  } catch {
    return { ...DEFAULT_ASSIST };
  }
}

/** Siguiente valor de la lista (o el anterior con d = -1), dando la vuelta. */
export function stepOf(steps: readonly number[], v: number, d = 1): number {
  const n = steps.length;
  return steps[(Math.max(0, steps.indexOf(v)) + Math.sign(d || 1) + n) % n];
}

type Store = Pick<Storage, 'getItem' | 'setItem'>;
const browser = (): Store | undefined => {
  try {
    return typeof localStorage === 'undefined' ? undefined : localStorage;
  } catch {
    return undefined;
  }
};

/** Lo guardado, leído una vez: lo consultan la cámara y el reloj en cada fotograma. */
let live: Assist | undefined;
export const assist = (): Readonly<Assist> => (live ??= parseAssist(browser()?.getItem(ASSIST_KEY) ?? null));

export function saveAssist(a: Assist, store: Store | undefined = browser()) {
  live = { ...a };
  try {
    store?.setItem(ASSIST_KEY, JSON.stringify(a));
  } catch {
    // sin almacenamiento: dura esta sesión
  }
}

/** Daño que recibes con la ayuda puesta (nunca menos de 1). `fair`: Desafío diario, sin ayudas de ventaja. */
export const assistedDamage = (dmg: number, a: Readonly<Assist>, fair = false): number => (fair || a.damage === 1 ? dmg : Math.max(1, Math.round(dmg * a.damage)));

/**
 * Reloj que puede ir más despacio que el real. Todo el juego (física, animaciones, recargas y avisos) sale de él, así que
 * se frena a la vez. Nunca va hacia atrás ni pega un salto al cambiar de velocidad.
 */
export function slowClock(speed: () => number): (real: number) => number {
  let last: number | undefined;
  let game = 0;
  return (real) => {
    if (last === undefined) game = real;
    else game += Math.max(0, real - last) * speed();
    last = real;
    return game;
  };
}
