// Piezas de los ataques en pixel art: explosión, onda, rayo, géiser, chorro, orbe, marcas en el suelo… Las usan
// attacks.ts y casi todos los efectos del juego. Cada una recibe un color y, si es el de un tipo, sale con la materia de
// ese tipo (burstArt.ts, beamArt.ts, fieldArt.ts). Solo dibujo: el daño lo pone attacks.ts.
import Phaser from 'phaser';
import { lowFx } from '../theme';
import { beam, jet } from './beamArt';
import { burst, embers, shock, spikes } from './burstArt';
import { arc, bolt, boltLine, cloud, GPen, glint, lump, type Pen, poly, type Pt, rnd, slim, strip, TAU, thunder, TPen } from './cel';
import { column, seal, spire } from './fieldArt';
import { drawMotif } from './motifArt';
import { rampFor, type Ramp, typeOfColor } from './pixelPalette';
import { stageGraphics } from './pixelStage';
import type { Motif } from '../../data/moveSignatures';

export { darkOf, lightOf, mixColor } from './tint';

/** Rejilla de los dibujos de píxel gordo que quedan en los menús y en las piezas de los jefes. */
export const PX = 6;
type G = Phaser.GameObjects.Graphics;
const { Cubic, Back, Quadratic: Quad } = Phaser.Math.Easing;
/** Cada cuánto cambia de fotograma un efecto dibujado: a saltos, como una animación de sprites. */
export const FRAME = 48;
const WHITE = 0xffffff;
/** De dónde viene la luz (arriba a la izquierda), vista desde un dibujo girado `a`. */
export const lightAt = (a: number): readonly [number, number] => [-0.55 * Math.cos(a) - 0.83 * Math.sin(a), 0.55 * Math.sin(a) - 0.83 * Math.cos(a)];

/** Anima un dibujo a saltos (cada `step` ms) durante `ms`; `draw(g, k)` recibe el avance 0-1. */
export function animate(sc: Phaser.Scene, depth: number, ms: number, draw: (g: G, k: number, t: number) => void, step = FRAME) {
  const g = stageGraphics(sc, depth);
  const t0 = sc.time.now;
  const tick = () => {
    // `__pixFxK` (solo pruebas): congela el avance para poder ver un fotograma concreto
    const forced = (globalThis as { __pixFxK?: number }).__pixFxK;
    const k = forced ?? Math.min(1, (sc.time.now - t0) / ms);
    const t = forced !== undefined ? forced * ms : sc.time.now - t0;
    g.clear();
    if (k < 1 || forced !== undefined) draw(g, k, t);
    if (k >= 1) {
      ev.remove();
      g.destroy();
    }
  };
  const ev = sc.time.addEvent({ delay: step, loop: true, callback: tick });
  tick();
  return g;
}

/** Onda de choque que se abre, en perspectiva (más ancha que alta), y se rompe en trozos al apagarse. */
export function pixRing(sc: Phaser.Scene, x: number, y: number, radius: number, color: number, ms = 360, depth = 7, flat = 0.6) {
  const R = rampFor(color);
  animate(sc, depth, ms, (g, k) => shock(new TPen(new GPen(g), x, y), k, radius, R, flat));
}

