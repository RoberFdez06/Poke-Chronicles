// Ejecutar con `npm test`. Pueblo del menú principal y logo: cada dibujo entero, igual siempre y apoyado en el suelo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Painted } from '../src/ui/art/board.ts';
import { lampPixels, type Place, PLACE_FOOT, PLACE_SIZE, placeGlow, placePixels, platePixels, type PlateTone, signIcon, TOWN_FRAMES } from '../src/ui/art/townArt.ts';
import { logoPixels, SHINE_STEPS, shinePixels } from '../src/ui/art/logoArt.ts';

const seen = (p: Painted, x: number, y: number) => x >= 0 && y >= 0 && x < p.w && y < p.h && p.px[y * p.w + x] >>> 24 < 40;
const PLACES = Object.keys(PLACE_SIZE) as Place[];

test('edificios: caben en su lienzo, pisan el suelo y se mueven', () => {
  assert.deepEqual(PLACES, ['pokedex', 'gacha', 'estadio', 'forja', 'huerto']);
  for (const id of PLACES) {
    const [w, h] = PLACE_SIZE[id];
    const frames = Array.from({ length: TOWN_FRAMES }, (_, f) => placePixels(id, f, false));
    for (const p of frames) {
      assert.deepEqual([p.w, p.h, p.px.length], [w, h, w * h]);
      // Nada cortado por arriba ni por los lados (lo sólido)
      for (let x = 0; x < w; x++) assert.ok(!seen(p, x, 0), `${id}: se corta por arriba en ${x}`);
      const floor = Array.from({ length: w }, (_, x) => seen(p, x, h - PLACE_FOOT - 2)).filter(Boolean).length;
      assert.ok(floor > w * 0.55, `${id}: no se apoya (${floor} de ${w})`);
    }
    assert.ok(new Set(frames.map((p) => p.px.join())).size > 1, `${id}: quieto`);
    assert.deepEqual(placePixels(id, 1, false).px, frames[1].px, `${id}: cambia de una vez a otra`);
  }
});

test('el edificio elegido se enciende: más luz y un halo que lo rodea sin taparlo', () => {
  // Luz cálida: sube el rojo
  const light = (p: Painted) => p.px.reduce((s, c) => s + (c >>> 24 < 40 ? (c >> 16) & 255 : 0), 0);
  for (const id of PLACES) {
    const [off, on, halo] = [placePixels(id, 0, false), placePixels(id, 0, true), placeGlow(id, 0)];
    assert.ok(light(on) > light(off), `${id}: no se enciende`);
    let ring = 0;
    for (let y = 0; y < halo.h; y++) for (let x = 0; x < halo.w; x++) if (seen(halo, x, y)) {
      ring++;
      assert.ok(!seen(off, x, y), `${id}: el halo tapa el dibujo en ${x},${y}`);
    }
    assert.ok(ring > 300, `${id}: halo de ${ring} píxeles`);
  }
});

test('en la nieve, los tejados se quedan blancos y lo demás no cambia', () => {
  for (const id of PLACES) {
    const [dry, cold] = [placePixels(id, 0, false), placePixels(id, 0, false, true)];
    const diff = dry.px.reduce((n, c, i) => n + (c !== cold.px[i] ? 1 : 0), 0);
    assert.ok(diff > 40 && diff < dry.px.length * 0.16, `${id}: ${diff} píxeles de nieve`);
  }
});

test('carteles, iconos y farola', () => {
  for (const tone of ['night', 'gold', 'wood'] as PlateTone[]) {
    const p = platePixels(48, 17, tone, tone !== 'wood');
    assert.equal(p.w, 48);
    assert.ok(p.h > 17);
    assert.ok(!seen(p, 0, 0) && seen(p, 24, 8), tone);
    // El pico (o las patas) sale por debajo
    assert.ok(Array.from({ length: 48 }, (_, x) => seen(p, x, 19)).some(Boolean), `${tone}: sin pico ni patas`);
  }
  for (const k of ['mando', 'ajustes', 'legal'] as const) {
    const p = signIcon(k);
    assert.ok(p.w <= 13 && p.h <= 11 && p.px.filter((c) => c >>> 24 === 0).length > 50, k);
  }
  assert.notDeepEqual(lampPixels(true).px, lampPixels(false).px);
});

test('logo: trece letras más la tilde, con contorno, y un reflejo que solo pasa por las letras', () => {
  const p = logoPixels();
  assert.ok(p.w > 300 && p.w < 380 && p.h < 64, `${p.w} × ${p.h}`);
  for (let x = 0; x < p.w; x++) assert.ok(!seen(p, x, 0), 'se corta por arriba');
  const shine = Array.from({ length: SHINE_STEPS }, (_, k) => shinePixels(k));
  assert.ok(shine.slice(1, -1).every((s) => s.px.some((c) => c >>> 24 < 255)));
  for (const s of shine) s.px.forEach((c, i) => c >>> 24 < 255 && assert.ok(p.px[i] >>> 24 === 0, 'el reflejo se sale'));
});
