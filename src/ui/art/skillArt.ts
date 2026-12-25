// Poderes y objetos en pantalla: icono de cada poder, altar de piedra con luz donde esperan en el suelo, el gesto de alzarlos
// y los marcos de las pantallas de elegir poder. Todo en pixel art.
import Phaser from 'phaser';
import type { MovePower } from '../../data/items';
import { skillLook } from '../../data/skillInfo';
import { FONT, lowFx } from '../theme';
import { arc, glint, GPen, rnd, strip, TAU } from './cel';
import { starBurst } from './combatFx';
import { css, dark, lite } from './pix';
import { rampFor, type Ramp } from './pixelPalette';
import { pixFlash, pixRing } from './pixelFx';
import { stageGraphics } from './pixelStage';
import { pixTexture } from './pixTexture';
import { skillIcon } from './skillPaint';
import { drawRays, drawSun } from './strokes';
import { mixColor } from './tint';

type G = Phaser.GameObjects.Graphics;
const WHITE = 0xffffff;

/** Textura del icono de un poder. */
export function moveIcon(scene: Phaser.Scene, m: MovePower): string {
  const l = skillLook(m);
  const t = m.fusion?.types ?? [m.type];
  return skillIcon(scene, { type: t[0], type2: t[1], kind: l.kind, motif: l.motif, look: l.look, n: l.n, row: l.row });
}

/** Color para dar luz: los casi negros (unas gafas de sol) no alumbran, así que van en dorado. */
export const litColor = (c: number) => (Math.max((c >> 16) & 255, (c >> 8) & 255, c & 255) < 110 ? 0xffd34d : c);

/** Altar de piedra tallada con paño, molduras de oro y una gema del color dado: el mismo pincel que las salas (pix.ts). */
const altarTexture = (scene: Phaser.Scene, color: number) =>
  pixTexture(scene, `altar-${color}`, 60, 46, 30, 10, (p) => {
    const gem = css(color);
    const S = ['#efe6d2', '#d3c5a8', '#a8977a', '#7a6a58'];
    p.prop(() => {
      // Dos escalones con canto
      p.box(-21, 24, 42, 6, S[2]).r(-21, 24, 42, 1, S[1]);
      p.box(-17, 18, 34, 7, S[1]).r(-17, 18, 34, 1, S[0]).r(9, 19, 8, 5, S[2]);
      // Cuerpo con dos columnillas
      p.box(-11, 5, 22, 14, S[2]).r(-11, 5, 22, 2, S[3]);
      for (const x of [-13, 8]) p.box(x, 4, 5, 15, S[1]).r(x + 1, 5, 1, 13, S[0]).r(x + 4, 5, 1, 13, S[2]);
      // Losa de arriba con moldura de oro
      p.box(-18, 0, 36, 5, S[1]).r(-18, 4, 36, 2, '#e0a82e').r(-18, 4, 36, 1, '#ffe07a').r(10, 1, 8, 3, S[2]);
      p.oval(0, 0, 18, 5, S[0]).oval(0, 0, 14, 3, S[1]);
      // Paño que cae por delante, con flecos
      p.oval(0, 0, 12, 3, dark(gem, 0.15)).r(-7, 1, 15, 10, dark(gem, 0.25)).r(-7, 1, 15, 2, gem).r(-7, 10, 15, 1, '#ffd34d');
      for (let x = -7; x <= 6; x += 3) p.r(x, 11, 2, 2, '#ffd34d');
      // Gema engastada
      p.r(-2, 4, 5, 5, '#7a4a18').r(-1, 4, 3, 5, lite(gem, 0.45)).r(-2, 5, 5, 3, lite(gem, 0.45)).r(-1, 5, 1, 1, '#ffffff');
    }, [0, 29, 24]);
  });

