// Materia de cada tipo pintada con volumen (llama, gota, plasma, hoja, cristal, roca…) con Canvas: la usan los
// proyectiles, las firmas de los ataques y las ilustraciones de los iconos (skillPaint.ts). Nada de símbolos planos.
import type Phaser from 'phaser';
import { typeColor } from '../../data/types';
import { darkOf, hash, hdTexture, lightOf, mixColor, rgba } from './hdFx';

export type Ctx = CanvasRenderingContext2D;
export type P = readonly [number, number];
const TAU = Math.PI * 2;

/** Color con el que se pinta un tipo: los apagados (Siniestro, Fantasma…) suben un poco para que brillen. */
export const inkOf = (type: string): number => {
  const own: Record<string, number> = { dark: 0x7a3cb8, ghost: 0x7a5ad8, electric: 0xffc81e, steel: 0x9fb2d4, normal: 0xc8c2a8, rock: 0xb09858, ground: 0xd8a858, flying: 0x9a9cf8, fighting: 0xe04a30, ice: 0x6cd8f0 };
  return own[type] ?? typeColor(type);
};

/** Resplandor redondo. */
export function glow(c: Ctx, x: number, y: number, r: number, col: number, a = 1) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, rgba(col, a));
  g.addColorStop(0.4, rgba(col, a * 0.45));
  g.addColorStop(1, rgba(col, 0));
  c.fillStyle = g;
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
  c.fill();
}

const trace = (c: Ctx, pts: readonly P[], close = false) => {
  c.beginPath();
  pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  if (close) c.closePath();
};

/** Trazo de energía: resplandor del color, cuerpo claro y alma blanca. */
export function neon(c: Ctx, pts: readonly P[], w: number, col: number, a = 1) {
  c.save();
  c.lineCap = c.lineJoin = 'round';
  trace(c, pts);
  c.shadowColor = rgba(col, a);
  c.shadowBlur = w * 9;
  for (const [k, cc, al] of [[2.6, col, 0.55], [1.5, lightOf(col), 0.9], [0.65, 0xffffff, 1]] as const) {
    c.lineWidth = w * k;
    c.strokeStyle = rgba(cc, al * a);
    c.stroke();
  }
  c.restore();
}

/** Puntos de un relámpago: quiebros grandes y, dentro, otros pequeños. */
export function boltPath(x1: number, y1: number, x2: number, y2: number, sway: number, seed: number): P[] {
  let pts: P[] = [[x1, y1], [x2, y2]];
  let s = sway;
  for (let d = 0; d < 4; d++) {
    const out: P[] = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      const [ax, ay] = pts[i - 1];
      const [bx, by] = pts[i];
      const l = Math.hypot(bx - ax, by - ay) || 1;
      const o = (hash(seed * 3.7 + d * 31 + i * 7.1) - 0.5) * 2 * s;
      out.push([(ax + bx) / 2 - ((by - ay) / l) * o, (ay + by) / 2 + ((bx - ax) / l) * o], pts[i]);
    }
    pts = out;
    s *= 0.52;
  }
  return pts;
}

/** Relámpago con ramas. */
export function lightning(c: Ctx, x1: number, y1: number, x2: number, y2: number, w: number, col: number, seed: number, branches = 3) {
  const len = Math.hypot(x2 - x1, y2 - y1);
  const main = boltPath(x1, y1, x2, y2, len * 0.17, seed);
  const dir = Math.atan2(y2 - y1, x2 - x1);
  for (let b = 0; b < branches; b++) {
    const p = main[Math.floor(main.length * (0.22 + (b / Math.max(1, branches)) * 0.6))];
    const a = dir + (b % 2 ? 1 : -1) * (0.55 + hash(seed + b) * 0.55);
    const l = len * (0.2 + hash(seed + b * 5) * 0.2);
    neon(c, boltPath(p[0], p[1], p[0] + Math.cos(a) * l, p[1] + Math.sin(a) * l, l * 0.2, seed + b * 11 + 3), w * 0.45, col, 0.9);
  }
  neon(c, main, w, col);
}

const linear = (c: Ctx, x0: number, y0: number, x1: number, y1: number, stops: [number, number][]) => {
  const g = c.createLinearGradient(x0, y0, x1, y1);
  for (const [o, col] of stops) g.addColorStop(o, rgba(col));
  return g;
};

/** Esfera con luz arriba a la izquierda, borde encendido y reflejo. */
function ball(c: Ctx, r: number, col: number, clear = false) {
  const g = c.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.05, 0, 0, r);
  g.addColorStop(0, '#fff');
  g.addColorStop(0.3, rgba(lightOf(col), clear ? 0.75 : 1));
  g.addColorStop(0.72, rgba(col, clear ? 0.75 : 1));
  g.addColorStop(1, rgba(darkOf(col)));
  c.fillStyle = g;
  c.beginPath();
  c.arc(0, 0, r, 0, TAU);
  c.fill();
  c.strokeStyle = rgba(lightOf(col), 0.9);
  c.lineWidth = r * 0.09;
  c.beginPath();
  c.arc(0, 0, r * 0.88, 0.25, 1.9);
  c.stroke();
}

