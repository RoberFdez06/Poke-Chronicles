// Joysticks táctiles de la partida (solo en móvil o tableta: data/controls.ts `touchOnlyDevice`), con varios dedos a la
// vez. Son flotantes: el de moverse nace donde toques en la mitad izquierda y el de apuntar y disparar en la derecha,
// fuera de los botones. La base sale donde empieza el dedo, el pomo lo sigue y al soltar se esconde; queda una pista tenue
// de dónde tocar. Los botones (poderes, Parry, Esquiva, bomba…) son los cuadros de la interfaz (scenes/bigHud.ts).
// La parte pura está en data/touchPad.ts (vector y zonas) y data/touchPointers.ts (qué dedo lleva cada uno).
import Phaser from 'phaser';
import { OFF, W } from './layout';
import { stickVector, stickZone, tapOf, STICK_KNOB, STICK_R, type PadRect } from '../data/touchPad';
import { lowFx } from './theme';
import { noFingersLeft, StickArbiter, type Release, type StickSide } from '../data/touchPointers';

/** Radio y sitio de la pista tenue de cada joystick cuando no se toca (coordenadas del diseño, sobre el suelo). */
export interface StickLayout {
  r: number;
  move: { x: number; y: number };
  aim: { x: number; y: number };
}
const DEFAULT_LAYOUT: StickLayout = { r: STICK_R, move: { x: 385, y: 810 }, aim: { x: W - 385, y: 810 } };
/** Opacidad de la pista (y de la base y el pomo mientras se usa). */
const HINT_ALPHA = 0.2;
const BASE_ALPHA = 0.32;
const KNOB_ALPHA = 0.6;

interface Stick {
  color: number;
  base: Phaser.GameObjects.Arc;
  knob: Phaser.GameObjects.Arc;
  hint: Phaser.GameObjects.Arc;
  origin: { x: number; y: number };
  pointer: number | null;
  vec: Phaser.Math.Vector2;
}

export class TouchControls {
  private sticks: Record<StickSide, Stick>;
  private objects: Phaser.GameObjects.GameObject[] = [];
  /** Árbitro de los joysticks (dedo por stick, dedos en espera y dedos perdidos: data/touchPointers.ts). */
  private arb = new StickArbiter();
  private dead = false;
  /** Escena en pausa o dormida: no nace ningún joystick. */
  private hidden = false;
  private r = STICK_R;
  /** Dónde y cuándo se apoyó el dedo de apuntar, para saber si ha sido un toque. */
  private tapFrom?: { id: number; x: number; y: number; at: number };

