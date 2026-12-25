// Piezas de los ataques especiales: onda, estallido, rayo, géiser, chorro, orbe, marcas en el suelo… Todas las usa
// attacks.ts y media docena de efectos más. Se dibujan en alta definición (hdFx.ts): luz suave y degradados, con el color
// del tipo, su versión clara y un núcleo blanco. Solo dibujo: el daño lo pone attacks.ts.
// Los nombres «pix…» vienen de cuando eran cuadros de píxel gordo; se conservan para no tocar a quien las llama.
import Phaser from 'phaser';
import { lowFx } from '../theme';
import { darkOf, disc, energy, hash, HD, jagged, lightOf, loop, mixColor, puff, ribbon, type RibbonPoint, sparks, streak } from './hdFx';

export { darkOf, lightOf, mixColor } from './hdFx';

/** Rejilla de los dibujos de píxel que aún quedan (jefes, fusiones, reacciones…). */
export const PX = 6;
const { Cubic, Back, Quadratic: Quad } = Phaser.Math.Easing;
const TAU = Math.PI * 2;
/** Cada cuánto se redibuja un efecto suave. */
const SMOOTH = 16;

/** Anima un dibujo a saltos (cada `step` ms) durante `ms`; `draw(g, k)` recibe el avance 0-1. */
export function animate(sc: Phaser.Scene, depth: number, ms: number, draw: (g: Phaser.GameObjects.Graphics, k: number, t: number) => void, step = 50) {
  const g = sc.add.graphics().setDepth(depth);
  const t0 = sc.time.now;
  const tick = () => {
    // `__pixFxK` (solo pruebas): congela el avance para poder ver un fotograma concreto
    const forced = (globalThis as { __pixFxK?: number }).__pixFxK;
    const k = forced ?? Math.min(1, (sc.time.now - t0) / ms);
    const t = forced !== undefined ? forced * ms : sc.time.now - t0;
    g.clear();
    draw(g, k, t);
    if (k >= 1) {
      ev.remove();
      g.destroy();
    }
  };
  const ev = sc.time.addEvent({ delay: step, loop: true, callback: tick });
  tick();
  return g;
}

/** Onda de choque que se abre, en perspectiva (más ancha que alta): frente blanco, cuerpo del color y cola suave. */
export function pixRing(sc: Phaser.Scene, x: number, y: number, radius: number, color: number, ms = 360, depth = 7, flat = 0.6) {
  const light = lightOf(color);
  animate(sc, depth, ms, (g, k) => {
    const r = radius * Cubic.Out(k);
    const a = (1 - k) ** 1.2;
    const w = 5 + radius * 0.13 * (1 - k);
    loop(g, x, y + 3, r, r * flat, w * 1.5, darkOf(color), a * 0.4);
    loop(g, x, y, r - w * 0.7, (r - w * 0.7) * flat, w * 1.6, color, a * 0.75);
    loop(g, x, y, r, r * flat, w * 0.7, light, a);
    loop(g, x, y, r + 1, (r + 1) * flat, 2.4, 0xffffff, a);
  }, SMOOTH);
}

/** Brasas y trozos que saltan con estela y gravedad. */
export function pixDebris(sc: Phaser.Scene, x: number, y: number, color: number, n = 10, power = 1, depth = 9) {
  const light = lightOf(color);
  const bits = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * TAU + Math.random() * 0.5;
    const v = (130 + Math.random() * 190) * power;
    return { vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.6 - 240 * power, s: 2.5 + Math.random() * 3.5, c: i % 3 === 0 ? 0xffffff : i % 3 === 1 ? light : color };
  });
  animate(sc, depth, 650, (g, k, t) => {
    const s = t / 1000;
    const a = 1 - k * k;
    for (const b of bits) {
      const px = x + b.vx * s;
      const py = y + b.vy * s + 900 * s * s;
      const vy = b.vy + 1800 * s;
      streak(g, px, py, px - b.vx * 0.05, py - vy * 0.05, b.s, color, a * 0.8);
      disc(g, px, py, b.s * 2.6, color, a * 0.45, b.s * 2.6, color, 0, 8);
      disc(g, px, py, b.s, 0xffffff, a, b.s, b.c, a, 8);
    }
  }, SMOOTH);
}

