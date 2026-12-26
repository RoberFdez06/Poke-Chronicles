// Tutorial de cada modo. Rehecho el 26/12 («solo es una partida que no explica nada»): ahora hay una maestra, Nora, que
// para el juego, señala en la pantalla lo que explica y pide un objetivo que hay que cumplir de verdad (pisar tres
// marcas, romper tres dianas, parar tres bolas…). Antes todo iba en una tira pequeña y un paso se pasaba con rozar una
// tecla. Son salas en fila. Las cuatro primeras enseñan a jugar:
//   1. Moverse y disparar.   2. Poderes, objeto activo y esquiva.   3. Parry, contra un cañón de prácticas.
//   4. Botín: monedas, llave, cofre, objeto, bomba y poción.
// Y las demás son del modo que se ha elegido, con lo que solo pasa en él:
//   Normal: combate, minimapa y jefe.            Oleadas: dar vueltas, tres rondas seguidas y su objeto.
//   Infinito: limpiar, elegir camino y bajar.    Rush: leer los avisos de un jefe, el objeto de entre jefes y Arceus.
//   Torre: suelo con trampas, columna de luz, altar del descanso y jefe.    Diario y código: sus reglas y un combate.
// Quien ya sabe jugar (lo ha hecho en otro modo) empieza directamente por las del modo. La Defensa de torres tiene las
// suyas (towerDefense/lessons.ts).
// El jugador no puede caer en ninguna sala y solo va potenciado en daño contra el jefe. Nada de esa partida se guarda:
// se juega sobre una copia en memoria del guardado (sandbox) y al salir se vuelve al almacenamiento de verdad, donde
// solo se apunta que el tutorial de ese modo ya se ha jugado.
// Lógica pura, sin Phaser, con tests (tests/bossTutorial.test.ts).
import { MemoryStorage, activeStorage, gameData, setActiveStorage, type StorageLike } from './storage.ts';
import { emptyTutorial, parseTutorial, type TutorialState } from './tutorial.ts';
import type { GameMode } from './modes.ts';
import type { Floor, Room } from '../level/floorGen.ts';

/** Modos con tutorial en GameScene (la Defensa de torres lleva el suyo en su escena). */
export const TUTORIAL_MODES = ['normal', 'waves', 'endless', 'bossrush', 'tower', 'daily', 'code'] as const;
export type TutorialMode = (typeof TUTORIAL_MODES)[number];
export const hasTutorial = (m: unknown): m is TutorialMode => typeof m === 'string' && (TUTORIAL_MODES as readonly string[]).includes(m);

/** Tarjeta de la pantalla de modos → tutorial que le toca. */
export const tutorialModeFor = (card: GameMode | 'daily' | 'code'): LessonMode => card;

/** Pokémon del tutorial: Charizard (tiene megaevolución, así se puede probar la Mega Piedra). */
export const TUTORIAL_STARTER = 6;

/** Objeto activo que se lleva en el tutorial: Ataque X (se nota sin enemigos delante y no mueve al jugador de sala). */
export const TUTORIAL_ACTIVE = 'ataque-x';

// --- Salas (etapas) ---

/** Etapas, una por sala: las cuatro de aprender a jugar y las de cada modo. */
export const TUT_STAGES = ['calm', 'skills', 'defend', 'loot', 'rule', 'fight', 'ring', 'rounds', 'deep', 'dodge', 'hazard', 'rest', 'boss'] as const;
export type TutStage = (typeof TUT_STAGES)[number];

export const STAGE_LABEL: Readonly<Record<TutStage, string>> = {
  calm: 'Moverse y disparar',
  skills: 'Poderes y esquiva',
  defend: 'Parry',
  loot: 'Botín',
  rule: 'Las reglas',
  fight: 'Combate',
  ring: 'Dar vueltas',
  rounds: 'Rondas',
  deep: 'Piso siguiente',
  dodge: 'Avisos del jefe',
  hazard: 'Trampas del suelo',
  rest: 'Descanso',
  boss: 'Jefe',
};

const BASICS: readonly TutStage[] = ['calm', 'skills', 'defend', 'loot'];
/** Lo propio de cada modo. */
const MODE_STAGES: Readonly<Record<TutorialMode, readonly TutStage[]>> = {
  normal: ['fight', 'boss'],
  waves: ['ring', 'rounds'],
  endless: ['fight', 'deep'],
  bossrush: ['dodge', 'boss'],
  tower: ['hazard', 'rest', 'boss'],
  daily: ['rule', 'fight'],
  code: ['rule', 'fight'],
};

