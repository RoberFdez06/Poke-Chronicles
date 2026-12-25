// Suelos blandos de los biomas (hierba, ciénaga, nieve y arena), pintados píxel a píxel en una baldosa de 256 × 256 que
// casa por los cuatro lados. Tonos muy juntos a propósito: el suelo no puede competir con los enemigos ni los disparos.
// Sin Phaser: se prueba con node --test.
import { Board, clamp } from './board.ts';
import { mixColor } from './tint.ts';

export const FLOOR_ART = 256;
export const PAINTED_FLOORS = ['bosque', 'pantano', 'nieve', 'mar'] as const;
export type PaintedFloor = (typeof PAINTED_FLOORS)[number];
export const isPaintedFloor = (id: string): id is PaintedFloor => (PAINTED_FLOORS as readonly string[]).includes(id);

const S = FLOOR_ART;
const TAU = Math.PI * 2;

/** Matas de hierba de tres tamaños: d = brizna, l = punta con luz. */
const TUFTS: readonly (readonly string[])[] = [
  ['...l....', '.l.d..l.', '.d.dl.d.', 'ld.dd.dl', '.dddddd.', '..dddd..'],
  ['..l...', 'l.d.l.', 'd.d.d.', '.ddd..'],
  ['.l..', '.d.l', 'dd.d', '.dd.'],
];
/** Flecos de las manchas de hierba: cada par de columnas asoma unos píxeles más o menos, como briznas. */
const fringe = (b: Board, x: number, seed: number) => Math.floor(b.speck(x >> 1, 0, seed) * 5) + (b.wrap(x) & 1);

/** Hierba: claros y sombras de contorno irregular, matas de briznas (más donde hay sombra), tréboles y margaritas. */
function grass(b: Board, base: number) {
  const n = b.noise(11, 5);
  const m = b.noise(12, 12);
  const k = b.noise(13, 27);
  const cool = mixColor(base, 0x2f7a5a, 0.3);
  const warm = mixColor(base, 0xf6ffb0, 0.4);
  const tones = [mixColor(base, cool, 0.62), mixColor(base, cool, 0.32), base, mixColor(base, warm, 0.3), mixColor(base, warm, 0.58)];
  const lie = (x: number, y: number) => n(x, y) * 0.52 + m(x, y) * 0.33 + k(x, y) * 0.15;
  const tone = (x: number, y: number) => {
    const v = lie(x, y + fringe(b, x, Math.floor(b.wrap(y) / 24)));
    return v < 0.32 ? 0 : v < 0.41 ? 1 : v < 0.62 ? 2 : v < 0.7 ? 3 : 4;
  };
  b.each((x, y) => tones[tone(x, y)]);
  const blade = mixColor(base, 0x2a7046, 0.52);
  const tip = mixColor(base, 0xfaffc0, 0.55);
  for (const o of b.scatter(11, 13, 22, 21)) {
    const t = tone(o.x, o.y);
    if (o.v > (t < 2 ? 0.95 : 0.6)) continue;
    b.stamp(o.x, o.y, TUFTS[o.w < (t < 2 ? 0.45 : 0.14) ? 0 : o.w < 0.6 ? 1 : 2], { d: blade, l: tip });
  }
  // Briznas sueltas
  for (const o of b.scatter(14, 16, 18, 22)) if (o.v < 0.7) b.rect(o.x, o.y, 1, 2, mixColor(base, blade, 0.6));
  // Tréboles en corro y alguna margarita
  for (const o of b.scatter(4, 5, 46, 23)) {
    if (o.v < 0.45) for (const [dx, dy] of [[0, 0], [5, 2], [2, 5]]) b.stamp(o.x + dx, o.y + dy, ['.c.', 'cLc', '.c.'], { c: mixColor(base, 0x2a7046, 0.36), L: tip });
    else if (o.v > 0.72) b.stamp(o.x, o.y, ['.w.', 'wyw', '.w.'], { w: 0xfbfdf0, y: 0xf4c84a });
  }
}

