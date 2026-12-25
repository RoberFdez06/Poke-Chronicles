// Arte de los ataques que se redibujan mientras duran: chorro ('stream'), minas ('mine'), ola ('wall'), temblor
// ('quake'), lluvia, bombas, órbita, erupción, embestida y tornado ('vortex'). Todo con luz suave (hdFx.ts).
// Solo dibujo: hitboxes, daño y tiempos los pone attacks.ts. Con lowFx() queda en una versión simple.
import Phaser from 'phaser';
import { disc, energy, hash, HD, loop, puff, ribbon, type RibbonPoint, sparks, streak } from './hdFx';
import { animate, crystal, darkOf, drawPixJet, drawPixOrb, lightOf, magicCircle, mixColor, pixBlast, pixDebris, pixFlash, pixRing } from './pixelFx';
import { lowFx } from '../theme';

type G = Phaser.GameObjects.Graphics;
type V = { x: number; y: number };
const TAU = Math.PI * 2;

/* ───────────── Chorro ───────────── */

/**
 * Chorro completo: cuerpo turbulento (drawPixJet), frentes de presión que corren a la punta, gotas o brasas que saltan y
 * salpicadura al final. `grow` < 1 al arrancar: se marca además el cono a todo el largo (aviso).
 */
export function drawJetFx(g: G, x: number, y: number, ang: number, len: number, fullLen: number, w0: number, w1: number, color: number, t: number, a = 1, grow = 1) {
  const light = lightOf(color);
  const ux = Math.cos(ang);
  const uy = Math.sin(ang);
  const W = (f: number) => (w0 + (w1 - w0) * Math.sqrt(Math.max(0, f))) / 2;
  const at = (d: number, o: number): [number, number] => [x + ux * d - uy * o, y + uy * d + ux * o];
  if (grow < 1) for (const s of [-1, 1]) {
    const p = at(16, W(0) * s);
    const q = at(fullLen, W(1) * 1.1 * s);
    ribbon(g, [[...p, 2.5], [...q, 2.5]], light, (1 - grow) * 0.8 + 0.1);
  }
  drawPixJet(g, x, y, ang, len, w0, w1, color, t, a);
  // Frentes de presión: arcos claros que avanzan
  for (let i = 0; i < 3; i++) {
    const f = (t * 0.0024 + i / 3) % 0.85;
    const w = W(f) * 0.85;
    const pts: RibbonPoint[] = [];
    for (let j = -4; j <= 4; j++) {
      const o = (j / 4) * w;
      pts.push([...at(len * f + 12 - (j * j) * 0.9, o), 4 * (1 - Math.abs(j) / 5)]);
    }
    ribbon(g, pts, 0xffffff, a * (0.85 - f));
  }
  // Gotas o brasas que salen a los lados y pasan de la punta
  for (let i = 0; i < 12; i++) {
    const cyc = t * 0.0042 + i * 0.37;
    const age = cyc % 1;
    const seed = Math.floor(cyc) * 31 + i;
    const f = 0.3 + hash(seed) * 0.6;
    const sd = hash(seed + 7) < 0.5 ? -1 : 1;
    const o = sd * (W(f) * 0.8 + age * (14 + hash(seed + 3) * 26));
    const d = len * f + age * 60;
    const p = at(d, o);
    const q = at(d - 16, o - sd * 6);
    streak(g, p[0], p[1], q[0], q[1], 3.2, i % 3 ? light : 0xffffff, a * (1 - age));
    disc(g, p[0], p[1], 6, color, a * (1 - age) * 0.6, 6, color, 0, 8);
  }
  if (len > 40) {
    const [tx, ty] = at(len * 0.97, 0);
    disc(g, tx, ty, w1 * 0.8, color, a * 0.5);
    for (let i = -3; i <= 3; i++) {
      const s = Math.floor(t / 60) * 7 + i;
      const b = ang + i * 0.42;
      const l = 18 + hash(s) * 30;
      streak(g, tx + Math.cos(b) * l, ty + Math.sin(b) * l, tx, ty, 4, i % 2 ? light : 0xffffff, a * 0.9);
    }
  }
}

/* ───────────── Minas ───────────── */

/**
 * Mina: cae como un meteoro pequeño, se arma y late en el centro de un círculo mágico del tamaño del estallido (el
 * peligro). Cuando se le acaba la vida, gira y late más deprisa. Devuelve el gráfico (destruir al estallar o caducar).
 */
