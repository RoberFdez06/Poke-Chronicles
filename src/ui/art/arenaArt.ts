// El derrumbe de la sala del jefe en la fase 2: grietas, losas que se hunden, la gran sima, las bandas de cine y el
// aterrizaje (la arena a la que se cae está en bossArena.ts). Solo dibujo; con pocos efectos no hay animación suelta.
import { fixedViewRect } from '../camView';
import Phaser from 'phaser';
import { lowFx } from '../theme';
import { mixColor } from './pixelFx';

const OUT = 0x18202c;
const P = 5; // píxel de las casillas (40 px = 8×8 píxeles)

const px = (g: Phaser.GameObjects.Graphics, x: number, y: number, c: number, a = 1, w = P, h = P) => g.fillStyle(c, a).fillRect(x, y, w, h);

/**
 * Derrumbe épico de la fase 2: grietas que se abren en rayos desde el jefe (con borde de luz), losas que se hunden y
 * caen girando, polvo, escombros que llueven y un oscurecimiento de los bordes que se cierra. Dura `ms` y devuelve los
 * objetos creados para que la escena los limpie al cambiar de arena.
 */
export function arenaQuake(scene: Phaser.Scene, x0: number, y0: number, w: number, h: number, cx: number, cy: number, ms: number, glow = 0xff9a4a, tile = 40): Phaser.GameObjects.GameObject[] {
  const out: Phaser.GameObjects.GameObject[] = [];
  let s = (Math.round(cx * 31 + cy) ^ 0x9e3779b9) >>> 0;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  // 1) grietas radiales que crecen
  const rays = 9;
  const paths: [number, number][][] = [];
  for (let r = 0; r < rays; r++) {
    let a = (r / rays) * Math.PI * 2 + rnd() * 0.5;
    let x = cx;
    let y = cy;
    const pts: [number, number][] = [[x, y]];
    for (let k = 0; k < 26; k++) {
      a += (rnd() - 0.5) * 0.7;
      x += Math.cos(a) * 18;
      y += Math.sin(a) * 18 * 0.8;
      pts.push([x, y]);
    }
    paths.push(pts);
  }
  const cracks = scene.add.graphics().setDepth(0.7);
  out.push(cracks);
  const t0 = scene.time.now;
  const ev = scene.time.addEvent({
    delay: lowFx() ? 120 : 50,
    loop: true,
    callback: () => {
      if (!cracks.active) return ev.remove();
      const k = Math.min(1, (scene.time.now - t0) / (ms * 0.8));
      cracks.clear();
      for (const pts of paths) {
        const n = pts.length * Phaser.Math.Easing.Cubic.Out(k);
        let drawn = 0;
        for (let i = 1; i < pts.length && i <= Math.ceil(n); i++) {
          const [ax, ay] = pts[i - 1];
          const [bx, by] = pts[i];
          const frac = i <= n ? 1 : n - (i - 1);
          const steps = Math.max(1, Math.floor((Math.hypot(bx - ax, by - ay) * frac) / P));
          for (let j = 0; j < steps; j++) {
            const tt = (j / steps) * frac;
            const qx = Math.round((ax + (bx - ax) * tt) / P) * P;
            const qy = Math.round((ay + (by - ay) * tt) / P) * P;
            if (qx < x0 || qx > x0 + w || qy < y0 || qy > y0 + h) continue;
            const wdt = Math.max(P, (1 - i / pts.length) * P * 2.4);
            px(cracks, qx - wdt / 2 - 2, qy - 2, OUT, 1, wdt + 4, P + 4);
            px(cracks, qx - wdt / 2, qy, (drawn++ % 5 === 0) ? 0xffe9a0 : glow, 0.6 + 0.4 * Math.sin(scene.time.now / 90 + drawn), wdt, P);
          }
        }
      }
    },
  });
  cracks.once(Phaser.GameObjects.Events.DESTROY, () => ev.remove());
  // 2) losas que se hunden: se oscurecen, tiemblan y caen girando
  const chunks = lowFx() ? 6 : 26;
  for (let i = 0; i < chunks; i++) {
    const tx = x0 + Math.floor(rnd() * (w / tile)) * tile;
    const ty = y0 + Math.floor(rnd() * (h / tile)) * tile;
    const delay = ms * (0.25 + rnd() * 0.55);
    const g = scene.add.graphics().setDepth(0.75);
    g.fillStyle(0x120c08, 0.95).fillRect(-tile / 2, -tile / 2, tile, tile);
    g.lineStyle(3, glow, 0.9).strokeRect(-tile / 2 + 2, -tile / 2 + 2, tile - 4, tile - 4);
    for (let k = 0; k < 5; k++) px(g, -tile / 2 + 6 + ((k * 13) % (tile - 14)), -tile / 2 + 6 + ((k * 17) % (tile - 14)), 0x3a2418, 1);
    g.setPosition(tx + tile / 2, ty + tile / 2).setAlpha(0);
    out.push(g);
    scene.tweens.add({ targets: g, alpha: 1, duration: 120, delay });
    scene.tweens.add({ targets: g, y: g.y + 90 + rnd() * 60, angle: (rnd() - 0.5) * 70, scale: 0.55, alpha: 0, duration: 520, delay: delay + 260, ease: 'Quad.easeIn' });
  }
  if (lowFx()) return out;
  // 3) polvo y escombros que llueven por toda la sala
  const dust = scene.add.graphics().setDepth(4);
  out.push(dust);
  const dev = scene.time.addEvent({
    delay: 60,
    loop: true,
    callback: () => {
      if (!dust.active) return dev.remove();
      const t = scene.time.now - t0;
      const k = Math.min(1, t / ms);
      dust.clear();
      for (let i = 0; i < 46; i++) {
        const ph = ((t / 700 + i * 0.137) % 1);
        const dx = x0 + ((i * 97) % w);
        const dy = y0 - 30 + ph * (h + 40);
        px(dust, dx, dy, i % 3 ? 0x6b5a48 : 0x9a8a74, (0.5 + k * 0.5) * (1 - ph * 0.4), i % 4 === 0 ? P * 1.5 : P);
      }
      for (let i = 0; i < 9; i++) {
        const ph = ((t / 1100 + i / 9) % 1);
        const bx = x0 + ((i * 211) % w);
        const by = y0 + h - ph * (h * 0.5);
        px(dust, bx, by, 0xb8a98f, k * 0.5 * (1 - ph), P * (2 + ph * 4));
      }
    },
  });
  dust.once(Phaser.GameObjects.Events.DESTROY, () => dev.remove());
  // 4) viñeta que se cierra: bordes oscuros que avanzan hacia el centro
  const vig = scene.add.graphics().setDepth(4.5).setAlpha(0);
  for (let b = 0; b < 6; b++) {
    vig.fillStyle(0x000000, 0.1).fillRect(x0, y0, w, (b + 1) * 12).fillRect(x0, y0 + h - (b + 1) * 12, w, (b + 1) * 12).fillRect(x0, y0, (b + 1) * 16, h).fillRect(x0 + w - (b + 1) * 16, y0, (b + 1) * 16, h);
  }
  out.push(vig);
  scene.tweens.add({ targets: vig, alpha: 1, duration: ms });
  return out;
}

