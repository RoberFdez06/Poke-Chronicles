// Logotipo de Poké Chronicles, pintado píxel a píxel: letras gordas de oro con bisel, brillo, canto y sombra, en arco.
// Sin Phaser: se prueba con node --test.
import { Board, type Painted, veil } from './board.ts';
import { mixColor } from './tint.ts';

/** Letras en cuadrícula; luego se agrandan por tres suavizando las esquinas (Scale3x). */
export const GLYPHS: Record<string, readonly string[]> = {
  P: ['#######.', '########', '###..###', '###..###', '########', '#######.', '###.....', '###.....', '###.....'],
  O: ['.######.', '########', '###..###', '###..###', '###..###', '###..###', '###..###', '########', '.######.'],
  K: ['###..###', '###..###', '###.###.', '######..', '#####...', '######..', '###.###.', '###..###', '###..###'],
  E: ['#######', '#######', '###....', '######.', '######.', '###....', '###....', '#######', '#######'],
  C: ['.######.', '########', '###..###', '###.....', '###.....', '###.....', '###..###', '########', '.######.'],
  H: ['###..###', '###..###', '###..###', '########', '########', '########', '###..###', '###..###', '###..###'],
  R: ['#######.', '########', '###..###', '###..###', '#######.', '######..', '###.###.', '###..###', '###..###'],
  N: ['###...###', '####..###', '#####.###', '#########', '#########', '###.#####', '###..####', '###...###', '###...###'],
  I: ['###', '###', '###', '###', '###', '###', '###', '###', '###'],
  L: ['###....', '###....', '###....', '###....', '###....', '###....', '###....', '#######', '#######'],
  V: ['###..###', '###..###', '###..###', '###..###', '########', '.######.', '.######.', '..####..', '...##...'],
  S: ['.######.', '########', '###..###', '####....', '.######.', '....####', '###..###', '########', '.######.'],
};
const WORD = 'POKE CHRONICLES';
/** Separación entre letras y hueco entre palabras, en píxeles. */
const GAP = 2;
const SPACE = 13;
/** Lo que baja cada extremo del arco. */
const ARC = 7;
/** Contorno, canto y sitio para la tilde. */
const EDGE = 2;
const DEPTH = 4;
const TOP = 14;

/** Agranda por tres un dibujo de dos colores suavizando las diagonales. */
export function scale3(src: readonly string[]): boolean[][] {
  const at = (x: number, y: number) => src[y]?.[x] === '#';
  return Array.from({ length: src.length * 3 }, (_, Y) => Array.from({ length: src[0].length * 3 }, (_, X) => {
    const [x, y, i, j] = [Math.floor(X / 3), Math.floor(Y / 3), X % 3, Y % 3];
    const e = at(x, y);
    const [b, d, f, h] = [at(x, y - 1), at(x - 1, y), at(x + 1, y), at(x, y + 1)];
    if (b === h || d === f || i === 1 || j === 1) return e;
    const [v, w] = [j === 0 ? b : h, i === 0 ? d : f];
    return v === w ? v : e;
  }));
}

/** Tonos de arriba abajo: crema, oro y naranja. */
const GOLD: readonly number[] = [0xfffbd8, 0xfff0a0, 0xffe05c, 0xffcc38, 0xfcb028, 0xf48c20];
const NAVY = 0x1a2150;

