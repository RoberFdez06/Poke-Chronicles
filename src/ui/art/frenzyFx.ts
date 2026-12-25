// Dibujo de los ataques frenéticos (bossFrenzy.ts): avisos que se llenan (warnArt.ts) y rayos de la materia del tipo.
// Todo en UN Graphics por ataque que se repinta cada fotograma (sin crear objetos por línea). Con pocos efectos (low)
// se quitan adornos, pero el aviso conserva grosor y contraste.
import Phaser from 'phaser';
import type { Lane, Pt as Spot, Strike } from '../../data/bossFrenzy';
import { arc, boltLine, glint, GPen, rnd, slim, strip, TAU, thunder, TPen } from './cel';
import { burst, shock, spikes } from './burstArt';
import { drawWake } from './flowFx';
import { drawMotif } from './motifArt';
import { rampFor, RAMPS, typeOfColor } from './pixelPalette';
import { drawPixBeam } from './pixelFx';
import { projMode } from './typeFx';
import { chevron, DANGER, exclaim, lane, march, zone } from './warnArt';

type G = Phaser.GameObjects.Graphics;
const WHITE = 0xffffff;
/** Reloj de un aviso que aguanta (amago): se llena como los demás pero late en blanco despacio, sin llegar a golpear. */
const pulse = (held: boolean, t: number) => held && Math.floor(t / 160) % 2 === 0;

/** Aviso de una línea: el carril se llena y parpadea justo antes de golpear (k de 0 a 1). */
export function drawLaneWarn(g: G, l: Lane, k: number, t: number, low: boolean) {
  lane(new GPen(g), l.x1, l.y1, l.x2, l.y2, l.width, k, t, !low && l.width > 26);
}

/** Rayo activo (k de 0 a 1 durante su tiempo encendido). */
export function drawLaneBeam(g: G, l: Lane, k: number, color: number, low: boolean) {
  const w = l.width * (k < 0.15 ? 0.7 + 2 * k : 1);
  if (low) {
    const R = rampFor(color);
    const p = new GPen(g);
    for (const [q, c] of [[0.5, R[2]], [0.36, R[4]], [0.16, WHITE]] as const) strip(p, [[l.x1, l.y1, w * q], [l.x2, l.y2, w * q]], c);
    return;
  }
  drawPixBeam(g, l.x1, l.y1, l.x2, l.y2, w * 0.85, color, k * 900);
}

/** Rayo apagándose: el haz se estrecha y se parte en trozos (k de 0 a 1). */
export function drawLaneFade(g: G, l: Lane, k: number, color: number) {
  const R = rampFor(color);
  const p = new GPen(g);
  const w = l.width * 0.3 * (1 - k);
  if (w < 0.6) return;
  const gap = 4 + k * 26;
  march(p, l.x1, l.y1, l.x2, l.y2, w * 1.4, R[2], k * 600, 30, gap);
  march(p, l.x1, l.y1, l.x2, l.y2, w * 0.7, R[4], k * 600, 30, gap);
}

/** Aviso de embestida: carril con flechas que avanzan. `held` = amago (aguanta y late más despacio). */
export function drawDashWarn(g: G, a: Spot, c: Spot, width: number, k: number, t: number, held: boolean, low: boolean) {
  const p = new GPen(g);
  lane(p, a.x, a.y, c.x, c.y, width, held ? 0.6 : Math.min(1, k), t, !low);
  if (pulse(held, t)) for (const s of [-1, 1]) {
    const len = Math.hypot(c.x - a.x, c.y - a.y) || 1;
    const [nx, ny] = [(-(c.y - a.y) / len) * s * (width / 2 - 2), ((c.x - a.x) / len) * s * (width / 2 - 2)];
    strip(p, [[a.x + nx, a.y + ny, 2], [c.x + nx, c.y + ny, 2]], WHITE);
  }
}

