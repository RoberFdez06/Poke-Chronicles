// Arte de las formas de poder del jugador que no son la mega: el aura nueva del Dinamax (nubes rojas
// que asoman por detrás del dibujo, sin taparlo ni teñirlo) y las cinemáticas de Teracristal, Dinamax/Gigamax y
// Movimiento Z (scenes/formCinematic.ts). Mismo lenguaje que drawMegaCine (viñeta de píxeles, partículas del tipo,
// columna de luz y aro que se abre), pero cada una con su motivo: cristal facetado, nube roja y estrella Z.
import Phaser from 'phaser';
import { boltLine, cloud, facets, glint, GPen, rnd, slim, strip, TPen } from './cel';
import { spire } from './fieldArt';
import { PX } from './pixelFx';
import { rampFor, type Ramp } from './pixelPalette';
import { beacon, dot, gemstone, gloom, hoop } from './strokes';
import { lightOf, mixColor } from './tint';
import type { FormCineFrame } from '../../scenes/formCinematic';

const OUT = 0x18202c;
/** Rojos del Dinamax: sombra, cuerpo, luz y brillo de las nubes. */
export const MAX_RED = { deep: 0x4a0a18, dark: 0x8e1430, main: 0xe0304c, light: 0xff7a8c, glow: 0xffd0d8 } as const;

type G = Phaser.GameObjects.Graphics;
/** Nube roja del Dinamax. */
const MAX_RAMP: Ramp = [MAX_RED.deep, MAX_RED.dark, 0xb82040, MAX_RED.main, MAX_RED.light, MAX_RED.glow];
const px = dot;
const gem = (g: G, x: number, y: number, r: number, color: number, a = 1, _s = PX) => gemstone(g, x, y, r * 1.1, color, a);
/** Nubes rojas que se funden en una sola masa; `r` ya encogido por lo que le queda (`a`). */
const smoke = (g: G, list: readonly (readonly [x: number, y: number, r: number, a: number])[]) =>
  cloud(new GPen(g), list.filter((q) => q[3] > 0.06).map(([x, y, r, a]) => ({ x, y, r: Math.max(3, r * 1.2) * Math.min(1, 0.2 + a), h: 0.35 + 0.65 * Math.abs(Math.sin(x * 0.11 + y * 0.07)) })), MAX_RAMP, -0.5, -0.75);
const vignette = gloom;