/** Explosión: fogonazo, bola de fuego que hierve, humo, onda de choque y chispas. */
export function pixBlast(sc: Phaser.Scene, x: number, y: number, radius: number, color: number, depth = 8) {
  const light = lightOf(color);
  const dark = darkOf(color);
  if (lowFx()) {
    pixFlash(sc, x, y, radius, color, 220, depth);
    return;
  }
  const lobes = Array.from({ length: 9 }, (_, i) => ({ a: (i / 9) * TAU + Math.random() * 0.6, d: 0.35 + Math.random() * 0.35, r: 0.3 + Math.random() * 0.22 }));
  animate(sc, depth, 380, (g, k) => {
    const open = Cubic.Out(Math.min(1, k * 1.5));
    const a = 1 - k ** 1.6;
    for (const l of lobes) {
      const px = x + Math.cos(l.a) * radius * l.d * open;
      const py = y + Math.sin(l.a) * radius * l.d * open * 0.8 - k * 16;
      disc(g, px, py, radius * l.r * (0.7 + open * 0.8), color, a, radius * l.r * (0.7 + open * 0.8), dark, 0, 14);
    }
    disc(g, x, y - k * 10, radius * 0.72 * open, light, a, radius * 0.6 * open, color, 0);
    disc(g, x, y - k * 10, radius * 0.45 * (1 - k * 0.5), 0xffffff, a * (1 - k * 0.6), radius * 0.38 * (1 - k * 0.5), light, 0);
  }, SMOOTH);
  puff(sc, HD.glow, x, y, { color, size: radius * 2, to: radius * 4.2, ms: 420, depth: depth - 0.2, alpha: 0.75 });
  puff(sc, HD.flare, x, y, { color: light, size: radius * 1.4, to: radius * 3.2, ms: 240, depth: depth + 0.6, spin: 0.4, angle: Math.random() });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + 0.6;
    puff(sc, HD.smoke, x, y, { color: mixColor(color, 0x2a2438, 0.72), size: radius * 0.8, to: radius * 1.7, ms: 620, delay: 60, depth: depth - 0.4, alpha: 0.6, add: false, dx: Math.cos(a) * radius * 0.7, dy: Math.sin(a) * radius * 0.4 - 26, spin: i % 2 ? 0.8 : -0.8 });
  }
  sparks(sc, x, y, color, 10, radius * 1.5, depth + 0.8);
  pixRing(sc, x, y, radius * 1.3, color, 420, depth - 0.5);
  pixDebris(sc, x, y, color, 6, 0.8, depth + 1);
}

/** Rayo entre dos puntos: tronco con ramas que cambia de forma, y destellos en las puntas. */
export function pixBolt(sc: Phaser.Scene, x1: number, y1: number, x2: number, y2: number, color: number, depth = 9) {
  const seed = Math.random() * 100;
  const len = Math.hypot(x2 - x1, y2 - y1);
  animate(sc, depth, 280, (g, k, t) => {
    const a = k < 0.45 ? 1 : 1 - (k - 0.45) / 0.55;
    const s = seed + Math.floor(t / 55);
    const main = jagged(x1, y1, x2, y2, Math.min(34, 10 + len * 0.09), s, 4.5 * (1 - k * 0.4));
    energy(g, main, color, a);
    energy(g, jagged(x1, y1, x2, y2, Math.min(44, 14 + len * 0.13), s + 50, 1.6), color, a * 0.7);
    for (let b = 1; b <= 3; b++) {
      const p = main[Math.floor((main.length - 1) * (0.2 + b * 0.18))];
      const ba = Math.atan2(y2 - y1, x2 - x1) + (hash(s + b) - 0.5) * 2.4;
      const bl = 26 + hash(s + b * 9) * 38;
      energy(g, jagged(p[0], p[1], p[0] + Math.cos(ba) * bl, p[1] + Math.sin(ba) * bl, 9, s + b * 20, 1.8), color, a * 0.8, 0.1);
    }
  }, SMOOTH);
  if (lowFx()) return;
  for (const [x, y, r] of [[x1, y1, 60], [x2, y2, 110]]) {
    puff(sc, HD.glow, x, y, { color, size: r, to: r * 1.7, ms: 300, depth: depth - 0.1 });
    puff(sc, HD.flare, x, y, { color: 0xffffff, size: r * 0.8, to: r * 1.3, ms: 200, depth: depth + 0.1, angle: Math.random() });
  }
  sparks(sc, x2, y2, color, 6, 50, depth + 0.2);
}

