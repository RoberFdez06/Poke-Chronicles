// Arte del gacha (supervisor): máquina de bolas pixel, una Poké Ball distinta por rareza y efectos de revelado.
// Todo se genera por código y se escala sin suavizar (NEAREST), como el resto del arte GBA del juego.
import Phaser from 'phaser';
import type { Rarity } from '../../data/gacha';
import { drawPixelGrid, type PixelIcon } from './icons';
import { lowFx } from '../theme';
import { type Pix, pokeball } from './pix';
import { pixTexture } from './pixTexture';

/** Poké Ball de cada rareza: Poké Ball, Super Ball, Ultra Ball, Ente Ball y Master Ball. */
export const RARITY_BALLS: Record<Rarity, PixelIcon> = {
  common: { desc: "Poké Ball (común)", palette: { "k": 0x18202c, "T": 0xe03838, "t": 0xc02828, "d": 0x901818, "W": 0xffffff, "w": 0xe4e4ec, "g": 0xb4b8c8 }, rows: [
      '................',
      '.....kkkkkk.....',
      '...kkTTTTttkk...',
      '..kTTWTTTTttdk..',
      '..kTWTTTTTTtdk..',
      '.kTTTTTTTTTTtdk.',
      '.kTTTTkkkkTTtdk.',
      '.kkkkkkWWkkkkkk.',
      '.kwwwwkkkkwwwgk.',
      '.kwwwwwwwwwwwgk.',
      '..kwwwwwwwwwgk..',
      '..kwwwwwwwwggk..',
      '...kkggggggkk...',
      '.....kkkkkk.....',
      '................',
      '................',
    ] },
  rare: { desc: "Super Ball (raro)", palette: { "k": 0x18202c, "T": 0x3a78d8, "t": 0x2a5cb0, "d": 0x1c3e80, "W": 0xffffff, "w": 0xe4e4ec, "g": 0xb4b8c8, "r": 0xe03838 }, rows: [
      '................',
      '.....kkkkkk.....',
      '...kkTTTTttkk...',
      '..kTrrTTTTrrdk..',
      '..kTrTTTTTTrdk..',
      '.kTrTTTTTTTTrdk.',
      '.kTTTTkkkkTTtdk.',
      '.kkkkkkWWkkkkkk.',
      '.kwwwwkkkkwwwgk.',
      '.kwwwwwwwwwwwgk.',
      '..kwwwwwwwwwgk..',
      '..kwwwwwwwwggk..',
      '...kkggggggkk...',
      '.....kkkkkk.....',
      '................',
      '................',
    ] },
  epic: { desc: "Ultra Ball (épico)", palette: { "k": 0x18202c, "T": 0x30303c, "t": 0x24242e, "d": 0x16161c, "W": 0xffffff, "w": 0xe4e4ec, "g": 0xb4b8c8, "y": 0xf2c230 }, rows: [
      '................',
      '.....kkkkkk.....',
      '...kkTTTTttkk...',
      '..kTTyTTTTytdk..',
      '..kTWyyyyyytdk..',
      '.kTTTyTTTTyTtdk.',
      '.kTTTTkkkkTTtdk.',
      '.kkkkkkWWkkkkkk.',
      '.kwwwwkkkkwwwgk.',
      '.kwwwwwwwwwwwgk.',
      '..kwwwwwwwwwgk..',
      '..kwwwwwwwwggk..',
      '...kkggggggkk...',
      '.....kkkkkk.....',
      '................',
      '................',
    ] },
  ultra: { desc: "Ente Ball (ultraente)", palette: { "k": 0x18202c, "T": 0x50b8e8, "t": 0x3090c8, "d": 0x1c6a98, "W": 0xffffff, "w": 0xe4e4ec, "g": 0xb4b8c8, "y": 0xf2e040 }, rows: [
      '................',
      '.....kkkkkk.....',
      '...kkTTyyttkk...',
      '..kTTWTyyTttdk..',
      '..kTWTTyyTTtdk..',
      '.kTTTTTyyTTTtdk.',
      '.kTTyTkkkkTytdk.',
      '.kkkkkkWWkkkkkk.',
      '.kwwwwkkkkwwwgk.',
      '.kwwwwwwwwwwwgk.',
      '..kwwwwwwwwwgk..',
      '..kwwwwwwwwggk..',
      '...kkggggggkk...',
      '.....kkkkkk.....',
      '................',
      '................',
    ] },
  legendary: { desc: "Master Ball (legendario)", palette: { "k": 0x18202c, "T": 0x8a48c8, "t": 0x6a30a8, "d": 0x4a1c80, "W": 0xffffff, "w": 0xe4e4ec, "g": 0xb4b8c8, "p": 0xf070b0, "m": 0xffffff }, rows: [
      '................',
      '.....kkkkkk.....',
      '...kkTTTTttkk...',
      '..kTTWmmTmttdk..',
      '..kpWTmTmmTtpk..',
      '.kTpTTTTTTTTpdk.',
      '.kTTTTkkkkTTtdk.',
      '.kkkkkkWWkkkkkk.',
      '.kwwwwkkkkwwwgk.',
      '.kwwwwwwwwwwwgk.',
      '..kwwwwwwwwwgk..',
      '..kwwwwwwwwggk..',
      '...kkggggggkk...',
      '.....kkkkkk.....',
      '................',
      '................',
    ] },
};

