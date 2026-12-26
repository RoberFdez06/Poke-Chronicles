// La pared agrietada que esconde una sala secreta, píxel a píxel: un muro que cierra un paso antiguo, hecho pedazos desde un
// golpe en el centro. Las grietas son los huecos entre los trozos, cada vez más finas, y por ellas se cuela la luz morada
// de la sala de detrás. Cada bioma, con su piedra y lo que le crece alrededor. La luz va aparte, para que lata.
// Sin Phaser: se prueba con node --test.
import { mulberry32 } from '../../level/floorGen.ts';
import { Board, clamp, hyp, type Painted, remember } from './board.ts';
import type { Side } from './doorArt.ts';
import { FOREST, FOREST_COLD, FOREST_WARM, MARSH, MARSH_DRY } from './outsideArt.ts';
import {
  bloom, BRICK, cap, CLOUD, coral, type Draw, fern, gems, glowCap, GOLD, GOTHIC_TOP, icicles, moss, puff, type Ramp, ramp, rock, SNOW, sponge, STONE, tree, tuft, WALL_T, type WallLook,
} from './roomWalls.ts';
import { mixColor } from './tint.ts';

/** Lo que asoma por detrás del muro (copas, peñascos), el largo del dibujo y lo hondo: eso, la pared y los cascotes del suelo (píxeles; uno son 1,25 unidades del mundo). */
export const CRACK_BACK = 16;
export const CRACK_LONG = 156;
export const CRACK_DEEP = CRACK_BACK + WALL_T + 22;
const C = CRACK_LONG / 2;
/** Dónde está el golpe, de fuera hacia la sala, y hasta dónde llega el muro a cada lado. */
const HIT = 17;
const HALF = 42;
const NIGHT = 0x0a0818;
const TAU = Math.PI * 2;

/** Cosa puesta en el muro: a cuánto del centro, lo hondo y qué. */
type Thing = readonly [number, number, Draw];
interface Kind {
  /** De qué es el muro, de lo oscuro a lo claro. */
  stone: Ramp;
  /** Ladrillos o sillares en hileras, en vez de piedra que se raja. */
  brick?: readonly [number, number];
  /** Verdín en lo alto de cada piedra. */
  green?: Ramp;
  /** Jambas a los dos lados. */
  frame?: Ramp;
  /** Tapado además con tablones. */
  planks?: boolean;
  things: (up: boolean) => readonly Thing[];
}

const both = (p: number, v: number, f: (k: number) => Draw): Thing[] => [[-p, v, f(0)], [p, v, f(1)]];
const ICE: Ramp = [0x2c5c94, 0x4a86bc, 0x78b2dc, 0xa8d4f0, 0xd8f0ff, 0xffffff];
/** Vela encendida. */
const candle = (h: number): Draw => (b, x, y) => {
  b.oval(x, y - 3, 8, 6, 0xffb84a, 0.1);
  b.rect(x - 1, y - h, 3, h + 1, 0xd8c8b0);
  b.rect(x - 1, y - h, 1, h + 1, 0xfff4dc);
  b.rect(x, y - h - 2, 1, 2, 0xffe48a);
  b.set(x, y - h - 3, 0xff9a30);
};

