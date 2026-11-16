// Tutorial de práctica de cada modo. Rehecho el 16/11 («si le das no te enseña las mecánicas, simplemente te deja
// contra el jefe»): ya no es un único combate contra Arceus con carteles encima, sino un piso pequeño de cuatro salas
// en fila, como hacen Enter the Gungeon, Hollow Knight o The Binding of Isaac (ver docs/BITACORA.md):
//   1. Sala de entrenamiento, sin enemigos: moverse, disparar, poderes, objeto activo y esquiva.
//   2. Primer combate: dos enemigos normales del primer piso (las puertas se cierran y se abren al limpiar).
//   3. Sala de defensa: tres enemigos; el parry se practica contra ellos (si caen antes, salen más).
//   4. Sala del jefe: Arceus (versión normal, no el Supremo), ya solo para lo que es de jefes: barra y escudo, fases,
//      ataques frenéticos, transformaciones, fusiones, guía y el texto del modo.
// El jugador no puede caer en ninguna sala y solo va potenciado en daño contra el jefe. Nada de esa partida se guarda:
// se juega sobre una copia en memoria del guardado (sandbox) y al salir se vuelve al almacenamiento de verdad, donde
// solo se apunta que el tutorial de ese modo ya se ha jugado.
// Lógica pura, sin Phaser, con tests (tests/bossTutorial.test.ts).
import { MemoryStorage, activeStorage, gameData, setActiveStorage, type StorageLike } from './storage.ts';
import { emptyTutorial, parseTutorial, type TutorialState } from './tutorial.ts';
import type { GameMode } from './modes.ts';
import type { Floor, Room } from '../level/floorGen.ts';

/** Modos con tutorial: los que se juegan en GameScene. La Defensa de torres no tiene jefes, parry ni formas (tiene sus consejos propios). */
export const TUTORIAL_MODES = ['normal', 'waves', 'endless', 'bossrush', 'tower'] as const;
export type TutorialMode = (typeof TUTORIAL_MODES)[number];
export const hasTutorial = (m: unknown): m is TutorialMode => typeof m === 'string' && (TUTORIAL_MODES as readonly string[]).includes(m);

/** Tarjeta de la pantalla de modos → tutorial que le toca (el diario y el código son variantes de Normal). */
export function tutorialModeFor(card: GameMode | 'daily' | 'code'): TutorialMode | null {
  if (card === 'daily' || card === 'code') return 'normal';
  return hasTutorial(card) ? card : null;
}

/** Pokémon del tutorial: Charizard (tiene megaevolución, así se puede probar la Mega Piedra). */
export const TUTORIAL_STARTER = 6;

/** Objeto activo que se lleva en el tutorial: Ataque X (se nota sin enemigos delante y no mueve al jugador de sala). */
export const TUTORIAL_ACTIVE = 'ataque-x';

// --- Salas (etapas) ---

/**
 * Etapas del tutorial, una por sala y en este orden: entrenamiento sin enemigos, primer combate, sala de defensa
 * (parry) y jefe.
 */
export const TUT_STAGES = ['calm', 'fight', 'defend', 'boss'] as const;
export type TutStage = (typeof TUT_STAGES)[number];

export const STAGE_LABEL: Readonly<Record<TutStage, string>> = {
  calm: 'Entrenamiento',
  fight: 'Primer combate',
  defend: 'Defensa',
  boss: 'Jefe',
};

const stageIndex = (s: TutStage): number => TUT_STAGES.indexOf(s);

/** Enemigos normales (los del primer piso) que salen en cada sala de combate de práctica. */
export const PRACTICE_FOES: Readonly<Record<TutStage, number>> = { calm: 0, fight: 2, defend: 3, boss: 0 };

/** Ids de las salas del piso del tutorial (las casillas de la arena del jefe van de TUT_ROOM.boss en adelante). */
export const TUT_ROOM = { calm: 0, fight: 1, defend: 2, boss: 3 } as const;