/** Llama de cuatro capas con lenguas; la punta hacia arriba. */
function flame(c: Ctx, r: number, cols: readonly number[], seed: number) {
  cols.forEach((col, i) => {
    const k = 1 - i * 0.23;
    const w = r * 0.8 * k;
    const h = r * 1.55 * k;
    const s = (hash(seed + i) - 0.5) * r * 0.5;
    const b = r * 0.72;
    c.fillStyle = linear(c, 0, b - h, 0, b, [[0, col], [1, i < cols.length - 1 ? mixColor(col, cols[i + 1], 0.45) : col]]);
    c.beginPath();
    c.moveTo(0, b);
    c.bezierCurveTo(-w * 1.25, b, -w * 1.2, b - h * 0.5, -w * 0.62, b - h * 0.72);
    c.quadraticCurveTo(-w * 0.55, b - h * 0.45, -w * 0.25, b - h * 0.5);
    c.quadraticCurveTo(-w * 0.35, b - h * 0.85, s * 0.8, b - h * 1.12);
    c.quadraticCurveTo(w * 0.12, b - h * 0.72, w * 0.42, b - h * 0.55);
    c.quadraticCurveTo(w * 0.62, b - h * 0.66, w * 0.6, b - h * 0.86);
    c.bezierCurveTo(w * 1.25, b - h * 0.45, w * 1.2, b, 0, b);
    c.fill();
  });
}

/** Trozo tallado (roca, cristal, metal): cada cara con su luz. */
function facets(c: Ctx, outline: readonly P[], core: P, col: number, shine: number) {
  outline.forEach((p, i) => {
    const q = outline[(i + 1) % outline.length];
    const nx = (p[0] + q[0]) / 2 - core[0];
    const ny = (p[1] + q[1]) / 2 - core[1];
    const l = (-nx * 0.55 - ny * 0.85) / (Math.hypot(nx, ny) || 1);
    c.fillStyle = rgba(l > 0 ? mixColor(col, 0xffffff, l * shine) : mixColor(col, 0x120a24, -l * 0.62));
    trace(c, [p, q, core], true);
    c.fill();
    c.strokeStyle = c.fillStyle;
    c.lineWidth = 0.5;
    c.stroke();
  });
}