export function trapFx(sc: Phaser.Scene, x: number, y: number, radius: number, color: number, life = 6000, depth = 1.6) {
  const g = sc.add.graphics().setDepth(depth);
  if (lowFx()) {
    magicCircle(g, x, y, radius, color, 0);
    return g;
  }
  const light = lightOf(color);
  const t0 = sc.time.now;
  let landed = false;
  const draw = () => {
    if (!g.active) return ev.remove();
    const el = sc.time.now - t0;
    g.clear();
    if (el < 320) {
      const k = el / 320;
      const hy = y - 90 * (1 - k * k);
      disc(g, x, y, radius * k, 0x000000, 0.25, radius * 0.5 * k);
      streak(g, x, hy, x, hy - 60, 9, light);
      disc(g, x, hy, 16, 0xffffff, 1, 16, color, 0.1);
      return;
    }
    if (!landed) {
      landed = true;
      pixRing(sc, x, y, radius * 0.9, color, 300, depth + 0.1);
    }
    const fast = el > life * 0.75;
    magicCircle(g, x, y, radius, color, el * (fast ? 2.4 : 1), Math.min(1, (el - 320) / 160));
    // Motas de luz que suben
    for (let i = 0; i < 6; i++) {
      const c = el * 0.0011 + i * 0.41;
      const f = c % 1;
      const s = Math.floor(c) * 9 + i;
      disc(g, x + (hash(s) - 0.5) * radius * 1.2, y + (hash(s + 2) - 0.5) * radius * 0.6 - f * 46, 5 * (1 - f) + 1, 0xffffff, 1 - f, 5 * (1 - f) + 1, light, 0, 8);
    }
  };
  const ev = sc.time.addEvent({ delay: 33, loop: true, callback: draw });
  draw();
  return g;
}

/** Pilar de luz que sube desde el suelo y se estrecha. */
export function lightPillar(sc: Phaser.Scene, x: number, y: number, h: number, w: number, color: number, ms = 380, depth = 8.6) {
  animate(sc, depth, ms, (g, k) => {
    const H = h * Phaser.Math.Easing.Cubic.Out(Math.min(1, k * 2.4));
    const half = w * (1 - k) ** 0.8;
    ribbon(g, [[x, y, half * 1.9], [x, y - H, half * 1.2]], color, 0.7 * (1 - k), color, 0, 0);
    ribbon(g, [[x, y, half], [x, y - H, half * 0.6]], lightOf(color), 1 - k, color, 0, 0);
    ribbon(g, [[x, y, half * 0.4], [x, y - H, half * 0.2]], 0xffffff, 1 - k, 0xffffff, 0, 0);
  }, 16);
}

/** Quemadura en el suelo que se apaga, con rescoldos. */
export function scorch(sc: Phaser.Scene, x: number, y: number, radius: number, color: number, ms = 1100) {
  animate(sc, 1.4, ms, (g, k) => {
    const a = 1 - k;
    disc(g, x, y, radius, 0x140c10, a * 0.7, radius * 0.6);
    disc(g, x, y, radius * 0.7 * (1 - k * 0.5), color, a * a * 0.8, radius * 0.42 * (1 - k * 0.5));
  }, 50);
}

/** Estallido de mina: explosión, pilar de luz, doble onda y quemadura. */
export function mineBlastFx(sc: Phaser.Scene, x: number, y: number, radius: number, color: number) {
  pixBlast(sc, x, y, radius, color);
  if (lowFx()) return;
  pixRing(sc, x, y + 4, radius * 1.7, color, 520, 7, 0.55);
  lightPillar(sc, x, y, 170, radius * 0.4, color);
  scorch(sc, x, y + 2, radius * 0.9, color);
  sc.cameras.main.shake(90, 0.004);
}

/* ───────────── Ola ───────────── */

export interface WavePoint { x: number; y: number; active: boolean }

