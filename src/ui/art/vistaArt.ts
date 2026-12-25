// Paisajes del fondo de los menús, pintados píxel a píxel: cielo, sol, nubes, montañas, segundo plano y suelo con camino.
// Cada capa es un lienzo apaisado que casa por los lados (se desliza sin costura). La escena mide 320 píxeles de alto y
// se amplía al doble en landscape.ts, que la mueve. Sin Phaser: se prueba con node --test.
import { mulberry32 } from '../../level/floorGen.ts';
import { Board, clamp, CLEAR } from './board.ts';
import { boulder, crown, FOREST, FOREST_COLD, FOREST_WARM, house, type Leaf, pine } from './outsideArt.ts';
import { mixColor } from './tint.ts';

/** Ancho al que se repiten las capas. */
export const VISTA_W = 512;
/** Alto de la escena entera. */
export const VISTA_H = 320;
export type VistaLayer = 'sky' | 'clouds' | 'far' | 'mid' | 'near';
/** Dónde va cada capa: primera fila de la escena y alto del lienzo (las palmeras piden más alto). */
const ROWS: Record<VistaLayer, readonly [number, number]> = { sky: [0, 320], clouds: [0, 176], far: [40, 236], mid: [150, 128], near: [192, 128] };
export const vistaRows = (L: VistaLook, layer: VistaLayer) => (layer === 'near' && L.near.kind === 'sand' ? ([64, 256] as const) : ROWS[layer]);
/** Filas entre las que va el camino (por ahí pasean los Pokémon). */
export const PATH_ROWS = [276, 303] as const;

type Ramp = readonly number[];
type Peaks = readonly (readonly [number, number, number, number])[];
export interface VistaLook {
  id: string;
  name: string;
  /** Tonos del cielo, de arriba abajo; se afinan solos. `stars`: hasta qué fila hay estrellas. */
  sky: Ramp;
  stars?: number;
  /** Centro (desde el borde derecho y desde arriba), radio, disco y resplandor. */
  sun: { right: number; y: number; r: number; color: number; glow: number };
  /** De la panza en sombra al blanco. */
  cloud: Ramp;
  /** Roca de la sombra a la luz, nieve (sombra y luz), hasta dónde baja, bruma del pie y picos (x, y y lo tendidas que son sus laderas). */
  far: { rock: Ramp; snow?: Ramp; line: number; haze: number; back: Peaks; front: Peaks };
  /** `rear`: tonos de la loma de atrás (si no, los de delante con aire por medio). */
  mid: { kind: 'village' | 'forest' | 'sea' | 'hills' | 'snow'; ground: Ramp; rear?: Ramp; leaf: readonly Leaf[] };
  near: { kind: 'grass' | 'sand' | 'snow'; ground: Ramp; path: Ramp; flowers: Ramp };
  /** Lo que flota en el aire: pétalos, luciérnagas, copos… */
  mote: number;
}

const TAU = Math.PI * 2;
const tint = (l: Leaf, c: number, k: number): Leaf => ({ edge: mixColor(l.edge, c, k), t: l.t.map((v) => mixColor(v, c, k)) });
/** Perfil que se repite justo cada VISTA_W píxeles: amplitud, vueltas y fase de cada onda. */
const wave = (base: number, parts: readonly (readonly [number, number, number])[]) => (x: number) => base + parts.reduce((s, [amp, k, ph]) => s + amp * Math.sin((TAU * k * x) / VISTA_W + ph), 0);

