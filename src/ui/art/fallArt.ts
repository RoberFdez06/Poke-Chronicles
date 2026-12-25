// La animación del derrumbe propia de cada legendario (fase 2 del jefe, mientras tiembla la sala): relojes que rebobinan,
// grieta del espacio, sombras que voltean el suelo, viento y rayo verde, marea con torbellino, magma que brota, luz de la
// creación, arcoíris y fuego sagrado, tormenta, ondas psíquicas. Con pocos efectos, un solo fotograma estático.
import Phaser from 'phaser';
import type { FallTheme } from '../../level/arenaPhase';
import { lowFx } from '../theme';
import { mixColor } from './pixelFx';

type G = Phaser.GameObjects.Graphics;
const P = 5;
const OUT = 0x18202c;
const q = (v: number) => Math.round(v / P) * P;
const RAINBOW = [0xff4a4a, 0xff9a2a, 0xffe94a, 0x6ad84a, 0x4ab0ff, 0x6a5aff, 0xc05aff];
const PLATES = [0xff6a3a, 0x4aa8ff, 0x6ad84a, 0xffe94a, 0xbfe6ff, 0xd04a4a, 0xa05ad0, 0xc8a050, 0x8ad0ff, 0xff70d0, 0x9ade5a, 0x8a8a9a, 0x5a3a8a, 0x3a3a3a, 0xb0b0c8, 0xffb0e0];

/** Tiempo de prueba congelado (solo el banco visual): `globalThis.__fallT = ms`. */
const frozen = () => (globalThis as { __fallT?: number }).__fallT;

/** Redibuja `paint(t)` cada `ms` mientras `g` exista; con pocos efectos, una sola vez. */
function ticker(scene: Phaser.Scene, g: G, ms: number, paint: (t: number) => void): G {
  const t0 = scene.time.now;
  const draw = () => {
    if (!g.active) return;
    g.clear();
    paint(frozen() ?? scene.time.now - t0);
  };
  draw();
  if (lowFx()) return g;
  const ev = scene.time.addEvent({ delay: ms, loop: true, callback: draw });
  g.once(Phaser.GameObjects.Events.DESTROY, () => ev.remove());
  return g;
}