/** Géiser que brota del suelo: columna de energía que sube retorciéndose, corona arriba y gotas que caen. */
export function pixGeyser(sc: Phaser.Scene, x: number, y: number, color: number, height = 120, width = 36, depth = 9) {
  const light = lightOf(color);
  const dark = darkOf(color);
  animate(sc, depth, 620, (g, k, t) => {
    const up = Cubic.Out(Math.min(1, k * 3));
    const fall = Math.max(0, (k - 0.45) / 0.55);
    const a = 1 - fall ** 1.3;
    const h = height * 1.15 * up;
    const N = 12;
    const col = (w: number, sway: number, ph: number): RibbonPoint[] => Array.from({ length: N + 1 }, (_, i) => {
      const f = i / N;
      return [x + Math.sin(f * 6 + t * 0.016 + ph) * sway * f, y - h * f, w * (0.62 + f * 0.55 + Math.sin(f * 9 - t * 0.025 + ph) * 0.1) * (1 - fall * 0.7)];
    });
    disc(g, x, y + 2, width * 2.4, color, a * 0.6, width * 0.9);
    ribbon(g, col(width * 1.5, 6, 0), color, a * 0.5);
    ribbon(g, col(width * 0.85, 6, 0), color, a, dark, a * 0.65);
    ribbon(g, col(width * 0.42, 10, 1.6), light, a * 0.9, color, 0);
    ribbon(g, col(width * 0.2, 12, 3.4), 0xffffff, a, light, 0);
    ribbon(g, col(width * 0.12, 16, 5), 0xffffff, a * 0.8, light, 0);
    // Corona: chorros que se abren arriba y caen
    const top = y - h;
    disc(g, x, top, width * 1.5, light, a * 0.8, width * 1.1, color, 0);
    for (let i = 0; i < 8; i++) {
      const dir = (i - 3.5) / 3.5;
      const r = width * (1.1 + fall * 1.5) * (0.7 + hash(i) * 0.6) * up;
      const ex = x + dir * r * 1.3;
      const ey = top - (1 - dir * dir) * 24 + fall * 80 * Math.abs(dir) + 6;
      streak(g, ex, ey, x + dir * r * 0.3, top + 4, 4, i % 2 ? light : 0xffffff, a);
      disc(g, ex, ey, 6, 0xffffff, a, 6, light, 0, 8);
    }
  }, SMOOTH);
  if (lowFx()) return;
  puff(sc, HD.glow, x, y - height * 0.5, { color, size: width * 4, to: width * 6, ms: 480, depth: depth - 0.2, alpha: 0.6, flat: 1.5 });
  sparks(sc, x, y - 10, color, 8, height, depth + 0.3, -Math.PI / 2, 1.3);
}

