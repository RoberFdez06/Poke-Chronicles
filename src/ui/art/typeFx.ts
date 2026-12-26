// Efectos por tipo, en píxel: los proyectiles (con 4 fotogramas), el rastro que dejan, el golpe y las bocanadas de los
// estados. Los dibujos salen de motifArt.ts (la materia de cada tipo) y burstArt.ts (los golpes).
//
// Uso (en GameScene):
//   bakeProjectiles(this);                             // una vez en create()
//   typeTrail(this, shot.x, shot.y, 'fire');           // cada ~60 ms mientras vuela un poder
//   typeImpact(this, enemy.x, enemy.y, 'fire', 1.5);   // al golpear (escala opcional)
//   statusPuff(this, enemy.x, enemy.y, 'burn');        // cada ~300 ms mientras dura un estado
import Phaser from 'phaser';
import type { Look } from '../../data/moveSignatures';
import { lowFx } from '../theme';
import { lick } from './beamArt';
import { burst } from './burstArt';
import { bolt, boltLine, cloud, glint, GPen, RasterPen, strip, TPen } from './cel';
import { drawMotif, FRAMES } from './motifArt';
import { FRAME } from './pixelFx';
import { dustRamp, RAMPS, TYPE_RAMP } from './pixelPalette';
import { onStage, stageGraphics } from './pixelStage';

/** Colores de cada tipo (por nombre en inglés de PokeAPI). `rise`: su materia sube en vez de caer. */
export const TYPE_FX: Record<string, { colors: number[]; rise?: boolean }> = {
  fire: { colors: [0xff5a1f, 0xffa62b, 0xfff06a], rise: true },
  water: { colors: [0x3d8fd6, 0x7cc6ff, 0xffffff] },
  electric: { colors: [0xffe14a, 0xfff6b0, 0xffffff] },
  grass: { colors: [0x48a848, 0x88d870, 0x2f7a32] },
  ice: { colors: [0xbfeaff, 0xffffff, 0x7cc6ff] },
  poison: { colors: [0xa040c0, 0xd080f0, 0x6a2080], rise: true },
  ground: { colors: [0xc8a060, 0xa07840, 0xe0c890] },
  rock: { colors: [0x9a8a60, 0x6e6040, 0xc0b080] },
  fairy: { colors: [0xff9ad0, 0xffd0f0, 0xffffff], rise: true },
  ghost: { colors: [0x705898, 0xa08ad0, 0x3a2a5a], rise: true },
  psychic: { colors: [0xf95587, 0xff9ab8, 0xffffff] },
  dark: { colors: [0x3a3040, 0x5a4a60, 0x201820], rise: true },
  dragon: { colors: [0x6f35fc, 0xa080ff, 0xd0c0ff], rise: true },
  steel: { colors: [0xb8b8d0, 0xe0e0f0, 0x8888a8] },
  flying: { colors: [0xa98ff3, 0xd8ccff, 0xffffff] },
  fighting: { colors: [0xc22e28, 0xff7a50, 0xffd0a0] },
  bug: { colors: [0xa6b91a, 0xd0e050, 0x707c10] },
  normal: { colors: [0xd8d8c8, 0xffffff, 0xa8a878] },
};
const WHITE = 0xffffff;
const known = (type: string) => (TYPE_FX[type] ? type : 'normal');

/** Estado → tipo cuyo efecto usa (los estados de STATUS_EFFECTS). */
const STATUS_TYPE: Record<string, string> = {
  burn: 'fire', poison: 'poison', freeze: 'ice', paralysis: 'electric', soak: 'water', drain: 'grass',
  confuse: 'psychic', knockback: 'fighting', fear: 'dark', weaken: 'fairy',
};

/* ───────────── Partículas ───────────── */

interface Bit {
  x: number; y: number; vx: number; vy: number; g: number; r: number; t0: number; ms: number; type: string; seed: number;
  /** Qué es: un trozo de materia, una bocanada, una llamita, una raya, un destello o un golpe entero. */
  k: 'motif' | 'puff' | 'flame' | 'line' | 'glint' | 'burst';
  motif?: Look;
  rot: number;
  spin: number;
}
interface Swarm { g: Phaser.GameObjects.Graphics; list: Bit[] }
const swarms = new WeakMap<Phaser.Scene, Map<number, Swarm>>();

