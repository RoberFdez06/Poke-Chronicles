// Sala del gacha: teatrillo de feria con telón, focos, tarima y rótulo de bombillas. También el cartel de la región y los
// botones. Fondo en un lienzo pequeño (Pix) a escala entera; lo que se mueve va en un solo Graphics.
import Phaser from 'phaser';
import { COVER_H, COVER_W, DCX, DCY } from '../layout';
import { FONT, lowFx } from '../theme';
import { css, dark, INK, lite, mix, type Pix } from './pix';
import { pixTexture } from './pixTexture';

const S = 3;
type G = Phaser.GameObjects.Graphics;
/** Altura (diseño) donde la pared toca la tarima. */
const FLOOR_Y = 508;

function paintHall(p: Pix, w: number, h: number, machineX: number) {
  const fy = Math.round(h / 2 + (FLOOR_Y - DCY) / S);
  // Pared: papel de rayas con estrellas y un zócalo
  for (let y = 0; y < fy; y++) p.r(0, y, w, 1, mix('#1c1440', '#3c2466', y / fy));
  for (let x = 0; x < w; x += 24) p.r(x, 0, 12, fy, '#ffffff', 0.025);
  for (let k = 0; k < 90; k++) {
    const x = p.rnd() * w;
    const y = p.rnd() * (fy - 20);
    // Sin estrellas detrás de los letreros de la derecha
    if (x > w / 2 - 40 && y < 60) continue;
    const c = k % 3 ? '#8a6ad0' : '#ffd98a';
    if (k % 6 === 0) p.r(x - 1, y, 3, 1, c, 0.55).r(x, y - 1, 1, 3, c, 0.55);
    else p.r(x, y, 1, 1, c, 0.5);
  }
  p.r(0, fy - 12, w, 12, '#251748').r(0, fy - 12, w, 1, '#e0a82e').r(0, fy - 10, w, 1, '#8a5a2e');
  for (let x = 4; x < w; x += 16) p.r(x, fy - 7, 12, 4, '#33205c');
  // Haz de los focos sobre la máquina
  for (const dx of [-46, 46]) for (let y = 14; y < fy + 14; y++) {
    const t = y / fy;
    const c = machineX + dx * (1 - t);
    p.r(c - 5 - t * 44, y, 10 + t * 88, 1, '#ffe9b0', 0.055);
  }
  // Tarima de madera en perspectiva
  for (let y = fy; y < h; y++) p.r(0, y, w, 1, mix('#a8643c', '#5a2f2c', (y - fy) / (h - fy)));
  for (let k = -40; k <= 40; k++) p.line(w / 2 + k * 14, fy, w / 2 + k * 30, h, '#4a2428');
  for (const y of [fy + 9, fy + 22, fy + 40]) p.r(0, y, w, 1, '#4a2428', 0.7);
  p.r(0, fy, w, 1, INK).r(0, fy + 1, w, 1, '#e0a070');
  // Podio redondo de la máquina
  const py = Math.round(h / 2 + (548 - DCY) / S);
  p.oval(machineX, py + 9, 66, 11, '#1a1230', 0.4);
  p.oval(machineX, py + 6, 62, 11, INK).oval(machineX, py + 5, 61, 10, '#7a2038').oval(machineX, py + 1, 61, 10, '#e0a82e').oval(machineX, py, 58, 9, '#c8344a').oval(machineX, py, 50, 7, '#d8505c');
  // Telones de los lados y bambalina
  for (const side of [0, 1]) {
    const cw = Math.max(26, Math.round(w / 2 - 480 / S) + 6);
    for (let x = 0; x < cw; x++) {
      const f = Math.sin((x / 7) * Math.PI);
      const c = f > 0.5 ? '#d8404e' : f > -0.2 ? '#b02c40' : '#7a1c34';
      const X = side ? w - 1 - x : x;
      const len = fy + 26 - Math.round(4 * Math.abs(Math.sin(x / 5)));
      p.r(X, 0, 1, len, c).r(X, len, 1, 2, '#e0a82e').r(X, len + 2, 1, 1, INK);
    }
    p.r(side ? w - cw - 1 : cw, 0, 1, fy + 22, INK);
    p.r(side ? w - cw : 0, Math.round(fy * 0.66), cw, 4, '#ffd34d').r(side ? w - cw : 0, Math.round(fy * 0.66) + 3, cw, 1, '#c9942c');
  }
  const n = Math.ceil(w / 30);
  for (let k = 0; k < n; k++) {
    const x = Math.round(((k + 0.5) * w) / n);
    const r = w / n / 2 + 1;
    for (let j = 0; j <= 13; j++) {
      const half = r * Math.sqrt(Math.max(0, 1 - (j / 14) ** 2));
      p.r(x - half, j, half * 2, 1, j > 11 ? '#e0a82e' : j < 3 ? '#7a1c34' : k % 2 ? '#c03448' : '#b02c40');
    }
    p.r(x - 1, 3, 1, 7, '#8a2038').r(x + 4, 3, 1, 6, '#8a2038').r(x - 6, 3, 1, 6, '#8a2038');
  }
}

