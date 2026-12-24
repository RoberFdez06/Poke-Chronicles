// Poderes y objetos en pantalla: icono de cada poder, pedestal con luz donde esperan en el suelo y el gesto de alzarlos.
import Phaser from 'phaser';
import type { MovePower } from '../../data/items';
import { skillLook } from '../../data/skillInfo';
import { typeColor } from '../../data/types';
import { FONT, lowFx } from '../theme';
import { skillIcon } from './glyphs';
import { bakeHdFx, darkOf, HD, hdTexture, lightOf, mixColor, puff, rgba, sparks } from './hdFx';

/** Textura del icono de un poder (64 × 64). */
export function moveIcon(scene: Phaser.Scene, m: MovePower): string {
  const l = skillLook(m);
  const t = m.fusion?.types ?? [m.type];
  return skillIcon(scene, l.motif, l.kind, typeColor(t[0]), t[1] ? typeColor(t[1]) : undefined);
}

/** Color para dar luz: los casi negros (unas gafas de sol) no alumbran, así que van en dorado. */
export const litColor = (c: number) => (Math.max((c >> 16) & 255, (c >> 8) & 255, c & 255) < 110 ? 0xffd34d : c);

/** Abanico de rayos de luz, para girar detrás de algo importante. */
export const raysTexture = (scene: Phaser.Scene) =>
  hdTexture(scene, 'hd-rays', 256, 256, 1, (c) => {
    c.translate(128, 128);
    for (let i = 0; i < 12; i++) {
      c.rotate(Math.PI / 6);
      const l = i % 2 ? 100 : 126;
      const g = c.createLinearGradient(0, 0, l, 0);
      g.addColorStop(0, 'rgba(255,255,255,.9)');
      g.addColorStop(0.4, 'rgba(255,255,255,.4)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(l, -l * 0.13);
      c.lineTo(l, l * 0.13);
      c.fill();
    }
  });

/** Pedestal de mármol con el filo y las runas del color dado (88 × 64; la losa de arriba, centrada en y = 14). */
function pedestalTexture(scene: Phaser.Scene, color: number) {
  return hdTexture(scene, `pedestal-${color}`, 88, 64, 2, (c) => {
    const ell = (y: number, rx: number, ry: number, fill: string | CanvasGradient) => {
      c.fillStyle = fill;
      c.beginPath();
      c.ellipse(44, y, rx, ry, 0, 0, Math.PI * 2);
      c.fill();
    };
    const stone = (x0: number, x1: number, a: number, b: number) => {
      const g = c.createLinearGradient(x0, 0, x1, 0);
      g.addColorStop(0, rgba(b));
      g.addColorStop(0.3, rgba(a));
      g.addColorStop(0.55, rgba(mixColor(a, b, 0.35)));
      g.addColorStop(1, rgba(mixColor(b, 0x000000, 0.25)));
      return g;
    };
    const drum = (y0: number, y1: number, r0: number, r1: number, fill: CanvasGradient) => {
      c.fillStyle = fill;
      c.beginPath();
      c.ellipse(44, y0, r0, r0 * 0.36, 0, Math.PI, 0, true);
      c.lineTo(44 + r1, y1);
      c.ellipse(44, y1, r1, r1 * 0.36, 0, 0, Math.PI);
      c.closePath();
      c.fill();
    };
    ell(52, 42, 11, 'rgba(10,8,24,.35)');
    drum(43, 47, 36, 38, stone(8, 80, 0xb9bfd8, 0x545a7c));
    ell(43, 36, 12, rgba(0xd4d9ec));
    ell(42.5, 32, 10, rgba(0x8d94b4));
    drum(20, 42, 24, 28, stone(16, 72, 0xdfe3f2, 0x6a7094));
    // Runas encendidas en el tambor
    c.shadowColor = rgba(color);
    c.shadowBlur = 8;
    c.strokeStyle = rgba(lightOf(color));
    c.lineWidth = 1.8;
    c.lineCap = 'round';
    for (const [x, k] of [[-14, 0.8], [0, 1], [14, 0.8]]) {
      c.beginPath();
      c.moveTo(44 + x, 33 - 5 * k + Math.abs(x) * -0.1);
      c.lineTo(44 + x + 3.5 * k, 37);
      c.lineTo(44 + x, 41 + 1 * k);
      c.lineTo(44 + x - 3.5 * k, 37);
      c.closePath();
      c.stroke();
    }
    c.shadowBlur = 0;
    drum(14, 19, 33, 33, stone(11, 77, 0xf4f6ff, 0x7c83a8));
    ell(14, 33, 11.5, rgba(0xe6eaf8));
    c.shadowColor = rgba(color);
    c.shadowBlur = 10;
    c.strokeStyle = rgba(lightOf(color));
    c.lineWidth = 2;
    c.beginPath();
    c.ellipse(44, 14, 28, 9.2, 0, 0, Math.PI * 2);
    c.stroke();
    c.shadowBlur = 0;
    const g = c.createRadialGradient(44, 14, 1, 44, 14, 26);
    g.addColorStop(0, rgba(mixColor(lightOf(color), 0xffffff, 0.5)));
    g.addColorStop(1, rgba(darkOf(color)));
    ell(14, 26, 8.3, g);
  });
}

/** Haz de luz que sube del pedestal (64 × 120, la base abajo). */
const beamTexture = (scene: Phaser.Scene) =>
  hdTexture(scene, 'pedestal-beam', 64, 120, 1, (c) => {
    for (let x = 0; x < 64; x++) {
      const e = Math.sin((x / 63) * Math.PI) ** 1.6;
      const g = c.createLinearGradient(0, 120, 0, 0);
      g.addColorStop(0, `rgba(255,255,255,${0.75 * e})`);
      g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g;
      c.fillRect(x, 0, 1, 120);
    }
  });

/**
 * Pedestal para algo que se puede coger en (x, y). `strong`: de los buenos, con rayos que giran. Devuelve las piezas
 * (la primera es el pedestal) para quitarlas con lo que llevan encima.
 */
export function addPedestal(scene: Phaser.Scene, x: number, y: number, color0: number, strong: boolean): Phaser.GameObjects.Image[] {
  bakeHdFx(scene);
  const color = litColor(color0);
  const add = (key: string, dy: number, depth: number, tint?: number) => {
    const o = scene.add.image(x, y + dy, key).setDepth(depth);
    return tint === undefined ? o : o.setTint(tint).setBlendMode(Phaser.BlendModes.ADD);
  };
  const base = add(pedestalTexture(scene, color), 40, 1.2);
  const parts = [base];
  if (lowFx()) return parts;
  const beam = add(beamTexture(scene), 26, 1.3, color).setOrigin(0.5, 1).setAlpha(0.6);
  const glow = add(HD.glow, 0, 1.35, color).setScale(0.8).setAlpha(0.7);
  parts.push(beam, glow);
  scene.tweens.add({ targets: beam, alpha: 0.95, scaleX: 1.12, duration: 1100, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  scene.tweens.add({ targets: glow, scale: 1.05, alpha: 0.45, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  if (strong) {
    const rays = add(raysTexture(scene), 0, 1.32, lightOf(color)).setScale(0.6).setAlpha(0.8);
    scene.tweens.add({ targets: rays, angle: 360, duration: 9000, repeat: -1 });
    parts.push(rays);
  }
  return parts;
}

export interface LiftLook { key: string; tint?: number; color: number; name: string; size: number }

/**
 * Alza lo que acabas de coger sobre la cabeza: sube con rebote, rayos de luz girando y su nombre. Sigue a `who` (el
 * juego no se para) y al acabar llama a `done` con el sitio donde está. Con efectos bajos, nada: `done` al momento.
 */
export function liftUp(scene: Phaser.Scene, who: { x: number; y: number; active: boolean }, look: LiftLook, done: (x: number, y: number) => void) {
  if (lowFx()) return done(who.x, who.y - 30);
  bakeHdFx(scene);
  const color = litColor(look.color);
  const rays = scene.add.image(0, 0, raysTexture(scene)).setTint(lightOf(color)).setBlendMode(Phaser.BlendModes.ADD);
  const glow = scene.add.image(0, 0, HD.glow).setTint(color).setScale(1.3).setBlendMode(Phaser.BlendModes.ADD);
  const item = scene.add.image(0, 0, look.key);
  item.setScale(look.size / Math.max(item.width, item.height));
  if (look.tint !== undefined) item.setTint(look.tint);
  const text = scene.add.text(0, -46, look.name, { fontFamily: FONT, fontSize: '17px', fontStyle: 'bold', color: '#ffffff' }).setOrigin(0.5).setStroke('#1a1230', 6);
  const box = scene.add.container(who.x, who.y - 20, [rays, glow, item, text]).setDepth(15).setScale(0.3);
  const lift = { v: 18 };
  const follow = () => box.setPosition(who.x, who.y - lift.v);
  scene.events.on(Phaser.Scenes.Events.UPDATE, follow);
  box.once(Phaser.GameObjects.Events.DESTROY, () => scene.events.off(Phaser.Scenes.Events.UPDATE, follow));
  puff(scene, HD.ring, who.x, who.y + 14, { color: color, size: 30, to: 210, ms: 420, depth: 3, flat: 0.5 });
  puff(scene, HD.flare, who.x, who.y - 60, { color: 0xffffff, size: 60, to: 210, ms: 320, depth: 15.2, spin: 0.6 });
  sparks(scene, who.x, who.y - 60, color, 12, 80, 14.9);
  scene.tweens.add({ targets: rays, angle: 150, duration: 1200 });
  scene.tweens.add({ targets: lift, v: 74, duration: 300, ease: 'Back.easeOut' });
  scene.tweens.add({ targets: box, scale: 1, duration: 300, ease: 'Back.easeOut' });
  scene.tweens.add({
    targets: [rays, glow, text], alpha: 0, duration: 180, delay: 860,
    onComplete: () => {
      const { x, y } = box;
      box.destroy();
      if (who.active) done(x, y);
    },
  });
}

/* ───────────── Pantallas de elegir poder ───────────── */

const NIGHT = 0x12142b;

/** Panel liso y oscuro con filo del color dado y brillo arriba; `glow`: resplandor alrededor (elegido). */
export function glassPanel(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, edge: number, glow = false, r = 16) {
  if (glow) for (let i = 4; i >= 1; i--) g.fillStyle(lightOf(edge), 0.13).fillRoundedRect(x - i * 3, y - i * 3, w + i * 6, h + i * 6, r + i * 3);
  g.fillStyle(glow ? 0xffffff : mixColor(edge, NIGHT, 0.35), 1).fillRoundedRect(x, y, w, h, r);
  g.fillStyle(glow ? mixColor(edge, NIGHT, 0.62) : mixColor(edge, NIGHT, 0.86), 1).fillRoundedRect(x + 2.5, y + 2.5, w - 5, h - 5, r - 2);
  g.fillStyle(0xffffff, glow ? 0.12 : 0.06).fillRoundedRect(x + 5, y + 4, w - 10, Math.min(h * 0.4, 60), r - 4);
}

/** Pastilla con texto (tipo, rareza, forma). Devuelve también su ancho para poner la siguiente al lado. */
export function chip(scene: Phaser.Scene, x: number, y: number, text: string, color: number, size = 13): { parts: Phaser.GameObjects.GameObject[]; w: number } {
  const t = scene.add.text(x + 10, y, text, { fontFamily: FONT, fontSize: `${size}px`, fontStyle: 'bold', color: '#ffffff' }).setOrigin(0, 0.5).setStroke('#10122a', 3);
  const w = t.width + 20;
  const h = t.height + 6;
  const g = scene.add.graphics();
  g.fillStyle(mixColor(color, 0x000000, 0.25), 1).fillRoundedRect(x, y - h / 2, w, h, h / 2);
  g.fillStyle(0xffffff, 0.18).fillRoundedRect(x + 2, y - h / 2 + 2, w - 4, h * 0.4, h * 0.2);
  return { parts: [g, t], w };
}
