// Arte de los ataques extra de jefe (bossExtra/bossRing en GameScene): espiral, onda expansiva, anillo, láser giratorio,
// zona de peligro y patrones de balas. Solo dibujo: daño, tiempos e hitbox siguen en GameScene/bossPatterns.ts.
// Los avisos salen de warnArt.ts; la materia de cada tipo, de motifArt.ts.
import Phaser from 'phaser';
import { arc, cloud, GPen, type Pen, type Pt, rnd, slim, strip, TAU, TPen } from './cel';
import { drawMotif } from './motifArt';
import { rampFor, type Ramp, TYPE_RAMP } from './pixelPalette';
import { animate, drawPixBeam, drawPixOrb, pixBlast, pixDebris, pixMuzzle, pixRing, pixSpokes } from './pixelFx';
import { stageGraphics } from './pixelStage';
import { chevron, DANGER, exclaim, march, SAFE, zone } from './warnArt';
import type { Look } from '../../data/moveSignatures';

type G = Phaser.GameObjects.Graphics;
type Pos = () => { x: number; y: number };
const WHITE = 0xffffff;
const { Cubic } = Phaser.Math.Easing;
/** Rampa del ataque: la de su tipo si se sabe; si no, la que pega con su color. */
const rampOf = (type: string | undefined, color: number): Ramp => (type && TYPE_RAMP[type]) || rampFor(color);

/** Trozo pequeño con que cada tipo salpica sus ondas y remolinos. */
const BIT: Readonly<Record<string, Look | undefined>> = { water: 'burbujas', ice: 'copos', grass: 'hojas', rock: 'rocas', ground: 'terrones', poison: 'burbujas', ghost: 'espectros', psychic: 'anillo' };

// ---------------- Espiral ----------------

/**
 * Aviso de la espiral: glifo de `arms` brazos curvos alrededor del jefe que gira y se va encendiendo desde el centro
 * hacia fuera, marcando por dónde saldrán los brazos de proyectiles. `curl` = rad/px que se tuerce cada brazo
 * (sale de spiralSpec: turn / distancia recorrida entre disparo y disparo). `base` = ángulo del primer brazo.
 */
export function spiralWarn(sc: Phaser.Scene, at: Pos, arms: number, base: number, curl: number, color: number, ms: number, depth = 2.6) {
  const R = rampFor(color);
  const S = 120;
  animate(sc, depth, ms, (g, k, t) => {
    const { x, y } = at();
    const p = new GPen(g);
    p.ball(x, y, S + 8, S + 8, R[2], 0.2);
    for (let i = 0; i < 12; i++) { const a = -t * 0.0016 + (i / 12) * TAU; arc(p, x, y, S + 8, S + 8, 1.8, k > 0.7 && Math.floor(t / 80) % 2 ? WHITE : R[3], a, a + 0.34); }
    const spin = (1 - Cubic.Out(k)) * Math.PI * 1.2;
    const lit = S * Math.min(1, k * 1.25);
    for (let arm = 0; arm < arms; arm++) {
      const a0 = base + (arm / arms) * TAU + spin;
      const line = (to: number, w: number): Pt[] => Array.from({ length: 13 }, (_, i) => { const r = 16 + ((to - 16) * i) / 12; const a = a0 - r * curl; return [x + Math.cos(a) * r, y + Math.sin(a) * r, w * (0.45 + (0.55 * i) / 12)]; });
      strip(p, line(S, 5), R[1]);
      strip(p, line(S, 2.6), R[2]);
      if (lit > 22) {
        strip(p, line(lit, 4), R[3]);
        strip(p, line(lit, 2), R[5]);
        const a = a0 - lit * curl;
        p.ball(x + Math.cos(a) * lit, y + Math.sin(a) * lit, 5.5, 5.5, WHITE);
      }
      if (k > 0.8) { const a = a0 - S * curl; chevron(p, x + Math.cos(a) * (S + 14), y + Math.sin(a) * (S + 14), a - curl * S * 0.5, 9, R, WHITE); }
    }
  });
}

