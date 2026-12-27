// Lee en el navegador si puede haber una sesión de Firebase guardada, sin cargar Firebase (la decisión, en data/session.ts).
import { AUTH_DB, AUTH_STORE, type SessionTraces } from '../data/session';

/** Marca: una vez se dio por hecho que no había sesión y sí la había. */
const DISTRUST = 'pokeisaacEsperarSesion';

/** Lo que se espera a IndexedDB antes de darla por ilegible (en algún Safari `open` no contesta hasta recargar). */
const IDB_WAIT_MS = 1500;

/** Claves del almacén de Firebase. Si la base no existe no se crea; si no se puede leer, `null`. */
function firebaseKeys(): Promise<unknown[] | null> {
  return new Promise((resolve) => {
    window.setTimeout(() => resolve(null), IDB_WAIT_MS);
    try {
      const req = indexedDB.open(AUTH_DB);
      let fresh = false;
      req.onupgradeneeded = () => {
        // No existía: se deshace la creación, que la haga Firebase a su manera
        fresh = true;
        req.transaction?.abort();
      };
      req.onerror = (e) => {
        e.preventDefault();
        resolve(fresh ? [] : null);
      };
      req.onsuccess = () => {
        const db = req.result;
        const end = (keys: unknown[] | null) => {
          db.close();
          resolve(keys);
        };
        try {
          const all = db.transaction(AUTH_STORE, 'readonly').objectStore(AUTH_STORE).getAllKeys();
          all.onsuccess = () => end(all.result);
          all.onerror = () => end(null);
        } catch {
          end(null);
        }
      };
    } catch {
      resolve(null);
    }
  });
}

function webKeys(): string[] | null {
  try {
    return [...Object.keys(localStorage), ...Object.keys(sessionStorage)];
  } catch {
    return null;
  }
}

function distrusted(): boolean {
  try {
    return localStorage.getItem(DISTRUST) !== null;
  } catch {
    return true;
  }
}

/** Apunta (o borra) que en este navegador hay que esperar siempre a Firebase. */
export function setDistrust(on: boolean) {
  try {
    if (on) localStorage.setItem(DISTRUST, '1');
    else localStorage.removeItem(DISTRUST);
  } catch {
    // sin almacenamiento ya se espera siempre
  }
}

/** `pendingKey`: donde la pantalla Cuenta deja lo jugado como invitado justo antes de recargar. */
export async function sessionTraces(pendingKey: string): Promise<SessionTraces> {
  const web = webKeys();
  return { idb: await firebaseKeys(), web, justSignedIn: !!web?.includes(pendingKey), distrust: distrusted() };
}
