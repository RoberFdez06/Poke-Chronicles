import Phaser from 'phaser';
import { COVER_H, COVER_W, DCX, DCY } from './layout';
import { mobileUi, rowHitHeight } from './uiScale';
import { ARROW, COLORS, FONT, drawBox, HEX, textStyle } from './theme';
import { fitTextLine } from './fitText';
import { sfx } from './audio';
import { keyCode } from './keys';
import { loadKeys } from '../data/save';

const NAVY = COLORS.navy;
const PANEL = COLORS.panel;
const GOLD = COLORS.gold;

type Key = Phaser.Input.Keyboard.Key;
type KeyName = 'UP' | 'DOWN' | 'LEFT' | 'RIGHT' | 'W' | 'A' | 'S' | 'D' | 'ENTER' | 'SPACE' | 'ESC' | 'BACKSPACE' | 'P';

export interface NavState {
  dx: number;
  dy: number;
  /** Enter / espacio / A. */
  ok: boolean;
  /** Esc / B. */
  back: boolean;
  /** P / Start. */
  pause: boolean;
}

/**
 * Lectura de menús con teclado y mando (el ratón va en los botones de MenuList).
 * Al crearse toma el estado actual del mando, así un botón que ya estaba pulsado no cuenta.
 */
export class NavInput {
  private keys: Record<KeyName, Key>;
  private prev: Record<string, boolean>;

  constructor(private scene: Phaser.Scene) {
    // Las flechas, espacio y Retroceso valen siempre; moverse, aceptar, volver y pausa siguen las teclas de Ajustes (T44)
    const b = loadKeys();
    const kb = scene.input.keyboard!;
    const add = (name: string) => kb.addKey(keyCode(name), false);
    this.keys = {
      UP: add('UP'), DOWN: add('DOWN'), LEFT: add('LEFT'), RIGHT: add('RIGHT'),
      W: add(b.up), A: add(b.left), S: add(b.down), D: add(b.right),
      ENTER: add(b.accept), SPACE: add('SPACE'), ESC: add(b.back), BACKSPACE: add('BACKSPACE'), P: add(b.pause),
    };
    // Las teclas que ya estaban pulsadas al abrir no cuentan
    // Las teclas pulsadas al abrir no cuentan, y se olvida un "pulsada" viejo: si su soltar llegó mientras esta
    // escena estaba parada, Phaser la creería aún pulsada y la siguiente pulsación no contaría (había que darle 2 veces)
    Object.values(this.keys).forEach((k) => k.reset());
    this.prev = this.padNow();
    // Un botón que sigue pulsado de la pantalla anterior (o un mando que se conecta justo ahora) no cuenta: se espera un momento
    this.born = scene.time.now;
  }

  private born = 0;

  private padNow(): Record<string, boolean> {
    const pad = this.scene.input.gamepad?.getPad(0);
    if (!pad || !pad.connected) return {};
    return {
      up: pad.up || pad.leftStick.y < -0.5,
      down: pad.down || pad.leftStick.y > 0.5,
      left: pad.left || pad.leftStick.x < -0.5,
      right: pad.right || pad.leftStick.x > 0.5,
      ok: pad.A,
      back: pad.B,
      pause: !!pad.buttons[9]?.pressed || !!pad.buttons[8]?.pressed,
    };
  }

  read(): NavState {
    const J = Phaser.Input.Keyboard.JustDown;
    const k = this.keys;
    const s: NavState = {
      dx: (J(k.RIGHT) || J(k.D) ? 1 : 0) - (J(k.LEFT) || J(k.A) ? 1 : 0),
      dy: (J(k.DOWN) || J(k.S) ? 1 : 0) - (J(k.UP) || J(k.W) ? 1 : 0),
      ok: J(k.ENTER) || J(k.SPACE),
      // Retroceso también vuelve: en pantalla completa el navegador se queda el Esc
      back: J(k.ESC) || J(k.BACKSPACE),
      pause: J(k.P),
    };
    const now = this.padNow();
    // Los primeros 300 ms solo se mira cuándo se suelta: lo que ya estaba apretado no vale como pulsación nueva
    const warm = this.scene.time.now - this.born < 300;
    const edge = (name: string) => !warm && !!now[name] && !this.prev[name];
    if (edge('up')) s.dy -= 1;
    if (edge('down')) s.dy += 1;
    if (edge('left')) s.dx -= 1;
    if (edge('right')) s.dx += 1;
    if (edge('ok')) s.ok = true;
    if (edge('back')) s.back = true;
    if (edge('pause')) s.pause = true;
    this.prev = now;
    return s;
  }
}

export type PadButton = 'up' | 'down' | 'left' | 'right' | 'A' | 'B' | 'X' | 'Y' | 'LB' | 'RB' | 'LT' | 'RT' | 'L3' | 'R3';

/**
 * Botones del mando con flanco (una vez por pulsación), para lo que NavInput no cubre (X, Y, LB, RB)
 * o para pantallas donde el teclado se usa para escribir. Ignora lo que ya estaba pulsado al crearse.
 */
export class PadButtons {
  private prev: Partial<Record<PadButton, boolean>>;

  constructor(private scene: Phaser.Scene) {
    this.prev = this.now();
  }

  private now(): Partial<Record<PadButton, boolean>> {
    const pad = this.scene.input.gamepad?.getPad(0);
    if (!pad || !pad.connected) return {};
    return {
      up: pad.up || pad.leftStick.y < -0.5,
      down: pad.down || pad.leftStick.y > 0.5,
      left: pad.left || pad.leftStick.x < -0.5,
      right: pad.right || pad.leftStick.x > 0.5,
      A: pad.A,
      B: pad.B,
      X: pad.X,
      Y: pad.Y,
      LB: !!pad.buttons[4]?.pressed,
      RB: !!pad.buttons[5]?.pressed,
      LT: (pad.buttons[6]?.value ?? 0) > 0.5,
      RT: (pad.buttons[7]?.value ?? 0) > 0.5,
      L3: !!pad.buttons[10]?.pressed,
      R3: !!pad.buttons[11]?.pressed,
    };
  }

