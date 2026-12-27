// Botones redondos de la partida con dedos y sus joysticks, en pixel art propio: aro de metal del color de cada cosa, fondo
// hundido y, mientras recarga, un aro que se va llenando.
import Phaser from 'phaser';
import type { HudRect } from '../../data/hudLayout';
import { mixColor } from './tint';
import { rampFor } from './pixelPalette';

type G = Phaser.GameObjects.Graphics;
const INK = 0x0b1120;
const NIGHT = 0x0c1024;
const STEEL = 0x6c82bc;

/** Disco a escalones de `u` px; `from`-`to`: solo esa parte de su alto (0 arriba, 1 abajo). */
function disc(g: G, cx: number, cy: number, r: number, color: number, u: number, alpha = 1, from = 0, to = 1) {
  g.fillStyle(color, alpha);
  const n = Math.max(1, Math.round(r / u));
  for (let i = -n; i < n; i++) {
    const at = (i + n) / (2 * n);
    if (at < from || at >= to) continue;
    const half = Math.round(Math.sqrt(Math.max(0, r * r - ((i + 0.5) * u) ** 2)) / u) * u;
    if (half > 0) g.fillRect(cx - half, cy + i * u, half * 2, u);
  }
}

export interface RoundLook {
  /** Lo que falta de recarga (0 = listo, 1 = recién usado). */
  left?: number;
  /** Encendido: aro claro y halo. */
  on?: boolean;
}

/** Botón redondo entero (borra lo que hubiera en `g`). */
export function roundButton(g: G, r: HudRect, color: number, { left = 0, on = false }: RoundLook = {}) {
  const u = 3;
  const [cx, cy, R] = [Math.round(r.x + r.w / 2), Math.round(r.y + r.h / 2), r.w / 2];
  const C = rampFor(left > 0 ? STEEL : color);
  const rim = Math.max(3, Math.round(R / 22)) * u;
  g.clear();
  if (on) disc(g, cx, cy, R + u, C[5], u, 0.55);
  // Sombra debajo, contorno y aro con la luz arriba
  disc(g, cx, cy + u * 2, R - u, 0x05060f, u, 0.45);
  disc(g, cx, cy, R - u, INK, u);
  disc(g, cx, cy, R - u * 2, C[2], u);
  disc(g, cx, cy, R - u * 2, on ? 0xffffff : C[4], u, 1, 0, 0.22);
  disc(g, cx, cy, R - u * 2, C[1], u, 1, 0.82, 1);
  // Fondo hundido, más claro abajo
  disc(g, cx, cy, R - u - rim, INK, u);
  const S = rampFor(color);
  disc(g, cx, cy, R - u * 2 - rim, mixColor(S[0], NIGHT, on ? 0.15 : 0.45), u);
  disc(g, cx, cy, R - u * 2 - rim, mixColor(S[1], NIGHT, on ? 0.2 : 0.5), u, 1, 0.6, 1);
  if (left <= 0) return;
  // Recarga: el aro se enciende como un reloj
  const n = Math.max(24, Math.round(R / 3));
  const mid = R - u - rim / 2;
  g.fillStyle(rampFor(color)[4], 1);
  for (let i = 0; i < n * (1 - Math.min(1, left)); i++) {
    const a = -Math.PI / 2 + (i / n) * Math.PI * 2;
    g.fillRect(Math.round((cx + Math.cos(a) * mid) / u) * u - rim / 2, Math.round((cy + Math.sin(a) * mid) / u) * u - rim / 2, rim, rim);
  }
}

/** Velo oscuro encima del dibujo de un botón que recarga. */
export function roundVeil(g: G, r: HudRect, alpha: number) {
  disc(g.clear(), Math.round(r.x + r.w / 2), Math.round(r.y + r.h / 2), r.w / 2 - 14, 0x05060f, 3, alpha);
}

/** Destello al tocarlo. */
export function roundFlash(g: G, r: HudRect) {
  disc(g, Math.round(r.x + r.w / 2), Math.round(r.y + r.h / 2), r.w / 2 - 6, 0xffffff, 3, 0.45);
}

