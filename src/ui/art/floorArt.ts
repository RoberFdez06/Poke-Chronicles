// Suelos de los nueve biomas (hierba, ciénaga, nieve, arena, tierra con lajas, basalto, mármol, adoquines y cristal), pintados
// píxel a píxel en una baldosa de 256 × 256 que casa por los cuatro lados. Tonos muy juntos a propósito: el suelo no puede competir con los enemigos ni los disparos.
// Sin Phaser: se prueba con node --test.
import { Board, clamp } from './board.ts';
import { mixColor } from './tint.ts';

export const FLOOR_ART = 256;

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

/** Fisura que baja quebrándose, con su labio de luz. */
function crack(b: Board, x: number, y: number, n: number, dark: number, lit: number, seed: number) {
  for (let k = 0, [px, py] = [x, y]; k < n; k++) {
    b.set(px + 1, py + 1, lit, 0.6);
    b.set(px, py, dark);
    if (k === Math.floor(n * 0.55)) for (let j = 1; j < n * 0.3; j++) b.set(px + j, py + Math.floor(j / 2), dark, 0.8);
    if (b.speck(px + k, py, seed) < 0.6) px += b.speck(k, x, seed + 1) < 0.5 ? 1 : -1;
    if (b.speck(px, py + k, seed + 2) < 0.75) py++;
  }
}

/** Cueva: tierra pisada con lajas que asoman a corros, chinas, musgo y algún fósil. */
function cavern(b: Board, base: number) {
  const n = b.noise(71, 5);
  const m = b.noise(72, 13);
  const k = b.noise(73, 29);
  const slab = b.cells(8, 8, 0.8, 74, 1.12);
  const soil = [mixColor(base, 0x6a4a34, 0.32), mixColor(base, 0x7a563a, 0.18), base, mixColor(base, 0xfff0cc, 0.2)];
  const stone = [mixColor(base, 0x4a3e44, 0.5), mixColor(base, 0x6a5c60, 0.34), mixColor(base, 0x8a7c7c, 0.24), mixColor(base, 0xd8ccc0, 0.3), mixColor(base, 0xfff4e0, 0.36)];
  const where = (x: number, y: number) => n(x, y) * 0.72 + m(x, y) * 0.28;
  b.each((x, y) => {
    const q = slab(x, y);
    // Cada laja sale entera o no sale: se mira el sitio de su centro
    const on = where(x - q.dx, y - q.dy) > 0.5;
    if (on && q.gap > 1.4) {
      const lit = q.gap < 2.8 ? (q.dx + q.dy < 0 ? 1.1 : -0.9) : 0;
      return stone[clamp(Math.round(1.7 + q.v * 1.1 + lit + (k(x, y) - 0.5) * 1.1), 0, 4)];
    }
    if (on && q.gap > 0.5) return mixColor(soil[0], 0x2a1c18, 0.24);
    return soil[b.step((m(x, y) * 0.55 + k(x, y) * 0.45) * 5 - 0.7, x, y, 3, 0.6)];
  });
  for (const o of b.scatter(13, 15, 18, 75)) {
    if (o.v < 0.24) b.stamp(o.x, o.y, ['.ll.', 'lmmd', '.dd.'], { l: stone[4], m: stone[2], d: mixColor(soil[0], 0x2a1c18, 0.3) });
    else if (o.v < 0.6) b.rect(o.x, o.y, 2, 1, o.w < 0.5 ? soil[0] : soil[3]);
  }
  for (const o of b.scatter(4, 4, 44, 76)) {
    if (o.v < 0.42) crack(b, o.x, o.y, 9 + Math.floor(o.w * 9), mixColor(soil[0], 0x2a1c18, 0.42), soil[3], o.i);
    else if (o.v < 0.6) for (const [dx, dy, r] of [[0, 0, 5], [5, 2, 3], [-3, 4, 3]]) b.oval(o.x + dx, o.y + dy, r, r * 0.6, mixColor(base, 0x5a8a5a, 0.3));
    else if (o.v > 0.86) b.stamp(o.x, o.y, ['..ddd...', '.d...d..', 'd.dd..d.', 'd.d.d.d.', 'd..d..d.', '.d...d..', '..ddd...'], { d: mixColor(soil[0], 0x3a2a24, 0.24) });
  }
}

