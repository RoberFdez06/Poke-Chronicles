// Símbolos de los ataques (llama, rayo, garra, espiral…) dibujados con trazos suaves en un cuadro de 24 × 24. Sirven para
// las firmas de los ataques (moveFx2.ts), los proyectiles y partículas (typeFx.ts) y el icono de cada poder.
import type Phaser from 'phaser';
import type { Motif } from '../../data/moveSignatures';
import type { PatternKind } from '../../data/movePatterns';
import { darkOf, hdTexture, lightOf, mixColor, rgba } from './hdFx';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
/** Círculo como trazado (para agujeros con «evenodd»). */
const c = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0Z`;
const around = (n: number, r: (i: number) => number, off = -Math.PI / 2) =>
  `M${Array.from({ length: n }, (_, i) => `${(12 + Math.cos(off + (i / n) * TAU) * r(i)).toFixed(2)} ${(12 + Math.sin(off + (i / n) * TAU) * r(i)).toFixed(2)}`).join('L')}Z`;
const spiral = Array.from({ length: 40 }, (_, i) => `${i ? 'L' : 'M'}${(12 + Math.cos(i * 0.36) * (1 + i * 0.235)).toFixed(2)} ${(12 + Math.sin(i * 0.36) * (1 + i * 0.235)).toFixed(2)}`).join('');

/** `f`: relleno (los trazados interiores son agujeros); `s`: solo línea, de grosor `w`. */
interface Glyph { f?: string; s?: string; w?: number }
export const GLYPHS: Record<Motif | 'esquirla' | 'rafaga' | 'bola', Glyph> = {
  llamas: { f: 'M13 1c1 5 7 8 7 14a8 8 0 0 1-16 0c0-4 3-6 4-9 1 2 2 3 3 3 2-3 2-5 2-8ZM12 13c2 2 3.4 3.4 3.4 5.4a3.4 3.4 0 0 1-6.8 0c0-2 1.4-3.4 3.4-5.4Z' },
  burbujas: { f: c(9, 14, 7) + c(18, 6.5, 4.2) + c(19.5, 17, 2.4) + c(6.6, 11.4, 1.7) + c(16.8, 5.4, 1) },
  chispas: { f: 'M14 1 4 14h7l-2 9L20 9.5h-7L14 1Z' },
  hojas: { f: 'M22 2C11 1 3 7 4 16l-2.5 5.2 2 .9L6 18c9 1.4 16-5 16-16ZM6.6 16.6 17 7.2l-.7-.7L6 15.8Z' },
  copos: { s: 'M12 1.5v21M3 6.8l18 10.4M3 17.2 21 6.8M8.8 3.6 12 6.6l3.2-3M8.8 20.4l3.2-3 3.2 3M2.8 10.8l4.2-1.2L6 5.3M21.2 13.2l-4.2 1.2 1 4.3M2.8 13.2l4.2 1.2-1 4.3M21.2 10.8l-4.2-1.2 1-4.3', w: 1.7 },
  puno: { f: 'M4 9.5C4 6.5 7.5 6 8 7.5 8 4.5 12 4.5 12.2 7 12.5 4.5 16.2 4.8 16.3 7.5 17 6 20.5 6.5 20.5 9.5V14c0 5-3.5 8-8.3 8S4 19 4 15.5ZM8 8.5v4h1v-4ZM12.2 8.3v4.2h1V8.3ZM16.3 8.7v3.8h1V8.7ZM6 14.5v1.2l8 1v-1.2Z' },
  gotas: { f: 'M12 1.5c4.5 6 7.5 9 7.5 13.5a7.5 7.5 0 0 1-15 0C4.5 10.5 7.5 7.5 12 1.5ZM7.2 14.8A4.8 4.8 0 0 0 12 19.8v-1.7a3.2 3.2 0 0 1-3.1-3.3Z' },
  terrones: { f: 'M2 17l3-8 6-5 8 3 3 8-6 6H7ZM10.5 8.5l2 4.5-2.5 3.5 1.2.8 2.9-4.2-2.2-5Z' },
  plumas: { f: 'M21.5 1.5C11 2.5 5.5 8 5.5 15L2 22l1.8.8L7 17.5C16 17.5 21 11 21.5 1.5ZM7.3 15.6 16 7l-.7-.7L7 14.4ZM9 17.2l5-1.2-3.6-.2Z' },
  ojo: { f: 'M1 12C5 4.5 19 4.5 23 12 19 19.5 5 19.5 1 12Z' + c(12, 12, 4.8) + c(12, 12, 2.3) },
  cuerno: { f: 'M12 1c1.5 8 5 14 9 20-6 2.4-12 2.4-18 0C7 15 10.5 9 12 1ZM8.3 13.6h7.4l.8 1.6H7.5ZM6.3 17.6h11.4l.9 1.5H5.4Z' },
  rocas: { f: 'M1.5 21l2-8L9 9.5l5 4.5 1 7ZM12.5 11l3-7 5 2 2.5 8.5L19 20h-2.6l-1-7ZM6 14.5l3-2 1 .8-3 2.2Z' },
  espectros: { f: 'M12 1.5c5.3 0 8.5 4 8.5 9.5v11.5L17 19.3l-2.5 3.2L12 19.3l-2.5 3.2L7 19.3l-3.5 3.2V11c0-5.5 3.2-9.5 8.5-9.5Z' + c(8.8, 10, 1.9) + c(15.2, 10, 1.9) },
  colmillos: { f: 'M2 3h20v4.5l-3 1L17 22l-3.3-12.8h-3.4L7 22 5 8.5l-3-1Z' },
  zarpas: { f: 'M5 1.5c3.5 6 3.5 14-1.5 21C5 16 4.5 8.5 2 4ZM13.5 1c3.5 7 3.3 15.5-1.5 22.5 1.3-8 .8-15.5-1.8-20ZM21.5 1.5c3 6.5 2.8 14-1.5 21C21.3 15 20.8 8.5 18.5 4Z' },
  engranajes: { f: around(32, (i) => (i % 4 < 2 ? 11 : 8.3)) + c(12, 12, 3.6) },
  corazones: { f: 'M12 22C4 15.5 1.5 12 1.5 8a5.4 5.4 0 0 1 10.5-2A5.4 5.4 0 0 1 22.5 8c0 4-2.5 7.5-10.5 14ZM4.3 8A2.9 2.9 0 0 1 7 5V6.4A1.6 1.6 0 0 0 5.7 8Z' },
  estrellas: { f: around(10, (i) => (i % 2 ? 4.9 : 11.3)) },
  anillo: { f: c(12, 12, 10.8) + c(12, 12, 7.3) + c(12, 12, 3) },
  runa: { s: 'M12 1.5l9 5.2v10.6l-9 5.2-9-5.2V6.7ZM12 6v12M7 9l10 6M17 9 7 15', w: 1.9 },
  notas: { f: 'M9 4.5 21.5 2v14.5a3.4 2.9 0 1 1-2-2.6V7L11 8.7v11a3.4 2.9 0 1 1-2-2.6Z' },
  luna: { f: 'M16.5 1.5A10.9 10.9 0 1 0 19 21 12.5 12.5 0 0 1 16.5 1.5Z' },
  rombo: { f: 'M12 .5l8 9.5-8 13.5L4 10ZM12 4 7.5 9.6h9ZM8 11.2l4 7.3 0-7.3Z' },
  espiral: { s: spiral, w: 2.5 },
  esquirla: { f: 'M1.5 1.5 14 7.5 22.5 22.5 7.5 14ZM5 5l6.5 7 1.5-2.5Z' },
  rafaga: { f: 'M2.5 12C5 5 11 1.5 21 1.5 13.5 6 12 9 12 12s1.5 6 9 10.5C11 22.5 5 19 2.5 12Z' },
  bola: { f: c(12, 12, 9) },
};
export type GlyphId = keyof typeof GLYPHS;

/** Pinta el símbolo con el relleno puesto, centrado en (x, y) y de lado `size`. */
export function paintGlyph(ctx: Ctx, id: GlyphId, x: number, y: number, size: number, rot = 0) {
  const g = GLYPHS[id];
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(size / 24, size / 24);
  ctx.translate(-12, -12);
  if (g.f) ctx.fill(new Path2D(g.f), 'evenodd');
  if (g.s) {
    ctx.strokeStyle = ctx.fillStyle;
    ctx.lineWidth = g.w ?? 2;
    ctx.lineCap = ctx.lineJoin = 'round';
    ctx.stroke(new Path2D(g.s));
  }
  ctx.restore();
}

/** Símbolo blanco con luz alrededor, para teñir (64 × 64). */
export const glyphTexture = (scene: Phaser.Scene, id: GlyphId) =>
  hdTexture(scene, `glyph-${id}`, 64, 64, 1, (ctx) => {
    ctx.shadowColor = 'rgba(255,255,255,.9)';
    ctx.shadowBlur = 9;
    ctx.fillStyle = '#fff';
    paintGlyph(ctx, id, 32, 32, 42);
  });

/** Fondo del icono según la forma del ataque: así un chorro y una onda del mismo tipo no se confunden. */
function paintKind(ctx: Ctx, kind: PatternKind) {
  const line = (pts: [number, number][], w: number) => {
    ctx.lineWidth = w;
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.stroke();
  };
  const ell = (rx: number, ry: number, y = 32, w = 3) => {
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.ellipse(32, y, rx, ry, 0, 0, TAU);
    ctx.stroke();
  };
  switch (kind) {
    case 'shot': [[4, 40, 24, 60], [2, 24, 40, 62], [16, 4, 60, 48]].forEach(([a, b, d, e], i) => line([[a, b], [d, e]], 3 + i)); break;
    case 'beam': line([[-4, 68], [68, -4]], 24); break;
    case 'stream': ctx.beginPath(); ctx.moveTo(0, 32); ctx.lineTo(64, 2); ctx.lineTo(64, 62); ctx.fill(); break;
    case 'nova': for (let i = 0; i < 12; i++) line([[32 + Math.cos(i * TAU / 12) * 20, 32 + Math.sin(i * TAU / 12) * 20], [32 + Math.cos(i * TAU / 12) * 46, 32 + Math.sin(i * TAU / 12) * 46]], 4); break;
    case 'quake': ell(14, 6, 50); ell(26, 11, 50, 4); ell(40, 17, 50, 5); break;
    case 'rain': for (let i = 0; i < 6; i++) line([[8 + i * 11, -2 + (i % 2) * 8], [2 + i * 11, 26 + (i % 2) * 14]], 4); break;
    case 'lob': ctx.lineWidth = 5; ctx.setLineDash([6, 6]); ctx.beginPath(); ctx.arc(32, 58, 40, Math.PI, 0); ctx.stroke(); ctx.setLineDash([]); break;
    case 'orbit': ell(29, 13, 32, 4); ell(13, 29, 32, 4); break;
    case 'vortex': for (let i = 0; i < 5; i++) ell(8 + i * 6, 3 + i * 1.5, 56 - i * 11, 4); break;
    case 'wall': for (let k = 0; k < 3; k++) line(Array.from({ length: 17 }, (_, i) => [i * 4, 12 + k * 20 + Math.sin(i * 0.8 + k) * 5] as [number, number]), 5); break;
    case 'chain': line([[2, 12], [22, 26], [14, 40], [40, 34], [34, 56], [62, 50]], 4); break;
    case 'eruption': for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(i * 17 - 2, 66); ctx.lineTo(i * 17 + 7, 14 + (i % 2) * 18); ctx.lineTo(i * 17 + 16, 66); ctx.fill(); } break;
    case 'mine': ell(28, 28); ell(20, 20, 32, 2); line([[32, 0], [32, 14]], 3); line([[32, 50], [32, 64]], 3); line([[0, 32], [14, 32]], 3); line([[50, 32], [64, 32]], 3); break;
    case 'dash': for (let i = 0; i < 5; i++) line([[-2, 10 + i * 11], [30 + (i % 2) * 14, 10 + i * 11]], 4); break;
  }
}

/** Icono de un poder (64 × 64): color del tipo (dos si es fusión), forma del ataque de fondo y su símbolo. */
export function skillIcon(scene: Phaser.Scene, id: Motif, kind: PatternKind, color: number, color2?: number): string {
  return hdTexture(scene, `skill-${id}-${kind}-${color}-${color2 ?? 'x'}`, 64, 64, 2, (ctx) => {
    ctx.beginPath();
    ctx.roundRect(1, 1, 62, 62, 14);
    ctx.save();
    ctx.clip();
    const fill = (cc: number) => {
      const gr = ctx.createRadialGradient(24, 16, 4, 32, 34, 48);
      gr.addColorStop(0, rgba(mixColor(cc, 0xffffff, 0.28)));
      gr.addColorStop(0.45, rgba(cc));
      gr.addColorStop(1, rgba(mixColor(cc, 0x0a0820, 0.72)));
      return gr;
    };
    ctx.fillStyle = fill(color);
    ctx.fillRect(0, 0, 64, 64);
    if (color2 !== undefined) {
      ctx.fillStyle = fill(color2);
      ctx.beginPath();
      ctx.moveTo(64, 0);
      ctx.lineTo(64, 64);
      ctx.lineTo(0, 64);
      ctx.fill();
    }
    ctx.fillStyle = ctx.strokeStyle = 'rgba(255,255,255,.2)';
    paintKind(ctx, kind);
    ctx.shadowColor = rgba(mixColor(color, 0x05030f, 0.8), 0.95);
    ctx.shadowBlur = 12;
    ctx.shadowOffsetY = 4;
    const gl = ctx.createLinearGradient(0, 12, 0, 52);
    gl.addColorStop(0, '#fff');
    gl.addColorStop(1, rgba(mixColor(lightOf(color2 ?? color), 0xffffff, 0.45)));
    ctx.fillStyle = gl;
    paintGlyph(ctx, id, 32, 32, 40);
    ctx.shadowColor = 'transparent';
    // Brillo de cristal arriba
    const hi = ctx.createLinearGradient(0, 0, 0, 30);
    hi.addColorStop(0, 'rgba(255,255,255,.4)');
    hi.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = hi;
    ctx.beginPath();
    ctx.ellipse(32, 2, 46, 24, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
    ctx.lineWidth = 2;
    ctx.strokeStyle = rgba(mixColor(darkOf(color), 0x05030f, 0.6));
    ctx.beginPath();
    ctx.roundRect(1, 1, 62, 62, 14);
    ctx.stroke();
    ctx.beginPath();
    ctx.roundRect(2.5, 2.5, 59, 59, 12.5);
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = 'rgba(255,255,255,.55)';
    ctx.stroke();
  });
}
