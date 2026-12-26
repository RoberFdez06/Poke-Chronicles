// Arte de las salas secretas: el camión aparcado, la figura rota de MissingNo. (ruido de colores, dibujo propio) y el
// destello de «error» de pantalla.
import Phaser from 'phaser';
import { lowFx, pixOval } from '../theme';
import { dark, INK, lite, type Pix } from './pix';
import { pixTexture } from './pixTexture';

const Q = 2;

function truck(p: Pix) {
  const BLUE = '#3a6ad0';
  p.prop(() => {
    // Caja de madera con lonas y su tope
    p.box(-37, -33, 44, 25, '#f2efe4').r(-37, -33, 44, 3, '#ffffff').r(-37, -11, 44, 3, '#c4c2cc');
    for (let x = -30; x < 6; x += 8) p.r(x, -29, 1, 18, '#d4d0c8').r(x + 1, -29, 1, 18, '#ffffff');
    p.r(-37, -22, 44, 4, '#e8434a').r(-37, -22, 44, 1, '#ff8a80').r(-34, -31, 2, 2, '#8a94a8').r(2, -31, 2, 2, '#8a94a8');
    // Cabina con la luna inclinada
    for (let j = 0; j < 14; j++) p.r(8, -36 + j, 12 + j * 0.55, 1, BLUE);
    p.r(8, -22, 27, 15, BLUE).r(8, -36, 12, 2, lite(BLUE, 0.45)).r(20, -22, 15, 2, lite(BLUE, 0.45)).r(8, -10, 27, 3, dark(BLUE)).r(8, -36, 1, 29, lite(BLUE, 0.2));
    for (let j = 0; j < 10; j++) p.r(12, -33 + j, 8 + j * 0.5, 1, j < 1 ? INK : '#8ad4f8');
    p.line(13, -26, 18, -31, '#ffffff', 2).r(11, -33, 1, 11, INK).r(11, -23, 14, 1, INK);
    p.r(12, -19, 1, 10, dark(BLUE, 0.4)).r(22, -19, 1, 10, dark(BLUE, 0.4)).r(14, -17, 4, 1, '#e8ecf8');
    // Retrovisor, rejilla, faro y parachoques
    p.box(24, -30, 3, 5, '#5a6480').r(33, -17, 3, 5, '#ffe066').r(33, -17, 1, 5, '#fffbe0').r(29, -14, 3, 1, dark(BLUE, 0.5)).r(29, -12, 3, 1, dark(BLUE, 0.5));
    p.box(-39, -8, 78, 4, '#8a94a8').r(-38, -8, 76, 1, '#d8deec').r(-39, -12, 2, 3, '#ff5a4a');
  }, [0, 0, 42]);
  for (const x of [-25, 22]) p.prop(() => {
    p.oval(x, -5, 7, 7, '#2a2834').oval(x, -5, 5, 5, '#48465a').oval(x, -5, 3, 3, '#c0c6d8').r(x - 1, -7, 2, 1, '#ffffff');
    for (const [dx, dy] of [[-2, 0], [2, 0], [0, -2], [0, 2]]) p.r(x + dx, -5 + dy, 1, 1, '#6a7088');
  });
}

/** Camioneta de reparto aparcada (unas 160 × 80 unidades). (x, y) = centro de la base. */
export function drawTruck(sc: Phaser.Scene, x: number, y: number) {
  const body = sc.add.image(0, 0, pixTexture(sc, 'camion', 90, 52, 44, 44, truck)).setOrigin(44 / 90, 44 / 52).setScale(Q);
  const fx = sc.add.graphics();
  const c = sc.add.container(x, y, [body, fx]).setDepth(2);
  if (lowFx()) return c;
  // Motor al ralentí: la carrocería tiembla, el faro alumbra y salen bocanadas por el escape
  let k = 0;
  const ev = sc.time.addEvent({ delay: 90, loop: true, callback: () => {
    k++;
    body.y = k % 4 < 2 ? 0 : -1;
    fx.clear();
    if (k % 24 < 21) for (let i = 0; i < 12; i++) fx.fillStyle(0xfff6c0, 0.26 * (1 - i / 12)).fillRect((36 + i * 2) * Q, (-16 - i * 0.5) * Q, 2 * Q, (4 + i) * Q);
    for (let i = 0; i < 5; i++) {
      const t = ((k + i * 5) % 25) / 25;
      const r = 2 + t * 6;
      pixOval(fx.fillStyle(0xe4e8f0, 0.62 * (1 - t)), Math.round(-42 - t * 13) * Q, Math.round(-4 - t * 14 + Math.sin(k / 5 + i)) * Q, r * Q * 1.5, undefined, Q);
    }
  } });
  c.once(Phaser.GameObjects.Events.DESTROY, () => ev.remove());
  return c;
}

