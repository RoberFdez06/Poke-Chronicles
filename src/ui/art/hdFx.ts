// Pincel de efectos en alta definición: luz suave, degradados, estelas y humo, en vez de cuadros de píxel. Lo usan las
// piezas de los ataques (pixelFx.ts, flowFx.ts, typeFx.ts…). Dos formas de pintar:
//   · en un Graphics que se redibuja: `disc`, `ribbon`, `loop` (degradado por vértice, sin texturas)
//   · con imágenes que se animan solas: `puff` (brillo, destello, humo, chispa), para estallidos
import Phaser from 'phaser';

type G = Phaser.GameObjects.Graphics;
/** Punto de una cinta: posición y media anchura ahí. */
export type RibbonPoint = readonly [x: number, y: number, half: number];

export function mixColor(a: number, b: number, t: number): number {
  const ch = (sh: number) => Math.round(((a >> sh) & 255) * (1 - t) + ((b >> sh) & 255) * t);
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}
/** Versión «caliente» de un color: el rojo tira a amarillo, el azul a cian, el morado a rosa… Con blanco a secas quedaba lavado. */
export function lightOf(c: number): number {
  const [r, g, b] = [(c >> 16) & 255, (c >> 8) & 255, c & 255];
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  if (d < 56) return mixColor(c, 0xffffff, 0.5);
  const h = 60 * (max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4);
  const hot = h < 38 ? 0xffd840 : h < 68 ? 0xfff48a : h < 165 ? 0xd2ff62 : h < 245 ? 0x86f2ff : h < 300 ? 0xe8b0ff : h < 345 ? 0xffb8ec : 0xffc04a;
  return mixColor(c, hot, 0.72);
}
export const darkOf = (c: number) => mixColor(c, 0x000000, 0.35);
export const rgba = (c: number, a = 1) => `rgba(${(c >> 16) & 255},${(c >> 8) & 255},${c & 255},${a})`;

/** Pseudoazar estable (0-1): lo mismo entre fotogramas para que nada tiemble sin querer. */
export const hash = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

const tri = (g: G, ax: number, ay: number, ac: number, aa: number, bx: number, by: number, bc: number, ba: number, cx: number, cy: number, cc: number, ca: number) =>
  g.fillGradientStyle(ac, bc, cc, cc, aa, ba, ca, ca).fillTriangle(ax, ay, bx, by, cx, cy);

/** Disco de luz: color y alfa del centro al borde (por defecto se apaga hacia fuera). */
export function disc(g: G, x: number, y: number, r: number, c: number, a = 1, ry = r, edge = c, edgeA = 0, seg = 18) {
  if (r <= 0 || a <= 0) return;
  let px = x + r;
  let py = y;
  for (let i = 1; i <= seg; i++) {
    const t = (i / seg) * Math.PI * 2;
    const qx = x + Math.cos(t) * r;
    const qy = y + Math.sin(t) * ry;
    tri(g, x, y, c, a, px, py, edge, edgeA, qx, qy, edge, edgeA);
    px = qx;
    py = qy;
  }
}

/** Cinta suave que pasa por los puntos: `c`/`a` en el eje y `edge`/`edgeA` en los bordes. `tail`: alfa del final respecto al principio. */
export function ribbon(g: G, pts: readonly RibbonPoint[], c: number, a = 1, edge = c, edgeA = 0, tail = 1, flat = false) {
  const n = pts.length;
  if (n < 2 || a <= 0) return;
  let prev: [number, number, number, number, number] | undefined;
  for (let i = 0; i < n; i++) {
    const [x, y, h] = pts[i];
    const p = pts[Math.max(0, i - 1)];
    const q = pts[Math.min(n - 1, i + 1)];
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    // `flat`: el ancho siempre en horizontal (embudos), aunque la cinta se tuerza
    const nx = flat ? h : (-(q[1] - p[1]) / l) * h;
    const ny = flat ? 0 : ((q[0] - p[0]) / l) * h;
    const f = 1 + (tail - 1) * (i / (n - 1));
    if (prev) {
      const [ox, oy, onx, ony, of] = prev;
      const A = a * of;
      const B = a * f;
      const Ae = edgeA * of;
      const Be = edgeA * f;
      for (const s of [1, -1]) {
        tri(g, ox, oy, c, A, x, y, c, B, ox + onx * s, oy + ony * s, edge, Ae);
        tri(g, x, y, c, B, x + nx * s, y + ny * s, edge, Be, ox + onx * s, oy + ony * s, edge, Ae);
      }
    }
    prev = [x, y, nx, ny, f];
  }
}

/** Arco o anillo (elipse) como cinta suave. */
export function loop(g: G, x: number, y: number, rx: number, ry: number, half: number, c: number, a = 1, from = 0, to = Math.PI * 2, taper = false, seg = 0) {
  if (rx <= 0 || a <= 0) return;
  const span = to - from;
  const n = seg || Math.max(6, Math.round((Math.abs(span) / (Math.PI * 2)) * Math.min(48, 18 + rx * 0.16)));
  const pts: RibbonPoint[] = [];
  for (let i = 0; i <= n; i++) {
    const t = from + (span * i) / n;
    pts.push([x + Math.cos(t) * rx, y + Math.sin(t) * ry, taper ? half * Math.sin((i / n) * Math.PI) + 0.4 : half]);
  }
  ribbon(g, pts, c, a);
}

