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
    { text: 'Los enemigos salen del portal y siguen el camino hasta el Centro Pokémon. No los dejes entrar.', spot: 'base' },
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
