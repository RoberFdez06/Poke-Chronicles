// Arte de los eventos de sala (supervisor): el dibujo de cada historia con decisiones (mochila, nido, pozo, estatua…),
// el santuario de la Mega Piedra, el ladrón (antifaz y saco de monedas), las monedas que te roba, el pez que salta al
// pescar y el aura de la cacería legendaria. Todo en píxel gordo (PX) y con una pequeña animación en reposo; con pocos
// efectos (lowFx) se dibuja quieto y no se lanzan efectos sueltos. Solo dibujo: la lógica sigue en GameScene.
import { MEGA_DESCENT_HEIGHT, megaDescentFrame, type MegaAltarMode } from '../../level/megaAltar';
import Phaser from 'phaser';
import { lowFx } from '../theme';
import { starBurst } from './combatFx';
import { buildStoryPiece, exclaimTexture } from './stage';
import { PX, animate, darkOf, lightOf, mixColor, pixRing } from './pixelFx';

const OUT = 0x18202c;
const GOLD = 0xffd34d;
const snap = (v: number) => Math.round(v / PX) * PX;
type G = Phaser.GameObjects.Graphics;
const box = (g: G, x: number, y: number, w: number, h: number, c: number, a = 1) =>
  g.fillStyle(c, a).fillRect(snap(x), snap(y), Math.max(PX, snap(w)), Math.max(PX, snap(h)));
/** Caja con contorno, filo de luz arriba y sombra abajo. */
const slab = (g: G, x: number, y: number, w: number, h: number, c: number) => {
  box(g, x - PX / 2, y - PX / 2, w + PX, h + PX, OUT);
  box(g, x, y, w, h, c);
  box(g, x, y, w, PX, lightOf(c));
  box(g, x, y + h - PX, w, PX, darkOf(c));
};
/** Elipse rellena de píxeles (con contorno opcional). */
function blob(g: G, cx: number, cy: number, rx: number, ry: number, c: number, a = 1, outline = true) {
  for (let y = snap(cy - ry - PX); y <= cy + ry + PX; y += PX) {
    for (let x = snap(cx - rx - PX); x <= cx + rx + PX; x += PX) {
      const d = ((x + PX / 2 - cx) / rx) ** 2 + ((y + PX / 2 - cy) / ry) ** 2;
      if (d <= 1) g.fillStyle(d > 0.7 && outline ? darkOf(c) : c, a).fillRect(x, y, PX, PX);
      else if (outline && d <= 1.35) g.fillStyle(OUT, a).fillRect(x, y, PX, PX);
    }
  }
}
const shadow = (g: G, cx: number, cy: number, rx: number) => blob(g, cx, cy, rx, rx * 0.3, 0x000000, 0.22, false);

/** Graphics que se redibuja solo cada `step` ms (quieto con pocos efectos); se para al destruirlo. */
function live(scene: Phaser.Scene, depth: number, draw: (g: G, t: number) => void, step = 90): G {
  const g = scene.add.graphics().setDepth(depth);
  const tick = () => {
    g.clear();
    draw(g, lowFx() ? 0 : scene.time.now);
  };
  tick();
  if (!lowFx()) {
    const ev = scene.time.addEvent({ delay: step, loop: true, callback: () => g.active && tick() });
    g.once(Phaser.GameObjects.Events.DESTROY, () => ev.remove());
  }
  return g;
}
/** Rectángulo de píxel fino (2). */
const fine = (g: G, x: number, y: number, w: number, h: number, c: number, a = 1) => g.fillStyle(c, a).fillRect(Math.round(x / 2) * 2, Math.round(y / 2) * 2, w, h);
/** Destello de cuatro puntas que aparece y se va (fase 0-1). */
function twinkle(g: G, x: number, y: number, k: number, c = 0xffffff) {
  const s = k < 0.5 ? k * 2 : 2 - k * 2;
  if (s <= 0.15) return;
  const r = Math.round(s * 2);
  box(g, x - PX / 2, y - PX / 2 - r * PX, PX, PX * (r * 2 + 1), c, 0.9);
  box(g, x - PX / 2 - r * PX, y - PX / 2, PX * (r * 2 + 1), PX, c, 0.9);
}