/** Figura rota: ruido de colores que cambia a saltos, con franjas que se corren y su eco en cian y magenta. */
export function drawGlitchFigure(sc: Phaser.Scene, x: number, y: number) {
  const g = sc.add.graphics();
  const c = sc.add.container(x, y, [g]).setDepth(2);
  const P = 4;
  const [cols, rows] = [14, 24];
  const pal = [0x18202c, 0x18202c, 0xf8f8f8, 0x9a9aa8, 0x5a5a68, 0xd85ab0, 0x5ad8c8, 0xe8c040];
  const draw = () => {
    g.clear();
    pixOval(g.fillStyle(0x05060e, 0.35), 0, 3, cols * P * 1.3, 16, P);
    const shift = Array.from({ length: rows }, () => 0);
    for (let n = 0; n < 3; n++) {
      const [from, by] = [Math.floor(Math.random() * rows), Math.floor(Math.random() * 7) - 3];
      for (let j = from; j < Math.min(rows, from + 2 + Math.random() * 4); j++) shift[j] = by;
    }
    for (let j = 0; j < rows; j++) {
      const half = 3 + Math.round(4 * Math.abs(Math.sin(j * 0.55 + 1)) * (j < 5 ? j / 5 : 1));
      const top = -(rows - j) * P;
      g.fillStyle(0x3affe0, 0.45).fillRect((-half - 1 + shift[j]) * P, top, P, P);
      g.fillStyle(0xff3aa0, 0.45).fillRect((half + shift[j]) * P, top, P, P);
      for (let i = -half; i < half; i++) {
        const v = Math.random();
        if (v < 0.06) continue;
        g.fillStyle(i === -half || i === half - 1 ? pal[0] : pal[Math.floor(Math.random() * pal.length)], 1).fillRect((i + shift[j]) * P, top, P, P);
      }
      if (j % 3 === 0) g.fillStyle(0x000000, 0.25).fillRect((-half + shift[j]) * P, top, half * 2 * P, P / 2);
    }
  };
  draw();
  if (lowFx()) return c;
  const ev = sc.time.addEvent({ delay: 130, loop: true, callback: draw });
  c.once(Phaser.GameObjects.Events.DESTROY, () => ev.remove());
  return c;
}

/** Pantalla "rota" un momento: franjas y bloques de colores sobre la cámara y un temblor. */
export function glitchFlash(sc: Phaser.Scene, cx: number, cy: number, w: number, h: number) {
  const g = sc.add.graphics().setDepth(40);
  let n = 0;
  const ev = sc.time.addEvent({
    delay: 60,
    repeat: 9,
    callback: () => {
      g.clear();
      n++;
      if (n >= 10) return g.destroy();
      for (let k = 0; k < 14; k++) {
        const bw = 20 + Math.random() * w * 0.4;
        const bh = 4 + Math.random() * 30;
        const col = [0xff3a8a, 0x3affd8, 0xffffff, 0x000000, 0xe8c040][Math.floor(Math.random() * 5)];
        g.fillStyle(col, 0.35 + Math.random() * 0.4).fillRect(cx - w / 2 + Math.random() * w, cy - h / 2 + Math.random() * h, bw, bh);
      }
    },
  });
  sc.cameras.main.shake(400, 0.006);
  return ev;
}