export const ballKey = (r: Rarity) => `gacha-ball-${r}`;
export const MACHINE_KEY = 'gacha-machine';
export const CRANK_KEY = 'gacha-crank';
/** Tamaño de la máquina en píxeles del dibujo (la escena la enseña a escala entera). */
export const MACHINE = { w: 100, h: 142, crankX: 77, crankY: 105, chuteX: 50, chuteY: 122 } as const;
/** Cúpula de cristal: centro y radio. */
const DOME = { x: 50, y: 48, r: 40 } as const;

const BALL_TOPS: Record<string, string> = { poke: '#e8434a', super: '#3a78d8', ultra: '#3a3a4c', ente: '#50b8e8', master: '#8a48c8' };

function drawMachine(p: Pix) {
  const { x: cx, y: cy, r } = DOME;
  // Cúpula: cristal azul noche con luz por dentro, para que las bolas resalten
  p.prop(() => {
    p.oval(cx, cy, r, r, '#c8d8f0').oval(cx, cy, r - 2, r - 2, '#18305e').oval(cx, cy - 2, r - 4, r - 6, '#234a88').oval(cx, cy - 8, r - 10, r - 16, '#2f66ac');
  });
  // Bolas apiladas: de atrás (oscuras) hacia delante
  const pile: [number, number, string][] = [
    [22, 50, 'poke'], [36, 46, 'ultra'], [50, 43, 'super'], [64, 46, 'poke'], [78, 51, 'master'],
    [17, 61, 'super'], [30, 58, 'poke'], [44, 55, 'ente'], [58, 55, 'poke'], [71, 59, 'ultra'], [83, 62, 'poke'],
    [25, 70, 'ultra'], [38, 68, 'poke'], [51, 67, 'master'], [64, 69, 'super'], [76, 71, 'poke'],
    [34, 79, 'super'], [47, 79, 'poke'], [60, 80, 'ente'], [70, 79, 'ultra'],
  ];
  p.ctx.save();
  p.ctx.beginPath();
  p.ctx.arc(cx, cy, r - 2, 0, Math.PI * 2);
  p.ctx.clip();
  pile.forEach(([x, y, k], i) => {
    pokeball(p, x, y, 8, BALL_TOPS[k]);
    if (i < 5) p.oval(x, y, 8, 8, '#18305e', 0.35);
  });
  p.r(0, 84, 100, 8, '#101f42', 0.6);
  p.ctx.restore();
  // Reflejos del cristal
  for (let k = 0; k < 16; k++) {
    const a = Math.PI * (1.02 + k * 0.021);
    p.r(cx + Math.cos(a) * 33, cy + Math.sin(a) * 33, 3, 3, '#ffffff', 0.75);
  }
  p.r(24, 18, 5, 3, '#ffffff', 0.85).r(82, 60, 2, 9, '#bfe0ff', 0.6).r(80, 69, 2, 4, '#bfe0ff', 0.5);
  // Tapa con corona
  p.prop(() => {
    p.box(34, 6, 32, 5, '#c8344a').box(39, 2, 22, 5, '#e8505b').box(46, -1, 8, 4, '#ffd34d');
  });
  // Collar dorado con el hueco de las bombillas
  p.prop(() => p.box(13, 84, 74, 9, '#e0a82e').r(15, 86, 70, 5, '#7a4a18'));
  // Cuerpo: rojo, con cantos y panel crema
  p.prop(() => {
    for (let j = 0; j < 40; j++) p.r(16 - Math.floor(j / 8), 93 + j, 68 + Math.floor(j / 8) * 2, 1, j < 2 ? '#ff8a80' : j > 35 ? '#8a1c30' : '#d23a48');
    p.r(16, 94, 3, 34, '#f0707a').r(82, 94, 3, 36, '#a02438');
    p.box(20, 97, 26, 16, '#fff0d2').box(23, 100, 20, 7, '#33263a').r(26, 103, 14, 2, '#ffd34d').r(24, 109, 18, 2, '#c99a5c');
    p.box(64, 95, 25 - 2, 20, '#e0a82e').r(66, 97, 19, 15, '#b57a1c');
    p.box(33, 110, 34, 21, '#e0a82e').r(36, 113, 28, 16, '#1c1428').r(36, 113, 28, 4, '#0e0a18').oval(50, 127, 12, 2, '#4a3a66');
  });
  // Zócalo
  p.prop(() => p.box(8, 132, 84, 5, '#e0a82e').box(12, 137, 14, 4, '#33263a').box(74, 137, 14, 4, '#33263a'));
}