const KIND = (l: WallLook): Kind => {
  switch (l.id) {
    case 'pantano':
      return { stone: ramp(0x6e6c52), green: [0x46582c, 0x6e8440, 0x98a856], things: (up) => [
        ...both(56, 6, (k) => tree(13, k ? MARSH_DRY : MARSH, 5 + k)), ...both(52, 20, (k) => tree(10, MARSH, 21 + k)),
        ...(up ? ([[-27, 0, moss(12, [0x98a856, 0x6e8440, 0x46582c], 3)], [20, 0, moss(9, [0x98a856, 0x6e8440, 0x46582c], 8)]] as Thing[]) : []),
        [-41, 37, glowCap], [44, 36, cap('violet')], [35, 39, tuft(0x4a6a2c, 0x86a848, 1)], [-31, 41, tuft(0x4a6a2c, 0x86a848, 0)],
      ] };
    case 'cueva':
      return { stone: ramp(mixColor(l.rock, 0x6a6474, 0.35)), things: () => [
        ...both(56, 9, (k) => rock(15, 12, mixColor(l.rock, NIGHT, 0.3), l.rock, 9 + k)), ...both(51, 24, (k) => rock(10, 8, l.rock, l.rockTop, 31 + k)),
        [-43, 37, gems([[-0.5, 9, 5, 0x9a7cf0, -3], [0.6, 8, 4, 0x7c6ae0, 4], [0.05, 14, 6, 0xb89cff, 0]])], [43, 37, glowCap],
      ] };
    case 'volcan':
      return { stone: ramp(0x6a5254), things: () => [
        ...both(56, 9, (k) => rock(15, 12, 0x2c2028, 0x3a2a30, 9 + k)), ...both(51, 24, (k) => rock(10, 8, 0x3a2a30, 0x6e5450, 31 + k)), ...both(43, 34, (k) => rock(5.5, 4.4, 0x4a363a, 0x7e625c, 53 + k)),
      ] };
    case 'mar':
      return { stone: ramp(0x7890a8), green: [0x1f6a5c, 0x2f8a7a, 0x54b49a], things: (up) => [
        ...both(56, 9, (k) => rock(15, 12, 0x3c5674, 0x6c8aa8, 9 + k, 0x2f8a7a)), ...both(51, 24, (k) => rock(10, 8, 0x56708e, 0x9cb4c8, 31 + k)),
        ...(up ? ([[-24, 0, moss(11, [0x5ac08a, 0x2f8a6a, 0x1c5a54], 4)], [25, 0, moss(8, [0x5ac08a, 0x2f8a6a, 0x1c5a54], 9)]] as Thing[]) : []),
        [-45, 36, coral(0xff7a8c, 16, 5)], [45, 36, coral(0xffc84a, 14, 9)], [37, 39, sponge(0xc878e8, 3.6)],
      ] };
    case 'nieve':
      return { stone: ICE, things: (up) => [
        ...both(55, 8, (k) => puff(13, SNOW, 3 + k)), ...both(51, 24, (k) => puff(9, SNOW, 13 + k)),
        ...(up ? ([[-28, 1, puff(8, SNOW, 21)], [-8, 0, puff(8, SNOW, 25)], [12, 0, puff(8, SNOW, 27)], [31, 1, puff(8, SNOW, 29)], [-22, 7, icicles(4)], [24, 7, icicles(9)]] as Thing[]) : []),
        [-43, 38, gems([[-0.5, 8, 5, 0x86d0ff, -3], [0.6, 8, 4, 0xa8e0ff, 3], [0.05, 12, 6, 0xc4ecff, 0]])], ...both(41, 38, (k) => puff(4, SNOW, 41 + k)),
      ] };
    case 'cumbre':
      return { stone: ramp(0x9484bc), things: () => [
        ...both(56, 9, (k) => rock(15, 12, mixColor(l.rock, NIGHT, 0.25), l.rock, 9 + k)), ...both(51, 24, (k) => rock(10, 8, l.rock, l.rockTop, 31 + k)),
        [-45, 34, gems([[-0.6, 11, 6, 0x86d0ff, -4], [0.62, 10, 5, 0xc09aff, 4], [0.05, 17, 7, 0x9ad8ff, 0]])], [45, 35, gems([[-0.5, 9, 5, 0xe8d0ff, -3], [0.6, 11, 5, 0x9ad8ff, 4], [0.05, 14, 6, 0xc09aff, 0]])],
        ...both(39, 38, (k) => puff(4.4, CLOUD, 5 + k)), ...both(54, 37, (k) => puff(6, CLOUD, 15 + k)),
      ] };
    case 'torre':
      return { stone: GOTHIC_TOP, brick: [17, 8], frame: GOTHIC_TOP, things: () => [[-53, 40, candle(6)], [-49, 39, candle(4)], [52, 40, candle(5)]] };
    case 'ciudad':
      return { stone: BRICK, brick: [13, 6], frame: STONE, planks: true, things: () => [
        ...both(58, 14, (k) => tree(10, k ? FOREST_COLD : FOREST, 5 + k)), ...both(55, 29, (k) => tree(7, FOREST, 21 + k)),
        [-48, 39, tuft(0x3a8a3c, 0x7cc850, 1)], [47, 39, bloom(0xffd84a)], [51, 40, tuft(0x3a8a3c, 0x7cc850, 0)],
      ] };
    default:
      return { stone: ramp(0x8e9280), green: [0x2f7a3a, 0x4a9a44, 0x86c858], things: (up) => [
        ...both(56, 6, (k) => tree(13, k ? FOREST_WARM : FOREST, 5 + k)), ...both(52, 20, (k) => tree(10, k ? FOREST : FOREST_COLD, 21 + k)), ...both(48, 31, (k) => tree(6, FOREST, 41 + k, k ? 0 : 0xff9cc0)),
        ...(up ? ([[-26, 0, moss(12, [0x86c858, 0x4a9a44, 0x2f7a3a], 3)], [23, 0, moss(9, [0x86c858, 0x4a9a44, 0x2f7a3a], 8)]] as Thing[]) : []),
        [-42, 39, fern], [41, 38, cap('red')], [34, 41, bloom(0xffffff)], [-34, 41, bloom(0xffd84a)], [48, 41, tuft(0x3a8a3c, 0x7cc850, 0)],
      ] };
  }
};