/** Salas del tutorial, en orden: aprender a jugar (la primera vez y siempre en Normal) y lo del modo. */
export function tutorialPlan(mode: TutorialMode, short: boolean): readonly TutStage[] {
  return short && mode !== 'normal' ? MODE_STAGES[mode] : [...BASICS, ...MODE_STAGES[mode]];
}

/** Enemigos normales (los del primer piso) que salen en cada sala de pelea. */
export const PRACTICE_FOES: Readonly<Partial<Record<TutStage, number>>> = { fight: 3, rounds: 2, deep: 4 };
/** Salas sin pelea: nacen ya limpias, así que sus puertas están abiertas. */
export const isLesson = (stage: TutStage): boolean => stage !== 'boss' && !PRACTICE_FOES[stage];

/** Cómo se pasa a la sala siguiente: por la puerta, por una trampilla o por la columna de luz de la Torre. */
export type TutExit = 'door' | 'trap' | 'column';

/**
 * Piso del tutorial: las salas del plan en fila, de izquierda a derecha. La del jefe, como toda arena de jefe, es una
 * sala grande (2 × 2 casillas en un grupo).
 *
 *   [0] [1] [2] [3] [4] [5 jefe][6 jefe]
 *                       [7 jefe][8 jefe]
 *
 * `exits`: cómo se sale de cada una (tutorialExits). Entre dos salas unidas por trampilla o columna no hay puerta.
 */
export function tutorialFloor(seed: number, plan: readonly TutStage[], exits: readonly TutExit[] = []): Floor {
  const door = (i: number) => i >= 0 && i < plan.length - 1 && (exits[i] ?? 'door') === 'door';
  const n = plan.length;
  const boss = plan[n - 1] === 'boss' ? n - 1 : -1;
  const rooms: Room[] = plan.map((stage, i) => ({
    id: i, gx: i, gy: 0,
    kind: stage === 'boss' ? 'boss' : isLesson(stage) ? 'start' : 'combat',
    depth: i,
    doors: { ...(door(i - 1) ? { left: i - 1 } : {}), ...(door(i) ? { right: i + 1 } : {}) },
  }));
  const loot = plan.indexOf('loot');
  const chest = loot >= 0 ? { chestRooms: [loot] } : {};
  if (boss < 0) return { seed, cols: n, rows: 1, rooms, startId: 0, itemId: 0, bossId: 0, ...chest };
  const [a, b, c, d] = [boss, boss + 1, boss + 2, boss + 3];
  rooms[a] = { ...rooms[a], doors: { ...(door(a - 1) ? { left: a - 1 } : {}), right: b, down: c }, group: 0 };
  rooms.push(
    { id: b, gx: b, gy: 0, kind: 'boss', depth: a, doors: { left: a, down: d }, group: 0 },
    { id: c, gx: a, gy: 1, kind: 'boss', depth: a, doors: { up: a, right: d }, group: 0 },
    { id: d, gx: b, gy: 1, kind: 'boss', depth: a, doors: { up: b, left: c }, group: 0 },
  );
  return { seed, cols: n + 1, rows: 2, rooms, startId: 0, itemId: 0, bossId: a, groups: [[a, b, c, d]], ...chest };
}

/** Rocas de la sala del botín (columna, fila), para probar la bomba. Las demás salas donde se explica van vacías. */
export const LOOT_ROCKS: readonly (readonly [number, number])[] = [[17, 8], [18, 8], [18, 9]];

/** Sala de trampas de la Torre: dos barreras de pinchos con el paso en lados contrarios, y dónde van las tres marcas. */
export const SPIKES: readonly (readonly [number, number])[] = [
  ...[1, 2, 3, 4, 5, 6, 7, 8].map((y) => [6, y - 1] as const),
  ...[1, 2, 3, 4, 5, 6, 7, 8].map((y) => [15, y + 3] as const),
];
export const SPIKE_MARKS: readonly (readonly [number, number])[] = [[2, 2], [11, 5], [19, 9]];

/** Etapa a la que pertenece una sala del piso del tutorial. */
export const stageOfRoom = (room: Pick<Room, 'id' | 'kind'>, plan: readonly TutStage[]): TutStage => (room.kind === 'boss' ? 'boss' : plan[room.id] ?? plan[0]);

// --- Pasos ---

/** Lo que cuenta para un objetivo: una acción del jugador, algo que ha pasado en la sala o cruzar la puerta. */
export type TutEvent =
  | 'continue' | 'mark' | 'dodge' | 'target' | 'dummy' | 'active' | 'fence' | 'parry' | 'key' | 'chest' | 'item' | 'bomb' | 'potion' | 'room' | 'clear' | 'transform' | 'win';