/**
 * Piso del tutorial: tres salas en fila de izquierda a derecha (entrenamiento, primer combate y defensa) y, a la
 * derecha del todo, la arena del jefe, que como toda arena de jefe es una sala grande (2×2 casillas en un grupo).
 * No tiene sala de objeto, tienda ni cofres.
 *
 *   [0 inicio] [1 combate] [2 combate] [3 jefe][4 jefe]
 *                                      [5 jefe][6 jefe]
 */
export function tutorialFloor(seed: number): Floor {
  const rooms: Room[] = [
    { id: 0, gx: 0, gy: 0, kind: 'start', depth: 0, doors: { right: 1 } },
    { id: 1, gx: 1, gy: 0, kind: 'combat', depth: 1, doors: { left: 0, right: 2 } },
    { id: 2, gx: 2, gy: 0, kind: 'combat', depth: 2, doors: { left: 1, right: 3 } },
    { id: 3, gx: 3, gy: 0, kind: 'boss', depth: 3, doors: { left: 2, right: 4, down: 5 }, group: 0 },
    { id: 4, gx: 4, gy: 0, kind: 'boss', depth: 3, doors: { left: 3, down: 6 }, group: 0 },
    { id: 5, gx: 3, gy: 1, kind: 'boss', depth: 3, doors: { up: 3, right: 6 }, group: 0 },
    { id: 6, gx: 4, gy: 1, kind: 'boss', depth: 3, doors: { up: 4, left: 5 }, group: 0 },
  ];
  return { seed, cols: 5, rows: 2, rooms, startId: TUT_ROOM.calm, itemId: TUT_ROOM.calm, bossId: TUT_ROOM.boss, groups: [[3, 4, 5, 6]] };
}

/** Etapa a la que pertenece una sala del piso del tutorial. */
export function stageOfRoom(room: Pick<Room, 'id' | 'kind'>): TutStage {
  if (room.kind === 'boss') return 'boss';
  if (room.id === TUT_ROOM.fight) return 'fight';
  if (room.id === TUT_ROOM.defend) return 'defend';
  return 'calm';
}

// --- Pasos ---

/**
 * Lo que hace avanzar un paso: una acción real del jugador, entrar en la sala siguiente («room»), limpiar la sala
 * («clear») o el botón de continuar.
 */
export type TutEvent = 'continue' | 'move' | 'shoot' | 'power' | 'active' | 'dash' | 'room' | 'clear' | 'parry' | 'transform';

export interface TutStep {
  id: string;
  /** Sala (etapa) en la que se enseña. */
  stage: TutStage;
  title: string;
  /** Texto con teclado, ratón y mando. */
  text: string;
  /** Texto en móvil o tableta (sin teclas ni botones del mando); si falta, `text`. */
  touch?: string;
  until: TutEvent;
  /** La acción necesita enemigos vivos: si la sala se queda sin ellos antes de hacerla, salen más. */
  needsFoes?: boolean;
}

const MODE_TEXT: Readonly<Record<TutorialMode, string>> = {
  normal: 'En Normal recorres pisos de salas como estas. Limpia salas, coge objetos y busca la sala del jefe (el minimapa la marca). Al vencerlo se abre la trampilla: písala para bajar al siguiente piso.',
  waves: 'En Oleadas no hay puertas: aguantas rondas de enemigos cada vez más duras en una sola sala y cae un objeto cada 3 rondas. Lo que aprendes del parry y la esquiva es lo que te mantiene vivo.',
  endless: 'En Infinito los pisos no se acaban y cada uno es más difícil. Igual que en Normal: jefe al final de cada piso y trampilla para bajar. Llega lo más hondo que puedas.',
  bossrush: 'En Rush de jefes solo hay jefes legendarios, uno tras otro, con un objeto entre jefe y jefe. Aquí el escudo, las fases y el parry lo son todo.',
  tower: 'En la Torre subes 100 pisos de una sola sala: minijefe cada 5 y jefe y descanso cada 10. En el piso 100 te espera Arceus Supremo, mucho más fuerte que este.',
};

