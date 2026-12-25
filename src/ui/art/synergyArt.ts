// Arte pixel de las sinergias que transforman: lunas/chispas orbitales, llamas y cristales del rastro, insignia de
// «Sinergia» (dos anillos enlazados con estrella), aura de lucha, aspecto de las transformaciones y el destello al
// descubrir una. Con lowFx() se dibuja la versión simple.
import Phaser from 'phaser';
import { pixOval } from '../theme';
import { drawPixelGrid, type PixelIcon } from './icons';
import { lick } from './beamArt';
import { arc, boltLine, cloud, GPen, rnd, slim, strip, TAU, TPen } from './cel';
import { drawMotif } from './motifArt';
import { rampFor, RAMPS } from './pixelPalette';
import { pixFlash, pixRing, pixSpokes } from './pixelFx';
import { darkOf, lightOf } from './tint';

const K = 0x18202c;

const ORB: PixelIcon = {
  desc: 'Esfera orbital',
  palette: { k: K, c: 0xffffff, l: 0xffffff, d: 0x000000 },
  rows: ['..kkkk..', '.kllcck.', 'kllccccd', 'klcccccd', 'kccccccd', 'kcccccdd', '.kccddk.', '..kkkk..'],
};
const FLAME: PixelIcon = {
  desc: 'Llama del rastro',
  palette: { k: K, r: 0xd8401c, o: 0xff8a2a, y: 0xffe066, w: 0xfff8d0 },
  rows: ['...k....', '..kok...', '..kork..', '.korrok.', '.kroyrk.', 'kroyyork', 'kryywyrk', '.kkkkkk.'],
};
const ICE: PixelIcon = {
  desc: 'Cristal del rastro helado',
  palette: { k: 0x2a4a6a, b: 0x7ad0f0, l: 0xd8f4ff, w: 0xffffff },
  rows: ['...kk...', '..kwlk..', '.kwlbbk.', 'kwlbbbbk', 'klbbbbbk', '.kbbbbk.', '..kbbk..', '...kk...'],
};
/** Insignia de sinergia: dos anillos enlazados y una estrella encima. */
export const SYNERGY_BADGE: PixelIcon = {
  desc: 'Sinergia',
  palette: { k: K, y: 0xffd34d, Y: 0xfff3a8, p: 0xe060a0, b: 0x5aa8ff },
  rows: [
    '.....kk.....',
    '....kYyk....',
    '.kkkyYYykkk.',
    '..kyyyyyyk..',
    '...kyyyyk...',
    '..kyk..kyk..',
    '.kkkk.kkkk..',
    'kppkkbkkbbk.',
    'kp.kbpk.b.k.',
    'kp.kbpk.b.k.',
    'kppkkbkkbbk.',
    '.kkkk.kkkk..',
  ],
};
/** Libro de sinergias (icono para el menú). */
export const SYNERGY_BOOK: PixelIcon = {
  desc: 'Libro de sinergias',
  palette: { k: K, r: 0x8a2a3a, R: 0xc84a5a, p: 0xf0e8d0, y: 0xffd34d },
  rows: [
    '.kkkkkkkkkk.',
    'kRRRRRRRRRpk',
    'kRrrrrrrrRpk',
    'kRryyyyyrRpk',
    'kRryRRRyrRpk',
    'kRryyyyyrRpk',
    'kRrrrrrrrRpk',
    'kRrryyyrrRpk',
    'kRrrrrrrrRpk',
    'kRRRRRRRRRpk',
    'krrrrrrrrrrk',
    '.kkkkkkkkkk.',
  ],
};

const bake = (scene: Phaser.Scene, key: string, icon: PixelIcon) => {
  if (scene.textures.exists(key)) return key;
  const g = scene.make.graphics({}, false);
  drawPixelGrid(g, icon);
  g.generateTexture(key, icon.rows[0].length, icon.rows.length);
  g.destroy();
  scene.textures.get(key).setFilter(Phaser.Textures.FilterMode.NEAREST);
  return key;
};

/** Textura de una esfera orbital de ese color (luna, chispa, alma). */
export function orbTexture(scene: Phaser.Scene, color: number): string {
  return bake(scene, `syn-orb-${color.toString(16)}`, { ...ORB, palette: { k: K, c: color, l: lightOf(color), d: darkOf(color) } });
}
export const flameTexture = (scene: Phaser.Scene) => bake(scene, 'syn-flame', FLAME);
export const iceTexture = (scene: Phaser.Scene) => bake(scene, 'syn-ice', ICE);
export const badgeTexture = (scene: Phaser.Scene) => bake(scene, 'syn-badge', SYNERGY_BADGE);
export const bookTexture = (scene: Phaser.Scene) => bake(scene, 'syn-book', SYNERGY_BOOK);

/** Dibuja la insignia de sinergia en una Graphics (listas, pausa…). */
export function drawSynergyBadge(g: Phaser.GameObjects.Graphics, x: number, y: number, u = 2) {
  drawPixelGrid(g, SYNERGY_BADGE, x, y, u);
}


/** Aura de lucha en el suelo, alrededor del jugador: aro que gira con llamas cortas. Redibujar cada pocos frames. */
export function drawAura(g: Phaser.GameObjects.Graphics, x: number, y: number, r: number, color: number, t: number, low: boolean) {
  const R = rampFor(color);
  const p = new GPen(g.clear());
  p.ball(x, y, r, r * 0.65, R[3], 0.3);
  for (let i = 0; i < 6; i++) {
    const a = t / 900 + (i / 6) * TAU;
    arc(p, x, y, r, r * 0.65, 3.4, R[1], a, a + 0.82);
    arc(p, x, y, r, r * 0.65, 1.9, i % 2 ? R[4] : R[5], a, a + 0.8);
  }
  if (low) return;
  const at = Array.from({ length: 11 }, (_, i) => (i / 11) * TAU - t / 700).sort((u, v) => Math.sin(u) - Math.sin(v));
  at.forEach((a, i) => lick(p, x + Math.cos(a) * r, y + Math.sin(a) * r * 0.65 + 2, -Math.PI / 2, 15 + 6 * Math.sin(t / 110 + i * 2), 4.2, R, t * 0.018 + i, 4));
}

