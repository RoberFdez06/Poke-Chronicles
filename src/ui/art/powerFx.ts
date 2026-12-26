// Captura con Poké Ball, megaevolución de los jefes y el tinte de noche y día. Solo dibujo; la lógica vive en src/data y
// en GameScene.
import { fixedViewRect } from '../camView';
import Phaser from 'phaser';
import { lowFx } from '../theme';
import { embers, shock, spikes } from './burstArt';
import { cloud, glint, GPen, type P2, type Pen, poly, type Pt, strip, TAU, TPen } from './cel';
import { dustBurst, starBurst } from './combatFx';
import { drawMotif } from './motifArt';
import { animate, pixBlast, pixRing } from './pixelFx';
import { rampFor, RAMPS } from './pixelPalette';
import { stageGraphics } from './pixelStage';
import { beacon, MEGA_RAMPS, megaGems, megaHoop } from './strokes';

type G = Phaser.GameObjects.Graphics;
const { Cubic, Bounce } = Phaser.Math.Easing;
const WHITE = 0xffffff;
const INK = 0x1c1a20;
const RED = RAMPS.sangre;
const GOLD = RAMPS.voltio;
/** Radio de la bola, en unidades de juego. */
const BALL = 14;

/** Media luna rellena entre dos ángulos, con el corte en (dx, dy). */
const dome = (p: Pen, r: number, a0: number, a1: number, c: number, dx = 0, dy = 0) =>
  poly(p, Array.from({ length: 13 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / 12; return [dx + Math.cos(a) * r, dy + Math.sin(a) * r] as P2; }), c, 1, dx, dy);

/** Poké Ball en (x, y); `open` 0-1 separa las mitades y deja salir la luz; `rot` la gira. */
export function pokeball(g: G, x: number, y: number, r = BALL, open = 0, rot = 0) {
  const p = new TPen(new GPen(g), x, y, rot, r);
  const gap = open * 0.75;
  if (open > 0) {
    p.ball(0, 0, 0.98, 0.35 + gap, GOLD[4]);
    p.ball(0, 0, 0.7, 0.2 + gap * 0.8, WHITE);
  }
  // Mitad blanca, con la sombra abajo a la derecha
  dome(p, 1, 0, Math.PI, RAMPS.acero[3], 0, gap);
  dome(p, 0.86, 0.12, Math.PI, RAMPS.acero[4], -0.1, gap);
  dome(p, 0.62, 0.35, Math.PI, WHITE, -0.24, gap);
  // Mitad roja, con la luz arriba a la izquierda
  dome(p, 1, Math.PI, TAU, RED[1], 0, -gap);
  dome(p, 0.88, Math.PI, TAU, RED[2], -0.08, -gap);
  dome(p, 0.7, Math.PI, TAU, RED[3], -0.18, -gap - 0.04);
  dome(p, 0.36, Math.PI, TAU, RED[4], -0.34, -gap - 0.24);
  p.ball(-0.42, -gap - 0.52, 0.15, 0.12, WHITE);
  if (open > 0) for (const s of [-1, 1]) strip(p, [[-1, s * gap, 0.09], [1, s * gap, 0.09]], INK);
  else strip(p, [[-1, 0, 0.13], [1, 0, 0.13]], INK);
  p.ball(0, -gap, 0.36, 0.36, INK);
  p.ball(0, -gap, 0.22, 0.22, open > 0 ? GOLD[4] : WHITE);
}

/** Sombra de la bola en el suelo: más pequeña cuanto más alta va. */
const ballShade = (p: Pen, x: number, y: number, up: number) => p.ball(x, y, BALL * (1.05 - up * 0.5), BALL * (0.42 - up * 0.2), INK, 0.4);

