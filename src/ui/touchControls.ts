// Controles táctiles de la partida (solo en móvil o tableta: data/controls.ts `touchOnlyDevice`), con varios dedos a la vez:
//  - Izquierda: joystick de moverse; nace donde toques.
//  - Derecha: atacar. Manteniendo el dedo (en su botón o en cualquier sitio libre) sale solo hacia el más cercano; arrastrándolo,
//    apuntas tú.
//  - Poderes: un toque sale hacia el más cercano; arrastrando desde su botón se apunta y sale al soltar (volver al centro lo anula).
// Los demás botones (parry, esquiva, bomba…) son los de la interfaz (scenes/bigHud.ts). La parte pura está en data/touchPad.ts
// (vector, zonas y toques) y data/touchPointers.ts (qué dedo lleva cada uno).
import Phaser from 'phaser';
import { OFF, W } from './layout';
import { AIM_DEAD, dragAim, stickVector, stickZone, tapOf, STICK_KNOB, STICK_R, type PadRect } from '../data/touchPad';
import { stickBase, stickKnob } from './art/roundButton';
import { noFingersLeft, StickArbiter, type Release, type StickSide } from '../data/touchPointers';

/** Opacidad de la pista del joystick cuando no se toca y mientras se usa. */
const REST_ALPHA = 0.45;
const COLOR = 0x5fb8ff;

type P = { x: number; y: number };

export interface StickLayout {
  r: number;
  move: P;
  aim: P;
}

export interface TouchHost {
  /** Mete cada objeto en la capa del HUD (cámara sin zoom, con el diseño de 1920 centrado). */
  add: (o: Phaser.GameObjects.GameObject) => void;
  /** Zonas donde un dedo no hace nacer un joystick (botones, minimapa, consejo…); se piden en cada toque. */
  blocked: () => readonly PadRect[];
  /** Ranura de poder en ese sitio, o -1. */
  powerAt: (x: number, y: number) => number;
  /** Se ha apoyado el dedo en un poder (para su brillo). */
  pressPower: (i: number) => void;
  /** Poder lanzado: hacia `dir` o, sin arrastrar, hacia el más cercano. */
  power: (i: number, dir: P | null) => void;
  /** Toque rápido en el lado de atacar, o gesto hacia un lado (con su dirección). */
  tap: (dir: P | null) => void;
  layout: StickLayout;
}

interface Stick {
  origin: P;
  pointer: number | null;
  vec: Phaser.Math.Vector2;
}

export class TouchControls {
  private sticks: Record<StickSide, Stick> = {
    move: { origin: { x: 0, y: 0 }, pointer: null, vec: new Phaser.Math.Vector2() },
    aim: { origin: { x: 0, y: 0 }, pointer: null, vec: new Phaser.Math.Vector2() },
  };
  private base: Phaser.GameObjects.Graphics;
  private knob: Phaser.GameObjects.Graphics;
  private rest: P = { x: 0, y: 0 };
  /** Árbitro de los joysticks (dedo por stick, dedos en espera y dedos perdidos: data/touchPointers.ts). */
  private arb = new StickArbiter();
  private dead = false;
  /** Escena en pausa o dormida: no nace ningún joystick. */
  private hidden = false;
  private r = STICK_R;
  /** Dónde y cuándo se apoyó el dedo de atacar, para saber si ha sido un toque. */
  private tapFrom?: { id: number; x: number; y: number; at: number };
  /** Poder con el dedo encima; `aimed`: ya se ha arrastrado alguna vez. */
  private power?: { i: number; id: number; from: P; to: P; aimed: boolean };

  constructor(private scene: Phaser.Scene, private host: TouchHost) {
    // Hasta 5 dedos: dos joysticks y botones a la vez (al rehacer los controles no se añaden más)
    const mgr = scene.input.manager;
    if (!mgr || mgr.pointersTotal < 6) scene.input.addPointer(4);
    this.base = scene.add.graphics();
    this.knob = scene.add.graphics();
    host.add(this.base);
    host.add(this.knob);
    this.place(host.layout);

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
    // Esto llega antes que el pointerup: el toque o el poder que se está soltando aún tiene que contar
    const [tap, power] = e.type === 'touchend' ? [this.tapFrom, this.power] : [];
    this.releaseAll();
    this.tapFrom = tap;
    this.power = power;
  };
  private onPause = () => {
    this.releaseAll();
    this.hidden = true;
  };
  private onResume = () => {
    this.hidden = false;
  };

  /** Tamaño y sitio del joystick (cambian al girar el móvil, al esconderse las barras del navegador o en Ajustes). */
  place(l: StickLayout) {
    if (this.dead) return; // los de la partida anterior, mientras se monta la nueva
    this.r = l.r;
    this.rest = l.move;
    stickBase(this.base, l.r, COLOR);
    stickKnob(this.knob, (STICK_KNOB * l.r) / STICK_R + 6, COLOR);
    this.show();
  }

  /** Dirección de movimiento (largo 0 a 1). */
  get move(): Phaser.Math.Vector2 {
    return this.sticks.move.vec;
  }