/** Rayo grueso (ataque 'beam'): resplandor, cuerpo, núcleo que late, hélices de energía y destellos en boca y punta. */
export function drawPixBeam(g: Phaser.GameObjects.Graphics, x1: number, y1: number, x2: number, y2: number, width: number, color: number, t: number, helix = true) {
  const light = lightOf(color);
  const len = Math.hypot(x2 - x1, y2 - y1) || 1;
  const ux = (x2 - x1) / len;
  const uy = (y2 - y1) / len;
  const n = Math.max(4, Math.min(28, Math.round(len / 22)));
  // Las hélices necesitan más puntos: con pocos salían en zigzag
  const fine = Math.max(8, Math.min(72, Math.round(len / 9)));
  const line = (half: number, wob: number, sp: number, side = 0, freq = 0.05): RibbonPoint[] => Array.from({ length: (side ? fine : n) + 1 }, (_, i) => {
    const d = (i / (side ? fine : n)) * len;
    const o = side ? Math.sin(d * freq - t * sp) * side : 0;
    const open = Math.min(1, 0.35 + (d / (width * 1.4)) * 0.65);
    return [x1 + ux * d - uy * o, y1 + uy * d + ux * o, half * open * (1 + wob * Math.sin(d * 0.045 - t * 0.03))];
  });
  ribbon(g, line(width * 1.25, 0.1, 0), color, 0.5);
  ribbon(g, line(width * 0.6, 0.1, 0), color, 1, darkOf(color), 0.7);
  ribbon(g, line(width * 0.42, 0.16, 0), light, 1, color, 0.2);
  ribbon(g, line(width * 0.24, 0.24, 0), 0xffffff, 1, light, 0.4);
  // Hélices que envuelven el rayo
  if (helix) for (const s of [1, -1]) {
    ribbon(g, line(3.4, 0, 0.022, width * 0.62 * s), color, 0.8);
    ribbon(g, line(1.6, 0, 0.022, width * 0.62 * s), 0xffffff, 0.95);
  }
  // Pulsos que corren hacia la punta
  for (let i = 0; i < 4; i++) {
    const d = (t * 0.9 + (i * len) / 4) % len;
    disc(g, x1 + ux * d, y1 + uy * d, width * 0.7, 0xffffff, 0.55, width * 0.7, light, 0, 12);
  }
  const beat = 1 + 0.12 * Math.sin(t * 0.04);
  for (const [px, py, r] of [[x1, y1, width * 0.95], [x2, y2, width * 1.15]] as const) {
    disc(g, px, py, r * 1.9 * beat, color, 0.65);
    disc(g, px, py, r * beat, light, 1, r * beat, color, 0);
    disc(g, px, py, r * 0.55 * beat, 0xffffff, 1, r * 0.55 * beat, 0xffffff, 0.2);
  }
  // Astillas de luz donde golpea
  for (let i = 0; i < 9; i++) {
    const s = Math.floor(t / 70) * 13 + i;
    const a = Math.atan2(-uy, -ux) + (hash(s) - 0.5) * 3.6;
    const l = width * (0.9 + hash(s + 5) * 1.7);
    streak(g, x2 + Math.cos(a) * l, y2 + Math.sin(a) * l, x2, y2, 2.6, i % 2 ? 0xffffff : light, 0.95);
  }
}

/** Grietas que salen del centro (terremotos), con lava de luz por dentro. */
export function pixCracks(sc: Phaser.Scene, x: number, y: number, radius: number, color: number, ms = 700, depth = 1.6) {
  const arms = Array.from({ length: 8 }, (_, i) => {
    let a = (i / 8) * TAU + Math.random() * 0.4;
    const pts: RibbonPoint[] = [];
    let px = x;
    let py = y;
    const n = 11;
    for (let s = 0; s <= n; s++) {
      pts.push([px, py, 7 * (1 - s / n) + 1]);
      a += (Math.random() - 0.5) * 0.9;
      px += (Math.cos(a) * radius) / n;
      py += (Math.sin(a) * radius * 0.6) / n;
    }
    return pts;
  });
  animate(sc, depth, ms, (g, k) => {
    const grow = Math.min(1, k * 2.4);
    const a = k < 0.55 ? 1 : 1 - (k - 0.55) / 0.45;
    for (const pts of arms) {
      const cut = pts.slice(0, Math.max(2, Math.ceil(pts.length * grow)));
      ribbon(g, cut.map(([px, py, h]) => [px, py, h * 2.6]), color, a * 0.45);
      ribbon(g, cut, 0x1a120c, a, 0x1a120c, a * 0.7);
      ribbon(g, cut.map(([px, py, h]) => [px, py, h * 0.55]), lightOf(color), a * (1 - k * 0.6), color, a * 0.5);
    }
  }, 33);
}

/** Runa de trampa en el suelo que late (minas): círculo mágico que gira. Devuelve el gráfico para destruirlo al estallar. */
export function pixTrap(sc: Phaser.Scene, x: number, y: number, radius: number, color: number, depth = 1.6) {
  const g = sc.add.graphics().setDepth(depth);
  const draw = () => {
    if (!g.active) return ev.remove();
    g.clear();
    magicCircle(g, x, y, radius, color, sc.time.now);
  };
  const ev = sc.time.addEvent({ delay: lowFx() ? 120 : 33, loop: true, callback: draw });
  draw();
  return g;
}