/** Todas las partículas de una escena a la misma altura comparten un solo Graphics, que cambia de fotograma a la vez. */
function swarm(sc: Phaser.Scene, depth: number): Bit[] {
  let map = swarms.get(sc);
  if (!map) {
    map = new Map();
    swarms.set(sc, map);
    sc.events.once(Phaser.Scenes.Events.SHUTDOWN, () => swarms.delete(sc));
  }
  const key = Math.round(depth * 2) / 2;
  let s = map.get(key);
  if (!s?.g.active) {
    const made: Swarm = { g: stageGraphics(sc, key), list: [] };
    s = made;
    map.set(key, made);
    const ev = sc.time.addEvent({ delay: FRAME, loop: true, callback: () => (made.g.active ? paint(sc, made) : ev.remove()) });
  }
  return s.list;
}
function paint(sc: Phaser.Scene, s: Swarm) {
  if (!s.list.length) return void s.g.clear();
  const now = sc.time.now;
  s.list = s.list.filter((b) => now - b.t0 < b.ms);
  const p = new GPen(s.g.clear());
  for (const b of s.list) {
    const u = Math.max(0, now - b.t0) / b.ms;
    const t = Math.max(0, now - b.t0) / 1000;
    const drag = 1 - Math.exp(-4 * t);
    const x = b.x + (b.vx * drag) / 4;
    const y = b.y + (b.vy * drag) / 4 + 0.5 * b.g * t * t;
    const R = TYPE_RAMP[b.type] ?? RAMPS.crema;
    if (b.k === 'burst') {
      burst(new TPen(p, b.x, b.y), b.type, u, b.r, b.seed, R);
      continue;
    }
    const r = b.r * (u < 0.15 ? 0.7 + u * 2 : 1 - ((u - 0.15) / 0.85) ** 1.7);
    if (r < 0.9) continue;
    if (b.k === 'puff') cloud(p, [{ x, y, r, h: 1.05 - u * 1.15 }], b.type === 'ground' || b.type === 'rock' ? dustRamp(R) : R, -0.35, -0.5);
    else if (b.k === 'flame') {
      const ph = b.seed + Math.floor(u * 9) * 1.3;
      lick(p, x, y + r * 0.6, -Math.PI / 2 + Math.sin(ph) * 0.35, r * 2.5, r * 0.62, R, ph, u < 0.3 ? 5 : u < 0.65 ? 4 : 3);
      if (u > 0.3 && r > 3) p.ball(x + Math.sin(ph) * r, y - r * 2.4, 1.6, 1.6, R[3]);
    } else if (b.k === 'line') {
      const l = b.r * 5 * (1 - u);
      const [c, sn] = [Math.cos(b.rot), Math.sin(b.rot)];
      if (b.type === 'electric') bolt(p, boltLine(x, y, x - c * l, y - sn * l, l * 0.2, b.seed + Math.floor(u * 6), r * 0.32, 0.2), R);
      else strip(p, [[x, y, 0.3], [x - c * l * 0.3, y - sn * l * 0.3, r * 0.45], [x - c * l, y - sn * l, 0.2]], u < 0.5 ? R[5] : R[4]);
    } else if (b.k === 'glint') {
      glint(p, x, y, r * 1.5, R[4], b.spin * t * 0.3, 0.3);
      glint(p, x, y, r, WHITE, b.spin * t * 0.3, 0.3);
    } else drawMotif(p, b.motif, b.type, x, y, r, b.rot + b.spin * t, Math.floor(u * 10 + b.seed), b.seed, R);
  }
}
let count = 0;
const bit = (sc: Phaser.Scene, depth: number, b: Partial<Bit> & Pick<Bit, 'x' | 'y' | 'type' | 'k' | 'r' | 'ms'>) =>
  swarm(sc, depth).push({ vx: 0, vy: 0, g: 0, rot: 0, spin: 0, seed: (count = (count + 1) % 997), t0: sc.time.now, ...b });