/** Luz de un altar: haz que sube, motas que flotan y, en lo bueno (`strong`), rayos y destellos que dan vueltas. */
function altarLight(scene: Phaser.Scene, base: Phaser.GameObjects.Image, x: number, y: number, color: number, strong: boolean): G {
  const g = stageGraphics(scene, 1.6);
  const R = rampFor(color);
  const seed = x * 0.13 + y * 0.07;
  const draw = () => {
    if (!g.active) return ev.remove();
    const t = scene.time.now;
    const p = new GPen(g.clear());
    // Solo si se ve su sala: puede haber uno en cada una del piso
    if (base.cameraFilter & scene.cameras.main.id) return;
    const k = 1 + 0.08 * Math.sin(t * 0.004);
    if (strong) drawRays(g, x, y - 4, 72 * k, color, t);
    // Haz en dos escalones, más ancho arriba
    for (const [w, a] of [[1, 0.18], [0.62, 0.36]] as const) strip(p, [[x, y + 26, 13 * w], [x, y - 6, 19 * w * k], [x, y - 40, 24 * w * k]], R[4], a);
    for (let i = 0; i < (strong ? 8 : 5); i++) {
      const c = t * 0.0005 + i * 0.37 + seed;
      const u = c % 1;
      const s = Math.floor(c) * 5 + i;
      const [mx, my, q] = [x + (rnd(s) - 0.5) * 36, y + 22 - u * 66, Math.sin(u * Math.PI)];
      if (i % 3 === 0) glint(p, mx, my, 6.5 * q, i % 2 ? WHITE : R[5], 0, 0.3);
      else p.ball(mx, my, 1.9 * q + 0.4, 1.9 * q + 0.4, i % 2 ? R[5] : R[4]);
    }
    arc(p, x, y + 27, 22 * k, 7 * k, 1.5, R[5]);
  };
  const ev = scene.time.addEvent({ delay: 70, loop: true, callback: draw });
  draw();
  return g;
}

/**
 * Altar para algo que se puede coger en (x, y). `strong`: de los buenos, con rayos que giran. Devuelve las piezas (la
 * primera es el altar) para quitarlas con lo que llevan encima.
 */
export function addPedestal(scene: Phaser.Scene, x: number, y: number, color0: number, strong: boolean): Phaser.GameObjects.GameObject[] {
  const color = litColor(color0);
  const base = scene.add.image(x, y + 28, altarTexture(scene, color)).setOrigin(0.5, 10 / 46).setScale(2).setDepth(1.2);
  return lowFx() ? [base] : [base, altarLight(scene, base, x, y, color, strong)];
}

export interface LiftLook { key: string; tint?: number; color: number; name: string; size: number }

/**
 * Alza lo que acabas de coger sobre la cabeza: sube con rebote, rayos de luz girando y su nombre. Sigue a `who` (el
 * juego no se para) y al acabar llama a `done` con el sitio donde está. Con efectos bajos, nada: `done` al momento.
 */
export function liftUp(scene: Phaser.Scene, who: { x: number; y: number; active: boolean }, look: LiftLook, done: (x: number, y: number) => void) {
  if (lowFx()) return done(who.x, who.y - 30);
  const color = litColor(look.color);
  const light = stageGraphics(scene, 14);
  const item = scene.add.image(0, 0, look.key);
  item.setScale(look.size / Math.max(item.width, item.height));
  if (look.tint !== undefined) item.setTint(look.tint);
  const text = scene.add.text(0, -46, look.name, { fontFamily: FONT, fontSize: '17px', fontStyle: 'bold', color: '#ffffff' }).setOrigin(0.5).setStroke('#1a1230', 6);
  const box = scene.add.container(who.x, who.y - 20, [item, text]).setDepth(15).setScale(0.3);
  const lift = { v: 18, r: 0 };
  const R = rampFor(color);
  const follow = () => {
    box.setPosition(who.x, who.y - lift.v);
    const p = new GPen(light.clear());
    if (lift.r < 2) return;
    drawRays(light, box.x, box.y, lift.r * 1.35, color, scene.time.now * -2);
    drawSun(light, box.x, box.y, lift.r * 0.78, color, scene.time.now * 3);
    for (let i = 0; i < 4; i++) { const a = scene.time.now * 0.004 + (i / 4) * TAU; glint(p, box.x + Math.cos(a) * lift.r * 0.62, box.y + Math.sin(a) * lift.r * 0.42, 9 * (lift.r / 74), i % 2 ? WHITE : R[5], 0, 0.28); }
  };
  scene.events.on(Phaser.Scenes.Events.UPDATE, follow);
  box.once(Phaser.GameObjects.Events.DESTROY, () => {
    scene.events.off(Phaser.Scenes.Events.UPDATE, follow);
    light.destroy();
  });
  pixRing(scene, who.x, who.y + 14, 84, color, 460, 2.6, 0.5);
  pixFlash(scene, who.x, who.y - 60, 40, color, 300, 14);
  starBurst(scene, who.x, who.y - 60, color, 7, 1, 14);
  scene.tweens.add({ targets: lift, v: 74, r: 74, duration: 300, ease: 'Back.easeOut' });
  scene.tweens.add({ targets: box, scale: 1, duration: 300, ease: 'Back.easeOut' });
  scene.tweens.add({ targets: lift, r: 0, duration: 200, delay: 850 });
  scene.tweens.add({
    targets: text, alpha: 0, duration: 180, delay: 860,
    onComplete: () => {
      const { x, y } = box;
      box.destroy();
      if (who.active) done(x, y);
    },
  });
}