/** El mismo icono recortado en redondo (se hace una vez por icono). */
export function roundIcon(scene: Phaser.Scene, key: string): string {
  const out = `${key}-redondo`;
  if (scene.textures.exists(out) || !scene.textures.exists(key)) return scene.textures.exists(out) ? out : key;
  const src = scene.textures.get(key).getSourceImage() as HTMLImageElement | HTMLCanvasElement;
  const n = Math.min(src.width, src.height);
  const tex = scene.textures.createCanvas(out, n, n);
  if (!tex) return key;
  const c = tex.getContext();
  c.imageSmoothingEnabled = false;
  c.drawImage(src, (src.width - n) / 2, (src.height - n) / 2, n, n, 0, 0, n, n);
  // El marco cuadrado del icono queda fuera del círculo
  const r = n * 0.47;
  for (let y = 0; y < n; y++) {
    const half = Math.round(Math.sqrt(Math.max(0, r * r - (y + 0.5 - n / 2) ** 2)));
    c.clearRect(0, y, n / 2 - half, 1);
    c.clearRect(n / 2 + half, y, n, 1);
  }
  tex.refresh();
  return out;
}

/** Base de un joystick: aro con cuatro puntas. */
export function stickBase(g: G, r: number, color: number) {
  const u = 3;
  const C = rampFor(color);
  g.clear();
  disc(g, 0, 0, r, INK, u, 0.3);
  const n = Math.round(r * 1.6);
  for (const [d, c, a] of [[r - u, INK, 0.55], [r - u * 3, C[4], 0.8]] as const) {
    g.fillStyle(c, a);
    const seen = new Set<string>();
    for (let i = 0; i < n; i++) {
      const t = (i / n) * Math.PI * 2;
      const [x, y] = [Math.round((Math.cos(t) * d) / u) * u, Math.round((Math.sin(t) * d) / u) * u];
      if (seen.has(`${x},${y}`)) continue;
      seen.add(`${x},${y}`);
      g.fillRect(x - u, y - u, u * 2, u * 2);
    }
  }
  g.fillStyle(C[5], 0.75);
  const q = r * 0.66;
  for (let k = 0; k < 4; k++) for (let i = 0; i < 4; i++) {
    // Punta de flecha: filas cada vez más anchas hacia dentro
    const [a, w] = [q - i * u, (i + 1) * u * 2];
    if (k === 0) g.fillRect(a, -w / 2, u, w);
    if (k === 1) g.fillRect(-a - u, -w / 2, u, w);
    if (k === 2) g.fillRect(-w / 2, a, w, u);
    if (k === 3) g.fillRect(-w / 2, -a - u, w, u);
  }
}

/** Pomo de un joystick. */
export function stickKnob(g: G, r: number, color: number) {
  const u = 3;
  const C = rampFor(color);
  g.clear();
  disc(g, 0, u * 2, r, 0x05060f, u, 0.35);
  disc(g, 0, 0, r, INK, u, 0.9);
  disc(g, 0, 0, r - u, C[3], u, 0.95);
  disc(g, 0, 0, r - u, C[5], u, 0.9, 0, 0.2);
  disc(g, 0, 0, r - u, C[2], u, 0.95, 0.78, 1);
  disc(g, 0, 0, r * 0.55, C[4], u, 0.9);
}

/** Línea de puntería: banda clara con punta desde el Pokémon (0, 0) hacia la derecha; se gira y se coloca el Graphics. */
export function aimLine(g: G, len: number, w: number, color: number) {
  const u = 3;
  const C = rampFor(color);
  g.clear();
  const from = 34;
  const end = Math.max(from + 20, len);
  g.fillStyle(0xffffff, 0.16).fillRect(from, -w / 2, end - from, w);
  g.fillStyle(C[4], 0.55).fillRect(from, -w / 2 - u, end - from, u).fillRect(from, w / 2, end - from, u);
  // Rayas que marcan el camino
  g.fillStyle(0xffffff, 0.4);
  for (let x = from + 12; x < end - 14; x += 30) g.fillRect(x, -u / 2, 14, u);
  // Punta
  const h = w / 2 + 12;
  for (let i = 0; i * u < h; i++) g.fillStyle(i % 2 ? 0xffffff : C[5], 0.6).fillRect(end + i * u, -(h - i * u), u, (h - i * u) * 2);
}