/** Ola que une la fila de proyectiles: masa translúcida detrás, cresta que ondula, espuma y gotas que saltan. */
export function drawWaveFx(g: G, row: WavePoint[], dir: V, perp: V, tt: number, color: number, al: number) {
  const light = lightOf(color);
  const dark = darkOf(color);
  let i = 0;
  while (i < row.length) {
    if (!row[i].active) {
      i++;
      continue;
    }
    let j = i;
    while (j + 1 < row.length && row[j + 1].active) j++;
    const A = { x: row[i].x - perp.x * 22, y: row[i].y - perp.y * 22 };
    const B = { x: row[j].x + perp.x * 22, y: row[j].y + perp.y * 22 };
    const n = Math.max(6, (j - i + 1) * 4);
    // `back`: a qué distancia por detrás de la cresta va esta capa
    const layer = (back: number, half: number, wob: number, ph: number): RibbonPoint[] => Array.from({ length: n + 1 }, (_, q) => {
      const f = q / n;
      const bow = Math.sin(f * Math.PI);
      const o = Math.sin(f * 9 + tt * 0.011 + ph) * wob + bow * 14 - back;
      return [A.x + (B.x - A.x) * f + dir.x * o, A.y + (B.y - A.y) * f + dir.y * o, half * (0.25 + 0.75 * bow ** 0.5)];
    });
    ribbon(g, layer(44, 56, 5, 0), color, al * 0.45);
    ribbon(g, layer(24, 34, 5, 0.6), dark, al * 0.8, color, 0);
    ribbon(g, layer(10, 24, 5, 0.9), color, al, color, al * 0.1);
    ribbon(g, layer(2, 13, 5, 1.2), light, al, color, 0);
    ribbon(g, layer(-5, 5, 5, 1.2), 0xffffff, al, light, 0);
    ribbon(g, layer(24, 2.2, 8, 2.8), 0xffffff, al * 0.6);
    ribbon(g, layer(40, 1.8, 9, 4), light, al * 0.6);
    for (let q = 0; q < n * 1.5; q++) {
      const c = tt * 0.003 + hash(q) * 3;
      const f = hash(q * 3 + Math.floor(c));
      const h = c % 1;
      const o = Math.sin(h * Math.PI) * (16 + hash(q + 9) * 22) + 4;
      const px = A.x + (B.x - A.x) * f + dir.x * o;
      const py = A.y + (B.y - A.y) * f + dir.y * o - Math.sin(h * Math.PI) * 10;
      disc(g, px, py, 5, 0xffffff, al * (1 - h), 5, light, 0, 8);
    }
    i = j + 1;
  }
}

/** Arranque de la ola: onda y salpicón a lo largo de la fila. */
export function waveLaunchFx(sc: Phaser.Scene, x: number, y: number, perp: V, span: number, color: number) {
  if (lowFx()) return;
  pixRing(sc, x, y + 8, Math.max(50, span * 0.7), color, 380, 3.8, 0.45);
  puff(sc, HD.glow, x, y, { color, size: span, to: span * 1.8, ms: 360, depth: 3.8, alpha: 0.6 });
  for (const s of [-0.5, 0, 0.5]) pixDebris(sc, x + perp.x * span * s, y + perp.y * span * s, color, 5, 0.7, 4);
}

/** Final de la ola: rompe en espuma donde estaba. */
export function waveBreakFx(sc: Phaser.Scene, pts: V[], color: number) {
  if (lowFx()) return;
  const pale = mixColor(color, 0xffffff, 0.3);
  for (let i = 0; i < pts.length; i += 2) {
    pixDebris(sc, pts[i].x, pts[i].y, pale, 5, 0.6, 4);
    puff(sc, HD.smoke, pts[i].x, pts[i].y, { color: pale, size: 50, to: 110, ms: 420, depth: 4, alpha: 0.8, add: false, dy: -14 });
  }
}

/* ───────────── Temblor ───────────── */

/** Onda de tierra a radio `r` (de 0 a 1 en `k`): suelo hundido, cresta de luz y cristales que asoman donde pasa. */
export function drawQuakeWave(g: G, cx: number, cy: number, r: number, k: number, color: number, spikes: readonly number[], fancy: boolean) {
  const a = 1 - k;
  const light = lightOf(color);
  if (fancy) {
    disc(g, cx, cy, r, 0x000000, 0.05 * a, r * 0.65, 0x000000, 0.45 * a, 32);
    disc(g, cx, cy, r * 0.9, color, 0.1 * a, r * 0.585, color, 0.35 * a, 32);
    loop(g, cx, cy, r * 0.72, r * 0.468, 14, darkOf(color), 0.6 * a);
    loop(g, cx, cy, r * 0.72, r * 0.468, 4, color, 0.8 * a);
  }
  loop(g, cx, cy, r, r * 0.65, 30, color, 0.75 * a);
  loop(g, cx, cy, r, r * 0.65, 11, light, a);
  loop(g, cx, cy, r + 2, r * 0.65 + 1.5, 3.4, 0xffffff, a);
  if (fancy) for (const s of [...spikes].sort((p, q) => Math.sin(p) - Math.sin(q))) {
    const h = (k < 0.75 ? 1 : (1 - k) / 0.25) * (34 + 20 * Math.abs(Math.sin(s * 3)));
    crystal(g, cx + Math.cos(s) * r, cy + Math.sin(s) * r * 0.65, h, 10, color, 1, Math.cos(s) * 12);
  }
}