/** Pasos del tutorial del modo `mode`, en orden (los de cada sala van seguidos y las salas en el orden de TUT_STAGES). */
export function tutorialSteps(mode: TutorialMode): TutStep[] {
  return [
    // --- Sala 1: entrenamiento, sin enemigos ---
    {
      id: 'intro', stage: 'calm', until: 'continue', title: 'Sala de entrenamiento',
      text: 'Aquí no hay enemigos: es una sala para probar los controles con calma. Después vienen dos salas con enemigos normales y, al final, un jefe. No puedes caer y nada de lo que pase aquí se guarda: ni monedas, ni objetos, ni récords.',
    },
    {
      id: 'move', stage: 'calm', until: 'move', title: 'Moverse',
      text: 'Muévete con W A S D, el stick izquierdo o manteniendo el clic derecho hacia donde quieras ir.',
      touch: 'Pon el dedo en la mitad izquierda de la pantalla y arrástralo hacia donde quieras ir.',
    },
    {
      id: 'shoot', stage: 'calm', until: 'shoot', title: 'Disparar',
      text: 'Dispara con las flechas, el stick derecho o manteniendo el clic izquierdo hacia el cursor. Prueba contra una pared: el disparo básico no se gasta.',
      touch: 'Pon el dedo en la mitad derecha y arrástralo hacia donde quieras disparar. Prueba contra una pared: el disparo básico no se gasta.',
    },
    {
      id: 'power', stage: 'calm', until: 'power', title: 'Poderes',
      text: 'Las ranuras de la derecha son tus poderes: pegan más que el disparo básico y luego tardan en recargarse. Lanza uno con las teclas 1-4, con A B X Y o con un clic en la ranura.',
      touch: 'Las ranuras de la derecha son tus poderes: pegan más que el disparo básico y luego tardan en recargarse. Toca una ranura y el poder sale solo.',
    },
    {
      id: 'active', stage: 'calm', until: 'active', title: 'Objeto activo',
      text: 'Llevas un objeto activo, el Ataque X (más daño durante unos segundos). Úsalo con Espacio, LB o un clic en su cuadro. En una partida se recarga limpiando salas.',
      touch: 'Llevas un objeto activo, el Ataque X (más daño durante unos segundos). Toca su botón para usarlo. En una partida se recarga limpiando salas.',
    },
    {
      id: 'dash', stage: 'calm', until: 'dash', title: 'Esquiva',
      text: 'Esquiva con Mayús, doble clic derecho o la cruceta abajo: un impulso corto en el que no te pueden dar. Aquí se recarga casi al momento. Esquiva una vez.',
      touch: 'Toca el botón de la flecha: un impulso corto hacia donde te mueves en el que no te pueden dar. Esquiva una vez.',
    },
    {
      id: 'door', stage: 'calm', until: 'room', title: 'Puertas',
      text: 'Ya sabes lo básico. Sal por la puerta de la derecha: en la sala de al lado hay dos enemigos. En las salas con enemigos las puertas se cierran al entrar y se abren al limpiar la sala.',
    },
    // --- Sala 2: primer combate, enemigos normales ---
    {
      id: 'fight', stage: 'fight', until: 'clear', title: 'Primer combate',
      text: 'Estos son enemigos normales, de los del primer piso, y pegan de verdad: si te tocan o te alcanzan sus disparos pierdes vida. Aquí vas con tu daño normal. Derrótalos con el disparo básico y los poderes.',
    },
    {
      id: 'door2', stage: 'fight', until: 'room', title: 'Sala limpia',
      text: 'Al limpiar una sala se abren sus puertas y a veces cae un objeto (acércate para cogerlo). Sigue por la puerta de la derecha.',
    },
    // --- Sala 3: defensa (parry) contra enemigos normales ---
    {
      id: 'parry', stage: 'defend', until: 'parry', needsFoes: true, title: 'Parry',
      text: 'Pulsa F, clic central o RT justo antes del golpe (cuando la marca ! se pone blanca): lo anulas y lo devuelves. Tras un parry, tu siguiente golpe es crítico. Haz uno contra estos enemigos; si caen antes, salen más.',
      touch: 'Toca el botón del escudo justo antes del golpe (cuando la marca ! se pone blanca): lo anulas y lo devuelves. Tras un parry, tu siguiente golpe es crítico. Haz uno contra estos enemigos; si caen antes, salen más.',
    },
    {
      id: 'finishoff', stage: 'defend', until: 'clear', title: 'Esquivar y rematar',
      text: 'Ahora acaba con ellos. La esquiva también atraviesa disparos y embestidas: úsala cuando no llegues al parry.',
    },
    {
      id: 'bossdoor', stage: 'defend', until: 'room', title: 'La sala del jefe',
      text: 'Detrás de la puerta de la derecha espera un jefe, Arceus (el minimapa marca su sala). Contra él vas muy potenciado y sigues sin poder caer. Entra cuando quieras.',
    },
    // --- Sala 4: el jefe, solo para lo que es de jefes ---
    {
      id: 'bars', stage: 'boss', until: 'continue', title: 'Vida y escudo del jefe',
      text: 'Arriba ves la barra de vida del jefe. Al bajar al 33 % le sale un escudo (barra azul): primero hay que romperlo y luego vuelve a perder vida.',
    },
    {
      id: 'phases', stage: 'boss', until: 'continue', title: 'Fases',
      text: 'La barra tiene marcas (umbrales). Al llegar a una, el jefe se para con una animación y cambia de fase: ataca más rápido y con más cosas. Ningún golpe se salta una fase: no hay muertes de un solo golpe.',
    },
    {
      id: 'frenzy', stage: 'boss', until: 'continue', title: 'Ataques frenéticos',
      text: 'Cascadas de líneas: busca el hueco que deja cada línea. Círculos con rayo: sal del círculo antes de que caiga. Tormentas: muévete sin parar. Todo avisa antes de golpear, y el parry y la esquiva valen igual que en la sala anterior.',
    },
    {
      id: 'transform', stage: 'boss', until: 'transform', title: 'Transformaciones',
      text: 'Llevas la Mega Piedra y el medidor de poder lleno. Elige forma (Mega, Dinamax, Teracristal o Movimiento Z) con X, la cruceta izquierda/derecha o la rueda, y úsala con M, la cruceta arriba o clic en el icono junto a la Poké Ball.',
      touch: 'Llevas la Mega Piedra y el medidor lleno. Toca una casilla del selector de formas y luego el icono junto a la Poké Ball para transformarte.',
    },
    {
      id: 'fusion', stage: 'boss', until: 'continue', title: 'Fusiones',
      text: 'En las partidas normales, dos poderes compatibles se pueden fusionar en uno más fuerte (en la forja o al coger un poder con las ranuras llenas). Las sinergias de objetos también suman.',
    },
    {
      id: 'guide', stage: 'boss', until: 'continue', title: 'Flechas, minimapa y trampilla',
      text: 'Las flechas guía del borde señalan salas y objetos importantes. El minimapa (arriba a la derecha) marca el jefe, la tienda y los cofres. Al vencer a un jefe se abre la trampilla: písala para seguir.',
    },
    { id: 'mode', stage: 'boss', until: 'continue', title: 'Este modo', text: MODE_TEXT[mode] },
    {
      id: 'finish', stage: 'boss', until: 'continue', title: '¡A por Arceus!',
      text: 'Ya lo sabes todo. Derrota a Arceus para terminar, o pulsa Saltar para volver al menú. Al salir todo vuelve a la normalidad.',
    },
  ];
}

