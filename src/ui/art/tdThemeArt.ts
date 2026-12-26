// Niveles temáticos de la Defensa de torres: insignia de cada uno de los 18 tipos y ambiente animado (almas y niebla,
// brasas, copos, burbujas, chispas, hojas…). El suelo y el terreno del tipo son de tdGround.ts y los obstáculos, de
// tdThings.ts. Con pocos efectos (lowFx) queda quieto. La lógica es src/data/towerDefense/themes.ts y variants.ts.
import Phaser from 'phaser';
import { lowFx, pixOval } from '../theme';
import { lightOf } from './pixelFx';
import { glyphColors, TYPE_GLYPH } from './typeGlyph';
import { TYPE_FX } from './typeFx';
import type { MapGeom } from './tdArt';

type G = Phaser.GameObjects.Graphics;
const OUT = 0x18202c;
const P = 3;
const snap = (v: number) => Math.round(v / P) * P;
const px = (g: G, c: number, x: number, y: number, w = P, h = P, a = 1) => g.fillStyle(c, a).fillRect(snap(x), snap(y), w, h);

export const typeIconKey = (type: string) => `td-type-${type}`;

/** Insignias 11x11 de los 18 tipos (una vez por escena). */
export function bakeTypeIcons(scene: Phaser.Scene) {
  for (const [type, rows] of Object.entries(TYPE_GLYPH)) {
    const key = typeIconKey(type);
    if (scene.textures.exists(key)) continue;
    const { fill, w, d } = glyphColors(type);
    const g = scene.make.graphics({}, false);
    const dot = (c: number, x: number, y: number) => g.fillStyle(c, 1).fillRect(x, y, 1, 1);
    for (let x = 2; x <= 8; x++) {
      dot(OUT, x, 0);
      dot(OUT, x, 10);
    }
    for (let y = 2; y <= 8; y++) {
      dot(OUT, 0, y);
      dot(OUT, 10, y);
    }
    for (const [x, y] of [[1, 1], [9, 1], [1, 9], [9, 9]]) dot(OUT, x, y);
    for (let y = 1; y <= 9; y++) for (let x = 1; x <= 9; x++) if (!((x === 1 || x === 9) && (y === 1 || y === 9))) dot(fill, x, y);
    for (let x = 2; x <= 8; x++) dot(lightOf(fill), x, 1);
    rows.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) if (row[x] !== '.') dot(row[x] === 'W' ? w : d, x + 2, y + 2);
    });
    g.generateTexture(key, 11, 11);
    g.destroy();
    scene.textures.get(key).setFilter(Phaser.Textures.FilterMode.NEAREST);
  }
}

/** Insignia del tipo como imagen escalada sin suavizar. */
export const typeIcon = (scene: Phaser.Scene, x: number, y: number, type: string, scale = 2) =>
  scene.add.image(x, y, typeIconKey(TYPE_GLYPH[type] ? type : 'normal')).setScale(scale);

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const fxColors = (type: string) => (TYPE_FX[type] ?? TYPE_FX.normal).colors;

// --- Suelo ---

// --- Terreno propio de cada tipo ---

// --- Obstáculos ---

// --- Ambiente ---

/** Motas del ambiente (fijas por mapa: posición, fase y velocidad). */
export interface Mote {
  x: number;
  y: number;
  phase: number;
  speed: number;
}

export function pickMotes(seed: number, geo: MapGeom, w: number, h: number, n = 22): Mote[] {
  const r = rng(seed);
  return Array.from({ length: n }, () => ({ x: geo.ox + r() * w, y: geo.oy + r() * h, phase: r() * 10, speed: 0.6 + r() * 0.8 }));
}

/** Cómo se mueve el ambiente de cada tipo. */
type Motion = 'sube' | 'cae' | 'deriva' | 'parpadea';
const MOTION: Readonly<Record<string, Motion>> = {
  normal: 'deriva', fire: 'sube', water: 'sube', electric: 'parpadea', grass: 'deriva', ice: 'cae', fighting: 'deriva', poison: 'sube',
  ground: 'deriva', flying: 'deriva', psychic: 'parpadea', bug: 'parpadea', rock: 'cae', ghost: 'sube', dragon: 'sube', dark: 'sube',
  steel: 'parpadea', fairy: 'parpadea',
};
/** Tipos con niebla baja que se mueve (fantasma: niebla y almas). */
const FOG: Readonly<Record<string, number>> = { ghost: 0x9a80d0, dark: 0x3a3040, poison: 0x8a5aa8, psychic: 0xf0a0c8 };

