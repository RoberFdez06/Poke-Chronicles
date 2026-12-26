// Pincel de píxel fino para decorados: se pinta una vez en un lienzo pequeño y se enseña a escala entera, sin suavizar.
// Cada pieza (`prop`) se dibuja en su propia capa y recibe sola el contorno oscuro y la sombra, así todas casan. La luz
// viene siempre de arriba a la izquierda. Sin Phaser: solo CanvasRenderingContext2D.

export const INK = '#1a1626';

export const css = (c: number) => `#${c.toString(16).padStart(6, '0')}`;
export function mix(a: string, b: string, t: number): string {
  const p = (s: string, i: number) => parseInt(s.slice(1 + i * 2, 3 + i * 2), 16);
  return `#${[0, 1, 2].map((i) => Math.round(p(a, i) * (1 - t) + p(b, i) * t).toString(16).padStart(2, '0')).join('')}`;
}
/** Sombras hacia el violeta y luces hacia el amarillo: el color no se ensucia. */
export const dark = (c: string, t = 0.35) => mix(c, '#2a1840', t);
export const lite = (c: string, t = 0.35) => mix(c, '#fff6d8', t);

export class Pix {
  private stack: CanvasRenderingContext2D[] = [];
  private seed = 7;
  constructor(public ctx: CanvasRenderingContext2D, readonly w: number, readonly h: number) {
    ctx.imageSmoothingEnabled = false;
  }

  rnd(): number {
    this.seed = (this.seed * 48271) % 2147483647;
    return this.seed / 2147483647;
  }

  /** Rectángulo liso. */
  r(x: number, y: number, w: number, h: number, c: string, a = 1): this {
    this.ctx.globalAlpha = a;
    this.ctx.fillStyle = c;
    this.ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
    this.ctx.globalAlpha = 1;
    return this;
  }

  /** Caja con volumen: filo claro arriba y a la izquierda, oscuro abajo y a la derecha. */
  box(x: number, y: number, w: number, h: number, c: string): this {
    return this.r(x, y, w, h, c).r(x, y, w, 1, lite(c)).r(x, y, 1, h, lite(c, 0.18)).r(x, y + h - 2, w, 2, dark(c)).r(x + w - 1, y, 1, h, dark(c, 0.25));
  }

  /** Elipse rellena, fila a fila (bordes de píxel limpios). */
  oval(cx: number, cy: number, rx: number, ry: number, c: string, a = 1): this {
    for (let y = -Math.floor(ry); y <= ry; y++) {
      const half = Math.floor(rx * Math.sqrt(Math.max(0, 1 - (y / (ry + 0.5)) ** 2)));
      this.r(cx - half, cy + y, half * 2 + 1, 1, c, a);
    }
    return this;
  }

  /** Bola con cuatro tonos y brillo. */
  ball(cx: number, cy: number, r: number, c: string, ry = r): this {
    this.oval(cx, cy, r, ry, dark(c, 0.45));
    this.oval(cx - r * 0.1, cy - ry * 0.12, r * 0.86, ry * 0.86, c);
    this.oval(cx - r * 0.25, cy - ry * 0.3, r * 0.52, ry * 0.5, lite(c, 0.25));
    return this.r(cx - r * 0.45, cy - ry * 0.55, Math.max(1, r * 0.28), Math.max(1, ry * 0.2), '#ffffff', 0.9);
  }

