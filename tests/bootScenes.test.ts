// Ejecutar con `npm test`. Las pantallas se cargan por grupos (src/boot/): si una se queda fuera, abrirla no haría nada.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { SCENE_ORDER } from '../src/boot/sceneOrder.ts';

const read = (p: string) => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8');
const files = readdirSync(new URL('../src/scenes/', import.meta.url)).filter((f) => f.endsWith('Scene.ts'));
/** Clase y clave de cada pantalla. */
const scenes = files.flatMap((f) => [...read(`scenes/${f}`).matchAll(/export class (\w+) extends Phaser\.Scene[\s\S]*?super\('(\w+)'\)/g)].map((m) => ({ file: f, name: m[1], key: m[2] })));
const groups = readdirSync(new URL('../src/boot/', import.meta.url)).filter((f) => /^scenes[A-Z]/.test(f)).map((f) => ({ file: f, code: read(`boot/${f}`) }));

test('todas las pantallas tienen su sitio en el orden, sin repetir', () => {
  assert.ok(scenes.length >= 38);
  assert.deepEqual(scenes.map((s) => s.key).sort(), [...SCENE_ORDER].sort());
  assert.equal(new Set(SCENE_ORDER).size, SCENE_ORDER.length);
});

test('cada pantalla va en un grupo y solo en uno; el título, con el juego', () => {
  for (const s of scenes) {
    const list = (code: string) => new RegExp(`export default \\[[^\\]]*\\b${s.name}\\b`).test(code);
    const at = groups.filter((g) => list(g.code)).map((g) => g.file);
    assert.equal(at.length, s.key === 'Title' ? 0 : 1, `${s.name}: ${at.join(', ') || 'en ninguno'}`);
  }
});

test('los grupos se traen todos', () => {
  const late = read('boot/lateScenes.ts');
  for (const g of groups) assert.ok(late.includes(`import('./${g.file.replace('.ts', '')}')`), g.file);
});

test('la pausa y lo que se abre sobre la partida se dibujan por encima de ella', () => {
  for (const k of ['Pause', 'BossIntro', 'FloorIntro', 'ItemChoice', 'Confirm', 'SecondChance']) assert.ok(SCENE_ORDER.indexOf(k) > SCENE_ORDER.indexOf('Game'), k);
});
