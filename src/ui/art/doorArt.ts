// Puertas de las salas, pintadas píxel a píxel: dos pilares y un dintel de lo que hay en cada bioma (troncos, postes de
// mina, basalto, coral, hielo, columnas…), el umbral con su luz, las dos hojas con su media Poké Ball y la grieta de las paredes que esconden una sala. Un píxel del dibujo son 1,25 del mundo, como en las baldosas.
// Sin Phaser: se prueba con node --test.
import { Board, clamp, type Painted, veil } from './board.ts';
import { boulder, crown, FOREST, FOREST_WARM, MARSH } from './outsideArt.ts';
import { mixColor } from './tint.ts';

export type DoorKind = 'normal' | 'boss' | 'item' | 'center' | 'shop' | 'challenge' | 'secret' | 'foe';
export type Side = 'up' | 'down' | 'left' | 'right';

/** Hueco de la puerta: a lo largo de la pared y a lo hondo. */
const LONG = 96;
const DEEP = 32;
/** Lo que salen al suelo los cascotes de una pared rota. */
const CRACK_OUT = 10;
/** Aire alrededor de las hojas (los pinchos de la del jefe salen por ahí). */
export const LEAF_PAD = 6;

const K = 0x10141f;
const STEEL = [0x232b40, 0x3c4862, 0x5d6c8a, 0x8494b0, 0xb0c0d4, 0xe4eef8] as const;
const IRON = [0x220c16, 0x4c1420, 0x7c2029, 0xa8363a, 0xd4604f, 0xffb08a] as const;
const BARK = [0x2a1812, 0x4a2e1e, 0x6a452c, 0x8a5e3a, 0xac7c4c, 0xd2a46c] as const;
const MIRE = [0x1c160e, 0x362a1a, 0x4e4028, 0x6a5838, 0x88744c, 0xb09c6c] as const;
const BASALT = [0x140c14, 0x2a1e28, 0x40303a, 0x58444c, 0x766064, 0xa08884] as const;
const REEF = [0x1c3450, 0x345878, 0x50789a, 0x7098b4, 0x9cbcd0, 0xd4e8f0] as const;
const PEARL = [0x8a6a78, 0xb890a0, 0xe0bcc4, 0xf4dce0, 0xffffff] as const;
const FROST = [0x3a6ca0, 0x5c94c4, 0x84bce0, 0xb0dcf4, 0xdcf4ff, 0xffffff] as const;
const MARBLE = [0x5a4888, 0x8474b4, 0xb0a0d8, 0xd4c8f0, 0xf0eaff, 0xffffff] as const;
const DUSKY = [0x221840, 0x40306c, 0x5e4a94, 0x7e68b4, 0xa48ed4, 0xd0c0f0] as const;
const GILT = [0x5a3a18, 0x9a6c2c, 0xd8a848, 0xffe48a] as const;
const GILT6 = [0x5a3a18, 0x8a5e24, 0xb8842f, 0xd8a848, 0xffd870, 0xfff4c0] as const;
/** De qué son las puertas de cada bioma (si no, de acero). */
const LEAF: Readonly<Record<string, readonly number[]>> = { bosque: BARK, pantano: MIRE, cueva: BARK, volcan: BASALT, mar: REEF, nieve: FROST, cumbre: MARBLE, torre: DUSKY };
const WOODEN: ReadonlySet<string> = new Set(['bosque', 'pantano', 'cueva']);
/** Lo que el umbral alumbra ya dentro de la sala. */
const SILL = 14;

/** Color de la luz según a dónde lleva la puerta. */
export const DOOR_LIGHT: Record<DoorKind, number> = { normal: 0x8fb4ff, boss: 0xff4a3a, item: 0xffc83a, center: 0xff86b4, shop: 0x4ad87a, challenge: 0xe4ecf8, secret: 0xb47aff, foe: 0xff7a4a };

/** Dibujo de cada sala en el umbral, para no depender solo del color. */
const SIGN: Partial<Record<DoorKind, readonly string[]>> = {
  boss: ['.www...www.', 'wwwwwwwwwww', 'wwwwwwwwwww', 'w..wwwww..w', 'w...www...w', 'w...www...w', 'wwwww.wwwww', '.wwww.wwww.', '..wwwwwww..', '..w.w.w.w..', '..w.w.w.w..'],
  item: ['.....w.....', '.....w.....', '....www....', '....www....', 'wwwwwwwwwww', '.wwwwwwwww.', '..wwwwwww..', '..wwwwwww..', '.wwww.wwww.', '.www...www.', '.w.......w.'],
  center: ['....www....', '....www....', '....www....', '....www....', 'wwwwwwwwwww', 'wwwwwwwwwww', 'wwwwwwwwwww', '....www....', '....www....', '....www....', '....www....'],
  shop: ['...wwwww...', '..w.....w..', '..w.....w..', '.wwwwwwwww.', '.wwwwwwwww.', '.wwww.wwww.', '.www.w.www.', '.wwww.wwww.', '.www.w.www.', '.wwwwwwwww.', '..wwwwwww..'],
  challenge: ['ww.......ww', 'www.....www', '.www...www.', '..www.www..', '...wwwww...', '....www....', '...wwwww...', 'w.www.www.w', '.www...www.', '.ww.....ww.', 'w..w...w..w'],
  secret: ['..wwwwwww..', '.www...www.', '.ww.....ww.', '........ww.', '.......www.', '.....www...', '....www....', '....ww.....', '...........', '....ww.....', '....ww.....'],
};

