// Tema visual al estilo de los juegos de Pokémon: fuente pixel, colores, cuadros de texto con borde doble,
// barras de PS, fichas de tipo y transiciones. Todas las escenas sacan de aquí fuente y colores.
// Solo tipos de Phaser (sin importar el motor), así hpTier se puede testear con node --test.
import type Phaser from 'phaser';
import type { Rarity } from '../data/gacha.ts';
import { mixColor } from './art/tint.ts';

/** Fuente pixel con licencia libre (OFL): public/fonts/PixelifySans.ttf. Si no está, se usa la del sistema. */
export const FONT_FAMILY = 'Pixelify Sans';
export const FONT = `"${FONT_FAMILY}", system-ui, sans-serif`;
export const FONT_URL = 'fonts/PixelifySans.ttf';
/** Números 0-9 pixel hechos para el juego (public/fonts/PokeIsaacDigits.ttf), más claros que los de Pixelify. */
export const DIGITS_URL = 'fonts/PokeIsaacDigits.ttf';

export const COLORS = {
  /** Fondo de las pantallas. */
  bg: 0x172036,
  /** Contorno de los textos y de lo que va sobre el paisaje. */
  navy: 0x2b3a67,
  /** Contorno de los cuadros. */
  ink: 0x0a0e20,
  /** Metal del marco. */
  frame: 0x7c92cc,
  /** Fondo de los cuadros: azul noche. */
  panel: 0x26326a,
  /** Hueco dentro de un cuadro (barras, casillas vacías). */
  well: 0x121a3c,
  /** Línea fina que separa dentro de un cuadro. */
  rule: 0x4a5c9c,
  /** Opción seleccionada. */
  gold: 0xffd34d,
  /** Fondo de lo conseguido o completo. */
  goldSoft: 0x5c4a28,
  /** Fondo de lo bloqueado. */
  locked: 0x2a2e42,
  hpGreen: 0x3fc35a,
  hpYellow: 0xf2c12e,
  hpRed: 0xe0453a,
  hpTrack: 0x404a5c,
} as const;

export const HEX: Readonly<Record<'text' | 'textSoft' | 'white' | 'gold' | 'prize' | 'muted' | 'good' | 'bad', string>> = {
  /** Texto principal dentro de un cuadro. */
  text: '#f6f8ff',
  textSoft: '#bccaf2',
  white: '#ffffff',
  gold: '#ffd34d',
  /** Dato destacado (récords, precios) dentro de un cuadro. */
  prize: '#ffd977',
  muted: '#8f9cc8',
  good: '#8fe89a',
  bad: '#ff9a8c',
};

export const hex = (c: number) => '#' + c.toString(16).padStart(6, '0');

/** Estilo de texto con la fuente del tema. */
export function textStyle(size: number, color: string = HEX.text, extra: Phaser.Types.GameObjects.Text.TextStyle = {}) {
  return { fontFamily: FONT, fontSize: `${size}px`, color, ...extra };
}

/** Flecha de selección, como en los menús de los juegos. */
export const ARROW = '▶';

/**
 * Carga la fuente antes de crear el juego (Phaser dibuja el texto en un canvas y no espera a las fuentes).
 * Si no está o tarda, se sigue con la del sistema.
 */
export async function loadThemeFont(timeoutMs = 2500): Promise<boolean> {
  try {
    // Sin ligaduras: la «fi» de Pixelify Sans parece una «A» («Reto final» se leía «Reto Anal»)
    const face = new FontFace(FONT_FAMILY, `url(${import.meta.env.BASE_URL}${FONT_URL})`, { featureSettings: '"liga" 0, "dlig" 0' });
    // El tipo FontFaceSet de esta versión de TypeScript no declara add()
    (document.fonts as unknown as { add(f: FontFace): void }).add(face);
    // Los números de Pixelify Sans (2 y 5) parecen una S: van con una fuente pixel propia, solo para 0-9
    const digits = new FontFace(FONT_FAMILY, `url(${import.meta.env.BASE_URL}${DIGITS_URL})`, { unicodeRange: 'U+0030-0039' });
    (document.fonts as unknown as { add(f: FontFace): void }).add(digits);
    void digits.load().catch(() => undefined);
    const timeout = new Promise<never>((_, reject) => setTimeout(() => reject(new Error('tiempo')), timeoutMs));
    await Promise.race([face.load(), timeout]);
    await document.fonts.load(`16px "${FONT_FAMILY}"`, 'Aa0123456789');
    return true;
  } catch {
    return false;
  }
}