const DUSK = 0x5a2c5e;
export const VISTAS: readonly VistaLook[] = [
  {
    id: 'pradera', name: 'Pradera',
    sky: [0x2a62d0, 0x3f82e6, 0x62a6f4, 0x92c8fa, 0xc4e6fc, 0xe8f8fc],
    sun: { right: 74, y: 52, r: 17, color: 0xfffbdc, glow: 0xfff2b0 },
    cloud: [0x86aede, 0xacccee, 0xd2e6f8, 0xeef7fe, 0xffffff],
    far: { rock: [0x4a6cae, 0x5a80c0, 0x7299d2, 0x94b6e2], snow: [0xb4cef0, 0xffffff], line: 34, haze: 0xb4d6f4,
      back: [[24, 62, 1.15, 1.3], [136, 78, 1.3, 1.2], [250, 34, 1.05, 1.2], [360, 74, 1.25, 1.2], [446, 52, 1.1, 1.25]],
      front: [[78, 98, 1.3, 1.45], [186, 108, 1.4, 1.5], [310, 92, 1.25, 1.4], [404, 112, 1.5, 1.3], [494, 100, 1.3, 1.4]],
    },
    mid: { kind: 'village', ground: [0x1f6040, 0x2c7c42, 0x3f9846, 0x5cb44c, 0x86cc58, 0xb8e474], leaf: [FOREST, FOREST_COLD, FOREST_WARM] },
    near: { kind: 'grass', ground: [0x2a7a3c, 0x3c9644, 0x54b04a, 0x70c650, 0x98da60, 0xc8f080], path: [0x8a6238, 0xb08a54, 0xcfae74, 0xe6cc94, 0xf6e6b8], flowers: [0xff6a8a, 0xffd84a, 0xffffff, 0xb48aff] },
    mote: 0xffffff,
  },
  {
    id: 'bosque', name: 'Bosque',
    sky: [0x2f72c4, 0x4a96d8, 0x74b8e4, 0xa4d6ea, 0xcfeef0, 0xeefaf0],
    sun: { right: 92, y: 44, r: 15, color: 0xfffde4, glow: 0xf4ffc4 },
    cloud: [0x7eb0cc, 0xa8d0e0, 0xd0e8ee, 0xecf8f6, 0xffffff],
    far: { rock: [0x3c6a86, 0x4c8096, 0x669cac, 0x8abcc2], snow: [0xaad2dc, 0xf4fffc], line: 30, haze: 0xa8d8d8,
      back: [[108, 26, 1.45, 1.6], [262, 92, 1.7, 1.8], [392, 78, 1.6, 1.7], [494, 96, 1.8, 1.6]],
      front: [[22, 116, 1.8, 2], [204, 122, 2, 1.8], [330, 112, 1.7, 2.1], [452, 118, 1.9, 1.9]],
    },
    mid: { kind: 'forest', ground: [0x163c30, 0x1f5238, 0x2b6c3e, 0x3f8844, 0x5ca44c, 0x86c25a], leaf: [FOREST, FOREST_COLD, FOREST, FOREST_WARM] },
    near: { kind: 'grass', ground: [0x1e5c38, 0x2c763e, 0x409044, 0x58aa4a, 0x7ec456, 0xb0e070], path: [0x6e4c30, 0x8e6a42, 0xae8a58, 0xcaaa74, 0xe2ca98], flowers: [0xffffff, 0xff9ac8, 0xffe070, 0x8ad0ff] },
    mote: 0xf4ffb0,
  },
  {
    id: 'costa', name: 'Costa al atardecer',
    sky: [0x261c52, 0x4c2a70, 0x8a3c80, 0xcc5876, 0xf28a64, 0xfcc46c, 0xffe69a],
    stars: 90,
    sun: { right: 112, y: 190, r: 28, color: 0xfff4b4, glow: 0xffc470 },
    cloud: [0x7a3a7a, 0xb4527e, 0xe07c78, 0xf8b07c, 0xffdca0],
    far: { rock: [0x4c2a62, 0x603470, 0x7c447c, 0x9e5a84], line: 0, haze: 0xd8707c, back: [[70, 96, 2, 2.3], [330, 138, 3.4, 3]], front: [[128, 122, 2.6, 3.2], [250, 142, 4.4, 5]] },
    mid: { kind: 'sea', ground: [0x20285e, 0x2c3a78, 0x40508e, 0x6a6496, 0xb0788c, 0xf4a878], leaf: [tint(FOREST, DUSK, 0.45)] },
    near: { kind: 'sand', ground: [0x8a5a58, 0xb07c64, 0xcf9c72, 0xe6b884, 0xf6d49c, 0xffeabc], path: [0x9a6a58, 0xc08e6a, 0xdcae7c, 0xf0c890, 0xfce0ac], flowers: [0xffffff, 0xffb0a0, 0xffe8d0, 0xf08070] },
    mote: 0xffe8b0,
  },
  {
    id: 'colinas', name: 'Colinas al atardecer',
    sky: [0x201a4c, 0x3e2668, 0x70347c, 0xb0486e, 0xe4705a, 0xf8a656, 0xffd884],
    stars: 110,
    sun: { right: 118, y: 122, r: 25, color: 0xffeea0, glow: 0xffb45c },
    cloud: [0x5e2e6c, 0x984472, 0xcc6468, 0xf09660, 0xffcc84],
    far: { rock: [0x40265e, 0x54306c, 0x703e78, 0x96527c], line: 0, haze: 0xb8567a,
      back: [[60, 66, 1.5, 1.7], [196, 88, 1.7, 1.6], [318, 72, 1.5, 1.6], [500, 96, 1.6, 1.5]],
      front: [[8, 114, 1.8, 2], [128, 106, 1.7, 1.9], [262, 118, 2, 1.9], [380, 110, 1.8, 2.1], [470, 126, 2.2, 2.2]],
    },
    mid: { kind: 'hills', ground: [0x20303c, 0x2a4440, 0x3a5a42, 0x567046, 0x808a4a, 0xbca858], rear: [0x34264a, 0x443054, 0x58405e, 0x745268, 0x9a6c6c, 0xc8906c], leaf: [tint(FOREST, DUSK, 0.38), tint(FOREST_WARM, DUSK, 0.3)] },
    near: { kind: 'grass', ground: [0x24483a, 0x32603c, 0x487a40, 0x669446, 0x94ac50, 0xd0c668], path: [0x6a4438, 0x8c6044, 0xac8052, 0xca9e64, 0xe4be80], flowers: [0xffa050, 0xffdc70, 0xffffff, 0xff7a8a] },
    mote: 0xfff08a,
  },
  {
    id: 'nevado', name: 'Montaña nevada',
    sky: [0x35469a, 0x5a62b0, 0x8c80c0, 0xc49cc6, 0xecbcc4, 0xfcdccc, 0xfff0e0],
    sun: { right: 112, y: 78, r: 19, color: 0xfffbe8, glow: 0xffdcc4 },
    cloud: [0x9a92c4, 0xbcaed4, 0xdecbe2, 0xf4e4ec, 0xffffff],
    far: { rock: [0x545c94, 0x666fa6, 0x7f88ba, 0xa2a8d0], snow: [0xb4bce2, 0xffffff], line: 84, haze: 0xd0c4e0,
      back: [[96, 22, 1.15, 1.25], [222, 62, 1.2, 1.3], [336, 40, 1.15, 1.15], [508, 50, 1.2, 1.2]],
      front: [[30, 84, 1.3, 1.4], [168, 92, 1.4, 1.3], [282, 98, 1.35, 1.45], [398, 88, 1.3, 1.35], [470, 106, 1.5, 1.4]],
    },
    mid: { kind: 'snow', ground: [0x8a9cce, 0xa4b6de, 0xbecdec, 0xd6e2f6, 0xecf3fc, 0xffffff], leaf: [FOREST_COLD] },
    near: { kind: 'snow', ground: [0x94aad6, 0xb0c4e6, 0xcad9f2, 0xdfe9f9, 0xf1f6fd, 0xffffff], path: [0x7e90bc, 0x98aad0, 0xb2c2e0, 0xcad6ec, 0xe0e8f6], flowers: [0xffffff, 0xa8d4ff] },
    mote: 0xffffff,
  },
];