/** Círculo mágico: aro doble, estrella que gira y núcleo que late. Se dibuja en un Graphics que ya existe. */
export function magicCircle(g: Phaser.GameObjects.Graphics, x: number, y: number, radius: number, color: number, t: number, a = 1, speed = 1) {
  const light = lightOf(color);
  const beat = 0.5 + 0.5 * Math.sin(t * 0.006 * speed);
  const flat = 0.6;
  disc(g, x, y + 3, radius * 1.1, 0x000000, 0.28 * a, radius * 0.66);
  disc(g, x, y, radius, color, (0.28 + 0.22 * beat) * a, radius * flat, color, 0.1 * a, 26);
  loop(g, x, y, radius, radius * flat, 5, color, 0.9 * a);
  loop(g, x, y, radius, radius * flat, 1.8, 0xffffff, 0.9 * a);
  loop(g, x, y, radius * 0.76, radius * 0.76 * flat, 2, light, 0.8 * a);
  const spin = t * 0.0012 * speed;
  for (const dir of [1, -1]) {
    const v = Array.from({ length: 4 }, (_, i) => {
      const b = dir * spin + (i / 3) * TAU + (dir > 0 ? 0 : Math.PI / 3);
      return [x + Math.cos(b) * radius * 0.76, y + Math.sin(b) * radius * 0.76 * flat, 2.4] as RibbonPoint;
    });
    ribbon(g, v, light, 0.85 * a, color, 0.1 * a);
  }
  for (let i = 0; i < 8; i++) {
    const b = -spin * 1.6 + (i / 8) * TAU;
    disc(g, x + Math.cos(b) * radius * 0.88, y + Math.sin(b) * radius * 0.88 * flat, 4, 0xffffff, a, 4, light, 0, 8);
  }
  const r = radius * (0.26 + 0.06 * beat);
  disc(g, x, y - 3, r * 2, color, 0.8 * a);
  disc(g, x, y - 3, r, 0xffffff, a, r, light, 0.35 * a);
}

/**
 * Chorro (para 'stream'): cono turbulento que se abre desde la boca, con lenguas que avanzan, núcleo blanco y final que
 * se deshace. Se dibuja en un Graphics que ya existe.
 */
export function drawPixJet(g: Phaser.GameObjects.Graphics, x: number, y: number, ang: number, len: number, w0: number, w1: number, color: number, t: number, a = 1) {
  if (len < 4) return;
  const light = lightOf(color);
  const ux = Math.cos(ang);
  const uy = Math.sin(ang);
  const W = (f: number) => (w0 + (w1 * 1.25 - w0) * Math.sqrt(f)) / 2;
  const N = 14;
  const cone = (scale: number, reach: number, ph: number, wob = 0.14): RibbonPoint[] => Array.from({ length: N + 1 }, (_, i) => {
    const f = (i / N) * reach;
    const o = Math.sin(f * 9 - t * 0.018 + ph) * W(f) * 0.22 * f;
    return [x + ux * len * f - uy * o, y + uy * len * f + ux * o, W(f) * scale * (1 + wob * Math.sin(f * 16 - t * 0.03 + ph)) * (i === N ? 0.5 : 1)];
  });
  ribbon(g, cone(1.75, 1.04, 0), color, a * 0.45, color, 0, 0.05);
  ribbon(g, cone(1.05, 1, 0.6), color, a, darkOf(color), a * 0.45, 0.1);
  // Lenguas que hierven y avanzan
  for (let i = 0; i < 16; i++) {
    const f = (t * 0.0016 + i / 16) % 1;
    const sd = hash(i * 3.7 + Math.floor(t * 0.0016 + i / 16) * 17) - 0.5;
    const o = sd * W(f) * 1.7;
    const r = W(f) * (0.45 + hash(i) * 0.35);
    const px = x + ux * len * f - uy * o;
    const py = y + uy * len * f + ux * o;
    disc(g, px, py, r * 1.7, color, a * (1 - f * 0.8), r * 1.7, color, 0, 10);
    disc(g, px, py, r, light, a * (1 - f), r, light, 0, 9);
  }
  ribbon(g, cone(0.72, 0.92, 1.4), light, a, light, 0, 0.45);
  ribbon(g, cone(0.4, 0.78, 2.6, 0.24), 0xffffff, a, light, 0, 0.35);
  const r = Math.max(10, w0 * 0.9);
  disc(g, x + ux * 6, y + uy * 6, r * 1.9, color, a * 0.7);
  disc(g, x + ux * 6, y + uy * 6, r * 0.9, 0xffffff, a, r * 0.9, light, 0);
}