/** La bola vuela girando del jugador al enemigo, en arco. Devuelve la duración para encadenar el resto. */
export function ballThrow(scene: Phaser.Scene, from: { x: number; y: number }, to: { x: number; y: number }, depth = 10): number {
  const ms = lowFx() ? 250 : 440;
  const at = (k: number): P2 => [Phaser.Math.Linear(from.x, to.x, k), Phaser.Math.Linear(from.y, to.y, k) - Math.sin(k * Math.PI) * 62];
  animate(scene, depth, ms, (g, k) => {
    const p = new GPen(g);
    const [x, y] = at(k);
    ballShade(p, x, Phaser.Math.Linear(from.y, to.y, k) + BALL, Math.sin(k * Math.PI));
    if (!lowFx()) {
      const line = (w: number): Pt[] => [0.26, 0.18, 0.1, 0.02].map((b, i) => [...at(Math.max(0, k - b)), (w * i) / 3 + 0.2] as Pt);
      strip(p, line(9), RED[2]);
      strip(p, line(6), RED[4]);
      strip(p, line(2.6), WHITE);
    }
    pokeball(g, x, y, BALL, 0, Math.floor(k * 9) * 0.79 * Math.sign(to.x - from.x || 1));
  }, 32);
  return ms;
}

/** La bola cae al suelo y se sacude `shakes` veces, con el botón en rojo a cada sacudida. Devuelve la duración. */
export function ballShake(scene: Phaser.Scene, x: number, y: number, shakes = 3, depth = 10): number {
  const per = lowFx() ? 220 : 500;
  const ms = per * shakes;
  animate(scene, depth, ms, (g, _k, t) => {
    const p = new GPen(g);
    const f = (t % per) / per;
    const first = t < per * 0.45;
    const fall = first ? (1 - Bounce.Out(Math.min(1, t / (per * 0.42)))) * 34 : 0;
    // Dos vaivenes rodando sobre su base y quieta hasta la siguiente
    const tilt = f < 0.45 || first ? 0 : Math.sin(((f - 0.45) / 0.55) * TAU) * 0.55;
    const [bx, by] = [x + tilt * BALL, y - fall];
    ballShade(p, x, y + BALL, fall / 60);
    pokeball(g, bx, by, BALL, 0, tilt);
    if (lowFx()) return;
    if (tilt) p.ball(bx, by, BALL * 0.22, BALL * 0.22, RED[3]);
    if (f > 0.5 && f < 0.72) for (const s of [-1, 1]) strip(p, [[x + s * (BALL + 7), y - 7, 0.4], [x + s * (BALL + 12), y, 1.8], [x + s * (BALL + 7), y + 7, 0.4]], WHITE);
  }, 32);
  if (!lowFx()) scene.time.delayedCall(per * 0.16, () => dustBurst(scene, x, y + BALL, 0.55, 6, depth - 1));
  return ms;
}

/** Captura lograda: clic, tres estrellas doradas y un aro. */
export function ballSuccess(scene: Phaser.Scene, x: number, y: number, depth = 11) {
  animate(scene, depth, lowFx() ? 300 : 900, (g, k, t) => {
    const p = new GPen(g);
    ballShade(p, x, y + BALL, 0);
    const pop = k < 0.12 ? 1.14 : 1;
    pokeball(g, x, y, BALL * pop);
    if (k < 0.12) spikes(new TPen(p, x, y), BALL * 2.2, 8, 1, WHITE, 0.62);
    if (k < 0.12) pokeball(g, x, y, BALL * pop);
    if (lowFx()) return;
    for (let i = -1; i <= 1; i++) {
      const u = Math.min(1, Math.max(0, k * 2.4 - (i + 1) * 0.12));
      const r = 11 * (k > 0.7 ? 1 - (k - 0.7) / 0.3 : Math.min(1, u * 1.6));
      if (r > 1) drawMotif(p, 'estrellas', '', x + i * 27 * Cubic.Out(u), y - BALL - 34 * Cubic.Out(u) + Math.abs(i) * 11, r, 0, Math.floor(t / 90), i + 2, GOLD);
    }
  });
  if (lowFx()) return;
  pixRing(scene, x, y + 4, 62, 0xffe066, 460, depth - 1);
}