// --- Cielo y sol ---

function sky(b: Board, L: VistaLook) {
  // Dos tonos intermedios entre cada par, con el paso tramado
  const tones = L.sky.flatMap((c, i) => (i === L.sky.length - 1 ? [c] : [c, mixColor(c, L.sky[i + 1], 0.34), mixColor(c, L.sky[i + 1], 0.67)]));
  // El horizonte se lo queda la mitad de abajo: arriba las bandas son más anchas
  b.each((x, y) => tones[b.step((Math.min(1, y / 236) ** 1.12) * (tones.length - 0.01), x, y, tones.length - 1, 0.5)]);
  if (!L.stars) return;
  const r = mulberry32(77);
  for (let i = 0; i < 90; i++) {
    const [x, y, v] = [Math.floor(r() * b.s), Math.floor(r() ** 1.5 * L.stars), r()];
    if (v > 0.93) b.stamp(x, y, ['..w..', '..W..', 'wWWWw', '..W..', '..w..'], { W: 0xffffff, w: mixColor(L.sky[1], 0xffffff, 0.45) });
    else b.set(x, y, mixColor(L.sky[1], 0xffffff, 0.3 + v * 0.7));
  }
}

/** Lado del dibujo del sol. */
export const sunSide = (L: VistaLook) => (Math.ceil(L.sun.r * 2.1) + 6) * 2;
/** Sol con su resplandor en escalones. `beat` (0, 1, 2) lo ensancha un poco: late. */
export function sunPixels(L: VistaLook, beat = 0): Uint32Array {
  const { r, color, glow } = L.sun;
  const side = sunSide(L);
  const px = new Uint32Array(side * side).fill(CLEAR);
  const b = new Board(8);
  const veil = (c: number, a: number) => ((Math.round((1 - a) * 255) << 24) | c) >>> 0;
  for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) {
    const [dx, dy] = [x + 0.5 - side / 2, y + 0.5 - side / 2];
    const d = Math.hypot(dx, dy);
    const i = y * side + x;
    if (d < r) px[i] = Math.hypot(dx + r * 0.22, dy + r * 0.26) < r * 0.62 ? mixColor(color, 0xffffff, 0.7) : d > r - 1.6 ? mixColor(color, glow, 0.55) : color;
    else {
      const k = (d - r) / (r * 1.05 + beat * 1.5) + (b.dither(x, y) - 0.5) * 0.12;
      if (k < 1) px[i] = veil(glow, k < 0.24 ? 0.62 : k < 0.56 ? 0.34 : 0.16);
    }
  }
  return px;
}

// --- Nubes ---

/** Nube de panza plana: hileras de bolas que se tapan unas a otras, con la luz arriba a la izquierda. (x, y) = centro de la panza. */
function cloud(b: Board, x: number, y: number, w: number, h: number, t: Ramp, seed: number) {
  const r = mulberry32(seed);
  const puffs: { x: number; y: number; r: number }[] = [];
  const rows = Math.max(2, Math.round(h / 11));
  for (let k = 0; k < rows; k++) {
    const u = k / rows;
    // Cada hilera, más corta que la de debajo y algo descentrada
    const half = (w / 2) * Math.sqrt(1 - u * u) * (k ? 0.8 : 1);
    const R = h * (rows > 2 ? 0.2 : 0.27) * (1 + 0.25 * (1 - u));
    const n = Math.max(1, Math.round((half * 2) / (R * 1.05)));
    const slide = k ? (r() - 0.5) * w * 0.12 : 0;
    for (let i = 0; i < n; i++) {
      const v = n === 1 ? 0 : (i / (n - 1)) * 2 - 1;
      const q = R * (0.8 + r() * 0.5) * (1 - 0.3 * v * v);
      puffs.push({ x: slide + v * (half - R * 0.8), y: -u * h * 0.86 - q * 0.55 + (k ? (r() - 0.5) * R * 0.7 : 0), r: q });
    }
  }
  // Las de arriba, detrás
  puffs.sort((p, q) => p.y - q.y);
  for (const f of puffs) for (let py = Math.floor(f.y - f.r); py <= Math.min(0, f.y + f.r); py++) for (let px = Math.floor(f.x - f.r); px <= f.x + f.r; px++) {
    const [dx, dy] = [(px + 0.5 - f.x) / f.r, (py + 0.5 - f.y) / f.r];
    const d = Math.hypot(dx, dy);
    if (d > 1) continue;
    // Bandas limpias: la luz de cada bola más la de toda la nube (la panza queda en sombra)
    const v = 2.45 - dx * 0.95 - dy * 1.35 - (d > 0.8 && dy > -0.1 ? 0.7 : 0) + (-py / h - 0.4) * 2.3;
    b.set(x + px, y + py, t[py > -2 ? 0 : clamp(Math.round(v), py > -4 ? 0 : 1, 4)]);
  }
  // Jirones que cuelgan de la panza
  for (let k = 0; k < 3; k++) b.rect(x + (r() - 0.5) * w * 0.7, y + 1 + k, 6 + r() * w * 0.2, 1, t[k === 2 ? 1 : 0]);
}