/** Volcán: placas de basalto encajadas; por algunas juntas asoma la lava. */
function basalt(b: Board, base: number) {
  const n = b.noise(81, 4);
  const m = b.noise(82, 12);
  const k = b.noise(83, 31);
  const slab = b.cells(8, 9, 0.78, 84, 1.12);
  const t = [mixColor(base, 0x100810, 0.5), mixColor(base, 0x1c1018, 0.26), base, mixColor(base, 0xb09a94, 0.17), mixColor(base, 0xd8c0b4, 0.3)];
  const seam = mixColor(base, 0x0a0408, 0.52);
  const HOT = [0x64241c, 0x8a3420, 0xb04c28, 0xd06c38];
  b.each((x, y) => {
    const q = slab(x, y);
    const heat = n(x, y) * 0.7 + m(x, y) * 0.3;
    if (q.gap < 1.1) return heat > 0.61 ? HOT[b.step((heat - 0.61) * 26 + (q.gap < 0.6 ? 0.8 : 0), x, y, 3, 0.8)] : seam;
    // Las placas junto a una grieta viva se calientan por el canto
    if (q.gap < 3 && heat > 0.64) return mixColor(t[2], 0xc8401c, q.gap < 2 ? 0.42 : 0.2);
    const lit = q.gap < 2.2 ? (q.dx + q.dy < 0 ? 1.2 : -1) : 0;
    return t[clamp(Math.round(1.4 + q.v * 1.2 + lit + (k(x, y) - 0.5) * 1.5), 0, 4)];
  });
  for (const o of b.scatter(12, 14, 20, 85)) {
    if (o.v < 0.3) b.rect(o.x, o.y, 2, 2, t[0]);
    else if (o.v < 0.5) b.set(o.x, o.y, t[4]);
  }
  for (const o of b.scatter(4, 4, 46, 86)) if (o.v < 0.5) crack(b, o.x, o.y, 8 + Math.floor(o.w * 8), seam, t[3], o.i + 40);
}

/** Torre: losas de mármol en damero suave, con una roseta incrustada cada dos y sus grietas. */
function marble(b: Board, base: number) {
  const vein = b.noise(91, 7, 9);
  const k = b.noise(92, 25);
  const T = 32;
  const [dark, gold] = [mixColor(base, 0x3a2460, 0.27), mixColor(base, 0xc89a50, 0.4)];
  b.each((x, y) => {
    const [i, j] = [x % T, y % T];
    const [c, r] = [Math.floor(x / T), Math.floor(y / T)];
    const own = (c + r) % 2 ? mixColor(base, 0x5a4490, 0.15) : mixColor(base, 0xffffff, 0.16);
    if (i === 0 || j === 0) return dark;
    if (i === 1 || j === 1) return mixColor(own, 0xffffff, 0.34);
    if (i === T - 1 || j === T - 1) return mixColor(own, 0x3a2460, 0.2);
    const [dx, dy] = [i - T / 2, j - T / 2].map((v) => Math.abs(v)) as [number, number];
    // Filete hundido a cuatro píxeles del canto
    const inset = Math.max(dx, dy) === 11;
    const cut = dx + dy;
    if ((c + r) % 2 === 0) {
      if (cut === 9 || (cut < 9 && (dx === 0 || dy === 0) && cut > 3)) return gold;
      if (cut < 4) return mixColor(own, 0x7a4ad0, 0.36);
      if (cut < 9) return mixColor(own, 0xffffff, dx > dy ? 0.18 : 0.04);
    } else if (inset && cut < 20) return mixColor(own, 0x3a2460, 0.16);
    const v = Math.abs(vein(x, y) - 0.5);
    if (v < 0.018) return mixColor(own, 0x6a50a8, 0.2);
    return k(x, y) > 0.72 ? mixColor(own, 0xffffff, 0.12) : k(x, y) < 0.26 ? mixColor(own, 0x3a2460, 0.05) : own;
  });
  for (const o of b.scatter(4, 5, 40, 93)) {
    if (o.v < 0.5) crack(b, o.x, o.y, 9 + Math.floor(o.w * 12), dark, mixColor(base, 0xffffff, 0.4), o.i + 9);
    // Esquina desportillada
    else if (o.v > 0.78) { const [x, y] = [Math.floor(o.x / T) * T, Math.floor(o.y / T) * T]; for (let a = 0; a < 6; a++) b.rect(x + 1, y + 1 + a, 6 - a, 1, a % 2 ? dark : mixColor(base, 0x3a2460, 0.3)); }
  }
}

