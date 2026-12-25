// Baldosas pixel art de cada bioma: suelo y pared, para repetir con TileSprite (los obstáculos están en obstacles.ts).
// Se generan por código con los colores del bioma, así cualquier bioma nuevo tiene arte sin dibujarlo a mano.
import Phaser from 'phaser';
import { FLOOR_ART, floorPixels, isPaintedFloor } from './floorArt';
import { tileTexture } from './pixTexture';

/** Lo mínimo que hace falta de un bioma (coincide con `Biome` de src/level/biomes.ts). */
export interface BiomeLook {
  id: string;
  colors: { floor: number; wall: number; rock: number; rockTop: number; bush: number; puddle: number; hole: number };
}

export type TilePart = 'floor' | 'wall';
export const TILE = 32;
const tileKey = (biomeId: string, part: TilePart) => `tile-${biomeId}-${part}`;

/** Aclara (f > 0) u oscurece (f < 0) un color. */
export function shade(c: number, f: number): number {
  const ch = (v: number) => Math.max(0, Math.min(255, Math.round(f >= 0 ? v + (255 - v) * f : v * (1 + f))));
  return (ch((c >> 16) & 255) << 16) | (ch((c >> 8) & 255) << 8) | ch(c & 255);
}

function rngFor(seed: string) {
  let a = 0;
  for (let i = 0; i < seed.length; i++) a = (Math.imul(a, 31) + seed.charCodeAt(i)) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type G = Phaser.GameObjects.Graphics;
const px = (g: G, c: number, x: number, y: number, w = 1, h = 1) => g.fillStyle(c, 1).fillRect(x, y, w, h);

/** Lado de la textura del suelo (se repite cada 160 px en pantalla: casa con las salas de 800x480 y la vista de 960x640). */
export const FLOOR_TEX = 128;
/**
 * Las losas irregulares (cueva, volcán, cumbre) usan una textura del doble (se repite cada 320 px): con 128 la misma
 * losa con su veta de lava volvía cada 160 px y se notaba. El suelo se pinta alineado al mundo (GameScene), así que
 * no hay costura donde se juntan dos trozos de suelo.
 */
const BIG_FLOOR: Record<string, true> = { cueva: true, volcan: true, cumbre: true };
export function floorTexSize(biomeId: string): number {
  // Hierba, ciénaga, nieve y arena se pintan aparte (floorArt.ts), también con la baldosa grande
  return isPaintedFloor(biomeId) ? FLOOR_ART : BIG_FLOOR[biomeId] ? FLOOR_TEX * 2 : FLOOR_TEX;
}
/** Lado de la textura de la pared. */
export const WALL_TEX = 64;

/** Rectángulo que da la vuelta por los bordes de la textura (para que se repita sin cortes). */
function wrapRect(g: G, c: number, x: number, y: number, w: number, h: number, S: number, a = 1) {
  for (const dx of [0, -S]) for (const dy of [0, -S]) {
    const xx = x + dx;
    const yy = y + dy;
    if (xx + w <= 0 || yy + h <= 0 || xx >= S || yy >= S) continue;
    g.fillStyle(c, a).fillRect(xx, yy, w, h);
  }
}

/**
 * Losas o adoquines irregulares en filas (cueva, volcán, cumbre, ciudad): cada piedra con luz arriba, sombra abajo,
 * esquinas comidas y junta oscura. Devuelve las juntas por si el bioma quiere rellenarlas (lava, musgo…).
 */
function drawStones(g: G, r: () => number, S: number, rowH: number, minW: number, maxW: number, base: number, gap: number, opt: { bevel?: number; jitter?: number; offset?: boolean; split?: boolean } = {}) {
  const joints: [number, number, number, number][] = [];
  const bevel = opt.bevel ?? 2;
  g.fillStyle(gap, 1).fillRect(0, 0, S, S);
  for (let y = 0, row = 0; y < S; y += rowH, row++) {
    let x = opt.offset ? (row % 2) * Math.floor(maxW / 2) : Math.floor(r() * maxW);
    const end = x + S;
    while (x < end) {
      let w = minW + Math.floor((r() * (maxW - minW)) / 2) * 2;
      if (end - x - w < minW) w = end - x;
      const one = (sx: number, sy: number, sw: number, sh: number) => {
        // Losas sueltas: a veces una piedra grande se parte en dos (arriba y abajo, o lado a lado)
        if (opt.split && sh >= 24 && r() < 0.45) {
          one(sx, sy, sw, sh / 2);
          one(sx, sy + sh / 2, sw, sh / 2);
          return;
        }
        if (opt.split && sw >= 28 && r() < 0.3) {
          const cut = 10 + Math.floor((r() * (sw - 20)) / 2) * 2;
          one(sx, sy, cut, sh);
          one(sx + cut, sy, sw - cut, sh);
          return;
        }
        const tone = shade(base, (r() - 0.5) * (opt.jitter ?? 0.1));
        wrapRect(g, tone, sx + 1, sy + 1, sw - 2, sh - 2, S);
        wrapRect(g, shade(tone, 0.2), sx + 2, sy + 1, sw - 4, bevel, S);
        wrapRect(g, shade(tone, -0.18), sx + 2, sy + sh - 1 - bevel, sw - 4, bevel, S);
        wrapRect(g, shade(tone, 0.1), sx + 1, sy + 2, bevel, sh - 4, S);
        // Esquinas comidas: la piedra se ve redondeada
        for (const [cx, cy] of [[sx + 1, sy + 1], [sx + sw - 2, sy + 1], [sx + 1, sy + sh - 2], [sx + sw - 2, sy + sh - 2]]) wrapRect(g, gap, cx, cy, 1, 1, S);
        // Motas y algún desconchón
        for (let k = 0; k < 2 + Math.floor((sw * sh) / 400); k++) wrapRect(g, shade(tone, r() < 0.5 ? -0.12 : 0.12), sx + 3 + Math.floor(r() * (sw - 6)), sy + 3 + Math.floor(r() * (sh - 6)), 2, 2, S);
        joints.push([sx, sy, sw, sh]);
      };
      one(x % S, y, w, rowH);
      x += w;
    }
  }
  return joints;
}

/**
 * Losas irregulares sin filas (cueva, volcán, cumbre): cada losa es la zona más cercana a un punto sembrado al azar
 * (Voronoi que da la vuelta por los bordes), en bloques de 2 px. Luz en el canto de arriba, sombra en el de abajo y
 * junta oscura. Con `lava` > 0, esa parte de las juntas brilla como lava. Devuelve el centro de cada losa.
 */
function drawFlagstones(g: G, r: () => number, S: number, n: number, base: number, gap: number, opt: { jitter?: number; lava?: number } = {}) {
  const seeds: { x: number; y: number; tone: number }[] = [];
  // Puntos repartidos sin rejilla: se descartan los que caen demasiado cerca de otro
  for (let tries = 0; seeds.length < n && tries < 400; tries++) {
    const x = r() * S;
    const y = r() * S;
    const near = seeds.some((p) => {
      const dx = Math.min(Math.abs(p.x - x), S - Math.abs(p.x - x));
      const dy = Math.min(Math.abs(p.y - y), S - Math.abs(p.y - y));
      return dx * dx + dy * dy < (S * S) / (n * 2.2);
    });
    if (!near) seeds.push({ x, y, tone: shade(base, (r() - 0.5) * (opt.jitter ?? 0.1)) });
  }
  // Qué juntas llevan lava: por pareja de losas vecinas
  const hot = (a: number, c: number) => {
    const k = Math.min(a, c) * 31 + Math.max(a, c);
    return ((Math.imul(k, 2654435761) >>> 0) % 1000) / 1000 < (opt.lava ?? 0);
  };
  const wd = (a: number, c: number) => {
    let d = c - a;
    if (d > S / 2) d -= S;
    if (d < -S / 2) d += S;
    return d;
  };
  for (let y = 1; y < S; y += 2) for (let x = 1; x < S; x += 2) {
    let i1 = 0;
    let i2 = 0;
    let d1 = Infinity;
    let d2 = Infinity;
    seeds.forEach((p, i) => {
      const dx = wd(x, p.x);
      const dy = wd(y, p.y);
      const d = dx * dx + dy * dy;
      if (d < d1) {
        d2 = d1;
        i2 = i1;
        d1 = d;
        i1 = i;
      } else if (d < d2) {
        d2 = d;
        i2 = i;
      }
    });
    const a = seeds[i1];
    const c = seeds[i2];
    const sep = Math.hypot(wd(a.x, c.x), wd(a.y, c.y)) || 1;
    // Distancia a la junta (la mediatriz entre las dos losas más cercanas)
    const e = (d2 - d1) / (2 * sep);
    let col: number;
    if (e < 1.6) {
      col = gap;
      if (opt.lava && hot(i1, i2)) col = e < 0.8 && (x + y) % 6 !== 0 ? 0xe8601e : 0xa02a14;
    } else {
      // Hacia qué lado queda la junta: arriba = canto con luz, abajo = sombra
      const ny = wd(a.y, c.y) / sep;
      col = a.tone;
      if (e < 4.2 && ny < -0.45) col = shade(a.tone, 0.2);
      else if (e < 4.2 && ny > 0.45) col = shade(a.tone, -0.2);
      else if (e < 3.2) col = shade(a.tone, wd(a.x, c.x) < 0 ? 0.08 : -0.1);
      else if (r() < 0.05) col = shade(a.tone, r() < 0.5 ? -0.12 : 0.12);
      // Brillo de la lava sobre el borde de la losa
      if (opt.lava && e < 2.8 && hot(i1, i2)) col = mix(col, 0xff6a1a, 0.22);
    }
    g.fillStyle(col, 1).fillRect(x - 1, y - 1, 2, 2);
  }
  return seeds.map((p) => [p.x, p.y] as [number, number]);
}

const mix = (a: number, b: number, t: number) => {
  const ch = (s: number) => Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t) << s;
  return ch(16) | ch(8) | ch(0);
};

