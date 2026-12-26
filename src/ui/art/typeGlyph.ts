// Los símbolos de los 18 tipos en píxeles, sin Phaser: insignias (tdThemeArt.ts) y losas de la Defensa de torres (tdGround.ts).
import { typeColor } from '../../data/types.ts';
import { darkOf, lightOf } from './tint.ts';

/** Símbolo de cada tipo (7x7): W claro, D sombra. */
export const TYPE_GLYPH: Readonly<Record<string, readonly string[]>> = {
  normal: ['..WWW..', '.W...W.', 'W.....W', 'W..D..W', 'W.....W', '.W...W.', '..WWW..'],
  fire: ['...W...', '..WW...', '..WWW.W', '.WWDWW.', 'WWDDDWW', 'WWDDDWW', '.WWWWW.'],
  water: ['...W...', '..WWW..', '.WWWWW.', '.WDWWW.', 'WWDWWWW', 'WWWWWWW', '.WWWWW.'],
  // Un enchufe: el rayo de siempre parecía un emoji
  electric: ['..W.W..', '..W.W..', '.WWWWW.', '.WWWWW.', '.WDDDW.', '..WWW..', '...W...'],
  grass: ['....WWW', '..WWWWW', '.WWWDWW', '.WWDWW.', 'WWDWW..', 'WDWW...', 'D......'],
  ice: ['...W...', '.W.W.W.', '..WWW..', 'WWWDWWW', '..WWW..', '.W.W.W.', '...W...'],
  fighting: ['.WWWW..', 'WWWWWW.', 'WDWDWDW', 'WWWWWWW', 'WWWWWW.', '.WWWW..', '.WWW...'],
  poison: ['..WWW..', '.WWWWW.', 'WDDWDDW', 'WDDWDDW', 'WWWDWWW', '.WWWWW.', '.W.W.W.'],
  ground: ['.......', '...W...', '..WWW..', '.WWDWW.', '.WDWWW.', 'WWWDWWW', 'WWWWWWW'],
  flying: ['W......', 'WW.....', 'WWW....', 'WWWWW..', '.WWWWWW', '..WWWDD', '....WWW'],
  psychic: ['..WWW..', '.W...W.', 'W.WWW.W', 'W.W.W.W', 'W.W..W.', '.W.WW..', '..W....'],
  bug: ['W.....W', '.W...W.', '..WWW..', '.WWDWW.', 'WWWDWWW', '.WWDWW.', 'W.WWW.W'],
  rock: ['.......', '..WWW..', '.WWWWW.', 'WWDWWWW', 'WDWWWDW', 'WWWWWWW', '.WWWWW.'],
  ghost: ['..WWW..', '.WWWWW.', '.WDWDW.', 'WWWWWWW', 'WWWWWWW', 'WWWWWWW', 'W.W.W.W'],
  dragon: ['W.....W', 'WW...WW', '.WWWWW.', '.WDWDW.', '.WWWWW.', '..WWW..', '..W.W..'],
  dark: ['..WWWW.', '.WWW...', 'WWW....', 'WWW....', 'WWW....', '.WWW...', '..WWWW.'],
  steel: ['..WWW..', '.WWWWW.', 'WWW.WWW', 'WW...WW', 'WWW.WWW', '.WWWWW.', '..WWW..'],
  fairy: ['...W...', '...W...', '.WWWWW.', 'WWWDWWW', '.WWWWW.', '..W.W..', '.W...W.'],
};

const lum = (c: number) => (0.2126 * ((c >> 16) & 255) + 0.7152 * ((c >> 8) & 255) + 0.0722 * (c & 255)) / 255;
/** Colores del símbolo sobre el color del tipo (oscuro sobre los tipos claros, para que se lea). */
export function glyphColors(type: string): { fill: number; w: number; d: number } {
  const fill = typeColor(type);
  return lum(fill) > 0.62 ? { fill, w: 0x2b3a67, d: darkOf(fill) } : { fill, w: 0xffffff, d: lightOf(darkOf(fill)) };
}
