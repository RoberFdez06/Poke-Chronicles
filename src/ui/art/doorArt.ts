// Puertas de las salas, pintadas píxel a píxel: marco con pilares, luces y umbral, dos hojas de acero con su media Poké
// Ball y la grieta de las paredes que esconden una sala. Un píxel del dibujo son 1,25 del mundo, como en las baldosas.
// Sin Phaser: se prueba con node --test.
import { Board, clamp } from './board.ts';
import { mixColor } from './tint.ts';

export type DoorKind = 'normal' | 'boss' | 'item' | 'center' | 'shop' | 'challenge' | 'secret';
export type Side = 'up' | 'down' | 'left' | 'right';
export interface Painted { w: number; h: number; px: Uint32Array }

/** Hueco de la puerta: a lo largo de la pared y a lo hondo. */
const LONG = 96;
const DEEP = 32;
/** Grosor de cada pilar y lo que el marco sobresale de la pared por cada cara. */
const POST = 9;
const LIP = 2;
/** Lo que salen al suelo los cascotes de una pared rota. */
const CRACK_OUT = 10;
/** Aire alrededor de las hojas (los pinchos de la del jefe salen por ahí). */
export const LEAF_PAD = 6;

const K = 0x10141f;
const STEEL = [0x232b40, 0x3c4862, 0x5d6c8a, 0x8494b0, 0xb0c0d4, 0xe4eef8] as const;
const IRON = [0x220c16, 0x4c1420, 0x7c2029, 0xa8363a, 0xd4604f, 0xffb08a] as const;
/** Color de la luz según a dónde lleva la puerta. */
export const DOOR_LIGHT: Record<DoorKind, number> = { normal: 0x8fb4ff, boss: 0xff4a3a, item: 0xffc83a, center: 0xff86b4, shop: 0x4ad87a, challenge: 0xe4ecf8, secret: 0xb47aff };

/** Dibujo de cada sala en el umbral, para no depender solo del color. */
const SIGN: Partial<Record<DoorKind, readonly string[]>> = {
  boss: ['.www...www.', 'wwwwwwwwwww', 'wwwwwwwwwww', 'w..wwwww..w', 'w...www...w', 'w...www...w', 'wwwww.wwwww', '.wwww.wwww.', '..wwwwwww..', '..w.w.w.w..', '..w.w.w.w..'],
  item: ['.....w.....', '.....w.....', '....www....', '....www....', 'wwwwwwwwwww', '.wwwwwwwww.', '..wwwwwww..', '..wwwwwww..', '.wwww.wwww.', '.www...www.', '.w.......w.'],
  center: ['....www....', '....www....', '....www....', '....www....', 'wwwwwwwwwww', 'wwwwwwwwwww', 'wwwwwwwwwww', '....www....', '....www....', '....www....', '....www....'],
  shop: ['...wwwww...', '..w.....w..', '..w.....w..', '.wwwwwwwww.', '.wwwwwwwww.', '.wwww.wwww.', '.www.w.www.', '.wwww.wwww.', '.www.w.www.', '.wwwwwwwww.', '..wwwwwww..'],
  challenge: ['ww.......ww', 'www.....www', '.www...www.', '..www.www..', '...wwwww...', '....www....', '...wwwww...', 'w.www.www.w', '.www...www.', '.ww.....ww.', 'w..w...w..w'],
  secret: ['..wwwwwww..', '.www...www.', '.ww.....ww.', '........ww.', '.......www.', '.....www...', '....www....', '....ww.....', '...........', '....ww.....', '....ww.....'],
};