/** Ruido en bloques de 2 px: que el color base nunca sea una mancha plana. */
function dither(g: G, r: () => number, S: number, cols: number[], n: number, size = 2) {
  for (let i = 0; i < n; i++) g.fillStyle(cols[Math.floor(r() * cols.length)], 1).fillRect(Math.floor((r() * S) / size) * size, Math.floor((r() * S) / size) * size, size, size);
}

/** Mancha redondeada en escalones de 2 px que da la vuelta por los bordes. */
function blotch(g: G, c: number, cx: number, cy: number, rx: number, ry: number, S: number, a = 1) {
  for (let yy = -ry; yy < ry; yy += 2) {
    const half = Math.round((rx * Math.sqrt(Math.max(0, 1 - ((yy + 1) / ry) ** 2))) / 2) * 2;
    if (half > 0) wrapRect(g, c, cx - half, cy + yy, half * 2, 2, S, a);
  }
}

/** Suelo duro del bioma (losas, adoquines o baldosas): base con ruido y el detalle propio de cada uno. */
function drawFloor(g: G, b: BiomeLook) {
  const S = floorTexSize(b.id);
  const r = rngFor(b.id + 'floor2');
  const base = b.colors.floor;
  const darker = shade(base, -0.17);
  const lighter = shade(base, 0.3);
  px(g, base, 0, 0, S, S);
  switch (b.id) {
    case 'cueva':
    case 'volcan':
    case 'cumbre': {
      // Losas de piedra irregulares (sin filas: parten de puntos al azar); en el volcán, basalto oscuro con lava en
      // algunas juntas
      const volcano = b.id === 'volcan';
      const gap = volcano ? 0x1e0c0a : shade(base, -0.32);
      // Losas grandes en la cueva (pocas por textura), más menudas en el volcán y la cumbre
      const n = volcano ? 34 : b.id === 'cueva' ? 13 : 30;
      const cells = drawFlagstones(g, r, S, n, base, gap, { jitter: volcano ? 0.16 : 0.12, lava: volcano ? 0.14 : 0 });
      if (volcano) dither(g, r, S, [shade(base, -0.2), shade(base, 0.1)], 200);
      if (b.id === 'cueva') {
        dither(g, r, S, [darker, shade(base, -0.3)], 160);
        // En losas tan grandes, alguna grieta fina dentro de la piedra para que no queden lisas
        for (const [x, y] of cells) if (r() < 0.6) {
          let cx = Math.round(x / 2) * 2;
          let cy = Math.round(y / 2) * 2;
          for (let k = 0; k < 5 + Math.floor(r() * 4); k++) {
            wrapRect(g, shade(base, -0.28), cx, cy, 2, 2, S);
            wrapRect(g, shade(base, 0.14), cx, cy + 2, 2, 1, S);
            cx += r() < 0.5 ? 2 : -2;
            cy += r() < 0.6 ? 2 : 0;
          }
        }
      }
      if (b.id === 'cumbre') {
        // Vetas de cristal en algunas losas
        for (const [x, y] of cells) if (r() < 0.3) {
          const cx = Math.round(x / 2) * 2;
          const cy = Math.round(y / 2) * 2 - 4;
          wrapRect(g, 0xffffff, cx, cy, 2, 2, S);
          wrapRect(g, 0xc8b0ff, cx + 2, cy + 2, 2, 2, S);
          wrapRect(g, 0xc8b0ff, cx - 2, cy + 4, 2, 2, S);
        }
      }
      break;
    }
    case 'ciudad': {
      // Adoquines rectangulares a matajunta y alguna tapa o mancha de aceite
      drawStones(g, r, S, 16, 30, 34, base, shade(base, -0.32), { offset: true, jitter: 0.06 });
      for (let i = 0; i < 3; i++) blotch(g, shade(base, -0.2), Math.floor(r() * S), Math.floor(r() * S), 6 + Math.floor(r() * 6), 4, S, 0.35);
      dither(g, r, S, [darker, lighter], 40);
      break;
    }
    case 'torre': {
      // Baldosas grandes de dos tonos con bisel, grietas y polvo
      for (let ty = 0; ty < S; ty += 32) for (let tx = 0; tx < S; tx += 32) {
        const tone = ((tx + ty) / 32) % 2 ? shade(base, -0.06) : shade(base, 0.04);
        px(g, shade(base, -0.35), tx, ty, 32, 32);
        px(g, tone, tx + 1, ty + 1, 30, 30);
        px(g, shade(tone, 0.22), tx + 1, ty + 1, 30, 2);
        px(g, shade(tone, 0.12), tx + 1, ty + 1, 2, 30);
        px(g, shade(tone, -0.15), tx + 1, ty + 29, 30, 2);
        // Estrella de cuatro puntas grabada en el centro
        px(g, shade(tone, -0.14), tx + 15, ty + 9, 2, 14);
        px(g, shade(tone, -0.14), tx + 9, ty + 15, 14, 2);
        px(g, shade(tone, -0.14), tx + 13, ty + 13, 6, 6);
        px(g, shade(tone, 0.14), tx + 15, ty + 15, 2, 2);
      }
      for (let i = 0; i < 4; i++) {
        let x = Math.floor(r() * S);
        let y = Math.floor(r() * S);
        for (let s = 0; s < 7; s++) {
          wrapRect(g, shade(base, -0.4), x, y, 2, 2, S);
          x += r() < 0.5 ? 2 : -2;
          y += 2;
        }
      }
      dither(g, r, S, [darker], 30);
      break;
    }
  }
}