interface Shape { w: number; h: number; is: (x: number, y: number) => boolean; row: Int8Array; stars: readonly (readonly [number, number])[] }
let shape: Shape | null = null;
/** Silueta de las letras, colocadas en arco (se calcula una vez). */
function letters(): Shape {
  if (shape) return shape;
  const spots: { x: number; w: number; bits: boolean[][] }[] = [];
  let at = EDGE + 1;
  for (const ch of WORD) {
    if (ch === ' ') {
      at += SPACE - GAP;
      continue;
    }
    const bits = scale3(GLYPHS[ch]);
    spots.push({ x: at, w: bits[0].length, bits });
    at += bits[0].length + GAP;
  }
  const w = at - GAP + EDGE + 1;
  const h = TOP + 27 + ARC + EDGE + DEPTH + 3;
  const on = new Uint8Array(w * h);
  /** Altura de cada píxel dentro de su letra (para el degradado). */
  const row = new Int8Array(w * h);
  const put = (x: number, y: number, j: number) => {
    on[y * w + x] = 1;
    row[y * w + x] = j;
  };
  const topOf = (s: { x: number; w: number }) => TOP + Math.round(ARC * (((s.x + s.w / 2) / w) * 2 - 1) ** 2);
  for (const s of spots) s.bits.forEach((line, j) => line.forEach((v, i) => v && put(s.x + i, topOf(s) + j, j)));
  // Tilde de la É: la cuarta letra
  const e = spots[3];
  ['.....#####', '....######', '...######.', '..######..', '.#####....', '.####.....'].forEach((line, j) => [...line].forEach((c, i) => c === '#' && put(e.x + 6 + i, topOf(e) - 10 + j, j)));
  const stars = ([[0, 3, 4], [5, 4, 4], [12, 3, 5]] as const).map(([i, dx, dy]) => [spots[i].x + dx, topOf(spots[i]) + dy] as const);
  shape = { w, h, row, stars, is: (x, y) => x >= 0 && y >= 0 && x < w && y < h && on[y * w + x] === 1 };
  return shape;
}

export function logoPixels(): Painted {
  const { w, h, is, row, stars } = letters();
  const b = new Board(w, h, true);
  // Contorno, canto azul y sombra tendida: todo sale de la silueta
  const near = (x: number, y: number) => {
    for (let j = -EDGE; j <= EDGE; j++) for (let i = -EDGE; i <= EDGE; i++) if (i * i + j * j <= EDGE * EDGE + 1 && is(x + i, y + j)) return true;
    return false;
  };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (near(x, y)) continue;
    let k = 1;
    while (k <= DEPTH + 2 && !near(x, y - k)) k++;
    if (k <= DEPTH) b.set(x, y, k === DEPTH || !near(x - 1, y - k) ? 0x0e1230 : k === 1 ? 0x4460c0 : 0x2c3f94);
    else if (k <= DEPTH + 2) b.set(x, y, 0x080c20, 0.4);
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!is(x, y)) {
      if (near(x, y)) b.set(x, y, NAVY);
      continue;
    }
    const j = row[y * w + x];
    // Degradado con un corte de brillo a media altura, como el metal pulido
    const v = j < 12 ? 1.1 + j / 9 : 1.6 + (j - 12) / 4.2;
    let c = GOLD[b.step(v, x, y, 5, 0.7)];
    const [up, left, down, right] = [!is(x, y - 1), !is(x - 1, y), !is(x, y + 1), !is(x + 1, y)];
    if (up || left) c = up ? 0xffffff : 0xfff6c0;
    else if (down || right) c = down ? 0xc85c18 : 0xe07c1c;
    else if (!is(x, y - 2) || !is(x - 2, y)) c = GOLD[1];
    else if (!is(x, y + 2) || !is(x + 2, y)) c = mixColor(c, 0xe07c1c, 0.45);
    b.set(x, y, c);
  }
  // Un par de reflejos en estrella
  for (const [x, y] of stars) b.stamp(x - 3, y - 3, ['...W...', '...W...', '..WWW..', 'WWWWWWW', '..WWW..', '...W...', '...W...'], { W: 0xffffff });
  return { w, h, px: b.px };
}

/** Pasos del reflejo que cruza las letras. */
export const SHINE_STEPS = 14;
/** Reflejo en diagonal, solo por encima de las letras. `step`: de 0 a SHINE_STEPS - 1. */
export function shinePixels(step: number): Painted {
  const { w, h, is } = letters();
  const b = new Board(w, h, true);
  const at = ((w + h * 0.7) * step) / (SHINE_STEPS - 1);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const d = x + y * 0.8 - at;
    if (is(x, y) && ((d > 0 && d < 15) || (d > 19 && d < 23))) b.set(x, y, veil(0xffffff, d > 3 && d < 12 ? 0.8 : 0.45));
  }
  return { w, h, px: b.px };
}