function clouds(b: Board, L: VistaLook) {
  const low = L.stars !== undefined;
  // Al fondo, bancos bajos en la bruma; delante, los cúmulos grandes
  const faint = L.cloud.map((c) => mixColor(c, L.sky[L.sky.length - 3], 0.5));
  for (const [x, y, w, h] of [[60, 146, 92, 26], [214, 158, 120, 30], [372, 150, 84, 24], [470, 162, 96, 26]]) cloud(b, x, y, w, h, faint, x);
  for (const [x, y, w, h] of low ? [[70, 96, 120, 26], [262, 66, 88, 20], [402, 112, 134, 28], [168, 122, 64, 14]] : [[72, 84, 104, 44], [236, 50, 66, 26], [352, 104, 128, 54], [474, 40, 58, 22], [186, 122, 54, 20]]) cloud(b, x, y, w, h, L.cloud, x * 3 + 1);
}

// --- Montañas ---

/** Pico con su cara al sol, su cara en sombra y crestas que bajan de la cumbre abriéndose. `fade`: cuánto se lo come el aire. */
function peak(b: Board, [px, py, l, r]: Peaks[number], base: number, f: VistaLook['far'], fade: number, seed: number) {
  const rnd = mulberry32(seed);
  const n = Math.ceil((base - py) / 9) + 2;
  // Líneas quebradas: arista, perfiles y pliegues
  const crooked = (amp: number, gap: number) => {
    const v = Array.from({ length: n * 2 }, () => (rnd() - 0.5) * 2 * amp);
    return (d: number) => { const u = d / gap; const i = Math.floor(u); return v[i] + (v[i + 1] - v[i]) * (u - i); };
  };
  const [spine, left, right, fold, foldR, cut] = [crooked(10, 13), crooked(4, 9), crooked(4, 9), crooked(0.3, 15), crooked(0.3, 15), crooked(0.5, 9)];
  const scree = b.noise(seed + 5, 62, 36);
  const t = f.rock.map((c) => mixColor(c, f.haze, fade));
  const ice = f.snow?.map((c) => mixColor(c, f.haze, fade));
  for (let y = Math.floor(py); y < base; y++) {
    const d = y - py;
    const grow = Math.min(1, d / 16);
    const x0 = px - 1 - d * l - left(d) * grow;
    const x1 = px + 1 + d * r + right(d) * grow;
    const c = clamp(px + spine(d) * Math.min(1, d / 26), x0 + 1, x1 - 1);
    // La bruma sube desde el pie en cuatro escalones
    const deep = clamp((y - (base - 92)) / 92, 0, 1) * 4.4;
    for (let x = Math.floor(x0); x <= x1; x++) {
      const sunny = x + 0.5 < c;
      // 0 en la arista, 1 en el perfil: cuanto más abajo, más pliegues
      const a = sunny ? (c - x) / Math.max(1, c - x0) : (x - c) / Math.max(1, x1 - c);
      const u = a * (1.3 + d / 64) + (sunny ? fold(d) : foldR(d)) + 0.25;
      const q = u - Math.floor(u);
      const rough = scree(x + (sunny ? y : -y) * 0.6, y);
      // Al sol, planos claros con la sombra de cada cresta; a la sombra, planos oscuros con un filo de luz
      const lit = sunny ? q < 0.74 : q < 0.22;
      const v = (sunny ? (lit ? 3 : 1.9) : lit ? 1.25 : 0.2) + (rough > 0.68 ? 0.75 : rough < 0.3 ? -0.75 : 0);
      const line = f.line * (lit ? 1.12 : 0.74) + cut(a * 40 + (sunny ? 0 : 50)) * 16 - (rough - 0.5) * f.line * 0.7;
      const tone = ice && d < line
        ? sunny ? (lit ? ice[1] : mixColor(ice[0], ice[1], rough > 0.55 ? 0.5 : 0.14)) : lit ? mixColor(ice[0], ice[1], 0.4) : mixColor(ice[0], t[1], rough > 0.5 ? 0.1 : 0.32)
        : t[clamp(Math.round(v), 0, 3)];
      const k = b.step(deep, x, y, 4, 0.7);
      b.set(x, y, k ? mixColor(tone, f.haze, k * 0.19) : tone);
    }
  }
}

function far(b: Board, L: VistaLook) {
  // Con mar, las islas se cortan en el horizonte
  const base = L.mid.kind === 'sea' ? 160 : 236;
  L.far.back.forEach((p, i) => peak(b, p, base, L.far, base < 200 ? 0.24 : 0.36, L.id.length * 9 + i * 31));
  L.far.front.forEach((p, i) => peak(b, p, base, L.far, 0, L.id.length * 9 + i * 47 + 9));
}

// --- Segundo plano ---

/** Loma: canto con luz, tonos según mire o no al sol y manchas de hierba. */
function hill(b: Board, top: (x: number) => number, t: Ramp, seed: number, soft = 30) {
  const n = b.noise(seed, 11, 26);
  const m = b.noise(seed + 1, 34, 70);
  const max = t.length - 1;
  for (let x = 0; x < b.s; x++) {
    const y0 = Math.round(top(x));
    const lean = top(x + 4) - top(x - 4);
    for (let y = Math.max(0, y0); y < b.h; y++) {
      const d = y - y0;
      let v = max * 0.62 - lean * 0.26 + (n(x, y) - 0.5) * 2.6 + (m(x, y) - 0.5) * 1.2 - d / soft;
      if (d < 1) v += 1.7;
      else if (d < 3) v += 0.8;
      b.set(x, y, t[b.step(v + 0.5, x, y, max, 0.4)]);
    }
  }
}