/** Fondo de la pantalla del gacha. `machineX`: centro de la máquina (diseño). */
export function addGachaHall(scene: Phaser.Scene, machineX: number) {
  const w = Math.ceil(COVER_W / S / 2) * 2 + 2;
  const h = Math.ceil(COVER_H / S / 2) * 2 + 2;
  const key = pixTexture(scene, `gacha-hall-${w}`, w, h, 0, 0, (p) => paintHall(p, w, h, Math.round(w / 2 + (machineX - DCX) / S)));
  scene.add.image(DCX, DCY, key).setScale(S).setDepth(-10);
}

/** Rótulo con bombillas que corren por el borde. */
export function addMarquee(scene: Phaser.Scene, x: number, y: number, w: number, h: number, text: string) {
  const g = scene.add.graphics();
  const l = x - w / 2;
  const t = y - h / 2;
  const block = (i: number, c: number) => g.fillStyle(c, 1).fillRect(l + i + 6, t + i, w - 2 * i - 12, h - 2 * i).fillRect(l + i, t + i + 6, w - 2 * i, h - 2 * i - 12);
  g.fillStyle(0x14101f, 0.4).fillRect(l + 6, t + 8, w - 4, h);
  block(0, 0x1a1626);
  block(3, 0xe0a82e);
  block(6, 0x7a1c34);
  block(18, 0xc8344a);
  g.fillStyle(0xff8a80, 1).fillRect(l + 24, t + 18, w - 48, 3);
  scene.add.text(x, y, text, { fontFamily: FONT, fontSize: '40px', fontStyle: 'bold', color: '#fff6d8' }).setOrigin(0.5).setStroke('#5a1226', 8);
  const spots: [number, number][] = [];
  const nx = Math.round((w - 24) / 18);
  const ny = Math.max(1, Math.round((h - 24) / 18));
  for (let i = 0; i <= nx; i++) spots.push([l + 12 + (i * (w - 24)) / nx, t + 12]);
  for (let i = 1; i <= ny; i++) spots.push([l + w - 12, t + 12 + (i * (h - 24)) / ny]);
  for (let i = nx - 1; i >= 0; i--) spots.push([l + 12 + (i * (w - 24)) / nx, t + h - 12]);
  for (let i = ny - 1; i > 0; i--) spots.push([l + 12, t + 12 + (i * (h - 24)) / ny]);
  const b = scene.add.graphics();
  let k = 0;
  const draw = () => {
    b.clear();
    spots.forEach(([sx, sy], i) => {
      const on = (i + k) % 3 === 0;
      if (on) b.fillStyle(0xffd34d, 0.35).fillRect(sx - 6, sy - 6, 12, 12);
      b.fillStyle(on ? 0xfffbe0 : 0xd08a30, 1).fillRect(sx - 3, sy - 3, 6, 6);
    });
  };
  draw();
  if (!lowFx()) scene.time.addEvent({ delay: 220, loop: true, callback: () => { k++; draw(); } });
}