/** Poké Ball con volumen: luz arriba a la izquierda, banda y botón. */
function ball(b: Board, cx: number, cy: number, r: number, top: readonly number[], low: readonly number[], core: number) {
  for (let y = Math.floor(-r); y <= r; y++) for (let x = Math.floor(-r); x <= r; x++) {
    const [nx, ny] = [(x + 0.5) / r, (y + 0.5) / r];
    const d = Math.hypot(nx, ny);
    if (d > 1) continue;
    const [px, py] = [Math.floor(cx) + x, Math.floor(cy) + y];
    const hub = Math.hypot(x + 0.5, y + 0.5);
    if (d > 1 - 1.3 / r) b.set(px, py, K);
    else if (hub < 5.2) b.set(px, py, hub < 1.9 ? core : hub < 3.8 ? (x + y < 0 ? 0xffffff : 0xc4cede) : K);
    else if (Math.abs(y + 0.5) < 1.6) b.set(px, py, K);
    else {
      const t = y < 0 ? top : low;
      const lit = -nx * 0.55 - ny * 0.75 + Math.sqrt(Math.max(0, 1 - d * d)) * 0.55;
      b.set(px, py, t[clamp(Math.round((lit + 0.55) * 2.1), 0, t.length - 1)]);
    }
  }
  // Brillo
  b.rect(cx - r * 0.55, cy - r * 0.62, 3, 1, 0xffffff);
  b.rect(cx - r * 0.66, cy - r * 0.52, 2, 2, 0xffffff);
}

const RED = [0x7c1626, 0xb42434, 0xe23c40, 0xff6a5a, 0xffa48c] as const;
const WHITE = [0x8e9ab4, 0xbcc6d8, 0xe2e8f2, 0xffffff] as const;
const DUSK = [0x14101c, 0x2a1c2c, 0x47283a, 0x70384a, 0xa4525a] as const;
const BONE = [0x5a4048, 0x86606a, 0xb88e8e, 0xe8ccc0] as const;

/** Puerta cerrada entera. En la textura, la primera mitad es la hoja de la izquierda (o la de arriba) y la segunda, la otra. */
export function leafPixels(kind: DoorKind, across: boolean, biome = '', long: number = LONG): Painted {
  const [w, h] = across ? [long, DEEP + LEAF_PAD * 2] : [DEEP + LEAF_PAD * 2, long];
  const b = new Board(w, h);
  const boss = kind === 'boss';
  const wood = !boss && WOODEN.has(biome);
  const t = boss ? IRON : LEAF[biome] ?? STEEL;
  const light = DOOR_LIGHT[kind];
  // (u, v): u a lo largo del hueco, v a lo hondo
  const put = (u: number, v: number, c: number, lu = 1, lv = 1) => (across ? b.rect(u, v + LEAF_PAD, lu, lv, c) : b.rect(v + LEAF_PAD, u, lv, lu, c));
  if (boss) for (let u = 3; u < long - 6; u += 9) {
    // Pinchos hacia fuera, por las dos caras
    for (let k = 0; k < 5; k++) for (const [v, s] of [[-1 - k, 1], [DEEP + k, -1]] as const) {
      put(u + k * 0.5, v, K, 7 - k);
      if (k < 4) put(u + 1 + k * 0.5, v, s > 0 ? STEEL[4] : STEEL[2], Math.max(1, 5 - k));
      if (k < 3) put(u + 1 + k * 0.5, v, STEEL[5], 1);
    }
  }
  for (let v = 0; v < DEEP; v++) for (let u = 0; u < long; u++) {
    const [x, y] = across ? [u, v] : [v, u];
    const rim = v === 0 || v === DEEP - 1 || u === 0 || u === long - 1;
    // Luz desde arriba a la izquierda: canto claro arriba y a la izquierda, oscuro abajo y a la derecha
    const bevel = v === 1 || u === 1 ? t[5] : v === DEEP - 2 || u === long - 2 ? t[1] : undefined;
    const seam = u % 16;
    let n = across ? 3.7 - (v / DEEP) * 1.5 : 3.5 - (v / DEEP) * 1.1;
    if (seam === 0) n = 1;
    else if (seam === 1) n += 0.9;
    if (u === long / 2 - 1 || u === long / 2) n = 0.4;
    // Veta de la madera, o rayas sueltas en la chapa
    const s = wood ? b.speck(across ? x : x >> 3, across ? y >> 3 : y, 11) : b.speck(x, y >> 1, 11);
    if (s > (wood ? 0.72 : 0.965)) n -= 0.9;
    else if (wood && s < 0.14) n += 0.7;
    put(u, v, rim ? K : bevel ?? t[b.step(n, x, y, 4, 0.5)]);
  }
  // Tiras de luz a los dos lados, hundidas en la chapa
  if (long === LONG) for (const v of [6, DEEP - 9]) for (const [u0, len] of [[7, 24], [LONG - 31, 24]] as const) {
    put(u0 - 1, v - 1, t[1], len + 2, 4);
    put(u0, v, mixColor(light, K, 0.45), len, 2);
    put(u0 + 1, v, light, len - 2, 1);
    for (let u = u0 + 2; u < u0 + len - 3; u += 6) put(u, v, mixColor(light, 0xffffff, 0.75), 3, 1);
  }
  // Remaches
  for (const u of long === LONG ? [3, 34, LONG - 36, LONG - 5] : [3, long - 5]) for (const v of [3, DEEP - 5]) {
    put(u, v, t[0], 2, 2);
    put(u, v, t[5]);
  }
  const [cx, cy] = [w / 2, h / 2];
  b.oval(cx, cy, 16, 15.4, t[0]);
  b.oval(cx, cy, 15, 14.4, t[2]);
  ball(b, cx, cy, 13.4, boss ? DUSK : RED, boss ? BONE : WHITE, light);
  if (boss) {
    // Ojos encendidos en la mitad de arriba
    for (const [dx, m] of [[-7, 1], [3, -1]] as const) {
      b.rect(cx + dx, cy - 7, 4, 2, 0xffd84a);
      b.rect(cx + dx + (m > 0 ? 0 : 3), cy - 8, 1, 1, 0xff4a3a);
      b.rect(cx + dx + (m > 0 ? 3 : 0), cy - 5, 1, 1, 0xff4a3a);
    }
  }
  return { w, h, px: b.px };
}