/** Árbol de lado: tronco con raíces y copa de racimos. (x, y) = pie. */
function tree(b: Board, x: number, y: number, r: number, leaf: Leaf, seed: number, bark: Ramp, shade: number) {
  const len = Math.round(r * 0.95);
  b.oval(x + r * 0.3, y, r * 1.05, 2.6, shade, 0.42);
  for (let j = -1; j < len + 4; j++) {
    const w = Math.max(3, Math.round(r * 0.3)) + (j < 1 ? 3 : j < 3 ? 1 : 0);
    const x0 = x - (w >> 1);
    b.rect(x0 - 1, y - j, w + 2, 1, bark[0]);
    b.rect(x0, y - j, w, 1, bark[1]);
    b.rect(x0, y - j, Math.max(1, w >> 1), 1, bark[2]);
  }
  crown(b, x, Math.round(y - len - r * 0.72), r, leaf, seed);
}

const BARK: Ramp = [0x2a1a1c, 0x5e3c2a, 0x8a5e3c];
const TILES: readonly Ramp[] = [[0x7a2030, 0xa83038, 0xd04840, 0xec7456, 0xffb08a], [0x24407e, 0x3258a4, 0x4a78c8, 0x74a2e4, 0xb0d0f8], [0x8a4a1e, 0xb46a28, 0xdc9038, 0xf4b85a, 0xffe09a]];

function mid(b: Board, L: VistaLook) {
  const { kind, ground: t, leaf } = L.mid;
  if (kind === 'sea') return sea(b, t);
  const shade = mixColor(t[0], 0x0c1428, 0.5);
  const haze = L.far.haze;
  const bark = BARK.map((c) => mixColor(c, L.stars ? DUSK : haze, L.stars ? 0.3 : 0.08));
  // Loma de atrás, con la bruma encima y una fila de árboles lejanos
  const rear = wave(66, [[9, 2, 1.1], [5, 5, 0.4], [2, 11, 2]]);
  const pale = L.mid.rear ?? t.map((c) => mixColor(c, haze, 0.42));
  const air = L.mid.rear ? L.mid.rear[2] : haze;
  const r = mulberry32(L.id.length * 31);
  if (kind === 'snow') {
    for (let x = 4; x < VISTA_W; x += 11 + Math.floor(r() * 9)) if (r() < 0.86) pine(b, x, Math.round(rear(x)) + 4, 20 + r() * 9, x, haze);
  } else for (let x = 0; x < VISTA_W; x += 8 + Math.floor(r() * 6)) if (kind === 'forest' || r() < 0.62) crown(b, x, Math.round(rear(x)) - 2, 6 + r() * 3.4, tint(leaf[Math.floor(r() * leaf.length)], air, 0.44), x + 1);
  hill(b, rear, pale, L.id.length + 40);
  // Loma de delante, con sus árboles por orden de profundidad
  const front = wave(84, [[8, 3, 2.4], [4, 7, 0.5], [1.5, 13, 1]]);
  hill(b, front, t, L.id.length + 50, 26);
  const spots: { x: number; y: number; draw: (x: number, y: number) => void }[] = [];
  // Casas primero: los árboles que les caen encima no se plantan
  const homes = kind === 'village' ? ([[92, 0, 5], [128, 1, 9], [352, 2, 4], [390, 0, 8]] as const).map(([x, i, dy]) => ({ x, y: Math.round(front(x + 14)) + dy, draw: (px: number, py: number) => house(b, px, py - 25, 28, 15, TILES[i], i * 2 + 1) })) : [];
  const plant = (gap: number, jitter: number, lo: number, hi: number) => {
    for (let x = r() * gap; x < VISTA_W - gap * 0.4; x += gap * (0.6 + r() * 0.8)) {
      const [size, l, seed, dy] = [lo + r() * (hi - lo), leaf[Math.floor(r() * leaf.length)], Math.floor(r() * 9999), r() * jitter];
      const [px, py] = [Math.round(x), Math.round(front(x) + 3 + dy)];
      if (homes.some((h) => px > h.x - 9 && px < h.x + 37 && py > h.y - 12)) continue;
      spots.push({ x: px, y: py, draw: (u, v) => (kind === 'snow' ? pine(b, u, v, size * 2.7, seed) : tree(b, u, v, size, l, seed, bark, shade)) });
    }
  };
  if (kind === 'forest') { plant(22, 6, 9, 13); plant(30, 18, 11, 15); }
  else if (kind === 'snow') { plant(40, 8, 9, 13); plant(64, 18, 11, 15); }
  else plant(kind === 'village' ? 36 : 40, 14, 8, 13);
  [...homes, ...spots].sort((p, q) => p.y - q.y).forEach((o) => o.draw(o.x, o.y));
}

/** Mar hasta el horizonte: más claro y con las olas más juntas cuanto más lejos. */
function sea(b: Board, t: Ramp) {
  const top = 50;
  const n = b.noise(8, 7, 60);
  for (let y = top; y < b.h; y++) {
    const d = y - top;
    const len = 0.5 + d / 26;
    for (let x = 0; x < b.s; x++) {
      const v = 5.4 - Math.sqrt(d) * 0.62 + (n(x, y) - 0.5) * 1.4;
      b.set(x, y, t[b.step(v, x, y, 5, 0.6)]);
    }
    // Crestas: rayitas que crecen al acercarse
    const r = mulberry32(y * 91 + 5);
    if (d > 1 && r() < 0.75) for (let x = r() * 30; x < b.s - 12; x += 16 + r() * 44) {
      const w = Math.round((3 + r() * 9) * len);
      const c = r();
      b.rect(x, y, w, 1, t[clamp(Math.round(5.4 - Math.sqrt(d) * 0.62) + (c < 0.6 ? 1 : -1), 0, 5)]);
    }
  }
  // Barquitos de vela
  for (const [x, y, k] of [[150, 62, 1], [330, 57, 0]] as const) b.stamp(x, y - 11 - k * 3, k ? ['.....k....', '....kWk...', '...kWWk...', '..kWWWkS..', '..kWWWkSk.', '.kWWWWkSSk', 'kWWWWWkSSk', 'kkkkkkkkkk', '.....k....', 'bbbbbbbbbb', '.bBBBBBBb.', '..bbbbbb..'] : ['...k..', '..kWk.', '.kWWkk', 'kWWWkS', 'kkkkkk', 'bbbbbb', '.bBBb.'], { k: 0x4a2a5c, W: 0xfff0d0, S: 0xf0a080, b: 0x3a2048, B: 0x8a4a5a });
}