/** Pared (64x64): sillares de distinto tamaño con bisel, juntas hundidas y el remate de cada bioma (musgo, hielo…). */
function drawWall(g: G, b: BiomeLook) {
  const S = WALL_TEX;
  const r = rngFor(b.id + 'wall2');
  const c = b.colors.wall;
  const joints = drawStones(g, r, S, 16, 16, 32, c, shade(c, -0.5), { offset: true, jitter: 0.16, bevel: 2 });
  const deco = (col: number, n: number, w = 2) => {
    for (let i = 0; i < n; i++) {
      const [x, y, jw] = joints[Math.floor(r() * joints.length)];
      wrapRect(g, col, x + Math.floor(r() * jw), y + 14, w + Math.floor(r() * 4), 2, S);
    }
  };
  switch (b.id) {
    case 'bosque':
    case 'pantano':
      deco(b.id === 'pantano' ? 0x4a5a2a : 0x3f8a36, 14, 3);
      deco(b.id === 'pantano' ? 0x6a7a3a : 0x6cbf4a, 8);
      break;
    case 'volcan':
      for (const [x, y, w] of joints) if (r() < 0.25) {
        wrapRect(g, 0xd8401a, x, y + 15, w, 1, S);
        wrapRect(g, 0xffa030, x + 2, y + 15, 2, 1, S);
      }
      break;
    case 'nieve':
    case 'cumbre':
      deco(0xe8f4ff, 12, 4);
      break;
    case 'mar':
      deco(0x2f8a7a, 10, 3);
      deco(0xf0e0c0, 4, 1);
      break;
    case 'torre':
      for (let i = 0; i < 3; i++) {
        const [x, y] = joints[Math.floor(r() * joints.length)];
        wrapRect(g, 0x8a64e0, x + 6, y + 6, 2, 2, S);
      }
      break;
    default:
      break;
  }
}


/** Crea (una vez) el suelo y la pared del bioma, sin suavizar. Devuelve sus claves. */
export function bakeBiomeTiles(scene: Phaser.Scene, biome: BiomeLook): Record<TilePart, string> {
  const { id, colors } = biome;
  const keys = { floor: tileKey(id, 'floor'), wall: tileKey(id, 'wall') };
  if (isPaintedFloor(id)) tileTexture(scene, keys.floor, floorTexSize(id), () => floorPixels(id, colors.floor));
  for (const [key, side, draw] of [[keys.floor, floorTexSize(id), drawFloor], [keys.wall, WALL_TEX, drawWall]] as const) {
    if (scene.textures.exists(key)) continue;
    const g = scene.make.graphics({}, false);
    draw(g, biome);
    g.generateTexture(key, side, side);
    g.destroy();
    scene.textures.get(key).setFilter(Phaser.Textures.FilterMode.NEAREST);
  }
  return keys;
}
