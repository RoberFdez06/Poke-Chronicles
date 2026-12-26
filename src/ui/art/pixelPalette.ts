// Paleta maestra de los efectos: rampas pintadas a mano (las sombras tiran a morado y azul; las luces, a amarillo y
// blanco). Todo color que se dibuja en el escenario de píxel (pixelStage.ts) acaba en el más parecido de aquí.
import Phaser from 'phaser';
import { typeColor } from '../../data/types';

/** Rampa de seis tonos: contorno, sombra, medio, base, luz y brillo. */
export type Ramp = readonly [number, number, number, number, number, number];
/** Polvo de una rampa: sin el tono 1, que en tierra y roca ensucia. */
export const dustRamp = (R: Ramp): Ramp => [R[0], R[2], R[3], R[4], R[5], R[5]];

export const RAMPS = {
  fuego: [0x3a0a1e, 0x9c1c1e, 0xe0481a, 0xff8a24, 0xffc83c, 0xfff2a0],
  voltio: [0x4a1a10, 0xb0560c, 0xf09a10, 0xffc81e, 0xffe85a, 0xfffbd0],
  hoja: [0x0c2a2a, 0x14603a, 0x2a9040, 0x52be44, 0x98e04e, 0xe0fa8a],
  lima: [0x1a2408, 0x4a6410, 0x80981a, 0xb0c826, 0xdcec50, 0xfafca8],
  agua: [0x0e1440, 0x1e3490, 0x2860d0, 0x3c9cf4, 0x7cd0ff, 0xd0f4ff],
  hielo: [0x1c3060, 0x4478b4, 0x62b4e4, 0x98e0f8, 0xccf6ff, 0xffffff],
  violeta: [0x1a0a38, 0x3c1c78, 0x6438b8, 0x9066ec, 0xc0a0ff, 0xece0ff],
  veneno: [0x240a30, 0x5a1868, 0x922ea0, 0xc454cc, 0xec94f0, 0xffd8ff],
  rosa: [0x3c0a2c, 0x8c1e54, 0xd43a78, 0xff6499, 0xffa4c4, 0xffe0ec],
  hada: [0x5a1440, 0xb4448c, 0xe870b4, 0xff9cd2, 0xffcaea, 0xffffff],
  sangre: [0x2c0818, 0x741220, 0xb42226, 0xe44634, 0xff8258, 0xffd0a0],
  tierra: [0x24140e, 0x54301c, 0x885430, 0xbc8444, 0xe2b66c, 0xf8e4ac],
  piedra: [0x1c1a20, 0x46403e, 0x746a5e, 0xa49880, 0xcec2a4, 0xf2ecd6],
  acero: [0x141a2c, 0x3a4664, 0x647696, 0x98aac8, 0xc8d6ea, 0xffffff],
  noche: [0x08040e, 0x200f2e, 0x40205a, 0x6a3694, 0xb058d8, 0xf0a0ff],
  dragon: [0x14082e, 0x2e1888, 0x4c3ce0, 0x5c86ff, 0x74d8ff, 0xe8fcff],
  viento: [0x2a2a5c, 0x5e68b4, 0x90a2ec, 0xb8ccff, 0xdeecff, 0xffffff],
  crema: [0x4a3a34, 0x907e6a, 0xc8ba9c, 0xeee4c8, 0xfffae6, 0xffffff],
  humo: [0x1a1622, 0x342c40, 0x544a60, 0x7c7088, 0xa89cb0, 0xd4ccd8],
} as const satisfies Record<string, Ramp>;

export const TYPE_RAMP: Readonly<Record<string, Ramp>> = {
  fire: RAMPS.fuego, water: RAMPS.agua, electric: RAMPS.voltio, grass: RAMPS.hoja, ice: RAMPS.hielo, fighting: RAMPS.sangre,
  poison: RAMPS.veneno, ground: RAMPS.tierra, flying: RAMPS.viento, psychic: RAMPS.rosa, bug: RAMPS.lima, rock: RAMPS.piedra,
  ghost: RAMPS.violeta, dragon: RAMPS.dragon, dark: RAMPS.noche, steel: RAMPS.acero, fairy: RAMPS.hada, normal: RAMPS.crema,
};