/** Paso y umbral de la puerta, debajo de sus pilares: se oscurece hacia fuera y lleva el dibujo de adónde va. `side`: pared en la que está. */
export function sillPixels(kind: DoorKind, side: Side, biome = '', long: number = LONG): Painted {
  const across = side === 'up' || side === 'down';
  const [L, D] = [long, DEEP + SILL];
  const [w, h] = across ? [L, D] : [D, L];
  const b = new Board(w, h, true);
  const t = kind === 'boss' ? IRON : LEAF[biome] ?? STEEL;
  const light = DOOR_LIGHT[kind];
  // v = 0 en la cara de fuera; la sala empieza en DEEP
  const flip = side === 'down' || side === 'right';
  const put = (u: number, v: number, c: number, lu = 1, lv = 1, a = 1) => {
    const vv = flip ? D - v - lv : v;
    if (across) b.rect(u, vv, lu, lv, c, a);
    else b.rect(vv, u, lv, lu, c, a);
  };
  for (let v = 0; v < DEEP; v++) for (let u = 0; u < L; u++) {
    // Túnel: negro al fondo y a los lados, con la luz de la puerta en el suelo
    const edge = Math.min(u, L - 1 - u);
    const k = b.step((1 - v / DEEP) * 6.4 + Math.max(0, 1 - edge / 9) * 2.2, u, v, 7, 1.1);
    if (k) put(u, v, veil(0x070b18, k * 0.13));
  }
  // Losas del umbral, del material de la puerta, con sus luces
  for (let u = 0; u < L; u++) for (let v = DEEP - 6; v < DEEP; v++) {
    const i = (u + 2) % 16;
    const rim = v === DEEP - 6 || v === DEEP - 1 || i === 0;
    put(u, v, rim ? K : t[clamp(Math.round((v === DEEP - 5 || i === 1 ? 4 : 2.6) + (b.speck(u, v, 4) - 0.5) * 1.2), 1, 5)]);
  }
  for (let u = 8; u < L - 8; u += 16) {
    put(u - 2, DEEP - 4, mixColor(light, K, 0.4), 5, 2);
    put(u - 1, DEEP - 4, mixColor(light, 0xffffff, 0.45), 3, 1);
  }
  // Un paso de felpudo o de arena removida ya dentro de la sala
  for (let v = DEEP; v < D; v++) for (let u = 0; u < L; u++) {
    const e = Math.min(u, L - 1 - u) / 12;
    const k = b.step(Math.min(1, e) * (1 - (v - DEEP) / SILL) * 3.4, u, v, 3, 1.2);
    if (k) put(u, v, light, 1, 1, k * 0.075);
  }
  const sign = SIGN[kind];
  if (sign && side !== 'up') {
    // En la de abajo, más adentro: el borde de fuera no llega a verse
    const [cu, cv] = [L / 2, side === 'down' ? DEEP - 11 : 12];
    const [cx, cy] = across ? [cu, flip ? D - cv : cv] : [flip ? D - cv : cv, cu];
    medal(b, cx, cy, 10, kind, t);
  }
  return { w, h, px: b.px };
}

