// Cuentas en la nube con Firebase (T45): Authentication (correo + contraseña y Google) y Firestore (un documento por
// usuario: users/{uid} = { data: {clave: valor}, name, updatedAt }). Firebase se carga solo si está configurado.
// Invitado: el progreso va en memoria y se pierde al cerrar. Entrar o salir recarga la página para que todo el juego
// lea el almacenamiento nuevo.
import { accountErrorMessage, firebaseConfigFrom, retryDelay } from '../data/account';
import { withTimeout } from '../data/offline';
import { accountStart } from '../data/session';
import { sessionTraces, setDistrust } from '../boot/session';
import { isAdminEmail, setAdminAccount } from '../data/admin';
import { clampMoney, parseStringMap, sanitizeName, sanitizeStringMap } from '../data/safeData';
import { cloudDelta, DEV_LOCAL_FLAG, gameData, MemoryStorage, mergeRemote, pickInitialData, setActiveStorage, SyncedStorage } from '../data/storage';

export type AccountMode = 'local' | 'guest' | 'cloud';

export interface AccountInfo {
  mode: AccountMode;
  /** Hay configuración de Firebase (si no, solo se puede jugar como invitado). */
  configured: boolean;
  email?: string;
  name?: string;
  /** De dónde salió el progreso al entrar por primera vez (para avisar). */
  imported?: 'guest' | 'legacy';
  /** Entraste, pero no se pudo leer la nube: se juega sin guardar hasta recargar. */
  loadFailed?: boolean;
  /** La nube no acepta lo que se sube (o lleva varios intentos sin contestar): hay que avisar de que no se está guardando. */
  notSaving?: boolean;
  /** Firebase no arrancó (sin red, configuración mala…). */
  error?: string;
}

/** Lo jugado como invitado antes de entrar, para subirlo a la cuenta (sessionStorage: dura hasta cerrar la pestaña). */
const PENDING_GUEST = 'pokeisaacPendingGuest';
/** Este navegador ya subió su progreso de antes de las cuentas a una (para no subirlo a otras). */
const LEGACY_DONE = 'pokeisaacLegacyImported';

type Firebase = {
  auth: import('firebase/auth').Auth;
  db: import('firebase/firestore').Firestore;
  authMod: typeof import('firebase/auth');
  fsMod: typeof import('firebase/firestore');
};

let info: AccountInfo = { mode: 'guest', configured: false };
let fb: Firebase | null = null;
let guest: MemoryStorage | null = null;

export const accountInfo = (): AccountInfo => info;

const config = () => firebaseConfigFrom(import.meta.env as Record<string, string | boolean | undefined>);

function localFlag(): boolean {
  try {
    return localStorage.getItem(DEV_LOCAL_FLAG) === '1';
  } catch {
    return false;
  }
}

/** Carga en marcha: dos que la pidan a la vez (la de fondo y la pantalla Cuenta) comparten la misma. */
let loading: Promise<Firebase> | null = null;

function loadFirebase(): Promise<Firebase> {
  loading ??= startFirebase().catch((err) => {
    loading = null; // para poder reintentar
    throw err;
  });
  return loading;
}

async function startFirebase(): Promise<Firebase> {
  if (fb) return fb;
  const cfg = config();
  if (!cfg) throw new Error('Sin configuración de Firebase');
  const [{ initializeApp }, authMod, fsMod] = await Promise.all([import('firebase/app'), import('firebase/auth'), import('firebase/firestore')]);
  const app = initializeApp(cfg);
  const auth = authMod.getAuth(app);
  auth.languageCode = 'es';
  // Caché local de Firestore: lo último leído sirve sin conexión y lo escrito sin red se sube al volver
  const db = fsMod.initializeFirestore(app, { localCache: fsMod.persistentLocalCache() });
  fb = { auth, db, authMod, fsMod };
  return fb;
}

/** Primer estado de la sesión (Firebase la recupera sola del navegador). */
function firstUser(f: Firebase): Promise<import('firebase/auth').User | null> {
  return new Promise((resolve) => {
    const off = f.authMod.onAuthStateChanged(f.auth, (u) => {
      off();
      resolve(u);
    });
  });
}

/** Carga Firebase y devuelve quién tiene la sesión abierta. Si no se puede, lo apunta en `info.error` y no hay nadie. */
async function askFirebase(): Promise<{ f: Firebase; user: import('firebase/auth').User | null } | null> {
  try {
    const f = await withTimeout(loadFirebase(), 10_000, 'Firebase');
    return { f, user: await withTimeout(firstUser(f), 8000, 'Sesión') };
  } catch (err) {
    console.warn('[Poké Chronicles] Cuentas no disponibles:', err);
    info = { ...info, error: accountErrorMessage(err) };
    return null;
  }
}

/** Se arrancó como invitado sin preguntar a Firebase: queda comprobarlo (warmAccount). */
let unasked = false;