/** Caja de lo visible del dibujo en el mundo (px). */
export interface WorldBox {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/**
 * Aura del Dinamax (y del Gigamax sin sprite propio), cada ~80 ms, en un Graphics que va JUSTO DETRÁS del sprite:
 * charco de nube roja a los pies, bocanadas que asoman por los lados de la silueta (pegadas a lo que mide el dibujo,
 * no a la textura con su aire), jirones que suben y una corona de nubes sobre la cabeza. Todo opaco y en rejilla de
 * píxeles: nada de óvalos translúcidos encima ni tinte sobre el Pokémon.
 */
export function drawMaxAura(g: Phaser.GameObjects.Graphics, b: WorldBox, t: number) {
  const w = Math.max(24, b.right - b.left);
  const h = Math.max(24, b.bottom - b.top);
  const cx = (b.left + b.right) / 2;
  const feet = b.bottom;
  const big = Math.min(PX * 3, Math.max(PX * 1.5, w * 0.14));
  const list: [number, number, number, number][] = [];
  // 1) charco a los pies: anillo de bocanadas que gira despacio (las de delante, abajo, más claras)
  const n = 9;
  const rx = w * 0.62;
  const ry = Math.max(PX * 2, rx * 0.28);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.283 + t * 0.0007;
    const bob = Math.sin(t / 260 + i * 1.7) * 2;
    list.push([cx + Math.cos(a) * rx, feet - PX + Math.sin(a) * ry + bob, big * (0.8 + 0.25 * Math.sin(t / 330 + i)), 0.95]);
  }
  // 2) bocanadas por los lados de la silueta (por detrás: solo se ve lo que sobresale)
  for (const side of [-1, 1]) {
    for (let j = 0; j < 4; j++) {
      const k = (j + 0.5) / 4;
      const breathe = Math.sin(t / 300 + j * 1.3 + side) * PX * 0.6;
      const ex = side > 0 ? b.right : b.left;
      const inset = w * 0.08 * (1 - k);
      list.push([ex - side * inset + side * (PX * 0.5 + breathe), feet - h * k * 0.8, big * (1.05 - k * 0.45), 0.9]);
    }
  }
  // 3) jirones que suben y se deshacen (detrás y a los lados)
  for (let i = 0; i < 8; i++) {
    const ph = (t * 0.0005 + i * 0.137) % 1;
    const sx = cx + ((i % 4) - 1.5) * w * 0.38 + Math.sin(t / 380 + i) * 4;
    px(g, sx, feet - PX - ph * h * 1.05, mixColor(MAX_RED.deep, MAX_RED.light, ph), 0.85 * (1 - ph), PX * (1 + (ph < 0.5 ? 1 : 0)));
  }
  // 4) corona de nubes sobre la cabeza (sobre la caja, no sobre la textura)
  const cr = Math.min(PX * 2.2, Math.max(PX, w * 0.1));
  const top = b.top - cr * 0.6;
  for (let i = 0; i < 5; i++) {
    const off = i - 2;
    const yy = top - (2 - Math.abs(off)) * cr * 0.55 + Math.sin(t / 280 + i) * 2;
    list.push([cx + off * cr * 1.5, yy, cr * (Math.abs(off) === 2 ? 0.8 : 1), 0.95]);
  }
  smoke(g, list);
  // destello de la banda en la corona, de vez en cuando
  const cyc = (t % 1800) / 1800;
  if (cyc < 0.15) {
    const s = 1 - Math.abs(cyc / 0.075 - 1);
    px(g, cx, top - cr * 1.6, MAX_RED.glow, s, PX);
    px(g, cx - PX, top - cr * 1.6, 0xffffff, s * 0.7, PX);
    px(g, cx + PX, top - cr * 1.6, 0xffffff, s * 0.7, PX);
  }
}

/** Fondo de la cinemática (detrás del sprite): viñeta, charco y nubes o cristal que crece por detrás. */
export interface FormCineArgs {
  x: number;
  y: number;
  /** Caja de lo visible del sprite AHORA (crece con él en el Dinamax). */
  box: WorldBox;
  color: number;
  t: number;
  low: boolean;
}

