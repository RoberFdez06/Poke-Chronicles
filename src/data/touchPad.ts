// Controles táctiles de la partida, parte pura (sin Phaser): los joysticks flotantes. Los botones se
// colocan en hudBig.ts (touchLayoutBig).
// Todo en coordenadas reales del lienzo (1920 × 1080, ver ui/layout.ts). En un móvil apaisado el lienzo se ve
// a ~0,35, así que 100 px de lienzo son ~35 px CSS: los tamaños de abajo están pensados para eso y se pueden
// afinar a ojo en un móvil real cambiando solo estas constantes.

export interface PadRect {
  x: number;
  y: number;
  w: number;
  h: number;
  /** Botón redondo: solo cuenta el círculo. */
  round?: boolean;
}

/** Radio del joystick (base) y del pomo, en px de lienzo. */
export const STICK_R = 110;
export const STICK_KNOB = 46;
/** Desde esta fracción del radio ya va a tope: con el pulgar no hace falta llegar al borde. */
export const STICK_FULL = 0.7;
/** Zona muerta (fracción del radio): por debajo el joystick da 0. */
export const STICK_DEAD = 0.15;
/** Si el dedo se aleja más de esto (× radio), la base lo sigue (así no hay que volver al centro). */
export const STICK_DRAG = 1.35;

export type StickSide = 'move' | 'aim';

/**
 * Vector de un joystick flotante: base en `origin`, dedo en `finger`. Devuelve la dirección con largo 0..1 (0
 * dentro de la zona muerta), dónde dibujar el pomo y dónde queda la base (se arrastra si el dedo se va lejos).
 */
export function stickVector(
  origin: { x: number; y: number },
  finger: { x: number; y: number },
  r = STICK_R,
  dead = STICK_DEAD,
  drag = STICK_DRAG,
  /** Desde qué fracción del radio va a tope. */
  full = STICK_FULL,
): { x: number; y: number; knobX: number; knobY: number; baseX: number; baseY: number } {
  let bx = origin.x;
  let by = origin.y;
  let dx = finger.x - bx;
  let dy = finger.y - by;
  let len = Math.hypot(dx, dy);
  if (len > r * drag) {
    // La base se acerca al dedo hasta quedar a `drag` radios
    const k = (len - r * drag) / len;
    bx += dx * k;
    by += dy * k;
    dx = finger.x - bx;
    dy = finger.y - by;
    len = Math.hypot(dx, dy);
  }
  const l = Math.min(len, r);
  if (!(len > 0) || l < r * dead) return { x: 0, y: 0, knobX: bx + (len > 0 ? (dx / len) * l : 0), knobY: by + (len > 0 ? (dy / len) * l : 0), baseX: bx, baseY: by };
  const ux = dx / len;
  const uy = dy / len;
  // De la zona muerta al tope va de 0 a 1 (sin salto al salir de la zona muerta)
  const mag = Math.min(1, (l - r * dead) / (r * (full - dead)));
  return { x: ux * mag, y: uy * mag, knobX: bx + ux * l, knobY: by + uy * l, baseX: bx, baseY: by };
}

const inRect = (x: number, y: number, r: PadRect) =>
  r.round ? Math.hypot(x - r.x - r.w / 2, y - r.y - r.h / 2) <= r.w / 2 : x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;

/**
 * Qué joystick nace con un dedo en (x, y): mitad izquierda = moverse, mitad derecha = apuntar. Nada si cae en
 * una zona reservada (`blocked`: ranuras de poder, pausa, minimapa…).
 */
export function stickZone(x: number, y: number, screenW: number, blocked: readonly PadRect[] = []): StickSide | null {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  if (blocked.some((b) => inRect(x, y, b))) return null;
  return x < screenW / 2 ? 'move' : 'aim';
}

/** Atacar y los poderes: hasta esta fracción del radio, el dedo no apunta (sale solo hacia el más cercano). */
export const AIM_DEAD = 0.3;

/** Un toque es un dedo que se va antes de esto (ms)… */
export const TAP_MS = 230;
/** …sin haberse movido más de esto (× radio); si se ha movido más, es un gesto hacia un lado. */
export const TAP_MOVE = 0.22;

/** Dedo levantado del lado de apuntar: ¿ha sido un toque (`null`: sin dirección) o un gesto (su dirección)? Si no, `undefined`. */
export function tapOf(from: { x: number; y: number }, to: { x: number; y: number }, ms: number, r = STICK_R): { x: number; y: number } | null | undefined {
  if (ms > TAP_MS) return undefined;
  const d = Math.hypot(to.x - from.x, to.y - from.y);
  return d <= r * TAP_MOVE ? null : { x: (to.x - from.x) / d, y: (to.y - from.y) / d };
}

/** Dedo sobre un poder: hacia dónde apunta, o `null` si aún no se ha arrastrado. */
export function dragAim(from: { x: number; y: number }, to: { x: number; y: number }, r = STICK_R): { x: number; y: number } | null {
  const d = Math.hypot(to.x - from.x, to.y - from.y);
  return d <= r * AIM_DEAD ? null : { x: (to.x - from.x) / d, y: (to.y - from.y) / d };
}

/** Botones con dibujo propio (ui/art/touchIcons.ts). */
export type PadButton = 'parry' | 'dash' | 'active' | 'bomb' | 'potion' | 'use';