export interface BoxOptions {
  fill?: number;
  fillAlpha?: number;
  /** Elegido: marco de oro y fondo encendido (las letras siguen claras). */
  selected?: boolean;
  radius?: number;
  /** Color del metal del marco (por defecto, acero azulado). */
  border?: number;
}

/** Título de una pantalla de menú: dorado, en negrita y con contorno azul (todas iguales). */
export const addTitle = (scene: Phaser.Scene, y: number, text: string, size = 44) =>
  scene.add.text(480, y, text, { fontFamily: FONT, fontSize: `${size}px`, fontStyle: 'bold', color: HEX.gold }).setOrigin(0.5).setStroke('#2b3a67', size > 30 ? 10 : 7);

/** Barra de progreso: hueco hundido y relleno con luz arriba y sombra abajo. `f` de 0 a 1. */
export function drawMeter(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, f: number, color: number) {
  g.fillStyle(COLORS.ink, 1).fillRect(x, y, w, h);
  g.fillStyle(COLORS.rule, 1).fillRect(x + 2, y + h, w - 4, 1);
  g.fillStyle(COLORS.well, 1).fillRect(x + 2, y + 2, w - 4, h - 4);
  const n = Math.round(((w - 4) * Math.max(0, Math.min(1, f))) / 2) * 2;
  if (n > 0) {
    g.fillStyle(color, 1).fillRect(x + 2, y + 2, n, h - 4);
    g.fillStyle(mixColor(color, 0xffffff, 0.5), 1).fillRect(x + 2, y + 2, n, 2);
    if (h >= 12) g.fillStyle(mixColor(color, COLORS.ink, 0.35), 1).fillRect(x + 2, y + h - 4, n, 2);
  }
  return g;
}

/** Metal de un marco: brillo, luz, medio y sombra. */
const metal = (c: number) => [mixColor(c, 0xffffff, 0.72), mixColor(c, 0xffffff, 0.3), c, mixColor(c, 0x140c3c, 0.5)] as const;
const STEEL = metal(COLORS.frame);
const GOLD = [0xfffbd0, 0xffe07a, 0xf6b93c, 0xa8641c] as const;

/**
 * Cuadro de los menús y de la partida: azul noche con marco de metal labrado en píxeles de 2 × 2 y las esquinas en
 * escalera. Los grandes llevan además un filete por dentro y cantoneras. Elegido: marco de oro y fondo encendido.
 * (x, y) es la esquina superior izquierda. Con `radius` 0 las esquinas quedan rectas.
 */
