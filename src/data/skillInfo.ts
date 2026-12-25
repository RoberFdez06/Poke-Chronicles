// Cómo se presenta un poder (icono, forma del ataque y recarga de verdad) en el HUD, en el suelo y al cambiarlo.
// Lógica pura (sin Phaser): el dibujo está en ui/art/skillPaint.ts.
import type { MovePower } from './items';
import { styleForMove, type PatternKind } from './movePatterns.ts';
import { type Look, motifFor, thrownFor, TYPE_MOTIF, type Motif } from './moveSignatures.ts';

/** Nombre de cada forma de ataque, para que se sepa qué hace antes de cogerlo. */
export const FORM_LABEL: Readonly<Record<PatternKind, string>> = {
  shot: 'Disparo', stream: 'Chorro', beam: 'Rayo láser', nova: 'Estallido alrededor', quake: 'Temblor', rain: 'Lluvia',
  lob: 'Bomba', orbit: 'Órbita', vortex: 'Tornado', wall: 'Ola', chain: 'Cadena', eruption: 'Erupción', mine: 'Minas', dash: 'Embestida',
};

export interface SkillLook { motif: Motif; /** Lo que se ve volar (sin él, la materia de su tipo). */ look?: Look; kind: PatternKind; form: string; secs: number; /** Cuántos proyectiles salen (1 si no es un disparo). */ n: number; /** Salen en ráfaga, uno detrás de otro. */ row?: boolean }

/** Símbolo, forma y segundos de recarga de un poder (la recarga final: la del ataque por la de su estilo). */
export function skillLook(m: Pick<MovePower, 'id' | 'name' | 'type' | 'power' | 'cooldown' | 'fusion'>): SkillLook {
  if (m.fusion) return { motif: TYPE_MOTIF[m.fusion.types[0]] ?? 'estrellas', kind: 'orbit', form: 'Fusión', secs: m.cooldown / 1000, n: 2 };
  const st = styleForMove(m);
  return { motif: motifFor(st.id, m.type), look: thrownFor(st.id, m.type), kind: st.pattern.k, form: FORM_LABEL[st.pattern.k], secs: (m.cooldown * st.cd) / 1000, n: st.pattern.k === 'shot' ? Math.min(3, Math.max(st.pattern.n, st.pattern.burst ?? 1)) : 1, row: st.pattern.k === 'shot' && !!st.pattern.burst };
}
