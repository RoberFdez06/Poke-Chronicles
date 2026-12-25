// Ilustración de cada poder para su icono (64 × 64): la escena del ataque de verdad (el chorro, el rayo, la ola, los
// zarpazos…) hecha con la materia de su tipo (elementArt.ts), sobre un fondo oscuro con luz. Sin símbolos.
import type Phaser from 'phaser';
import type { Motif } from '../../data/moveSignatures';
import type { PatternKind } from '../../data/movePatterns';
import { boltPath, type Ctx, element, glow, inkOf, lightning, neon, type P } from './elementArt';
import { hash, hdTexture, lightOf, mixColor, rgba } from './hdFx';

const TAU = Math.PI * 2;

/** Cinta curva que se afina: estela de un proyectil, zarpazo, corte… */
function swoosh(c: Ctx, from: P, ctrl: P, to: P, w: number, col: number, a = 1) {
  c.save();
  c.shadowColor = rgba(col, a);
  c.shadowBlur = 16;
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const l = Math.hypot(dx, dy) || 1;
  const n: P = [-dy / l, dx / l];
  for (const [k, cc, al] of [[1, col, 0.85], [0.62, lightOf(col), 1], [0.26, 0xffffff, 1]] as const) {
    const g = c.createLinearGradient(from[0], from[1], to[0], to[1]);
    g.addColorStop(0, rgba(cc, 0));
    g.addColorStop(0.35, rgba(cc, al * a * 0.7));
    g.addColorStop(1, rgba(cc, al * a));
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(from[0], from[1]);
    c.quadraticCurveTo(ctrl[0] + n[0] * w * k, ctrl[1] + n[1] * w * k, to[0] + n[0] * w * k * 0.4, to[1] + n[1] * w * k * 0.4);
    c.lineTo(to[0] - n[0] * w * k * 0.4, to[1] - n[1] * w * k * 0.4);
    c.quadraticCurveTo(ctrl[0] - n[0] * w * k, ctrl[1] - n[1] * w * k, from[0], from[1]);
    c.fill();
  }
  c.restore();
}

/** Corte en media luna con filo blanco. */
function slash(c: Ctx, x1: number, y1: number, x2: number, y2: number, bend: number, w: number, col: number) {
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  const l = Math.hypot(x2 - x1, y2 - y1) || 1;
  const nx = -(y2 - y1) / l;
  const ny = (x2 - x1) / l;
  c.save();
  c.shadowColor = rgba(col);
  c.shadowBlur = 14;
  for (const [k, cc] of [[1, col], [0.66, lightOf(col)], [0.3, 0xffffff]] as const) {
    c.fillStyle = rgba(cc);
    c.beginPath();
    c.moveTo(x1, y1);
    c.quadraticCurveTo(mx + nx * bend, my + ny * bend, x2, y2);
    c.quadraticCurveTo(mx + nx * (bend + w * k), my + ny * (bend + w * k), x1, y1);
    c.fill();
  }
  c.restore();
}

/** Golpes cuerpo a cuerpo: se ve la marca que dejan. Devuelve si el motivo tenía dibujo propio. */
function melee(c: Ctx, motif: Motif, type: string, col: number): boolean {
  switch (motif) {
    case 'zarpas': for (let i = 0; i < 3; i++) slash(c, 22 + i * 14, 6 + i * 2, 6 + i * 15, 58 - (2 - i) * 2, -7, 8, col); return true;
    case 'luna': slash(c, 50, 4, 14, 60, -30, 15, col); slash(c, 60, 14, 32, 62, -18, 6, col); return true;
    case 'colmillos':
      for (const [y, s] of [[8, 1], [56, -1]]) for (const x of [15, 27, 39, 51]) {
        const h = (x === 27 || x === 39 ? 17 : 25) * s;
        c.save();
        c.shadowColor = rgba(col);
        c.shadowBlur = 12;
        const g = c.createLinearGradient(0, y, 0, y + h);
        g.addColorStop(0, rgba(col));
        g.addColorStop(0.5, rgba(lightOf(col)));
        g.addColorStop(1, '#fff');
        c.fillStyle = g;
        c.beginPath();
        c.moveTo(x - 6, y);
        c.quadraticCurveTo(x - 3, y + h * 0.6, x + (32 - x) * 0.12, y + h);
        c.quadraticCurveTo(x + 4, y + h * 0.5, x + 6, y);
        c.fill();
        c.restore();
      }
      glow(c, 32, 32, 15, lightOf(col), 0.9);
      return true;
    case 'puno':
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU + 0.15;
        const l = i % 2 ? 27 : 36;
        swoosh(c, [32 + Math.cos(a) * l, 32 + Math.sin(a) * l], [32 + Math.cos(a) * 20, 32 + Math.sin(a) * 20], [32 + Math.cos(a) * 8, 32 + Math.sin(a) * 8], 4, col);
      }
      element(c, type, 32, 32, 13, 0.2, 5, col);
      return true;
    default: return false;
  }
}