/** Aterrizaje en la arena nueva: golpe de polvo desde el punto de caída, anillos de choque, grietas cortas y destello. */
export function arenaLanding(scene: Phaser.Scene, x: number, y: number, color: number, depth = 12) {
  const g = scene.add.graphics().setDepth(depth);
  const t0 = scene.time.now;
  const ev = scene.time.addEvent({
    delay: lowFx() ? 100 : 40,
    loop: true,
    callback: () => {
      const k = Math.min(1, (scene.time.now - t0) / 900);
      g.clear();
      const r = Phaser.Math.Easing.Cubic.Out(k) * 210;
      for (let i = 0; i < 36; i++) {
        const a = (i / 36) * Math.PI * 2;
        px(g, x + Math.cos(a) * r, y + Math.sin(a) * r * 0.55, i % 2 ? 0xffffff : color, 1 - k, P * (1.5 + (1 - k) * 1.5));
      }
      if (!lowFx()) {
        for (let i = 0; i < 14; i++) {
          const a = (i / 14) * Math.PI * 2 + 0.2;
          const d = r * (0.4 + (i % 3) * 0.2);
          px(g, x + Math.cos(a) * d, y + Math.sin(a) * d * 0.55 - k * 26, 0x9a8a74, (1 - k) * 0.8, P * (2 + k * 3));
        }
        px(g, x, y, 0xffffff, Math.max(0, 0.9 - k * 3), P * 22 * (1 - k));
      }
      if (k >= 1) {
        ev.remove();
        g.destroy();
      }
    },
  });
}

