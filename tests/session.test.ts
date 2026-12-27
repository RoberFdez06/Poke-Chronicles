// Ejecutar con `npm test`. Saltarse la espera a Firebase solo vale si es seguro que no hay sesión: si se equivoca, quien
// tiene cuenta vería su partida vacía.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { accountStart, maybeSession, type SessionTraces } from '../src/data/session.ts';

const none: SessionTraces = { idb: [], web: [], justSignedIn: false, distrust: false };
const USER = 'firebase:authUser:AIzaInventada:[DEFAULT]';

test('sin rastro de sesión en ningún sitio: invitado, sin esperar a Firebase', () => {
  assert.equal(maybeSession(none), false);
  // Lo que deja Firebase aunque nadie haya entrado, y lo del propio juego
  assert.equal(maybeSession({ ...none, idb: ['__sak'], web: ['pokeisaac.autofs', 'firebase:host:x', 'pokeisaacLegacyImported'] }), false);
  assert.equal(accountStart(false, true, none), 'guest');
});

test('con un usuario guardado, esté donde esté, se espera', () => {
  for (const t of [{ ...none, idb: [USER] }, { ...none, web: [USER] }, { ...none, idb: ['__sak', USER], web: ['otra'] }]) {
    assert.equal(maybeSession(t), true);
    assert.equal(accountStart(false, true, t), 'ask');
  }
});

test('la sesión de otra configuración también cuenta: ante la duda, se espera', () => {
  assert.equal(maybeSession({ ...none, idb: ['firebase:authUser:otraClave:otraApp'] }), true);
});

test('si algo no se puede leer, se espera a Firebase como siempre', () => {
  assert.equal(maybeSession({ ...none, idb: null }), true);
  assert.equal(maybeSession({ ...none, web: null }), true);
  assert.equal(accountStart(false, true, null), 'ask');
});

test('recién entrado, o si ya falló una vez, se espera', () => {
  assert.equal(maybeSession({ ...none, justSignedIn: true }), true);
  assert.equal(maybeSession({ ...none, distrust: true }), true);
});

test('modo local y sin configuración: ni se mira', () => {
  assert.equal(accountStart(true, true, { ...none, idb: [USER] }), 'local');
  assert.equal(accountStart(false, false, null), 'guest');
});