// --- Historias con decisiones ---

/** Dibujo de una historia (storyPix.ts) con un «!» que bota encima: aquí pasa algo. */
export function buildStoryArt(scene: Phaser.Scene, storyId: string, x: number, y: number): Phaser.GameObjects.GameObject[] {
  const mark = scene.add.image(x + 84, y - 60, exclaimTexture(scene)).setScale(2).setDepth(4);
  if (!lowFx()) scene.tweens.add({ targets: mark, y: y - 72, duration: 420, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  return [buildStoryPiece(scene, storyId, x, y), mark];
}

// --- Santuario de la Mega Piedra ---

/** Lo que muestra el santuario (la escena lo cambia en vivo). `dropAt`: hora (scene.time.now) en que empezó la bajada. */
export interface MegaShrineView {
  mode: MegaAltarMode;
  dropAt?: number;
}

/**
 * Altar de la Mega Piedra: pedestal con runas y un engaste en lo alto. `guarded`: engaste vacío y runas que laten
 * (el guardián lo defiende) · `stone`: la piedra flota sobre él con su hélice y destellos (si `dropAt`, primero baja
 * desde arriba dentro de un haz de luz) · `off`: apagado y vacío.
 */
export function buildMegaShrine(scene: Phaser.Scene, x: number, y: number, view: MegaShrineView): G {
  return live(scene, 2, (g, t) => {
    const off = view.mode === 'off';
    const RUNE = off ? 0x555566 : 0x8fd3ff;
    const guarded = view.mode === 'guarded';
    const lit = off ? -1 : guarded ? -2 : Math.floor(t / 260) % 5;
    const pulse = guarded && t ? 0.35 + 0.3 * Math.abs(Math.sin(t / 520)) : 1;
    for (let k = 0; k < 5; k++) {
      const rx = x - 32 + k * 15;
      const on = k === lit || (!t && !guarded);
      fine(g, rx, y + 4, 4, 12, on && !off ? 0xffffff : RUNE, off ? 0.5 : guarded ? pulse : on ? 1 : 0.55);
      fine(g, rx + (k % 2 ? 4 : -4), y + 10, 4, 4, RUNE, off ? 0.4 : 0.6);
    }
    if (view.mode !== 'stone') return;
    const f = view.dropAt !== undefined && t ? megaDescentFrame(t - view.dropAt) : undefined;
    const anim = f && !f.done ? f : undefined;
    if (anim && anim.beam > 0) {
      // Haz de luz que baja del techo hasta el engaste: núcleo blanco y bordes celestes, a franjas
      const top = y - 62 - MEGA_DESCENT_HEIGHT - 40;
      const reach = top + (y - 26 - top) * Math.min(1, anim.beam * 1.6);
      for (let yy = top; yy < reach; yy += PX * 2) {
        const flick = (Math.floor((yy + t / 6) / (PX * 2)) % 3) * 0.08;
        box(g, x - 18, yy, 36, PX * 2, 0x8fd3ff, (0.22 + flick) * anim.beam);
        box(g, x - 8, yy, 16, PX * 2, 0xe8f7ff, (0.45 + flick) * anim.beam);
      }
      for (let k = 0; k < 4; k++) {
        const p = ((t / 500) + k / 4) % 1;
        box(g, x - 16 + k * 10, top + p * (reach - top), PX, PX, 0xffffff, anim.beam * (1 - p * 0.5));
      }
    }
    const sa = anim ? anim.stone : 1;
    if (sa <= 0) return;
    // Luz que sube del pedestal
    if (!anim) {
      for (let k = 0; k < 3; k++) {
        const p = ((t / 1400) + k / 3) % 1;
        box(g, x - 24 + k * 22, y - 26 - p * 40, PX, PX, 0xb3e5fc, 1 - p);
      }
    }
    const by = y - 62 + (anim ? anim.dy : t ? Math.round(Math.sin(t / 450) * 1.5) * PX : 0);
    // Esfera tallada con la doble hélice del símbolo, que gira
    g.fillStyle(0x8fd3ff, 0.16 * sa).fillCircle(x, by, 44).fillCircle(x, by, 34);
    const disc = (cx: number, cy: number, r: number, c: number) => {
      for (let j = -r; j <= r; j += 2) {
        const w = Math.round(Math.sqrt(r * r - j * j) / 2) * 2;
        fine(g, cx - w, cy + j, w * 2, 2, c, sa);
      }
    };
    disc(x, by, 26, OUT);
    disc(x, by, 24, 0x3f8fe0);
    disc(x - 2, by - 2, 20, 0x6ec6ff);
    disc(x - 6, by - 7, 11, 0xb8ecff);
    for (let s = -18; s <= 18; s += 2) {
      const ph = t / 340 + s / 7;
      const w = Math.sqrt(1 - (s / 22) ** 2);
      fine(g, x + Math.sin(ph) * 13 * w - 2, by + s, 5, 2, 0xff7a4a, sa);
      fine(g, x - Math.sin(ph) * 13 * w - 2, by + s, 5, 2, 0xfff0a0, sa);
    }
    fine(g, x - 12, by - 15, 7, 4, 0xffffff, sa);
    if (anim && anim.flash > 0) {
      // Destello al posarse: cruz de cuatro puntas y anillo de chispas
      const r = Math.round((1 - anim.flash) * 40);
      box(g, x - 2, by - 30, 4, 60, 0xffffff, anim.flash);
      box(g, x - 30, by - 2, 60, 4, 0xffffff, anim.flash);
      for (let k = 0; k < 8; k++) {
        const ang = (k / 8) * Math.PI * 2;
        box(g, x + Math.round(Math.cos(ang) * (16 + r)) - PX / 2, by + Math.round(Math.sin(ang) * (16 + r)) - PX / 2, PX, PX, 0xb3e5fc, anim.flash);
      }
    }
    twinkle(g, x + 20, by - 18, (t / 1100) % 1);
    twinkle(g, x - 24, by + 10, (t / 1100 + 0.5) % 1, 0xb3e5fc);
  }, 50);
}

// --- Ladrón ---

/** Antifaz sobre los ojos y saco de monedas a la espalda, pegados al sprite del ladrón hasta que desaparece. */
export function thiefGear(scene: Phaser.Scene, s: Phaser.GameObjects.Sprite): G {
  const g = scene.add.graphics();
  const tick = (time: number) => {
    if (!s.active) {
      scene.events.off('update', tick);
      g.destroy();
      return;
    }
    const w = s.displayWidth;
    const h = s.displayHeight;
    const dir = s.flipX ? 1 : -1;
    const bob = lowFx() ? 0 : Math.round(Math.sin(time / 90)) * 2;
    g.clear().setDepth(s.depth + 0.1);
    // Saco detrás, del lado contrario a donde mira
    const sx = s.x - dir * w * 0.42;
    const sy = s.y + h * 0.05 + bob;
    blob(g, sx, sy, 15, 15, 0xc9a27a);
    box(g, sx - 6, sy - 22, 12, PX, 0x8f6a46);
    box(g, sx - 3, sy - 6, PX, PX * 2, GOLD);
    box(g, sx - 6, sy - 3, PX * 2, PX / 2 + 1, GOLD);
    if (!lowFx() && Math.floor(time / 500) % 4 === 0) box(g, sx + 6, sy - 26, PX, PX, GOLD);
    // Antifaz: franja oscura con agujeros de ojos y las cintas que ondean
    const my = s.y - h * 0.2;
    box(g, s.x - w * 0.3, my - PX, w * 0.6, PX * 2, OUT);
    box(g, s.x - w * 0.18, my - PX / 2, PX, PX, 0xffffff, 0.9);
    box(g, s.x + w * 0.1, my - PX / 2, PX, PX, 0xffffff, 0.9);
    const tail = lowFx() ? 0 : Math.round(Math.sin(time / 70)) * 3;
    box(g, s.x - dir * w * 0.32 - (dir > 0 ? PX * 2 : 0), my - PX + tail, PX * 2, PX, OUT);
    box(g, s.x - dir * w * 0.32 - (dir > 0 ? PX * 3 : -PX), my + tail, PX * 2, PX, OUT);
  };
  scene.events.on('update', tick);
  scene.events.once('shutdown', () => scene.events.off('update', tick));
  tick(scene.time.now);
  return g;
}

/** Monedas que salen del jugador en arco hacia el ladrón (sin nada con pocos efectos). */
export function coinsStolenFx(scene: Phaser.Scene, from: { x: number; y: number }, to: Phaser.GameObjects.Sprite, n = 6, depth = 9) {
  if (lowFx()) return;
  const tx = to.x;
  const ty = to.y;
  const coins = Array.from({ length: Math.min(10, Math.max(3, n)) }, (_, i) => ({ d: i * 0.06, h: 50 + ((i * 37) % 40), j: ((i * 53) % 30) - 15 }));
  animate(scene, depth, 900, (g, k) => {
    for (const c of coins) {
      const p = Math.max(0, Math.min(1, (k - c.d) / 0.7));
      if (p <= 0 || p >= 1) continue;
      const x = Phaser.Math.Linear(from.x, (to.active ? to.x : tx) + c.j, p);
      const y = Phaser.Math.Linear(from.y - 20, (to.active ? to.y : ty), p) - Math.sin(p * Math.PI) * c.h;
      const spin = Math.floor(p * 8) % 2;
      box(g, x - PX, y - PX, spin ? PX : PX * 2, PX * 2, OUT);
      box(g, x - PX + 1, y - PX + 1, spin ? PX - 2 : PX * 2 - 2, PX * 2 - 2, GOLD);
      if (!spin) box(g, x - PX + 2, y - PX + 2, 2, 2, 0xffffff);
    }
  }, 40);
  pixRing(scene, from.x, from.y, PX * 6, GOLD, 300, depth - 1);
}

// --- Pesca ---

// Pez de perfil mirando a la derecha (k contorno, b cuerpo, l vientre, d aletas, w ojo)
const FISH = [
  'dd...kkkk...',
  'ddd.kbbbbkk.',
  '.ddkbbbbbwkk',
  '..dbbbbbbkbk',
  '.ddkllllllk.',
  'ddd.kllllk..',
  'dd...kkkk...',
];

/** Un pez salta del agua (wx, wy) en arco hasta (x, y), con salpicón al salir y destello al caer. */
export function fishLeap(scene: Phaser.Scene, wx: number, wy: number, x: number, y: number, color = 0x4fc3f7, depth = 9) {
  if (lowFx()) return;
  const body = color;
  pixRing(scene, wx, wy, PX * 7, 0xb3e5fc, 380, 3);
  animate(scene, depth, 800, (g, k) => {
    // Gotas del salpicón
    for (let d = 0; d < 6; d++) {
      const a = Math.PI + (d / 5) * Math.PI;
      const r = 10 + k * 40;
      box(g, wx + Math.cos(a) * r, wy + Math.sin(a) * r * 0.8 + k * k * 60, PX, PX, d % 2 ? 0xffffff : 0x81d4fa, 1 - k);
    }
    const fx = Phaser.Math.Linear(wx, x, k);
    const fy = Phaser.Math.Linear(wy, y, k) - Math.sin(k * Math.PI) * 110;
    const dir = x >= wx ? 1 : -1;
    const tilt = (k - 0.5) * 1.6; // morro arriba al subir, abajo al caer
    const flap = Math.floor(k * 10) % 2;
    FISH.forEach((row, r) => {
      for (let c = 0; c < row.length; c++) {
        const ch = flap && c < 2 && (r === 0 || r === row.length) ? '.' : row[c];
        const col = ch === 'k' ? OUT : ch === 'b' ? body : ch === 'l' ? lightOf(body) : ch === 'd' ? darkOf(body) : ch === 'w' ? 0xffffff : -1;
        if (col < 0) continue;
        const cc = c - 5;
        box(g, fx + cc * PX * dir - PX / 2, fy + (r - 3) * PX - cc * tilt * PX * 0.5, PX, PX, col);
      }
    });
    if (k > 0.9) box(g, x - PX, y - PX, PX * 2, PX * 2, 0xffffff, (1 - k) * 10);
  }, 40);
  scene.time.delayedCall(780, () => starBurst(scene, x, y, 0xb3e5fc, 4, 0.9, depth + 1));
}

// --- Cacería legendaria ---

/**
 * Aura del legendario: anillo de runas que gira a sus pies del color de su tipo, columnas de luz que suben y destellos
 * que orbitan. Con pocos efectos, solo el anillo quieto. Se va sola cuando el sprite desaparece.
 */
export function legendAura(scene: Phaser.Scene, s: Phaser.GameObjects.Sprite, color: number, feet: () => number, depth = 1.8) {
  const g = scene.add.graphics().setDepth(depth);
  const top = scene.add.graphics().setDepth(s.depth + 0.2);
  const hi = lightOf(color);
  let last = -1;
  const tick = (time: number) => {
    if (!s.active) {
      scene.events.off('update', tick);
      g.destroy();
      top.destroy();
      return;
    }
    const low = lowFx();
    const t = low ? 0 : time;
    const step = Math.floor(t / 70);
    if (step === last && !low) return;
    last = step;
    g.clear();
    top.clear().setDepth(s.depth + 0.2);
    const cx = s.x;
    const cy = feet();
    const rx = s.displayWidth * 0.75;
    const ry = rx * 0.38;
    // Anillo con 12 runas que giran; una de cada tres brilla
    const n = 28;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + t / 1500;
      box(g, cx + Math.cos(a) * rx - PX / 2, cy + Math.sin(a) * ry - PX / 2, PX, PX, darkOf(color), 0.85);
    }
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 - t / 2200;
      const on = (i + Math.floor(t / 250)) % 3 === 0;
      const px = cx + Math.cos(a) * rx * 0.72;
      const py = cy + Math.sin(a) * ry * 0.72;
      box(g, px - PX, py - PX / 2, PX * 2, PX, on ? 0xffffff : hi);
      box(g, px - PX / 2, py - PX * 1.5, PX, PX, on ? hi : color);
    }
    if (low) return;
    // Haces de luz que suben desde el anillo
    for (let k = 0; k < 4; k++) {
      const p = ((t / 1100) + k / 4) % 1;
      const a = k * 1.7 + Math.floor((t / 1100) + k / 4) * 2.3;
      const bx = cx + Math.cos(a) * rx * 0.85;
      const by = cy + Math.sin(a) * ry * 0.85;
      for (let j = 0; j < 4; j++) box(g, bx - PX / 2, by - p * 120 - j * PX, PX, PX, j ? color : 0xffffff, (1 - p) * (1 - j * 0.2));
    }
    // Destellos que orbitan delante del sprite (la mitad de abajo de la órbita)
    for (let k = 0; k < 3; k++) {
      const a = t / 700 + (k * Math.PI * 2) / 3;
      if (Math.sin(a) < 0) continue;
      twinkle(top, cx + Math.cos(a) * rx, cy - s.displayHeight * 0.4 + Math.sin(a) * ry, ((t / 600) + k / 3) % 1, k ? hi : 0xffffff);
    }
  };
  scene.events.on('update', tick);
  scene.events.once('shutdown', () => scene.events.off('update', tick));
  tick(scene.time.now);
}