/** El jefe carga un remolino de energía de su tipo: su materia cae en espiral hacia él y un núcleo crece. */
export function vortexCharge(sc: Phaser.Scene, at: Pos, type: string, color: number, ms: number, depth = 6) {
  const R = rampOf(type, color);
  const n = 11;
  animate(sc, depth, ms, (g, k, t) => {
    const { x, y } = at();
    const p = new GPen(g);
    for (let i = 0; i < n; i++) {
      const ph = ((t / ms) * 1.6 + i / n) % 1;
      const pos = (q: number): readonly [number, number] => { const r = 92 * (1 - q) + 10; const a = (i / n) * TAU + q * Math.PI * 2.4 + t * 0.003; return [x + Math.cos(a) * r, y + Math.sin(a) * r * 0.8]; };
      const tail: Pt[] = [0, 0.05, 0.1, 0.15].map((d, j) => [...pos(Math.max(0, ph - d)), 3 * (1 - j / 3.4)] as Pt);
      strip(p, slim(tail, 1.6), R[1]);
      strip(p, tail, R[3]);
      const [px, py] = pos(ph);
      drawMotif(p, BIT[type], type, px, py, 5 + 3 * ph, (i / n) * TAU + ph * 7, i + Math.floor(t / 80), i, R);
    }
    drawPixOrb(g, x, y, 8 + 13 * k, color, t);
  });
}

/**
 * Estelas curvas de un grupo de proyectiles (un solo dibujo): cada disparo deja una cola que dura `life` ms, así los
 * brazos de la espiral (o el anillo) se ven como arcos. Llama a `add(shot)` por disparo y a `done()` al acabar; se
 * destruye sola cuando no quedan colas.
 */
export function shotTrails(sc: Phaser.Scene, type: string, color: number, life = 560, depth = 3.7) {
  const R = rampOf(type, color);
  const shots: { s: Phaser.GameObjects.Sprite; pts: { x: number; y: number; t: number }[] }[] = [];
  const g = stageGraphics(sc, depth);
  let finished = false;
  const tick = () => {
    const now = sc.time.now;
    const p = new GPen(g.clear());
    const lines: Pt[][] = [];
    for (let i = shots.length - 1; i >= 0; i--) {
      const sh = shots[i];
      if (sh.s.active) sh.pts.push({ x: sh.s.x, y: sh.s.y, t: now });
      while (sh.pts.length && now - sh.pts[0].t > life) sh.pts.shift();
      if (!sh.s.active && !sh.pts.length) shots.splice(i, 1);
      else if (sh.pts.length > 1) lines.push([...sh.pts].reverse().map((q) => [q.x, q.y, 6.5 * (1 - (now - q.t) / life) + 0.3] as Pt));
    }
    // Todas las sombras primero: los arcos que se cruzan se funden en uno
    for (const [w, c, reach] of [[1.25, R[1], 1], [0.85, R[2], 0.85], [0.52, R[3], 0.62], [0.26, R[5], 0.38]] as const) for (const l of lines) strip(p, slim(l.slice(0, Math.max(2, Math.ceil(l.length * reach))), w), c);
    if (finished && !shots.length) {
      ev.remove();
      g.destroy();
    }
  };
  const ev = sc.time.addEvent({ delay: 32, loop: true, callback: tick });
  return {
    add(s: Phaser.GameObjects.Sprite) {
      // Ya lleva esta cola: sin la suya de proyectil suelto
      s.setData('tailed', true);
      shots.push({ s, pts: [] });
    },
    done() {
      finished = true;
    },
  };
}

/** Fogonazo de salida de un brazo. */
export function armMuzzle(sc: Phaser.Scene, x: number, y: number, ang: number, _type: string, color: number, depth = 6) {
  pixMuzzle(sc, x, y, ang, color, 0.7, depth);
}

/** Pequeño estallido al terminar la espiral (destello, rayos por cada brazo y trozos del tipo). */
export function spiralEndBurst(sc: Phaser.Scene, x: number, y: number, arms: number, off: number, _type: string, color: number) {
  pixSpokes(sc, x, y, 24, 96, arms * 2, color, 320, 8, off);
  pixRing(sc, x, y, 80, color, 380, 7, 0.75);
  pixDebris(sc, x, y, color, 8, 0.7, 9);
}

// ---------------- Onda expansiva ----------------

/** Poste luminoso que marca un borde del hueco, de radio `r0` a `r1` por el ángulo `a`. */
const post = (p: Pen, x: number, y: number, a: number, r0: number, r1: number, t: number) => {
  const [c, s] = [Math.cos(a), Math.sin(a)];
  const l: Pt[] = [[x + c * r0, y + s * r0, 3.6], [x + c * r1, y + s * r1, 3.6]];
  strip(p, slim(l, 1.7), SAFE[0]);
  strip(p, l, Math.floor(t / 90) % 2 ? WHITE : SAFE[4]);
};

