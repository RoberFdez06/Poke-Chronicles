// Qué trozos de la pantalla tienen algo dibujado en el escenario de píxel (pixelStage.ts), para no trabajar donde no hay
// nada: la vista se parte en bloques y se marcan los que toca cada forma. Sin importar Phaser (solo sus tipos): se
// prueba con node --test.
import type Phaser from 'phaser';

/** Lo que se ve: primera casilla, cuántas y lado de cada una en unidades del mundo. */
export interface View { c0: number; r0: number; cols: number; rows: number; side: number }
/** Rectángulo de casillas, contadas desde la primera que se ve. */
export interface Run { x0: number; y0: number; x1: number; y1: number }

/** Lado de un bloque, en casillas. */
export const BLOCK = 8;
/** Casillas de más alrededor de cada forma: el contorno y algo de holgura. */
const EDGE = 2;

export class Blocks {
  readonly view: View;
  readonly nx: number;
  readonly ny: number;
  readonly on: Uint8Array;
  constructor(view: View) {
    this.view = view;
    this.nx = Math.ceil(view.cols / BLOCK);
    this.ny = Math.ceil(view.rows / BLOCK);
    this.on = new Uint8Array(this.nx * this.ny);
  }

  /** Marca los bloques que toca una caja del mundo. */
  mark(x0: number, y0: number, x1: number, y1: number) {
    const { c0, r0, side } = this.view;
    const i0 = Math.max(0, Math.floor((Math.floor(x0 / side) - c0 - EDGE) / BLOCK));
    const i1 = Math.min(this.nx - 1, Math.floor((Math.ceil(x1 / side) - c0 + EDGE) / BLOCK));
    const j0 = Math.max(0, Math.floor((Math.floor(y0 / side) - r0 - EDGE) / BLOCK));
    const j1 = Math.min(this.ny - 1, Math.floor((Math.ceil(y1 / side) - r0 + EDGE) / BLOCK));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) this.on[j * this.nx + i] = 1;
  }

  markAll() {
    this.on.fill(1);
  }

  /** Los bloques marcados en rectángulos que no se pisan: tramos de cada fila, juntando los que siguen igual debajo. */
  runs(): Run[] {
    const { cols, rows } = this.view;
    const out: Run[] = [];
    let above = new Map<number, Run>();
    for (let j = 0; j < this.ny; j++) {
      const here = new Map<number, Run>();
      for (let i = 0; i < this.nx; i++) {
        if (!this.on[j * this.nx + i]) continue;
        const from = i;
        while (i + 1 < this.nx && this.on[j * this.nx + i + 1]) i++;
        const x0 = from * BLOCK;
        const x1 = Math.min(cols, (i + 1) * BLOCK);
        const y1 = Math.min(rows, (j + 1) * BLOCK);
        const up = above.get(x0);
        if (up?.x1 === x1) {
          up.y1 = y1;
          here.set(x0, up);
        } else {
          const run = { x0, y0: j * BLOCK, x1, y1 };
          out.push(run);
          here.set(x0, run);
        }
      }
      above = here;
    }
    return out;
  }
}

/** Números que lleva detrás cada orden de un Graphics (phaser/src/gameobjects/graphics/Commands.js). */
const ARGS: Readonly<Record<number, number>> = { 0: 7, 3: 4, 4: 2, 5: 2, 6: 3, 7: 2, 10: 6, 11: 6, 16: 2, 17: 2, 18: 1, 21: 8, 22: 6 };
const ARC = 0;
const BEGIN_PATH = 1;
const FILL_RECT = 3;
const LINE_TO = 4;
const MOVE_TO = 5;
const LINE_STYLE = 6;
const FILL_PATH = 8;
const STROKE_PATH = 9;
const FILL_TRIANGLE = 10;
const STROKE_TRIANGLE = 11;
const TRANSLATE = 16;
const SCALE = 17;
const ROTATE = 18;
const LINE_GRADIENT = 22;

/** Dónde está puesto un objeto dentro de su contenedor (o en el mundo). */
interface Placed { x: number; y: number; scaleX: number; scaleY: number; rotation: number }
/** De las coordenadas de un objeto al mundo: x = a·x + c·y + e, y = b·x + d·y + f. */
type Matrix = readonly [a: number, b: number, c: number, d: number, e: number, f: number];