/** De un píxel del muro: lo que le falta hasta la grieta, el centro de su trozo, su tono y si el trozo ya se ha caído. */
interface Bit { gap: number; u: number; v: number; tint: number; gone: boolean }

/** Piedra rajada desde el golpe: trozos pequeños en el centro y grandes hacia fuera. */
function shatter(seed: number): (p: number, q: number) => Bit {
  const r = mulberry32(seed);
  const pts = [{ x: 0, y: 0, tint: 0, gone: true }];
  for (const [rad, n, out] of [[9, 6, 0.18], [20, 8, 0], [33, 10, 0], [48, 14, 0]] as const) {
    const a0 = r() * TAU;
    for (let k = 0; k < n; k++) {
      const a = a0 + ((k + (r() - 0.5) * 0.55) / n) * TAU;
      const d = rad * (0.88 + r() * 0.26);
      const [x, y] = [Math.cos(a) * d, Math.sin(a) * d];
      if (Math.abs(y) < 23) pts.push({ x, y, tint: (r() - 0.5) * 1.5, gone: r() < out });
    }
  }
  return (p, q) => {
    let i = 0;
    let j = 0;
    let a = Infinity;
    let b = Infinity;
    for (let k = 0; k < pts.length; k++) {
      const dx = p - pts[k].x;
      const dy = q - pts[k].y;
      if (Math.abs(dx) >= b || Math.abs(dy) >= b) continue;
      const d = hyp(dx, dy);
      if (d < a) [b, j, a, i] = [a, i, d, k];
      else if (d < b) [b, j] = [d, k];
    }
    const [o, z] = [pts[i], pts[j]];
    // Distancia de verdad al borde entre los dos trozos
    return { gap: (b * b - a * a) / (2 * hyp(o.x - z.x, o.y - z.y)), u: o.x, v: o.y, tint: o.tint, gone: o.gone };
  };
}

/** Hileras de `w` × `h`: las del centro, sueltas y descolocadas; alguna, ya en el suelo. */
function courses(b: Board, w: number, h: number): (p: number, q: number) => Bit {
  return (p, q) => {
    const row = Math.floor((q + HIT) / h);
    const off = row % 2 ? w / 2 : 0;
    const col = Math.floor((p + off) / w);
    const [u, v] = [(col + 0.5) * w - off, (row + 0.5) * h - HIT];
    const far = hyp(u, v * 1.3);
    const seed = (k: number) => b.speck(col + 40, row + 9, k);
    const loose = Math.max(0, 1 - far / 34);
    const [du, dv] = [(seed(1) - 0.5) * 2.6 * loose, (seed(2) - 0.5) * 1.6 * loose];
    const gone = far < 6 || (far < 21 && seed(3) < 0.24) || (far < 34 && seed(3) < 0.07);
    return { gap: Math.min(w / 2 - Math.abs(p - u - du), h / 2 - Math.abs(q - v - dv)), u: u + du, v: v + dv, tint: (seed(4) - 0.5) * 1.6, gone };
  };
}