export function drawFormCineBack(g: Phaser.GameObjects.Graphics, kind: 'tera' | 'max' | 'z', f: FormCineFrame, o: FormCineArgs) {
  if (f.phase === 'done') return;
  const { box, t, low, color } = o;
  const cx = (box.left + box.right) / 2;
  const feet = box.bottom;
  const w = Math.max(24, box.right - box.left);
  const h = Math.max(24, box.bottom - box.top);
  const midY = (box.top + box.bottom) / 2;
  const dim = f.index === 0 ? f.k : f.index >= 4 ? 1 - f.k : 1;
  if (!low) vignette(g, cx, midY, dim, kind === 'max' ? MAX_RED.deep : OUT);
  if (kind === 'max') {
    // la nube roja sube en espiral desde el suelo y crece con el Pokémon
    const n = low ? 12 : 34;
    const up = Array.from({ length: n }, (_, i) => {
      const c = t / 950 + i / n;
      const life = c % 1;
      const a = rnd(i * 7 + Math.floor(c) * 3) * 6.283 + life * 1.5;
      const r = w * (0.3 + 0.4 * rnd(i * 3)) * (0.55 + 0.45 * f.build) + (1 - life) * 12;
      return [cx + Math.cos(a) * r, feet + 4 - life * h * (0.45 + 0.75 * f.build) + Math.sin(a) * r * 0.22, PX * (1 + 1.3 * rnd(i * 5)) * (0.5 + 0.5 * f.build) * (1 - life * 0.55), Math.min(1, life * 5) * (0.5 + 0.5 * f.build)] as const;
    });
    // Banco de nubes a ras de suelo, que se hincha
    const bank = Array.from({ length: low ? 9 : 16 }, (_, i) => {
      const a = (i / (low ? 9 : 16)) * 6.283 + t * 0.0006;
      return [cx + Math.cos(a) * w * 0.74, feet + Math.sin(a) * w * 0.2 + Math.sin(t / 210 + i * 1.9) * 2, PX * (1.5 + 0.9 * rnd(i)) * (0.35 + 0.65 * f.build), 1] as const;
    });
    smoke(g, [...up, ...bank].sort((a, b) => a[1] - b[1]));
    return;
  }
  if (kind === 'tera') {
    // aro de cristal a los pies que se forma con el cristal
    const n = 14;
    for (let i = 0; i < n; i++) {
      if (i / n > f.build + 0.05) continue;
      const a = (i / n) * 6.283 + t * 0.0012;
      gem(g, cx + Math.cos(a) * w * 0.7, feet + Math.sin(a) * w * 0.22, PX + (i % 2) * 3, i % 2 ? color : lightOf(color), 0.9, 3);
    }
    // destellos que convergen hacia el Pokémon durante la formación
    if (f.index <= 2) {
      const m = low ? 8 : 18;
      for (let i = 0; i < m; i++) {
        const life = (t / 600 + i / m) % 1;
        const r = (1 - life) * 110 + 10;
        const a = i * 2.39996 + life * 2.5;
        px(g, cx + Math.cos(a) * r, midY + Math.sin(a) * r * 0.75, i % 3 ? lightOf(color) : 0xffffff, Math.min(1, life * 3) * 0.9);
      }
    }
    return;
  }
  // Z: estrella Z de cinco puntas a los pies que se dibuja y gira, y energía del tipo que sube por detrás
  const grow = Math.min(1, f.build * 1.6);
  const R = (40 + w * 0.6) * grow;
  const rot = t * 0.003;
  const pts: [number, number][] = [];
  for (let i = 0; i < 10; i++) {
    const a = rot - Math.PI / 2 + (i / 10) * 6.283;
    const rr = i % 2 ? R * 0.42 : R;
    pts.push([cx + Math.cos(a) * rr, feet + Math.sin(a) * rr * 0.5]);
  }
  const C = rampFor(color);
  const pen = new GPen(g);
  for (const [w, c] of [[5, C[1]], [3.2, C[3]], [1.3, 0xffffff]] as const) strip(pen, [...pts, pts[0], pts[1]].map(([u, v]) => [u, v, w * grow] as const), c);
  if (f.index >= 2) {
    // llamas de energía del tipo que suben por detrás de la silueta
    const m = low ? 6 : 14;
    for (let i = 0; i < m; i++) {
      const ph = (t * 0.0012 + i / m) % 1;
      const sx = cx + Math.sin(i * 2.1) * w * 0.55;
      const sz = PX * (ph < 0.4 ? 2 : 1);
      px(g, sx, feet - ph * h * 1.2, ph < 0.3 ? 0xffffff : ph < 0.6 ? lightOf(color) : color, (1 - ph) * f.build, sz);
    }
  }
}