/**
 * Ambiente animado del tipo tema (sobre el suelo, debajo de torres y enemigos): niebla baja y almas que suben en
 * Fantasma, brasas en Fuego, copos en Hielo, burbujas en Agua y Veneno, chispas en Eléctrico, luciérnagas en Bicho,
 * destellos en Hada y Acero… Las almas también salen de la Niebla de almas del camino.
 */
export function drawThemeAmbient(g: G, type: string, motes: readonly Mote[], area: { x: number; y: number; w: number; h: number }, t: number, soulCells: readonly { x: number; y: number }[] = []) {
  if (lowFx()) return;
  const fog = FOG[type];
  if (fog !== undefined) {
    for (let i = 0; i < 6; i++) {
      const bx = area.x + ((i * 211 + t / 55) % (area.w + 200)) - 100;
      const by = area.y + 40 + ((i * 137) % Math.max(1, area.h - 80));
      g.fillStyle(fog, 0.1).fillRect(snap(bx), snap(by), 150, 15).fillRect(snap(bx) + 30, snap(by) - 9, 90, 9);
    }
  }
  const [c1, c2, c3] = fxColors(type);
  const mo = MOTION[type] ?? 'deriva';
  for (const m of motes) {
    const k = ((t / 1000) * m.speed * 0.25 + m.phase) % 1;
    let x = m.x;
    let y = m.y;
    let a = 0.8;
    if (mo === 'sube') {
      y = m.y - k * 60;
      x = m.x + Math.sin(k * 6 + m.phase) * 6;
      a = 0.9 * (1 - k);
    } else if (mo === 'cae') {
      y = m.y + k * 60 - 30;
      x = m.x + Math.sin(k * 5 + m.phase) * 8;
      a = 0.9 * Math.min(1, (1 - k) * 2);
    } else if (mo === 'deriva') {
      x = m.x + Math.sin(t / 1400 * m.speed + m.phase) * 14;
      y = m.y + Math.cos(t / 1800 * m.speed + m.phase) * 6;
      a = 0.6;
    } else {
      a = Math.max(0, Math.sin(t / 300 * m.speed + m.phase * 3)) * 0.95;
    }
    if (a <= 0.05 || x < area.x || y < area.y || x > area.x + area.w - P || y > area.y + area.h - P) continue;
    if (type === 'ghost') {
      drawSoul(g, x, y, a);
      continue;
    }
    const col = [c1, c2, c3][Math.floor(m.phase) % 3];
    px(g, col, x, y, P, P, a);
    if (mo === 'parpadea' && a > 0.7) {
      px(g, 0xffffff, x - P, y, P, P, a * 0.5);
      px(g, 0xffffff, x + P, y, P, P, a * 0.5);
      px(g, 0xffffff, x, y - P, P, P, a * 0.5);
      px(g, 0xffffff, x, y + P, P, P, a * 0.5);
    } else if (type === 'ice') px(g, 0xffffff, x + P, y + P, P, P, a * 0.7);
  }
  // Almas que suben de la niebla de almas del camino
  soulCells.forEach((c, i) => {
    const k = ((t / 2400) + i * 0.37) % 1;
    drawSoul(g, c.x + Math.sin(k * 7 + i) * 5, c.y + 10 - k * 34, 0.8 * (1 - k));
  });
}

/** Alma: fantasmita blanco-morado de 3x4 píxeles con ojos. */
function drawSoul(g: G, x: number, y: number, a: number) {
  px(g, 0xe8e0ff, x - P, y - P * 2, P * 3, P * 3, a);
  px(g, 0xe8e0ff, x - P, y + P, P, P, a);
  px(g, 0xe8e0ff, x + P, y + P, P, P, a);
  px(g, 0x3a2a5a, x - P, y - P, P, P, a);
  px(g, 0x3a2a5a, x + P, y - P, P, P, a);
  pixOval(g.fillStyle(0xa080ff, 0.12 * a), x + 1, y, 18, 18, P);
}