/** Sala superada: un aro fino de luz barre el suelo desde el jugador y, por donde pasa, suben destellos dorados. */
export function clearWave(sc: Phaser.Scene, x: number, y: number, radius = 640) {
  const gold = rampFor(0xffd34d);
  const seed = Math.random() * 90;
  const low = lowFx();
  const stars = Array.from({ length: low ? 0 : 34 }, (_, i) => {
    const a = i * 2.4 + rnd(seed + i) * 0.6;
    const d = (0.1 + 0.86 * Math.sqrt((i + 0.5) / 34)) * radius;
    // Nace cuando el aro llega a su sitio
    return { x: Math.cos(a) * d, y: Math.sin(a) * d * 0.6, at: 0.72 * (1 - Math.cbrt(1 - d / radius)), r: 6 + rnd(seed + i * 3) * 6, i };
  });
  animate(sc, 2.6, low ? 460 : 1050, (g, k) => {
    const p = new TPen(new GPen(g), x, y);
    for (const [late, w, c, edge] of [[0, 4.5, WHITE, gold[4]], [0.09, 2.6, gold[5], gold[3]]] as const) {
      const u = (k - late) / 0.72;
      if (u <= 0 || u >= 1) continue;
      const r = radius * Cubic.Out(u);
      const half = w * (1 - u * u);
      if (half < 0.5) continue;
      arc(p, 0, 0, r, r * 0.6, half * 1.7, edge, 0, TAU, false, u < 0.6 ? 1 : 0.5);
      arc(p, 0, 0, r + half * 0.3, (r + half * 0.3) * 0.6, half * 0.8, c);
    }
    for (const s of stars) {
      const u = (k - s.at) / 0.28;
      if (u <= 0 || u >= 1) continue;
      const size = s.r * Math.sin(u * Math.PI) ** 0.7;
      const up = -34 * Quad.Out(u);
      glint(p, s.x, s.y + up, size * 1.25, gold[3], 0, 0.26);
      glint(p, s.x, s.y + up, size * 0.8, s.i % 3 ? gold[5] : WHITE);
    }
  });
}

/** Lo que salta en trozos en cada tipo; los demás sueltan chispas. */
const CHUNK: Readonly<Record<string, Motif>> = {
  ground: 'terrones', rock: 'rocas', grass: 'hojas', ice: 'rombo', steel: 'rombo', normal: 'estrellas', fairy: 'estrellas', flying: 'plumas', poison: 'gotas', water: 'gotas', bug: 'rombo',
};

/** Trozos y brasas que saltan con gravedad y botan una vez. */
export function pixDebris(sc: Phaser.Scene, x: number, y: number, color: number, n = 10, power = 1, depth = 9) {
  const R = rampFor(color);
  const type = typeOfColor(color) ?? '';
  const motif = CHUNK[type];
  const parts = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * TAU + Math.random() * 0.5;
    const v = (120 + Math.random() * 180) * power;
    return { vx: Math.cos(a) * v, vy: -260 * power - Math.random() * 120 * power, gy: Math.sin(a) * 26 * power, s: 3 + Math.random() * 3, w: (Math.random() - 0.5) * 18, i };
  });
  animate(sc, depth, 620, (g, k, t) => {
    const p = new GPen(g);
    const s = t / 1000;
    for (const b of parts) {
      // Bote: al volver al suelo sube otra vez, menos
      const fly = (-2 * b.vy) / 1500;
      const u = s < fly ? s : s - fly;
      const vy = s < fly ? b.vy : b.vy * 0.42;
      const h = Math.min(0, vy * u + 750 * u * u);
      const [px, py] = [x + b.vx * s * (s < fly ? 1 : 0.92), y + b.gy * Math.min(1, s * 3) + h];
      const r = b.s * (1 - Math.max(0, k - 0.6) / 0.4);
      if (r < 0.8) continue;
      if (motif) drawMotif(p, motif, type, px, py, r * 1.25, b.w * s, b.i, b.i, R);
      else {
        const back = Math.max(0, s - 0.045);
        const ub = back < fly ? back : back - fly;
        strip(p, [[x + b.vx * back, y + b.gy * Math.min(1, back * 3) + Math.min(0, (back < fly ? b.vy : b.vy * 0.42) * ub + 750 * ub * ub), 0.3], [px, py, r * 0.8]], R[3]);
        p.ball(px, py, r, r, k < 0.35 ? WHITE : R[k < 0.7 ? 5 : 4]);
      }
    }
  });
}

/** Luz que cae en el suelo, en dos escalones. */
export function glare(p: Pen, r: number, c: number, strong = true) {
  p.ball(0, 0, r, r * 0.64, c, 0.14);
  if (strong) p.ball(0, 0, r * 0.68, r * 0.44, c, 0.32);
}