export function drawBox(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, o: BoxOptions = {}) {
  const u = 2;
  [x, y, w, h] = [x, y, w, h].map((v) => Math.round(v / u) * u);
  const small = Math.min(w, h) < 40;
  const round = (o.radius ?? 14) > 0;
  /** Rectángulo metido `d` píxeles, con `n` escalones en cada esquina. */
  const block = (d: number, n: number, c: number, a = 1) => {
    g.fillStyle(c, a);
    const [bx, by, bw, bh] = [x + d * u, y + d * u, w - d * u * 2, h - d * u * 2];
    if (!round || n <= 0) return void g.fillRect(bx, by, bw, bh);
    for (let i = 0; i < n; i++) g.fillRect(bx + (n - i) * u, by + i * u, bw - (n - i) * u * 2, u).fillRect(bx + (n - i) * u, by + bh - (i + 1) * u, bw - (n - i) * u * 2, u);
    g.fillRect(bx, by + n * u, bw, bh - n * u * 2);
  };
  const cut = small ? 2 : 3;
  const M = o.selected ? GOLD : o.border !== undefined ? metal(o.border) : STEEL;
  // Contorno y marco: luz arriba y a la izquierda, sombra abajo y a la derecha
  block(0, cut, COLORS.ink);
  block(1, cut - 1, M[2]);
  const [c, r, b] = [cut * u, x + w, y + h];
  g.fillStyle(M[1], 1).fillRect(x + c, y + u, w - c * 2, u).fillRect(x + u, y + c, u, h - c * 2);
  g.fillStyle(M[3], 1).fillRect(x + c, b - u * 2, w - c * 2, u).fillRect(r - u * 2, y + c, u, h - c * 2);
  g.fillStyle(M[0], 1).fillRect(x + c, y + u, Math.min(w * 0.3, 60), u).fillRect(x + u, y + c, u, Math.min(h * 0.3, 30));
  const t = small ? 2 : 3;
  if (!small) {
    // Segunda vuelta del marco, al revés: queda como una moldura
    g.fillStyle(M[3], 1).fillRect(x + c, y + u * 2, w - c * 2, u).fillRect(x + u * 2, y + c, u, h - c * 2);
    g.fillStyle(M[1], 1).fillRect(x + c, b - u * 3, w - c * 2, u).fillRect(r - u * 3, y + c, u, h - c * 2);
  }
  block(t, cut - 1, COLORS.ink);
  // Fondo: claro arriba y oscuro abajo, con filas alternas en cada cambio de tono
  const base = o.selected ? 0x4256a8 : (o.fill ?? COLORS.panel);
  const alpha = o.fillAlpha ?? 1;
  const tones = [mixColor(base, 0xffffff, 0.09), base, mixColor(base, COLORS.ink, 0.2), mixColor(base, COLORS.ink, 0.36)];
  const [ix, iy, iw, ih] = [x + (t + 1) * u, y + (t + 1) * u, w - (t + 1) * u * 2, h - (t + 1) * u * 2];
  if (iw <= 0 || ih <= 0) return g;
  const rows = Math.floor(ih / u);
  const step = rows / tones.length;
  const row = (k: number, n: number, color: number) => {
    // Las filas de los extremos, más cortas: esquinas redondas
    const inset = round && !small ? u : 0;
    if (k === 0 || k + n >= rows) {
      if (k === 0) g.fillStyle(color, alpha).fillRect(ix + inset, iy, iw - inset * 2, u);
      if (k + n >= rows) g.fillStyle(color, alpha).fillRect(ix + inset, iy + (rows - 1) * u, iw - inset * 2, ih - (rows - 1) * u);
      const [k0, k1] = [k === 0 ? 1 : k, k + n >= rows ? rows - 1 : k + n];
      if (k1 > k0) g.fillStyle(color, alpha).fillRect(ix, iy + k0 * u, iw, (k1 - k0) * u);
    } else g.fillStyle(color, alpha).fillRect(ix, iy + k * u, iw, n * u);
  };
  if (rows < 8) row(0, rows, base);
  else {
    let at = 0;
    tones.forEach((tone, i) => {
      const end = i === tones.length - 1 ? rows : Math.round(step * (i + 1));
      const blend = i < tones.length - 1 && end - at > 4 ? 3 : 0;
      row(at, end - at - blend, tone);
      if (blend) {
        row(end - 3, 1, tones[i + 1]);
        row(end - 2, 1, tone);
        row(end - 1, 1, tones[i + 1]);
      }
      at = end;
    });
  }
  // Luz en el borde de arriba
  g.fillStyle(mixColor(base, 0xffffff, o.selected ? 0.42 : 0.24), alpha).fillRect(ix + u, iy, iw - u * 2, u);
  if (w >= 200 && h >= 150) {
    // Filete por dentro, abierto en las esquinas, y cantoneras de metal
    const d = 7 * u;
    g.fillStyle(mixColor(base, 0x9ab0ff, 0.26), alpha);
    g.fillRect(x + d + u * 5, y + d, w - (d + u * 5) * 2, u).fillRect(x + d + u * 5, b - d - u, w - (d + u * 5) * 2, u);
    g.fillRect(x + d, y + d + u * 5, u, h - (d + u * 5) * 2).fillRect(r - d - u, y + d + u * 5, u, h - (d + u * 5) * 2);
    for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      const [qx, qy] = [sx > 0 ? x : r, sy > 0 ? y : b];
      const put = (i: number, j: number, n: number, m: number, color: number) => g.fillStyle(color, 1).fillRect(sx > 0 ? qx + i * u : qx - (i + n) * u, sy > 0 ? qy + j * u : qy - (j + m) * u, n * u, m * u);
      put(1, 1, 10, 6, COLORS.ink);
      put(1, 1, 6, 10, COLORS.ink);
      put(2, 2, 8, 4, M[2]);
      put(2, 2, 4, 8, M[2]);
      put(2, 2, 8, 1, sy > 0 ? M[0] : M[3]);
      put(2, 2, 1, 8, sx > 0 ? M[0] : M[3]);
      put(3, 5, 6, 1, sy > 0 ? M[3] : M[1]);
      put(5, 3, 1, 6, sx > 0 ? M[3] : M[1]);
      put(3, 3, 2, 2, M[0]);
    }
  }
  return g;
}

