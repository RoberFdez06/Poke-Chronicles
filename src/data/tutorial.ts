// Tutorial (T25): consejos cortos que salen la primera vez que pasa algo en la partida. Lógica pura; el guardado
// (qué consejos ya se han visto y si se han desactivado) está en save.ts.

export const TIP_IDS = ['move', 'shoot', 'pause', 'powers', 'items', 'active', 'center', 'shop', 'chest', 'forms', 'defend'] as const;
export type TipId = (typeof TIP_IDS)[number];
/** Lo que se apunta como visto: los consejos y las lecciones de la Defensa de torres (towerDefense/lessons.ts). */
const SEEN_IDS = [...TIP_IDS, 'td_place', 'td_wave', 'td_upgrade', 'td_skills', 'td_air'] as const;
export type SeenId = (typeof SEEN_IDS)[number];

/** Texto de cada consejo, con los tres controles (teclado, ratón y mando). */
export const TIPS: Readonly<Record<TipId, { title: string; text: string }>> = {
  move: {
    title: 'Moverse',
    text: 'W A S D, el stick izquierdo o mantén el clic derecho hacia donde quieras ir.',
  },
  shoot: {
    title: 'Disparar',
    text: 'Flechas (dos a la vez en diagonal), el stick derecho o mantén el clic izquierdo hacia el cursor.\nLimpia la sala para abrir las puertas.',
  },
  pause: {
    title: 'Pausa',
    text: 'Esc o P, Start, o el botón ❚❚ de arriba a la izquierda. La partida se guarda sola.',
  },
  powers: {
    title: 'Poderes',
    text: 'Los ataques de tu tipo van a las ranuras de la derecha: teclas 1-4, botones A B X Y o clic en la ranura.',
  },
  items: {
    title: 'Objetos',
    text: 'Los objetos se quedan toda la partida y se suman. ¡Algunos se combinan en sinergias!',
  },
  active: {
    title: 'Objeto activo',
    text: 'Se carga limpiando salas. Úsalo con Espacio, LB o clic en su cuadro (abajo a la izquierda).',
  },
  center: {
    title: 'Centro Pokémon',
    text: 'Te cura la mitad de los PS una vez por piso: Enter o A cerca del mostrador, clic en él o písalo.',
  },
  shop: {
    title: 'Tienda',
    text: 'Gasta las monedas de la partida: Enter o A cerca de un artículo, clic en él o písalo.',
  },
  chest: {
    title: 'Cofres y bombas',
    text: 'Los cofres se abren con una llave. Las bombas (E, RB o clic en la bomba del HUD) rompen rocas y abren paredes.',
  },
  forms: {
    title: 'Formas de poder',
    text: 'Abajo tienes el selector con las formas que puedes usar (Mega, Dinamax, Teracristal, Movimiento Z) y cuál está elegida. Elige con X, la cruceta izquierda/derecha, la rueda o clic en su casilla; M, cruceta arriba o clic en el icono junto a la Poké Ball usa SOLO la elegida. Se llenan con el medidor de poder.',
  },
  defend: {
    title: 'Parry y esquiva',
    text: 'Parry: F, clic central o RT justo antes del golpe (cuando la marca ! se pone blanca): lo anula y lo devuelve. Esquiva: Mayús, doble clic derecho o cruceta abajo: impulso corto invulnerable.',
  },
};

export interface TutorialState {
  seen: SeenId[];
  /** "No más consejos". */
  off: boolean;
  /** Modos cuyo tutorial de práctica (bossTutorial.ts) ya se ha jugado o se ha rechazado. */
  practice: string[];
}

export const emptyTutorial = (): TutorialState => ({ seen: [], off: false, practice: [] });

export function parseTutorial(raw: string | null): TutorialState {
  try {
    const d = raw ? JSON.parse(raw) : null;
    if (!d || typeof d !== 'object' || !Array.isArray(d.seen)) return emptyTutorial();
    const seen = SEEN_IDS.filter((id) => d.seen.includes(id));
    const practice = Array.isArray(d.practice) ? [...new Set((d.practice as unknown[]).filter((m): m is string => typeof m === 'string'))] : [];
    return { seen, off: d.off === true, practice };
  } catch {
    return emptyTutorial();
  }
}

export const shouldShowTip = (s: TutorialState, id: SeenId): boolean => !s.off && !s.seen.includes(id);