  /** Botones que se acaban de pulsar desde la última llamada. */
  read(): Set<PadButton> {
    const now = this.now();
    const out = new Set<PadButton>();
    for (const k of Object.keys(now) as PadButton[]) if (now[k] && !this.prev[k]) out.add(k);
    this.prev = now;
    return out;
  }
}

/** Pinta una fila propia; se llama cada vez que cambia si está elegida. */
export type RowPainter = (selected: boolean) => void;

export interface MenuListOptions {
  /** Filas con dibujo propio: monta lo que quiera en `box` y devuelve cómo pintar `bg`. Sin valor, fila normal. */
  row?: (box: Phaser.GameObjects.Container, bg: Phaser.GameObjects.Graphics, i: number) => RowPainter | undefined;
  w?: number;
  h?: number;
  gap?: number;
  fontSize?: number;
  depth?: number;
}

/** Columna de botones: ratón (pasar y clic), y move()/activate() para teclado y mando. */
export class MenuList {
  readonly container: Phaser.GameObjects.Container;
  private items: { bg: Phaser.GameObjects.Graphics; box: Phaser.GameObjects.Container; arrow: Phaser.GameObjects.Text; own?: RowPainter }[] = [];
  selected = 0;
  /** Solo la lista activa responde (las de debajo de un diálogo, no). */
  active = true;
  private w: number;
  private h: number;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    /** Textos de las opciones, en orden (los usan también las pruebas para ir a una por su nombre). */
    readonly labels: readonly string[],
    private onPick: (index: number) => void,
    opts: MenuListOptions = {},
  ) {
    this.w = opts.w ?? 300;
    this.h = opts.h ?? 54;
    const gap = opts.gap ?? 14;
    this.container = scene.add.container(x, y).setDepth(opts.depth ?? 0);
    labels.forEach((label, i) => {
      const bg = scene.add.graphics();
      const size = opts.fontSize ?? 24;
      const text = scene.add.text(0, 0, label, textStyle(size, HEX.text, { fontStyle: 'bold' })).setOrigin(0.5);
      // Textos largos (nombres de objetos, pistas): caben en la fila sin pisar la flecha ni salirse del cuadro
      if (text.width > this.w - 64) fitTextLine(text, this.w - 64, Math.max(10, size - 6));
      // Flecha de selección a la izquierda, como en los menús de los juegos
      const arrow = scene.add.text(-this.w / 2 + 14, 0, ARROW, textStyle(size - 4, HEX.gold)).setOrigin(0, 0.5);
      const box = scene.add.container(0, i * (this.h + gap), [bg, text, arrow]).setSize(this.w, this.h);
      const own = opts.row?.(box, bg, i);
      if (own) text.setVisible(false);
      // En móvil la zona de toque cubre también el hueco hasta la fila siguiente (filas más fáciles de acertar)
      const hitH = rowHitHeight(this.h, gap, mobileUi());
      box.setInteractive(new Phaser.Geom.Rectangle(0, (this.h - hitH) / 2, this.w, hitH) /* Phaser la centra solo */, Phaser.Geom.Rectangle.Contains);
      box.input!.cursor = 'pointer';
      box.on('pointerover', () => this.active && this.select(i));
      // Rueda del ratón: sube y baja por la lista (como las flechas)
      box.on('wheel', (_p: unknown, _dx: number, dy: number) => this.active && dy !== 0 && this.move(Math.sign(dy)));
      box.on('pointerdown', () => {
        if (!this.active) return;
        this.select(i);
        sfx('select');
        this.onPick(i);
      });
      this.container.add(box);
      this.items.push({ bg, box, arrow, own: own || undefined });
    });
    this.select(0);
  }

  select(i: number) {
    this.selected = i;
    this.items.forEach(({ bg, box, arrow, own }, k) => {
      const sel = k === i;
      bg.clear();
      if (own) own(sel);
      else drawBox(bg, -this.w / 2, -this.h / 2, this.w, this.h, { selected: sel });
      arrow.setVisible(sel && !own);
      box.setScale(sel ? 1.04 : 1);
    });
  }

  /** Apaga (semitransparente) una opción: sigue en la lista, pero quien la usa decide no hacer nada (T79). */
  setDimmed(i: number, dim: boolean) {
    this.items[i]?.box.setAlpha(dim ? 0.45 : 1);
  }

  move(d: number) {
    const n = this.items.length;
    if (d !== 0 && n > 0) this.select((this.selected + Math.sign(d) + n) % n);
  }

  activate() {
    sfx('select');
    this.onPick(this.selected);
  }

  destroy() {
    this.container.destroy();
  }
}

/** Fondo oscuro + panel para diálogos. El fondo se traga los clics. */
export function addPanel(scene: Phaser.Scene, x: number, y: number, w: number, h: number, depth: number) {
  const dim = scene.add.rectangle(DCX, DCY, COVER_W + 4, COVER_H + 4, 0x000000, 0.65).setInteractive();
  const panel = scene.add.graphics();
  drawBox(panel, x - w / 2, y - h / 2, w, h, { radius: 20 });
  return scene.add.container(0, 0, [dim, panel]).setDepth(depth);
}

export const UI = { FONT, NAVY, PANEL, GOLD, ...HEX };
