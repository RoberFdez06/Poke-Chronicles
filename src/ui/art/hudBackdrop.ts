// Fondo temático de los laterales de la partida (lo que queda fuera de la sala): color y textura del bioma, motivos
// en pixel art (hojas, cristales, olas, lava, ladrillos, nieve…) y un marco de metal alrededor de la sala.
// Se dibuja una vez por piso; la única animación son unas pocas motas (copos, ascuas, hojas…) y se quita con lowFx.
import Phaser from 'phaser';
import { GAME_VIEW, H, W } from '../layout';
import { mix, MOTIFS, type HudTheme } from './hudTheme';

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Dibuja un motivo 8×8 de hudTheme.ts con píxel `p`. */
export function drawMotif(g: Phaser.GameObjects.Graphics, t: HudTheme, x: number, y: number, p: number, alpha: number, flip = false) {
  const rows = MOTIFS[t.motif];
  const col: Record<string, number> = { a: t.motifCols[0], b: t.motifCols[1], c: t.motifCols[2] };
  rows.forEach((row, ry) => {
    for (let rx = 0; rx < 8; rx++) {
      const c = col[row[flip ? 7 - rx : rx]];
      if (c !== undefined) g.fillStyle(c, alpha).fillRect(x + rx * p, y + ry * p, p, p);
    }
  });
}

/** Rectángulos de pantalla que quedan fuera de la sala (todo el fondo cae dentro de ellos). */
export function strips() {
  const gv = GAME_VIEW;
  return [
    { x: 0, y: 0, w: gv.x, h: H },
    { x: gv.x + gv.w, y: 0, w: W - gv.x - gv.w, h: H },
    { x: gv.x, y: 0, w: gv.w, h: gv.y },
    { x: gv.x, y: gv.y + gv.h, w: gv.w, h: H - gv.y - gv.h },
  ];
}

/** Azul noche teñido con el color del bioma. */
const wallBase = (t: HudTheme) => mix(mix(t.bg, t.accent, 0.12), 0x1a2246, 0.62);
/** Lo que queda fuera de las columnas en pantallas muy anchas: el tono de fondo del muro. */
export const wallShade = (t: HudTheme) => mix(wallBase(t), 0x05060f, 0.72);

