// Ejecutar con `npm test`. La CSP de index.html tiene que dejar pasar lo que el juego carga de fuera: si se queda corta,
// no se ve ningún error en pantalla, solo deja de sonar o de verse algo (pasó con los gritos de los Pokémon).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const csp = /http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(html)?.[1] ?? '';
const rules = new Map(csp.split(';').map((r) => r.trim().split(/\s+/)).map(([name, ...src]) => [name, src]));

/** ¿Deja la directiva cargar esta dirección? (`https:` vale para cualquiera; `*.x.com`, para sus subdominios). */
const allows = (dir: string, url: string): boolean => {
  const u = new URL(url);
  return (rules.get(dir) ?? rules.get('default-src') ?? []).some((s) => {
    if (s === u.protocol) return true;
    if (!s.startsWith('https://')) return false;
    const host = s.slice('https://'.length);
    return host.startsWith('*.') ? u.hostname.endsWith(host.slice(1)) : u.hostname === host;
  });
};

test('los gritos de los Pokémon pueden sonar', () => {
  assert.ok(allows('media-src', 'https://raw.githubusercontent.com/PokeAPI/cries/main/cries/pokemon/latest/25.ogg'));
});

test('los dibujos, los datos y el inicio de sesión también pasan', () => {
  assert.ok(allows('img-src', 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/25.png'));
  for (const u of ['https://pokeapi.co/api/v2/pokemon/25', 'https://firestore.googleapis.com/x', 'https://identitytoolkit.googleapis.com/x', 'https://securetoken.googleapis.com/x']) assert.ok(allows('connect-src', u), u);
  assert.ok(allows('frame-src', 'https://pokeisaac-664d8.firebaseapp.com/__/auth/handler'));
});

test('y lo peligroso, no: ni scripts escritos en la página, ni eval, ni objetos', () => {
  const scripts = rules.get('script-src') ?? [];
  assert.ok(scripts.length > 0 && !scripts.includes("'unsafe-inline'") && !scripts.includes("'unsafe-eval'") && !scripts.includes('*'));
  assert.deepEqual(rules.get('object-src'), ["'none'"]);
  assert.deepEqual(rules.get('base-uri'), ["'self'"]);
});