/** La bola revienta y el enemigo se escapa: mitades que saltan, luz y humo. */
export function ballEscape(scene: Phaser.Scene, x: number, y: number, depth = 11) {
  animate(scene, depth, lowFx() ? 250 : 520, (g, k) => {
    const p = new TPen(new GPen(g), x, y);
    if (!lowFx()) {
      const f = 1 - k * 1.6;
      if (f > 0) {
        spikes(p, 62 * f, 10, 2, GOLD[4], 0.45);
        spikes(p, 44 * f, 10, 2, WHITE, 0.45);
      }
      if (k > 0.15) cloud(p, Array.from({ length: 9 }, (_, i) => { const a = (i / 9) * TAU; const d = 16 + 40 * Cubic.Out(k); return { x: Math.cos(a) * d, y: Math.sin(a) * d * 0.7 - k * 14, r: 11 * (1 - k) + 1, h: 0.8 - k * 0.5 }; }), RAMPS.crema);
      shock(p, k, 58, RED);
    }
    if (k < 0.75) pokeball(g, x, y, BALL * (1 - Math.max(0, k - 0.45) * 2), Math.min(1, k * 4));
  });
}

/** Hélice de dos hebras (el ADN de la megaevolución) que sube alrededor de un cuerpo; dibuja lo de detrás o lo de delante. */
function helix(p: Pen, x: number, feetY: number, w: number, h: number, t: number, a: number, front: boolean) {
  const n = 22;
  const at = (i: number, o: number) => { const f = i / n; const b = f * 8 + t * 0.008 + o; return { x: x + Math.cos(b) * w * (1 - f * 0.25), y: feetY - f * h + Math.sin(b) * w * 0.26, z: Math.sin(b), f }; };
  for (const [o, R] of [[0, MEGA_RAMPS[0]], [Math.PI, MEGA_RAMPS[2]]] as const) {
    for (const [q, c] of [[1.6, 1], [1, 3], [0.4, 5]] as const) for (let i = 0; i < n; i++) {
      const [u, v] = [at(i, o), at(i + 1, o)];
      if (u.z + v.z > 0 !== front) continue;
      const half = (front ? 4.6 : 3) * a * q * (1 - u.f * 0.45);
      strip(p, [[u.x, u.y, half], [v.x, v.y, half]], R[front ? c : Math.max(0, c - 1)]);
    }
  }
  // Bolas en los cruces de cada hebra con el frente
  for (let i = 2; i < n; i += 4) for (const [o, R] of [[0, MEGA_RAMPS[1]], [Math.PI, MEGA_RAMPS[1]]] as const) {
    const u = at(i, o);
    if (u.z > 0 !== front) continue;
    p.ball(u.x, u.y, 5.5 * a, 5.5 * a, R[2]);
    p.ball(u.x - 1, u.y - 1.4, 3.4 * a, 3.4 * a, front ? WHITE : R[4]);
  }
}

/**
 * Megaevolución de un jefe: columna de luz a su espalda, el ADN de tres colores que lo envuelve y, al final, el
 * estallido. `color` es el del jefe. Dura ~1,5 s (lo que está quieto e invulnerable).
 */
export function megaEvolveFx(scene: Phaser.Scene, x: number, y: number, feetY: number, color: number, depth = 12): number {
  const low = lowFx();
  const ms = low ? 500 : 1500;
  pixRing(scene, x, feetY, 100, color, 520, 2.6);
  if (low) return ms;
  const life = (k: number) => (k < 0.8 ? 1 : 1 - (k - 0.8) / 0.2);
  const body = (g: G, k: number, t: number, front: boolean) => helix(new GPen(g), x, feetY + 6, 66 - 14 * k, 200 * Cubic.Out(Math.min(1, k * 2)), t, life(k), front);
  animate(scene, 2.6, ms, (g, k, t) => {
    beacon(g, x, feetY + 4, 260 * Cubic.Out(Math.min(1, k * 2.2)), 74 + 40 * k, color, t, life(k));
    body(g, k, t, false);
  });
  animate(scene, depth, ms, (g, k, t) => {
    body(g, k, t, true);
    if (k > 0.5) glint(new GPen(g), x, y, 90 * Math.sin(((k - 0.5) / 0.5) * Math.PI), WHITE, 0, 0.1);
  });
  scene.time.delayedCall(ms * 0.8, () => {
    pixBlast(scene, x, y + 10, 118, color, depth);
    pixRing(scene, x, feetY, 210, color, 620, 7);
    starBurst(scene, x, y, 0xffffff, 10, 1.8, depth + 1);
  });
  return ms;
}