/** Explosión del tipo de su color (o de fuego), con su onda y el suelo chamuscado debajo. */
export function pixBlast(sc: Phaser.Scene, x: number, y: number, radius: number, color: number, depth = 8) {
  const R = rampFor(color);
  const type = typeOfColor(color) ?? '';
  const seed = Math.random() * 50;
  animate(sc, depth, 480 + radius * 1.4, (g, k) => burst(new TPen(new GPen(g), x, y), type, k, radius, seed, R));
  if (lowFx()) return;
  animate(sc, 1.6, 620, (g, k) => {
    const p = new TPen(new GPen(g), x, y + radius * 0.12);
    // Luz en el suelo y marca que se cierra
    glare(p, radius * 1.35 * (1 - k * 0.3), R[4], k < 0.6);
    if (k < 0.75) p.ball(0, 0, radius * 0.8 * Cubic.Out(Math.min(1, k * 4)) * (1 - Math.max(0, k - 0.4) * 2), radius * 0.46 * Cubic.Out(Math.min(1, k * 4)) * (1 - Math.max(0, k - 0.4) * 2), R[0], 0.4);
    shock(p, Math.min(1, k * 1.25), radius * 1.35, R, 0.62, 0.8);
  });
}

/** Descarga entre dos puntos: relámpago con ramas si es eléctrica; si no, hebra de energía trenzada con su materia. */
export function pixBolt(sc: Phaser.Scene, x1: number, y1: number, x2: number, y2: number, color: number, depth = 9) {
  const type = typeOfColor(color) ?? 'electric';
  const R = rampFor(color);
  const s0 = Math.floor(Math.random() * 90);
  const len = Math.hypot(x2 - x1, y2 - y1) || 1;
  const [nx, ny] = [-(y2 - y1) / len, (x2 - x1) / len];
  animate(sc, depth, type === 'electric' ? 300 : 380, (g, k, t) => {
    const p = new GPen(g);
    const a = 1 - Math.max(0, k - 0.4) / 0.6;
    if (type === 'electric') {
      const s = s0 + Math.floor(t / FRAME) * 17;
      // Golpe, hueco y segundo golpe
      if (k > 0.42 && k < 0.55) return;
      thunder(p, x1, y1, x2, y2, 4.6 * a + 0.8, R, s, 4);
      if (k < 0.4) bolt(p, boltLine(x1, y1, x2, y2, 16, s + 60, 1.8, 0.6), R);
    } else {
      const reach = Cubic.Out(Math.min(1, k * 2.6));
      const line = (ph: number, w: number): Pt[] => Array.from({ length: 19 }, (_, i) => {
        const f = (i / 18) * reach;
        const o = Math.sin(f * 11 - t * 0.02 + ph) * 13 * Math.sin(f * Math.PI);
        return [x1 + (x2 - x1) * f + nx * o, y1 + (y2 - y1) * f + ny * o - Math.sin(f * Math.PI) * 14, w * a + 0.3];
      });
      for (const ph of [0, Math.PI]) {
        strip(p, line(ph, 6), R[1]);
        strip(p, line(ph, 4), R[ph ? 3 : 4]);
        strip(p, line(ph, 1.4), WHITE);
      }
      for (let i = 0; i < 5; i++) {
        const f = ((t * 0.0022 + i / 5) % 1) * reach;
        drawMotif(p, type === 'fairy' ? 'corazones' : undefined, type, x1 + (x2 - x1) * f, y1 + (y2 - y1) * f - Math.sin(f * Math.PI) * 20 - 6, 7 * a + 1, 0, i, i, R);
      }
    }
    // Golpe en la punta
    const q = Math.max(0, 1 - k * 1.8);
    if (q > 0) {
      spikes(new TPen(p, x2, y2), 34 * q, 9, s0 + k * 7, R[3], 0.4);
      p.ball(x2, y2, 14 * q, 14 * q, WHITE);
      p.ball(x1, y1, 8 * q, 8 * q, R[5]);
    }
  });
  if (!lowFx()) animate(sc, depth, 420, (g, k) => embers(new TPen(new GPen(g), x2, y2), k, 46, R, s0, 8));
}

/** Géiser que brota del suelo: lava, agua o un pincho enorme, según el tipo. */
export function pixGeyser(sc: Phaser.Scene, x: number, y: number, color: number, height = 120, width = 36, depth = 9) {
  const type = typeOfColor(color) ?? '';
  const seed = Math.random() * 50;
  if (type === 'electric') {
    pixBolt(sc, x + (rnd(seed) - 0.5) * 30, y - height * 1.6, x, y, color, depth);
    return;
  }
  animate(sc, depth, 640, (g, k, t) => column(new TPen(new GPen(g), x, y), type || 'fire', height, width, k, t, seed));
}