/** La pared rota (`wall`) o solo su luz (`glow`), del mismo tamaño y para poner una encima de otra. */
export function crackPixels(look: WallLook, side: Side, layer: 'wall' | 'glow'): Painted {
  const flat = side === 'up' || side === 'down';
  const b = new Board(flat ? CRACK_LONG : CRACK_DEEP, flat ? CRACK_DEEP : CRACK_LONG, true);
  const kind = KIND(look);
  const seed = { up: 11, down: 23, left: 37, right: 53 }[side];
  const r = mulberry32(seed);
  const T = kind.stone;
  const near = side === 'up' || side === 'left';
  /** (a lo largo desde el centro, de fuera hacia la sala) → píxel. */
  const at = (p: number, v: number): [number, number] => { const [u, w] = [p + C, near ? v + CRACK_BACK : CRACK_DEEP - 1 - CRACK_BACK - v]; return flat ? [u, w] : [w, u]; };
  const piece = kind.brick ? courses(b, ...kind.brick) : shatter(seed);
  // Cada píxel se mira varias veces (él, sus vecinos y lo que lleva encima): lo que cuesta se calcula una
  const bits: (Bit | undefined)[] = [];
  const where = (p: number, q: number): Bit => (p % 1 || q % 1 ? piece(p, q) : (bits[(p + C + 4) * 128 + q + 64] ??= piece(p, q)));
  const wob = [r() * TAU, r() * TAU, r() * TAU];
  const edge = remember((v, s) => HALF + Math.sin(v * 0.34 + wob[s > 0 ? 0 : 1]) * 2.6 + Math.sin(v * 1.1 + wob[2]) * 1.1, -CRACK_BACK - 2, -1, CRACK_DEEP + 4, 3);
  const foot = remember((p) => WALL_T + 1 + Math.sin(p * 0.3 + wob[0]) * 1.1, -C - 2, 0, CRACK_LONG + 4, 1);
  // Los sillares acaban rectos; la piedra, en joroba
  const top = remember((p) => (kind.brick ? 0 : (Math.abs(p) / HALF) ** 5 * 9 - 3.5 + Math.sin(p * 0.33 + wob[1]) * 1.5), -C - 2, 0, CRACK_LONG + 4, 1);
  const inside = (p: number, v: number) => v >= top(p, 0) && v < foot(p, 0) && Math.abs(p) < (kind.frame ? HALF : edge(v, Math.sign(p)));
  /** Cuánto se abre la grieta a esa distancia del golpe. */
  const open = (d: number) => (kind.brick ? 0.95 - 0.45 * Math.min(1, d / 30) : 1.45 - 1.05 * Math.min(1, d / 36));
  const hole = (p: number, v: number) => {
    if (!inside(p, v)) return false;
    const o = where(p, v - HIT);
    return o.gone || o.gap < open(hyp(p, v - HIT));
  };
  /** Si hay un tablón: a cuánto de su eje y de su punta. */
  const plank = (p: number, v: number): [number, number] | undefined => {
    if (kind.planks) for (const [p0, v0, tilt, len] of [[3, 23, -0.12, 37], [-2, 10, 0.1, 39]]) {
      const [j, k] = [p - p0, v - v0 - (p - p0) * tilt];
      const end = len - ((Math.round(k) * 5 + 40) % 3) - Math.abs(j);
      if (Math.abs(k) <= 4.4 && end >= 0) return [k, end];
    }
    return undefined;
  };
  /** De 0 (lejos) a 1 (en el golpe). */
  const heat = (p: number, v: number) => clamp(1 - hyp(p * 0.92, (v - HIT) * 1.1) / 42, 0, 1);

  if (layer === 'glow') {
    const L = [0x5a34b0, 0x7e52e8, 0xa67cff, 0xd2b4ff, 0xffffff];
    for (let i = 0; i < CRACK_LONG; i++) for (let v = -CRACK_BACK; v < CRACK_DEEP - CRACK_BACK; v++) {
      const p = i - C;
      const [x, y] = at(p, v);
      const t = heat(p, v);
      if (plank(p, v)) continue;
      if (hole(p, v)) {
        const o = where(p, v - HIT);
        const mid = o.gone ? clamp(o.gap / 4, 0, 1) * 0.5 + 0.5 : 0.75;
        const q = b.step(t * mid * 4.6, x, y, 4, 0.9);
        if (t > 0.06) b.set(x, y, L[q], 0.3 + t * 0.55);
      } else if (inside(p, v)) {
        // El filo de los trozos, bañado
        const o = where(p, v - HIT);
        if (o.gap < open(hyp(p, v - HIT)) + 1.4) b.set(x, y, L[2], t * 0.3);
      } else {
        // El charco de luz en el suelo
        const q = b.step((1 - hyp(p / 30, (v - WALL_T + 3) / 19)) * 4, x, y, 4, 1);
        if (v > WALL_T - 2 && q) b.set(x, y, 0x9a6cff, q * 0.075);
      }
    }
    return { w: b.s, h: b.h, px: b.px };
  }

  // Sombra del muro en el suelo y polvo de lo que se ha ido cayendo
  for (let i = 0; i < CRACK_LONG; i++) for (let v = WALL_T - 1; v < CRACK_DEEP - CRACK_BACK; v++) {
    const p = i - C;
    const [x, y] = at(p, v);
    const q = b.step((1 - hyp(p / 40, (v - WALL_T + 2) / 17)) * 3.6, x, y, 3, 1);
    if (q && !inside(p, v)) b.set(x, y, v < WALL_T + 4 ? NIGHT : T[4], v < WALL_T + 4 ? q * 0.11 : q * 0.1);
  }
  const DARK = [0x0a0616, 0x170c30, 0x2a1850, 0x43297c];
  for (let i = 0; i < CRACK_LONG; i++) for (let v = -CRACK_BACK; v < CRACK_DEEP - CRACK_BACK; v++) {
    const p = i - C;
    const [x, y] = at(p, v);
    if (!inside(p, v)) {
      if (inside(p - 1, v) || inside(p + 1, v) || inside(p, v - 1) || inside(p, v + 1)) b.set(x, y, NIGHT);
      continue;
    }
    const o = where(p, v - HIT);
    const far = hyp(p, v - HIT);
    if (o.gone || o.gap < open(far)) {
      // Lo que queda debajo de un trozo, más oscuro: da el grueso del muro
      const [sx, sy] = flat ? [p, near ? v - 1 : v + 1] : [p - 1, v];
      b.set(x, y, !hole(sx, sy) && inside(sx, sy) ? DARK[0] : DARK[b.step(heat(p, v) * 4.2, x, y, 3, 0.8)]);
      continue;
    }
    const [cx, cy] = at(o.u, o.v + HIT);
    const lit = (x - cx) * 0.6 + (y - cy) * 0.8 < 0;
    const rim = o.gap - open(far);
    let k = 2.9 + o.tint + (rim < 1 ? (lit ? 1.7 : -1.5) : rim < 2 ? (lit ? 0.7 : -0.6) : 0) + (v < top(p, 0) + 1.2 ? 1.4 : 0) - (v > 28 ? 0.7 : 0);
    const g = b.speck(x, y, 5);
    k += g > 0.92 ? -0.9 : g < 0.06 ? 0.8 : 0;
    const c = T[b.step(k, x, y, T.length - 1, 0.3)];
    const grown = kind.green && lit && rim < 3.4 && b.speck(Math.floor(x / 3), Math.floor(y / 2), 8) < 0.62;
    b.set(x, y, grown ? kind.green![clamp(Math.round(2 - rim * 0.7 + g * 0.8), 0, 2)] : c);
  }
  // Rajas finas que cruzan los trozos grandes
  for (const s of [0, Math.PI]) for (const v0 of [8, 19, 28]) {
    let [p, v, dir] = [Math.cos(s) * (17 + r() * 9), v0 + (r() - 0.5) * 5, s];
    const len = 12 + r() * 9;
    for (let k = 0; k < len; k++) {
      if (k % 3 === 0) dir = s + (r() - 0.5) * 2.4;
      p += Math.cos(dir);
      v += Math.sin(dir);
      const [x, y] = at(p, v);
      if (!inside(p, v) || hole(p, v)) continue;
      b.set(x, y, NIGHT, 0.75);
      b.set(x, y + 1, T[5], 0.35);
    }
  }
  // Jambas del hueco tapiado
  if (kind.frame) for (const s of [-1, 1]) for (let k = 0; k < 7; k++) for (let v = 0; v < WALL_T + 4; v++) {
    const [x, y] = at(s * (HALF + k) - (s < 0 ? 1 : 0), v);
    const along = flat ? (s < 0 ? 6 - k : k) : near ? 3 : 3;
    const joint = v % 9 === 8 || k === 6 || k === 0 || v === WALL_T + 3;
    b.set(x, y, joint ? NIGHT : kind.frame[clamp(Math.round(4.6 - along * 0.35 - (v % 9 > 6 ? 0.9 : 0) + (v % 9 === 0 ? 0.8 : 0)), 1, 5)]);
  }
  if (look.id === 'torre') for (const s of [-1, 1]) for (let k = 1; k < 6; k++) { const [x, y] = at(s * (HALF + k) - (s < 0 ? 1 : 0), 17); b.set(x, y, GOLD[k < 3 ? 3 : 2]); }
  // Dos tablones clavados de cualquier manera
  if (kind.planks) for (let i = 0; i < CRACK_LONG; i++) for (let v = -CRACK_BACK; v < CRACK_DEEP - CRACK_BACK; v++) {
    const w = plank(i - C, v);
    if (!w) continue;
    const [k, end] = w;
    const [x, y] = at(i - C, v);
    const lit = near ? k < -2 : k > 2;
    const nail = Math.abs(end - 5) < 1.2 && Math.abs(k) < 1.2;
    b.set(x, y, Math.abs(k) > 3.4 || end < 1 ? 0x2a1812 : nail ? 0xdce4ee : lit ? 0xcc985c : (Math.round((i + 60) / 9 + k * 1.7) % 4 === 0 ? 0x7a5232 : 0xa07042));
  }
  // Lo que hay alrededor y los cascotes, de atrás adelante
  const list = kind.things(side === 'up').map(([p, v, draw]) => { const [x, y] = at(p, v); return { x, y, draw }; });
  stack(b, [...list, ...rubble(kind, r).map(([p, v, draw]) => { const [x, y] = at(p, v); return { x, y, draw }; })]);
  return { w: b.s, h: b.h, px: b.px };
}