/* ───────────── Lluvia, bombas y órbita ───────────── */

/** Cola de fuego de algo que cae en vertical: (x, y) es la cabeza y `len` el largo. */
export function drawFallTrail(g: G, x: number, y: number, len: number, color: number, t: number) {
  const pts: RibbonPoint[] = Array.from({ length: 8 }, (_, i) => [x + Math.sin(i * 1.3 + t * 0.05) * i * 0.7, y - (len * i) / 7, 17 * (1 - i / 7.5) + 0.5]);
  energy(g, pts, color, 1, 0.05);
  disc(g, x, y, 46, color, 0.65);
}

/** Cola que sigue a algo por sus últimas posiciones (la primera, la más nueva). */
export function drawTrail(g: G, pts: readonly (readonly [number, number])[], half: number, color: number, a = 1) {
  if (pts.length > 1) energy(g, pts.map(([x, y], i) => [x, y, half * (1 - i / pts.length) + 0.5] as RibbonPoint), color, a, 0.05);
}

/** Anillo de órbita con un cometa por cada ángulo de `orbs`. */
export function drawOrbit(g: G, x: number, y: number, R: number, orbs: readonly number[], turn: number, size: number, color: number, t: number) {
  const light = lightOf(color);
  disc(g, x, y, R, color, 0.05, R * 0.8, color, 0.22, 28);
  loop(g, x, y, R, R * 0.8, 2, light, 0.55);
  for (let i = 0; i < 3; i++) {
    const a = -turn * 0.35 + (i / 3) * TAU;
    loop(g, x, y, R * 1.08, R * 0.864, 3, color, 0.8, a, a + 1.2, true);
  }
  for (const p of orbs) {
    const a = p + turn;
    const pts: RibbonPoint[] = Array.from({ length: 9 }, (_, j) => [x + Math.cos(a - j * 0.12) * R, y + Math.sin(a - j * 0.12) * R * 0.8, size * 0.85 * (1 - j / 9.5)]);
    energy(g, pts, color, 1, 0.05);
    drawPixOrb(g, pts[0][0], pts[0][1], size, color, t + p * 300, 0.95);
  }
}

/* ───────────── Erupción y embestida ───────────── */

/** Grieta que corre por el suelo hasta `head` con la punta al rojo. `jit`: desvío lateral de cada tramo. */
export function drawFissure(g: G, x: number, y: number, dir: V, head: number, jit: readonly number[], color: number, a: number, t: number) {
  const step = 12;
  const pts: RibbonPoint[] = [];
  for (let d = 18, i = 0; d < head; d += step, i++) {
    const o = jit[(i * 2) % jit.length];
    pts.push([x + dir.x * d - dir.y * o, y + dir.y * d + dir.x * o, 5 + 3 * hash(i)]);
  }
  if (pts.length < 2) return;
  const w = (f: number): RibbonPoint[] => pts.map(([px, py, h]) => [px, py, h * f]);
  ribbon(g, w(3.4), color, a * 0.5);
  ribbon(g, w(1.2), 0x1a120c, a, 0x1a120c, a * 0.6);
  ribbon(g, w(0.6), lightOf(color), a * (0.8 + 0.2 * Math.sin(t * 0.03)), color, a * 0.6);
  const [hx, hy] = pts[pts.length - 1];
  disc(g, hx, hy, 30, color, a * 0.9, 20);
  disc(g, hx, hy, 12, 0xffffff, a, 9, lightOf(color), 0);
}

/** Proa de una embestida: escudo de aire que envuelve a quien se lanza, con estelas hacia atrás. */
export function drawBow(g: G, x: number, y: number, ang: number, R: number, color: number, t: number) {
  const pull = (rr: number, half: number, span: number): RibbonPoint[] => Array.from({ length: 15 }, (_, i) => {
    const b = ((i - 7) / 7) * span;
    const back = Math.max(0, Math.abs(b) - 0.7) * rr * 0.9;
    return [x + Math.cos(ang + b) * rr - Math.cos(ang) * back, y + Math.sin(ang + b) * rr - Math.sin(ang) * back, half * Math.cos((b / span) * 1.45) + 0.5];
  });
  disc(g, x + Math.cos(ang) * R * 0.3, y + Math.sin(ang) * R * 0.3, R * 1.4, color, 0.5);
  ribbon(g, pull(R, 20, 2), color, 0.8);
  ribbon(g, pull(R * 1.04, 9, 1.8), lightOf(color), 1, color, 0);
  ribbon(g, pull(R * 1.07, 3.4 + Math.sin(t * 0.05), 1.6), 0xffffff, 1);
}