/** Medallón con el dibujo de la sala, del metal o la madera de la puerta y encendido por dentro. */
function medal(b: Board, cx: number, cy: number, r: number, kind: DoorKind, t: readonly number[]) {
  const light = DOOR_LIGHT[kind];
  const sign = SIGN[kind];
  b.oval(cx, cy, r + 1, r + 1, K);
  b.oval(cx, cy, r, r, t[2]);
  b.oval(cx - 0.6, cy - 0.8, r - 0.6, r - 0.8, t[4]);
  b.oval(cx, cy, r - 1.8, r - 1.8, K);
  if (!sign) return ball(b, cx, cy, r - 2, RED, WHITE, light);
  b.oval(cx, cy, r - 2.6, r - 2.6, mixColor(light, 0x0c1226, 0.6));
  b.oval(cx, cy + 1.2, r - 3.4, r - 4, mixColor(light, 0x0c1226, 0.78));
  b.stamp(Math.round(cx - 5.5), Math.round(cy - 4.5), sign, { w: mixColor(light, 0x101828, 0.5) });
  b.stamp(Math.round(cx - 5.5), Math.round(cy - 5.5), sign, { w: mixColor(light, 0xffffff, 0.45) });
}

/** Pilar de una puerta: lienzo y dónde pisa. */
export const POST_BOX = { w: 34, h: 58, x: 17, foot: 50 } as const;
/** Alto del pilar, del pie a su remate. */
const TALL = 30;

/** Un pilar de pie, de `half` de medio ancho: `tex` da el tono de más (o de menos) de cada punto. */
function shaft(b: Board, half: number, top: number, t: readonly number[], tex: (k: number, y: number) => number) {
  const { x, foot } = POST_BOX;
  for (let y = foot - top; y <= foot; y++) for (let k = -half; k < half; k++) {
    const e = (k + 0.5) / half;
    if (y === foot && Math.abs(e) > 0.8) continue;
    const rim = k === -half || k === half - 1;
    b.set(x + k, y, rim ? mixColor(t[0], K, 0.5) : t[clamp(Math.round(3.7 - e * 2 - (e > 0.55 ? 0.7 : 0) + tex(k, y)), 0, 5)]);
  }
}
/** Anillo o moldura que abraza el pilar a la altura `up`. */
function collar(b: Board, half: number, up: number, tall: number, t: readonly number[]) {
  const { x, foot } = POST_BOX;
  for (let j = 0; j < tall; j++) for (let k = -half; k < half; k++) {
    const e = (k + 0.5) / half;
    const rim = k === -half || k === half - 1 || j === 0 || j === tall - 1;
    b.set(x + k, foot - up + j, rim ? K : t[clamp(Math.round(4.2 - e * 2.2 - (j > tall / 2 ? 1 : 0)), 0, t.length - 1)]);
  }
}