/** Parte de la pantalla que se ilumina mientras Nora habla. */
export type TutSpot = 'powers' | 'active' | 'parry' | 'dash' | 'counters' | 'items' | 'hp' | 'map' | 'ball' | 'form' | 'boss';

export interface TutPage {
  text: string;
  /** Texto en móvil o tableta (sin teclas ni botones del mando); si falta, `text`. */
  touch?: string;
  spot?: TutSpot;
}

/** Teclas de una acción, para dibujarlas junto al objetivo y encima del jugador. */
export type TutHint = 'move' | 'shoot' | 'power' | 'active' | 'dash' | 'parry' | 'use' | 'bomb' | 'potion' | 'form';

export interface TutStep {
  id: string;
  /** Sala en la que se enseña. */
  stage: TutStage;
  /** Lo que dice Nora antes, página a página, con el juego parado. */
  talk?: readonly TutPage[];
  /** Lo que hay que hacer. Sin objetivo, el paso acaba al cerrar la charla. */
  goal?: { text: string; until: TutEvent; n?: number; hint?: TutHint };
  /** El paso acaba saliendo de la sala, y por dónde (sin ponerlo, por la puerta). */
  exit?: TutExit;
  /** Grupos de enemigos que salen, uno detrás de otro, antes de dar la sala por limpia. */
  waves?: number;
}

const NORMAL_PAGES: readonly TutPage[] = [
  { text: 'En el modo Normal recorres pisos llenos de salas como estas. Límpialas, coge objetos y busca al jefe.' },
  { text: 'Al vencerlo se abre una trampilla. Písala para bajar al piso siguiente. Son cinco pisos y un reto final.' },
];

const DOOR = (id: string, stage: TutStage, text = 'Sal por la puerta de la derecha', talk?: readonly TutPage[], exit: TutExit = 'door'): TutStep => ({ id, stage, talk, exit, goal: { text, until: 'room' } });