/**
 * Rectángulo con las esquinas a escalones de píxel, en vez de la curva lisa de Phaser. Usa el color ya puesto en `g`.
 * `r`: radio de la esquina; `u`: lado del píxel.
 */
export function pixRound(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, r: number, u = 2) {
  const n = Math.max(1, Math.floor(Math.min(r, w / 2, h / 2) / u));
  for (let i = 0; i < n; i++) {
    const cut = Math.round(n - Math.sqrt(n * n - (n - i - 0.5) ** 2)) * u;
    g.fillRect(x + cut, y + i * u, w - cut * 2, u).fillRect(x + cut, y + h - (i + 1) * u, w - cut * 2, u);
  }
  return g.fillRect(x, y + n * u, w, h - n * u * 2);
}

/** Medio ancho, a escalones de `u`, de la fila `i` de un óvalo con `n` filas por mitad (0 si la fila cae fuera). */
const ovalHalf = (rx: number, n: number, i: number, u: number) => (i < n ? Math.max(u, Math.round((rx * Math.sqrt(1 - ((i + 0.5) / n) ** 2)) / u) * u) : 0);

/** Óvalo relleno a escalones de `u` px, en vez de los fillCircle y fillEllipse lisos. Usa el color ya puesto en `g`. */
export function pixOval(g: Phaser.GameObjects.Graphics, cx: number, cy: number, w: number, h = w, u = 2) {
  const n = Math.max(1, Math.round(h / 2 / u));
  for (let i = 0, k = 0; i < n; i = k) {
    // Las filas seguidas igual de anchas van en un solo rectángulo
    const half = ovalHalf(w / 2, n, i, u);
    for (k = i + 1; k < n && ovalHalf(w / 2, n, k, u) === half; ) k++;
    if (i === 0) g.fillRect(cx - half, cy - k * u, half * 2, k * u * 2);
    else g.fillRect(cx - half, cy + i * u, half * 2, (k - i) * u).fillRect(cx - half, cy - k * u, half * 2, (k - i) * u);
  }
  return g;
}

/** Contorno de óvalo a escalones de `u` px y `t` de grosor (centrado en la línea), en vez de strokeCircle y strokeEllipse. Usa el color de relleno. */
export function strokePixelOval(g: Phaser.GameObjects.Graphics, cx: number, cy: number, w: number, h = w, t = 2, u = 2) {
  const n = Math.max(1, Math.round((h + t) / 2 / u));
  const hole = Math.round((h - t) / 2 / u);
  for (let i = 0; i < n; i++) {
    const out = ovalHalf((w + t) / 2, n, i, u);
    const gap = Math.min(out - u, ovalHalf((w - t) / 2, hole, i, u));
    for (const y of [cy + i * u, cy - (i + 1) * u]) {
      if (gap <= 0) g.fillRect(cx - out, y, out * 2, u);
      else g.fillRect(cx - out, y, out - gap, u).fillRect(cx + gap, y, out - gap, u);
    }
  }
  return g;
}