/** Delante del sprite: cristal que lo encierra, corona Tera, Cristal Z con sus rayos, ondas y columnas de luz. */
export function drawFormCineFront(g: Phaser.GameObjects.Graphics, kind: 'tera' | 'max' | 'z', f: FormCineFrame, o: FormCineArgs) {
  if (f.phase === 'done') return;
  const { box, t, low, color } = o;
  const cx = (box.left + box.right) / 2;
  const feet = box.bottom;
  const w = Math.max(24, box.right - box.left);
  const h = Math.max(24, box.bottom - box.top);
  if (kind === 'tera') {
    // cristal: columnas de facetas que suben desde el suelo hasta cubrir la silueta (en «crystal» y «shine»)
    if (f.index >= 1 && f.index <= 2) {
      // Agujas de cristal que crecen hasta cerrarse: las de atrás primero, las del centro las más altas
      const R = rampFor(color);
      const pen = new GPen(g);
      const n = Math.max(4, Math.round(w / 15));
      for (const row of [0, 1]) for (let c = 0; c < n; c++) {
        const u = n > 1 ? (c + (row ? 0.5 : 0)) / (n - 1) : 0.5;
        if (u > 1) continue;
        const xx = box.left + w * u;
        const tall = (h + 16) * (1 - 0.42 * Math.abs(u - 0.5) * 2) * (0.86 + 0.14 * (((c * 7) % 3) / 2)) * (row ? 0.74 : 1);
        spire(pen, xx, feet + (row ? 9 : 1), tall * Math.min(1, f.build * 1.15), row ? 11 : 12.5, R, (u - 0.5) * 24);
      }
      // brillo diagonal que recorre el cristal al latir
      if (f.index === 2 && !low) {
        const x0 = box.left - 20 + ((t / 4) % (w + 40));
        for (const o of [0, 11]) strip(pen, [[x0 + o, feet, o ? 1.4 : 3], [x0 + o + h * 0.4, box.top, o ? 1.4 : 3]], 0xffffff);
      }
    }
    // estallido: esquirlas que salen y corona que baja a la cabeza
    if (f.index === 3 || f.index === 4) {
      const sk = f.index === 3 ? f.k : 1;
      const n = low ? 8 : 16;
      for (let i = 0; i < n && f.index === 3; i++) {
        const a = (i / n) * 6.283 + i;
        const d = 10 + sk * (90 + (i % 3) * 25);
        gem(g, cx + Math.cos(a) * d, (box.top + feet) / 2 + Math.sin(a) * d * 0.8, PX * (1 + (i % 2)), i % 3 ? color : 0xffffff, 1 - sk, PX / 2);
      }
      const crownA = f.index === 3 ? Math.min(1, f.k * 2) : 1 - f.k * 0.6;
      const top = box.top - 8 - (f.index === 3 ? (1 - Math.min(1, f.k * 1.5)) * 30 : 0);
      const crown = [[-2, 7], [-1, 10], [0, 14], [1, 10], [2, 7]] as const;
      for (const [k2, r] of crown) gem(g, cx + k2 * 11, top - (r - 7) * 0.8, r, color, crownA, 3);
    }
    if (f.index === 3 && f.k < 0.5) ring(g, cx, feet, 20 + f.k * 2 * (low ? 100 : 180), f.k * 2, color, low);
    if (f.index === 4) ring(g, cx, feet, (low ? 100 : 180) + f.k * 60, 1, color, low, 1 - f.k);
    return;
  }
  if (kind === 'max') {
    // banda Dinamax: rayos de energía roja que caen sobre el Pokémon mientras se forma la nube
    if (f.index === 1 && !low) {
      const pen = new GPen(g);
      const a = Math.min(1, f.k * 3) * (1 - Math.max(0, f.k - 0.75) / 0.25);
      const s0 = Math.floor(t / 60) * 7;
      const arcs = [0, 1, 2, 3, 4].map((i) => boltLine(cx + (i - 2) * (w * 0.5 + 14), box.top - 170, cx + (i - 2) * w * 0.2, box.top + h * 0.45, 11, s0 + i * 5, 3.4 * a, 0.7));
      for (const [q, c] of [[2.1, MAX_RAMP[1]], [1.3, MAX_RAMP[3]], [0.55, MAX_RAMP[5]]] as const) arcs.forEach((l, i) => (i + Math.floor(t / 60)) % 3 && strip(pen, slim(l, q), c));
    }
    // cada golpe de crecimiento suelta un aro rojo al ras del suelo
    if (f.index === 2) {
      const sk = (f.k * 3) % 1;
      ring(g, cx, feet, w * 0.5 + sk * 90, 1, MAX_RED.main, low, 1 - sk);
    }
    // rugido: onda roja y blanca enorme y corona de nubes que se asienta
    if (f.index === 3 || f.index === 4) {
      const wk = f.index === 3 ? f.k * 0.5 : 0.5 + f.k * 0.5;
      ring(g, cx, feet, 30 + wk * (low ? 140 : 260), 1, MAX_RED.main, low, 1 - wk);
      if (!low && f.index === 3) {
        const list = Array.from({ length: 26 }, (_, i) => {
          const a = (i / 26) * 6.283 + rnd(i) * 0.6;
          const d = w * 0.4 + f.k * (34 + 74 * rnd(i * 3));
          return [cx + Math.cos(a) * d, (box.top + feet) / 2 + Math.sin(a) * d * 0.7 - f.k * 14, PX * (1.2 + 1.6 * rnd(i * 5)) * (1 - f.k * 0.8), 1] as const;
        });
        smoke(g, list);
      }
    }
    return;
  }
  // Z: el Cristal Z sube sobre la cabeza, gira y lanza rayos en X; al liberarse, columna de luz del tipo
  const zy = box.top - 24 - Math.min(1, f.build * 2) * 18 + Math.sin(t / 120) * 2;
  if (f.index >= 1 && f.index <= 3) {
    const a = f.index === 3 ? 1 - f.k : Math.min(1, f.k * 3 + (f.index > 1 ? 1 : 0));
    const wv = Math.abs(Math.cos(t / 140)) * 11 + 3;
    const C = rampFor(color);
    const q = new TPen(new GPen(g), cx, zy, 0, a);
    facets(q, [[0, -22], [wv + 3, -7], [wv + 3, 8], [0, 23], [-wv - 3, 8], [-wv - 3, -7]], [C[0], C[0], C[0], C[0], C[0], C[0]], 0, -1);
    facets(q, [[0, -19], [wv, -6], [wv, 7], [0, 20], [-wv, 7], [-wv, -6]], C, -0.55, -0.83, [-wv * 0.2, -2], 2, 5);
    if (Math.cos(t / 140) > 0.6) glint(q, -wv * 0.4, -8, 10, 0xffffff);
    // rayos de energía que convergen en el cristal
    if (f.index === 2) {
      const pen = new GPen(g);
      for (const [q, c] of [[1.9, C[2]], [1.1, C[4]], [0.45, 0xffffff]] as const) for (let i = 0; i < (low ? 5 : 10); i++) {
        const ang = (i / 10) * 6.283 + i * 0.7;
        const u = (t * 0.0021 + i * 0.37) % 1;
        const d = 104 * (1 - u) + 12;
        const l = 34 * Math.sin(u * Math.PI);
        strip(pen, [[cx + Math.cos(ang) * (d + l), zy + Math.sin(ang) * (d + l) * 0.85, 0.2], [cx + Math.cos(ang) * d, zy + Math.sin(ang) * d * 0.85, 2.8 * q * (0.4 + 0.6 * f.k)], [cx + Math.cos(ang) * (d - 8), zy + Math.sin(ang) * (d - 8) * 0.85, 0.2]], c);
      }
    }
  }
  if (f.index === 3 || (f.index === 4 && f.k < 0.4)) {
    const a = f.index === 3 ? 1 : 1 - f.k / 0.4;
    const cw = PX * (low ? 6 : 10) + Math.abs(Math.sin(t / 50)) * PX * 2;
    beacon(g, cx, feet, 300, cw * 1.2, color, t, a);
    // rayos en X desde el cristal
    const len = (f.index === 3 ? f.k : 1) * 150;
    const C = rampFor(color);
    const pen = new GPen(g);
    for (const [w, c] of [[7, C[2]], [4.4, C[4]], [1.8, 0xffffff]] as const) for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) strip(pen, [[cx, zy, w * a], [cx + dx * len, zy + dy * len * 0.9, 0.2]], c);
  }
}

/** Aro al ras del suelo de radio r. */
const ring = (g: G, x: number, y: number, r: number, _k: number, color: number, _low: boolean, a = 1) => hoop(g, x, y, r, color, a);