const COURSE: readonly TutStep[] = [
  // --- Sala 1: moverse y disparar ---
  {
    id: 'move', stage: 'calm',
    talk: [
      { text: '¡Hola! Soy Nora y te voy a enseñar a jugar.' },
      { text: 'Aquí no puedes perder y nada de lo que hagas se guarda. Prueba sin miedo.' },
      { text: 'Empezamos por moverte. ¿Ves esas marcas que brillan en el suelo? Písalas todas.' },
    ],
    goal: { text: 'Pisa las marcas del suelo', until: 'mark', n: 3, hint: 'move' },
  },
  {
    id: 'shoot', stage: 'calm',
    talk: [
      { text: '¡Muy bien! Ahora, a disparar. Tu disparo no se gasta nunca, así que no pares.' },
      { text: 'Puedes moverte hacia un lado y disparar hacia otro. Rompe las tres dianas.' },
    ],
    goal: { text: 'Rompe las dianas a disparos', until: 'target', n: 3, hint: 'shoot' },
  },
  DOOR('door1', 'calm', undefined, [{ text: 'Así se hace. Cada piso son varias salas unidas por puertas. Vamos a la de al lado.' }]),
  // --- Sala 2: poderes, objeto activo y esquiva ---
  {
    id: 'power', stage: 'skills',
    talk: [
      { text: 'Estos son tus poderes. Llevas hasta cuatro y pegan mucho más que el disparo normal.', spot: 'powers' },
      { text: 'Después de usar uno tarda en recargarse. Mientras, su cuadro está apagado y cuenta los segundos.', spot: 'powers' },
      { text: 'Ese muñeco es muy duro para tus disparos. Apunta hacia él y lánzale un poder.', touch: 'Ese muñeco es muy duro para tus disparos. Toca un poder y saldrá hacia él.' },
    ],
    goal: { text: 'Rompe el muñeco con un poder', until: 'dummy', hint: 'power' },
  },
  {
    id: 'active', stage: 'skills',
    talk: [
      { text: 'Este es tu objeto activo. Solo llevas uno y se carga limpiando salas.', spot: 'active' },
      { text: 'Te he puesto un Ataque X. Durante unos segundos haces más daño. Úsalo.', spot: 'active' },
    ],
    goal: { text: 'Usa tu objeto activo', until: 'active', hint: 'active' },
  },
  {
    id: 'dash', stage: 'skills',
    talk: [
      { text: 'Esa valla de energía te corta el paso. Andando no la puedes cruzar.' },
      { text: 'Para eso está la esquiva: un impulso corto en el que nada te puede dar.', spot: 'dash' },
      { text: 'Acércate a la valla, muévete hacia ella y esquiva.' },
    ],
    goal: { text: 'Cruza la valla con la esquiva', until: 'fence', hint: 'dash' },
  },
  DOOR('door2', 'skills'),
  // --- Sala 3: el parry ---
  {
    id: 'parry', stage: 'defend',
    talk: [
      { text: 'Este cañón de prácticas te va a lanzar bolas. No las esquives: vas a devolverlas.' },
      { text: 'Se llama parry. Cuando la bola está a punto de darte, sale una marca con una exclamación.' },
      { text: 'En cuanto la marca se ponga blanca, saca el escudo. La bola sale rebotada contra quien la lanzó.', spot: 'parry' },
      { text: 'Si fallas no pasa nada. Aquí tienes bolas de sobra. Quédate quieto delante del cañón.' },
    ],
    goal: { text: 'Devuelve bolas con el parry', until: 'parry', n: 3, hint: 'parry' },
  },
  DOOR('door3', 'defend', undefined, [{ text: '¡Qué reflejos! El parry para lo que viene de frente. Para lo demás, esquiva. Seguimos.' }]),
  // --- Sala 4: botín ---
  {
    id: 'key', stage: 'loot',
    talk: [
      { text: 'Los enemigos y las salas sueltan cosas. Se cogen pasando por encima.' },
      { text: 'Aquí ves lo que llevas: monedas para la tienda, llaves para los cofres, bombas y pociones.', spot: 'counters' },
      { text: 'Recoge las monedas y la llave.' },
    ],
    goal: { text: 'Recoge la llave', until: 'key', hint: 'move' },
  },
  { id: 'chest', stage: 'loot', goal: { text: 'Toca el cofre para abrirlo con la llave', until: 'chest', hint: 'use' } },
  {
    id: 'item', stage: 'loot',
    talk: [
      { text: 'Los cofres guardan premios. Y lo mejor de todo son los objetos de los pedestales.' },
      { text: 'Un objeto se queda contigo toda la partida y se suma a los que ya tienes. Algunos juntos hacen cosas nuevas.', spot: 'items' },
    ],
    goal: { text: 'Coge el objeto del pedestal', until: 'item', hint: 'move' },
  },
  {
    id: 'bomb', stage: 'loot',
    talk: [{ text: 'Las bombas rompen rocas y abren grietas de las paredes. Detrás hay salas secretas.' }, { text: 'Prueba con esas rocas de ahí. Ponte al lado, suelta la bomba y apártate.' }],
    goal: { text: 'Pon una bomba junto a una roca', until: 'bomb', hint: 'bomb' },
  },
  {
    id: 'potion', stage: 'loot',
    talk: [{ text: '¡Bum! Te noto cansado. Esta es tu vida: si llega a cero, se acaba la partida. Bébete una poción.', spot: 'hp' }],
    goal: { text: 'Bébete una poción', until: 'potion', hint: 'potion' },
  },
];

/** Combate normal con el minimapa detrás (Normal, Infinito, diario y código, cuando se hace el curso entero). */
const FIGHT: readonly TutStep[] = [
  {
    id: 'fight', stage: 'fight',
    talk: [
      { text: 'Al entrar, las puertas se cierran. Se abren cuando no queda ningún enemigo.' },
      { text: 'Muévete sin parar, dispara y guarda los poderes para cuando estén juntos.' },
    ],
    goal: { text: 'Derrota a todos los enemigos', until: 'clear', hint: 'shoot' },
  },
  {
    id: 'map', stage: 'fight',
    talk: [
      { text: '¡Sala limpia! Este es el mapa. Te enseña las salas que conoces y las de al lado.', spot: 'map' },
      { text: 'La calavera es el jefe, el cofre es un objeto, la moneda es la tienda y la cruz es el Centro Pokémon, donde te curas.', spot: 'map' },
      { text: 'Otra cosa: a un enemigo con muy poca vida le puedes lanzar una Poké Ball. Si lo capturas, pelea a tu lado hasta el final del piso.', spot: 'ball' },
    ],
  },
];
const BOSS: readonly TutStep[] = [
  {
    id: 'form', stage: 'boss',
    talk: [
      { text: 'Este es Arceus. Arriba tienes su vida. Al llegar a cada raya cambia de fase y ataca más fuerte.', spot: 'boss' },
      { text: 'Cuando le queda un tercio saca un escudo azul. Rómpelo para volver a hacerle daño.', spot: 'boss' },
      { text: 'Todo lo que hace avisa antes: verás una marca en el suelo donde va a caer. Sal de ahí y luego ataca.' },
      { text: 'Y tú también tienes un as. Con el medidor lleno puedes transformarte.', spot: 'form' },
    ],
    goal: { text: 'Transfórmate', until: 'transform', hint: 'form' },
  },
  {
    id: 'win', stage: 'boss',
    talk: [
      { text: '¡Impresionante! Dura unos segundos, así que aprovéchala.' },
      { text: 'Un último truco: si llevas cuatro poderes y encuentras otro, puedes fusionar dos en uno mucho más fuerte.' },
      { text: 'Ya no te queda nada que aprender. ¡A por Arceus!' },
    ],
    goal: { text: 'Derrota a Arceus', until: 'win', hint: 'shoot' },
  },
];