// --- Suelo ---

const BLADES: readonly (readonly string[])[] = [
  ['...l....', '.l.d..l.', '.d.dl.d.', 'ld.dd.dl', '.dddddd.', '..dddd..'],
  ['..l...', 'l.d.l.', 'd.d.d.', '.ddd..'],
  ['.l..', '.d.l', 'dd.d', '.dd.'],
];
/** Hierba alta, la de toda la vida. */
const TALL = ['...l.....l..', '.l.gl.l.gl..', '.gl.g.gl.g.l', 'lgg.glgg.glg', 'gdglgdggdgdg', 'kdgdgddgdgdk', '.kddkdddkdk.', '..kkkkkkkk..'];
const BLOOMS: readonly (readonly string[])[] = [
  ['.f.', 'fyf', '.f.', '.s.', 'ss.'],
  ['f.f', '.F.', 'f.f', '.s.', '.s.'],
  ['.ff', 'fFf', 'ff.', '.s.'],
];
const SHROOM = ['..kkkk..', '.kRWRRk.', 'kRRRRWRk', 'kWRRRRdk', '.kkkkkk.', '..kSsk..', '..kSsk..', '...kk...'];
const STUMP = ['..kkkkkk..', '.kllllllk.', 'klrlllrllk', 'kmkllllkmk', 'kmmkkkkmdk', 'kmdmmdmmdk', 'kmdmmdmddk', 'kmmdmmmmdk', 'kkmkkkmkkk', '.k.....k..'];
const SIGN = ['kkkkkkkkkkkkkk', 'kllllllllllllk', 'kmddmdddmddmmk', 'kmmmmmmmmmmmdk', 'kmdddmddmdddmk', 'kmmmmmmmmmmddk', 'kkkkkkkkkkkkkk', '.....kmdk.....', '.....kmdk.....', '.....kmdk.....', '....kkkkkk....'];
/** Lo que hay entre la loma y el camino: qué, dónde y cuánto. */
type Prop = readonly ['tall' | 'fence' | 'bush' | 'berry' | 'rock' | 'shroom' | 'stump' | 'sign', number, number];
const PROPS: Record<string, readonly Prop[]> = {
  pradera: [['fence', 26, 6], ['bush', 118, 8], ['bush', 130, 6], ['tall', 158, 4], ['rock', 216, 7], ['berry', 246, 9], ['sign', 290, 0], ['fence', 318, 5], ['tall', 408, 5], ['bush', 474, 9], ['bush', 487, 7], ['rock', 500, 6]],
  bosque: [['bush', 12, 9], ['bush', 25, 7], ['shroom', 48, 2], ['tall', 72, 6], ['stump', 160, 0], ['shroom', 176, 1], ['berry', 206, 9], ['bush', 220, 7], ['rock', 262, 9], ['shroom', 300, 3], ['tall', 330, 5], ['bush', 404, 10], ['bush', 420, 8], ['bush', 433, 6], ['stump', 470, 0]],
  colinas: [['tall', 8, 5], ['bush', 84, 8], ['fence', 112, 8], ['tall', 236, 4], ['rock', 296, 8], ['sign', 330, 0], ['tall', 356, 7], ['berry', 452, 9], ['bush', 466, 7], ['rock', 490, 6]],
};

function near(b: Board, L: VistaLook) {
  const { kind, ground: t, path: p } = L.near;
  const y0 = vistaRows(L, 'near')[0];
  const top = wave((kind === 'sand' ? 256 : 252) - y0, [[3.2, 3, 0.7 + L.id.length], [1.8, 7, 2.1], [0.8, 17, 0]]);
  // Manchas tumbadas: más anchas que altas
  const n = b.noise(21 + L.id.length, 7, 52);
  const m = b.noise(22, 26, 90);
  const max = t.length - 1;
  const [a0, a1] = PATH_ROWS.map((v) => v - y0);
  const upper = wave(a0, [[1.6, 4, 0.4], [1, 11, 1]]);
  const lower = wave(a1, [[1.8, 5, 2], [0.9, 13, 0.6]]);
  const blades = kind === 'grass';
  for (let x = 0; x < b.s; x++) {
    const crest = Math.round(top(x)) - (blades ? Math.floor(b.speck(x, 0, 3) * 4) : 0);
    // El borde del camino, con flecos de hierba
    const [q0, q1] = [Math.round(upper(x)) + (blades ? Math.floor(b.speck(x >> 1, 1, 4) * 3) + (x & 1) : 0), Math.round(lower(x)) - (blades ? Math.floor(b.speck(x >> 1, 2, 5) * 4) + (x & 1) : 0)];
    for (let y = crest; y < b.h; y++) {
      if (y >= q0 && y < q1) {
        // Tierra: sombra bajo la hierba, centro pisado y claro
        const v = 2.5 + (n(x, y) - 0.5) * 2 + (m(x, y) - 0.5) * 1.2 + (y - q0 < 2 ? -2.2 : Math.min(y - q0, (q1 - y) * 1.4) < 5 ? -0.5 : 0.4);
        b.set(x, y, p[b.step(v, x, y, 4, 0.4)]);
        continue;
      }
      // Canto de la loma con luz; abajo del todo más oscuro, que enmarca
      const v = max * 0.5 + 0.5 + (n(x, y) - 0.5) * 2.6 + (m(x, y) - 0.5) * 1.5 + (y - top(x) < 2 ? 1.5 : 0) + (y === q1 || y === q1 + 1 ? 1.4 : 0) - (y > q1 ? (y - q1) / 11 : 0);
      b.set(x, y, t[b.step(v, x, y, max, 0.4)]);
    }
  }
  // Chinas del camino
  const r = mulberry32(L.id.length * 53);
  for (let i = 0; i < 46; i++) {
    const x = r() * VISTA_W;
    const y = Math.round(upper(x) + 5 + r() * (lower(x) - upper(x) - 10));
    const w = 1 + Math.floor(r() * 3);
    b.rect(x, y, w, 1, p[4]);
    b.rect(x, y + 1, w + 1, 1, p[1]);
  }
  if (kind === 'sand') shore(b, top, t, L);
  else if (kind === 'snow') drifts(b, top, upper, t, r);
  else meadow(b, L, top, upper, lower, r);
}

