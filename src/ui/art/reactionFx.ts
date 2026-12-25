// Arte de las reacciones elementales: cada una con su efecto (descarga que salta, cristales de ultrafrío, nube de vapor,
// explosión tóxica, deshielo, añicos de hielo, toma de tierra y pesadilla) y el estallido de rayos del jefe
// megaevolucionado. Con pocos efectos, solo un anillo corto.
import Phaser from 'phaser';
import { lowFx } from '../theme';
import { starBurst } from './combatFx';
import { burst, shock } from './burstArt';
import { boltLine, cloud, GPen, type Pt, type Puff, rnd, slim, strip, TAU, TPen } from './cel';
import { lick } from './beamArt';
import { drawMotif } from './motifArt';
import { rampFor, type Ramp, RAMPS } from './pixelPalette';
import { animate, drawPixBeam, pixBolt, pixCracks, pixDebris, pixFlash, pixRing, pixSpokes } from './pixelFx';

const WHITE = 0xffffff;
const { Cubic, Back } = Phaser.Math.Easing;

/** Efecto de una reacción sobre el enemigo en (x, y). `radius` para las de área. */
export function reactionFx(scene: Phaser.Scene, id: string, x: number, y: number, color: number, radius = 0, depth = 9) {
  if (lowFx()) {
    pixRing(scene, x, y, Math.max(50, radius), color, 300, depth);
    return;
  }
  const seed = Math.floor(Math.random() * 60);
  switch (id) {
    case 'descarga': {
      // El enemigo empapado chisporrotea: arcos que lo rodean y gotas que saltan
      const V = RAMPS.voltio;
      animate(scene, depth, 460, (g, k, t) => {
        const p = new GPen(g);
        const s = seed + Math.floor(t / 55) * 9;
        const arcs = Array.from({ length: 7 }, (_, i) => { const a = (i / 7) * TAU + rnd(s + i); const b = a + 0.9; const r = 30 + 14 * k; return boltLine(x + Math.cos(a) * r, y + Math.sin(a) * r * 0.85, x + Math.cos(b) * r, y + Math.sin(b) * r * 0.85, 7, s + i * 5, 3 * (1 - k) + 0.6, 0.6); });
        for (const [w, c] of [[2, V[2]], [1.2, V[4]], [0.5, WHITE]] as const) for (const b of arcs) strip(p, slim(b, w), c);
        for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + rnd(seed + i); const d = 14 + 44 * Cubic.Out(k); drawMotif(p, 'gotas', 'water', x + Math.cos(a) * d, y + Math.sin(a) * d * 0.7 - Math.sin(k * Math.PI) * 22, 5.5 * (1 - k * 0.7), a, 0, i); }
      });
      pixFlash(scene, x, y, 34, 0xffc81e, 200, depth);
      break;
    }
    case 'ultrafrio': {
      // Cristales que se cierran sobre el enemigo, lo encierran y revientan
      const I = RAMPS.hielo;
      animate(scene, depth, 640, (g, k) => {
        const p = new GPen(g);
        if (k < 0.7) {
          const close = Back.Out(Math.min(1, k * 2.6));
          for (const i of [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]) {
            const a = (i / 10) * TAU + 0.2;
            const d = 24 + (1 - close) * 46;
            drawMotif(p, 'rombo', 'ice', x + Math.cos(a) * d, y + Math.sin(a) * d * 0.85, 13 + (i % 2) * 5, a + Math.PI, i, i, I);
          }
        } else burst(new TPen(p, x, y), 'ice', (k - 0.7) / 0.3, 58, seed, I);
      });
      break;
    }
    case 'vapor': {
      // Nube de vapor que sube, se ensancha y se rompe, con gotas al principio
      const S: Ramp = [0x5a6a8c, 0x98aac8, 0xc8d6ea, 0xe8f0fa, 0xffffff, 0xffffff];
      animate(scene, depth, 900, (g, k) => {
        const p = new GPen(g);
        const puffs: Puff[] = Array.from({ length: 13 }, (_, i) => {
          const u = Math.max(0, Math.min(1, (k - rnd(seed + i) * 0.28) / 0.72));
          return { x: x + (rnd(seed + i * 3) - 0.5) * (46 + 60 * u), y: y + 14 - u * (54 + rnd(seed + i * 5) * 40), r: u <= 0 ? 0 : (12 + rnd(seed + i * 7) * 11) * Math.min(1, u * 5) * (1 - Math.max(0, u - 0.45) / 0.55), h: 0.95 - u * 0.7 };
        }).filter((q) => q.r > 1.5);
        cloud(p, puffs, S, -0.35, -0.6);
        if (k < 0.5) for (let i = 0; i < 8; i++) { const a = -Math.PI * (0.06 + (0.88 * i) / 7) + (rnd(seed + i) - 0.5) * 0.3; const d = 16 + (40 + rnd(seed + i * 9) * 22) * Cubic.Out(k * 1.6 > 1 ? 1 : k * 1.6); drawMotif(p, 'gotas', 'water', x + Math.cos(a) * d, y + 8 + Math.sin(a) * d * 0.8 + k * k * 120, 6 * (1 - k * 1.5), a, 0, i); }
      });
      break;
    }
    case 'toxica': {
      // Explosión de gas venenoso: estallido, onda y burbujas que suben y revientan por toda la zona
      const R0 = radius || 100;
      const V = rampFor(color);
      animate(scene, depth, 620, (g, k) => { const p = new TPen(new GPen(g), x, y); shock(p, k, R0, V, 0.7, 1.5); burst(p, 'poison', k, Math.max(50, R0 * 0.6), seed, V); });
      animate(scene, depth - 0.5, 950, (g, k, t) => {
        const p = new GPen(g);
        p.ball(x, y, R0 * Math.min(1, k * 3) * (1 - Math.max(0, k - 0.7)), R0 * 0.62 * Math.min(1, k * 3) * (1 - Math.max(0, k - 0.7)), V[2], 0.34);
        for (let i = 0; i < 12; i++) {
          const a = i * 0.52 + rnd(seed + i);
          const d = R0 * Math.min(1, k * 2.4) * (0.3 + rnd(seed + i * 3) * 0.65);
          const pop = 0.55 + rnd(seed + i * 5) * 0.4;
          const s = 5 + rnd(seed + i * 7) * 7;
          const [bx, by] = [x + Math.cos(a) * d, y + Math.sin(a) * d * 0.62 - k * 34];
          if (k < pop) drawMotif(p, 'burbujas', 'poison', bx, by, s, 0, Math.floor(t / 80) + i, i, i % 3 ? V : RAMPS.lima);
          else if (k < pop + 0.1) for (let j = 0; j < 6; j++) { const b = (j / 6) * TAU; strip(p, [[bx + Math.cos(b) * s * 0.9, by + Math.sin(b) * s * 0.9, 1.5], [bx + Math.cos(b) * s * 1.6, by + Math.sin(b) * s * 1.6, 0.3]], V[5]); }
        }
      });
      break;
    }
    case 'deshielo': {
      // El hielo se derrite: carámbanos que caen y se vuelven gotas, con llamas debajo
      animate(scene, depth, 720, (g, k, t) => {
        const p = new GPen(g);
        for (let i = 0; i < 6; i++) lick(p, x + (i - 2.5) * 11, y + 24, -Math.PI / 2 + (i - 2.5) * 0.12, 38 * Math.sin(Math.min(1, k * 1.2) * Math.PI) * (0.8 + rnd(i) * 0.4), 7, RAMPS.fuego, t * 0.02 + i, 5);
        for (let i = 0; i < 8; i++) {
          const a = -Math.PI / 2 + (i - 3.5) * 0.42;
          const d = 16 + 36 * Cubic.Out(k);
          const [fx, fy] = [x + Math.cos(a) * d, y + Math.sin(a) * d + k * k * 74];
          if (k < 0.45) drawMotif(p, 'rombo', 'ice', fx, fy, 11 * (1 - k * 0.8), a + k * 3, i, i);
          else drawMotif(p, 'gotas', 'water', fx, fy, 6 * (1 - k * 0.7), Math.PI / 2, 0, i);
        }
      });
      pixFlash(scene, x, y, 40, color, 260, depth);
      break;
    }
    case 'anicos': {
      // El bloque de hielo revienta en esquirlas
      const r = radius || 70;
      animate(scene, depth, 600, (g, k) => burst(new TPen(new GPen(g), x, y), 'ice', k, r, seed, RAMPS.hielo));
      pixRing(scene, x, y, r * 1.1, color, 320, depth - 0.5);
      pixDebris(scene, x, y, color, 8, 1, depth);
      break;
    }
    case 'tomaTierra': {
      // La electricidad baja a tierra: rayo al suelo, grietas y polvo
      pixBolt(scene, x, y - 90, x, y + 16, 0xffc81e, depth + 1);
      pixCracks(scene, x, y + 16, 56, color, 600, 1.6);
      pixSpokes(scene, x, y + 16, 10, 50, 8, color, 300, depth);
      pixDebris(scene, x, y + 14, color, 7, 0.8, depth);
      break;
    }
    case 'pesadilla': {
      // Remolino de sombra con dos ojos rojos que se abren y parpadean
      const N = RAMPS.noche;
      animate(scene, depth, 950, (g, k, t) => {
        const p = new GPen(g);
        const s = Math.min(1, k * 5) * (k > 0.8 ? (1 - k) * 5 : 1);
        const arm = (i: number, w: number): Pt[] => Array.from({ length: 13 }, (_, j) => { const d = 6 + j * 4.6 * s; const a = (i / 5) * TAU + d * 0.05 - t * 0.007; return [x + Math.cos(a) * d, y + Math.sin(a) * d * 0.8, w * (1 - j / 13) * s + 0.4]; });
        for (const [w, c] of [[12, N[1]], [8.5, N[2]], [4.4, N[3]]] as const) for (let i = 0; i < 5; i++) strip(p, arm(i, w), c);
        p.ball(x, y, 24 * s, 20 * s, N[1]);
        p.ball(x, y, 19 * s, 15 * s, N[0]);
        const open = Math.min(1, k * 4) * (Math.floor(t / 110) % 7 === 0 ? 0.15 : 1);
        for (const sx of [-1, 1]) {
          const e: Pt[] = [[x + sx * 3, y - 1, 0.6], [x + sx * 9, y - 3, 4.4 * open * s], [x + sx * 15, y - 7, 0.4]];
          strip(p, slim(e, 1.5), RAMPS.sangre[1]);
          strip(p, e, RAMPS.sangre[3]);
          p.ball(x + sx * 9, y - 3, 1.7 * s, 2.6 * open * s, RAMPS.fuego[5]);
        }
      });
      break;
    }
    default:
      pixFlash(scene, x, y, 40, color, 220, depth);
      starBurst(scene, x, y, color, 6, 1, depth);
  }
}