/** Con qué se queda atrás cada tipo: humo o brasa, trozo suelto, chispazo o raya de velocidad. */
const TRAIL: Readonly<Record<string, { k: Bit['k']; motif?: Look; r: number; g?: number; vy?: number }>> = {
  fire: { k: 'flame', r: 6, vy: -34 }, dragon: { k: 'flame', r: 6, vy: -26 }, ghost: { k: 'flame', r: 6, vy: -26 }, dark: { k: 'flame', r: 6, vy: -20 },
  ground: { k: 'puff', r: 7, vy: -12 }, rock: { k: 'puff', r: 7, vy: -10 }, poison: { k: 'motif', motif: 'burbujas', r: 5, vy: -30 }, water: { k: 'motif', motif: 'gotas', r: 4.5, g: 240 },
  electric: { k: 'line', r: 5 }, grass: { k: 'motif', motif: 'hojas', r: 6, g: 60 }, bug: { k: 'line', r: 4 }, ice: { k: 'motif', motif: 'rombo', r: 5, g: 70 },
  fairy: { k: 'motif', r: 6, vy: -18 }, psychic: { k: 'glint', r: 5.5 }, steel: { k: 'line', r: 4 }, fighting: { k: 'line', r: 5 }, flying: { k: 'line', r: 5 }, normal: { k: 'motif', motif: 'estrellas', r: 5, g: 40 },
};

/** Los cortes y lo que da vueltas solo dejan rayas: ni un hueso levanta polvo ni una cuchilla suelta gotas. */
const CLEAN = new Set<Look>(['luna', 'zarpas', 'hueso', 'engranajes']);

/** Una partícula detrás de un disparo de ese tipo: se queda atrás y se deshace. `look`: el dibujo del disparo. */
export function typeTrail(scene: Phaser.Scene, x: number, y: number, type0: string, scale = 1, depth = 6, look?: Look) {
  const type = known(type0);
  const w = look && CLEAN.has(look) ? TRAIL.steel : TRAIL[type];
  bit(scene, depth, {
    x: x + Phaser.Math.Between(-6, 6), y: y + Phaser.Math.Between(-6, 6), type, k: w.k, motif: w.motif, r: w.r * scale * (0.8 + Math.random() * 0.5), ms: 380,
    vx: Phaser.Math.Between(-30, 30), vy: (w.vy ?? 0) * 2 + Phaser.Math.Between(-16, 16), g: w.g ?? 0, rot: Math.random() * Math.PI * 2, spin: Phaser.Math.Between(-5, 5),
  });
}

/** Golpe de ese tipo: con `count` ≥ 5, su explosión en pequeño; si es un roce, unos trocitos. */
export function typeImpact(scene: Phaser.Scene, x: number, y: number, type0: string, scale = 1, count = 9, depth = 7) {
  const type = known(type0);
  if (count >= 5) bit(scene, depth, { x, y, type, k: 'burst', r: 30 * scale + count * 0.6, ms: 300 + 90 * scale });
  const w = TRAIL[type];
  const n = lowFx() ? 2 : count >= 5 ? Math.min(5, Math.round(count / 3)) : count;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + Math.random() * 0.8;
    const v = (170 + Math.random() * 170) * scale;
    bit(scene, depth, { x, y, type, k: w.k === 'puff' || w.k === 'flame' ? 'motif' : w.k, motif: w.motif, r: w.r * Math.max(0.7, scale) * 0.95, ms: 340 + Math.random() * 160, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, g: TYPE_FX[type].rise ? -60 : 260, rot: a, spin: Phaser.Math.Between(-9, 9) });
  }
}

/** Una bocanada del estado (quemado, envenenado, congelado…) sobre un enemigo. */
export function statusPuff(scene: Phaser.Scene, x: number, y: number, status: string, scale = 1, depth = 7) {
  const type = known(STATUS_TYPE[status] ?? status);
  const w = TRAIL[type];
  for (let i = 0; i < 2; i++) bit(scene, depth, {
    x: x + Phaser.Math.Between(-18, 18), y: y + Phaser.Math.Between(-8, 8), type, k: w.k, motif: w.motif, r: w.r * scale * 1.1, ms: 520, t0: scene.time.now + i * 90,
    vy: -70 - Math.random() * 40, vx: Phaser.Math.Between(-14, 14), rot: w.k === 'line' ? -Math.PI / 2 : type === 'fire' ? -Math.PI / 2 : Math.random() * 6, spin: type === 'fire' ? 0 : Phaser.Math.Between(-3, 3),
  });
}

/* ───────────── Proyectiles ───────────── */

/** Cómo se orienta al volar: apunta hacia donde va, gira sobre sí mismo o se queda derecho. */
export type ProjMode = 'aim' | 'spin' | 'still';
const MOTIF_MODE: Partial<Record<Look, ProjMode>> = {
  hueso: 'spin', copos: 'spin', terrones: 'spin', rocas: 'spin', engranajes: 'spin', estrellas: 'spin', espiral: 'spin',
  burbujas: 'still', ojo: 'still', corazones: 'still', anillo: 'still', runa: 'still', notas: 'still',
};
const TYPE_MODE: Readonly<Record<string, ProjMode>> = { ground: 'spin', rock: 'spin', steel: 'spin', normal: 'spin', electric: 'still', psychic: 'still', fairy: 'still' };

