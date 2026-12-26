// Arte de los Pokémon oscuros: sombra viva a los pies, humo morado y negro que sube por detrás y motas que giran; el
// estallido al aparecer, el humo de su intro y sus ojos rojos.
import Phaser from 'phaser';
import { lowFx } from '../theme';
import { DARK_COLORS, eyeFacing, eyeSize, eyeSpots } from '../../data/darkMon';
import { lick } from './beamArt';
import { burst, embers, shock } from './burstArt';
import { arc, cloud, GPen, rnd, TAU, TPen } from './cel';
import { animate, FRAME } from './pixelFx';
import { RAMPS } from './pixelPalette';
import { stageCell, stageGraphics } from './pixelStage';

const NIGHT = RAMPS.noche;

/**
 * Aura oscura permanente: sombra que late a los pies, llamas negras y moradas que suben por detrás y motas que lo
 * rodean. Sigue al sprite y se borra sola cuando deja de estar activo. Devuelve la función para quitarla. Con pocos
 * efectos solo queda la sombra.
 */
export function darkAura(scene: Phaser.Scene, s: Phaser.GameObjects.Sprite, feet: () => number, opts: { eyeMin?: number } = {}): () => void {
  const g = stageGraphics(scene, Math.min(s.depth - 0.05, 3.8));
  let at = 0;
  let alive = true;
  const stopEyes = darkEyes(scene, s, opts.eyeMin);
  const stop = () => {
    if (!alive) return;
    alive = false;
    stopEyes();
    scene.events.off('update', tick);
    g.destroy();
  };
  const tick = (time: number) => {
    if (!s.active) return stop();
    if (time - at < FRAME) return;
    at = time;
    g.clear();
    if (!s.visible) return;
    const p = new GPen(g);
    const [x, y] = [s.x, feet()];
    const half = Math.max(20, s.displayWidth * 0.46);
    const tall = Math.max(34, s.displayHeight * 0.95);
    const beat = 1 + 0.07 * Math.sin(time / 180);
    p.ball(x, y, half * 1.2 * beat, half * 0.42 * beat, NIGHT[0], 0.42);
    if (lowFx()) return;
    const n = Math.max(6, Math.min(12, Math.round(half / 5)));
    for (let i = 0; i < n; i++) {
      const b = Math.PI + ((i + 0.5) / n) * Math.PI;
      const h = tall * (0.5 + 0.34 * Math.sin(((i + 0.5) / n) * Math.PI)) * (0.86 + 0.2 * Math.sin(time * 0.006 + i * 2.3));
      lick(p, x + Math.cos(b) * half * 0.92, y + Math.sin(b) * half * 0.28 + 3, -Math.PI / 2 + Math.cos(b) * 0.32, h, half * 0.2, NIGHT, time * 0.011 + i * 1.7, 4);
    }
    // Motas que dan la vuelta: las de delante, más grandes
    for (let i = 0; i < 5; i++) {
      const b = time * 0.0026 + (i / 5) * TAU;
      const r = 2.4 + 1.1 * Math.sin(b);
      p.ball(x + Math.cos(b) * half * 1.12, y - tall * 0.34 + Math.sin(b) * half * 0.34 + Math.sin(time * 0.004 + i) * 5, r, r, i % 2 ? NIGHT[5] : NIGHT[4]);
    }
  };
  scene.events.on('update', tick);
  scene.events.once('shutdown', stop);
  return stop;
}

/** Estallido al aparecer uno oscuro: garras de sombra, humo y un aro morado. */
export function darkBurst(scene: Phaser.Scene, x: number, y: number, depth = 12): void {
  const seed = Math.random() * 50;
  animate(scene, depth, lowFx() ? 320 : 720, (g, k) => {
    const p = new TPen(new GPen(g), x, y);
    if (!lowFx()) burst(p, 'dark', k, 66, seed, NIGHT);
    shock(p, k, 92, NIGHT, 0.6);
    if (!lowFx()) embers(p, k, 70, NIGHT, seed, 12, -0.4);
  });
}

/** Humo oscuro de la intro de un jefe oscuro: nubes moradas y negras que giran y suben alrededor de (x, y). */
export function darkIntroSmoke(scene: Phaser.Scene, x: number, y: number, r: number, ms: number): void {
  if (lowFx()) return;
  stageCell(scene, 4);
  animate(scene, 2.5, ms, (g, k, t) => {
    const p = new GPen(g);
    const fade = Math.min(1, k * 6, (1 - k) * 6);
    const n = 26;
    const all = Array.from({ length: n }, (_, i) => {
      const ph = (t * 0.00036 + i / n) % 1;
      const b = (i / n) * TAU * 3 + t * 0.0009;
      const d = r * (0.74 + 0.26 * rnd(i));
      return { x: x + Math.cos(b) * d, y: y + r * 0.35 + Math.sin(b) * d * 0.42 - ph * r * 0.9, r: r * (0.2 + 0.1 * rnd(i * 3)) * Math.sin(ph * Math.PI) * fade + 1, h: 0.75 - ph * 0.5 };
    });
    cloud(p, all, NIGHT, -0.4, -0.6);
    for (let i = 0; i < 3; i++) { const b = t * 0.0024 + (i / 3) * TAU; arc(p, x, y + r * 0.3, r * (1.02 - i * 0.1), r * (0.44 - i * 0.05), 5 * fade, i % 2 ? NIGHT[5] : NIGHT[4], b, b + 1.5, true); }
  }, 60);
}

