// Medallas de gimnasio: una por bioma, se ganan la primera vez que vences a su jefe. Lógica pura (testeable).

export interface Medal {
  /** Mismo id que el bioma. */
  id: string;
  name: string;
}

export const MEDALS: readonly Medal[] = [
  { id: 'bosque', name: 'Medalla Hoja' },
  { id: 'cueva', name: 'Medalla Roca' },
  { id: 'mar', name: 'Medalla Cascada' },
  { id: 'volcan', name: 'Medalla Volcán' },
  { id: 'torre', name: 'Medalla Alma' },
  { id: 'ciudad', name: 'Medalla Trueno' },
  { id: 'nieve', name: 'Medalla Glaciar' },
  { id: 'pantano', name: 'Medalla Ciénaga' },
  { id: 'cumbre', name: 'Medalla Cima' },
];

/** Tickets por conseguir una medalla nueva, y de más al reunirlas todas. */
export const MEDAL_TICKETS = 10;
export const ALL_MEDALS_BONUS = 30;

export function medalById(id: string): Medal | undefined {
  return MEDALS.find((m) => m.id === id);
}

/** Lee la lista guardada, descartando ids desconocidos y repetidos. */
export function parseMedals(raw: string | null): string[] {
  try {
    const v: unknown = JSON.parse(raw ?? '[]');
    if (!Array.isArray(v)) return [];
    return [...new Set(v.filter((x): x is string => typeof x === 'string' && !!medalById(x)))];
  } catch {
    return [];
  }
}

export interface MedalAward {
  medals: string[];
  /** Medalla nueva (undefined si ya la tenía o el bioma no tiene). */
  gained?: Medal;
  /** Tickets de premio. */
  tickets: number;
  /** Con esta ya están todas. */
  complete: boolean;
}

export function awardMedal(have: readonly string[], biomeId: string): MedalAward {
  const medal = medalById(biomeId);
  if (!medal || have.includes(biomeId)) {
    return { medals: [...have], tickets: 0, complete: false };
  }
  const medals = [...have, biomeId];
  const complete = medals.length === MEDALS.length;
  return { medals, gained: medal, tickets: MEDAL_TICKETS + (complete ? ALL_MEDALS_BONUS : 0), complete };
}