/**
 * Al arrancar (main.ts): decide el almacenamiento. Modo local de pruebas → navegador; sin configuración o sin sesión →
 * invitado (memoria); con sesión → su progreso de la nube. Hasta que se resuelve nadie puede empezar a jugar. Si es
 * seguro que en este navegador no hay sesión (data/session.ts), no se espera a Firebase.
 */
export async function initAccount(): Promise<AccountInfo> {
  const local = localFlag();
  if (local) setActiveStorage(localStorage);
  else setActiveStorage((guest = new MemoryStorage()));
  info = { mode: local ? 'local' : 'guest', configured: !!config() };
  if (local || !info.configured) return info;
  if (accountStart(local, info.configured, await sessionTraces(PENDING_GUEST)) === 'guest') {
    unasked = true;
    return info;
  }
  const r = await askFirebase();
  if (r?.user) {
    await attach(r.f, r.user).catch((err) => {
      console.warn('[Poké Chronicles] Cuentas no disponibles:', err);
      info = { ...info, error: accountErrorMessage(err) };
    });
  } else if (r) setDistrust(false);
  // Parecía haber sesión y no se ha podido saber: no es un invitado cualquiera, hay que decirle que recargue
  else info = { ...info, loadFailed: true };
  return info;
}

/**
 * Con el título ya en pantalla: trae Firebase para que la pantalla Cuenta responda igual que siempre y confirma que no
 * había sesión. Devuelve `true` si resulta que sí (no debería pasar): entonces hay que recargar, y se esperará por ella.
 */
export async function warmAccount(): Promise<boolean> {
  if (!unasked) return false;
  unasked = false;
  const r = await askFirebase();
  if (!r?.user) return false;
  setDistrust(true);
  return true;
}

async function attach(f: Firebase, user: import('firebase/auth').User) {
  const ref = f.fsMod.doc(f.db, 'users', user.uid);
  let cloud: Record<string, string> | null = null;
  let name: string | undefined = sanitizeName(user.displayName);
  try {
    const snap = await withTimeout(f.fsMod.getDoc(ref), 10_000, 'Nube');
    if (snap.exists()) {
      // El documento se valida antes de usarlo (forma, tipos, tamaño y claves peligrosas)
      const d = snap.data() as { data?: unknown; name?: unknown };
      cloud = d.data === undefined ? {} : sanitizeStringMap(d.data);
      // Datos con forma rara o demasiado grandes: no se pisan (se juega sin guardar, como si no se pudiera leer)
      if (cloud === null) throw new Error('Guardado de la nube con formato no válido');
      name = sanitizeName(d.name) ?? name;
    }
  } catch (err) {
    // Sin leer la nube no se escribe nada (no vaya a pisar el progreso bueno): se juega como invitado
    console.warn('[Poké Chronicles] No se pudo leer la nube:', err);
    info = { mode: 'guest', configured: true, email: user.email ?? undefined, name, loadFailed: true };
    return;
  }
  const pending = readPendingGuest();
  let legacy: Record<string, string> | null = null;
  try {
    if (!localStorage.getItem(LEGACY_DONE)) legacy = gameData(localStorage);
  } catch {
    legacy = null;
  }
  const { data, imported } = pickInitialData(cloud, pending, legacy);
  const store = new SyncedStorage(data, (d) => scheduleUpload(user.uid, d));
  setActiveStorage(store);
  synced = cloud;
  info = {
    mode: 'cloud',
    configured: true,
    email: user.email ?? undefined,
    name,
    imported: imported === 'guest' || imported === 'legacy' ? imported : undefined,
  };
  // Modo admin (data/admin.ts): solo si el hash del correo coincide con VITE_ADMIN_EMAIL_SHA256
  setAdminAccount(await isAdminEmail(user.email).catch(() => false));
  if (imported === 'legacy') {
    try {
      localStorage.setItem(LEGACY_DONE, user.uid);
    } catch {
      // nada
    }
  }
  // Cuenta nueva o progreso traído: se sube ya
  if (cloud === null || imported === 'guest' || imported === 'legacy') scheduleUpload(user.uid, data, 0);
  // Al cerrar o esconder la pestaña, lo pendiente se sube ya
  addEventListener('pagehide', () => void flush());
  let hiddenAt = Date.now();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      hiddenAt = Date.now();
      void flush();
    } else if (Date.now() - hiddenAt > AWAY_MS) void pull(user.uid, store);
  });
  addEventListener('online', () => void flush());
}

// --- Subida a la nube (juntando cambios seguidos y con reintentos) ---
type Upload = { uid: string; data: Record<string, string> } | null;
let pending: Upload = null;
/** Lo más nuevo que se ha pedido subir: si falla una subida, se reintenta con esto y no con lo que llevaba ella. */
let latest: Upload = null;
let timer: ReturnType<typeof setTimeout> | undefined;
let attempt = 0;
/** Lo último que se sabe que tiene la nube. `null`: aún no hay documento, o falló una subida y no se sabe (se manda todo). */
let synced: Record<string, string> | null = null;
/** Tras este rato con el juego escondido se mira si se ha jugado en otro sitio. */
const AWAY_MS = 20_000;