/** Saludo de quien ya sabe jugar. */
const AGAIN: TutPage = { text: '¡Hola otra vez! Lo básico ya lo sabes, así que voy a lo que cambia en este modo.' };
const QUICK_FIGHT = (talk: readonly TutPage[]): TutStep => ({ id: 'fight', stage: 'fight', talk, goal: { text: 'Derrota a todos los enemigos', until: 'clear', hint: 'shoot' } });
const BYE = (stage: TutStage, ...pages: string[]): TutStep => ({ id: 'bye', stage, talk: [...pages, '¡Eso es! Ya estás listo para este modo. ¡Mucha suerte!'].map((text) => ({ text })) });

/** Pasos propios de cada modo. `hi`: páginas de saludo que van delante en la lección corta. */
const MODE_STEPS: Readonly<Record<TutorialMode, (short: boolean, hi: readonly TutPage[]) => readonly TutStep[]>> = {
  normal: () => [
    ...FIGHT,
    { id: 'mode', stage: 'fight', talk: NORMAL_PAGES },
    DOOR('door5', 'fight', 'Entra en la sala del jefe', [{ text: 'Detrás de esa puerta espera Arceus. Vas muy potenciado. Entra cuando quieras.' }]),
    ...BOSS,
  ],
  waves: (_, hi) => [
    {
      id: 'ring', stage: 'ring',
      talk: [
        ...hi,
        { text: 'En Oleadas no hay pisos ni puertas. Te quedas en una sola sala y los enemigos llegan por rondas.' },
        { text: 'Si te paras en una esquina te rodean. Lo que funciona es dar vueltas a la sala.' },
        { text: 'Pruébalo ahora. Da la vuelta entera y pisa las cuatro marcas.' },
      ],
      goal: { text: 'Da la vuelta y pisa las cuatro marcas', until: 'mark', n: 4, hint: 'move' },
    },
    DOOR('door6', 'ring', 'Sal por la derecha para probarlo'),
    {
      id: 'rounds', stage: 'rounds', waves: 3,
      talk: [{ text: 'Vamos con tres rondas seguidas. En cuanto acabas con una, llega la siguiente con más enemigos.' }, { text: 'Da vueltas y dispara siempre hacia dentro de la sala.' }],
      goal: { text: 'Aguanta las rondas', until: 'clear', hint: 'shoot' },
    },
    {
      id: 'prize', stage: 'rounds',
      talk: [{ text: 'Cada tres rondas cae un objeto. Desde ahí los enemigos vienen más fuertes, así que no te lo dejes.' }],
      goal: { text: 'Coge el objeto', until: 'item', hint: 'move' },
    },
    BYE('rounds', 'En la partida las rondas no se acaban. Tu récord es la ronda a la que llegues.'),
  ],
  endless: (short, hi) => [
    ...(short
      ? [QUICK_FIGHT([
          ...hi,
          { text: 'Infinito es como el modo Normal, con salas, objetos y jefes. Pero los pisos no se acaban nunca.' },
          { text: 'Imagina que esta es la última sala de tu primer piso. Límpiala.' },
        ])]
      : [...FIGHT, { id: 'mode', stage: 'fight', talk: [{ text: 'Infinito es como el modo Normal, con salas, objetos y jefes. Pero los pisos no se acaban nunca.' }] } satisfies TutStep]),
    DOOR('down', 'fight', 'Pisa la trampilla y elige un camino', [
      { text: 'Cuando vences al jefe de un piso se abre una trampilla como esta.' },
      { text: 'Al pisarla eliges el camino. Cada uno te enseña el sitio, lo difícil que es y el premio que lleva.' },
    ], 'trap'),
    {
      id: 'deep', stage: 'deep',
      talk: [
        { text: 'Ya estás en el piso dos. Cada piso trae enemigos con más vida y que pegan más.' },
        { text: 'Por eso aquí conviene guardar. No gastes pociones ni llaves si no te hacen falta.' },
      ],
      goal: { text: 'Limpia el segundo piso', until: 'clear', hint: 'shoot' },
    },
    BYE('deep', 'Y así una y otra vez, hasta que caigas. Tu récord es el piso más hondo al que bajes.'),
  ],
  bossrush: (_, hi) => [
    {
      id: 'dodge', stage: 'dodge',
      talk: [
        ...hi,
        { text: 'En el Rush no hay salas ni enemigos pequeños. Solo jefes legendarios, uno detrás de otro.' },
        { text: 'Un jefe siempre avisa antes de pegar. El círculo rojo se va llenando y, cuando se llena, estalla.' },
        { text: 'Vamos a practicarlo. Sal de los círculos antes de que se llenen.' },
      ],
      goal: { text: 'Sal de los círculos a tiempo', until: 'dodge', n: 5, hint: 'move' },
    },
    {
      id: 'prize', stage: 'dodge',
      talk: [{ text: '¡Bien leído! Primero esquiva y luego ataca, ese es el truco con todos.' }, { text: 'Entre jefe y jefe cae un objeto. Es lo único que te hace más fuerte, así que cógelo siempre.' }],
      goal: { text: 'Coge el objeto', until: 'item', hint: 'move' },
    },
    DOOR('door5', 'dodge', 'Entra en la sala del jefe', [{ text: 'Ahora con uno de verdad. Vas muy potenciado. Entra cuando quieras.' }]),
    ...BOSS,
  ],
  tower: (_, hi) => [
    {
      id: 'hazard', stage: 'hazard',
      talk: [
        ...hi,
        { text: 'La Torre tiene cien pisos y cada piso es una sola sala.' },
        { text: 'Muchos pisos tienen trampas en el suelo. Los pinchos y la lava hacen daño, y el hielo resbala.' },
        { text: 'Pisa las tres marcas. Rodea los pinchos, no los cruces.' },
      ],
      goal: { text: 'Pisa las marcas sin tocar los pinchos', until: 'mark', n: 3, hint: 'move' },
    },
    DOOR('up1', 'hazard', 'Entra en la columna de luz', [{ text: 'Con el piso limpio sale una columna de luz. Entra en ella para subir.' }], 'column'),
    {
      id: 'altar', stage: 'rest',
      talk: [
        { text: 'Cada cinco pisos hay un minijefe. Cada diez, un jefe y después un descanso como este.' },
        { text: 'En el descanso te curas, hay tienda y hay forja. Y en el altar eliges un objeto de tres.' },
        { text: 'Solo puedes quedarte uno. Los otros dos desaparecen.' },
      ],
      goal: { text: 'Elige un objeto del altar', until: 'item', hint: 'move' },
    },
    DOOR('up2', 'rest', 'Sube al piso del jefe', [
      { text: 'Si llegas a un descanso, otro día puedes empezar desde ahí pagando caramelos.' },
      { text: 'Vamos al piso del jefe. Vas muy potenciado. Sube cuando quieras.' },
    ], 'column'),
    ...BOSS,
  ],
  daily: (short, hi) => [
    {
      id: 'mode', stage: 'rule',
      talk: [
        ...hi,
        { text: 'El desafío diario es una partida Normal igual para todo el mundo. Mismos pisos, mismos objetos y el mismo Pokémon.' },
        { text: 'Solo cuenta la primera partida del día. Puedes repetir, pero ya sin récord.' },
        { text: 'Si juegas varios días seguidos sube tu racha. A los 3, 7, 14 y 30 días te llevas tickets de más.' },
      ],
    },
    DOOR('door6', 'rule', 'Sal por la derecha para calentar'),
    ...(short ? [QUICK_FIGHT([{ text: 'Un calentamiento antes de la partida buena. Límpiala sin que te toquen.' }])] : FIGHT),
    BYE('fight', 'Como solo cuenta la primera, entra cuando tengas tiempo de acabarla.'),
  ],
  code: (short, hi) => [
    {
      id: 'mode', stage: 'rule',
      talk: [
        ...hi,
        { text: 'Cada partida tiene un código. Lo ves en la pausa y en el resumen del final.' },
        { text: 'Si escribes el código de otra persona juegas lo mismo que ella: el mismo modo, los mismos pisos y los mismos jefes.' },
        { text: 'Sirve para competir. Pásale tu código a alguien y a ver quién llega más lejos.' },
        { text: 'Estas partidas no cuentan para récords ni misiones. Cada código guarda su propia marca.' },
      ],
    },
    DOOR('door6', 'rule', 'Sal por la derecha para calentar'),
    ...(short ? [QUICK_FIGHT([{ text: 'Un calentamiento antes de escribir tu código. Limpia la sala.' }])] : FIGHT),
    BYE('fight'),
  ],
};

