// Lecciones de Nora en la Defensa de torres: salen una sola vez cada una, cuando toca (al empezar, al poner la primera torre,
// al abrir una…), con el juego parado y la parte de la pantalla de la que habla iluminada. Lógica pura; el guardado de lo ya
// visto es el de los consejos (data/tutorial.ts).
import type { TutorialState } from '../tutorial.ts';

export const TD_LESSON_IDS = ['td_place', 'td_wave', 'td_upgrade', 'td_skills', 'td_air'] as const;
export type TdLessonId = (typeof TD_LESSON_IDS)[number];

/** Lo que se puede iluminar: partes de la interfaz, el camino o la base. */
export type TdLessonSpot = 'stats' | 'team' | 'call' | 'panel' | 'skills' | 'info' | 'base';

export interface TdLessonPage {
  text: string;
  /** Con dedos; si falta, `text`. */
  touch?: string;
  spot?: TdLessonSpot;
}

export const TD_LESSONS: Readonly<Record<TdLessonId, readonly TdLessonPage[]>> = {
  td_place: [
    { text: '¡Hola! Soy Nora. En la Defensa de torres no luchas tú. Lucha tu equipo desde donde lo pongas.' },
    { text: 'Los enemigos salen por las puertas y siguen el camino hasta el Centro Pokémon. No los dejes entrar.', spot: 'base' },
    { text: 'Cada uno que llega te quita vida. Y cada uno que cae te da dinero.', spot: 'stats' },
    { text: 'Con ese dinero pones a tus Pokémon. Abajo de cada uno ves lo que cuesta.', spot: 'team' },
    { text: 'Elige uno y ponlo en una casilla libre, al lado del camino. En las curvas dispara más rato.', touch: 'Toca uno, toca una casilla libre al lado del camino y confirma. En las curvas dispara más rato.' },
  ],
  td_wave: [
    { text: '¡Muy bien! Pon alguno más si te llega el dinero. Mejor de tipos distintos.' },
    { text: 'La oleada llega sola cuando acaba la cuenta. Si la llamas antes con este botón, te llevas un extra.', spot: 'call' },
    { text: 'Aquí ves qué enemigos vienen, para que te prepares.', spot: 'info' },
  ],
  td_upgrade: [
    { text: 'Esta es la ficha de tu torre. Mejorarla suele rendir más que poner otra nueva.', spot: 'panel' },
    { text: 'Al nivel 3 eliges una de sus dos ramas. Al 5 evoluciona, y algunos megaevolucionan al 6.', spot: 'panel' },
    { text: 'También puedes decidir a quién ataca primero, moverla de sitio o venderla.', spot: 'panel' },
  ],
  td_skills: [
    { text: 'Estas son tus habilidades: rayo, ventisca, bomba y refuerzo. No cuestan dinero, pero tardan en recargarse.', spot: 'skills' },
    { text: 'Guárdalas para cuando vengan muchos juntos o llegue un jefe.', spot: 'skills' },
  ],
  td_air: [
    { text: '¡Ojo! Vienen voladores, y muchas torres no los alcanzan.' },
    { text: 'Les dan los tipos Volador, Eléctrico, Psíquico, Dragón, Fantasma, Hada y Hielo. Y cualquiera con la rama Táctica.', spot: 'team' },
  ],
};

/** ¿Toca dar esta lección? Una vez, y nunca si se han quitado los consejos. */
export const shouldTeachTd = (s: TutorialState, id: TdLessonId): boolean => !s.off && !s.seen.includes(id);

// --- Tutorial del modo (botón «Tutorial» de la pantalla de modos) ---
// Una partida de prácticas en el primer mapa con el equipo de prueba: Nora cuenta cada cosa y hay que hacerla para seguir.
// La base no puede caer y no da premios.

export type TdGoalEvent = 'continue' | 'place' | 'wave' | 'upgrade' | 'skill' | 'waveEnd';
export interface TdCourseStep {
  id: string;
  talk: readonly TdLessonPage[];
  /** Sin objetivo, el paso acaba al cerrar la charla. */
  goal?: { text: string; until: TdGoalEvent; n?: number };
  /** Dinero que da Nora al empezar, para que no falte. */
  gift?: number;
}

export const TD_COURSE: readonly TdCourseStep[] = [
  { id: 'place', talk: TD_LESSONS.td_place, goal: { text: 'Pon dos torres al lado del camino', until: 'place', n: 2 }, gift: 100 },
  { id: 'wave', talk: TD_LESSONS.td_wave, goal: { text: 'Llama a la primera oleada', until: 'wave' } },
  {
    id: 'upgrade',
    talk: [
      { text: 'Ya vienen. Mira cómo atacan solos. Cada enemigo que cae te da dinero.', spot: 'stats' },
      { text: 'Te doy un poco más. Elige una de tus torres para abrir su ficha y mejórala.', touch: 'Te doy un poco más. Toca una de tus torres para abrir su ficha y mejórala.' },
    ],
    goal: { text: 'Abre la ficha de una torre y mejórala', until: 'upgrade' },
    gift: 250,
  },
  { id: 'skill', talk: TD_LESSONS.td_skills, goal: { text: 'Usa una habilidad contra una oleada', until: 'skill' } },
  { id: 'hold', talk: [{ text: 'Ya lo tienes todo. Ahora aguanta tú. Pon más torres, mejóralas y supera una oleada entera.' }], goal: { text: 'Supera una oleada', until: 'waveEnd' }, gift: 150 },
  {
    id: 'bye',
    talk: [
      ...TD_LESSONS.td_air,
      { text: 'Hay muchos mapas, y cada uno tiene niveles con tres estrellas. Las estrellas dan premios.' },
      { text: 'El equipo sale de tu colección. Cuantos más Pokémon tengas, más donde elegir.' },
      { text: '¡Eso es! Ya estás listo para este modo. ¡Mucha suerte!' },
    ],
  },
];

/** La primera vez que toca elegir una mejora (al acabar algunas oleadas). */
export const TD_PERK_PAGES: readonly TdLessonPage[] = [
  { text: 'Al acabar algunas oleadas eliges una mejora de tres. Dura toda la partida.' },
  { text: 'Unas son para una torre y otras para todas. Coge la que más te sirva.' },
];

export interface TdCourse { step: number; count: number; heard: boolean }
export const newTdCourse = (): TdCourse => ({ step: 0, count: 0, heard: false });
export const tdCourseStep = (c: TdCourse): TdCourseStep | null => TD_COURSE[c.step] ?? null;
export const tdCourseDone = (c: TdCourse): boolean => c.step >= TD_COURSE.length;

const nextTd = (c: TdCourse) => void Object.assign(c, { step: c.step + 1, count: 0, heard: false });
/** Se ha cerrado la charla. Devuelve si con eso acaba el paso. */
export function tdCourseHeard(c: TdCourse): boolean {
  c.heard = true;
  if (tdCourseStep(c)?.goal) return false;
  nextTd(c);
  return true;
}
/** Ha pasado algo en la partida: suma si es lo que se pide. «continue» salta el paso. */
export function tdCourseEvent(c: TdCourse, ev: TdGoalEvent): 'no' | 'count' | 'step' {
  const g = tdCourseStep(c)?.goal;
  if (!g || !c.heard || (ev !== 'continue' && ev !== g.until)) return 'no';
  c.count++;
  if (ev !== 'continue' && c.count < (g.n ?? 1)) return 'count';
  nextTd(c);
  return 'step';
}