  constructor(
    private scene: Phaser.Scene,
    /** Mete cada objeto en la capa del HUD (cámara sin zoom, con el diseño de 1920 centrado). */
    add: (o: Phaser.GameObjects.GameObject) => void,
    /** Zonas donde un dedo no hace nacer un joystick (botones, minimapa, consejo…); se piden en cada toque. */
    private blocked: () => readonly PadRect[] = () => [],
    /** Toque rápido en el lado de apuntar, o gesto hacia un lado (con su dirección). */
    private onTap: (dir: { x: number; y: number } | null) => void = () => undefined,
    layout: StickLayout = DEFAULT_LAYOUT,
  ) {
    // Hasta 5 dedos: dos joysticks y botones a la vez (al rehacer los controles no se añaden más)
    const mgr = scene.input.manager;
    if (!mgr || mgr.pointersTotal < 6) scene.input.addPointer(4);
    const keep = <T extends Phaser.GameObjects.GameObject>(o: T): T => {
      add(o);
      this.objects.push(o);
      return o;
    };
    const stick = (side: StickSide, color: number): Stick => {
      const h = layout[side];
      return {
        color,
        hint: keep(scene.add.circle(h.x, h.y, STICK_R, 0xffffff, 0).setStrokeStyle(4, color, HINT_ALPHA)),
        base: keep(scene.add.circle(h.x, h.y, STICK_R, 0x000000, BASE_ALPHA * 0.6).setStrokeStyle(5, color, BASE_ALPHA * 2).setVisible(false)),
        knob: keep(scene.add.circle(h.x, h.y, STICK_KNOB, color, KNOB_ALPHA).setStrokeStyle(3, 0xffffff, 0.7).setVisible(false)),
        origin: { ...h },
        pointer: null,
        vec: new Phaser.Math.Vector2(),
      };
    };
    this.sticks = { move: stick('move', 0x8fd3ff), aim: stick('aim', 0xff9a7a) };
    this.place(layout);

    scene.events.on(Phaser.Scenes.Events.PAUSE, this.onPause);
    scene.events.on(Phaser.Scenes.Events.SLEEP, this.onPause);
    scene.events.on(Phaser.Scenes.Events.RESUME, this.onResume);
    scene.events.on(Phaser.Scenes.Events.WAKE, this.onResume);
    scene.input.on('pointerdown', this.onDown, this);
    scene.input.on('pointermove', this.onMove, this);
    scene.input.on('pointerup', this.onUp, this);
    scene.input.on('pointerupoutside', this.onUp, this);
    scene.events.on(Phaser.Scenes.Events.UPDATE, this.tick, this);
    // Seguro: al perder el foco, ocultar la pestaña, salir de la página o girar el móvil se sueltan todos los dedos;
    // y cuando el navegador dice que ya no queda ninguno apoyado, también
    if (typeof window !== 'undefined') {
      for (const ev of ['blur', 'pagehide', 'orientationchange'] as const) window.addEventListener(ev, this.releaseAll);
      document.addEventListener('visibilitychange', this.releaseAll);
      for (const ev of ['touchend', 'touchcancel'] as const) window.addEventListener(ev, this.onWindowTouch, { capture: true, passive: true });
    }
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.destroy());
  }

  private onWindowTouch = (e: TouchEvent) => {
    if (!noFingersLeft(e.type, e.touches.length)) return;
    // Esto llega antes que el pointerup: el toque que se está soltando aún tiene que contar
    const tap = e.type === 'touchend' ? this.tapFrom : undefined;
    this.releaseAll();
    this.tapFrom = tap;
  };
  private onPause = () => {
    this.releaseAll();
    this.hidden = true;
  };
  private onResume = () => {
    this.hidden = false;
  };

  /** Tamaño y sitio de los joysticks (cambian al girar el móvil o al esconderse las barras del navegador). */
  place(l: StickLayout) {
    if (this.dead) return; // los de la partida anterior, mientras se monta la nueva
    this.r = l.r;
    for (const side of ['move', 'aim'] as const) {
      const s = this.sticks[side];
      s.hint.setRadius(l.r).setPosition(l[side].x, l[side].y);
      s.base.setRadius(l.r);
      s.knob.setRadius((STICK_KNOB * l.r) / STICK_R);
    }
  }

  /** La pista de apuntar sobra si el Pokémon dispara solo. */
  hintAim = true;

  /** Dirección de movimiento (largo 0 a 1). */
  get move(): Phaser.Math.Vector2 {
    return this.sticks.move.vec;
  }

  /** Dirección de disparo (largo 0 si no se dispara). */
  get aim(): Phaser.Math.Vector2 {
    return this.sticks.aim.vec;
  }

  /** Depuración y pruebas: qué dedo tiene cada stick. */
  get held(): { move: number | null; aim: number | null } {
    return { move: this.sticks.move.pointer, aim: this.sticks.aim.pointer };
  }

  private onDown(p: Phaser.Input.Pointer) {
    if (this.hidden) return;
    const x = p.x - OFF;
    const side = stickZone(x, p.y, W, this.blocked());
    if (side === 'aim') this.tapFrom = { id: p.id, x, y: p.y, at: performance.now() };
    if (side && this.arb.down({ id: p.id, side, x, y: p.y, t: this.scene.time.now })) this.start(this.sticks[side], p.id, x, p.y);
  }

  /** El dedo `id` se queda el stick y su base nace en (x, y). */
  private start(s: Stick, id: number, x: number, y: number) {
    s.pointer = id;
    s.origin = { x, y };
    s.base.setPosition(x, y).setVisible(true);
    s.knob.setPosition(x, y).setVisible(true);
    s.hint.setVisible(false);
    s.vec.set(0, 0);
  }

  private onMove(p: Phaser.Input.Pointer) {
    const x = p.x - OFF;
    const side = this.arb.move(p.id, x, p.y, this.scene.time.now);
    if (!side) return;
    const s = this.sticks[side];
    const v = stickVector(s.origin, { x, y: p.y }, this.r);
    s.origin = { x: v.baseX, y: v.baseY };
    s.vec.set(v.x, v.y);
    s.base.setPosition(v.baseX, v.baseY);
    s.knob.setPosition(v.knobX, v.knobY);
  }

  private onUp(p: Phaser.Input.Pointer) {
    const t = this.tapFrom;
    if (t && t.id === p.id) {
      this.tapFrom = undefined;
      const tap = this.hidden ? undefined : tapOf(t, { x: p.x - OFF, y: p.y }, performance.now() - t.at, this.r);
      if (tap !== undefined) this.onTap(tap);
    }
    const r = this.arb.up(p.id);
    if (r) this.applyRelease(r);
  }

  /** Stick soltado por el árbitro; si un dedo esperaba en ese lado, el stick nace donde está ese dedo. */
  private applyRelease(r: Release) {
    const s = this.sticks[r.side];
    this.release(s);
    if (r.adopt) this.start(s, r.adopt.id, r.adopt.x, r.adopt.y);
  }

  private release(s: Stick) {
    s.pointer = null;
    s.vec.set(0, 0);
    s.base.setVisible(false);
    s.knob.setVisible(false);
    s.hint.setVisible(true);
  }

  private releaseAll = () => {
    if (this.dead) return;
    this.tapFrom = undefined;
    this.arb.releaseAll();
    for (const s of Object.values(this.sticks)) if (s.pointer !== null) this.release(s);
  };

  private tick() {
    // Dedo perdido (sin pointerup): si Phaser ya no lo tiene pulsado, se suelta (y adopta el que espere)
    const ptrs = this.scene.input.manager?.pointers ?? [];
    for (const r of this.arb.sync((id) => ptrs.find((q) => q.id === id)?.isDown === true)) this.applyRelease(r);
    this.sticks.aim.hint.setAlpha(this.hintAim ? 1 : 0);
    if (lowFx()) return;
    // Pista: respira muy suave para que se vea que ahí se toca
    const a = HINT_ALPHA * (0.75 + 0.25 * Math.sin(this.scene.time.now / 600));
    for (const s of Object.values(this.sticks)) if (s.pointer === null) s.hint.setStrokeStyle(4, s.color, a);
  }

  destroy() {
    if (this.dead) return;
    this.releaseAll();
    this.dead = true;
    const { events, input } = this.scene;
    events.off(Phaser.Scenes.Events.PAUSE, this.onPause);
    events.off(Phaser.Scenes.Events.SLEEP, this.onPause);
    events.off(Phaser.Scenes.Events.RESUME, this.onResume);
    events.off(Phaser.Scenes.Events.WAKE, this.onResume);
    events.off(Phaser.Scenes.Events.UPDATE, this.tick, this);
    input.off('pointerdown', this.onDown, this);
    input.off('pointermove', this.onMove, this);
    input.off('pointerup', this.onUp, this);
    input.off('pointerupoutside', this.onUp, this);
    if (typeof window !== 'undefined') {
      for (const ev of ['blur', 'pagehide', 'orientationchange'] as const) window.removeEventListener(ev, this.releaseAll);
      document.removeEventListener('visibilitychange', this.releaseAll);
      for (const ev of ['touchend', 'touchcancel'] as const) window.removeEventListener(ev, this.onWindowTouch, { capture: true });
    }
    this.objects.forEach((o) => o.destroy());
    this.objects = [];
  }
}