const stack = (b: Board, list: readonly { x: number; y: number; draw: Draw }[]) => [...list].sort((m, n) => m.y - n.y).forEach((o) => o.draw(b, Math.round(o.x), Math.round(o.y)));

/** Trozo de ladrillo o de sillar, con su canto. */
const chunk = (T: Ramp, w: number, h: number): Draw => (b, x, y) => {
  b.rect(x - w / 2 - 1, y - h, w + 2, h + 1, NIGHT);
  b.rect(x - w / 2, y - h - 1, w, h + 3, NIGHT);
  b.rect(x - w / 2, y - h, w, h, T[2]);
  b.rect(x - w / 2, y - h, w, Math.max(1, Math.floor(h / 2)), T[4]);
};
/** Cascotes al pie del muro. */
const rubble = ({ stone: T, brick }: Kind, r: () => number, wide = 1): Thing[] => ([[-25, 37, 2.6], [-15, 41, 3.6], [-6, 38, 2.8], [3, 43, 2.6], [9, 39, 4.4], [19, 38, 3], [27, 42, 2.6]] as const)
  .map(([p, v, k], i) => [(p + (r() - 0.5) * 4) * wide, v + (r() - 0.5) * 3, brick ? chunk(T, Math.round(k * 2), Math.round(k * 1.1)) : rock(k, k * 0.8, T[2], T[4], 400 + i * 7)]);

/** De qué está hecho el muro (para los trozos que saltan). */
export const crackStone = (look: WallLook): Ramp => KIND(look).stone;

/** Lo que queda en el suelo cuando el muro ha volado: los cascotes, a los lados del paso. */
export function rubblePixels(look: WallLook, side: Side): Painted {
  const flat = side === 'up' || side === 'down';
  const b = new Board(flat ? CRACK_LONG : CRACK_DEEP, flat ? CRACK_DEEP : CRACK_LONG, true);
  const r = mulberry32(91);
  const near = side === 'up' || side === 'left';
  stack(b, [...rubble(KIND(look), r), ...rubble(KIND(look), r, 1.3)].map(([p, v, draw]) => {
    const [u, w] = [C + p + Math.sign(p) * 26, near ? v + CRACK_BACK : CRACK_DEEP - 1 - CRACK_BACK - v];
    return { x: flat ? u : w, y: flat ? w : u, draw };
  }));
  return { w: b.s, h: b.h, px: b.px };
}