/** Orbe de energía (halo de proyectiles grandes): resplandor, esfera con luz arriba y arcos que giran. */
export function drawPixOrb(g: Phaser.GameObjects.Graphics, x: number, y: number, r: number, color: number, t: number, a = 1) {
  const light = lightOf(color);
  const rr = r * (1 + 0.08 * Math.sin(t * 0.02));
  disc(g, x, y, rr * 2.3, color, a * 0.6);
  disc(g, x, y, rr, light, a, rr, darkOf(color), a * 0.85);
  disc(g, x - rr * 0.15, y - rr * 0.18, rr * 0.66, 0xffffff, a, rr * 0.66, light, 0);
  for (let i = 0; i < 2; i++) {
    const b = t * 0.009 * (i ? -1 : 1) + i * 2;
    loop(g, x, y, rr * 1.3, rr * (i ? 0.55 : 1.15), 2.4, i ? 0xffffff : light, a * 0.9, b, b + 2.2, true);
  }
}

/** Fogonazo de disparo: destello hacia delante con lenguas de luz. */
export function pixMuzzle(sc: Phaser.Scene, x: number, y: number, ang: number, color: number, size = 1, depth = 6) {
  const light = lightOf(color);
  const ox = x + Math.cos(ang) * 22;
  const oy = y + Math.sin(ang) * 22;
  animate(sc, depth, 190, (g, k) => {
    const a = 1 - k;
    disc(g, ox, oy, 34 * size * (0.7 + k * 0.6), color, a * 0.8);
    for (const r of [-0.95, -0.48, 0, 0.48, 0.95]) {
      const l = (r === 0 ? 62 : 34) * size * (0.5 + 0.6 * Quad.Out(k));
      streak(g, ox + Math.cos(ang + r) * l, oy + Math.sin(ang + r) * l, ox, oy, 5 * size, r === 0 ? 0xffffff : light, a);
    }
    disc(g, ox, oy, 13 * size, 0xffffff, a, 13 * size, light, 0);
  }, SMOOTH);
}

/** Líneas de velocidad detrás de algo que va rápido. */
export function pixSpeedLines(sc: Phaser.Scene, x: number, y: number, dx: number, dy: number, color: number, depth = 5) {
  const lines = Array.from({ length: 5 }, () => ({ o: (Math.random() - 0.5) * 60, l: 50 + Math.random() * 70, w: 1.5 + Math.random() * 2.5 }));
  animate(sc, depth, 240, (g, k) => {
    for (const ln of lines) {
      const d = 14 + k * 50;
      const px = x - dx * d - dy * ln.o;
      const py = y - dy * d + dx * ln.o;
      streak(g, px, py, px - dx * ln.l, py - dy * ln.l, ln.w * 2.4, color, (1 - k) * 0.6);
      streak(g, px, py, px - dx * ln.l, py - dy * ln.l, ln.w, 0xffffff, 1 - k);
    }
  }, SMOOTH);
}

/**
 * Marca de aviso en el suelo (donde va a caer algo): zona iluminada, aro a trozos que gira y mira.
 * Se dibuja alrededor de (0, 0) y se coloca en (x, y), así se puede escalar con un tween. Se destruye a mano.
 */
export function pixMarker(sc: Phaser.Scene, x: number, y: number, radius: number, color: number, depth = 1.5) {
  const g = sc.add.graphics().setDepth(depth).setPosition(x, y);
  const light = lightOf(color);
  const flat = 0.65;
  const draw = () => {
    if (!g.active) return ev.remove();
    const t = sc.time.now;
    g.clear();
    disc(g, 0, 0, radius, color, 0.12, radius * flat, color, 0.42, 26);
    loop(g, 0, 0, radius, radius * flat, 2, 0xffffff, 0.75);
    for (let i = 0; i < 4; i++) {
      const a = t * 0.0016 + (i / 4) * TAU;
      loop(g, 0, 0, radius, radius * flat, 7, light, 0.95, a, a + 0.95, true);
    }
    // Aro que se cierra una y otra vez: «aquí cae»
    const k = (t % 600) / 600;
    loop(g, 0, 0, radius * (1 - k), radius * (1 - k) * flat, 3, light, 0.8 * k);
    for (const a of [0, 1, 2, 3].map((i) => (i * Math.PI) / 2)) {
      const c = Math.cos(a) * radius;
      const s = Math.sin(a) * radius * flat;
      streak(g, c * 0.62, s * 0.62, c * 1.12, s * 1.12, 2.6, 0xffffff, 0.95);
    }
  };
  const ev = sc.time.addEvent({ delay: lowFx() ? 100 : 33, loop: true, callback: draw });
  draw();
  return g;
}