const BY_COLOR = new Map<number, string>(Object.keys(TYPE_RAMP).map((t) => [typeColor(t), t]));
/** Tipo al que pertenece un color de los de `typeColor` (los efectos reciben el color; con esto saben de qué materia son). */
export const typeOfColor = (c: number): string | undefined => BY_COLOR.get(c);

type Lab = readonly [number, number, number];
const linear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
/** OKLab: la distancia entre dos colores se parece a la que ve el ojo. */
function lab(r: number, g: number, b: number): Lab {
  const [R, G, B] = [linear(r / 255), linear(g / 255), linear(b / 255)];
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
const rgb = (c: number) => [(c >> 16) & 255, (c >> 8) & 255, c & 255] as const;

interface Tone { rgb: readonly [number, number, number]; lab: Lab; out: readonly [number, number, number] }
let tones: Tone[] | undefined;
const allTones = () => (tones ??= Object.values(RAMPS).flatMap((ramp) => ramp.map((c): Tone => ({ rgb: rgb(c), lab: lab(...rgb(c)), out: rgb(ramp[0]) }))));

function nearest(r: number, g: number, b: number): Tone {
  const p = lab(r, g, b);
  let best = allTones()[0];
  let bd = Infinity;
  for (const e of allTones()) {
    const d = (p[0] - e.lab[0]) ** 2 + 2.4 * ((p[1] - e.lab[1]) ** 2 + (p[2] - e.lab[2]) ** 2);
    if (d < bd) {
      bd = d;
      best = e;
    }
  }
  return best;
}

const ramps = new Map<number, Ramp>();
/** Rampa para un color cualquiera: la de su tipo o la que tiene el tono más parecido. */
export function rampFor(color: number): Ramp {
  const type = typeOfColor(color);
  if (type) return TYPE_RAMP[type];
  let r = ramps.get(color);
  if (!r) {
    const p = lab(...rgb(color));
    let bd = Infinity;
    // Manda el tono de su cuerpo (medio y base): por la luz, un cian acabaría en la del dragón y el oro en la del fuego
    for (const cand of Object.values(RAMPS)) for (const c of cand.slice(2, 4)) {
      const q = lab(...rgb(c));
      const d = 0.2 * (p[0] - q[0]) ** 2 + 2.4 * ((p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2);
      if (d < bd) {
        bd = d;
        r = cand;
      }
    }
    ramps.set(color, r!);
  }
  return r!;
}

let cached: { game: Phaser.Game; tex: Phaser.Renderer.WebGL.Wrappers.WebGLTextureWrapper } | undefined;
/** Tabla de color 32 × 32 × 32 para el shader: en la mitad de arriba, el tono de la paleta; en la de abajo, su contorno. */
export function paletteTexture(sc: Phaser.Scene): Phaser.Renderer.WebGL.Wrappers.WebGLTextureWrapper {
  if (cached?.game === sc.game) return cached.tex;
  const px = new Uint8Array(1024 * 64 * 4);
  for (let g = 0; g < 32; g++) for (let b = 0; b < 32; b++) for (let r = 0; r < 32; r++) {
    const e = nearest((r * 255) / 31, (g * 255) / 31, (b * 255) / 31);
    const x = b * 32 + r;
    px.set([...e.rgb, 255], (g * 1024 + x) * 4);
    px.set([...e.out, 255], ((g + 32) * 1024 + x) * 4);
  }
  const { gl } = sc.sys.renderer as Phaser.Renderer.WebGL.WebGLRenderer;
  const tex = (sc.sys.renderer as Phaser.Renderer.WebGL.WebGLRenderer).createTexture2D(0, gl.NEAREST, gl.NEAREST, gl.CLAMP_TO_EDGE, gl.CLAMP_TO_EDGE, gl.RGBA, px as never, 1024, 64, false, false, false);
  cached = { game: sc.game, tex };
  return tex;
}