/* ───────────── Pantallas de elegir poder ───────────── */

const NIGHT = 0x0f1024;
const INK = 0x07060f;

/** Rectángulo con las esquinas en escalera, de `n` escalones de lado `u`. */
function stepped(g: G, x: number, y: number, w: number, h: number, c: number, n: number, u: number) {
  g.fillStyle(c, 1);
  for (let i = 0; i <= n; i++) g.fillRect(x + i * u, y + (n - i) * u, w - 2 * i * u, h - 2 * (n - i) * u);
}

/**
 * Panel de metal del color dado, con remaches y fondo oscuro tramado; `on`: elegido (filo claro alrededor y fondo
 * encendido). `u`: lado de un píxel.
 */
export function metalPanel(g: G, x: number, y: number, w: number, h: number, edge: number, on = false, u = 3) {
  const R = rampFor(edge);
  if (on) stepped(g, x - u * 2, y - u * 2, w + u * 4, h + u * 4, R[5], 3, u);
  stepped(g, x - u, y - u, w + u * 2, h + u * 2, INK, 3, u);
  // Marco: luz arriba y a la izquierda, sombra abajo y a la derecha
  stepped(g, x, y, w, h, on ? R[3] : R[2], 2, u);
  g.fillStyle(on ? WHITE : R[4], 1).fillRect(x + u * 2, y, w - u * 4, u).fillRect(x, y + u * 2, u, h - u * 4).fillRect(x + u, y + u, u, u);
  g.fillStyle(R[1], 1).fillRect(x + u * 2, y + h - u, w - u * 4, u).fillRect(x + w - u, y + u * 2, u, h - u * 4).fillRect(x + w - u * 2, y + h - u * 2, u, u);
  // Fondo en dos tonos con una fila tramada en medio
  const [bx, by, bw, bh] = [x + u * 2, y + u * 2, w - u * 4, h - u * 4];
  const [hi, lo] = on ? [mixColor(R[1], NIGHT, 0.25), mixColor(R[1], NIGHT, 0.55)] : [mixColor(R[0], NIGHT, 0.35), mixColor(R[0], NIGHT, 0.72)];
  stepped(g, bx, by, bw, bh, INK, 1, u);
  g.fillStyle(lo, 1).fillRect(bx + u, by + u, bw - u * 2, bh - u * 2);
  const mid = Math.round((bh * 0.42) / u) * u;
  g.fillStyle(hi, 1).fillRect(bx + u, by + u, bw - u * 2, mid);
  for (let i = 0; i < 2; i++) for (let q = i % 2 ? 0 : u * 2; q < bw - u * 3; q += u * 4) g.fillRect(bx + u + q, by + u + mid + i * u, u * (i ? 1 : 2), u);
  for (const [cx, cy] of [[bx + u * 2, by + u * 2], [bx + bw - u * 3, by + u * 2], [bx + u * 2, by + bh - u * 3], [bx + bw - u * 3, by + bh - u * 3]]) g.fillStyle(R[4], 1).fillRect(cx, cy, u, u);
}

/** Metal de un hueco del HUD sin color propio. */
export const STEEL_EDGE = 0x6c82bc;

/**
 * Barra de la partida: hueco hundido en una moldura de metal y relleno con luz arriba y sombra abajo. `f` de 0 a 1;
 * `ghost`: hasta dónde llega el rastro claro de lo que se acaba de perder; `ticks`: en cuántas partes se marca.
 */