/** Trozos de materia pequeños repartidos, para dar vida al fondo. */
function motes(c: Ctx, type: string, n: number, seed: number, col: number) {
  for (let i = 0; i < n; i++) {
    c.globalAlpha = 0.55 + hash(seed + i) * 0.4;
    element(c, type, 6 + hash(seed + i * 3) * 52, 6 + hash(seed + i * 5) * 52, 1.8 + hash(seed + i * 7) * 2.2, hash(seed + i) * TAU, seed + i, col);
  }
  c.globalAlpha = 1;
}

function scene(c: Ctx, kind: PatternKind, motif: Motif, type: string, col: number, n: number, seed: number) {
  const light = lightOf(col);
  const zap = type === 'electric';
  const at = (a: number, r: number, k = 1): P => [32 + Math.cos(a) * r, 32 + Math.sin(a) * r * k];
  switch (kind) {
    case 'shot': {
      if (melee(c, motif, type, col)) return;
      const list: [number, number, number][] = n >= 3 ? [[46, 14, 8], [50, 34, 9], [32, 50, 8]] : n === 2 ? [[48, 20, 10], [40, 45, 10]] : [[41, 23, 15]];
      for (const [x, y, r] of list) {
        if (zap) lightning(c, x - r * 3, y + r * 2.6, x, y, r * 0.13, col, seed + x, 2);
        else swoosh(c, [x - r * 3.1, y + r * 2.7], [x - r * 1.5, y + r * 1.1], [x, y], r * 1.25, col);
      }
      for (const [x, y, r] of list) element(c, type, x, y, r, ['flying'].includes(type) ? Math.PI * 0.75 : Math.PI / 4, seed + x, col);
      return;
    }
    case 'beam':
      c.save();
      c.translate(32, 32);
      c.rotate(-Math.PI / 4);
      for (const [h, cc, a] of [[21, col, 0.35], [14, col, 1], [9.5, light, 1], [5, 0xffffff, 1]] as const) {
        const g = c.createLinearGradient(0, -h, 0, h);
        g.addColorStop(0, rgba(cc, 0));
        g.addColorStop(0.3, rgba(cc, a));
        g.addColorStop(0.7, rgba(cc, a));
        g.addColorStop(1, rgba(cc, 0));
        c.fillStyle = g;
        c.fillRect(-50, -h, 100, h * 2);
      }
      for (const s of [1, -1]) neon(c, zap ? boltPath(-46, s * 9, 46, s * 11, 12, seed + s) : Array.from({ length: 40 }, (_, i) => [-46 + i * 2.4, Math.sin(i * 0.42) * 14 * s] as P), 0.9, col);
      c.restore();
      glow(c, 12, 52, 20, light, 0.95);
      glow(c, 12, 52, 11, 0xffffff, 1);
      motes(c, type, 5, seed, col);
      return;
    case 'stream':
      for (let i = 0; i < 26; i++) {
        const f = i / 26;
        const x = 6 + f * 48;
        const y = 56 - f * 40 + (hash(seed + i) - 0.5) * 34 * f;
        glow(c, x, y, 7 + f * 15, i % 3 ? col : light, 0.75 * (1 - f * 0.5));
      }
      swoosh(c, [52, 14], [28, 34], [7, 57], 13, light);
      for (const [x, y, r] of [[24, 36, 6], [36, 32, 7], [34, 16, 8], [50, 30, 9], [51, 11, 10]]) element(c, type, x, y, r, Math.PI / 4 + (hash(x) - 0.5), seed + x, col);
      return;
    case 'nova':
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU;
        if (zap) neon(c, boltPath(32, 32, ...at(a, 31), 5, seed + i), 0.9, col);
        else swoosh(c, at(a, 6), at(a, 18), at(a, 28), 3.6, col);
      }
      for (let i = 0; i < 6; i++) element(c, type, ...at((i / 6) * TAU + 0.26, 23), 5.5, (i / 6) * TAU + 0.26 + Math.PI / 2, seed + i, col);
      glow(c, 32, 32, 18, light, 1);
      glow(c, 32, 32, 10, 0xffffff, 1);
      return;
    case 'quake':
      for (const [r, w] of [[29, 1.6], [20, 1.2]]) neon(c, Array.from({ length: 41 }, (_, i) => [32 + Math.cos((i / 40) * TAU) * r, 47 + Math.sin((i / 40) * TAU) * r * 0.42] as P), w, col);
      for (const a of [2.6, 0.5, 1.4, 3.6]) neon(c, boltPath(32, 47, 32 + Math.cos(a) * 30, 47 + Math.sin(a) * 14, 6, seed + a), 0.8, 0xff9a30, 0.9);
      for (const [x, y, r, a] of [[12, 38, 8, -0.45], [52, 38, 8, 0.45], [22, 30, 10, -0.2], [43, 30, 10, 0.22], [32, 25, 15, 0]]) element(c, type, x, y, r, a, seed + x, col);
      return;
    case 'rain':
      if (zap) {
        for (let i = 0; i < 9; i++) glow(c, 4 + i * 7, 6 + hash(seed + i) * 6, 13, i % 2 ? 0x5a4a88 : 0x2c2450, 0.95);
        lightning(c, 36, 8, 28, 60, 1.9, col, seed + 2, 4);
        lightning(c, 14, 10, 10, 46, 0.9, col, seed + 5, 1);
        lightning(c, 54, 10, 55, 50, 1, col, seed + 9, 1);
        glow(c, 28, 60, 18, 0xffffff, 0.9);
        return;
      }
      for (const [x, y, r] of [[14, 28, 7], [52, 20, 6], [34, 44, 12]]) {
        swoosh(c, [x + r * 1.6, y - r * 4.4], [x + r * 0.8, y - r * 2], [x, y], r * 1.2, col);
        element(c, type, x, y, r, 0.35, seed + x, col);
      }
      return;
    case 'lob':
      neon(c, Array.from({ length: 24 }, (_, i) => [5 + i * 1.7, 54 - Math.sin((i / 23) * Math.PI * 0.62) * 40] as P), 1, col, 0.7);
      for (let i = 0; i < 9; i++) swoosh(c, [42 + Math.cos(i * 0.7) * 26, 36 + Math.sin(i * 0.7) * 26], [42 + Math.cos(i * 0.7) * 18, 36 + Math.sin(i * 0.7) * 18], [42, 36], 3, col, 0.8);
      element(c, type, 42, 36, 16, 0.4, seed, col);
      return;
    case 'orbit':
      for (const r of [25]) neon(c, Array.from({ length: 49 }, (_, i) => [32 + Math.cos((i / 48) * TAU) * r, 32 + Math.sin((i / 48) * TAU) * r] as P), 0.9, col, 0.75);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * TAU + 0.5;
        const t = Array.from({ length: 10 }, (_, j) => at(a - 0.95 + j * 0.105, 25));
        neon(c, t, 2, col, 0.85);
        element(c, type, ...at(a, 25), 8, a, seed + i, col);
      }
      glow(c, 32, 32, 14, light, 0.8);
      return;
    case 'vortex':
      for (let i = 0; i < 11; i++) {
        const f = i / 10;
        const rx = 5 + f * f * 22 + f * 3;
        const y = 57 - f * 48;
        const x = 32 + Math.sin(i * 0.8) * 4 * f;
        c.fillStyle = rgba(mixColor(col, i % 2 ? 0xffffff : 0x1a1030, 0.35), 0.6);
        c.beginPath();
        c.ellipse(x, y, rx, rx * 0.32, 0, 0, TAU);
        c.fill();
        neon(c, Array.from({ length: 14 }, (_, j) => [x + Math.cos(0.1 + j * 0.21 + (i % 3) * 0.12) * rx, y + Math.sin(0.1 + j * 0.21) * rx * 0.32] as P), 0.6 + f * 0.8, col);
      }
      motes(c, type, 6, seed, col);
      return;
    case 'wall':
      for (let k = 0; k < 3; k++) {
        const y = 14 + k * 13;
        const g = c.createLinearGradient(0, y, 0, y + 34);
        g.addColorStop(0, rgba(light));
        g.addColorStop(0.35, rgba(col));
        g.addColorStop(1, rgba(mixColor(col, 0x080820, 0.7)));
        c.fillStyle = g;
        const crest = Array.from({ length: 33 }, (_, i) => [i * 2, y + 5 + Math.sin(i * 0.36 + k * 1.7) * 6] as P);
        c.beginPath();
        crest.forEach(([x, yy], i) => (i ? c.lineTo(x, yy) : c.moveTo(x, yy)));
        c.lineTo(66, 66);
        c.lineTo(-2, 66);
        c.fill();
        neon(c, crest, 1.1, light);
      }
      for (const [x, y, r] of [[14, 9, 4], [34, 7, 5], [52, 12, 4]]) element(c, type, x, y, r, 0.3, seed + x, col);
      return;
    case 'chain': {
      const p: P[] = [[8, 12], [34, 22], [20, 42], [54, 54]];
      for (let i = 1; i < p.length; i++) lightning(c, ...p[i - 1], ...p[i], 1.5, col, seed + i, 2);
      p.forEach(([x, y], i) => {
        glow(c, x, y, 13, light, 0.95);
        if (!zap) element(c, type, x, y, i === 3 ? 9 : 5.5, 0.4, seed + i, col);
        else glow(c, x, y, i === 3 ? 9 : 6, 0xffffff, 1);
      });
      return;
    }
    case 'eruption':
      neon(c, boltPath(-2, 56, 66, 56, 5, seed), 1.4, col);
      for (const [x, h, w] of [[13, 30, 8], [51, 34, 9], [32, 50, 13]]) {
        const g = c.createLinearGradient(0, 58 - h, 0, 58);
        g.addColorStop(0, rgba(light, 0));
        g.addColorStop(0.35, rgba(light));
        g.addColorStop(1, rgba(col));
        c.fillStyle = g;
        c.beginPath();
        c.moveTo(x - w * 0.45, 58);
        c.quadraticCurveTo(x - w * 0.3, 58 - h * 0.6, x - w * 0.95, 58 - h);
        c.lineTo(x + w * 0.95, 58 - h);
        c.quadraticCurveTo(x + w * 0.3, 58 - h * 0.6, x + w * 0.45, 58);
        c.fill();
        neon(c, [[x, 57], [x + 1, 58 - h * 0.85]], w * 0.12, light);
        element(c, type, x, 60 - h, w * 0.62, 0, seed + x, col);
      }
      return;
    case 'mine': {
      for (const [r, w] of [[28, 1.4], [21, 0.8]]) neon(c, Array.from({ length: 41 }, (_, i) => [32 + Math.cos((i / 40) * TAU) * r, 38 + Math.sin((i / 40) * TAU) * r * 0.62] as P), w, col);
      for (const o of [0, Math.PI]) neon(c, Array.from({ length: 4 }, (_, i) => [32 + Math.cos(o + Math.PI / 2 + (i / 3) * TAU) * 21, 38 + Math.sin(o + Math.PI / 2 + (i / 3) * TAU) * 13] as P), 0.7, col, 0.8);
      element(c, type, 32, 30, 15, 0, seed, col);
      return;
    }
    case 'dash':
      for (const [y, w, x] of [[16, 4, 2], [48, 4, 6], [24, 6, -4], [41, 6, -2]]) swoosh(c, [x, y + 6], [22, y + 3], [46, 32 + (y - 32) * 0.4], w, col, 0.85);
      swoosh(c, [-4, 42], [22, 36], [46, 29], 15, col);
      slash(c, 46, 6, 46, 56, -20, 10, col);
      element(c, type, 44, 30, 12, Math.PI / 2, seed, col);
  }
}