function drawCrank(p: Pix) {
  // Rueda de 21 px con asa (gira alrededor del centro)
  p.prop(() => {
    p.oval(0, 0, 9, 9, '#c9942c').oval(-1, -1, 7, 7, '#ffe07a').oval(0, 0, 4, 4, '#c9942c');
    p.box(-2, -9, 5, 18, '#f4f2ea').oval(0, 0, 2, 2, '#e8434a');
  });
}

/** Crea (una vez) las texturas de la máquina, la manivela y las cinco Poké Balls. */
export function bakeGachaArt(scene: Phaser.Scene) {
  const bake = (key: string, w: number, h: number, draw: (g: Phaser.GameObjects.Graphics) => void) => {
    if (scene.textures.exists(key)) return;
    const g = scene.make.graphics({}, false);
    draw(g);
    g.generateTexture(key, w, h);
    g.destroy();
    scene.textures.get(key).setFilter(Phaser.Textures.FilterMode.NEAREST);
  };
  pixTexture(scene, MACHINE_KEY, MACHINE.w, MACHINE.h, 0, 0, drawMachine);
  pixTexture(scene, CRANK_KEY, 23, 23, 11, 11, drawCrank);
  (Object.keys(RARITY_BALLS) as Rarity[]).forEach((r) => bake(ballKey(r), 16, 16, (g) => drawPixelGrid(g, RARITY_BALLS[r])));
}

/**
 * Vida en reposo de la máquina (encima de su imagen): un brillo que cruza la cúpula de cristal, bombillas que
 * corren por la franja dorada y la ranura de tickets que parpadea. Un solo Graphics que sigue a la máquina
 * (aunque flote o tiemble); se borra solo al destruirla. Con efectos bajos queda una sola pose quieta.
 */