export function gauge(g: G, x: number, y: number, w: number, h: number, f: number, color: number, o: { ghost?: number; ticks?: number; edge?: number } = {}) {
  const u = 3;
  const E = rampFor(o.edge ?? STEEL_EDGE);
  stepped(g, x - u * 2, y - u * 2, w + u * 4, h + u * 4, INK, 1, u);
  stepped(g, x - u, y - u, w + u * 2, h + u * 2, E[2], 1, u);
  g.fillStyle(E[4], 1).fillRect(x, y + h, w, u);
  g.fillStyle(E[1], 1).fillRect(x, y - u, w, u);
  g.fillStyle(0x0c1024, 1).fillRect(x, y, w, h);
  g.fillStyle(0x1c2446, 1).fillRect(x, y + u, w, h - u);
  const [on, trail] = [f, o.ghost ?? 0].map((v) => (v > 0 ? Math.max(u, Math.round((w * Math.min(1, v)) / u) * u) : 0));
  if (trail > on) g.fillStyle(0xfff0c8, 1).fillRect(x + on, y, trail - on, h).fillStyle(0xd8a878, 1).fillRect(x + on, y + h - u, trail - on, u);
  if (on > 0) {
    const C = rampFor(color);
    g.fillStyle(C[3], 1).fillRect(x, y, on, h);
    g.fillStyle(C[5], 1).fillRect(x, y, on, u);
    g.fillStyle(C[4], 1).fillRect(x, y + u, on, u);
    g.fillStyle(C[2], 1).fillRect(x, y + h - u * 2, on, u);
    g.fillStyle(C[1], 1).fillRect(x, y + h - u, on, u);
    // Punta encendida
    if (on < w) g.fillStyle(0xffffff, 0.75).fillRect(x + on - u, y + u, u, h - u * 2);
  }
  const n = o.ticks ?? 0;
  for (let i = 1; i < n; i++) g.fillStyle(0x05060f, 0.5).fillRect(x + Math.round((w * i) / n / u) * u, y + h - u * 2, u, u * 2);
}

/** Hueco redondo hundido donde va un icono del HUD (cx, cy = centro). */
export function socket(g: G, cx: number, cy: number, r: number, edge = STEEL_EDGE, u = 3) {
  const E = rampFor(edge);
  const ring = (rr: number, c: number) => {
    g.fillStyle(c, 1);
    for (let y = -rr; y < rr; y += u) {
      const half = Math.round(Math.sqrt(Math.max(0, rr * rr - (y + u / 2) ** 2)) / u) * u;
      if (half > 0) g.fillRect(cx - half, cy + y, half * 2, u);
    }
  };
  ring(r, INK);
  ring(r - u, E[2]);
  g.fillStyle(E[4], 1).fillRect(cx - u * 2, cy - r + u, u * 4, u);
  ring(r - u * 2, 0x0c1024);
  g.fillStyle(0x1c2446, 1).fillRect(cx - r + u * 4, cy + u, (r - u * 4) * 2, Math.max(u, r - u * 4));
}

/** Barra de un dato (0-1) por tramos, con luz arriba y sombra abajo. */
export function statBar(g: G, x: number, y: number, w: number, h: number, f: number, R: Ramp, u = 2) {
  stepped(g, x - u, y - u, w + u * 2, h + u * 2, INK, 1, u);
  g.fillStyle(mixColor(R[0], NIGHT, 0.4), 1).fillRect(x, y, w, h);
  const on = Math.max(u * 3, Math.round((w * Math.min(1, Math.max(0, f))) / u) * u);
  g.fillStyle(R[3], 1).fillRect(x, y, on, h);
  g.fillStyle(R[5], 1).fillRect(x, y, on, u);
  g.fillStyle(R[2], 1).fillRect(x, y + h - u, on, u);
  g.fillStyle(INK, 1);
  for (let i = 1; i < 10; i++) g.fillRect(x + Math.round((w * i) / 10 / u) * u, y, u, h);
}

/** Pastilla con texto (tipo, rareza, forma). Devuelve también su ancho para poner la siguiente al lado. */
export function chip(scene: Phaser.Scene, x: number, y: number, text: string, color: number, size = 13): { parts: Phaser.GameObjects.GameObject[]; w: number } {
  const u = 2;
  const R = rampFor(color);
  const t = scene.add.text(x + 12, y, text, { fontFamily: FONT, fontSize: `${size}px`, fontStyle: 'bold', color: '#ffffff' }).setOrigin(0, 0.5).setStroke('#10122a', 4);
  const w = Math.ceil((t.width + 24) / u) * u;
  const h = Math.ceil((t.height + 6) / u) * u;
  const g = scene.add.graphics();
  const top = Math.round(y - h / 2);
  stepped(g, x, top, w, h, INK, 2, u);
  stepped(g, x + u, top + u, w - u * 2, h - u * 2, R[2], 2, u);
  g.fillStyle(R[4], 1).fillRect(x + u * 3, top + u, w - u * 6, u);
  g.fillStyle(R[1], 1).fillRect(x + u * 3, top + h - u * 2, w - u * 6, u);
  return { parts: [g, t], w };
}