/** Pilar de la puerta de un bioma, de frente, con la lámpara del color de adónde lleva. */
export function postPixels(kind: DoorKind, biome: string): Painted {
  const { w, h, x, foot } = POST_BOX;
  const b = new Board(w, h, true);
  const light = DOOR_LIGHT[kind];
  const top = foot - TALL;
  const grain = (a: number, seed: number, long = 3) => (k: number, y: number) => (b.speck(k + 40, y >> long, seed) > 0.78 ? -a : b.speck(k + 40, y >> long, seed) < 0.12 ? a * 0.8 : 0);
  b.oval(x, foot, 12, 4, 0x070b18, 0.4);
  const boss = kind === 'boss';
  const id = boss ? 'jefe' : biome;
  switch (id) {
    case 'jefe':
      // Columna de hierro con pinchos y ascuas
      shaft(b, 8, TALL, IRON, (k, y) => ((foot - y) % 9 === 0 ? -2 : (foot - y) % 9 === 8 ? 1 : 0) + grain(1, 5)(k, y));
      for (const y of [foot - 20, foot - 11]) for (const s of [-1, 1]) for (let k = 0; k < 6; k++) { b.rect(x + s * (8 + k) - (s < 0 ? 1 : 0), y + Math.floor(k / 2), 1, 5 - k + (k > 4 ? 1 : 0), k ? STEEL[s < 0 ? 5 : 3] : K); }
      collar(b, 11, 6, 7, IRON);
      break;
    case 'bosque':
    case 'pantano': {
      const wet = biome === 'pantano';
      const t = wet ? MIRE : BARK;
      shaft(b, 6, TALL, t, (k, y) => (b.speck(k + 40, (y + k) >> 3, 3) > 0.7 ? -1.2 : 0) + ((y + 3) % 11 === 0 ? -0.8 : 0));
      // Raíces, enredadera y copa
      for (const [dx, n] of [[-10, 6], [5, 6]] as const) { b.rect(x + dx, foot - 3, n, 4, K); b.rect(x + dx + 1, foot - 3, n - 1, 3, t[dx < 0 ? 3 : 1]); b.rect(x + dx + 1, foot - 3, n - 2, 1, t[4]); }
      for (let k = 0; k < 22; k++) { const vx = Math.round(Math.sin(k / 3.2) * 5); b.rect(x + vx, foot - 4 - k, 2, 1, wet ? 0x46582c : 0x2a6a38); if (k % 4 === 1) b.stamp(x + vx - 2, foot - 6 - k, ['.lm', 'lmd', '.d.'], wet ? { l: 0x98a856, m: 0x6e8440, d: 0x46582c } : { l: 0x90d25a, m: 0x3f9444, d: 0x2a6a38 }); }
      crown(b, x, top - 4, 11, wet ? MARSH : FOREST, kind.length * 7 + 5);
      if (wet) { b.oval(x + 9, foot - 2, 7, 5, 0x54e0d0, 0.16); b.stamp(x + 6, foot - 5, ['.ll.', 'dmmd', '.sS.', '.sS.'], { l: 0x54e0d0, m: 0x28a0a4, d: 0x1c6a78, s: 0xd8f4e8, S: 0x8cc4bc }); } else for (const [dx, dy, c] of [[-6, -5, 0xff8ab4], [3, -8, 0xffffff], [5, 0, 0xffe066]] as const) b.stamp(x + dx - 1, top - 4 + dy - 1, ['.p.', 'pyp', '.p.'], { p: c, y: 0xffe680 });
      break;
    }
    case 'cueva':
      // Poste de mina, de madera cuadrada, con sus hierros y piedras al pie
      shaft(b, 7, TALL, BARK, (k, y) => (b.speck(k + 40, y >> 4, 6) > 0.72 ? -1.3 : 0) + (k === -2 || k === 3 ? -1.4 : 0) + (k < -2 ? 0.4 : 0));
      collar(b, 9, TALL, 5, STEEL);
      collar(b, 9, 9, 5, STEEL);
      boulder(b, x - 8, foot - 1, 6, 5, 0x6e5a44, 0x9b8366, 7, undefined, false);
      boulder(b, x + 9, foot, 5, 4, 0x6e5a44, 0x9b8366, 19, undefined, false);
      break;
    case 'volcan':
      // Columna de basalto con vetas de lava y un cuenco de fuego
      shaft(b, 8, TALL - 2, BASALT, (k, y) => (k === -3 || k === 3 ? -2 : 0) + ((y + (k < -3 ? 3 : k > 3 ? 7 : 0)) % 12 === 0 ? -2 : 0));
      for (let k = 0, vx = -2; k < 20; k++) { b.rect(x + vx, foot - 4 - k, 2, 1, k % 5 === 2 ? 0xffd860 : 0xf0602a); if (k % 3 === 2) vx += k % 2 ? 2 : -2; }
      collar(b, 11, TALL + 2, 6, BASALT);
      break;
    case 'mar':
      shaft(b, 7, TALL, REEF, (k, y) => ((foot - y) % 8 === 0 ? -1.6 : (foot - y) % 8 === 7 ? 0.8 : 0) + grain(0.8, 8, 0)(k, y));
      collar(b, 10, TALL + 1, 5, PEARL);
      collar(b, 9, 5, 6, REEF);
      b.stamp(x - 4, foot - 16, ['..lwl..', '.lPlPl.', 'lPlPlPl', 'PlPlPlP', '.pPPPp.'], { l: 0xffe4e2, w: 0xffffff, P: 0xe094a4, p: 0xb06a7c });
      for (const [dx, c] of [[-10, 0xff7a8c], [8, 0xffb84a]] as const) for (const [ex, n] of [[0, 9], [-2, 6], [3, 7]] as const) { b.rect(x + dx + ex, foot - n, 2, n + 1, mixColor(c, 0x30103a, 0.4)); b.rect(x + dx + ex, foot - n, 1, n, mixColor(c, 0xffffff, 0.25)); }
      break;
    case 'nieve':
      shaft(b, 7, TALL, FROST, (k, y) => ((k * 2 + y) % 13 === 0 ? 1.6 : 0) + ((y - k) % 17 === 0 ? -1 : 0));
      b.rect(x - 4, top + 6, 1, 18, 0xffffff);
      // Capas de nieve arriba y abajo
      for (const [cy, r] of [[top, 10], [foot, 12]] as const) { b.oval(x, cy + 1.4, r + 0.8, 5.6, 0x7c9cc4); b.oval(x, cy + 0.6, r, 5, 0xc8dcf0); b.oval(x - 0.8, cy - 0.4, r - 1.2, 3.8, 0xffffff); }
      for (const [dx, n] of [[-7, 5], [-3, 8], [2, 6], [6, 4]] as const) { b.rect(x + dx, top + 5, 2, n, 0xa8dcf8); b.rect(x + dx, top + 5, 1, n + 1, 0xffffff); }
      break;
    case 'cumbre':
    case 'torre': {
      const t = biome === 'torre' ? DUSKY : MARBLE;
      shaft(b, 6, TALL, t, (k) => (((k % 3) + 3) % 3 === 0 ? -1.1 : 0));
      collar(b, 9, TALL + 2, 4, GILT);
      collar(b, 10, TALL - 2, 4, t);
      collar(b, 8, 9, 3, GILT);
      collar(b, 10, 6, 7, t);
      break;
    }
    default:
      // Poste de acero, con sus franjas de aviso
      shaft(b, 6, TALL, STEEL, (_k, y) => ((foot - y) % 14 < 2 ? -1.6 : 0));
      for (let y = foot - 13; y < foot - 6; y++) for (let k = -5; k < 5; k++) if ((((k + y) % 6) + 6) % 6 < 3) b.set(x + k, y, k < 0 ? 0xffd860 : 0xd89a28);
      collar(b, 9, TALL + 1, 4, STEEL);
      collar(b, 9, 5, 6, STEEL);
  }
  // Remate: fuego en la del jefe y en el volcán; en las demás, un farol del color de adónde lleva
  const ly = id === 'bosque' || id === 'pantano' ? foot - 19 : id === 'jefe' || id === 'volcan' ? top - 7 : id === 'cueva' ? foot - 19 : top - 5;
  for (const [r, a] of [[13, 0.1], [9, 0.16]] as const) b.oval(x, ly, r, r, light, a);
  if (id === 'jefe' || id === 'volcan') {
    if (id === 'jefe') collar(b, 9, TALL + 2, 5, IRON);
    const c = boss ? [0xb01c1c, 0xff5a2a, 0xffd860] : [mixColor(light, 0xe0401a, 0.7), 0xff9a30, 0xfff0a0];
    for (const [r, k, dy] of [[5.4, 0, 0], [3.8, 1, 1.4], [2, 2, 2.6]] as const) { b.oval(x, ly + dy + 1, r, r * 1.1, c[k]); b.oval(x + (k ? 0 : 0.6), ly + dy - r * 0.9, r * 0.5, r * 0.8, c[k]); }
  } else {
    b.oval(x, ly, 5.4, 5.6, K);
    b.oval(x, ly, 4.4, 4.6, mixColor(light, K, 0.35));
    b.oval(x - 0.4, ly - 0.4, 3.4, 3.6, light);
    b.oval(x - 1, ly - 1.2, 1.8, 1.8, mixColor(light, 0xffffff, 0.8));
  }
  return { w, h, px: b.px };
}