export interface SkillArt { type: string; type2?: string; kind: PatternKind; motif: Motif; n: number }

/** Icono ilustrado de un poder. En las fusiones, dos cometas de sus dos tipos que se cruzan. */
export function skillIcon(sc: Phaser.Scene, a: SkillArt): string {
  return hdTexture(sc, `skill-${a.type}-${a.type2 ?? ''}-${a.kind}-${a.motif}-${a.n}`, 64, 64, 3, (c) => {
    const col = inkOf(a.type);
    const col2 = a.type2 ? inkOf(a.type2) : col;
    const seed = [...`${a.kind}${a.motif}`].reduce((s, ch) => (s * 31 + ch.charCodeAt(0)) % 997, 7);
    c.beginPath();
    c.roundRect(1, 1, 62, 62, 13);
    c.save();
    c.clip();
    const bg = c.createRadialGradient(34, 30, 2, 32, 32, 46);
    bg.addColorStop(0, rgba(mixColor(col, 0x0a0820, 0.42)));
    bg.addColorStop(0.55, rgba(mixColor(mixColor(col, col2, 0.5), 0x0a0820, 0.72)));
    bg.addColorStop(1, rgba(mixColor(col2, 0x05040f, 0.9)));
    c.fillStyle = bg;
    c.fillRect(0, 0, 64, 64);
    if (a.type2) {
      const comet = (type: string, cc: number, s: number) => {
        const arc = Array.from({ length: 16 }, (_, i) => {
          const t = s * Math.PI + i * 0.17;
          return [32 + Math.cos(t) * 19, 32 + Math.sin(t) * 19] as P;
        });
        arc.forEach(([x, y], i) => glow(c, x, y, 3 + i * 0.75, cc, 0.35 + i * 0.03));
        neon(c, arc.slice(5), 1.6, cc);
        element(c, type, ...arc[15], 11, s * Math.PI, seed + s, cc);
      };
      comet(a.type, col, 0);
      comet(a.type2, col2, 1);
      glow(c, 32, 32, 13, 0xffffff, 1);
    } else scene(c, a.kind, a.motif, a.type, col, a.n, seed);
    // Viñeta y brillo de cristal
    const v = c.createRadialGradient(32, 30, 26, 32, 32, 47);
    v.addColorStop(0, 'rgba(4,3,14,0)');
    v.addColorStop(1, 'rgba(4,3,14,.75)');
    c.fillStyle = v;
    c.fillRect(0, 0, 64, 64);
    const hi = c.createLinearGradient(0, 0, 0, 22);
    hi.addColorStop(0, 'rgba(255,255,255,.22)');
    hi.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = hi;
    c.fillRect(0, 0, 64, 22);
    c.restore();
    // Marco: oscuro por fuera, metal del color del tipo por dentro
    const rim = c.createLinearGradient(0, 0, 64, 64);
    rim.addColorStop(0, rgba(mixColor(lightOf(col), 0xffffff, 0.45)));
    rim.addColorStop(0.5, rgba(col));
    rim.addColorStop(1, rgba(mixColor(col2, 0x05040f, 0.35)));
    for (const [o, w, s] of [[1.2, 2.4, '#07061a'], [3, 2, rim]] as const) {
      c.beginPath();
      c.roundRect(o, o, 64 - o * 2, 64 - o * 2, 14 - o);
      c.lineWidth = w;
      c.strokeStyle = s;
      c.stroke();
    }
  });
}