  /** Línea de grosor `t`. */
  line(x0: number, y0: number, x1: number, y1: number, c: string, t = 1): this {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= n; i++) this.r(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, t, t, c);
    return this;
  }

  /** Aro (borde de elipse) de grosor `t`, con un paso de color por ángulo si hay varios. */
  ring(cx: number, cy: number, rx: number, ry: number, t: number, ...c: string[]): this {
    const n = Math.ceil((rx + ry) * 4);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      this.r(cx + Math.cos(a) * rx - t / 2, cy + Math.sin(a) * ry - t / 2, t, t, c[Math.floor((i / n) * c.length * 4) % c.length]);
    }
    return this;
  }

  /** Dibujo por filas de letras con su paleta. */
  stamp(x: number, y: number, rows: readonly string[], pal: Record<string, string>, k = 1): this {
    rows.forEach((row, j) => [...row].forEach((ch, i) => pal[ch] && this.r(x + i * k, y + j * k, k, k, pal[ch])));
    return this;
  }

  /** Motas al azar dentro de un rectángulo, solo sobre lo ya pintado. */
  specks(x: number, y: number, w: number, h: number, n: number, colors: string[], a = 0.5): this {
    this.ctx.globalCompositeOperation = 'source-atop';
    for (let i = 0; i < n; i++) this.r(x + this.rnd() * w, y + this.rnd() * h, 1 + Math.floor(this.rnd() * 2), 1, colors[i % colors.length], a);
    this.ctx.globalCompositeOperation = 'source-over';
    return this;
  }

  /** Resplandor suave por escalones. */
  glow(cx: number, cy: number, r: number, c: string, a = 0.12): this {
    for (const k of [1, 0.72, 0.46]) this.oval(cx, cy, r * k, r * k * 0.8, c, a);
    return this;
  }

  /** Una pieza: lo que pinte `draw` recibe contorno oscuro y, si se pide, sombra en el suelo ([x, y, rx]). */
  prop(draw: () => void, shadow?: [number, number, number]): this {
    const base = this.ctx;
    if (shadow) this.oval(shadow[0], shadow[1], shadow[2], Math.max(2, shadow[2] * 0.3), '#1a1230', 0.32);
    const layer = document.createElement('canvas');
    layer.width = this.w;
    layer.height = this.h;
    const ctx = layer.getContext('2d')!;
    ctx.setTransform(base.getTransform());
    this.stack.push(base);
    this.ctx = ctx;
    draw();
    this.ctx = this.stack.pop()!;
    // Contorno: la silueta en oscuro, corrida un píxel a cada lado, por debajo
    const ink = document.createElement('canvas');
    ink.width = this.w;
    ink.height = this.h;
    const ic = ink.getContext('2d')!;
    ic.drawImage(layer, 0, 0);
    ic.globalCompositeOperation = 'source-in';
    ic.fillStyle = INK;
    ic.fillRect(0, 0, this.w, this.h);
    base.save();
    base.setTransform(1, 0, 0, 1, 0, 0);
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) base.drawImage(ink, dx, dy);
    base.drawImage(layer, 0, 0);
    base.restore();
    return this;
  }
}

// --- Piezas que se repiten en varios decorados ---

export interface Look { skin?: string; hair: string; coat: string; pants?: string; accent: string; hat?: 'gorra' | 'ala' | 'capucha' | 'cinta' | 'cofia'; apron?: string; beard?: boolean }