/** Dintel de la puerta de arriba: lienzo, y a qué altura queda sobre el pie de los pilares. */
export const ARCH_BOX = { extra: 44, h: 46, up: 47 } as const;
/** Dintel de un bioma, de pilar a pilar, con el medallón de adónde lleva en medio. */
export function archPixels(kind: DoorKind, biome: string, long: number = LONG): Painted {
  const { h } = ARCH_BOX;
  const w = long + ARCH_BOX.extra;
  /** En un hueco estrecho, menos adornos. */
  const few = (n: number) => Math.max(2, Math.round((n * (w - 28)) / (LONG + 16)));
  const b = new Board(w, h, true);
  const boss = kind === 'boss';
  const t = boss ? IRON : { bosque: BARK, pantano: MIRE, cueva: BARK, volcan: BASALT, mar: REEF, nieve: FROST, cumbre: MARBLE, torre: DUSKY }[biome] ?? STEEL;
  const wood = !boss && WOODEN.has(biome);
  const mid = w / 2;
  const [x0, x1] = [14, w - 14];
  /** Curva del dintel: sube en medio. */
  const rise = (x: number) => Math.round(17 - (wood && biome === 'cueva' ? 0 : 5) * (1 - ((x - mid) / (mid - 14)) ** 2));
  const tall = 10;
  for (let x = x0; x < x1; x++) {
    const y0 = rise(x);
    for (let j = -1; j <= tall; j++) {
      if (j < 0 || j === tall) { b.set(x, y0 + j, K); continue; }
      const seam = !wood && (x - x0) % 13 === 0;
      const g = wood ? (b.speck(x >> 4, j, 5) > 0.7 ? -1.1 : 0) : b.speck(x, j, 5) > 0.9 ? -0.9 : 0;
      b.set(x, y0 + j, seam ? t[0] : t[clamp(Math.round(4.6 - j * 0.42 + g + (j === 0 ? 0.6 : 0)), 0, 5)]);
    }
    // Sombra del dintel sobre el hueco
    for (let j = 1; j < 6; j++) b.set(x, y0 + tall + j, 0x070b18, 0.5 - j * 0.08);
  }
  const along = (n: number, f: (x: number, y: number, i: number) => void) => { for (let i = 0; i < n; i++) { const x = Math.round(x0 + ((i + 0.5) * (x1 - x0)) / n); f(x, rise(x), i); } };
  if (boss) {
    // Cadenas, pinchos y dos cuernos que abrazan la calavera
    along(few(9), (x, y) => { if (Math.abs(x - mid) > 26) for (let k = 0; k < 6; k++) b.rect(x - 3 + k * 0.5, y - 2 - k, Math.max(1, 6 - k), 1, k < 1 ? K : STEEL[k < 3 ? 3 : 5]); });
    for (const s of [-1, 1]) for (const pass of [0, 1]) for (let k = 0; k <= 30; k++) {
      const a = k / 30;
      const [px, py] = [mid + s * (10 + Math.sin(a * 2.5) * 19), 21 - a * 18 + Math.sin(a * Math.PI) * 6];
      const r = 4.8 * (1 - a) + 1;
      if (!pass) b.oval(px, py, r + 1, r + 1, K);
      else {
        b.oval(px, py, r, r, BONE[k > 20 ? 3 : k % 6 < 2 ? 1 : 2]);
        b.oval(px - r * 0.3, py - r * 0.35, r * 0.5, r * 0.5, 0xfff0dc);
      }
    }
  } else if (kind === 'shop') {
    // Toldo a rayas
    for (let x = x0 + 8; x < x1 - 8; x++) for (let j = 0; j < 15; j++) {
      const s = Math.floor((x - x0 - 8) / 9);
      const hem = 11 + Math.round(Math.sin((((x - x0 - 8) % 9) / 9) * Math.PI) * 3);
      if (j <= hem) b.set(x, rise(x) + 2 + j, j === hem || j === 0 ? K : s % 2 ? (j < 3 ? 0xffffff : j < 9 ? 0xf0f4f0 : 0xc4d4c8) : j < 3 ? 0x7af0a4 : j < 9 ? 0x3cc070 : 0x248a50);
    }
  } else if (biome === 'bosque' || biome === 'pantano') {
    const wet = biome === 'pantano';
    along(few(11), (x, y, i) => crown(b, x, y - 1 + (i % 2) * 3, 6 + (i % 3), wet ? MARSH : i % 4 === 1 ? FOREST_WARM : FOREST, i * 17 + 3));
    along(few(8), (x, y, i) => { const n = 5 + ((i * 5) % 7); for (let k = 0; k < n; k++) b.set(x + (k % 4 < 2 ? 0 : 1), y + tall + k - 1, k === n - 1 ? (wet ? 0x98a856 : 0x90d25a) : wet ? 0x6e8440 : 0x3f9444); });
    if (!wet) along(few(7), (x, y, i) => b.stamp(x - 1, y - 2 + (i % 2) * 4, ['.p.', 'pyp', '.p.'], { p: [0xff8ab4, 0xffffff, 0xffe066][i % 3], y: 0xffe680 }));
  } else if (biome === 'nieve') {
    along(few(12), (x, y, i) => { b.oval(x, y, 7, 4.4, 0x9cbcdc); b.oval(x, y - 0.8, 6.6, 3.8, 0xffffff); const n = 4 + ((i * 7) % 6); b.rect(x, y + tall, 2, n, 0xa8dcf8); b.rect(x, y + tall, 1, n + 1, 0xffffff); });
  } else if (biome === 'mar') {
    along(few(9), (x, y, i) => b.stamp(x - 4, y - 3, ['...lll...', '.lwPlPwl.', 'lPlPlPlPl', 'PlPwPlPlP', '.pPlPlPp.'], i % 2 ? { p: 0xccaa78, P: 0xecd4a4, l: 0xfff4dc, w: 0xffffff } : { p: 0xe094a4, P: 0xf6bcc2, l: 0xffe4e2, w: 0xffffff }));
  } else if (biome === 'volcan') {
    along(few(6), (x, y, i) => { for (let k = 0; k < 7; k++) b.rect(x + (k % 3) - 1, y + 1 + k, 2, 1, k % 3 === 1 ? 0xffd860 : 0xf0602a); if (i % 2) for (let k = 0; k < 4; k++) b.rect(x, y + tall + k, 1, 1, 0xff8a28); });
  } else if (biome === 'cumbre' || biome === 'torre') {
    for (let x = x0; x < x1; x++) { b.set(x, rise(x) + 1, GILT[3]); b.set(x, rise(x) + tall - 2, (x - x0) % 6 < 4 ? GILT[2] : GILT[1]); }
    along(few(10), (x, y) => b.stamp(x - 2, y + 3, ['..g..', '.gWg.', '..g..'], { g: GILT[2], W: 0xfff4c8 }));
  } else if (biome === 'cueva') {
    // Cuñas y dos farolillos de minero
    for (const x of [30, w - 30]) { for (let k = 0; k < 6; k++) b.set(x, rise(x) + tall + k, K); b.oval(x, rise(x) + tall + 9, 8, 7, 0xffb84a, 0.16); b.stamp(x - 3, rise(x) + tall + 5, ['.kkkk.', 'kyYYyk', 'kYWWYk', 'kyYYyk', '.kkkk.'], { k: K, y: 0xf0a030, Y: 0xffd860, W: 0xfffbe0 }); }
  } else along(few(12), (x, y, i) => { b.rect(x - 1, y + 4, 3, 3, K); b.set(x, y + 5, i % 2 ? 0xffd860 : mixColor(DOOR_LIGHT[kind], 0xffffff, 0.3)); });
  if (kind === 'item') for (const s of [-1, 1]) for (const [dx, r, c] of [[20, 3.6, 0xff7ab0], [30, 2.8, 0x5ad0ff]] as const) { b.oval(mid + s * dx, rise(mid + s * dx) + 5, r + 1, r + 1, GILT[0]); b.oval(mid + s * dx, rise(mid + s * dx) + 5, r, r, c); b.oval(mid + s * dx - 0.8, rise(mid + s * dx) + 4, r * 0.4, r * 0.4, 0xffffff); }
  if (kind === 'challenge') for (const s of [-1, 1]) for (const pass of [0, 1]) for (let k = 0; k < 26; k++) {
    // Dos espadas cruzadas detrás del medallón
    const [px, py] = [Math.round(mid + s * (6 + k * 0.8)), Math.round(28 - k * 0.98)];
    if (!pass) b.rect(px - 2, py - 1, 5, 3, K);
    else b.rect(px - 1, py, 3, 1, k > 23 ? 0xffffff : s > 0 ? STEEL[4] : STEEL[5]);
  }
  medal(b, mid, 21, boss ? 13 : 12, kind, kind === 'item' || biome === 'cumbre' || biome === 'torre' ? GILT6 : t);
  return { w, h, px: b.px };
}