/**
 * La gran grieta: una fisura que cruza la sala en diagonal por el jefe y se ensancha hasta ser un abismo con brillo por
 * dentro, labios de roca que se desprenden y brasas que suben. Dura `ms`; devuelve el Graphics (límpialo con el resto).
 */
export function arenaChasm(scene: Phaser.Scene, x0: number, y0: number, w: number, h: number, cx: number, cy: number, ms: number, glow = 0xff9a4a): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics().setDepth(0.72);
  const ang = -0.38;
  const dx = Math.cos(ang);
  const dy = Math.sin(ang);
  const len = Math.hypot(w, h);
  const t0 = scene.time.now;
  const low = lowFx();
  const paint = () => {
    if (!g.active) return;
    const k = Math.min(1, (scene.time.now - t0) / (ms * 0.7));
    const grow = Phaser.Math.Easing.Cubic.Out(k);
    g.clear();
    for (let d = -len / 2; d <= len / 2; d += P) {
      const u = d / (len / 2);
      if (Math.abs(u) > grow) continue;
      const taper = 1 - Math.abs(u) * 0.8;
      const wob = Math.sin(d * 0.09) * 6 + Math.sin(d * 0.31) * 3;
      const half = Math.max(P, taper * 26 * grow);
      const px0 = cx + dx * d - dy * wob;
      const py0 = cy + dy * d + dx * wob;
      if (px0 < x0 || px0 > x0 + w || py0 < y0 || py0 > y0 + h) continue;
      const nx = -dy;
      const ny = dx;
      for (let s = -half; s <= half; s += P) {
        const edge = Math.abs(s) >= half - P;
        const qx = Math.round((px0 + nx * s) / P) * P;
        const qy = Math.round((py0 + ny * s) / P) * P;
        const depthGlow = 1 - Math.abs(s) / half;
        px(g, qx, qy, edge ? OUT : mixColor(0x050203, glow, Math.max(0, depthGlow - 0.35) * (0.7 + 0.3 * Math.sin(scene.time.now / 130 + d * 0.05))), 1);
      }
      // labio de roca claro a un lado
      px(g, Math.round((px0 + nx * (half + P)) / P) * P, Math.round((py0 + ny * (half + P)) / P) * P, 0xb8a98f, 0.9);
    }
    if (!low) {
      for (let i = 0; i < 16; i++) {
        const ph = ((scene.time.now / 1300 + i / 16) % 1);
        const d = ((i * 97) % len) - len / 2;
        if (Math.abs(d / (len / 2)) > grow) continue;
        px(g, cx + dx * d + Math.sin(i * 5 + ph * 6) * 10, cy + dy * d - ph * 90, ph < 0.5 ? 0xffd54f : 0xff7043, (1 - ph) * k, P / 2 + 1, P / 2 + 1);
      }
    }
  };
  paint();
  const ev = scene.time.addEvent({ delay: low ? 150 : 50, loop: true, callback: paint });
  g.once(Phaser.GameObjects.Events.DESTROY, () => ev.remove());
  return g;
}

