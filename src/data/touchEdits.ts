// Dónde ha puesto el jugador cada botón táctil y su tamaño (Ajustes > Colocar los botones). La colocación de serie está en
// hudBig.ts (`touchLayoutBig`). Lógica pura y guardado en localStorage (con try/catch).
import { NO_EDITS, TOUCH_BTNS, TOUCH_SIZES, type TouchBtn, type TouchEdits } from './hudBig.ts';

export const TOUCH_EDITS_KEY = 'pokeisaac.touchButtons';
/** Lo más lejos que se puede llevar un botón de su sitio (px CSS): de punta a punta de una tableta. */
const FAR = 2000;

export function parseTouchEdits(raw: string | null): TouchEdits {
  const out: TouchEdits = { size: NO_EDITS.size, at: {} };
  try {
    const d = raw ? (JSON.parse(raw) as Partial<TouchEdits> | null) : null;
    if (!d || typeof d !== 'object') return out;
    if ((TOUCH_SIZES as readonly unknown[]).includes(d.size)) out.size = d.size!;
    for (const id of TOUCH_BTNS) {
      const p = d.at?.[id];
      if (p && Number.isFinite(p.x) && Number.isFinite(p.y) && Math.abs(p.x) <= FAR && Math.abs(p.y) <= FAR) out.at[id] = { x: p.x, y: p.y };
    }
  } catch {
    // corrupto: la de serie
  }
  return out;
}

/** El botón `id` movido (dx, dy) px CSS más. */
export function moveBtn(e: Readonly<TouchEdits>, id: TouchBtn, dx: number, dy: number): TouchEdits {
  const p = e.at[id] ?? { x: 0, y: 0 };
  return { size: e.size, at: { ...e.at, [id]: { x: Math.round((p.x + dx) * 10) / 10, y: Math.round((p.y + dy) * 10) / 10 } } };
}

/** El siguiente tamaño (o el anterior con d = -1), sin dar la vuelta. */
export function stepSize(e: Readonly<TouchEdits>, d: number): TouchEdits {
  const i = TOUCH_SIZES.findIndex((v) => v === e.size);
  return { ...e, size: TOUCH_SIZES[Math.min(TOUCH_SIZES.length - 1, Math.max(0, (i < 0 ? 2 : i) + Math.sign(d)))] };
}

type Store = Pick<Storage, 'getItem' | 'setItem'>;
const browser = (): Store | undefined => {
  try {
    return typeof localStorage === 'undefined' ? undefined : localStorage;
  } catch {
    return undefined;
  }
};

export function loadTouchEdits(store: Store | undefined = browser()): TouchEdits {
  try {
    return parseTouchEdits(store?.getItem(TOUCH_EDITS_KEY) ?? null);
  } catch {
    return parseTouchEdits(null);
  }
}

export function saveTouchEdits(e: Readonly<TouchEdits>, store: Store | undefined = browser()): void {
  try {
    store?.setItem(TOUCH_EDITS_KEY, JSON.stringify(e));
  } catch {
    // sin almacenamiento: solo dura esta sesión
  }
}