/** Muro de sillares en azul noche, teñido con el color del bioma, y un marco de metal alrededor de la sala. */
export function drawHudBackdrop(g: Phaser.GameObjects.Graphics, t: HudTheme, seed = 1) {
  g.clear();
  const r = rng(seed ^ 0x51ed);
  const base = wallBase(t);
  const [ink, low, mid, lit, top] = [mix(base, 0x05060f, 0.72), mix(base, 0x05060f, 0.42), mix(base, 0x05060f, 0.18), base, mix(base, 0xffffff, 0.16)];
  const [bw, bh, u] = [48, 24, 3];
  for (const s of strips()) {
    g.fillStyle(ink, 1).fillRect(s.x, s.y, s.w, s.h);
    // Los sillares casan entre franjas: se cuentan desde la esquina de la pantalla
    for (let j = Math.floor(s.y / bh); j * bh < s.y + s.h; j++) for (let i = Math.floor(s.x / bw) - 1; i * bw < s.x + s.w; i++) {
      const v = Math.imul((i + 40) * 73856093 ^ (j + 9) * 19349663, 83492791) >>> 0;
      const q = (v >>> 8) % 100;
      const box = (dx: number, dy: number, w: number, h: number, c: number) => {
        const x0 = Math.max(s.x, i * bw + (j % 2) * (bw / 2) + dx);
        const x1 = Math.min(s.x + s.w, i * bw + (j % 2) * (bw / 2) + dx + w);
        const y0 = Math.max(s.y, j * bh + dy);
        const y1 = Math.min(s.y + s.h, j * bh + dy + h);
        if (x1 > x0 && y1 > y0) g.fillStyle(c, 1).fillRect(x0, y0, x1 - x0, y1 - y0);
      };
      const face = q < 22 ? low : q > 88 ? lit : mid;
      box(u, u, bw - u, bh - u, face);
      box(u, u, bw - u, u, q > 60 ? top : lit);
      box(u, u * 2, u, bh - u * 3, lit);
      box(u, bh - u, bw - u, u, ink);
      box(bw - u, u * 2, u, bh - u * 3, low);
      // Muescas y grietas sueltas
      for (let k = 0; k < 3; k++) if ((v >>> (k * 5)) % 7 < 2) box(u * (2 + ((v >>> (k * 4)) % 12)), u * (3 + ((v >>> (k * 3 + 2)) % 3)), u * (1 + (k % 2)), u, k ? low : top);
    }
  }
  // El motivo del bioma, tallado aquí y allá
  for (const s of strips().slice(0, 2)) for (let y = s.y + 20; y < s.y + s.h - 40; y += 96) for (let x = s.x + 12; x < s.x + s.w - 32; x += 84) if (r() < 0.5) drawMotif(g, t, x + Math.floor(r() * 16) * 3, y + Math.floor(r() * 16) * 3, 3, 0.4, r() < 0.5);
  // Marco de la sala
  const gv = GAME_VIEW;
  const E = [0x2c3668, 0x4c5c98, 0x7c92cc, 0xb4c6f4, 0xf0f6ff];
  const ring = (i: number, w: number, hi: number, lo: number) => {
    g.fillStyle(hi, 1).fillRect(gv.x - i, gv.y - i, gv.w + 2 * i, w).fillRect(gv.x - i, gv.y - i, w, gv.h + 2 * i);
    g.fillStyle(lo, 1).fillRect(gv.x - i, gv.y + gv.h + i - w, gv.w + 2 * i, w).fillRect(gv.x + gv.w + i - w, gv.y - i, w, gv.h + 2 * i);
  };
  ring(18, 3, 0x05060f, 0x05060f);
  ring(15, 3, E[3], E[1]);
  ring(12, 6, E[2], E[2]);
  ring(6, 3, E[1], E[3]);
  ring(3, 3, 0x05060f, 0x05060f);
  // Remaches: gemas del color del bioma en las esquinas y a mitad de los lados
  for (const [x, y] of [[gv.x - 9, gv.y - 9], [gv.x + gv.w + 9, gv.y - 9], [gv.x - 9, gv.y + gv.h + 9], [gv.x + gv.w + 9, gv.y + gv.h + 9], [gv.x - 9, gv.y + gv.h / 2], [gv.x + gv.w + 9, gv.y + gv.h / 2], [gv.x + gv.w / 2, gv.y - 9], [gv.x + gv.w / 2, gv.y + gv.h + 9]]) {
    g.fillStyle(0x05060f, 1).fillRect(x - 12, y - 9, 24, 18).fillRect(x - 9, y - 12, 18, 24);
    g.fillStyle(E[3], 1).fillRect(x - 9, y - 6, 18, 12).fillRect(x - 6, y - 9, 12, 18);
    g.fillStyle(mix(t.accent, 0x05060f, 0.35), 1).fillRect(x - 6, y - 6, 12, 12);
    g.fillStyle(t.accent, 1).fillRect(x - 6, y - 6, 9, 9);
    g.fillStyle(0xffffff, 1).fillRect(x - 6, y - 6, 3, 3);
  }
  return g;
}

/**
 * Motas que se mueven por los laterales (copos que caen, ascuas que suben, hojas…). Pocas y con tweens: no redibuja
 * nada. `add` las mete en la capa del HUD por debajo de los paneles. Con lowFx no hay ninguna.
 */
export function addHudAmbient(scene: Phaser.Scene, t: HudTheme, add: (o: Phaser.GameObjects.GameObject) => void, low: boolean) {
  if (low) return;
  const r = rng(0xa11ce);
  const up = t.motif === 'lava' || t.motif === 'swamp' || t.motif === 'crystal';
  const gv = GAME_VIEW;
  for (let i = 0; i < 14; i++) {
    const left = i % 2 === 0;
    const x = left ? 8 + r() * (gv.x - 16) : gv.x + gv.w + 8 + r() * (W - gv.x - gv.w - 16);
    const size = t.motif === 'snow' || t.motif === 'cloud' ? 4 : t.motif === 'leaf' ? 6 : 3;
    const dot = scene.add.rectangle(x, up ? H + 10 : -10, size, size, t.motifCols[i % 3 === 0 ? 2 : 0], 0.7).setDepth(-1);
    add(dot);
    const dur = 9000 + r() * 9000;
    scene.tweens.add({
      targets: dot,
      y: up ? -10 : H + 10,
      x: x + (r() - 0.5) * 60,
      alpha: { from: 0.75, to: 0.15 },
      duration: dur,
      delay: r() * dur,
      repeat: -1,
    });
  }
}
