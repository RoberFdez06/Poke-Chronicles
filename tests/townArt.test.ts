// Ejecutar con `npm test`. Pueblo del menú principal, logo, cartel de piso y pantalla VS: cada dibujo entero e igual siempre.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Painted } from '../src/ui/art/board.ts';
import { lampPixels, type Place, PLACE_FOOT, PLACE_SIZE, placeGlow, placePixels, platePixels, type PlateTone, signIcon, TOWN_FRAMES } from '../src/ui/art/townArt.ts';
import { logoPixels, SHINE_STEPS, shinePixels } from '../src/ui/art/logoArt.ts';
import { BIOMES } from '../src/level/biomes.ts';
import { namePlate, PANO_H, PANO_W, panoPixels } from '../src/ui/art/panoArt.ts';
import { CRACK_FRAMES, crackBoltPixels, halfPixels, ribbonPixels, seamAt, SPOTS, standPixels, tagPixels, VS_W, vsPixels } from '../src/ui/art/vsArt.ts';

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

test('panorámicas del cartel de piso: fondo entero y primer plano con hueco para verlo', () => {
  const looks = new Set<string>();
  for (const { id } of BIOMES) {
    const [back, front] = [panoPixels(id, false), panoPixels(id, true)];
    for (const p of [back, front]) assert.deepEqual([p.w, p.h, p.px.length], [PANO_W, PANO_H, PANO_W * PANO_H], id);
    assert.ok(back.px.every((c) => c >>> 24 === 0), `${id}: el fondo tiene huecos`);
    const cover = front.px.filter((c) => c >>> 24 < 40).length / front.px.length;
    assert.ok(cover > 0.05 && cover < 0.75, `${id}: el primer plano tapa ${Math.round(cover * 100)} %`);
    assert.deepEqual(panoPixels(id, true).px, front.px, `${id}: cambia de una vez a otra`);
    looks.add(back.px.subarray(0, PANO_W * 40).join());
  }
  assert.equal(looks.size, BIOMES.length, 'dos biomas con el mismo cielo');
  assert.ok(seen(namePlate(120, 49), 60, 24) && !seen(namePlate(120, 49), 0, 0));
});

test('pantalla VS: las dos mitades casan en la diagonal y cada luchador tiene su sitio', () => {
  const t = [0x101010, 0x303030, 0x606060, 0x909090, 0xc0c0c0, 0xf0f0f0];
  const [up, low] = [halfPixels(true, t), halfPixels(false, t)];
  for (let i = 0; i < up.px.length; i++) assert.ok(up.px[i] >>> 24 === 0 || low.px[i] >>> 24 === 0, `hueco en ${i % VS_W},${Math.floor(i / VS_W)}`);
  // Los pies del jefe caen en la mitad de arriba y los del jugador en la de abajo, dentro de la pantalla más estrecha
  const [[bx, by], [px, py]] = [SPOTS.boss, SPOTS.player];
  assert.ok(by < seamAt(bx) && py > seamAt(px));
  for (const x of [bx, px]) assert.ok(x > (VS_W - 480) / 2 + 40 && x < (VS_W + 480) / 2 - 40);
  const bolts = Array.from({ length: CRACK_FRAMES }, (_, f) => crackBoltPixels(f, t, t).px.join());
  assert.equal(new Set(bolts).size, CRACK_FRAMES, 'la grieta no se mueve');
  const vs = vsPixels();
  assert.ok(vs.w > 140 && vs.px.filter((c) => c >>> 24 === 0).length > 8000);
  for (const left of [true, false]) {
    const r = ribbonPixels(200, 40, t, left);
    // Pegada a su borde y en punta por el otro lado
    assert.ok(seen(r, left ? 0 : 199, 20) && !seen(r, left ? 199 : 0, 20));
  }
  assert.ok(seen(standPixels(t), 58, 13) && seen(tagPixels(100, 'gold'), 50, 14));
});