/** La matriz de un objeto puesto dentro de `up`. */
export function placed(o: Placed, up: Matrix = [1, 0, 0, 1, 0, 0]): Matrix {
  const [a, b, c, d, e, f] = up;
  const ox = Math.cos(o.rotation) * o.scaleX;
  const oy = Math.sin(o.rotation) * o.scaleX;
  const px = -Math.sin(o.rotation) * o.scaleY;
  const py = Math.cos(o.rotation) * o.scaleY;
  return [a * ox + c * oy, b * ox + d * oy, a * px + c * py, b * px + d * py, a * o.x + c * o.y + e, b * o.x + d * o.y + f];
}

/** Marca lo que pintan las órdenes de un Graphics, forma a forma. */
export function markCommands(b: Blocks, cmd: readonly unknown[], m: Matrix) {
  const [ma, mb, mc, md, me, mf] = m;
  const grow = Math.max(Math.hypot(ma, mb), Math.hypot(mc, md));
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  let line = 0;
  const reset = () => {
    x0 = y0 = Infinity;
    x1 = y1 = -Infinity;
  };
  const add = (x: number, y: number) => {
    const wx = ma * x + mc * y + me;
    const wy = mb * x + md * y + mf;
    if (wx < x0) x0 = wx;
    if (wx > x1) x1 = wx;
    if (wy < y0) y0 = wy;
    if (wy > y1) y1 = wy;
  };
  const corners = (l: number, t: number, r: number, d: number) => {
    add(l, t);
    add(r, t);
    add(l, d);
    add(r, d);
  };
  const mark = (pad = 0) => {
    if (x1 >= x0) b.mark(x0 - pad, y0 - pad, x1 + pad, y1 + pad);
  };
  for (let i = 0; i < cmd.length; ) {
    const k = cmd[i] as number;
    const at = (n: number) => cmd[i + 1 + n] as number;
    // El grosor de la línea, entero a cada lado: así entran los picos de las esquinas
    const pad = line * grow;
    if (k === LINE_TO || k === MOVE_TO) add(at(0), at(1));
    else if (k === ARC) corners(at(0) - at(2), at(1) - at(2), at(0) + at(2), at(1) + at(2));
    else if (k === BEGIN_PATH) reset();
    else if (k === FILL_PATH) mark();
    else if (k === STROKE_PATH) mark(pad);
    else if (k === FILL_RECT || k === FILL_TRIANGLE || k === STROKE_TRIANGLE) {
      const keep = [x0, y0, x1, y1];
      reset();
      if (k === FILL_RECT) corners(at(0), at(1), at(0) + at(2), at(1) + at(3));
      else for (let n = 0; n < 6; n += 2) add(at(n), at(n + 1));
      mark(k === STROKE_TRIANGLE ? pad : 0);
      [x0, y0, x1, y1] = keep;
    } else if (k === LINE_STYLE || k === LINE_GRADIENT) line = at(0);
    // Girar o mover a mitad del dibujo: no se sigue la cuenta
    else if (k === TRANSLATE || k === SCALE || k === ROTATE) return b.markAll();
    i += 1 + (ARGS[k] ?? 0);
  }
}

type Item = Phaser.GameObjects.GameObject & Placed & {
  visible: boolean; alpha: number; commandBuffer?: unknown[]; list?: Phaser.GameObjects.GameObject[]; scrollFactorX?: number; scrollFactorY?: number;
  getBounds?(): { left: number; top: number; right: number; bottom: number };
};

/** Marca lo que ocupa un objeto del escenario; de un contenedor, lo que llevan dentro (Phaser no mide los Graphics). */
export function markObject(b: Blocks, go: Phaser.GameObjects.GameObject, up?: Matrix) {
  const o = go as Item;
  if (!o.visible || o.alpha === 0) return;
  if ((o.scrollFactorX ?? 1) !== 1 || (o.scrollFactorY ?? 1) !== 1) return b.markAll();
  if (o.commandBuffer) return markCommands(b, o.commandBuffer, placed(o, up));
  if (o.list) {
    const m = placed(o, up);
    return o.list.forEach((child) => markObject(b, child, m));
  }
  if (!o.getBounds) return b.markAll();
  // Lo demás (imágenes, formas) ya cuenta con su contenedor
  const r = o.getBounds();
  b.mark(r.left, r.top, r.right, r.bottom);
}