export function addMachineIdle(scene: Phaser.Scene, machine: Phaser.GameObjects.Image, s: number) {
  const g = scene.add.graphics().setDepth(machine.depth + 0.01);
  let k = 0;
  const p = (ox: number, oy: number, c: number, x: number, y: number, w = 1, h = 1, a = 1) =>
    g.fillStyle(c, a).fillRect(ox + x * s, oy + y * s, w * s, h * s);
  const draw = () => {
    g.clear();
    const ox = Math.round(machine.x - (MACHINE.w * s) / 2);
    const oy = Math.round(machine.y - (MACHINE.h * s) / 2);
    // Brillo diagonal que cruza la cúpula cada ~4 s (recortado al círculo del cristal)
    const t = k % 44;
    const R = DOME.r - 3;
    if (t < 20) {
      const bx = 2 + t * 5;
      for (let y = -R; y <= R; y++) {
        const half = Math.floor(Math.sqrt(R * R - y * y));
        const x = Math.round(bx - y * 0.55);
        for (let i = 0; i < 6; i++) {
          const xx = x + i;
          if (xx > DOME.x - half && xx < DOME.x + half) p(ox, oy, 0xffffff, xx, DOME.y + y, 1, 1, i === 1 || i === 2 ? 0.3 : 0.14);
        }
      }
    }
    // Bombillas que corren por el collar
    for (let i = 0; i < 9; i++) {
      const on = (i + Math.floor(k / 3)) % 3 === 0;
      if (on) p(ox, oy, 0xffd34d, 17 + i * 8 - 1, 86, 5, 5, 0.35);
      p(ox, oy, on ? 0xfffbe0 : 0xc98a2c, 17 + i * 8, 87, 3, 3);
    }
    // Ranura de tickets: luz que respira
    p(ox, oy, 0xfff6b0, 26, 103, 14, 2, 0.2 + 0.6 * Math.abs(Math.sin(k * 0.18)));
  };
  draw();
  if (lowFx()) return g;
  const ev = scene.time.addEvent({ delay: 90, loop: true, callback: () => {
    if (!machine.active || !g.active) { ev.remove(); if (g.active) g.destroy(); return; }
    g.setDepth(machine.depth + 0.01);
    k++;
    draw();
  } });
  g.once(Phaser.GameObjects.Events.DESTROY, () => ev.remove());
  return g;
}

/** Rayos de luz que giran detrás de (x, y), del color de la rareza. Devuelve el objeto para destruirlo. */
export function addRays(scene: Phaser.Scene, x: number, y: number, color: number, radius: number, count = 12) {
  const g = scene.add.graphics({ x, y });
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const b = a + Math.PI / count / 1.6;
    g.fillStyle(color, i % 2 ? 0.35 : 0.55);
    g.fillTriangle(0, 0, Math.cos(a) * radius, Math.sin(a) * radius, Math.cos(b) * radius, Math.sin(b) * radius);
  }
  scene.tweens.add({ targets: g, angle: 360, duration: 9000, repeat: -1 });
  g.setScale(0);
  scene.tweens.add({ targets: g, scale: 1, duration: 380, ease: 'Back.easeOut' });
  return g;
}

/** Ráfaga de píxeles de colores que salen desde (x, y). */
export function addBurst(scene: Phaser.Scene, x: number, y: number, colors: number[], count = 28, size = 8, dist = 260) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const d = dist * (0.5 + Math.random() * 0.5);
    const r = scene.add.rectangle(x, y, size, size, colors[i % colors.length]).setDepth(40);
    scene.tweens.add({
      targets: r, x: x + Math.cos(a) * d, y: y + Math.sin(a) * d + 40, alpha: 0, angle: 180,
      duration: 700 + Math.random() * 500, ease: 'Cubic.easeOut', onComplete: () => r.destroy(),
    });
  }
}