/** Ciénaga: hierba apagada con barro húmedo, musgo y juncos cortos. */
function bog(b: Board, base: number) {
  const n = b.noise(31, 4);
  const m = b.noise(32, 11);
  const k = b.noise(33, 26);
  const lie = (x: number, y: number) => n(x, y) * 0.5 + m(x, y) * 0.34 + k(x, y) * 0.16;
  // El barro, muy suave: los charcos de verdad (los que frenan) son otra cosa y se tienen que distinguir
  const mud = mixColor(base, 0x5a4a34, 0.26);
  const tones = [mud, mixColor(base, 0x5a4a34, 0.14), mixColor(base, 0x4a6a3a, 0.2), base, mixColor(base, 0xe4f0a0, 0.24)];
  b.each((x, y) => {
    const v = lie(x, y + fringe(b, x, 40 + Math.floor(b.wrap(y) / 24)));
    return tones[v < 0.3 ? 0 : v < 0.36 ? 1 : v < 0.45 ? 2 : v < 0.67 ? 3 : 4];
  });
  const blade = mixColor(base, 0x2e5030, 0.6);
  const tip = mixColor(base, 0xf0ffb0, 0.4);
  for (const o of b.scatter(11, 12, 24, 34)) {
    const v = lie(o.x, o.y);
    if (v < 0.31) {
      // Brillo del agua en el barro
      if (o.v < 0.5) b.rect(o.x, o.y, 3 + Math.floor(o.w * 4), 1, mixColor(mud, 0xffffff, 0.3));
    } else if (o.v < 0.72) b.stamp(o.x, o.y, TUFTS[o.w < 0.22 ? 0 : o.w < 0.65 ? 1 : 2], { d: blade, l: tip });
  }
  for (const o of b.scatter(12, 14, 20, 35)) if (o.v < 0.5) b.rect(o.x, o.y, 2, 1, mixColor(base, 0x4a6a3a, 0.42));
}

/** Nieve o arena: relieve suave, con la luz arriba a la izquierda sacada de la pendiente. */
function dunes(b: Board, tones: readonly number[], seed: number, nx: number, ny: number, power: number) {
  const n = b.noise(seed, nx, ny);
  const m = b.noise(seed + 1, nx * 2 + 1, ny * 2 + 1);
  const h = (x: number, y: number) => n(x, y) * 0.7 + m(x, y) * 0.3;
  const mid = (tones.length - 1) / 2;
  b.each((x, y) => tones[b.step(mid + 0.5 + (h(x, y) - h(x - 4, y - 6)) * power, x, y, tones.length - 1, 0.26)]);
}

function snow(b: Board, base: number) {
  const blue = mixColor(base, 0x8ab4dc, 0.34);
  dunes(b, [blue, mixColor(base, blue, 0.6), mixColor(base, blue, 0.24), base, mixColor(base, 0xffffff, 0.7)], 51, 4, 6, 9);
  // Crestas que deja el viento y escarcha que brilla
  for (const o of b.scatter(6, 9, 26, 53)) {
    if (o.v > 0.45) continue;
    const w = 8 + Math.floor(o.w * 14);
    b.rect(o.x, o.y, w, 1, 0xffffff);
    b.rect(o.x + 2, o.y + 1, w - 1, 1, mixColor(base, blue, 0.75));
  }
  for (const o of b.scatter(9, 10, 26, 54)) {
    if (o.v < 0.14) b.stamp(o.x, o.y, ['.w.', 'wWw', '.w.'], { w: mixColor(base, 0x9ad0ff, 0.5), W: 0xffffff });
    else if (o.v < 0.6) b.set(o.x, o.y, o.w < 0.5 ? 0xffffff : mixColor(base, 0x8ab4dc, 0.5));
  }
}

function sand(b: Board, base: number) {
  const dark = mixColor(base, 0xa8743c, 0.3);
  const lit = mixColor(base, 0xfffbe4, 0.62);
  dunes(b, [mixColor(base, dark, 0.5), mixColor(base, dark, 0.22), base, mixColor(base, lit, 0.42)], 61, 3, 5, 7);
  // Ondas que dejó la marea, cortadas a trozos
  const gap = b.noise(63, 9, 12);
  for (let k = 0; k < 20; k++) {
    const y0 = (k + 0.5) * (S / 20);
    for (let x = 0; x < S; x++) {
      const g = gap(x, y0);
      if (g < 0.5) continue;
      const y = Math.round(y0 + Math.sin((x / S) * TAU * 5 + k * 0.5) * 2 + Math.sin((x / S) * TAU * 2 - k * 0.42) * 2.8);
      b.set(x, y, mixColor(base, dark, clamp((g - 0.5) * 6, 0.3, 0.9)));
      if (g > 0.56) b.set(x, y - 1, lit);
    }
  }
  for (const o of b.scatter(16, 18, 16, 64)) if (o.v < 0.8) b.set(o.x, o.y, o.w < 0.55 ? mixColor(base, dark, 0.8) : lit);
  // Trocitos de concha
  for (const o of b.scatter(3, 4, 60, 65)) b.stamp(o.x, o.y, o.v < 0.5 ? ['pw', 'wp'] : ['.w', 'wp'], { p: 0xf0b0a0, w: 0xfff6ec });
}

/** Baldosa del suelo, en 0xRRGGBB, de izquierda a derecha y de arriba abajo. `base`: color del suelo del bioma. */
export function floorPixels(id: PaintedFloor, base: number): Uint32Array {
  const b = new Board(S);
  ({ bosque: grass, pantano: bog, nieve: snow, mar: sand })[id](b, base);
  return b.px;
}
