// ¿Puede haber una sesión abierta en este navegador? Firebase pesa casi 1 MB y tarda en decirlo, así que main.ts mira antes
// dónde la guarda él (IndexedDB y, si no puede, localStorage o sessionStorage). Solo se salta la espera si es seguro que no
// hay ninguna: ante la duda se espera a Firebase, como siempre. Lógica pura, con tests; leer el navegador, en boot/session.ts.

/** Base y almacén donde Firebase Auth guarda al usuario (persistencia `indexedDBLocalPersistence`). */
export const AUTH_DB = 'firebaseLocalStorageDb';
export const AUTH_STORE = 'firebaseLocalStorage';
/** La clave es `firebase:authUser:<apiKey>:<app>`. */
const AUTH_USER = 'firebase:authUser:';

/** Lo que se ha encontrado. `null`: no se ha podido leer (bloqueado, sin permiso, tarda demasiado…). */
export interface SessionTraces {
  /** Claves del almacén de Firebase en IndexedDB (vacío si la base ni existe). */
  idb: readonly unknown[] | null;
  /** Claves de localStorage y de sessionStorage. */
  web: readonly string[] | null;
  /** Acaba de entrar en la pantalla Cuenta y la página se ha recargado. */
  justSignedIn: boolean;
  /** Otra vez se creyó que no había sesión y sí la había. */
  distrust: boolean;
}

const isUser = (k: unknown): boolean => typeof k === 'string' && k.startsWith(AUTH_USER);

/** `false` solo si se han podido mirar todos los sitios y en ninguno hay un usuario. */
export function maybeSession(t: SessionTraces): boolean {
  if (t.justSignedIn || t.distrust || !t.idb || !t.web) return true;
  return t.idb.some(isUser) || t.web.some(isUser);
}

/** De dónde sale el progreso al arrancar: el navegador (pruebas), memoria (invitado) o lo que diga Firebase. */
export type AccountStart = 'local' | 'guest' | 'ask';

export function accountStart(local: boolean, configured: boolean, traces: SessionTraces | null): AccountStart {
  if (local) return 'local';
  if (!configured) return 'guest';
  return !traces || maybeSession(traces) ? 'ask' : 'guest';
}