  /** Dirección a la que se apunta al atacar (largo 0 si no se ha arrastrado). */
  get aim(): Phaser.Math.Vector2 {
    return this.sticks.aim.vec;
  }

  /** ¿Hay un dedo atacando? */
  get attacking(): boolean {
    return this.sticks.aim.pointer !== null;
  }

  /** Poder que se está apuntando y hacia dónde (`dir` nulo: se anula o saldrá solo). */
  get aiming(): { i: number; dir: P | null } | null {
    return this.power?.aimed ? { i: this.power.i, dir: dragAim(this.power.from, this.power.to, this.r) } : null;
  }

  /** Depuración y pruebas: qué dedo tiene cada stick. */
  get held(): { move: number | null; aim: number | null } {
    return { move: this.sticks.move.pointer, aim: this.sticks.aim.pointer };
  }

  /** El joystick, en su sitio de descanso o bajo el dedo. */
  private show() {
    const s = this.sticks.move;
    const on = s.pointer !== null;
    const at = on ? s.origin : this.rest;
    this.base.setPosition(at.x, at.y).setAlpha(on ? 0.95 : REST_ALPHA);
    this.knob.setPosition(at.x, at.y).setAlpha(on ? 1 : REST_ALPHA);
  }

  private onDown(p: Phaser.Input.Pointer) {
    if (this.hidden) return;
    const x = p.x - OFF;
    const i = this.host.powerAt(x, p.y);
    if (i >= 0) {
      this.power = { i, id: p.id, from: { x, y: p.y }, to: { x, y: p.y }, aimed: false };
      this.host.pressPower(i);
      return;
    }
    const side = stickZone(x, p.y, W, this.host.blocked());
    if (side === 'aim') this.tapFrom = { id: p.id, x, y: p.y, at: performance.now() };
    if (side && this.arb.down({ id: p.id, side, x, y: p.y, t: this.scene.time.now })) this.start(side, p.id, x, p.y);
  }

  /** El dedo `id` se queda el stick y su base nace en (x, y). */
  private start(side: StickSide, id: number, x: number, y: number) {
    const s = this.sticks[side];
    s.pointer = id;
    s.origin = { x, y };
    s.vec.set(0, 0);
    if (side === 'move') this.show();
  }

  private onMove(p: Phaser.Input.Pointer) {
    const x = p.x - OFF;
    if (this.power?.id === p.id) {
      this.power.to = { x, y: p.y };
      this.power.aimed ||= dragAim(this.power.from, this.power.to, this.r) !== null;
      return;
    }
    const side = this.arb.move(p.id, x, p.y, this.scene.time.now);
    if (!side) return;
    const s = this.sticks[side];
    // Atacar: hay que arrastrar un poco para apuntar; si no, sale solo hacia el más cercano
    const v = side === 'aim' ? stickVector(s.origin, { x, y: p.y }, this.r, AIM_DEAD, undefined, AIM_DEAD + 0.05) : stickVector(s.origin, { x, y: p.y }, this.r);
    s.origin = { x: v.baseX, y: v.baseY };
    s.vec.set(v.x, v.y);
    if (side === 'aim') return;
    this.base.setPosition(v.baseX, v.baseY);
    this.knob.setPosition(v.knobX, v.knobY);
  }

  private onUp(p: Phaser.Input.Pointer) {
    const at = { x: p.x - OFF, y: p.y };
    const w = this.power;
    if (w?.id === p.id) {
      this.power = undefined;
      const dir = dragAim(w.from, at, this.r);
      // Arrastrado y de vuelta al centro: no se lanza
      if (!this.hidden && (dir || !w.aimed)) this.host.power(w.i, dir);
      return;
    }
    const t = this.tapFrom;
    if (t && t.id === p.id) {
      this.tapFrom = undefined;
      const tap = this.hidden ? undefined : tapOf(t, at, performance.now() - t.at, this.r);
      if (tap !== undefined) this.host.tap(tap);
    }
    const r = this.arb.up(p.id);
    if (r) this.applyRelease(r);
  }

  /** Stick soltado por el árbitro; si un dedo esperaba en ese lado, el stick nace donde está ese dedo. */
  private applyRelease(r: Release) {
    this.release(r.side);
    if (r.adopt) this.start(r.side, r.adopt.id, r.adopt.x, r.adopt.y);
  }

  private release(side: StickSide) {
    const s = this.sticks[side];
    s.pointer = null;
    s.vec.set(0, 0);
    if (side === 'move') this.show();
  }

  private releaseAll = () => {
    if (this.dead) return;
    this.tapFrom = undefined;
    this.power = undefined;
    this.arb.releaseAll();
    for (const side of ['move', 'aim'] as const) if (this.sticks[side].pointer !== null) this.release(side);
  };

  private tick() {
    // Dedo perdido (sin pointerup): si Phaser ya no lo tiene pulsado, se suelta (y adopta el que espere)
    const ptrs = this.scene.input.manager?.pointers ?? [];
    const down = (id: number) => ptrs.find((q) => q.id === id)?.isDown === true;
    for (const r of this.arb.sync(down)) this.applyRelease(r);
    if (this.power && !down(this.power.id)) this.power = undefined;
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
    this.base.destroy();
    this.knob.destroy();
  }
}