/* ───────────── Tornado ───────────── */

/** Tornado centrado en (0, 0): embudo de viento con bandas que giran, luz por dentro y restos dando vueltas. */
export function drawTornado(g: G, R: number, color: number, t: number) {
  const light = lightOf(color);
  const dark = darkOf(color);
  const N = 10;
  const at = (k: number) => {
    const f = k / (N - 1);
    const rx = R * (0.14 + 0.62 * f * f + 0.12 * f);
    return { f, rx, ry: rx * 0.3, cx: Math.sin(t * 0.0034 + k * 0.45) * R * 0.11 * f, cy: -f * R * 1.25 + Math.sin(t * 0.006 + k) * 2 };
  };
  const rings = Array.from({ length: N }, (_, k) => at(k));
  disc(g, 0, 4, R * 0.95, 0x000000, 0.4, R * 0.3);
  disc(g, 0, 2, R * 0.9, color, 0.6, R * 0.32);
  for (let i = 0; i < 3; i++) loop(g, 0, 2, R * (0.55 + i * 0.16), R * (0.18 + i * 0.05), 5, i === 1 ? light : color, 0.8, t * 0.008 + i * 2, t * 0.008 + i * 2 + 2.6, true);
  // Bandas de detrás
  for (const r of rings) loop(g, r.cx, r.cy, r.rx, r.ry, R * 0.09, dark, 0.75, Math.PI, TAU);
  // Cuerpo
  const body = (s: number): RibbonPoint[] => rings.map((r) => [r.cx, r.cy, r.rx * s]);
  const top = rings[N - 1];
  ribbon(g, body(1.25), color, 0.5, color, 0, 0, true);
  // La boca, por dentro: oscura y ovalada, para que el embudo no acabe en un corte recto
  disc(g, top.cx, top.cy, top.rx, dark, 0.85, top.ry, light, 0.6);
  ribbon(g, body(0.98), light, 0.55, dark, 0.8, 0.75, true);
  ribbon(g, body(0.4), 0xffffff, 0.5, light, 0, 0, true);
  // Bandas de delante: tres hélices de viento
  rings.forEach((r, k) => {
    for (let i = 0; i < 2; i++) {
      const a = (t * 0.011 + k * 0.62 + i * Math.PI) % TAU;
      const from = Math.max(0.05, a - 1.5);
      const to = Math.min(Math.PI - 0.05, a);
      if (to > from) {
        loop(g, r.cx, r.cy, r.rx, r.ry, R * 0.07, i ? light : color, 0.95, from, to, true);
        loop(g, r.cx, r.cy, r.rx, r.ry, R * 0.024, 0xffffff, 0.95, from, to, true);
      }
    }
  });
  loop(g, top.cx, top.cy, top.rx, top.ry, R * 0.06, light, 0.9);
  for (let i = 0; i < 9; i++) {
    const a = t * 0.0085 + i * 0.9;
    const f = (i % 5) / 5 + 0.1;
    const rx = R * (0.35 + f * 0.6);
    const px = Math.cos(a) * rx;
    const py = -f * R * 1.15 + Math.sin(a) * rx * 0.3;
    streak(g, px, py, px + Math.sin(a) * 26, py - Math.cos(a) * 8, 3.4, i % 2 ? 0xffffff : light, Math.sin(a) > 0 ? 1 : 0.45);
  }
}

/** Golpe de energía grande (firma de los poderes más fuertes): pilar, chispas y destello de pantalla suave. */
export function heavyCastFx(sc: Phaser.Scene, x: number, y: number, color: number) {
  if (lowFx()) return;
  pixFlash(sc, x, y, 60, color, 260, 7);
  pixRing(sc, x, y + 14, 120, color, 420, 3, 0.55);
  lightPillar(sc, x, y + 16, 210, 26, color, 420, 3.5);
  sparks(sc, x, y, color, 12, 130, 7.2);
  sc.cameras.main.shake(110, 0.003);
}