function seeded(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

/** Pinta píxeles recortados a un rectángulo. */
function painter(g: G, x0: number, y0: number, w: number, h: number) {
  return (x: number, y: number, c: number, a = 1, sw = P, sh = sw) => {
    const sx = q(x);
    const sy = q(y);
    if (sx < x0 || sy < y0 || sx + sw > x0 + w || sy + sh > y0 + h || a <= 0) return;
    g.fillStyle(c, Math.min(1, a)).fillRect(sx, sy, sw, sh);
  };
}
type Dot = ReturnType<typeof painter>;

function ring(dot: Dot, cx: number, cy: number, r: number, c: number, a: number, flat = 0.8, size = P, phase = 0, dash = 0) {
  const n = Math.max(12, Math.floor((r * 6.283) / P));
  for (let i = 0; i < n; i++) {
    // Módulo positivo: con fase negativa (anillos que giran al revés) los huecos no deben desaparecer
    if (dash > 0 && ((Math.floor(i / dash + phase) % 2) + 2) % 2 === 1) continue;
    const ang = (i / n) * 6.283;
    dot(cx + Math.cos(ang) * r, cy + Math.sin(ang) * r * flat, c, a, size);
  }
}
function disc(dot: Dot, cx: number, cy: number, r: number, c: number, a: number, flat = 1) {
  for (let y = -r * flat; y <= r * flat; y += P) {
    const half = Math.sqrt(Math.max(0, 1 - (y / (r * flat)) ** 2)) * r;
    for (let x = -half; x <= half; x += P) dot(cx + x, cy + y, c, a);
  }
}
function line(dot: Dot, ax: number, ay: number, bx: number, by: number, c: number, a: number, size = P) {
  const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / P));
  for (let i = 0; i <= n; i++) dot(ax + ((bx - ax) * i) / n, ay + ((by - ay) * i) / n, c, a, size);
}
/** Rayo quebrado de (ax,ay) a (bx,by) con núcleo blanco y halo de color. */
function bolt(dot: Dot, ax: number, ay: number, bx: number, by: number, c: number, a: number, seed: number) {
  const r = seeded(seed);
  const segs = 10;
  let px0 = ax;
  let py0 = ay;
  for (let i = 1; i <= segs; i++) {
    const k = i / segs;
    const nx = ax + (bx - ax) * k + (i < segs ? (r() - 0.5) * 50 : 0);
    const ny = ay + (by - ay) * k + (i < segs ? (r() - 0.5) * 20 : 0);
    line(dot, px0 - P, py0, nx - P, ny, c, a * 0.6);
    line(dot, px0 + P, py0, nx + P, ny, c, a * 0.6);
    line(dot, px0, py0, nx, ny, 0xffffff, a);
    px0 = nx;
    py0 = ny;
  }
}
/** Reloj: esfera, 12 marcas, agujas (ángulos en radianes). */
function clock(dot: Dot, cx: number, cy: number, r: number, rim: number, a: number, hA: number, mA: number) {
  disc(dot, cx, cy, r, 0x0c1626, a * 0.55, 0.8);
  ring(dot, cx, cy, r, OUT, a, 0.8, P + 2);
  ring(dot, cx, cy, r - 1, rim, a, 0.8);
  for (let i = 0; i < 12; i++) {
    const ang = (i / 12) * 6.283;
    dot(cx + Math.cos(ang) * (r - 8), cy + Math.sin(ang) * (r - 8) * 0.8, i % 3 ? 0x8aa4b8 : 0xffffff, a);
  }
  for (let d = 0; d < r * 0.5; d += P) dot(cx + Math.cos(hA) * d, cy + Math.sin(hA) * d * 0.8, rim, a);
  for (let d = 0; d < r * 0.8; d += P) dot(cx + Math.cos(mA) * d, cy + Math.sin(mA) * d * 0.8, 0xffffff, a);
  dot(cx, cy, 0xffffff, a, P + 2);
}
function gear(dot: Dot, cx: number, cy: number, r: number, c: number, a: number, rot: number) {
  ring(dot, cx, cy, r, c, a, 0.8, P);
  for (let i = 0; i < 8; i++) {
    const ang = rot + (i / 8) * 6.283;
    dot(cx + Math.cos(ang) * (r + P), cy + Math.sin(ang) * (r + P) * 0.8, c, a, P + 1);
  }
  dot(cx, cy, c, a, P + 2);
}
function cloud(dot: Dot, cx: number, cy: number, s: number, c: number, a: number) {
  for (const [ox, oy, r] of [[0, 0, 1], [-1.1, 0.25, 0.7], [1.1, 0.25, 0.75], [0.5, -0.4, 0.7]] as const) disc(dot, cx + ox * s, cy + oy * s, r * s, c, a, 0.7);
  for (let x = -1.6 * s; x < 1.6 * s; x += P) dot(cx + x, cy + 0.55 * s, mixColor(c, 0x6a8ab8, 0.4), a);
}

/** Temas con derrumbe propio; los de siempre (lava, hielo…) usan el de su elemento, en arenaArt.ts. */
const CONCEPT_THEMES: readonly FallTheme[] = ['tiempo', 'espacio', 'distorsion', 'cielo', 'mar', 'magma', 'creacion', 'arcoiris', 'tormenta', 'psique'];

/**
 * Derrumbe propio de cada concepto, encima de las grietas: Dialga para y rebobina el tiempo, Palkia rasga el espacio,
 * Giratina voltea el suelo con sus sombras, Rayquaza trae el viento y el rayo verde, Kyogre y Lugia la marea con
 * torbellino, Groudon el magma y las placas, Arceus la luz de la creación, Ho-Oh el arcoíris y el fuego sagrado, Zekrom
 * la tormenta y Mewtwo las ondas psíquicas. Dura `ms` y se anima solo; null si el tema no es de concepto.
 */