export interface TutProgress {
  mode: TutorialMode;
  step: number;
  /** Ya no quedan pasos (o se saltó). */
  done: boolean;
}

export const newTutorial = (mode: TutorialMode): TutProgress => ({ mode, step: 0, done: false });

export const currentStep = (p: TutProgress): TutStep | null => (p.done ? null : tutorialSteps(p.mode)[p.step] ?? null);

/**
 * Avanza si el evento es el que pide el paso actual. «continue» (el botón) avanza también los pasos de acción, para
 * que nadie se quede atascado (p. ej. un Pokémon que no puede transformarse). Devuelve si ha avanzado.
 */
export function advance(p: TutProgress, ev: TutEvent): boolean {
  const s = currentStep(p);
  if (!s || (ev !== 'continue' && s.until !== ev)) return false;
  p.step += 1;
  if (p.step >= tutorialSteps(p.mode).length) p.done = true;
  return true;
}

export function skipAll(p: TutProgress) {
  p.step = tutorialSteps(p.mode).length;
  p.done = true;
}

/** Etapa del paso actual (con la guía terminada o saltada, la última). */
export const stageOf = (p: TutProgress): TutStage => currentStep(p)?.stage ?? 'boss';

/**
 * El jugador entra en la sala de la etapa `stage`. Si la guía iba por una sala anterior (ha cruzado la puerta antes de
 * acabar sus pasos, o estaba en el paso de «cruza la puerta»), salta al primer paso de la sala nueva: la guía nunca
 * explica una sala que ya has dejado atrás. Volver a una sala anterior no retrocede. Devuelve si ha cambiado de paso.
 */