/** Marco escalonado con relieve: borde, cuerpo, filo de luz y canto inferior. */
export function drawPanel(g: G, x: number, y: number, w: number, h: number, body: number, edge = 0x1a1626, rim?: number) {
  const block = (i: number, c: number) => g.fillStyle(c, 1).fillRect(x + i + 4, y + i, w - 2 * i - 8, h - 2 * i).fillRect(x + i, y + i + 4, w - 2 * i, h - 2 * i - 8);
  block(0, edge);
  if (rim !== undefined) block(3, rim);
  block(rim === undefined ? 3 : 6, body);
  return g;
}

/**
 * Cartel con el color de una región o de una rareza: degradado a franjas, sol de rayos centrado en (sunX, sunY) —medido
 * desde su esquina— con una peana debajo, y marco dorado. Es una imagen (esquina en x, y): los rayos solo se pintan una vez.
 */
export function addPoster(scene: Phaser.Scene, x: number, y: number, w: number, h: number, color: number, sunX: number, sunY: number, spread = 1): Phaser.GameObjects.Image {
  const W2 = Math.round(w / 2);
  const H2 = Math.round(h / 2);
  const key = pixTexture(scene, `gacha-poster-${color}-${W2}x${H2}`, W2 + 4, H2 + 5, 0, 0, (p) => {
    const base = css(color);
    const [sx, sy] = [sunX / 2, sunY / 2];
    const block = (i: number, c: string) => p.r(i + 2, i, W2 - 2 * i - 4, H2 - 2 * i, c).r(i, i + 2, W2 - 2 * i, H2 - 2 * i - 4, c);
    p.r(3, 4, W2, H2, '#14101f', 0.4);
    block(0, INK);
    block(1, '#e0a82e');
    p.r(3, 1, W2 - 6, 1, '#fff0a8');
    block(3, INK);
    const [ix, iy, iw, ih] = [4, 4, W2 - 8, H2 - 8];
    for (let k = 0; k < ih; k++) p.r(ix, iy + k, iw, 1, mix(dark(base, 0.6), base, Math.floor((k / ih) * 10) / 10));
    const ray = lite(base, 0.4);
    const reach = 125 * spread;
    for (let a = 0; a < iw; a++) for (let b = 0; b < ih; b++) {
      const dx = ix + a - sx;
      const dy = iy + b - sy;
      const d = Math.hypot(dx, dy);
      if (d < reach && Math.floor(((Math.atan2(dy, dx) + Math.PI) / (Math.PI * 2)) * 24) % 2) p.r(ix + a, iy + b, 1, 1, ray, 0.5 * (1 - Math.floor((d / reach) * 8) / 8));
    }
    p.oval(sx, sy + 38 * spread, 40 * spread, 7 * spread, dark(base, 0.7), 0.6);
  });
  return scene.add.image(x, y, key).setOrigin(0).setScale(2);
}

export interface PixButtonLook { body: number; low: number; hi: number }
export const BTN_LOOK = {
  blue: { body: 0x3f8fe0, low: 0x245a9c, hi: 0x9fd0ff },
  gold: { body: 0xffc83a, low: 0xc07a1c, hi: 0xfff0a8 },
  grey: { body: 0x6a5f8c, low: 0x40375e, hi: 0xa89cc8 },
} as const satisfies Record<string, PixButtonLook>;

/** Botón de máquina recreativa, con canto. Elegido: marco blanco y dorado alrededor. */
export function drawPixButton(g: G, w: number, h: number, c: PixButtonLook, sel: boolean) {
  const x = -w / 2;
  const y = -h / 2;
  if (sel) drawPanel(g, x - 6, y - 6, w + 12, h + 12, 0xffffff, 0x1a1626);
  drawPanel(g, x, y, w, h, c.low);
  g.fillStyle(c.body, 1).fillRect(x + 7, y + 3, w - 14, h - 13).fillRect(x + 3, y + 7, w - 6, h - 17);
  g.fillStyle(c.hi, 1).fillRect(x + 7, y + 3, w - 14, 3).fillRect(x + 3, y + 7, 3, h - 20);
}