/** Charco que se queda en el suelo: borde irregular que se mece, ondas y pompas que revientan. Lo que quema es todo su círculo. */
export function drawPuddle(g: G, x: number, y: number, r: number, color: number, t: number, low: boolean) {
  const R = rampFor(color);
  const p = new TPen(new GPen(g), x, y);
  const edge = (k: number, w: number) => Array.from({ length: 27 }, (_, i) => { const b = (i / 26) * TAU; const q = r * k * (0.96 + 0.035 * Math.sin(b * 4 + t * 0.0016) + 0.03 * Math.sin(b * 7 - t * 0.0021) + 0.02 * Math.sin(b * 3 + 1)); return [Math.cos(b) * q, Math.sin(b) * q, w] as const; });
  p.ball(0, 0, r * 0.95, r * 0.95, R[2], 0.45);
  strip(p, edge(1, 4.4), R[1]);
  strip(p, edge(0.97, 2.2), R[3]);
  if (low) return;
  for (let i = 0; i < 3; i++) arc(p, 0, 0, r * (0.36 + i * 0.2), r * (0.36 + i * 0.2), 1.6, R[4], t * 0.0012 * (i % 2 ? -1 : 1) + i * 2, t * 0.0012 * (i % 2 ? -1 : 1) + i * 2 + 0.9, true);
  for (let i = 0; i < 4; i++) {
    const c = t / 850 + i * 0.29;
    const u = c % 1;
    const s = Math.floor(c) * 7 + i;
    const b = rnd(s) * TAU;
    const d = r * 0.7 * Math.sqrt(rnd(s + 3));
    if (u < 0.85) drawMotif(p, 'burbujas', '', Math.cos(b) * d, Math.sin(b) * d - u * 5, r * (0.06 + 0.12 * u), 0, Math.floor(u * 8), s, R);
    else glint(p, Math.cos(b) * d, Math.sin(b) * d - 5, r * 0.24, R[5], 0, 0.25);
  }
}

/** Proyectil que te busca, con su estela. `way`: por dónde ha pasado, lo más nuevo primero. */
export function drawHomer(g: G, way: readonly (readonly [number, number])[], r: number, ang: number, color: number, t: number) {
  const type = typeOfColor(color) ?? 'dragon';
  drawWake(g, way, r, color, t);
  drawMotif(new GPen(g), undefined, type, way[0][0], way[0][1], r, projMode(type) === 'aim' ? ang : 0, Math.floor(t / 75), 3, rampFor(color));
}

/** Aviso de zona amplia: círculo que se llena desde el centro; en un amago el borde late y se queda. */
export function drawZoneWarn(g: G, x: number, y: number, R0: number, k: number, t: number, held: boolean, low: boolean) {
  const p = new GPen(g);
  zone(p, x, y, R0, held ? 0.6 : Math.min(1, k), t);
  if (pulse(held, t)) arc(p, x, y, R0, R0, 2.4, WHITE);
  if (!low) exclaim(p, x, y, Math.min(24, R0 * 0.24), t);
}

/** Estallido de la zona (k de 0 a 1). */
export function drawZoneBlast(g: G, x: number, y: number, R0: number, k: number, color: number, low: boolean) {
  const R = rampFor(color);
  const p = new TPen(new GPen(g), x, y);
  if (low) return void p.ball(0, 0, R0 * (1 - k * 0.3), R0 * (1 - k * 0.3), R[k < 0.4 ? 4 : 2]);
  if (k < 0.2) {
    p.ball(0, 0, R0, R0, R[4]);
    p.ball(0, 0, R0 * 0.86, R0 * 0.86, WHITE);
  } else p.ball(0, 0, R0 * (1 - k * 0.3), R0 * (1 - k * 0.3), R[2], 0.34);
  burst(p, typeOfColor(color) ?? 'fire', k, R0 * 0.98, 5, R);
  shock(p, k, R0 * 1.15, R, 1, 1.3);
}

// --- Rayos: círculo en el suelo donde cae un rayo ---

/** Hash pequeño y estable por rayo (el zigzag no tiembla entre fotogramas). */
const hash = (x: number, y: number, i: number) => {
  const v = Math.sin(x * 12.9898 + y * 78.233 + i * 37.719) * 43758.5453;
  return v - Math.floor(v);
};