/** Rayo grueso (ataque 'beam') de (x1, y1) a (x2, y2), con la materia de su tipo. */
export function drawPixBeam(g: G, x1: number, y1: number, x2: number, y2: number, width: number, color: number, t: number, _helix = true) {
  const a = Math.atan2(y2 - y1, x2 - x1);
  const [lx, ly] = lightAt(a);
  // El dibujo avanza a saltos; el rayo sigue a quien lo lanza sin ellos
  beam(new TPen(new GPen(g), x1, y1, a), typeOfColor(color) ?? '', Math.hypot(x2 - x1, y2 - y1), width * 0.6, Math.floor(t / FRAME) * FRAME, lx, ly, rampFor(color));
}

/** Grietas que salen del centro (terremotos), con lava dentro que se enfría. */
export function pixCracks(sc: Phaser.Scene, x: number, y: number, radius: number, color: number, ms = 700, depth = 1.6) {
  const R = rampFor(color);
  const wide = Math.min(5.5, 1.6 + radius / 42);
  const arms = Array.from({ length: 9 }, (_, i) => {
    let a = (i / 9) * TAU + Math.random() * 0.4;
    const pts: Pt[] = [];
    let px = x;
    let py = y;
    const n = Math.max(6, Math.round(radius / 15));
    for (let s = 0; s <= n; s++) {
      pts.push([px, py, wide * (1 - s / n) + 0.8]);
      a += ((s + i) % 2 ? 1 : -1) * (0.15 + Math.random() * 0.85);
      px += (Math.cos(a) * radius * 1.2) / n;
      py += (Math.sin(a) * radius * 0.75) / n;
    }
    return pts;
  });
  animate(sc, depth, ms, (g, k) => {
    const p = new GPen(g);
    const grow = Math.min(1, k * 3);
    const w = k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4;
    const cut = arms.map((pts) => slim(pts.slice(0, Math.max(2, Math.ceil(pts.length * grow))), w));
    for (const c of cut) strip(p, slim(c, 1.7), R[1]);
    for (const c of cut) strip(p, c, R[0]);
    if (k < 0.55) for (const c of cut) strip(p, slim(c, 0.5), k < 0.25 ? R[5] : R[3]);
  });
}

/** Círculo mágico: el sello de una mina con un cristal que late en el centro. Se dibuja en un Graphics que ya existe. */
export function magicCircle(g: G, x: number, y: number, radius: number, color: number, t: number, a = 1, speed = 1) {
  const R = rampFor(color);
  const p = new TPen(new GPen(g), x, y);
  seal(p, radius, R, t * speed, a);
  const beat = 0.5 + 0.5 * Math.sin(t * 0.008 * speed);
  const r = radius * (0.17 + 0.05 * beat) * a;
  p.ball(0, 2, r * 1.5, r * 0.7, R[0]);
  drawMotif(p, 'rombo', '', 0, -r * 1.3, r * 1.25, -Math.PI / 2, beat > 0.7 ? 1 : 0, 1, R);
}

/** Chorro (para 'stream' y colas de cometa) desde (x, y). Se dibuja en un Graphics que ya existe. */
export function drawPixJet(g: G, x: number, y: number, ang: number, len: number, w0: number, w1: number, color: number, t: number, _a = 1) {
  const [lx, ly] = lightAt(ang);
  jet(new TPen(new GPen(g), x, y, ang), typeOfColor(color) ?? '', len, w0, w1, Math.floor(t / FRAME) * FRAME, lx, ly, rampFor(color));
}