/** Rayos de luz que salen disparados del centro (estallido de una onda). */
export function pixSpokes(sc: Phaser.Scene, x: number, y: number, r0: number, r1: number, n: number, color: number, ms = 300, depth = 8, off = 0) {
  const light = lightOf(color);
  animate(sc, depth, ms, (g, k) => {
    const head = r0 + (r1 - r0) * Cubic.Out(k);
    const tail = r0 + (r1 - r0) * Cubic.Out(Math.max(0, k - 0.25) / 0.75);
    const a = 1 - k * 0.7;
    for (let i = 0; i < n; i++) {
      const c = Math.cos(off + (i / n) * TAU);
      const s = Math.sin(off + (i / n) * TAU) * 0.75;
      streak(g, x + c * head, y + s * head, x + c * tail, y + s * tail, 9, color, a * 0.7);
      streak(g, x + c * head, y + s * head, x + c * tail, y + s * tail, 4, i % 2 ? light : 0xffffff, a);
    }
  }, SMOOTH);
}

/** Destello central que se abre y se apaga, con estrella de luz. */
export function pixFlash(sc: Phaser.Scene, x: number, y: number, radius: number, color: number, ms = 220, depth = 8) {
  const light = lightOf(color);
  animate(sc, depth, ms, (g, k) => {
    const r = radius * (0.5 + 0.7 * Cubic.Out(k));
    const a = 1 - k;
    disc(g, x, y, r * 1.5, color, a * 0.7, r * 1.1);
    disc(g, x, y, r * 0.8, light, a, r * 0.6, color, 0);
    disc(g, x, y, r * 0.45, 0xffffff, a, r * 0.36, light, 0);
  }, SMOOTH);
  if (!lowFx()) puff(sc, HD.flare, x, y, { color: light, size: radius * 1.5, to: radius * 2.8, ms, depth: depth + 0.1, angle: Math.random() * 0.5 });
}

/** Cristal o pincho con dos caras y filo de luz; (x, y) es la base. */
export function crystal(g: Phaser.GameObjects.Graphics, x: number, y: number, h: number, w: number, color: number, a = 1, lean = 0) {
  if (h <= 1) return;
  const tx = x + lean;
  const ty = y - h;
  const light = lightOf(color);
  const dark = mixColor(color, 0x101020, 0.6);
  disc(g, x, y, w * 2.2, 0x000000, 0.3 * a, w * 0.8);
  g.fillGradientStyle(0xffffff, light, color, color, a, a, a, a).fillTriangle(tx, ty, x - w, y - w * 0.15, x + w * 0.15, y + w * 0.35);
  g.fillGradientStyle(light, color, dark, dark, a, a, a, a).fillTriangle(tx, ty, x + w * 0.15, y + w * 0.35, x + w, y - w * 0.15);
  streak(g, tx, ty, x + w * 0.1, y, 1.8, 0xffffff, a * 0.9);
}

/** Pinchos de roca que asoman del suelo y se hunden (terremotos). */
export function pixSpikes(sc: Phaser.Scene, x: number, y: number, color: number, height = 30, ms = 420, depth = 2) {
  animate(sc, depth, ms, (g, k) => {
    const up = k < 0.3 ? Back.Out(k / 0.3) : 1 - Quad.In((k - 0.3) / 0.7);
    for (const [dx, f, w, l] of [[-22, 0.6, 9, -12], [22, 0.66, 9, 12], [-10, 0.85, 10, -5], [11, 0.8, 10, 6], [0, 1.25, 13, 0]]) crystal(g, x + dx, y + Math.abs(dx) * -0.1, height * f * up, w, color, 1, l * up);
  }, SMOOTH);
}