/** Hierba del suelo: briznas, flores y lo que haya junto al camino (setos, vallas, hierba alta, setas…). */
function meadow(b: Board, L: VistaLook, top: (x: number) => number, upper: (x: number) => number, lower: (x: number) => number, r: () => number) {
  const { ground: t, flowers } = L.near;
  const scatter = (count: number, draw: (x: number, y: number, v: number) => void) => {
    const list = Array.from({ length: count }, (_, i) => ({ x: ((i + r()) / count) * VISTA_W, f: r(), v: r(), low: r() < 0.38 }));
    list.map((o) => ({ ...o, y: o.low ? lower(o.x) + 5 + o.f * 13 : top(o.x) + 4 + (upper(o.x) - top(o.x) - 6) * o.f })).sort((u, v) => u.y - v.y).forEach((o) => draw(Math.round(o.x), Math.round(o.y), o.v));
  };
  scatter(130, (x, y, v) => b.stamp(x, y - 3, BLADES[v < 0.3 ? 0 : v < 0.65 ? 1 : 2], { d: t[0], l: t[5] }));
  scatter(54, (x, y, v) => { const f = flowers[Math.floor(v * flowers.length)]; b.stamp(x, y - 4, BLOOMS[Math.floor(v * 97) % 3], { f, F: mixColor(f, 0x401030, 0.3), y: f === flowers[1] ? 0xd08020 : 0xffe060, s: t[0] }); });
  const dusk = L.stars ? 0.26 : 0;
  const wood = [0x3a241c, 0x7a5030, 0xa87444, 0xd8a868].map((c) => mixColor(c, DUSK, dusk));
  const shade = mixColor(t[0], 0x0c1428, 0.6);
  for (const [what, x, k] of PROPS[L.id]) {
    // El suelo de cada cosa: a media altura entre la loma y el camino, o pegado a él
    const y = Math.round(what === 'fence' || what === 'sign' ? upper(x + 6) - 2 : top(x) + 11 + (x % 5));
    if (what === 'fence') fence(b, x, y, k, wood);
    else if (what === 'rock') boulder(b, x, y, k, k * 0.76, mixColor(0x7a7c8c, t[1], 0.2), mixColor(0xb4b6c0, t[4], 0.15), x, t[3]);
    else if (what === 'tall') for (let j = 0; j < 3; j++) for (let i = 0; i < k; i++) b.stamp(x + i * 11 + (j % 2) * 5, y - 11 + j * 5, TALL, { l: mixColor(t[5], 0xffffff, 0.1), g: t[2], d: t[1], k: shade });
    else if (what === 'shroom') for (let i = 0; i < k; i++) { b.oval(x + 5 + i * 9, y + 1, 4, 1.4, shade, 0.5); b.stamp(x + i * 9, y - 7 + (i % 2) * 3, SHROOM, { k: 0x4a1424, R: 0xe04038, d: 0xa82838, W: 0xfff4e4, S: 0xfff0d8, s: 0xd8c0a0 }); }
    else if (what === 'stump' || what === 'sign') {
      const art = what === 'stump' ? STUMP : SIGN;
      b.oval(x + art[0].length / 2 + 1, y, art[0].length * 0.6, 1.8, shade, 0.5);
      b.stamp(x, y - art.length + 1, art, { k: wood[0], d: wood[1], r: wood[1], m: wood[2], l: wood[3] });
    } else {
      b.oval(x + 2, y + 3, k * 1.2, 2.4, shade, 0.5);
      crown(b, x, y - Math.round(k * 0.5), k, L.mid.leaf[0], x + 7);
      if (what === 'berry') for (const [dx, dy] of [[-5, -6], [1, -9], [4, -3], [-2, -1]]) b.stamp(x + dx, y + dy, ['Rr', 'rk'], { R: 0xffa0b0, r: 0xe83a5a, k: 0x8a1838 });
    }
  }
}

/** Valla de troncos: `len` tramos desde `x`. */
function fence(b: Board, x: number, y: number, len: number, [k, d, m, l]: Ramp) {
  b.rect(x + 2, y + 1, len * 13, 1, 0x0c1a18, 0.3);
  for (const ry of [y - 9, y - 4]) {
    b.rect(x, ry - 1, len * 13 + 4, 4, k);
    b.rect(x + 1, ry, len * 13 + 2, 1, l);
    b.rect(x + 1, ry + 1, len * 13 + 2, 1, d);
  }
  for (let i = 0; i <= len; i++) {
    const px = x + i * 13;
    b.rect(px, y - 13, 4, 14, k);
    b.rect(px + 1, y - 14, 2, 1, k);
    b.rect(px + 1, y - 13, 2, 13, m);
    b.rect(px + 1, y - 13, 1, 13, l);
  }
}