/**
 * Aspecto de la transformación alrededor del jugador (llamas que suben, descargas o niebla espectral según la sinergia)
 * y la corona encima. Redibujar cada pocos frames.
 */
export function drawTransformLook(g: Phaser.GameObjects.Graphics, id: string, x: number, y: number, color: number, glow: number, t: number, low: boolean) {
  const R = rampFor(color);
  const p = new GPen(g.clear());
  const around = (n: number, rx: number, ry: number) => Array.from({ length: n }, (_, i) => { const a = (i / n) * TAU; return { a, i, x: x + Math.cos(a) * rx, y: y + 6 + Math.sin(a) * ry }; }).sort((u, v) => u.y - v.y);
  if (low) {
    arc(p, x, y + 20, 42, 26, 2.4, R[4]);
  } else if (id === 'fuego-sagrado') {
    for (const q of around(15, 38, 34)) lick(p, q.x, q.y + 6, -Math.PI / 2 + Math.cos(q.a) * 0.25, 30 + 12 * Math.sin(t / 95 + q.i * 1.7), 8, R, t * 0.02 + q.i, 5);
  } else if (id === 'tormenta-eterna') {
    const s = Math.floor(t / 60) * 7;
    const pts = around(9, 44, 50);
    const arcs = pts.filter((q) => rnd(s + q.i) > 0.35).map((q) => boltLine(q.x, q.y, x + Math.cos(q.a + 0.75) * 48, y + 6 + Math.sin(q.a + 0.75) * 54, 7, s + q.i, 2.8, 0.5));
    for (const [w, c] of [[2, R[2]], [1.2, R[4]], [0.5, 0xffffff]] as const) for (const b of arcs) strip(p, slim(b, w), c);
  } else {
    cloud(p, around(13, 40, 36).map((q) => ({ x: q.x + Math.cos(q.a) * ((t / 26 + q.i * 9) % 18), y: q.y + 10 - ((t / 26 + q.i * 9) % 18), r: 11 * (1 - ((t / 26 + q.i * 9) % 18) / 22), h: 0.6 })), R, -0.3, -0.5);
    for (const q of around(6, 46, 40)) drawMotif(p, 'espectros', 'ghost', q.x, q.y - 8 + Math.sin(t / 240 + q.i) * 5, 7, -Math.PI / 2, Math.floor(t / 90) + q.i, q.i, R);
  }
  // Corona de oro con gemas
  const G = RAMPS.voltio;
  const q = new TPen(p, x, y - 62 + Math.sin(t / 300) * 2);
  for (const [k, lo] of [[1.18, 0], [1, 3]] as const) {
    strip(q, [[-14 * k, 5, 5 * k], [14 * k, 5, 5 * k]], G[lo]);
    for (const [dx, h] of [[-12, 13], [0, 18], [12, 13]] as const) q.tri(dx * k - 6 * k, 3, dx * k + 6 * k, 3, dx * k, 3 - h * k, G[lo]);
  }
  strip(q, [[-13, 2.6, 1.3], [13, 2.6, 1.3]], G[5]);
  strip(q, [[-13, 8.6, 1.4], [13, 8.6, 1.4]], G[1]);
  for (const [dx, h] of [[-12, 10], [0, 15], [12, 10]] as const) { q.ball(dx, 3 - h, 2.6, 2.6, dx ? glow : 0xffffff); }
  q.ball(0, 5.6, 3.2, 2.6, RAMPS.sangre[3]);
}

/** Destello al descubrir una sinergia: anillo, rayos de estrella e insignia que sube sobre el jugador. */
export function discoveryBurst(scene: Phaser.Scene, x: number, y: number, color: number, low: boolean, transform = false) {
  const tex = badgeTexture(scene);
  const badge = scene.add.image(x, y - 70, tex).setScale(low ? 3 : 1).setDepth(12);
  if (low) {
    scene.time.delayedCall(900, () => badge.destroy());
    return;
  }
  pixRing(scene, x, y, transform ? 160 : 110, color, 520, 11);
  if (transform) scene.time.delayedCall(160, () => pixRing(scene, x, y, 220, lightOf(color), 600, 11));
  pixSpokes(scene, x, y, 26, transform ? 190 : 130, 12, color, 520, 11);
  pixFlash(scene, x, y, 70, color, 320, 11);
  scene.tweens.add({ targets: badge, scale: { from: 1, to: 3.4 }, y: y - 96, duration: 380, ease: 'Back.easeOut' });
  scene.tweens.add({ targets: badge, alpha: 0, delay: 900, duration: 300, onComplete: () => badge.destroy() });
}

/** Onda de Represalia: anillo grueso que se abre. */
export function retaliateWave(scene: Phaser.Scene, x: number, y: number, r: number, low: boolean) {
  if (low) {
    const c = pixOval(scene.add.graphics().setDepth(7).fillStyle(0xffd34d, 0.18), x, y, r * 2, r * 1.4, 4);
    scene.time.delayedCall(180, () => c.destroy());
    return;
  }
  pixRing(scene, x, y, r, 0xffd34d, 340, 8, 0.7);
  pixRing(scene, x, y, r * 0.7, 0xff8a3a, 280, 8, 0.7);
}