/** De la última sala de aprender a jugar a la primera del modo. */
const TO_MODE: Readonly<Record<TutorialMode, string>> = {
  normal: 'En la sala de al lado hay enemigos de verdad. Ya sabes todo lo que hace falta.',
  waves: 'Ya sabes jugar. Ahora te enseño lo que tiene de especial Oleadas.',
  endless: 'En la sala de al lado hay enemigos de verdad. Ya sabes todo lo que hace falta.',
  bossrush: 'Ya sabes jugar. Ahora te enseño lo que tiene de especial el Rush de jefes.',
  tower: 'Ya sabes jugar. Ahora te enseño lo que tiene de especial la Torre.',
  daily: 'Ya sabes jugar. Ahora te cuento cómo va el desafío diario.',
  code: 'Ya sabes jugar. Ahora te cuento cómo van los códigos.',
};

/** Pasos del tutorial del modo `mode`, en orden (los de cada sala van seguidos, en el orden del plan). */
export function tutorialSteps(mode: TutorialMode, short = false): readonly TutStep[] {
  const quick = short && mode !== 'normal';
  // Siempre la misma lista: se pide en cada fotograma y los pasos se comparan por identidad
  const key = `${mode}${quick ? '-corta' : ''}`;
  return (lists[key] ??= quick ? MODE_STEPS[mode](true, [AGAIN]) : [...COURSE, DOOR('door4', 'loot', undefined, [{ text: TO_MODE[mode] }]), ...MODE_STEPS[mode](false, [])]);
}
const lists: Record<string, readonly TutStep[]> = {};