/** Marco de selección que rodea algo: metal del color dado, de `t` px, con contorno y las esquinas en escalera. */
export function strokePixelFrame(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, color: number, t = 6) {
  const u = 2;
  const n = Math.max(1, Math.round(t / u));
  const M = color === COLORS.gold ? GOLD : metal(color);
  const ring = (d: number, c: number) => {
    const k = Math.max(0, n - d) * u;
    const [rx, ry, rw, rh] = [x + d * u, y + d * u, w - d * u * 2, h - d * u * 2];
    g.fillStyle(c, 1).fillRect(rx + k, ry, rw - k * 2, u).fillRect(rx + k, ry + rh - u, rw - k * 2, u).fillRect(rx, ry + k, u, rh - k * 2).fillRect(rx + rw - u, ry + k, u, rh - k * 2);
    // Esquinas en escalera
    for (let i = u; i < k; i += u) for (const cx of [rx + k - i, rx + rw - k + i - u]) g.fillRect(cx, ry + i, u, u).fillRect(cx, ry + rh - u - i, u, u);
  };
  if (n < 3) {
    for (let d = 0; d < n; d++) ring(d, d ? M[2] : M[1]);
    return g;
  }
  for (let d = 0; d < n; d++) ring(d, d === 0 || d === n - 1 ? M[3] : d === 1 ? M[0] : M[2]);
  return g;
}

/** Igual que drawBox pero centrado en (cx, cy). */
export const drawBoxCentered = (g: Phaser.GameObjects.Graphics, cx: number, cy: number, w: number, h: number, o: BoxOptions = {}) =>
  drawBox(g, cx - w / 2, cy - h / 2, w, h, o);

/** Tramo de color de la barra de PS: verde por encima de la mitad, amarillo hasta un quinto, rojo por debajo. */
export function hpTier(ratio: number): 'green' | 'yellow' | 'red' {
  if (ratio > 0.5) return 'green';
  if (ratio > 0.2) return 'yellow';
  return 'red';
}

export const hpColor = (ratio: number): number =>
  ({ green: COLORS.hpGreen, yellow: COLORS.hpYellow, red: COLORS.hpRed })[hpTier(ratio)];

/** Barra de PS con su etiqueta "PS", como en los combates. (x, y) es la esquina superior izquierda. */
export function addHpBar(scene: Phaser.Scene, x: number, y: number, w: number, h = 12) {
  const label = scene.add.text(x, y + h / 2, 'PS', textStyle(h + 4, '#f2a33a', { fontStyle: 'bold' })).setOrigin(0, 0.5);
  label.setStroke('#2b3a67', 4);
  const bx = x + label.width + 6;
  const bw = w - label.width - 6;
  const g = scene.add.graphics();
  const set = (ratio: number) => {
    const r = Math.max(0, Math.min(1, ratio));
    drawMeter(g.clear(), bx - 3, y - 3, bw + 6, h + 6, r, hpColor(r));
  };
  set(1);
  return { label, g, set, objects: [g, label] as Phaser.GameObjects.GameObject[] };
}

/** Ficha de tipo: píldora del color del tipo con el nombre en blanco. Devuelve los dos objetos. */
export function addTypeChip(scene: Phaser.Scene, cx: number, cy: number, label: string, color: number, w = 84, h = 26) {
  const g = scene.add.graphics();
  pixRound(g.fillStyle(COLORS.navy, 1), cx - w / 2 - 2, cy - h / 2 - 2, w + 4, h + 4, (h + 4) / 2);
  pixRound(g.fillStyle(color, 1), cx - w / 2, cy - h / 2, w, h, h / 2);
  const t = scene.add
    .text(cx, cy, label.toUpperCase(), textStyle(14, HEX.white, { fontStyle: 'bold' }))
    .setOrigin(0.5)
    .setShadow(1, 1, '#00000088', 0);
  // Sin salirse de la ficha (en móvil las letras crecen): se encoge lo justo
  const room = w - 8;
  if (t.width > room) t.setScale(room / t.width);
  return [g, t] as Phaser.GameObjects.GameObject[];
}