/** Marca de «oscuro» para fichas y Pokédex: llama morada con contorno negro y un brillo, en píxel de `s` px. */
export function drawDarkMark(g: Phaser.GameObjects.Graphics, x: number, y: number, s = 3) {
  const rows = ['...k...', '..kPk..', '..kPPk.', '.kPLPk.', 'kPPLPPk', 'kPDDDPk', 'kDDDDDk', '.kDDDk.', '..kkk..'];
  const col: Record<string, number> = { k: 0x120820, P: DARK_COLORS.aura, L: DARK_COLORS.glow, D: DARK_COLORS.deep };
  rows.forEach((r, j) => {
    for (let i = 0; i < r.length; i++) {
      const c = col[r[i]];
      if (c === undefined) continue;
      g.fillStyle(c, 1).fillRect(Math.round(x + (i - r.length / 2) * s), Math.round(y + (j - rows.length / 2) * s), s, s);
    }
  });
}

/** Caja de píxeles opacos de cada cuadro (en fracciones 0..1), con la anchura de la cabeza (parte de arriba). */
const boxCache = new Map<string, { x0: number; y0: number; x1: number; y1: number }>();
const FALLBACK_BOX = { x0: 0.25, y0: 0.2, x1: 0.75, y1: 0.9 };

function opaqueBox(scene: Phaser.Scene, s: Phaser.GameObjects.Sprite) {
  const key = s.texture.key;
  const fr = s.frame;
  const id = `${key}|${fr.name}`;
  const hit = boxCache.get(id);
  if (hit) return hit;
  const N = 24;
  const w = fr.width;
  const h = fr.height;
  const op: boolean[][] = [];
  let y0 = N, y1 = -1;
  for (let j = 0; j < N; j++) {
    op[j] = [];
    for (let i = 0; i < N; i++) {
      const a = scene.textures.getPixelAlpha(Math.floor(((i + 0.5) / N) * w), Math.floor(((j + 0.5) / N) * h), key, fr.name);
      const on = (a ?? 0) > 60;
      op[j][i] = on;
      if (on) { y0 = Math.min(y0, j); y1 = Math.max(y1, j); }
    }
  }
  let box = FALLBACK_BOX;
  if (y1 >= y0) {
    // anchura de la cabeza: columnas opacas en el 35 % de arriba de la figura
    const top = y0 + Math.max(1, Math.round((y1 - y0 + 1) * 0.35));
    let x0 = N, x1 = -1;
    for (let j = y0; j < top; j++) for (let i = 0; i < N; i++) if (op[j][i]) { x0 = Math.min(x0, i); x1 = Math.max(x1, i); }
    if (x1 >= x0) box = { x0: x0 / N, y0: y0 / N, x1: (x1 + 1) / N, y1: (y1 + 1) / N };
  }
  boxCache.set(id, box);
  return box;
}

/**
 * Ojos rojos brillantes de un Pokémon oscuro: dos puntos de píxel rojo con un halo que late, dibujados justo antes de
 * pintar (tras la animación y la pose de locoAnim), con la transformación real del sprite (giro, escala, volteo,
 * elevación), así que no se desfasan. De espaldas no se ven. `eyeMin`: tamaño mínimo del ojo en px (los sprites pequeños
 * de la defensa de torres piden 3 para que se vean). Devuelve la función para quitarlos.
 */
export function darkEyes(scene: Phaser.Scene, s: Phaser.GameObjects.Sprite, eyeMin = 2): () => void {
  const g = scene.add.graphics();
  let alive = true;
  const stop = () => {
    if (!alive) return;
    alive = false;
    scene.events.off(Phaser.Scenes.Events.PRE_RENDER, draw);
    g.destroy();
  };
  const draw = () => {
    if (!s.active) return stop();
    g.clear();
    if (!s.visible || s.alpha < 0.05) return;
    const row = s.getData('pmd') ? (s.getData('row') as number | undefined) ?? 0 : undefined;
    const f = eyeFacing({ pmdRow: row, facing: s.getData('facing') as string | undefined, backTexture: s.texture.key.endsWith('-back'), flipX: s.flipX });
    const spots = eyeSpots(opaqueBox(scene, s), f.face, f.back);
    if (!spots) return;
    g.setDepth(s.depth + 0.02);
    const fw = s.frame.width;
    const fh = s.frame.height;
    const m = s.getWorldTransformMatrix();
    const t = scene.time.now;
    const pulse = 0.55 + 0.45 * Math.sin(t / 160);
    const size = eyeSize(s.displayHeight, eyeMin);
    for (const u0 of spots.xs) {
      const u = s.flipX ? 1 - u0 : u0;
      const p = m.transformPoint(u * fw - s.displayOriginX, spots.y * fh - s.displayOriginY);
      const x = Math.round(p.x), y = Math.round(p.y);
      const halo = size * 2 + 2;
      g.fillStyle(0xff1a2e, 0.18 + 0.22 * pulse).fillRect(x - halo / 2, y - halo / 2, halo, halo);
      g.fillStyle(0xd0101e, 1).fillRect(x - size / 2 - 1, y - size / 2, size + 2, size);
      g.fillStyle(0xff3a48, 1).fillRect(x - size / 2, y - size / 2, size, size);
      g.fillStyle(0xffc0c0, 0.6 + 0.4 * pulse).fillRect(x - size / 2, y - size / 2, Math.max(1, size / 2), Math.max(1, size / 2));
    }
  };
  scene.events.on(Phaser.Scenes.Events.PRE_RENDER, draw);
  scene.events.once('shutdown', stop);
  s.once(Phaser.GameObjects.Events.DESTROY, stop);
  return stop;
}