/** Trazo que se afina en las dos puntas (rayo de luz, chispa con estela). */
export function streak(g: G, x1: number, y1: number, x2: number, y2: number, half: number, c: number, a = 1) {
  const mx = x1 + (x2 - x1) * 0.3;
  const my = y1 + (y2 - y1) * 0.3;
  ribbon(g, [[x1, y1, 0.3], [mx, my, half], [x2, y2, 0.2]], c, a);
}

/** Energía de tres capas: resplandor del color, cuerpo claro y núcleo blanco. */
export function energy(g: G, pts: readonly RibbonPoint[], color: number, a = 1, tail = 1) {
  const k = (f: number): RibbonPoint[] => pts.map(([x, y, h]) => [x, y, h * f]);
  ribbon(g, k(2.1), color, a * 0.42, color, 0, tail);
  ribbon(g, pts, lightOf(color), a, color, a * 0.55, tail);
  ribbon(g, k(0.45), 0xffffff, a, lightOf(color), a * 0.3, tail);
}

/**
 * Línea quebrada de rayo entre dos puntos (cambia con `seed`): se parte por la mitad varias veces, cada vez con un quiebro
 * más corto, como un relámpago de verdad. `sway`: lo que se aparta como mucho.
 */
export function jagged(x1: number, y1: number, x2: number, y2: number, sway: number, seed: number, half = 3): RibbonPoint[] {
  const len = Math.hypot(x2 - x1, y2 - y1) || 1;
  let pts: [number, number][] = [[x1, y1], [x2, y2]];
  let s = sway * 0.8;
  const levels = len > 260 ? 5 : len > 90 ? 4 : 3;
  for (let d = 0; d < levels; d++) {
    const out: [number, number][] = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      const [ax, ay] = pts[i - 1];
      const [bx, by] = pts[i];
      const l = Math.hypot(bx - ax, by - ay) || 1;
      const o = (hash(seed * 3.7 + d * 31 + i * 7.1) - 0.5) * 2 * s;
      out.push([(ax + bx) / 2 - ((by - ay) / l) * o, (ay + by) / 2 + ((bx - ax) / l) * o], pts[i]);
    }
    pts = out;
    s *= 0.55;
  }
  return pts.map(([x, y], i) => [x, y, half * (0.75 + hash(seed + i) * 0.5)] as RibbonPoint);
}

/**
 * Mota de luz de un efecto que se dibuja punto a punto (patrones de jefe, reacciones, sinergias…): resplandor de su color
 * y centro claro, en vez de un cuadro. Los contornos casi negros se quedan en una sombra tenue.
 */
export function mote(g: G, x: number, y: number, c: number, a = 1, size = 6) {
  if (a <= 0.02) return;
  if (Math.max((c >> 16) & 255, (c >> 8) & 255, c & 255) < 56) return disc(g, x, y, size * 1.15, c, a * 0.45, size * 1.15, c, 0, 7);
  disc(g, x, y, size * 1.45, lightOf(c), a, size * 1.45, c, 0, 7);
}

/* ───────────── Texturas ───────────── */

/**
 * Textura suave pintada con Canvas a `dens` puntos por unidad, pero que mide `w` × `h` para el juego: quien la usa no
 * tiene que cambiar ni escalas ni cuerpos de colisión.
 */
export function hdTexture(scene: Phaser.Scene, key: string, w: number, h: number, dens: number, draw: (c: CanvasRenderingContext2D) => void): string {
  if (scene.textures.exists(key)) return key;
  const t = scene.textures.createCanvas(key, Math.round(w * dens), Math.round(h * dens));
  if (!t) return key;
  t.context.save();
  t.context.scale(dens, dens);
  draw(t.context);
  t.context.restore();
  t.refresh();
  t.setFilter(Phaser.Textures.FilterMode.LINEAR);
  if (dens !== 1) {
    const f = t.get();
    f.setSize(w, h);
    Object.assign(f, { u0: 0, v0: 0, u1: 1, v1: 1 });
  }
  return key;
}

export const HD = { glow: 'hd-glow', flare: 'hd-flare', smoke: 'hd-smoke', spark: 'hd-spark', ring: 'hd-ring' } as const;