/** Orbe de energía: esfera con volumen que chisporrotea y dos arcos que la rodean. */
export function drawPixOrb(g: G, x: number, y: number, r: number, color: number, t: number, a = 1) {
  const R = color === WHITE ? ([0x3a4664, 0x98aac8, 0xc8d6ea, 0xffffff, 0xffffff, 0xffffff] as Ramp) : rampFor(color);
  const p = new TPen(new GPen(g), x, y);
  const s = Math.floor(t / FRAME);
  const k = a < 1 ? 0.92 : 1;
  p.ball(0, 0, r * 1.75, r * 1.75, R[4], 0.3);
  spikes(p, r * 1.36 * k, 9, s * 1.7, R[2], 0.72);
  lump(p, 0, 0, r * k, R, -0.55, -0.83, 2);
  p.ball(-r * 0.24, -r * 0.34, r * 0.24, r * 0.2, WHITE);
  for (let i = 0; i < 2; i++) {
    const b = t * 0.009 * (i ? -1 : 1) + i * 2;
    arc(p, 0, 0, r * 1.42, r * (i ? 0.6 : 1.22), Math.max(1.4, r * 0.1), i ? WHITE : R[5], b, b + 1.9, true);
  }
}

/** Fogonazo de disparo: estrella que se estira hacia delante y una bocanada que se queda. */
export function pixMuzzle(sc: Phaser.Scene, x: number, y: number, ang: number, color: number, size = 1, depth = 6) {
  const R = rampFor(color);
  const seed = Math.random() * 30;
  animate(sc, depth, 200, (g, k) => {
    const p = new TPen(new GPen(g), x + Math.cos(ang) * 24, y + Math.sin(ang) * 24, ang, size);
    const s = k < 0.3 ? 0.8 + k : 1.1 * (1 - (k - 0.3) / 0.7);
    const flare = (q: number, c: number) => poly(p, Array.from({ length: 10 }, (_, i) => {
      const b = (i / 10) * TAU;
      const l = i === 0 ? 52 : i % 2 ? 9 : 17 + rnd(seed + i) * 12;
      return [Math.cos(b) * l * q * s, Math.sin(b) * l * q * s * 0.85] as const;
    }), c);
    flare(1.12, R[1]);
    flare(0.95, R[3]);
    flare(0.68, R[5]);
    if (k < 0.5) flare(0.42, WHITE);
    if (k > 0.35) cloud(p, [-1, 0, 1].map((i) => ({ x: 10 + k * 22, y: i * (6 + k * 12), r: 7 * (1 - k), h: 0.5 })), R);
  });
}

/** Líneas de velocidad detrás de algo que va rápido. */
export function pixSpeedLines(sc: Phaser.Scene, x: number, y: number, dx: number, dy: number, color: number, depth = 5) {
  const R = rampFor(color);
  const lines = Array.from({ length: 5 }, () => ({ o: (Math.random() - 0.5) * 60, l: 50 + Math.random() * 70, w: 1.6 + Math.random() * 1.8 }));
  animate(sc, depth, 240, (g, k) => {
    const p = new GPen(g);
    lines.forEach((ln, i) => {
      const d = 14 + k * 50;
      const [px, py] = [x - dx * d - dy * ln.o, y - dy * d + dx * ln.o];
      const l = ln.l * (1 - k * 0.7);
      strip(p, [[px, py, 0.3], [px - dx * l * 0.25, py - dy * l * 0.25, ln.w * (1 - k * 0.5)], [px - dx * l, py - dy * l, 0.2]], i % 2 ? WHITE : R[4]);
    });
  });
}

/**
 * Marca de aviso en el suelo (donde va a caer algo): zona iluminada, aro a trozos que gira y mira que se cierra.
 * Se dibuja alrededor de (0, 0) y se coloca en (x, y), así se puede escalar con un tween. Se destruye a mano.
 */