/**
 * Pared rota que esconde una sala: un boquete a ras de suelo con una luz morada al fondo, grietas que salen de él y
 * cascotes en el suelo. Transparente: debajo se ve la pared de siempre. `wall`: color de la pared.
 */
export function crackPixels(side: Side, wall: number): Painted {
  const across = side === 'up' || side === 'down';
  const flip = side === 'down' || side === 'right';
  const D = DEEP + CRACK_OUT;
  const [w, h] = across ? [LONG, D] : [D, LONG];
  const b = new Board(w, h);
  const put = (u: number, v: number, c: number, lu = 1, lv = 1) => {
    const vv = flip ? D - v - lv : v;
    if (across) b.rect(u, vv, lu, lv, c);
    else b.rect(vv, u, lv, lu, c);
  };
  const [dark, deep, lit, body] = [mixColor(wall, 0x05060e, 0.86), mixColor(wall, 0x05060e, 0.55), mixColor(wall, 0xffffff, 0.45), mixColor(wall, 0xffffff, 0.14)];
  const c = LONG / 2;
  // Bordes del boquete, de lo alto de la pared al suelo: [fondo, izquierda, derecha]
  const edge = [[2, -1, 1], [7, -3, 1], [10, -2, 4], [14, -6, 3], [18, -4, 7], [22, -8, 5], [26, -6, 9], [29, -9, 7], [DEEP, -9, 9]] as const;
  for (let k = 0; k + 1 < edge.length; k++) {
    const [[v0, l0, r0], [v1, l1, r1]] = [edge[k], edge[k + 1]];
    for (let v = v0; v < v1; v++) {
      const f = (v - v0) / (v1 - v0);
      const [l, r] = [Math.round(l0 + (l1 - l0) * f), Math.round(r0 + (r1 - r0) * f)];
      put(c + l - 1, v, lit);
      put(c + l, v, dark, r - l);
      put(c + r, v, deep, 2);
      // Luz del fondo, más fuerte cerca del suelo
      if (r - l > 8) put(c + l + 3, v, 0x34205c, r - l - 6);
      if (r - l > 12) put(c + l + 5, v, v % 4 === 3 ? 0x8a5ae0 : 0x5c3a9c, r - l - 10);
    }
  }
  // Grietas finas, a trazos: cada una, sus vértices desde el boquete
  for (const pts of [[[-6, 13], [-13, 9], [-19, 12], [-29, 7], [-33, 8]], [[-13, 9], [-16, 4]], [[6, 11], [13, 7], [20, 11], [27, 8]], [[20, 11], [24, 17], [31, 19]], [[-7, 21], [-15, 23], [-22, 20]], [[6, 20], [13, 24], [18, 23]]]) {
    for (let k = 0; k + 1 < pts.length; k++) {
      const [[u0, v0], [u1, v1]] = [pts[k], pts[k + 1]];
      const n = Math.max(Math.abs(u1 - u0), Math.abs(v1 - v0));
      for (let j = 0; j <= n; j++) {
        const [u, v] = [Math.round(u0 + ((u1 - u0) * j) / n), Math.round(v0 + ((v1 - v0) * j) / n)];
        put(c + u, v + 1, lit);
        put(c + u, v, dark, 1, k === 0 ? 2 : 1);
      }
    }
  }
  // Cascotes en el suelo, ya fuera de la pared
  for (const [u, v, s] of [[-15, 33, 4], [-9, 36, 3], [-3, 34, 5], [5, 36, 4], [12, 33, 4], [-20, 37, 2], [18, 37, 3], [1, 39, 2]] as const) {
    put(c + u - 1, v, K, s + 2, s);
    put(c + u, v - 1, K, s, s + 2);
    put(c + u, v, body, s, s);
    put(c + u, v, lit, s - 1, 1);
    put(c + u + s - 1, v + s - 1, deep);
  }
  return { w, h, px: b.px };
}

export const DOOR_SIZE = { LONG, DEEP, SILL, CRACK_OUT } as const;