/**
 * Aviso del rayo: la zona que se llena, una mira que gira y, arriba, chispas que se van juntando. `held`: amago (late
 * despacio).
 */
export function drawStrikeWarn(g: G, s: Pick<Strike, 'x' | 'y' | 'r'>, k: number, t: number, low: boolean, held = false) {
  const kk = Math.min(1, k);
  const p = new GPen(g);
  zone(p, s.x, s.y, s.r, held ? 0.6 : kk, t);
  if (pulse(held, t)) arc(p, s.x, s.y, s.r, s.r, 2.4, WHITE);
  for (let i = 0; i < 4; i++) {
    const a = t * 0.0022 + (i * TAU) / 4;
    const d = s.r * (0.72 - 0.14 * kk);
    chevron(p, s.x + Math.cos(a) * d, s.y + Math.sin(a) * d, a + Math.PI, Math.max(5, s.r * 0.13), DANGER, kk > 0.7 ? WHITE : DANGER[4]);
  }
  if (low) return;
  const f = Math.floor(t / 70);
  for (let i = 0; i < 3; i++) if (hash(i, f, 1) > 0.35) {
    const [ox, oy] = [(hash(s.x, f, i) - 0.5) * s.r * 1.2, -s.r - 26 - hash(s.y, f, i) * 44];
    const b = boltLine(s.x + ox, s.y + oy, s.x + ox * 0.4, s.y + oy + 16 + 20 * kk, 5, f + i, 1.8 * kk + 0.5);
    strip(p, slim(b, 1.8), RAMPS.voltio[2]);
    strip(p, slim(b, 0.8), WHITE);
  }
}

/** Rayo cayendo (k de 0 a 1 mientras quema): destello en la zona exacta, relámpago con ramas y arcos por el suelo. */
export function drawStrikeBolt(g: G, s: Pick<Strike, 'x' | 'y' | 'r'>, k: number, color: number, low: boolean) {
  const V = RAMPS.voltio;
  const R = rampFor(color);
  const p = new GPen(g);
  const a = 1 - k;
  const seed = Math.floor(hash(s.x, s.y, 1) * 90) + Math.floor(k * 6) * 5;
  p.ball(s.x, s.y, s.r, s.r, R[4], 0.34);
  arc(p, s.x, s.y, s.r, s.r, 4 * a + 0.8, k < 0.4 ? WHITE : R[4]);
  if (!low) {
    const arcs = Array.from({ length: 9 }, (_, i) => { const b = (i / 9) * TAU + hash(s.x, seed, i); return boltLine(s.x, s.y, s.x + Math.cos(b) * s.r * 0.95, s.y + Math.sin(b) * s.r * 0.95, 7, seed + i * 7, 2.8 * a + 0.5, 0.2); });
    for (const [w, c] of [[2, V[2]], [1.2, V[4]], [0.5, WHITE]] as const) for (const b of arcs) strip(p, slim(b, w), c);
  }
  const top = s.y - 520;
  thunder(p, s.x + (hash(s.x, s.y, 2) - 0.5) * 70, top, s.x, s.y, 7.5 * a + 1, V, seed, low ? 0 : 6);
  const q = new TPen(p, s.x, s.y);
  spikes(q, s.r * 0.66 * a, 10, seed, V[3], 0.42);
  spikes(q, s.r * 0.46 * a, 10, seed, WHITE, 0.45);
}

/** Marca quemada donde cayó (k de 0 a 1). */
export function drawStrikeFade(g: G, s: Pick<Strike, 'x' | 'y' | 'r'>, k: number, color: number) {
  const R = rampFor(color);
  const p = new GPen(g);
  p.ball(s.x, s.y, s.r * 0.5 * (1 - k * 0.5), s.r * 0.5 * (1 - k * 0.5), 0x140c10, 0.45);
  for (let i = 0; i < 6; i++) { const r = 3.4 * (1 - k); if (r > 0.8) p.ball(s.x + (hash(s.x, i, 1) - 0.5) * s.r * 0.8, s.y + (hash(s.y, i, 2) - 0.5) * s.r * 0.8, r, r, R[3]); }
}