/** La descarga salta de enemigo en enemigo: rayos encadenados desde (x, y). */
export function reactionChain(scene: Phaser.Scene, x: number, y: number, targets: { x: number; y: number }[], color: number, depth = 10) {
  let fx = x;
  let fy = y;
  targets.forEach((p, i) => {
    const [sx, sy] = [fx, fy];
    scene.time.delayedCall(i * 70, () => {
      pixBolt(scene, sx, sy, p.x, p.y, color, depth);
      if (!lowFx()) pixFlash(scene, p.x, p.y, 26, color, 180, depth);
    });
    fx = p.x;
    fy = p.y;
  });
}

/**
 * Estallido de rayos del jefe megaevolucionado: rayos gruesos que salen del centro y se estrechan, destello y anillo en
 * el centro y estrellas al final de cada rayo. Con pocos efectos, sin estrellas.
 */
export function megaBlastFx(scene: Phaser.Scene, cx: number, cy: number, angles: readonly number[], length: number, width: number, color: number, depth = 12, lenOf: (a: number) => number = () => length) {
  animate(scene, depth, 380, (g, k, t) => {
    const w = width * 2.2 * (1 - k * 0.85);
    for (const a of angles) {
      const len = lenOf(a) * Math.min(1, 0.3 + k * 5);
      drawPixBeam(g, cx, cy, cx + Math.cos(a) * len, cy + Math.sin(a) * len, Math.max(5, w), color, t);
    }
  }, 32);
  if (lowFx()) return;
  pixFlash(scene, cx, cy, 60, color, 300, depth + 1);
  pixRing(scene, cx, cy, 120, color, 380, depth);
  scene.time.delayedCall(80, () => {
    for (const a of angles) starBurst(scene, cx + Math.cos(a) * lenOf(a), cy + Math.sin(a) * lenOf(a), color, 4, 0.8, depth + 1);
  });
}