/** Cómo se sale de cada sala del plan (la última no tiene salida). */
export function tutorialExits(mode: TutorialMode, short: boolean): readonly TutExit[] {
  const steps = tutorialSteps(mode, short);
  return tutorialPlan(mode, short).map((st) => steps.find((x) => x.stage === st && x.exit)?.exit ?? 'door');
}

export interface TutProgress {
  mode: TutorialMode;
  /** Lección corta (ya se ha hecho el curso en otro modo). */
  short: boolean;
  step: number;
  /** Cuántas veces se ha cumplido el objetivo del paso. */
  count: number;
  /** Ya se ha visto la charla del paso (o no lleva). */
  heard: boolean;
  /** Grupos de enemigos de más que ya han salido en el paso. */
  extra: number;
  /** Ya no quedan pasos (o se saltó). */
  done: boolean;
}

export const newTutorial = (mode: TutorialMode, short = false): TutProgress => ({ mode, short: short && mode !== 'normal', step: 0, count: 0, heard: false, extra: 0, done: false });

const stepsOf = (p: TutProgress) => tutorialSteps(p.mode, p.short);
export const planOf = (p: TutProgress) => tutorialPlan(p.mode, p.short);
export const currentStep = (p: TutProgress): TutStep | null => (p.done ? null : stepsOf(p)[p.step] ?? null);

/** Lo que Nora tiene que decir ahora (vacío: ya lo ha dicho o el paso no lleva charla). */
export const pendingTalk = (p: TutProgress): readonly TutPage[] => (p.heard ? [] : currentStep(p)?.talk ?? []);
/** Cuánto llevas del objetivo; en las rondas seguidas, por cuál vas. */
export const goalCount = (p: TutProgress): { n: number; of: number } => {
  const s = currentStep(p);
  return s?.waves ? { n: p.extra + 1, of: s.waves } : { n: p.count, of: s?.goal?.n ?? 1 };
};

function go(p: TutProgress, step: number) {
  p.step = step;
  p.count = 0;
  // Sin charla no hay nada que esperar: el objetivo cuenta desde ya
  p.heard = !stepsOf(p)[step]?.talk?.length;
  p.extra = 0;
  if (step >= stepsOf(p).length) p.done = true;
}

/** Se ha cerrado la charla: los pasos sin objetivo acaban aquí. Devuelve si ha cambiado de paso. */
export function talkDone(p: TutProgress): boolean {
  const s = currentStep(p);
  if (!s) return false;
  p.heard = true;
  if (s.goal) return false;
  go(p, p.step + 1);
  return true;
}