/** Persona de frente, de 20 × 32, con los pies en (x, y). `closed`: ojos cerrados (parpadeo). */
export function person(p: Pix, x: number, y: number, o: Look) {
  const skin = o.skin ?? '#f2c49b';
  const pants = o.pants ?? '#3b4468';
  p.prop(() => {
    // Piernas y zapatos
    p.box(x - 5, y - 8, 4, 7, pants).box(x + 1, y - 8, 4, 7, pants).r(x - 6, y - 2, 5, 2, '#33263a').r(x + 1, y - 2, 5, 2, '#33263a');
    // Cuerpo y brazos
    p.box(x - 6, y - 18, 12, 11, o.coat).box(x - 9, y - 17, 3, 8, dark(o.coat, 0.12)).box(x + 6, y - 17, 3, 8, dark(o.coat, 0.2));
    p.r(x - 9, y - 9, 3, 2, skin).r(x + 6, y - 9, 3, 2, dark(skin, 0.12));
    if (o.apron) p.box(x - 4, y - 14, 8, 9, o.apron).r(x - 3, y - 18, 1, 4, o.apron).r(x + 2, y - 18, 1, 4, o.apron);
    else p.r(x - 1, y - 17, 2, 9, o.accent);
    p.r(x - 5, y - 18, 10, 2, o.accent);
    // Cabeza
    p.oval(x, y - 25, 7, 7, dark(skin, 0.18)).oval(x - 0.5, y - 25.5, 6, 6, skin);
    p.r(x - 4, y - 25, 2, 3, INK).r(x + 2, y - 25, 2, 3, INK).r(x - 4, y - 25, 1, 1, '#ffffff').r(x + 2, y - 25, 1, 1, '#ffffff');
    p.r(x - 6, y - 22, 2, 1, '#e88f80').r(x + 4, y - 22, 2, 1, '#e88f80').r(x - 1, y - 21, 2, 1, dark(skin, 0.45));
    if (o.beard) p.oval(x, y - 20, 5, 3, o.hair).r(x - 1, y - 21, 2, 1, dark(skin, 0.45));
    // Pelo y sombrero
    p.oval(x, y - 30, 7, 3, o.hair).r(x - 7, y - 30, 2, 6, o.hair).r(x + 5, y - 30, 2, 6, dark(o.hair, 0.2)).r(x - 5, y - 32, 5, 1, lite(o.hair, 0.3));
    if (o.hat === 'gorra') p.oval(x, y - 31, 7, 4, o.accent).r(x - 4, y - 34, 4, 1, lite(o.accent)).r(x - 8, y - 29, 16, 2, dark(o.accent)).r(x - 2, y - 33, 4, 3, '#ffffff');
    if (o.hat === 'ala') p.oval(x, y - 32, 6, 4, o.accent).oval(x, y - 29, 11, 2, dark(o.accent, 0.15)).r(x - 6, y - 31, 12, 1, dark(o.accent, 0.5));
    if (o.hat === 'cinta') p.r(x - 7, y - 29, 14, 2, o.accent).r(x + 7, y - 28, 3, 1, o.accent).r(x + 7, y - 26, 2, 1, o.accent);
    if (o.hat === 'cofia') p.oval(x, y - 32, 6, 3, '#ffffff').r(x - 1, y - 34, 2, 4, '#e8505b').r(x - 2, y - 33, 4, 2, '#e8505b');
    if (o.hat === 'capucha') {
      p.oval(x, y - 28, 9, 7, o.coat).oval(x, y - 24, 6, 5, '#251a38').r(x - 4, y - 25, 3, 2, '#ffd34d').r(x + 1, y - 25, 3, 2, '#ffd34d').r(x - 6, y - 34, 5, 1, lite(o.coat));
    }
  }, [x, y, 9]);
}

/** Suelo de losas irregulares con cenefa, en elipse o en rectángulo de esquinas cortadas. */
export function slabs(p: Pix, rx: number, ry: number, c: string, o: { oval?: boolean; edge?: string; cw?: number; ch?: number } = {}) {
  const { cw = 18, ch = 10 } = o;
  const edge = o.edge ?? dark(c, 0.3);
  const cut = 10;
  const half = (y: number) => (o.oval ? Math.floor(rx * Math.sqrt(Math.max(0, 1 - (y / (ry + 0.5)) ** 2))) : rx - Math.max(0, cut - (ry - Math.abs(y))));
  for (let y = -ry; y <= ry; y++) p.r(-half(y) + 2, y + 4, half(y) * 2 + 1, 1, '#1a1230', 0.25);
  for (let y = -ry; y <= ry; y++) {
    const w = half(y);
    p.r(-w, y, w * 2 + 1, 1, INK);
    if (w > 1 && Math.abs(y) < ry) p.r(-w + 1, y, w * 2 - 1, 1, edge);
    if (w > 5 && Math.abs(y) < ry - 4) p.r(-w + 5, y, w * 2 - 9, 1, c);
  }
  p.ctx.globalCompositeOperation = 'source-atop';
  const inX = (x: number, y: number, m: number) => Math.abs(y) < ry - m && Math.abs(x) < half(y) - m;
  for (let row = 0, y = -ry; y < ry; y += ch, row++) {
    for (let x = -rx - (row % 2 ? cw / 2 : 0); x < rx; x += cw) {
      const t = p.rnd();
      const col = t < 0.25 ? lite(c, 0.12) : t < 0.5 ? dark(c, 0.09) : c;
      for (let j = 0; j < ch; j++) for (let i = 0; i < cw; i++) {
        if (!inX(x + i, y + j, 6)) continue;
        const seam = i === 0 || j === 0;
        p.r(x + i, y + j, 1, 1, seam ? dark(c, 0.3) : j === 1 ? lite(col, 0.16) : col);
      }
    }
  }
  p.ctx.globalCompositeOperation = 'source-over';
  p.specks(-rx, -ry, rx * 2, ry * 2, Math.round((rx * ry) / 90), [dark(c, 0.25), lite(c, 0.3)], 0.6);
}