const veil = (c: number, a: number) => ((Math.round((1 - a) * 255) << 24) | c) >>> 0;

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
export function leafPixels(kind: DoorKind, across: boolean): Painted {
  const [w, h] = across ? [LONG, DEEP + LEAF_PAD * 2] : [DEEP + LEAF_PAD * 2, LONG];
  const b = new Board(w, h);
  const boss = kind === 'boss';
  const t = boss ? IRON : STEEL;
  const light = DOOR_LIGHT[kind];
  // (u, v): u a lo largo del hueco, v a lo hondo
  const put = (u: number, v: number, c: number, lu = 1, lv = 1) => (across ? b.rect(u, v + LEAF_PAD, lu, lv, c) : b.rect(v + LEAF_PAD, u, lv, lu, c));
  if (boss) for (let u = 3; u < LONG - 6; u += 9) {
    // Pinchos hacia fuera, por las dos caras
    for (let k = 0; k < 5; k++) for (const [v, s] of [[-1 - k, 1], [DEEP + k, -1]] as const) {
      put(u + k * 0.5, v, K, 7 - k);
      if (k < 4) put(u + 1 + k * 0.5, v, s > 0 ? STEEL[4] : STEEL[2], Math.max(1, 5 - k));
      if (k < 3) put(u + 1 + k * 0.5, v, STEEL[5], 1);
    }
  }
  for (let v = 0; v < DEEP; v++) for (let u = 0; u < LONG; u++) {
    const [x, y] = across ? [u, v] : [v, u];
    const rim = v === 0 || v === DEEP - 1 || u === 0 || u === LONG - 1;
    // Luz desde arriba a la izquierda: canto claro arriba y a la izquierda, oscuro abajo y a la derecha
    const bevel = v === 1 || u === 1 ? t[5] : v === DEEP - 2 || u === LONG - 2 ? t[1] : undefined;
    const seam = u % 16;
    let n = across ? 3.7 - (v / DEEP) * 1.5 : 3.5 - (v / DEEP) * 1.1;
    if (seam === 0) n = 1;
    else if (seam === 1) n += 0.9;
    if (u === LONG / 2 - 1 || u === LONG / 2) n = 0.4;
    const s = b.speck(x, y >> 1, 11);
    if (s > 0.965) n -= 0.9;
    put(u, v, rim ? K : bevel ?? t[b.step(n, x, y, 4, 0.5)]);
  }
  // Tiras de luz a los dos lados, hundidas en la chapa
  for (const v of [6, DEEP - 9]) for (const [u0, len] of [[7, 24], [LONG - 31, 24]] as const) {
    put(u0 - 1, v - 1, t[1], len + 2, 4);
    put(u0, v, mixColor(light, K, 0.45), len, 2);
    put(u0 + 1, v, light, len - 2, 1);
    for (let u = u0 + 2; u < u0 + len - 3; u += 6) put(u, v, mixColor(light, 0xffffff, 0.75), 3, 1);
  }
  // Remaches
  for (const u of [3, 34, LONG - 36, LONG - 5]) for (const v of [3, DEEP - 5]) {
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

/** Marco: dos pilares con su luz, umbral hacia la sala, sombra hacia fuera y el dibujo de adónde lleva. `side`: pared en la que está. */
export function framePixels(kind: DoorKind, side: Side): Painted {
  const across = side === 'up' || side === 'down';
  const [L, D] = [LONG + POST * 2, DEEP + LIP * 2];
  const [w, h] = across ? [L, D] : [D, L];
  const b = new Board(w, h);
  const t = kind === 'boss' ? IRON : STEEL;
  const light = DOOR_LIGHT[kind];
  // v = 0 en la cara de fuera y D en la de la sala
  const flip = side === 'down' || side === 'right';
  const put = (u: number, v: number, c: number, lu = 1, lv = 1) => {
    const vv = flip ? D - v - lv : v;
    if (across) b.rect(u, vv, lu, lv, c);
    else b.rect(vv, u, lv, lu, c);
  };
  // El paso se oscurece hacia fuera, en tres escalones tramados
  for (let v = LIP; v < D - LIP; v++) for (let u = POST; u < L - POST; u++) {
    const k = b.step((1 - (v - LIP) / DEEP) * 3.4, u, v, 3, 1.1);
    if (k) put(u, v, veil(0x0a1424, k * 0.17));
  }
  // Sombra de los pilares sobre el paso
  for (let k = 0; k < 3; k++) for (const u of [POST + k, L - POST - 1 - k]) put(u, LIP, veil(0x0a1424, 0.5 - k * 0.13), 1, DEEP);
  // Umbral: chapa con luces
  put(POST, D - LIP - 5, K, LONG, 5);
  put(POST, D - LIP - 4, t[2], LONG, 3);
  put(POST, across && !flip ? D - LIP - 4 : D - LIP - 2, t[across && !flip ? 4 : 3], LONG, 1);
  for (let u = POST + 5; u < L - POST - 6; u += 12) {
    put(u, D - LIP - 4, mixColor(light, K, 0.35), 5, 3);
    put(u + 1, D - LIP - 3, mixColor(light, 0xffffff, 0.35), 3, 1);
  }
  const sign = SIGN[kind];
  if (sign) {
    const [cu, cv] = [L / 2, LIP + 13];
    const [cx, cy] = across ? [cu, flip ? D - cv : cv] : [flip ? D - cv : cv, cu];
    b.oval(cx, cy, 10, 10, K);
    b.oval(cx, cy, 9, 9, mixColor(light, 0x121a30, 0.72));
    b.oval(cx, cy + 0.8, 8.2, 8, mixColor(light, 0x121a30, 0.82));
    b.stamp(Math.round(cx - 5.5), Math.round(cy - 4.5), sign, { w: mixColor(light, 0x101828, 0.45) });
    b.stamp(Math.round(cx - 5.5), Math.round(cy - 5.5), sign, { w: mixColor(light, 0xffffff, 0.3) });
  }
  // Pilares
  for (const u0 of [0, L - POST]) {
    put(u0, 0, K, POST, D);
    for (let v = 1; v < D - 1; v++) for (let k = 1; k < POST - 1; k++) {
      // Cilindro de acero tumbado a lo hondo: la luz le da de lado
      const n = [2.2, 4.6, 3.8, 3, 2.4, 1.6, 0.9][k - 1];
      const ring = v < 5 || v > D - 6;
      put(u0 + k, v, t[clamp(Math.round(n + (ring ? 0.8 : 0) - (v === 5 || v === D - 6 ? 2.4 : 0)), 0, 5)]);
    }
    // Lámpara
    const c = Math.floor(D / 2);
    put(u0 + 1, c - 4, K, POST - 2, 8);
    put(u0 + 2, c - 3, mixColor(light, K, 0.3), POST - 4, 6);
    put(u0 + 2, c - 2, light, POST - 4, 4);
    put(u0 + 3, c - 2, mixColor(light, 0xffffff, 0.8), 2, 2);
  }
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

export const DOOR_SIZE = { LONG, DEEP, POST, LIP, CRACK_OUT } as const;