/** Un trozo de materia del tipo, centrado en (x, y), de radio `r` y girado `rot`. Las llamas y gotas apuntan hacia arriba. */
export function element(c: Ctx, type: string, x: number, y: number, r: number, rot = 0, seed = 1, col = inkOf(type)) {
  const light = lightOf(col);
  c.save();
  c.translate(x, y);
  c.rotate(rot);
  switch (type) {
    case 'fire': glow(c, 0, 0, r * 1.7, 0xff5a10, 0.7); flame(c, r, [0xd8280c, 0xff6a14, 0xffb52a, 0xfff2a8], seed); break;
    case 'dragon': glow(c, 0, 0, r * 1.7, col, 0.8); flame(c, r, [0x3a18b0, 0x7048ff, 0x6cc8ff, 0xf0fbff], seed); break;
    case 'dark': glow(c, 0, 0, r * 1.7, 0xb03ae0, 0.7); flame(c, r, [0xc04cf0, 0x3a1258, 0x14061e, 0xf070ff], seed); break;
    case 'ghost': glow(c, 0, 0, r * 1.7, 0x8a6cff, 0.8); flame(c, r, [0x4a2aa8, 0x8a6cff, 0xc8b4ff, 0xffffff], seed); break;
    case 'water': case 'poison': {
      glow(c, 0, 0, r * 1.5, col, 0.7);
      if (type === 'water') {
        c.beginPath();
        c.moveTo(0, -r * 1.35);
        c.bezierCurveTo(r * 0.3, -r * 0.6, r * 0.9, -r * 0.2, r * 0.9, r * 0.3);
        c.arc(0, r * 0.3, r * 0.9, 0, Math.PI);
        c.bezierCurveTo(-r * 0.9, -r * 0.2, -r * 0.3, -r * 0.6, 0, -r * 1.35);
        const g = c.createRadialGradient(-r * 0.3, 0, r * 0.05, 0, r * 0.2, r * 1.2);
        for (const [o, cc] of [[0, 0xffffff], [0.25, light], [0.7, col], [1, darkOf(col)]] as const) g.addColorStop(o, rgba(cc));
        c.fillStyle = g;
        c.fill();
        c.strokeStyle = rgba(light, 0.95);
        c.lineWidth = r * 0.09;
        c.beginPath();
        c.arc(0, r * 0.3, r * 0.72, 0.3, 1.7);
        c.stroke();
      } else {
        ball(c, r * 0.95, col, true);
        for (const [bx, by, br] of [[r * 0.9, -r * 0.7, 0.34], [-r * 0.95, r * 0.6, 0.26], [r * 0.3, r * 0.35, 0.22]] as const) {
          c.save();
          c.translate(bx, by);
          ball(c, r * br, lightOf(col));
          c.restore();
        }
      }
      break;
    }
    case 'electric': {
      glow(c, 0, 0, r * 2, 0xffd21e, 0.9);
      // Descargas finas y rectas de quiebro corto: gordas y curvas parecían los rayos de un sol
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * TAU + hash(seed + i) * 0.6;
        const l = r * (i % 3 === 0 ? 1.9 : 1.05 + hash(seed + i * 3) * 0.4);
        const p = Array.from({ length: 5 }, (_, k) => {
          const d = r * 0.5 + (l - r * 0.5) * (k / 4);
          const o = k === 0 || k === 4 ? 0 : (k % 2 ? 1 : -1) * r * 0.13 * (0.6 + hash(seed + i + k));
          return [Math.cos(a) * d - Math.sin(a) * o, Math.sin(a) * d + Math.cos(a) * o] as P;
        });
        c.lineJoin = 'miter';
        trace(c, p);
        c.lineWidth = r * 0.13;
        c.strokeStyle = 'rgba(255,170,20,.7)';
        c.stroke();
        c.lineWidth = r * 0.055;
        c.strokeStyle = '#fffbe0';
        c.stroke();
      }
      const g = c.createRadialGradient(0, 0, 0, 0, 0, r * 0.95);
      for (const [o, cc, a] of [[0, 0xffffff, 1], [0.45, 0xfff8b8, 1], [0.8, 0xffd21e, 0.9], [1, 0xff9a10, 0]] as const) g.addColorStop(o, rgba(cc, a));
      c.fillStyle = g;
      c.beginPath();
      c.arc(0, 0, r * 0.95, 0, TAU);
      c.fill();
      break;
    }
    case 'grass': {
      glow(c, 0, 0, r * 1.5, col, 0.6);
      const half = (s: number) => {
        c.beginPath();
        c.moveTo(0, -r * 1.3);
        c.bezierCurveTo(s * r * 0.95, -r * 0.6, s * r * 0.8, r * 0.6, 0, r * 1.05);
        c.fill();
      };
      c.fillStyle = linear(c, 0, -r, 0, r, [[0, 0xe6ff8a], [0.5, 0x7ad84a], [1, 0x2f9a3c]]);
      half(-1);
      c.fillStyle = linear(c, 0, -r, 0, r, [[0, 0xa8e85a], [0.5, 0x3aa83e], [1, 0x14602a]]);
      half(1);
      c.strokeStyle = 'rgba(240,255,190,.9)';
      c.lineWidth = r * 0.08;
      trace(c, [[0, -r * 1.2], [0, r * 1.35]]);
      c.stroke();
      c.lineWidth = r * 0.045;
      for (const k of [-0.55, -0.15, 0.25]) {
        trace(c, [[-r * 0.42, k * r - r * 0.1], [0, k * r + r * 0.25], [r * 0.42, k * r - r * 0.1]]);
        c.stroke();
      }
      break;
    }
    case 'ice': {
      glow(c, 0, 0, r * 1.7, 0x8aeaff, 0.8);
      for (const [a, k] of [[-0.75, 0.68], [0.75, 0.68], [0, 1]]) {
        c.save();
        c.rotate(a);
        const h = r * 1.35 * k;
        const w = r * 0.42 * k;
        facets(c, [[0, -h], [w, -h * 0.4], [w * 0.75, h * 0.7], [0, h * 0.95], [-w * 0.75, h * 0.7], [-w, -h * 0.4]], [w * 0.15, -h * 0.1], 0x7ee0fa, 0.95);
        c.restore();
      }
      break;
    }
    case 'rock': case 'ground': case 'steel': {
      glow(c, 0, 0, r * 1.5, type === 'steel' ? 0xd0e4ff : 0xffb850, 0.5);
      if (type === 'steel') {
        facets(c, [[0, -r * 1.4], [r * 0.5, -r * 0.2], [r * 0.3, r], [0, r * 1.25], [-r * 0.3, r], [-r * 0.5, -r * 0.2]], [r * 0.08, 0], 0xa8b8d8, 1);
        neon(c, [[0, -r * 1.3], [r * 0.08, 0], [0, r * 1.1]], r * 0.035, 0xffffff, 0.9);
      } else {
        const n = 8;
        const pts = Array.from({ length: n }, (_, i) => {
          const a = (i / n) * TAU;
          const l = r * (0.85 + hash(seed * 3 + i) * 0.35);
          return [Math.cos(a) * l, Math.sin(a) * l * 0.92] as P;
        });
        facets(c, pts, [-r * 0.15, -r * 0.2], type === 'rock' ? 0x9c8a68 : 0xc08a4a, 0.75);
        neon(c, boltPath(-r * 0.2, -r * 0.5, r * 0.35, r * 0.6, r * 0.25, seed), r * 0.04, 0xff9a30, 0.9);
      }
      break;
    }
    case 'psychic': {
      glow(c, 0, 0, r * 1.7, col, 0.9);
      c.shadowColor = rgba(col);
      c.shadowBlur = r;
      for (let i = 0; i < 3; i++) {
        c.strokeStyle = rgba(i === 1 ? 0xffffff : light, 0.95);
        c.lineWidth = r * (0.13 - i * 0.025);
        c.beginPath();
        c.ellipse(0, 0, r * (1.25 - i * 0.12), r * 0.42, (i * Math.PI) / 3 + 0.3, 0, TAU);
        c.stroke();
      }
      ball(c, r * 0.52, col);
      break;
    }
    case 'flying': {
      glow(c, 0, 0, r * 1.5, col, 0.6);
      for (const [k, a] of [[1, 1], [0.66, 0.85], [0.36, 0.7]]) {
        c.fillStyle = linear(c, -r, 0, r, 0, [[0, 0xffffff], [0.5, light], [1, col]]);
        c.globalAlpha = a;
        c.beginPath();
        c.moveTo(r * 0.9 * k, -r * 1.25 * k);
        c.quadraticCurveTo(-r * 1.5 * k, 0, r * 0.9 * k, r * 1.25 * k);
        c.quadraticCurveTo(-r * 0.55 * k, 0, r * 0.9 * k, -r * 1.25 * k);
        c.fill();
      }
      break;
    }
    case 'bug': {
      glow(c, 0, 0, r * 1.5, 0xc8e838, 0.7);
      c.fillStyle = linear(c, -r * 0.4, 0, r * 0.45, 0, [[0, 0xf4ffa0], [0.45, 0xb4cc20], [1, 0x4a5a08]]);
      c.beginPath();
      c.moveTo(0, -r * 1.45);
      c.quadraticCurveTo(r * 0.62, r * 0.1, r * 0.42, r * 0.8);
      c.quadraticCurveTo(0, r * 1.2, -r * 0.42, r * 0.8);
      c.quadraticCurveTo(-r * 0.62, r * 0.1, 0, -r * 1.45);
      c.fill();
      c.strokeStyle = 'rgba(50,60,0,.75)';
      c.lineWidth = r * 0.1;
      for (const k of [0.1, 0.42, 0.72]) {
        c.beginPath();
        c.moveTo(-r * 0.46, r * k);
        c.quadraticCurveTo(0, r * (k + 0.22), r * 0.46, r * k);
        c.stroke();
      }
      break;
    }
    case 'fairy': case 'fighting': default: {
      // Estrella de luz (Hada), golpe (Lucha) o esfera de energía (Normal)
      glow(c, 0, 0, r * 1.7, col, 0.95);
      if (type === 'fighting') {
        for (let i = 0; i < 11; i++) {
          const a = (i / 11) * TAU + hash(seed + i) * 0.3;
          const l = r * (1 + hash(seed + i * 7) * 0.65);
          c.fillStyle = rgba(i % 2 ? 0xffd840 : 0xff5a28);
          trace(c, [[Math.cos(a - 0.2) * r * 0.45, Math.sin(a - 0.2) * r * 0.45], [Math.cos(a) * l, Math.sin(a) * l], [Math.cos(a + 0.2) * r * 0.45, Math.sin(a + 0.2) * r * 0.45]], true);
          c.fill();
        }
      } else {
        for (const [a, l] of [[0, 1.6], [Math.PI / 2, 1.6], [Math.PI / 4, 0.95], [-Math.PI / 4, 0.95]]) neon(c, [[Math.cos(a) * -l * r, Math.sin(a) * -l * r], [Math.cos(a) * l * r, Math.sin(a) * l * r]], r * 0.05, col, 0.9);
      }
      ball(c, r * 0.6, type === 'fighting' ? 0xffa030 : col);
    }
  }
  c.restore();
}

/** Textura suelta de la materia de un tipo (64 × 64), ya con su color. Tres variantes para que no salgan iguales. */
export const elementTexture = (scene: Phaser.Scene, type: string, variant = 0) =>
  hdTexture(scene, `elem-${type}-${variant % 3}`, 64, 64, 2, (c) => element(c, type, 32, 34, 14, 0, 3 + (variant % 3) * 17));