export function enterStage(p: TutProgress, stage: TutStage): boolean {
  const s = currentStep(p);
  if (!s || stageIndex(s.stage) >= stageIndex(stage)) return false;
  const first = tutorialSteps(p.mode).findIndex((t) => t.stage === stage);
  if (first < 0 || first <= p.step) return false;
  p.step = first;
  return true;
}

/**
 * La sala de la etapa `stage` se ha quedado sin enemigos: ¿tienen que salir más? Solo si el paso actual es de esa sala
 * y su acción los necesita (el parry): así no se «limpia» la sala antes de haberla practicado. Con «Saltar paso» deja
 * de pedirlos, así que nadie se queda encerrado.
 */
export function needsMoreFoes(p: TutProgress, stage: TutStage): boolean {
  const s = currentStep(p);
  return !!s && s.stage === stage && !!s.needsFoes;
}

/** Texto del paso según el dispositivo. */
export const stepText = (s: TutStep, touch: boolean): string => (touch ? s.touch ?? s.text : s.text);

/** «Paso 3/20». */
export const stepCounter = (p: TutProgress): string => `Paso ${Math.min(p.step + 1, tutorialSteps(p.mode).length)}/${tutorialSteps(p.mode).length}`;

/** «Sala 2/4 · Primer combate»: la sala (etapa) del paso actual. */
export const stageCounter = (p: TutProgress): string => {
  const st = stageOf(p);
  return `Sala ${stageIndex(st) + 1}/${TUT_STAGES.length} · ${STAGE_LABEL[st]}`;
};

/** Botones del cartel: con teclas y botones del mando, o sin ellos en táctil. */
export const tutButtons = (touch: boolean): { next: string; skip: string } =>
  touch ? { next: 'Continuar', skip: 'Saltar tutorial' } : { next: 'Continuar (T · R3)', skip: 'Saltar (N · L3)' };

// --- Bonos del jugador (solo en el tutorial) ---

export const TUTORIAL_BONUS = { hpMul: 6, minHp: 40, damageMul: 3, fireDelayMul: 0.55, speedMul: 1.25, parryCdMs: 150, dashCdMs: 250 } as const;