/**
 * Ha pasado algo: si es lo que pide el objetivo, suma uno y, al llegar a los que hacen falta, pasa al paso siguiente.
 * «continue» (el botón de saltar el paso) lo da por hecho, para que nadie se quede atascado.
 */
export function advance(p: TutProgress, ev: TutEvent): 'no' | 'count' | 'step' {
  const s = currentStep(p);
  if (!s?.goal || (ev !== 'continue' && s.goal.until !== ev)) return 'no';
  // Con la charla sin ver no cuenta nada, salvo cruzar la puerta o limpiar la sala (que no se pueden repetir)
  if (!p.heard && ev !== 'room' && ev !== 'clear' && ev !== 'win') return 'no';
  p.count += 1;
  if (ev !== 'continue' && p.count < (s.goal.n ?? 1)) return 'count';
  go(p, p.step + 1);
  return 'step';
}

export function skipAll(p: TutProgress) {
  p.step = stepsOf(p).length;
  p.done = true;
}

/** Etapa del paso actual (con la guía terminada o saltada, la última). */
export const stageOf = (p: TutProgress): TutStage => currentStep(p)?.stage ?? planOf(p)[planOf(p).length - 1];

/**
 * El jugador entra en la sala de la etapa `stage`. Si la guía iba por una sala anterior (ha cruzado la puerta antes de
 * acabar sus pasos, o estaba en el paso de «sal por la puerta»), salta al primer paso de la sala nueva: la guía nunca
 * explica una sala que ya has dejado atrás. Volver a una sala anterior no retrocede. Devuelve si ha cambiado de paso.
 */
export function enterStage(p: TutProgress, stage: TutStage): boolean {
  const s = currentStep(p);
  const plan = planOf(p);
  if (!s || plan.indexOf(s.stage) >= plan.indexOf(stage)) return false;
  const first = stepsOf(p).findIndex((t) => t.stage === stage);
  if (first <= p.step) return false;
  go(p, first);
  return true;
}

/**
 * La sala de la etapa `stage` se ha quedado sin enemigos: ¿tiene que salir otro grupo? (Oleadas enseña varias rondas
 * seguidas). Si toca, lo apunta.
 */
export function nextWave(p: TutProgress, stage: TutStage): boolean {
  const s = currentStep(p);
  if (!s || s.stage !== stage || p.extra + 1 >= (s.waves ?? 1)) return false;
  p.extra += 1;
  return true;
}

/** Texto de una página según el dispositivo. */
export const pageText = (t: TutPage, touch: boolean): string => (touch ? t.touch ?? t.text : t.text);

/** Por qué sala vas: número, cuántas son y su nombre. */
export const stageInfo = (p: TutProgress): { n: number; of: number; label: string } => {
  const plan = planOf(p);
  return { n: plan.indexOf(stageOf(p)) + 1, of: plan.length, label: STAGE_LABEL[stageOf(p)] };
};

/** Botones del cartel: con teclas y botones del mando, o sin ellos en táctil. */
export const tutButtons = (touch: boolean): { next: string; skip: string } =>
  touch ? { next: 'Saltar paso', skip: 'Salir del tutorial' } : { next: 'Saltar paso (T · R3)', skip: 'Salir (N · L3)' };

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
 * Vida mínima de Arceus (fracción) mientras quedan pasos: no se le puede vencer, ni saca el escudo, antes de que Nora
 * haya acabado de explicar. En el último paso, o saltado, se le puede vencer.
 */
export const bossHpFloor = (p: TutProgress): number => (p.done || (currentStep(p)?.id === 'win' && p.heard) ? 0 : 0.36);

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

/** Modos con tutorial, con la Defensa de torres (que lo juega en su escena). */
export type LessonMode = TutorialMode | 'towerdef';
export const practiced = (s: TutorialState, mode: LessonMode): boolean => s.practice.includes(mode);

export const markPracticed = (s: TutorialState, mode: LessonMode): TutorialState =>
  s.practice.includes(mode) ? s : { ...s, practice: [...s.practice, mode] };

/** ¿Ya se sabe jugar? Con el curso hecho en algún modo, en los demás basta con la lección corta. */
export const knowsBasics = (s: TutorialState | null): boolean => (s ?? emptyTutorial()).practice.some(hasTutorial);

/** ¿Se recomienda el tutorial al elegir este modo? Solo la primera vez (ni jugado ni rechazado). */
export const shouldOfferTutorial = (s: TutorialState | null, mode: LessonMode | null): boolean =>
  !!mode && !practiced(s ?? emptyTutorial(), mode);