/** Alfombra con ribete dorado y dibujo de rombos. */
export function rug(p: Pix, x: number, y: number, w: number, h: number, c: string, gold = '#e8b84a') {
  p.r(x + 2, y + 3, w, h, '#1a1230', 0.25);
  p.r(x, y, w, h, INK).r(x + 1, y + 1, w - 2, h - 2, dark(c, 0.25)).r(x + 3, y + 3, w - 6, h - 6, gold).r(x + 4, y + 4, w - 8, h - 8, c);
  p.r(x + 7, y + 7, w - 14, 1, gold, 0.8).r(x + 7, y + h - 8, w - 14, 1, gold, 0.8).r(x + 7, y + 7, 1, h - 14, gold, 0.8).r(x + w - 8, y + 7, 1, h - 14, gold, 0.8);
  for (let i = 14; i < w - 12; i += 12) for (let j = 14; j < h - 10; j += 10) {
    const a = ((i + j) / 2) % 2 ? 0.35 : 0.22;
    p.r(x + i, y + j - 2, 1, 5, lite(c, 0.4), a).r(x + i - 2, y + j, 5, 1, lite(c, 0.4), a);
  }
  // Flecos
  for (let j = 2; j < h - 1; j += 3) p.r(x - 2, y + j, 2, 1, gold).r(x + w, y + j, 2, 1, gold);
}

export function crate(p: Pix, x: number, y: number, w = 18, h = 15) {
  p.prop(() => {
    p.box(x, y, w, h, '#a8713c').r(x, y, w, 4, '#c98f52').r(x, y + 4, w, 1, '#6b4222');
    p.r(x + 2, y + 5, 2, h - 7, '#c98f52').r(x + w - 4, y + 5, 2, h - 7, '#8a5a2e').line(x + 4, y + h - 4, x + w - 5, y + 6, '#c98f52', 2);
  }, [x + w / 2, y + h, w / 2 + 1]);
}

export function barrel(p: Pix, x: number, y: number, c = '#9a6034') {
  p.prop(() => {
    p.oval(x, y - 9, 7, 9, dark(c, 0.1)).r(x - 6, y - 16, 12, 15, c).r(x - 5, y - 16, 2, 15, lite(c, 0.25)).r(x + 3, y - 16, 2, 15, dark(c));
    p.r(x - 7, y - 13, 14, 2, '#8c93a8').r(x - 7, y - 5, 14, 2, '#8c93a8').oval(x, y - 17, 6, 2, lite(c, 0.15)).oval(x, y - 17, 4, 1, dark(c, 0.3));
  }, [x, y, 8]);
}

export function sack(p: Pix, x: number, y: number, c = '#cfa56a', coins = false) {
  p.prop(() => {
    p.ball(x, y - 6, 8, c, 7).r(x - 3, y - 14, 6, 3, dark(c, 0.15)).r(x - 4, y - 12, 8, 1, '#8a4b2a');
    if (coins) p.oval(x, y - 14, 5, 2, '#ffd34d').r(x - 2, y - 15, 2, 1, '#fff6d8').r(x - 1, y - 7, 3, 4, '#ffd34d');
  }, [x, y, 9]);
}