export const markTipSeen = (s: TutorialState, id: SeenId): TutorialState =>
  s.seen.includes(id) ? s : { ...s, seen: [...s.seen, id] };

export const disableTips = (s: TutorialState): TutorialState => ({ ...s, off: true });

/** Texto en móvil o tableta (sin teclas ni botones del mando): solo los que hablan de controles. */
export const TOUCH_TIPS: Readonly<Partial<Record<TipId, string>>> = {
  move: 'Pon el dedo en la mitad izquierda de la pantalla y arrástralo hacia donde quieras ir: el joystick sale donde toques.',
  shoot: 'Pon el dedo en la mitad derecha y arrástralo hacia donde quieras disparar. Toca una ranura de poder (abajo a la derecha) y sale sola hacia el enemigo más cercano. Limpia la sala para abrir las puertas.',
  pause: 'Toca el botón ❚❚ de arriba a la izquierda. La partida se guarda sola.',
  powers: 'Los ataques de tu tipo van a las ranuras 1-4 de abajo a la derecha (apagadas mientras recargan). Toca una y el poder sale solo hacia el enemigo más cercano, sin soltar el joystick.',
  active: 'Se carga limpiando salas. Úsalo con su botón, abajo a la izquierda (se ilumina cuando está listo).',
  center: 'Te cura la mitad de los PS una vez por piso: toca el botón de la mano (sale al acercarte) o pisa el mostrador.',
  shop: 'Gasta las monedas de la partida: acércate a un artículo y toca el botón de la mano, o písalo.',
  chest: 'Los cofres se abren con una llave. Las bombas (botón «Bomba») rompen rocas y abren paredes.',
  defend: 'Toca el botón del escudo justo antes del golpe (cuando la marca ! se pone blanca): lo anula y lo devuelve. Para esquivar, un toque rápido en la mitad derecha (o el botón de la flecha): un impulso corto en el que nada te da.',
  forms: 'Abajo tienes el selector de formas: toca una casilla (Mega, Dinamax, Teracristal o Movimiento Z) para elegirla. Luego toca el icono junto a la Poké Ball para usar solo la elegida (mantenerlo pulsado también cambia). Se llenan con el medidor de poder.',
};

/** Texto del consejo según el dispositivo (en táctil, sin «W A S D» ni botones del mando). */
export const tipText = (id: TipId, touch: boolean): string => (touch ? (TOUCH_TIPS[id] ?? TIPS[id].text) : TIPS[id].text);

/** Botones del cartel del consejo: con sus teclas y gatillos, o sin ellos en táctil (se tocan). */
export const tipButtons = (touch: boolean): { ok: string; off: string } =>
  touch ? { ok: 'Vale', off: 'No más consejos' } : { ok: 'Vale (T · RT)', off: 'No más consejos (N · LT)' };

/**
 * Consejos de la interfaz grande (data/hudBig.ts): salen arriba a la derecha con letra grande, así que van más cortos
 * (como mucho 80 letras, que son dos líneas) y con el sitio de cada cosa en ella.
 */
export const BIG_TIPS: Readonly<Partial<Record<TipId, string>>> = {
  move: 'W A S D, stick izquierdo o mantén el clic derecho.',
  shoot: 'Flechas, stick derecho o clic izquierdo. Limpia la sala para abrir las puertas.',
  pause: 'Esc, P o Start. La partida se guarda sola.',
  powers: 'Están abajo a la derecha: teclas 1-4, botones A B X Y o un clic.',
  items: 'Duran toda la partida y se suman. Algunos se combinan en sinergias.',
  active: 'Se carga limpiando salas. Úsalo con Espacio, LB o un clic.',
  center: 'Cura media vida una vez por piso: pulsa Enter o A en el mostrador.',
  shop: 'Acércate a un artículo y pulsa Enter o A para comprarlo.',
  chest: 'Los cofres piden llave. Las bombas (E o RB) abren paredes y rompen rocas.',
  forms: 'Con el medidor lleno, M o la cruceta arriba. X cambia de forma.',
  defend: 'Parry: F o RT con la marca ! en blanco. Esquiva: Mayús o la cruceta abajo.',
};
export const bigTipText = (id: TipId, touch: boolean): string => (touch ? tipText(id, true) : BIG_TIPS[id] ?? TIPS[id].text).replace(/\n/g, ' ');
export const BIG_TIP_BUTTONS = { ok: 'Vale (T · RT)', off: 'No más (N · LT)' };
