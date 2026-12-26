// Ejecutar con `npm test`. Escenas de la pantalla de modos y colores del marco de los menús.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MODE_FRAMES, MODE_H, MODE_W, modePixels, type ModeSceneId } from '../src/ui/art/modeArt.ts';

const IDS: ModeSceneId[] = ['normal', 'waves', 'endless', 'bossrush', 'tower', 'towerdef', 'daily', 'code'];

test('cada modo tiene su escena: llena el cuadro, se mueve y sale siempre igual', () => {
  const first: string[] = [];
  for (const id of IDS) {
    const frames = Array.from({ length: MODE_FRAMES }, (_, f) => modePixels(id, f));
    for (const p of frames) {
      assert.deepEqual([p.w, p.h, p.px.length], [MODE_W, MODE_H, MODE_W * MODE_H]);
      assert.ok(p.px.every((c) => c >>> 24 === 0), `${id}: tiene agujeros`);
    }
    assert.equal(new Set(frames.map((p) => p.px.join())).size, MODE_FRAMES, `${id}: hay momentos repetidos`);
    assert.deepEqual(modePixels(id, 2).px, frames[2].px, `${id}: cambia de una vez a otra`);
    first.push(frames[0].px.join());
  }
  assert.equal(new Set(first).size, IDS.length, 'hay dos modos con el mismo dibujo');
});

test('de un momento a otro no hay destellos: la luz del cuadro casi no cambia', () => {
  const light = (id: ModeSceneId, f: number) => {
    const { px } = modePixels(id, f);
    return px.reduce((s, c) => s + ((c >> 16) & 255) + ((c >> 8) & 255) + (c & 255), 0) / px.length / 3;
  };
  for (const id of IDS) {
    const l = Array.from({ length: MODE_FRAMES }, (_, f) => light(id, f));
    assert.ok(Math.max(...l) - Math.min(...l) < 6, `${id}: ${l.map((v) => v.toFixed(1)).join(' ')}`);
  }
});