/**
 * Aura de un jefe en mega: aro de tres colores que gira a sus pies y gemas mega que suben en espiral por detrás.
 * Devuelve una función para quitarla; `feet` da la y de los pies en cada fotograma.
 */
export function megaAura(scene: Phaser.Scene, boss: Phaser.GameObjects.Sprite, color: number, feet: () => number, depth = 3): () => void {
  if (lowFx()) return () => {};
  const g = stageGraphics(scene, depth);
  const R = rampFor(color);
  const ev = scene.time.addEvent({
    delay: 64,
    loop: true,
    callback: () => {
      if (!boss.active) return;
      const t = scene.time.now;
      const p = new GPen(g.clear());
      const rx = (boss.displayWidth || 80) * 0.56;
      const h = (boss.displayHeight || 80) * 1.05;
      const [x, y] = [boss.x, feet()];
      p.ball(x, y, rx * 1.1, rx * 0.42, R[4], 0.32);
      megaHoop(g, x, y, rx, t);
      megaGems(g, x, y, rx, h, 12, t);
      embers(new TPen(p, x, y - h * 0.3), (t % 900) / 900, rx * 1.2, R, Math.floor(t / 900), 6, -0.8);
    },
  });
  return () => {
    ev.remove();
    g.destroy();
  };
}

/** Tinte de noche/día sobre toda la pantalla (fijo a la cámara). `night` 0-1: 0 = día, 1 = noche cerrada. Con pocos efectos, solo tinte plano. */
export function dayNightLayer(scene: Phaser.Scene, depth = 40) {
  const g = scene.add.graphics().setDepth(depth).setScrollFactor(0);
  let level = 0;
  let target = 0;
  // Estrellas en posiciones relativas (0-1) a lo que ve la cámara
  const stars = Array.from({ length: 26 }, (_, i) => ({ x: ((i * 211) % 960) / 960, y: (((i * 97) % 512) / 512) * 0.8, p: i * 0.7 }));
  const draw = () => {
    g.clear();
    if (level <= 0.01) return;
    // Fijo a la cámara pero con zoom: se pinta justo lo que ve el visor (camView.ts), con margen para el temblor;
    // antes iba de 0 a scale.width y, con el zoom 1,5 y el visor desplazado, las bandas salían corridas
    const v = fixedViewRect(scene.cameras.main, 48);
    // tinte azul-violeta en bandas gruesas (como un degradado a saltos)
    const bands = 6;
    for (let b = 0; b < bands; b++) {
      g.fillStyle(0x0d1b4a, level * (0.1 + b * 0.04)).fillRect(v.x, v.y + (v.h / bands) * b, v.w, v.h / bands + 1);
    }
    if (!lowFx() && level > 0.5) {
      const t = scene.time.now;
      for (const s of stars) if (Math.sin(t * 0.004 + s.p) > -0.3) g.fillStyle(WHITE, 0.7 * level).fillRect(Math.round((v.x + s.x * v.w) / 2) * 2, Math.round((v.y + s.y * v.h) / 2) * 2, 4, 4);
    }
  };
  const ev = scene.time.addEvent({
    delay: 80,
    loop: true,
    callback: () => {
      level += Math.sign(target - level) * Math.min(0.06, Math.abs(target - level));
      draw();
    },
  });
  // Mientras la cámara hace zoom (intro del jefe) el visor cambia cada fotograma: repintar solo cada 80 ms dejaba
  // una franja sin tinte en un borde, como un filtro a medias. Con noche (o en transición) se repinta cada fotograma.
  const onFrame = () => {
    if (!g.active) return void scene.events.off('postupdate', onFrame);
    if (level > 0.01) draw();
  };
  scene.events.on('postupdate', onFrame);
  scene.events.once('shutdown', () => scene.events.off('postupdate', onFrame));
  return {
    /** Cambia a noche (true) o día (false); la transición es suave. */
    setNight(night: boolean) {
      target = night ? 1 : 0;
    },
    destroy() {
      ev.remove();
      scene.events.off('postupdate', onFrame);
      g.destroy();
    },
  };
}