/** Aviso de la onda: aro de peligro que late con el hueco en verde, postes en sus bordes y flechas de salida. */
export function shockWarn(sc: Phaser.Scene, at: Pos, gapAt: number, gap: number, color: number, ms: number, depth = 2.6) {
  const R = rampFor(color);
  animate(sc, depth, ms, (g, k, t) => {
    const { x, y } = at();
    const p = new GPen(g);
    const from = gapAt + gap / 2;
    const to = from + TAU - gap;
    const beat = 78 + 5 * Math.sin(t * 0.016);
    arc(p, x, y, beat, beat, 15, DANGER[1], from, to);
    arc(p, x, y, beat, beat, 10 * k + 1, DANGER[2], from, to);
    for (let i = 0; i < 16; i++) { const a = from + ((i + (t * 0.002) % 1) / 16) * (to - from); arc(p, x, y, beat, beat, 3, Math.floor(t / 80) % 2 && k > 0.66 ? WHITE : R[4], a, Math.min(to, a + 0.2)); }
    for (const e of [gapAt - gap / 2, gapAt + gap / 2]) post(p, x, y, e, 54, 104, t);
    for (let c = 0; c < 3; c++) { const r = 100 + ((c * 26 + t * 0.12) % 78); chevron(p, x + Math.cos(gapAt) * r, y + Math.sin(gapAt) * r, gapAt, 12, SAFE, WHITE); }
  });
}

/**
 * Una onda (en un Graphics que se limpia fuera): frente macizo del tipo con su materia montada encima y los bordes del
 * hueco marcados en verde. El frente va en el radio real de daño.
 */
export function drawShockRing(g: G, cx: number, cy: number, r: number, gapAt: number, gap: number, type: string, color: number, t: number) {
  const R = rampOf(type, color);
  const p = new GPen(g);
  const f = Math.floor(t / 50);
  const from = gapAt + gap / 2;
  const span = TAU - gap;
  arc(p, cx, cy, r - 11, r - 11, 13, R[1], from, from + span);
  arc(p, cx, cy, r - 7, r - 7, 10, R[2], from, from + span);
  arc(p, cx, cy, r - 1, r - 1, 6.5, R[3], from, from + span);
  // Cresta: bolas de energía pegadas, que bullen
  const n = Math.max(8, Math.round((span * r) / 15));
  cloud(p, Array.from({ length: n + 1 }, (_, i) => { const a = from + (i / n) * span; const d = r + 1 + Math.sin(i * 2.1 + t * 0.012) * 2.5; return { x: cx + Math.cos(a) * d, y: cy + Math.sin(a) * d, r: 6.5 + rnd(i * 3 + f) * 3.5, h: 0.95 }; }), R, -0.3, -0.5);
  const m = Math.max(4, Math.round((span * r) / 74));
  for (let i = 0; i <= m; i++) {
    const a = from + ((i + 0.5) / (m + 1)) * span;
    drawMotif(p, BIT[type], type, cx + Math.cos(a) * (r + 4), cy + Math.sin(a) * (r + 4), 10, a, f + i, i, R);
  }
  for (const e of [from, from + span]) post(p, cx, cy, e, r - 22, r + 18, t);
}

/** Golpe al soltar cada onda: anillo y trozos. */
export function shockLaunch(sc: Phaser.Scene, x: number, y: number, _type: string, color: number) {
  pixRing(sc, x, y, 70, color, 300, 7, 0.8);
  pixDebris(sc, x, y, color, 6, 0.6, 9);
}

// ---------------- Anillo de bolas ----------------

/** Aviso del anillo: N orbes alrededor del jefe que se encienden uno a uno y se cierran hacia él. */
export function ringWarn(sc: Phaser.Scene, at: Pos, n: number, off: number, color: number, ms: number, depth = 4) {
  const R = rampFor(color);
  animate(sc, depth, ms, (g, k, t) => {
    const { x, y } = at();
    const p = new GPen(g);
    const r = 120 - 60 * Cubic.In(k);
    arc(p, x, y, r, r, 1.5, R[2]);
    for (let i = 0; i < n; i++) {
      const a = off + (i / n) * TAU;
      const [px, py] = [x + Math.cos(a) * r, y + Math.sin(a) * r];
      if (i / n <= k * 1.3) {
        chevron(p, x + Math.cos(a) * (r + 17), y + Math.sin(a) * (r + 17), a, 6.5, R, WHITE);
        p.ball(px, py, 8.5, 8.5, R[2]);
        p.ball(px, py, 6.5, 6.5, R[4]);
        p.ball(px, py, 3.6, 3.6, Math.floor(t / 80 + i) % 2 ? WHITE : R[5]);
      } else p.ball(px, py, 5, 5, R[1]);
    }
  });
}