/** Duración de las transiciones entre pantallas. */
export const FADE_MS = 220;

/** Entrada de pantalla: fundido desde negro. Llamar al principio de create(). */
/**
 * Efectos bajos (N21): con ellos, los cambios de pantalla van sin fundido y el fondo de los menús no se anima.
 * main.ts conecta aquí la lectura del ajuste (así este módulo no depende del guardado).
 */
let lowFxProbe: () => boolean = () => false;
export function setLowFxProbe(fn: () => boolean) {
  lowFxProbe = fn;
}
export const lowFx = (): boolean => {
  try {
    return lowFxProbe();
  } catch {
    return false;
  }
};

export function fadeIn(scene: Phaser.Scene, ms = FADE_MS) {
  // Los datos de la escena sobreviven a scene.restart: se permite volver a salir
  scene.data?.set('leaving', false);
  if (!lowFx()) fadeCameraIn(scene.cameras.main, ms);
}

/** Aclara la cámara desde negro. Al acabar se apaga: Phaser seguiría pintando un rectángulo transparente a pantalla completa en cada fotograma. */
export function fadeCameraIn(cam: Phaser.Cameras.Scene2D.Camera, ms: number) {
  cam.once('camerafadeincomplete', () => cam.fadeEffect.reset());
  cam.fadeIn(ms, 0, 0, 0);
}

/**
 * Cambia de pantalla con fundido a negro. Si la escena está en pausa (su cámara no avanzaría) o ya se está
 * yendo, cambia sin fundido. Devuelve false si ya había un cambio en marcha.
 */
export function goTo(scene: Phaser.Scene, key: string, data?: object, ms = FADE_MS): boolean {
  const cam = scene.cameras.main;
  if (scene.data?.get('leaving')) return false;
  scene.data?.set('leaving', true);
  // Los datos de la escena sobreviven a scene.restart (y a stop + start): al cerrarse se borra la marca, así una
  // escena que se reinicia a sí misma («Reiniciar nivel») o que vuelve más tarde no se queda sin poder salir
  scene.events?.once?.('shutdown', () => scene.data?.set('leaving', false));
  if (scene.scene.isPaused() || !cam || lowFx()) {
    scene.scene.start(key, data);
    return true;
  }
  cam.fadeOut(ms, 0, 0, 0);
  // El fundido va en tiempo de juego: si el juego va a pocos FPS (o la pestaña estuvo en segundo plano) puede
  // tardar mucho, y parecía que Esc/Enter no hacían nada. Pasado su tiempo real, se cambia de pantalla igualmente.
  let done = false;
  const go = () => {
    if (done) return;
    done = true;
    scene.scene.start(key, data);
  };
  cam.once('camerafadeoutcomplete', go);
  window.setTimeout(() => {
    if (scene.sys.isActive() || scene.sys.isVisible()) go();
  }, ms + 120);
  return true;
}

/** Color de cada rareza (de menos a más valiosa; el dorado queda para los legendarios). */
export const RARITY_COLORS: Record<Rarity, number> = {
  common: 0xa4b0c8,
  rare: 0x4aa4ff,
  epic: 0xbc6cf0,
  ultra: 0xff68ac,
  legendary: 0xffc42e,
};

/** Un nombre de más de `max` letras, en dos líneas partidas por el espacio más cercano al medio. */
export function twoLines(s: string, max: number): string {
  if (s.length <= max) return s;
  const cuts = [...s].flatMap((c, i) => (c === ' ' ? [i] : [])).sort((a, b) => Math.abs(a - s.length / 2) - Math.abs(b - s.length / 2));
  return cuts.length ? `${s.slice(0, cuts[0])}\n${s.slice(cuts[0] + 1)}` : s;
}

/** Recorta un texto largo con "…" para que quepa en un cuadro (nombres de poderes, por ejemplo). */
export const shorten = (s: string, max: number): string => (s.length > max ? s.slice(0, max - 1).trimEnd() + '…' : s);