/** Bandas de cine arriba y abajo (fijas a la cámara) que entran en `inMs`, esperan y salen. Se destruyen solas. */
export function arenaLetterbox(scene: Phaser.Scene, _viewW: number, _viewH: number, inMs: number, holdMs: number, outMs: number, depth = 70) {
  // Con zoom, lo fijo a la cámara se escala alrededor del centro del visor: se mide lo que ve de verdad (camView.ts)
  const v = fixedViewRect(scene.cameras.main, 24);
  const bar = Math.round(v.h * 0.1);
  const cx = v.x + v.w / 2;
  const top = scene.add.rectangle(cx, v.y - bar / 2, v.w, bar, 0x000000, 1).setScrollFactor(0).setDepth(depth);
  const bot = scene.add.rectangle(cx, v.y + v.h + bar / 2, v.w, bar, 0x000000, 1).setScrollFactor(0).setDepth(depth);
  scene.tweens.add({ targets: top, y: v.y + bar / 2, duration: inMs, ease: 'Cubic.easeOut' });
  scene.tweens.add({ targets: bot, y: v.y + v.h - bar / 2, duration: inMs, ease: 'Cubic.easeOut' });
  scene.time.delayedCall(inMs + holdMs, () => {
    scene.tweens.add({ targets: top, y: v.y - bar / 2, duration: outMs, ease: 'Cubic.easeIn', onComplete: () => top.destroy() });
    scene.tweens.add({ targets: bot, y: v.y + v.h + bar / 2, duration: outMs, ease: 'Cubic.easeIn', onComplete: () => bot.destroy() });
  });
}

export type FallStyle = 'tiempo' | 'fuego' | 'mar' | 'espacio' | 'sombra' | 'hielo' | 'rayo' | 'roca';
/** Estilo del derrumbe según la especie del jefe (dex); los demás usan el del tipo y, si no, roca. */
const FALL_BY_SPECIES: Readonly<Record<number, FallStyle>> = {
  483: 'tiempo', 484: 'espacio', 487: 'sombra', 146: 'fuego', 250: 'fuego', 383: 'fuego', 382: 'mar', 249: 'mar', 144: 'hielo', 145: 'rayo', 243: 'rayo', 150: 'espacio', 384: 'rayo',
};
const FALL_BY_TYPE: Readonly<Record<string, FallStyle>> = { fire: 'fuego', water: 'mar', ice: 'hielo', electric: 'rayo', ghost: 'sombra', dark: 'sombra', psychic: 'espacio', dragon: 'espacio', steel: 'tiempo' };
export function fallStyleOf(speciesId: number | undefined, types: readonly string[]): FallStyle {
  return (speciesId !== undefined ? FALL_BY_SPECIES[speciesId] : undefined) ?? types.map((t) => FALL_BY_TYPE[t]).find((s) => s !== undefined) ?? 'roca';
}
export const FALL_STYLE_GLOW: Readonly<Record<FallStyle, number>> = { tiempo: 0x7fd4ff, fuego: 0xff8a30, mar: 0x4aa8ff, espacio: 0xd070ff, sombra: 0x8a4aff, hielo: 0xbfe6ff, rayo: 0xffe94a, roca: 0xff9a4a };

/**
 * Efecto propio del jefe durante el derrumbe: reloj con agujas y engranajes (tiempo), columnas de fuego, marea que sube con
 * olas, grieta del espacio con estrellas y anillos, bruma de sombras, ventisca o rayos. Dura `ms`; lo anima solo.
 */