export function pot(p: Pix, x: number, y: number, leaf = '#3f9d4a', flower?: string) {
  p.prop(() => {
    p.box(x - 5, y - 8, 10, 8, '#c8643c').r(x - 6, y - 9, 12, 2, '#e08552');
    for (const [dx, dy, r] of [[-5, -13, 4], [5, -13, 4], [0, -17, 5], [0, -12, 5]]) p.ball(x + dx, y + dy, r, leaf);
    if (flower) for (const [dx, dy] of [[-5, -15], [4, -17], [0, -21], [2, -11]]) p.r(x + dx - 1, y + dy, 3, 1, flower).r(x + dx, y + dy - 1, 1, 3, flower).r(x + dx, y + dy, 1, 1, '#fff3a0');
  }, [x, y, 8]);
}

/** Columna de piedra con capitel; `h` alto del fuste. `broken`: partida. */
export function column(p: Pix, x: number, y: number, h: number, c = '#8f93ad', broken = false) {
  p.prop(() => {
    p.box(x - 7, y - 4, 14, 4, c).box(x - 5, y - 4 - h, 10, h, c);
    for (const dx of [-3, 0, 3]) p.r(x + dx, y - 3 - h, 1, h - 1, dark(c, 0.2));
    if (broken) p.r(x + 1, y - 4 - h, 4, 3, dark(c, 0.55)).r(x + 3, y - 1 - h, 2, 2, dark(c, 0.55));
    else p.box(x - 7, y - 8 - h, 14, 4, lite(c, 0.12));
  }, [x, y, 8]);
}

/** Farola o brasero: las llamas las anima la escena. */
export function brazier(p: Pix, x: number, y: number, c = '#5a5f78') {
  p.prop(() => {
    p.r(x - 1, y - 12, 3, 11, c).box(x - 4, y - 2, 9, 2, c).box(x - 5, y - 16, 11, 5, c).r(x - 4, y - 17, 9, 1, '#e8702a');
  }, [x, y, 6]);
}

/** Banderola colgada de un palo. */
export function banner(p: Pix, x: number, y: number, c: string, mark: string) {
  p.prop(() => {
    p.r(x - 1, y - 44, 2, 44, '#7a5230').box(x - 9, y - 43, 18, 2, '#a8713c');
    p.r(x - 8, y - 41, 16, 24, c).r(x - 8, y - 41, 2, 24, lite(c, 0.2)).r(x + 6, y - 41, 2, 24, dark(c, 0.25));
    for (let i = 0; i < 8; i++) p.r(x - 8 + i, y - 17, 1, i, c).r(x + 7 - i, y - 17, 1, i, dark(c, 0.15));
    p.oval(x, y - 30, 5, 5, '#ffffff').r(x - 5, y - 30, 11, 1, INK).oval(x, y - 33, 3, 1, mark).r(x - 4, y - 32, 9, 2, mark).oval(x, y - 30, 1, 1, INK);
  }, [x, y, 5]);
}

/** Poké Ball de decoración. */
export function pokeball(p: Pix, x: number, y: number, r: number, c = '#e8434a') {
  p.oval(x, y, r, r, INK).oval(x, y, r - 1, r - 1, '#f4f2ea');
  for (let j = -r + 1; j < 0; j++) {
    const h = Math.floor(Math.sqrt((r - 1) ** 2 - j * j));
    p.r(x - h, y + j, h * 2 + 1, 1, j < -r / 2 ? lite(c, 0.2) : c);
  }
  p.r(x - r + 1, y, r * 2 - 1, 1, INK).oval(x, y, Math.max(1, r * 0.3), Math.max(1, r * 0.3), INK).r(x - (r > 4 ? 1 : 0), y - (r > 4 ? 1 : 0), r > 4 ? 2 : 1, r > 4 ? 2 : 1, '#ffffff');
}