/**
 * Estadísticas del tutorial. En las salas de práctica (`boss` falso) solo sube la vida máxima: el daño, la cadencia y
 * la velocidad son los de verdad, para que los enemigos normales sean una amenaza real y lo aprendido valga luego.
 * Contra el jefe (`boss`), muy potenciado en todo. La vida máxima es la misma en las dos, así no cambia al entrar.
 */
export function tutorialStats<T extends { damage: number; fireDelay: number; speed: number; maxHp: number }>(s: T, boss = true): T {
  const b = TUTORIAL_BONUS;
  const maxHp = Math.max(b.minHp, Math.round(s.maxHp * b.hpMul));
  if (!boss) return { ...s, maxHp };
  return {
    ...s,
    damage: s.damage * b.damageMul,
    fireDelay: Math.max(60, s.fireDelay * b.fireDelayMul),
    speed: s.speed * b.speedMul,
    maxHp,
  };
}

/** Recarga corta: el momento en que vuelve a estar listo (nunca más tarde que `now + cd`). */
export const shortCooldown = (readyAt: number, now: number, cd: number): number => Math.min(readyAt, now + cd);

/**
 * Vida mínima de Arceus (fracción) mientras quedan pasos: no se le puede vencer antes de llegar al final de la guía
 * (así da tiempo a ver el escudo, las fases y practicar). En el último paso, o saltado, se le puede vencer.
 */
export const bossHpFloor = (p: TutProgress): number => (p.done || p.step >= tutorialSteps(p.mode).length - 1 ? 0 : 0.08);

/** Vida a la que se cura el jugador si baja demasiado (no puede caer en el tutorial). */
export const refillHp = (hp: number, maxHp: number): number => (hp <= maxHp * 0.25 ? maxHp : hp);

// --- Guardado aislado (sandbox) ---

/** Copia de lo guardado en un almacenamiento (memoria o localStorage). */
export function storageCopy(s: StorageLike | null): Record<string, string> {
  if (!s) return {};
  if (s instanceof MemoryStorage) return s.snapshot();
  const keyed = s as unknown as { length?: number; key?: (i: number) => string | null };
  if (typeof keyed.length === 'number' && typeof keyed.key === 'function') return gameData(s as unknown as Parameters<typeof gameData>[0]);
  return {};
}

let realStorage: StorageLike | null | undefined;

export const inSandbox = (): boolean => realStorage !== undefined;

/**
 * Empieza el tutorial: todo el juego pasa a guardar en una copia en memoria (sin nube). Si ya estaba dentro, no hace
 * nada (p. ej. al reiniciar la escena).
 */
export function enterSandbox() {
  if (realStorage !== undefined) return;
  const real = activeStorage();
  realStorage = real;
  setActiveStorage(new MemoryStorage(storageCopy(real)));
}

/**
 * Termina el tutorial: vuelve al almacenamiento de verdad (lo de la copia se tira) y apunta el modo como jugado.
 */
export function leaveSandbox(mode: TutorialMode | null, key = 'pokeisaac.tutorial') {
  if (realStorage === undefined) return;
  const real = realStorage;
  realStorage = undefined;
  setActiveStorage(real);
  if (mode) {
    try {
      const st = parseTutorial(real?.getItem(key) ?? null);
      real?.setItem(key, JSON.stringify(markPracticed(st, mode)));
    } catch {
      // sin almacenamiento: se volverá a ofrecer
    }
  }
}

// --- Estado guardado (en TutorialState.practice) ---

export const practiced = (s: TutorialState, mode: TutorialMode): boolean => s.practice.includes(mode);

export const markPracticed = (s: TutorialState, mode: TutorialMode): TutorialState =>
  s.practice.includes(mode) ? s : { ...s, practice: [...s.practice, mode] };

/** ¿Se recomienda el tutorial al elegir este modo? Solo la primera vez (ni jugado ni rechazado). */
export const shouldOfferTutorial = (s: TutorialState | null, mode: TutorialMode | null): boolean =>
  !!mode && !practiced(s ?? emptyTutorial(), mode);