// ---------------- Láser giratorio ----------------

/** Aviso del láser: líneas a trazos que avanzan por donde saldrán los rayos y el núcleo que se carga. */
export function laserWarn(sc: Phaser.Scene, at: Pos, angles: number[], len: number | ((a: number) => number), color: number, ms: number, depth = 4) {
  const R = rampFor(color);
  animate(sc, depth, ms, (g, k, t) => {
    const { x, y } = at();
    const p = new GPen(g);
    for (const a of angles) {
      const [c, s] = [Math.cos(a), Math.sin(a)];
      const max = typeof len === 'function' ? len(a) : len;
      march(p, x + c * 30, y + s * 30, x + c * max, y + s * max, 1.6 + k * 1.6, k > 0.66 && Math.floor(t / 70) % 2 ? WHITE : R[4], t * 3, 20, 12, R[0]);
    }
    drawPixOrb(g, x, y, 10 + 10 * k, color, t);
  });
}

/** Un fotograma del láser (Graphics limpia): el rayo de su tipo. */
export function drawBossLaser(g: G, x: number, y: number, a: number, len: number, color: number, t: number) {
  drawPixBeam(g, x, y, x + Math.cos(a) * len, y + Math.sin(a) * len, 22, color, t);
}

// ---------------- Zona de peligro ----------------

/** Marca circular (redonda, como su hitbox) que se llena hasta el borde y parpadea al final. Se destruye sola. */
export function hazardWarn(sc: Phaser.Scene, x: number, y: number, R0: number, _color: number, ms: number, depth = 2.6) {
  animate(sc, depth, ms, (g, k, t) => {
    const p = new GPen(g);
    zone(p, x, y, R0, k, t);
    exclaim(p, x, y, Math.min(22, R0 * 0.3), t);
  });
}

/** Estallido de la zona: explosión del tipo con su anillo. */
export function hazardBlast(sc: Phaser.Scene, x: number, y: number, R0: number, color: number, depth = 12) {
  pixBlast(sc, x, y, R0 * 0.95, color, depth);
  pixRing(sc, x, y, R0 * 1.1, color, 360, depth - 0.5, 1);
}

// ---------------- Patrones de balas (estrella de 8, cruz, abanico, barrido) ----------------

/**
 * Aviso de un patrón: flechas que salen del jefe por cada dirección y avanzan, con el núcleo cargándose. `sweep` dibuja
 * además el arco que va a barrer.
 */
export function patternWarn(sc: Phaser.Scene, at: Pos, angles: number[], color: number, ms: number, sweep = false, depth = 4) {
  const R = rampFor(color);
  animate(sc, depth, ms, (g, k, t) => {
    const { x, y } = at();
    const p = new GPen(g);
    const on = k > 0.6 && Math.floor(t / 70) % 2 === 0;
    for (const a of angles) {
      const [c, s] = [Math.cos(a), Math.sin(a)];
      const len = 60 + 140 * Cubic.Out(k);
      march(p, x + c * 34, y + s * 34, x + c * (len - 12), y + s * (len - 12), 1.8, on ? WHITE : R[4], t * 3, 14, 9, R[0]);
      chevron(p, x + c * len, y + s * len, a, 13, R, on ? WHITE : R[5]);
    }
    if (sweep && angles.length > 1) {
      const [a, b] = [Math.min(...angles), Math.max(...angles)];
      arc(p, x, y, 92, 92, 2.4, R[1], a, b);
      const c = a + (b - a) * (0.5 - 0.5 * Math.cos(t * 0.008));
      arc(p, x, y, 92, 92, 4.4, R[4], Math.max(a, c - 0.2), Math.min(b, c + 0.2), true);
    }
    drawPixOrb(g, x, y, 12 + 14 * k, color, t);
  });
}

/** Destello de salida de cada ola: puntas de luz en las direcciones disparadas. */
export function patternMuzzle(sc: Phaser.Scene, x: number, y: number, angles: number[], color: number) {
  const R = rampFor(color);
  animate(sc, 6, 220, (g, k) => {
    for (const a of angles) {
      const p = new TPen(new GPen(g), x, y, a);
      const [d0, d1] = [22 + 34 * k, 22 + 34 * k + 44 * (1 - k)];
      for (const [w, c] of [[7, R[2]], [4.6, R[4]], [2.2, WHITE]] as const) strip(p, [[d0, 0, w * (1 - k)], [d1, 0, 0.2]], c);
    }
  });
}