/** Textura del proyectil de un tipo; con `look`, la del motivo de su ataque (garras, luna, corazón…). */
export const projKey = (type: string, look?: Look) => `proj-${known(type)}${look ? `~${look}` : ''}`;
/** Tipo y motivo de una textura de proyectil. */
export const projOf = (key: string): { type: string; look?: Look } => {
  const [type, look] = key.slice(5).split('~');
  return { type, look: look as Look | undefined };
};
export const projMode = (type: string, look?: Look): ProjMode => (look ? (MOTIF_MODE[look] ?? 'aim') : (TYPE_MODE[known(type)] ?? 'aim'));
/** Ángulo (radianes) del dibujo para un proyectil que va en dirección `a`. */
export const projRotation = (type: string, a: number, look?: Look): number => (projMode(type, look) === 'aim' ? a : 0);

/**
 * El dibujo mide 48 × 48 (la forma, 17, con sitio para su cola) y se pone a `PROJ_FIT` de la escala que pida la partida.
 * `fitProjectile` deja el cuerpo de colisión exactamente como siempre (10 × 10 a la escala original).
 */
export const PROJ_FIT = 0.75;
const BOX = 48;
const DENS = 3;
/** Radio del dibujo, en unidades de su textura. */
const PROJ_R = 8.5;

/** Ajusta (una sola vez) escala y cuerpo de un proyectil recién creado con `projKey` y lo mete en el escenario de píxel. */
export function fitProjectile(s: Phaser.Physics.Arcade.Sprite) {
  if (s.getData('pfit') || !s.texture.key.startsWith('proj-')) return;
  s.setData('pfit', true);
  s.setScale(s.scaleX * PROJ_FIT, s.scaleY * PROJ_FIT);
  (s.body as Phaser.Physics.Arcade.Body | null)?.setSize(10 / PROJ_FIT, 10 / PROJ_FIT, true);
  onStage(s);
}
/** Radio visible de un proyectil en pantalla. */
export const projRadius = (s: { scaleX: number }) => PROJ_R * s.scaleX;
/** Pasa al fotograma que toca a los `t` ms de vuelo. */
export function flap(s: Phaser.GameObjects.Sprite | Phaser.GameObjects.Image, t: number) {
  const f = Math.floor(t / 75) % FRAMES;
  if (s.frame.name !== String(f)) s.setFrame(f, false, false);
}

/** Dibuja (una vez) la textura de un proyectil, con sus fotogramas. Devuelve su clave. */
export function bakeProjectile(scene: Phaser.Scene, type: string, look?: Look): string {
  const key = projKey(type, look);
  if (scene.textures.exists(key)) return key;
  // Sin WebGL no hay escenario de píxel que lo reduzca: se dibuja ya a su tamaño
  const dens = scene.sys.renderer.type === Phaser.WEBGL ? DENS : 1;
  const S = BOX * dens;
  const pen = new RasterPen(S * FRAMES, S, dens);
  for (let f = 0; f < FRAMES; f++) drawMotif(pen, look, known(type), BOX * (f + 0.5), BOX / 2, PROJ_R, 0, f, 3);
  const t = scene.textures.createCanvas(key, S * FRAMES, S);
  if (!t) return key;
  t.context.putImageData(new ImageData(pen.px as unknown as Uint8ClampedArray<ArrayBuffer>, S * FRAMES, S), 0, 0);
  t.refresh();
  t.setFilter(Phaser.Textures.FilterMode.LINEAR);
  for (let f = 0; f < FRAMES; f++) {
    const fr = t.add(String(f), 0, f * S, 0, S, S);
    if (!fr) continue;
    const { u0, v0, u1, v1 } = fr;
    fr.setSize(BOX, BOX);
    Object.assign(fr, { u0, v0, u1, v1 });
  }
  t.firstFrame = '0';
  return key;
}

/** Los de todos los tipos, al empezar; los de cada motivo se dibujan la primera vez que se lanzan. */
export function bakeProjectiles(scene: Phaser.Scene) {
  for (const type of Object.keys(TYPE_FX)) bakeProjectile(scene, type);
}