export function arenaFallFx(scene: Phaser.Scene, style: FallStyle, x0: number, y0: number, w: number, h: number, cx: number, cy: number, ms: number): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics().setDepth(0.8);
  const t0 = scene.time.now;
  const col = FALL_STYLE_GLOW[style];
  const paint = () => {
    if (!g.active) return;
    const t = scene.time.now - t0;
    const k = Math.min(1, t / ms);
    g.clear();
    const inside = (x: number, y: number) => x >= x0 && x <= x0 + w && y >= y0 && y <= y0 + h;
    const dot = (x: number, y: number, c: number, a: number, s = P) => { if (inside(x, y)) px(g, Math.round(x / P) * P, Math.round(y / P) * P, c, a, s, s); };
    if (style === 'tiempo') {
      const R = 40 + k * 120;
      for (let i = 0; i < 48; i++) { const a = (i / 48) * 6.283; dot(cx + Math.cos(a) * R, cy + Math.sin(a) * R * 0.8, i % 4 === 0 ? 0xffffff : col, 0.8 * (1 - k * 0.4), i % 4 === 0 ? P + 2 : P); }
      const spin = t / 180;
      for (const [len, sp, c] of [[R * 0.9, 1, 0xffffff], [R * 0.6, 0.083, col]] as const)
        for (let d = 0; d < len; d += P) dot(cx + Math.cos(spin * sp) * d, cy + Math.sin(spin * sp) * d * 0.8, c, 0.9);
      for (let n = 0; n < 3; n++) { const a0 = t / 400 * (n % 2 ? -1 : 1) + n * 2; const gr = 28 + n * 26; for (let i = 0; i < 10; i++) { const a = a0 + (i / 10) * 6.283; dot(cx + Math.cos(a) * gr + (n - 1) * 90, cy + Math.sin(a) * gr * 0.8 + 50, 0x8aa4b8, 0.7, P + 2); } }
    } else if (style === 'fuego') {
      for (let i = 0; i < 14; i++) {
        const bx = x0 + ((i * 131 + 40) % w); const grow = Math.min(1, Math.max(0, k * 1.6 - (i % 5) * 0.08));
        for (let yy = 0; yy < grow * 150; yy += P) { const fl = Math.sin(yy * 0.1 + t / 70 + i) * 4; dot(bx + fl, y0 + h - yy, yy > 90 ? 0xff5a2a : yy > 40 ? 0xff9a2a : 0xffe08a, (1 - yy / 170) * 0.9, P + 2); }
      }
    } else if (style === 'mar') {
      const lvl = y0 + h - k * h * 0.55;
      for (let x = x0; x < x0 + w; x += P) {
        const wy = lvl + Math.sin(x * 0.045 + t / 200) * 6 + Math.sin(x * 0.11 - t / 140) * 3;
        dot(x, wy, 0xe8f8ff, 0.95);
        for (let y = wy + P; y < y0 + h; y += P * 2) dot(x, y, mixColor(0x1a5aa8, 0x0a2a5a, (y - wy) / h), 0.5);
      }
      for (let i = 0; i < 14; i++) { const ph = (t / 900 + i / 14) % 1; dot(x0 + ((i * 89) % w), lvl - ph * 70, 0xffffff, 1 - ph, P - 1); }
    } else if (style === 'espacio') {
      for (let i = 0; i < 40; i++) { const a = i * 2.4 + t / 1500; const r = 20 + ((i * 53) % 150) * (0.4 + k); dot(cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.8, i % 3 ? 0xffffff : col, 0.5 + 0.5 * Math.sin(t / 120 + i), i % 5 ? P - 1 : P + 2); }
      for (let n = 0; n < 3; n++) { const r = 30 + ((t / 8 + n * 70) % 210); for (let i = 0; i < 36; i++) { const a = (i / 36) * 6.283; dot(cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.8, col, 0.7 * (1 - r / 240)); } }
    } else if (style === 'sombra') {
      for (let i = 0; i < 26; i++) { const a = i * 1.7 + t / 900; const r = 30 + ((i * 41) % 170) * (0.3 + k); dot(cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.7 - k * 30, i % 2 ? 0x2a0a4a : 0x6a2aaa, 0.55, P * 3); }
    } else if (style === 'hielo') {
      for (let i = 0; i < 50; i++) { const ph = (t / 700 + i / 50) % 1; dot(x0 + ((i * 97) % w) - ph * 60 * k, y0 + ph * h, 0xffffff, 0.8, P - 1 + (i % 2)); }
    } else if (style === 'rayo') {
      if (Math.floor(t / 90) % 2 === 0) for (let n = 0; n < 3; n++) { let x = x0 + ((n * 277 + Math.floor(t / 180) * 61) % w); for (let y = y0; y < y0 + h; y += P) { x += (((y * 7 + n * 13 + Math.floor(t / 90) * 5) % 5) - 2) * 3; dot(x, y, 0xffffff, 0.95, P + 2); dot(x + P, y, col, 0.6, P); } }
    } else {
      for (let i = 0; i < 30; i++) { const ph = (t / 800 + i / 30) % 1; dot(x0 + ((i * 71) % w), y0 + ph * h, 0xb8a98f, 0.7, P - 1 + (i % 3)); }
    }
  };
  paint();
  const ev = scene.time.addEvent({ delay: 60, loop: true, callback: paint });
  g.once(Phaser.GameObjects.Events.DESTROY, () => ev.remove());
  return g;
}