function scheduleUpload(uid: string, data: Record<string, string>, delay = 1500) {
  pending = latest = { uid, data };
  clearTimeout(timer);
  timer = setTimeout(() => void flush(), delay);
}

async function flush(): Promise<void> {
  if (!pending || !fb) return;
  const { uid, data } = pending;
  pending = null;
  clearTimeout(timer);
  const { deleteField, doc, serverTimestamp, setDoc } = fb.fsMod;
  const now = clampMoney(data);
  const was = synced;
  const d = was && cloudDelta(was, now);
  if (d && Object.keys(d.changed).length === 0 && d.gone.length === 0) return;
  // Se da por hecho al mandarlo: si otro cambio sale antes de que conteste, se compara con esto
  synced = now;
  try {
    const more = { name: sanitizeName(info.name) ?? null, updatedAt: serverTimestamp() };
    const ref = doc(fb.db, 'users', uid);
    if (d) await setDoc(ref, { ...more, data: { ...d.changed, ...Object.fromEntries(d.gone.map((k) => [k, deleteField()])) } }, { merge: true });
    else await setDoc(ref, { ...more, data: now });
    attempt = 0;
    info = { ...info, notSaving: false };
  } catch (err) {
    console.warn('[Poké Chronicles] No se pudo guardar en la nube, se reintentará:', err);
    synced = null;
    if ((err as { code?: unknown })?.code === 'permission-denied' || attempt >= 2) info = { ...info, notSaving: true };
    pending ??= latest;
    timer = setTimeout(() => void flush(), retryDelay(attempt++));
  }
}

/** Sube ya lo pendiente y espera a que llegue, también lo que iba de camino (antes de recargar la página). */
export async function saveNowToCloud(): Promise<void> {
  await flush();
  if (fb && info.mode === 'cloud') await fb.fsMod.waitForPendingWrites(fb.db);
}

/** De vuelta al juego tras un rato: si se ha jugado en otro sitio, se trae lo que haya cambiado allí. */
async function pull(uid: string, store: SyncedStorage): Promise<void> {
  if (!fb || !synced || pending) return;
  const was = synced;
  try {
    const snap = await fb.fsMod.getDocFromServer(fb.fsMod.doc(fb.db, 'users', uid));
    const remote = sanitizeStringMap((snap.data() as { data?: unknown } | undefined)?.data);
    // Si entretanto se ha guardado algo aquí, se deja para la próxima vez
    if (!remote || synced !== was || pending) return;
    store.replaceAll(mergeRemote(store.snapshot(), was, remote));
    synced = remote;
  } catch {
    // sin conexión: se sigue con lo que hay
  }
}

function readPendingGuest(): Record<string, string> | null {
  try {
    const raw = sessionStorage.getItem(PENDING_GUEST);
    sessionStorage.removeItem(PENDING_GUEST);
    return parseStringMap(raw);
  } catch {
    return null;
  }
}

/** Antes de entrar: lo jugado como invitado se guarda un momento para subirlo a la cuenta tras recargar. */
function stashGuest() {
  try {
    if (guest) sessionStorage.setItem(PENDING_GUEST, JSON.stringify(guest.snapshot()));
  } catch {
    // nada
  }
}

// --- Acciones de la pantalla Cuenta (cada una recarga la página al terminar bien) ---

export async function signUp(email: string, password: string, name: string): Promise<void> {
  const f = await loadFirebase();
  const cred = await f.authMod.createUserWithEmailAndPassword(f.auth, email.trim(), password);
  const clean = sanitizeName(name);
  if (clean) await f.authMod.updateProfile(cred.user, { displayName: clean }).catch(() => undefined);
  // Verificación de correo (mejor esfuerzo): evita registros con correos ajenos. No bloquea el registro si falla.
  await f.authMod.sendEmailVerification(cred.user).catch(() => undefined);
  stashGuest();
  location.reload();
}

export async function signIn(email: string, password: string): Promise<void> {
  const f = await loadFirebase();
  await f.authMod.signInWithEmailAndPassword(f.auth, email.trim(), password);
  stashGuest();
  location.reload();
}

export async function signInWithGoogle(): Promise<void> {
  const f = await loadFirebase();
  await f.authMod.signInWithPopup(f.auth, new f.authMod.GoogleAuthProvider());
  stashGuest();
  location.reload();
}

export async function resetPassword(email: string): Promise<void> {
  const f = await loadFirebase();
  await f.authMod.sendPasswordResetEmail(f.auth, email.trim());
}

export async function signOutAccount(): Promise<void> {
  const f = await loadFirebase();
  await flush();
  await f.authMod.signOut(f.auth);
  location.reload();
}

/** Borra el documento de la nube y la cuenta. Puede pedir volver a entrar (requires-recent-login). */
export async function deleteAccount(): Promise<void> {
  const f = await loadFirebase();
  const user = f.auth.currentUser;
  if (!user) return;
  pending = latest = null;
  clearTimeout(timer);
  await f.fsMod.deleteDoc(f.fsMod.doc(f.db, 'users', user.uid));
  await f.authMod.deleteUser(user);
  location.reload();
}