export function pixMarker(sc: Phaser.Scene, x: number, y: number, radius: number, color: number, depth = 1.5) {
  const g = stageGraphics(sc, depth).setPosition(x, y);
  const R = rampFor(color);
  const sq = 0.65;
  const draw = () => {
    if (!g.active) return ev.remove();
    const t = sc.time.now;
    const p = new GPen(g.clear());
    p.ball(0, 0, radius, radius * sq, R[3], 0.3);
    for (let i = 0; i < 4; i++) {
      const b = t * 0.0016 + (i / 4) * TAU;
      arc(p, 0, 0, radius, radius * sq, 3.4, R[1], b, b + 1.12);
      arc(p, 0, 0, radius, radius * sq, 2, R[4], b, b + 1.1);
    }
    // Aro que se cierra una y otra vez: «aquí cae»
    const k = (t % 600) / 600;
    arc(p, 0, 0, radius * (1 - k * 0.9), radius * (1 - k * 0.9) * sq, 1.4, R[5]);
    for (let i = 0; i < 4; i++) {
      const [c, s] = [Math.cos((i * Math.PI) / 2), Math.sin((i * Math.PI) / 2)];
      const d = radius * (1.02 - 0.08 * Math.sin(t * 0.012));
      p.tri(c * (d - 13), s * (d - 13) * sq, c * (d + 5) - s * 6, s * (d + 5) * sq + c * 5, c * (d + 5) + s * 6, s * (d + 5) * sq - c * 5, WHITE);
    }
  };
  const ev = sc.time.addEvent({ delay: lowFx() ? 100 : FRAME, loop: true, callback: draw });
  draw();
  return g;
}

/** Rayos de luz que salen disparados del centro (estallido de una onda). */
export function pixSpokes(sc: Phaser.Scene, x: number, y: number, r0: number, r1: number, n: number, color: number, ms = 300, depth = 8, off = 0) {
  const R = rampFor(color);
  animate(sc, depth, ms, (g, k) => {
    const p = new GPen(g);
    const head = r0 + (r1 - r0) * Cubic.Out(k);
    const tail = r0 + (r1 - r0) * Cubic.Out(Math.max(0, k - 0.3) / 0.7);
    if (head - tail < 2) return;
    for (const [w, c] of [[4.4, R[2]], [2.4, R[4]], [1, WHITE]] as const) for (let i = 0; i < n; i++) {
      const [a, b] = [Math.cos(off + (i / n) * TAU), Math.sin(off + (i / n) * TAU) * 0.75];
      strip(p, [[x + a * tail, y + b * tail, 0.3], [x + a * (tail + head * 2) / 3, y + b * (tail + head * 2) / 3, w * (1 - k * 0.4)], [x + a * head, y + b * head, 0.2]], c);
    }
  });
}

/** Destello central: blanco, estrella de luz y fuera. */
export function pixFlash(sc: Phaser.Scene, x: number, y: number, radius: number, color: number, ms = 220, depth = 8) {
  const R = rampFor(color);
  const seed = Math.random() * 9;
  animate(sc, depth, ms, (g, k) => {
    const p = new TPen(new GPen(g), x, y);
    const s = k < 0.25 ? 0.7 + k * 1.4 : 1.05 * (1 - (k - 0.25) / 0.75);
    glare(p, radius * 1.4 * (1 - k * 0.4), R[4], k < 0.5);
    spikes(p, radius * 1.05 * s, 8, seed, R[3], 0.42);
    spikes(p, radius * 0.8 * s, 8, seed, R[5], 0.45);
    p.ball(0, 0, radius * 0.42 * s, radius * 0.42 * s, WHITE);
    if (k < 0.6) glint(p, 0, 0, radius * 1.45 * s, WHITE, 0, 0.09);
  });
}

/** Cristal o pincho con dos caras y filo de luz; (x, y) es la base. */
export function crystal(g: G, x: number, y: number, h: number, w: number, color: number, _a = 1, lean = 0) {
  spire(new GPen(g), x, y, h, w, rampFor(color), lean);
}

/** Pinchos de roca que asoman del suelo y se hunden (terremotos). */
export function pixSpikes(sc: Phaser.Scene, x: number, y: number, color: number, height = 30, ms = 420, depth = 2) {
  animate(sc, depth, ms, (g, k) => {
    const up = k < 0.3 ? Back.Out(k / 0.3) : 1 - Quad.In((k - 0.3) / 0.7);
    for (const [dx, f, w, l] of [[-22, 0.6, 9, -12], [22, 0.66, 9, 12], [-10, 0.85, 10, -5], [11, 0.8, 10, 6], [0, 1.25, 13, 0]]) crystal(g, x + dx, y + Math.abs(dx) * -0.1, height * f * up, w, color, 1, l * up);
  });
}

/** Llamas sueltas para quien las dibuje a mano (rastros de fuego, auras). */