export function fallConceptFx(scene: Phaser.Scene, theme: FallTheme, x0: number, y0: number, w: number, h: number, cx: number, cy: number, ms: number): G | null {
  if (!CONCEPT_THEMES.includes(theme)) return null;
  const g = scene.add.graphics().setDepth(0.8);
  const dot = painter(g, x0, y0, w, h);
  return ticker(scene, g, 50, (t) => {
    const k = Math.min(1, t / ms);
    switch (theme) {
      case 'tiempo': {
        // El reloj crece, las agujas corren y a mitad se rebobinan; engranajes y barridos de luz azul acero
        const rewind = k > 0.5;
        const tt = rewind ? ms * 0.5 - (t - ms * 0.5) * 3 : t;
        const R = 50 + Phaser.Math.Easing.Cubic.Out(k) * 120;
        clock(dot, cx, cy, R, 0x7fd4ff, 0.85, tt / 260, tt / 40);
        for (let n = 0; n < 4; n++) {
          const rr = rewind ? R * (1.6 - ((t / 300 + n / 4) % 1) * 0.6) : R * (1 + ((t / 300 + n / 4) % 1) * 0.6);
          ring(dot, cx, cy, rr, 0x7fd4ff, 0.35, 0.8, P, 0, 2);
        }
        for (let n = 0; n < 4; n++) {
          const gx = cx + Math.cos(n * 1.57 + 0.78) * (R + 50);
          const gy = cy + Math.sin(n * 1.57 + 0.78) * (R + 50) * 0.8;
          gear(dot, gx, gy, 16 + (n % 2) * 8, 0x9ab4c8, 0.8, (n % 2 ? -1 : 1) * tt / 200);
        }
        if (Math.floor(t / 110) % 3 === 0) {
          const sy = y0 + ((t * 0.7) % h);
          dot(x0, sy, 0xbfe6ff, 0.35, w, P);
          dot(x0, sy + P * 3, 0x7fd4ff, 0.2, w, P);
        }
        if (rewind) for (let i = 0; i < 10; i++) {
          const ang = -t / 120 + i * 0.628;
          dot(cx + Math.cos(ang) * (R + 20), cy + Math.sin(ang) * (R + 20) * 0.8, 0xffffff, 0.8, P + 1);
        }
        break;
      }
      case 'espacio': {
        // Grieta espacial vertical que se abre, estrellas estiradas hacia ella y anillos rosas
        const hh = Phaser.Math.Easing.Cubic.Out(k) * h * 0.45;
        for (let yy = -hh; yy <= hh; yy += P) {
          const half = (1 - Math.abs(yy) / Math.max(hh, 1)) * (10 + k * 40) + Math.sin(yy * 0.2 + t / 80) * 4;
          for (let xx = -half; xx <= half; xx += P) {
            const edge = Math.abs(xx) > half - P * 2;
            dot(cx + xx, cy + yy, edge ? (Math.abs(xx) > half - P ? 0xffffff : 0xff7ad8) : 0x0a0418, 1);
          }
        }
        for (let i = 0; i < 12; i++) dot(cx + Math.sin(i * 3 + t / 300) * 15 * k, cy + ((i * 37 + t / 10) % (2 * hh + 1)) - hh, 0xffffff, 0.9, P - 2);
        for (let i = 0; i < 46; i++) {
          const sx = x0 + ((i * 97) % w);
          const sy = y0 + ((i * 61) % h);
          const ang = Math.atan2(cy - sy, cx - sx);
          const len = k * 40 * (0.5 + (i % 3) * 0.3);
          line(dot, sx, sy, sx + Math.cos(ang) * len, sy + Math.sin(ang) * len, i % 4 ? 0xffd8ff : 0xffffff, 0.5 + 0.4 * k, P - 2);
        }
        for (let n = 0; n < 3; n++) {
          const r = 30 + ((t / 7 + n * 80) % 240);
          ring(dot, cx, cy, r, 0xff7ad8, 0.6 * (1 - r / 270), 0.8, P, t / 200, 3);
        }
        break;
      }
      case 'distorsion': {
        // Sombras que entran por los bordes y lo absorben todo; las losas se dan la vuelta una a una
        const T = 40;
        for (let ty = y0; ty < y0 + h; ty += T) for (let tx = x0; tx < x0 + w; tx += T) {
          const d = Math.hypot(tx + T / 2 - cx, ty + T / 2 - cy) / 420;
          const start = d * 0.6;
          if (k < start) continue;
          const flip = Math.abs(Math.cos(((k - start) / 0.4) * Math.PI));
          const hh = Math.max(P, q(T * flip));
          const top = ty + (T - hh) / 2;
          dot(tx, top, (k - start) > 0.2 ? 0x1a0a2a : 0x3a2a3a, 0.65, T - P, hh);
          dot(tx, top, 0xc04aff, 0.35, T - P, P);
        }
        for (let s = 0; s < 8; s++) {
          const ang0 = (s / 8) * 6.283;
          const sx = cx + Math.cos(ang0) * 420;
          const sy = cy + Math.sin(ang0) * 300;
          for (let j = 0; j < 30; j++) {
            const f = (j / 30) * k;
            const wob = Math.sin(j * 0.6 + t / 120 + s) * 14;
            const px0 = sx + (cx - sx) * f - Math.sin(ang0) * wob;
            const py0 = sy + (cy - sy) * f + Math.cos(ang0) * wob;
            dot(px0, py0, j % 5 === 0 ? 0xc02a2a : 0x0c0414, 0.85, P + 3);
          }
        }
        disc(dot, cx, cy, 20 + k * 40, 0x05020a, 0.7, 0.8);
        ring(dot, cx, cy, 20 + k * 40, 0xc04aff, 0.8, 0.8, P, t / 100, 2);
        break;
      }
      case 'cielo': {
        // Viento que barre la sala, nubes que suben deprisa y el rayo verde de Rayquaza
        for (let i = 0; i < 30; i++) {
          const ph = (t / 350 + i / 30) % 1;
          const sx = x0 + ph * (w + 100) - 50;
          const sy = y0 + ((i * 47) % h) + Math.sin(ph * 6 + i) * 8;
          for (let j = 0; j < 6; j++) dot(sx - j * P * 2, sy, 0xffffff, 0.6 * (1 - j / 6));
        }
        for (let i = 0; i < 6; i++) {
          const ph = (t / 700 + i / 6) % 1;
          cloud(dot, x0 + ((i * 151) % w), y0 + h + 40 - ph * (h + 80), 26 + (i % 3) * 8, 0xffffff, 0.55 * k + 0.2);
        }
        // Anillo de Rayquaza: doble, grueso y con borde oscuro para que se lea sobre el cielo claro
        // (la fase avanza menos de medio trazo por fotograma: a más velocidad el ojo lo ve parpadear, no girar)
        ring(dot, cx, cy, 60 + k * 30, 0x0e4a2a, 0.55, 0.6, P * 2, t / 160, 2);
        ring(dot, cx, cy, 60 + k * 30, 0x6aff8a, 0.95, 0.6, P, t / 160, 2);
        ring(dot, cx, cy, 84 + k * 40, 0xb8ffc8, 0.7, 0.6, P, -t / 220, 3);
        if (Math.floor(t / 130) % 3 !== 2) bolt(dot, cx + Math.sin(t / 300) * 40, y0, cx, cy, 0x3aff6a, 0.9, Math.floor(t / 130));
        break;
      }
      case 'mar': {
        // La marea sube con olas y en el centro se abre un torbellino
        const lvl = y0 + h - k * h * 0.6;
        for (let xx = x0; xx < x0 + w; xx += P) {
          const wy = lvl + Math.sin(xx * 0.045 + t / 200) * 7 + Math.sin(xx * 0.11 - t / 140) * 3;
          dot(xx, wy, 0xe8f8ff, 0.95);
          dot(xx, wy + P, 0x8ad8ff, 0.8);
          for (let yy = wy + P * 2; yy < y0 + h; yy += P * 2) dot(xx, yy, mixColor(0x1a5aa8, 0x0a2a5a, (yy - wy) / h), 0.55);
        }
        for (let arm = 0; arm < 4; arm++) for (let d = 6; d < 40 + k * 160; d += 5) {
          const ang = arm * 1.571 + d * 0.04 - t / 160;
          dot(cx + Math.cos(ang) * d, cy + Math.sin(ang) * d * 0.6, d < 40 ? 0xffffff : 0x8ad8ff, 0.8 * (1 - d / 220));
        }
        for (let i = 0; i < 18; i++) {
          const ph = (t / 800 + i / 18) % 1;
          dot(x0 + ((i * 89) % w), lvl - ph * 60, 0xffffff, 1 - ph, P - 1);
        }
        break;
      }
      case 'magma': {
        // Placas que se levantan con bordes al rojo y géiseres de magma que brotan uno tras otro
        const r = seeded(0x6d61);
        for (let i = 0; i < 12; i++) {
          const px0 = x0 + q(r() * (w - 80));
          const py0 = y0 + q(r() * (h - 50));
          const st = r() * 0.5;
          if (k < st) continue;
          const lift = Math.min(1, (k - st) / 0.3) * 14;
          dot(px0 + P, py0 + 30, 0x000000, 0.4, 60, P * 2);
          dot(px0, py0 - lift, 0x4a2a1a, 0.95, 60, 30);
          dot(px0, py0 - lift, 0x6a4a32, 0.95, 60, P);
          dot(px0, py0 + 30 - lift, 0xff5a1f, 0.9, 60, P);
          dot(px0 - P, py0 - lift, 0xff9a2a, 0.7, P, 30);
        }
        for (let i = 0; i < 8; i++) {
          const gx = x0 + ((i * 113 + 50) % (w - 40));
          const gy = y0 + ((i * 71 + 80) % (h - 40));
          const st = (i / 8) * 0.6;
          const f = Math.max(0, Math.min(1, (k - st) / 0.25));
          if (f <= 0) continue;
          const hgt = f * 90 * (0.8 + 0.2 * Math.sin(t / 60 + i));
          for (let yy = 0; yy < hgt; yy += P) dot(gx + Math.sin(yy * 0.2 + t / 50) * 3, gy - yy, yy > hgt - P * 3 ? 0xffe9a0 : yy > hgt * 0.4 ? 0xff9a2a : 0xff4a10, 0.95, P + 3);
          for (let j = 0; j < 4; j++) dot(gx + (j - 1.5) * 10, gy - hgt - ((t / 4 + j * 20) % 30), 0xffb347, 0.8);
          disc(dot, gx, gy, 14, 0xff5a1f, 0.8, 0.5);
        }
        break;
      }
      case 'creacion': {
        // Rayos de luz que giran desde el jefe, anillos dorados y las 16 tablas orbitando
        for (let rr = 0; rr < 16; rr++) {
          const ang = (rr / 16) * 6.283 + t / 900;
          line(dot, cx, cy, cx + Math.cos(ang) * 500 * k, cy + Math.sin(ang) * 400 * k, rr % 2 ? 0xfff0a0 : 0xffffff, 0.35, rr % 2 ? P : P + 2);
        }
        for (let n = 0; n < 3; n++) {
          const r = 20 + ((t / 6 + n * 90) % 270);
          ring(dot, cx, cy, r, 0xd8b45a, 0.8 * (1 - r / 290), 0.8, P + 1);
        }
        PLATES.forEach((c, i) => {
          const ang = (i / 16) * 6.283 + t / 400;
          const r = 40 + k * 140;
          dot(cx + Math.cos(ang) * r - P, cy + Math.sin(ang) * r * 0.8 - P, OUT, 0.8, P * 3, P * 3);
          dot(cx + Math.cos(ang) * r, cy + Math.sin(ang) * r * 0.8, c, 1);
        });
        disc(dot, cx, cy, 16 + 6 * Math.sin(t / 80), 0xffffff, 0.9, 0.8);
        break;
      }
      case 'arcoiris': {
        // El arcoíris se abre desde el jefe, el fuego sagrado sube en columnas y caen plumas
        RAINBOW.forEach((c, b) => {
          const r = (60 + k * 300) - b * 10;
          if (r < 10) return;
          for (let i = 0; i < 80; i++) {
            const ang = Math.PI + (i / 80) * Math.PI;
            dot(cx + Math.cos(ang) * r, cy + Math.sin(ang) * r * 0.75, c, 0.8, P + 1);
          }
        });
        for (let i = 0; i < 10; i++) {
          const bx = x0 + ((i * 131 + 40) % w);
          const grow = Math.min(1, Math.max(0, k * 1.6 - (i % 5) * 0.1));
          for (let yy = 0; yy < grow * 130; yy += P) {
            const c = yy > 90 ? RAINBOW[(i + Math.floor(t / 120)) % 7] : yy > 40 ? 0xffd54f : 0xffffff;
            dot(bx + Math.sin(yy * 0.1 + t / 70 + i) * 4, y0 + h - yy, c, (1 - yy / 150) * 0.9, P + 2);
          }
        }
        for (let i = 0; i < 14; i++) {
          const ph = (t / 1200 + i / 14) % 1;
          dot(x0 + ((i * 67) % w) + Math.sin(ph * 8 + i) * 16, y0 + ph * h, RAINBOW[i % 7], 0.9, P * 2, P);
        }
        break;
      }
      case 'tormenta': {
        // Nubes negras que cubren la sala, lluvia que arrecia y rayos que caen cerca del jefe
        dot(x0, y0, 0x0a0c12, 0.45 * k, w, h);
        for (let i = 0; i < 6; i++) cloud(dot, x0 + ((i * 151 + t / 20) % (w + 100)) - 50, y0 + 20 + (i % 2) * 20, 40, 0x2a3040, 0.85);
        for (let i = 0; i < 60; i++) {
          const ph = (t / 400 + i * 0.137) % 1;
          dot(x0 + ((i * 71) % w) - ph * 50, y0 + ph * h, 0xa8c8e8, 0.3 + 0.4 * k, P - 3, P * 2);
        }
        if (Math.floor(t / 90) % 2 === 0) for (let n = 0; n < 2; n++) {
          const seed = Math.floor(t / 180) * 7 + n;
          const bx = cx + ((seed * 97) % 300) - 150;
          bolt(dot, bx, y0, bx + 20, cy + 40, 0xffe94a, 0.95, seed);
          ring(dot, bx + 20, cy + 40, 20, 0xffe94a, 0.7, 0.5);
        }
        break;
      }
      case 'psique': {
        // Ondas rosas desde el jefe, losas que se levantan solas y figuras que giran
        for (let n = 0; n < 4; n++) {
          const r = 10 + ((t / 4 + n * 70) % 280);
          ring(dot, cx, cy, r, n % 2 ? 0xff70d0 : 0xc070ff, 0.8 * (1 - r / 290), 0.75, P + 1);
        }
        const r = seeded(0x51c0);
        for (let i = 0; i < 16; i++) {
          const tx = x0 + q(r() * (w - 40));
          const ty = y0 + q(r() * (h - 40));
          const st = r() * 0.5;
          if (k < st) continue;
          const lift = Math.min(1, (k - st) / 0.4) * 30 + Math.sin(t / 200 + i) * 4;
          dot(tx, ty, 0x000000, 0.35, 35, 35);
          dot(tx, ty - lift, 0x5a3a6a, 0.9, 35, 35);
          dot(tx, ty - lift, 0xff70d0, 0.8, 35, P);
          dot(tx, ty - lift + 30, 0x2a1a3a, 0.9, 35, P);
        }
        for (let e = 0; e < 2; e++) {
          const ex = cx + (e ? 22 : -22);
          dot(ex - P, cy - 60, 0xff70d0, (Math.floor(t / 100) % 2) * 0.9, P * 3, P * 2);
        }
        break;
      }
      default:
        break;
    }
  });
}