/** Crea (una vez) las texturas sueltas: brillo, destello, humo, chispa y aro. Blancas, para teñir. */
export function bakeHdFx(scene: Phaser.Scene) {
  const radial = (c: CanvasRenderingContext2D, x: number, y: number, r: number, stops: [number, number][]) => {
    const gr = c.createRadialGradient(x, y, 0, x, y, r);
    for (const [o, a] of stops) gr.addColorStop(o, `rgba(255,255,255,${a})`);
    c.fillStyle = gr;
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
  };
  hdTexture(scene, HD.glow, 128, 128, 1, (c) => radial(c, 64, 64, 64, [[0, 1], [0.18, 0.75], [0.45, 0.28], [0.75, 0.07], [1, 0]]));
  hdTexture(scene, HD.flare, 128, 128, 1, (c) => {
    radial(c, 64, 64, 30, [[0, 1], [0.3, 0.6], [1, 0]]);
    for (const [a, l, w] of [[0, 62, 4], [Math.PI / 2, 62, 4], [Math.PI / 4, 34, 2.6], [-Math.PI / 4, 34, 2.6]]) {
      c.save();
      c.translate(64, 64);
      c.rotate(a);
      const gr = c.createLinearGradient(-l, 0, l, 0);
      gr.addColorStop(0, 'rgba(255,255,255,0)');
      gr.addColorStop(0.5, 'rgba(255,255,255,1)');
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = gr;
      c.beginPath();
      c.moveTo(-l, 0);
      c.quadraticCurveTo(0, -w, l, 0);
      c.quadraticCurveTo(0, w, -l, 0);
      c.fill();
      c.restore();
    }
  });
  hdTexture(scene, HD.smoke, 96, 96, 1, (c) => {
    for (let i = 0; i < 26; i++) {
      const a = hash(i) * Math.PI * 2;
      const d = hash(i + 40) * 24;
      radial(c, 48 + Math.cos(a) * d, 48 + Math.sin(a) * d, 12 + hash(i + 80) * 12, [[0, 0.16], [0.6, 0.09], [1, 0]]);
    }
  });
  hdTexture(scene, HD.spark, 64, 12, 1, (c) => {
    const gr = c.createLinearGradient(0, 0, 64, 0);
    gr.addColorStop(0, 'rgba(255,255,255,0)');
    gr.addColorStop(0.75, 'rgba(255,255,255,.9)');
    gr.addColorStop(1, 'rgba(255,255,255,1)');
    c.fillStyle = gr;
    c.beginPath();
    c.moveTo(0, 6);
    c.quadraticCurveTo(50, 2, 60, 3);
    c.arc(60, 6, 3, -Math.PI / 2, Math.PI / 2);
    c.quadraticCurveTo(50, 10, 0, 6);
    c.fill();
  });
  hdTexture(scene, HD.ring, 128, 128, 1, (c) => {
    const gr = c.createRadialGradient(64, 64, 36, 64, 64, 64);
    for (const [o, a] of [[0, 0], [0.45, 0.1], [0.72, 0.55], [0.82, 1], [0.9, 0.5], [1, 0]]) gr.addColorStop(o, `rgba(255,255,255,${a})`);
    c.fillStyle = gr;
    c.fillRect(0, 0, 128, 128);
  });
}

export interface PuffOptions {
  color?: number; size: number; to?: number; ms: number; depth: number; alpha?: number; angle?: number; spin?: number;
  dx?: number; dy?: number; delay?: number; add?: boolean; flat?: number; ease?: string;
}
/** Imagen que nace, crece de `size` a `to` (px), se mueve y se apaga. */
export function puff(sc: Phaser.Scene, tex: string, x: number, y: number, o: PuffOptions): Phaser.GameObjects.Image {
  bakeHdFx(sc);
  const img = sc.add.image(x, y, tex).setTint(o.color ?? 0xffffff).setDepth(o.depth).setAlpha(o.alpha ?? 1).setRotation(o.angle ?? 0);
  if (o.add !== false) img.setBlendMode(Phaser.BlendModes.ADD);
  const s0 = o.size / img.width;
  const s1 = (o.to ?? o.size) / img.width;
  const flat = o.flat ?? 1;
  img.setScale(s0, s0 * flat);
  sc.tweens.add({
    targets: img, scaleX: s1, scaleY: s1 * flat, alpha: 0, x: x + (o.dx ?? 0), y: y + (o.dy ?? 0), rotation: img.rotation + (o.spin ?? 0),
    duration: o.ms, delay: o.delay ?? 0, ease: o.ease ?? 'Cubic.easeOut', onComplete: () => img.destroy(),
  });
  return img;
}

/** Chispas con estela que salen en todas direcciones (o en abanico alrededor de `ang`). */
export function sparks(sc: Phaser.Scene, x: number, y: number, color: number, n: number, dist: number, depth: number, ang?: number, spread = Math.PI * 2) {
  for (let i = 0; i < n; i++) {
    const a = (ang ?? 0) + (ang === undefined ? (i / n) * Math.PI * 2 + Math.random() * 0.5 : (Math.random() - 0.5) * spread);
    const d = dist * (0.5 + Math.random() * 0.7);
    const l = 22 + Math.random() * 26;
    puff(sc, HD.spark, x + Math.cos(a) * 8, y + Math.sin(a) * 8, {
      color: i % 3 ? lightOf(color) : 0xffffff, size: l, to: l * 0.35, ms: 240 + Math.random() * 220, depth, angle: a, dx: Math.cos(a) * d, dy: Math.sin(a) * d,
    });
  }
}
