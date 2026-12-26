// Ejecutar con `npm test`. Texturas pintadas píxel a píxel (paisaje de fuera y suelos blandos): opacas, siempre iguales y
// sin costura al repetirse.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Board } from '../src/ui/art/board.ts';
import { FLOOR_ART, floorPixels, FLOORS } from '../src/ui/art/floorArt.ts';
import { OUT_TILE, type Outside, outsidePixels } from '../src/ui/art/outsideArt.ts';
import { BIOMES } from '../src/level/biomes.ts';

const KINDS: Outside[] = ['trees', 'pines', 'swamp', 'rocks', 'lava', 'water', 'roofs', 'stars', 'peaks'];
const LOOK = { wall: 0x4a3b2a, rock: 0x6e5a44, rockTop: 0x9b8366 };

const dist = (a: number, b: number) => [16, 8, 0].reduce((s, k) => s + Math.abs(((a >> k) & 255) - ((b >> k) & 255)), 0);
/** Salto medio de color entre dos columnas o dos filas vecinas (dando la vuelta por el borde). */
function jump(px: Uint32Array, s: number, i: number, rows: boolean) {
  let sum = 0;
  for (let k = 0; k < s; k++) {
    const a = rows ? i * s + k : k * s + i;
    const b = rows ? ((i + 1) % s) * s + k : k * s + ((i + 1) % s);
    sum += dist(px[a], px[b]);
  }
  return sum / s;
}
/** La costura no puede notarse más que cualquier otra pareja de columnas o filas. */
function assertSeamless(px: Uint32Array, s: number, name: string) {
  for (const rows of [false, true]) {
    const inner = Math.max(...Array.from({ length: s - 1 }, (_, i) => jump(px, s, i, rows)));
    assert.ok(jump(px, s, s - 1, rows) <= inner, `${name}: se nota la costura ${rows ? 'de arriba abajo' : 'de lado a lado'}`);
  }
}

test('paisaje de fuera: lleno, siempre igual y sin costura', () => {
  for (const kind of KINDS) {
    const a = outsidePixels(kind, LOOK);
    assert.equal(a.length, OUT_TILE * OUT_TILE);
    assert.ok(a.every((c) => c > 0 && c <= 0xffffff), `${kind}: píxel sin pintar o color fuera de rango`);
    assert.deepEqual(outsidePixels(kind, LOOK), a, `${kind}: cambia de una vez a otra`);
    assert.ok(new Set(a).size > 5, `${kind}: casi plano`);
    assertSeamless(a, OUT_TILE, kind);
  }
});

test('suelos de los nueve biomas: sin costura y con tonos cercanos al color del bioma', () => {
  assert.deepEqual([...FLOORS].sort(), BIOMES.map((b) => b.id).sort());
  for (const id of FLOORS) {
    const base = BIOMES.find((b) => b.id === id)!.colors.floor;
    const px = floorPixels(id, base);
    assert.equal(px.length, FLOOR_ART * FLOOR_ART);
    assertSeamless(px, FLOOR_ART, id);
    // El suelo no compite con lo que se mueve: el 92 % de los píxeles queda cerca del color base
    const far = px.filter((c) => dist(c, base) > 110).length / px.length;
    assert.ok(far < 0.08, `${id}: ${(far * 100).toFixed(1)} % de píxeles lejos del color del suelo`);
  }
});

test('Board: da la vuelta por los bordes y respeta el orden de profundidad', () => {
  const b = new Board(8);
  b.set(-1, 9, 5);
  assert.equal(b.px[1 * 8 + 7], 5);
  // Lo de más abajo tapa a lo de más arriba, también a través de la costura
  b.stack([{ y: 7, c: 1 }, { y: 1, c: 2 }], (o, y) => b.rect(0, y - 2, 1, 4, o.c));
  assert.equal(b.px[0], 2);
  assert.equal(b.px[6 * 8], 1);
});