/** Orilla: espuma en el borde, arena mojada, palmeras, conchas y estrellas de mar. */
function shore(b: Board, top: (x: number) => number, t: Ramp, L: VistaLook) {
  for (let x = 0; x < b.s; x++) {
    const y = Math.round(top(x));
    const foam = Math.round(Math.sin((x / VISTA_W) * TAU * 9) * 1.4 + Math.sin((x / VISTA_W) * TAU * 23) * 0.8);
    b.rect(x, y - 3 + foam, 1, 2, 0xfff2dc);
    b.rect(x, y - 1 + foam, 1, 2, 0xf4b890);
    b.rect(x, y + 1 + foam, 1, 4 - foam, t[0]);
    if (b.speck(x >> 1, 3, 8) > 0.55) b.set(x, y - 5 + foam, 0xffd8b0);
  }
  const r = mulberry32(5);
  for (let i = 0; i < 40; i++) {
    const x = r() * VISTA_W;
    const y = top(x) + 10 + r() * 12;
    if (r() < 0.75) b.rect(x, y, 2 + r() * 8, 1, t[1]);
    else b.stamp(x, y, r() < 0.5 ? ['.w.', 'wpw', 'pwp'] : ['..o..', '.ooo.', 'oooOo', '.oOo.', '.o.o.'], { w: L.near.flowers[2], p: L.near.flowers[1], o: 0xf07a50, O: 0xffb070 });
  }
  for (const [x, h, lean] of [[30, 104, 0.3], [56, 76, -0.22], [292, 84, -0.28], [318, 112, 0.2], [486, 92, 0.26]]) palm(b, x, Math.round(top(x)) + 9, h, lean, x);
}

/** Palmera: tronco curvo a anillos y siete hojas que caen. */
function palm(b: Board, x: number, y: number, h: number, lean: number, seed: number) {
  const r = mulberry32(seed);
  const [k, d, l] = [0x3a1e3a, 0x7a4650, 0xb87a60];
  b.oval(x + 8, y, 15, 2.4, 0x5a3048, 0.45);
  const at = (u: number) => x + lean * h * u * u;
  for (let j = 0; j < h; j++) {
    const cx = Math.round(at(j / h));
    const w = j < 4 ? 6 : j < h * 0.5 ? 4 : 3;
    b.rect(cx - 1, y - j, w + 2, 1, k);
    b.rect(cx, y - j, w, 1, j % 4 === 0 ? k : d);
    if (j % 4 !== 0) b.rect(cx, y - j, w >> 1, 1, l);
  }
  const [cx, cy] = [at(1) + 1, y - h];
  const [e, g0, g1, g2] = [0x241a3c, 0x2c4a50, 0x4a7a58, 0x9ab060];
  const fronds = [-2.9, -2.35, -1.75, -1.2, -0.7, -0.2, 0.25, 3.05].map((a) => ({ a: a + (r() - 0.5) * 0.2, len: 23 + r() * 7 }));
  for (const pass of [0, 1]) for (const f of fronds) {
    let [px, py] = [cx, cy];
    let a = f.a;
    for (let j = 0; j < f.len; j++) {
      px += Math.cos(a);
      py += Math.sin(a) * 0.9;
      // Cae por su peso
      a += (Math.cos(a) >= 0 ? 1 : -1) * 0.052;
      const u = j / f.len;
      const hang = Math.round(Math.sin(Math.min(1, u * 1.15) * Math.PI) * 6) + 1 - (j % 3 === 2 ? 2 : 0);
      if (pass === 0) {
        b.rect(px - 1, py - 2, 3, 1, e);
        for (let q = -1; q <= hang + 1; q++) b.set(px, py + q, e);
      } else {
        b.set(px, py - 1, g2);
        for (let q = 0; q <= hang; q++) b.set(px, py + q, q < 2 ? g1 : g0);
      }
    }
  }
  for (const [dx, dy] of [[-3, 2], [1, 3], [3, 1]]) b.stamp(cx + dx, cy + dy, ['.kk.', 'kBbk', 'kbbk', '.kk.'], { k: e, B: 0xc88a5a, b: 0x8a5040 });
}

/** Nieve: ondas del viento, pinos cargados y rocas con su capa blanca. */
function drifts(b: Board, top: (x: number) => number, upper: (x: number) => number, t: Ramp, r: () => number) {
  for (let i = 0; i < 70; i++) {
    const x = r() * VISTA_W;
    const y = r() < 0.6 ? top(x) + 4 + r() * (upper(x) - top(x) - 6) : 114 + r() * 14;
    const w = 6 + r() * 16;
    b.rect(x, y, w, 1, t[5]);
    b.rect(x + 2, y + 1, w, 1, t[1]);
  }
  const spots = [[22, 40], [44, 30], [176, 34], [286, 44], [306, 32], [440, 38], [498, 30]].map(([x, h]) => ({ x, h, y: Math.round(top(x)) + 6 + (h % 7) }));
  for (const [x, w] of [[104, 9], [232, 7], [378, 10]]) boulder(b, x, Math.round(top(x)) + 12, w, w * 0.8, 0x6a7298, 0x9aa4c4, x, 0xffffff);
  spots.sort((p, q) => p.y - q.y).forEach((o) => pine(b, o.x, o.y, o.h, o.x));
}

/** Una capa del paisaje, de izquierda a derecha y de arriba abajo; el byte de arriba de cada píxel dice lo transparente que es. */
export function vistaPixels(L: VistaLook, layer: VistaLayer): Uint32Array {
  const b = new Board(VISTA_W, vistaRows(L, layer)[1]);
  ({ sky, clouds, far, mid, near })[layer](b, L);
  return b.px;
}
