// Ejecutar con `npm test`. Bloques del escenario de píxel: todo lo dibujado cae en algún rectángulo, los rectángulos no se
// pisan (lo tenue se vería dos veces) y lo que no tiene nada no se toca.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BLOCK, Blocks, markCommands as mark, markObject, placed, type Run } from '../src/ui/art/stageBlocks.ts';

const VIEW = { c0: 100, r0: 50, cols: 200, rows: 120, side: 2 };
const AT = { x: 0, y: 0, scaleX: 1, scaleY: 1, rotation: 0 };
const markCommands = (b: Blocks, cmd: readonly unknown[], at: typeof AT) => mark(b, cmd, placed(at));
// Órdenes de un Graphics (phaser/src/gameobjects/graphics/Commands.js)
const [ARC, BEGIN, RECT, LINE, MOVE, STYLE, FILL, STROKE, TRANSLATE] = [0, 1, 3, 4, 5, 6, 8, 9, 16];

const covers = (runs: Run[], wx: number, wy: number) => {
  const x = wx / VIEW.side - VIEW.c0;
  const y = wy / VIEW.side - VIEW.r0;
  return runs.filter((r) => x >= r.x0 && x < r.x1 && y >= r.y0 && y < r.y1).length;
};
const total = (runs: Run[]) => runs.reduce((s, r) => s + (r.x1 - r.x0) * (r.y1 - r.y0), 0);

test('sin nada dibujado no hay nada que pintar', () => {
  const b = new Blocks(VIEW);
  assert.deepEqual(b.runs(), []);
  markCommands(b, [RECT, 0, 0, 10, 10], AT); // fuera de la pantalla
  assert.deepEqual(b.runs(), []);
});

test('un rectángulo pequeño solo ocupa sus bloques, con sitio para el contorno', () => {
  const b = new Blocks(VIEW);
  markCommands(b, [RECT, 300, 200, 20, 10], AT);
  const runs = b.runs();
  for (const [x, y] of [[300, 200], [319, 209], [297, 197], [322, 212]]) assert.equal(covers(runs, x, y), 1, `${x}, ${y}`);
  assert.equal(covers(runs, 500, 200), 0);
  assert.ok(total(runs) <= (BLOCK * 4) ** 2);
});

test('formas repartidas: rectángulos que no se pisan y lo cubren todo', () => {
  const b = new Blocks(VIEW);
  const spots = Array.from({ length: 40 }, (_, i) => [215 + ((i * 97) % 370), 115 + ((i * 53) % 205)] as const);
  for (const [x, y] of spots) markCommands(b, [BEGIN, ARC, x, y, 6, 0, 6.28, 0, 0, FILL], AT);
  const runs = b.runs();
  for (const [x, y] of spots) for (const [dx, dy] of [[0, 0], [6, 0], [-6, 0], [0, 6], [0, -6]]) assert.equal(covers(runs, x + dx, y + dy), 1);
  const seen = new Set<string>();
  for (const r of runs) for (let y = r.y0; y < r.y1; y++) for (let x = r.x0; x < r.x1; x++) {
    const k = `${x},${y}`;
    assert.ok(!seen.has(k), `casilla ${k} dos veces`);
    seen.add(k);
  }
  assert.ok(total(runs) < VIEW.cols * VIEW.rows * 0.8);
  for (const r of runs) assert.ok(r.x0 >= 0 && r.y0 >= 0 && r.x1 <= VIEW.cols && r.y1 <= VIEW.rows);
});

test('cuenta dónde está puesto el dibujo: sitio, escala y giro', () => {
  const b = new Blocks(VIEW);
  markCommands(b, [RECT, 0, -2, 60, 4], { x: 400, y: 220, scaleX: 2, scaleY: 1, rotation: Math.PI / 2 });
  const runs = b.runs();
  assert.equal(covers(runs, 400, 330), 1); // girado un cuarto de vuelta: hacia abajo, 120 de largo
  assert.equal(covers(runs, 500, 220), 0);
});

test('los trazos cuentan su grosor y mover a mitad del dibujo ocupa toda la pantalla', () => {
  const b = new Blocks(VIEW);
  markCommands(b, [STYLE, 30, 0xffffff, 1, BEGIN, MOVE, 300, 200, LINE, 360, 200, STROKE], AT);
  assert.equal(covers(b.runs(), 330, 228), 1);
  const all = new Blocks(VIEW);
  markCommands(all, [TRANSLATE, 5, 5, RECT, 300, 200, 4, 4], AT);
  assert.equal(total(all.runs()), VIEW.cols * VIEW.rows);
});

test('lo oculto o transparente no cuenta y lo que no es un Graphics va por su caja', () => {
  const b = new Blocks(VIEW);
  const base = { ...AT, visible: true, alpha: 1, commandBuffer: [RECT, 300, 200, 20, 10] };
  markObject(b, { ...base, visible: false } as never);
  markObject(b, { ...base, alpha: 0 } as never);
  assert.deepEqual(b.runs(), []);
  markObject(b, { ...AT, visible: true, alpha: 1, getBounds: () => ({ left: 300, top: 200, right: 320, bottom: 210 }) } as never);
  assert.equal(covers(b.runs(), 310, 205), 1);
});

test('un contenedor cuenta lo que lleva dentro, con su sitio, su escala y su giro', () => {
  const g = { ...AT, x: 10, visible: true, alpha: 1, commandBuffer: [RECT, 0, 0, 20, 10] };
  const inner = { ...AT, y: 5, scaleX: 2, scaleY: 2, visible: true, alpha: 1, list: [g, { ...g, x: 90, visible: false }] };
  const b = new Blocks(VIEW);
  // Girado media vuelta en (400, 220): lo de dentro va de 20 a 60 hacia la izquierda y de 5 a 25 hacia arriba
  markObject(b, { ...AT, x: 400, y: 220, rotation: Math.PI, visible: true, alpha: 1, list: [inner] } as never);
  const runs = b.runs();
  for (const [x, y] of [[380, 215], [340, 195], [360, 205]]) assert.equal(covers(runs, x, y), 1, `${x}, ${y}`);
  for (const [x, y] of [[440, 220], [200, 215], [380, 260]]) assert.equal(covers(runs, x, y), 0, `${x}, ${y}`);
});