/** Ciudad: adoquines en espiga con una cenefa de losas grandes que los cuadra. */
function plaza(b: Board, base: number) {
  const m = b.noise(101, 9);
  const k = b.noise(102, 30);
  const P = 128;
  const warm = mixColor(base, 0xc8a890, 0.3);
  const cool = mixColor(base, 0x8494b4, 0.3);
  const joint = mixColor(base, 0x3a4256, 0.25);
  b.each((x, y) => {
    const [i, j] = [x % P, y % P];
    const grain = (k(x, y) - 0.5) * 0.12;
    const tint = (c: number, v: number) => (v > 0 ? mixColor(c, 0xffffff, v) : mixColor(c, 0x3a4256, -v));
    // Cenefa: losas de 32 × 16 a lo largo
    const band = i < 16 ? 'v' : j < 16 ? 'h' : '';
    if (band) {
      const [u, w] = band === 'v' ? [j, i] : [i, j];
      const e = u % 32;
      if (i < 16 && j < 16) {
        // Cruce: rombo de otro color
        const d = Math.abs(i - 7.5) + Math.abs(j - 7.5);
        return i === 0 || j === 0 || i === 15 || j === 15 ? joint : d < 6 ? tint(warm, d > 4.6 ? -0.18 : 0.12) : tint(cool, grain + 0.06);
      }
      if (e === 0 || w === 0 || w === 15) return joint;
      return tint(cool, 0.12 + grain + (b.speck(Math.floor(x / 32), Math.floor(y / 32) * 3 + (band === 'v' ? 1 : 0), 7) - 0.5) * 0.12 + (e === 1 || w === 1 ? 0.16 : e === 31 || w === 14 ? -0.1 : 0));
    }
    // Espiga: ladrillos de 16 × 8 que se cruzan
    const [a, q] = [i - 16, j - 16];
    const s = ((Math.floor(a / 8) - Math.floor(q / 8)) % 4 + 4) % 4;
    const [cx, cy] = [Math.floor(a / 8), Math.floor(q / 8)];
    const flat = s < 2;
    const [bx, by] = flat ? [a - (cx - s) * 8, q - cy * 8] : [a - cx * 8, q - (cy - (3 - s)) * 8];
    const [w, h] = flat ? [16, 8] : [8, 16];
    if (bx === 0 || by === 0) return joint;
    const id = flat ? b.speck(cx - s, cy, 11) : b.speck(cx, cy - (3 - s), 12);
    const c = id < 0.2 ? warm : id > 0.8 ? cool : base;
    return tint(c, 0.04 + grain + (id - 0.5) * 0.16 + (bx === 1 || by === 1 ? 0.18 : bx === w - 1 || by === h - 1 ? -0.1 : 0) + (m(x, y) - 0.5) * 0.12);
  });
  for (const o of b.scatter(8, 9, 24, 103)) {
    if (o.v < 0.2) b.stamp(o.x, o.y, ['.h.', 'hgh', '.g.'], { g: 0x6a9a5a, h: 0x9cc87a });
    else if (o.v < 0.34) b.rect(o.x, o.y, 2, 1, joint);
  }
}

/** Cumbre: losas de cristal lechoso, con vetas de luz y jirones de nube a ras de suelo. */
function summit(b: Board, base: number) {
  const n = b.noise(111, 4, 5);
  const m = b.noise(112, 11);
  const k = b.noise(113, 28);
  const slab = b.cells(7, 7, 0.76, 114, 1.12);
  const t = [mixColor(base, 0x5a3c9c, 0.3), mixColor(base, 0x7a5cc0, 0.16), base, mixColor(base, 0xffffff, 0.24), mixColor(base, 0xffffff, 0.52)];
  const seam = mixColor(base, 0x4a3484, 0.3);
  b.each((x, y) => {
    const q = slab(x, y);
    const fog = n(x, y) * 0.66 + m(x, y) * 0.34;
    if (fog > 0.63) return t[clamp(3 + b.step((fog - 0.63) * 22, x, y, 1, 1), 3, 4)];
    if (q.gap < 0.95) return fog > 0.58 ? mixColor(seam, 0xffffff, 0.4) : seam;
    // Reflejo en diagonal de cada losa
    const gleam = Math.abs(((q.dx + q.dy * 0.7 + q.v * 40) % 22) - 11) < 1.1 && q.gap > 4 ? 0.9 : 0;
    const lit = q.gap < 2.1 ? (q.dx + q.dy < 0 ? 1.4 : -0.8) : gleam;
    return t[clamp(Math.round(1.5 + q.v * 1.1 + lit + (k(x, y) - 0.5) * 0.9), 0, 4)];
  });
  for (const o of b.scatter(7, 8, 30, 115)) {
    if (o.v < 0.2) b.stamp(o.x, o.y, ['..w..', '..w..', 'wwWww', '..w..', '..w..'], { w: mixColor(base, 0xffffff, 0.6), W: 0xffffff });
    else if (o.v < 0.5) b.set(o.x, o.y, o.w < 0.5 ? 0xffffff : mixColor(base, 0x86d0ff, 0.6));
  }
}

const PAINT: Readonly<Record<string, (b: Board, base: number) => void>> = {
  bosque: grass, pantano: bog, nieve: snow, mar: sand, cueva: cavern, volcan: basalt, torre: marble, ciudad: plaza, cumbre: summit,
};
/** Biomas con suelo propio. */
export const FLOORS = Object.keys(PAINT);

/** Baldosa del suelo, en 0xRRGGBB, de izquierda a derecha y de arriba abajo. `base`: color del suelo del bioma. */
export function floorPixels(id: string, base: number): Uint32Array {
  const b = new Board(S);
  (PAINT[id] ?? grass)(b, base);
  return b.px;
}
