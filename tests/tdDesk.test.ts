// Ejecutar con `npm test`. Defensa de torres en ordenador: el mapa va de lado a lado y los datos, encima de las paredes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TD_WALL, deskRects, tdDeskLayout, tdFloor, tdPanelLeft, tdPanelRect } from '../src/data/towerDefense/deskTd.ts';
import { designView, inside, overlaps } from '../src/data/towerDefense/touchTd.ts';
import { TD_COLS, TD_ROWS } from '../src/data/towerDefense/maps.ts';

const [W, H] = [TD_COLS * 48, TD_ROWS * 48];

test('el mapa llena la pantalla y los datos van en las paredes, sin tapar el suelo ni pisarse', () => {
  for (const lw of [1920, 2200, 2560, 2592]) {
    const view = designView(lw);
    const l = tdDeskLayout(view, W, H);
    assert.ok(l.map.w > 980 && Math.abs(l.map.w / l.map.h - W / H) < 1e-6, `${lw}: ${l.map.w}`);
    assert.ok(Math.abs(l.map.x + l.map.w / 2 - 480) < 1e-6, 'centrado');
    const all = Object.entries(deskRects(l));
    for (const [k, r] of all) {
      assert.ok(inside(r, view) && r.w > 0 && r.h > 0, `${lw}: ${k} se sale`);
      assert.ok(!overlaps(r, l.map), `${lw}: ${k} tapa el mapa`);
    }
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) assert.ok(!overlaps(all[i][1], all[j][1]), `${lw}: ${all[i][0]} pisa ${all[j][0]}`);
  }
  // Pantalla normal: del borde al mapa solo hay pared
  const l = tdDeskLayout(designView(1920), W, H);
  assert.ok(l.map.x - l.view.x <= TD_WALL.side + 17 && l.map.y - l.view.y <= TD_WALL.top + 1);
  assert.equal(l.team.length, 6);
  assert.ok(l.abilities.every((r) => r.w >= 48 && r.w === r.h));
});

test('sin franjas: el suelo y sus paredes llegan a los bordes en cualquier pantalla', () => {
  const map = { x: 12, y: 62, w: W, h: H };
  const wall = { side: 50, top: 36, bottom: 30 };
  for (const [w, h] of [[1067, 600], [1500, 600], [1300, 760], [1040, 900]]) {
    const seen = { x: map.x + W / 2 - w / 2, y: map.y + H / 2 - h / 2, w, h };
    const f = tdFloor(map, seen, wall);
    assert.ok(inside(map, f), 'cabe el mapa');
    // Entre el suelo y el borde de la pantalla no queda más que el grosor de la pared
    assert.ok(f.x - seen.x <= wall.side + 1e-6 && seen.x + w - f.x - f.w <= wall.side + 1e-6, `${w}×${h}: lados`);
    assert.ok(f.y - seen.y <= wall.top + 1e-6 && seen.y + h - f.y - f.h <= wall.bottom + 1e-6, `${w}×${h}: arriba y abajo`);
  }
});

test('la ficha flota en el lado contrario a lo elegido y no se cambia de lado sin motivo', () => {
  const l = tdDeskLayout(designView(1920), W, H);
  const cell = l.map.w / TD_COLS;
  for (const was of [false, true]) for (let x = 0; x < TD_COLS; x++) {
    const left = tdPanelLeft(x, TD_COLS, was);
    const r = tdPanelRect(l, left);
    assert.ok(inside(r, l.view));
    const at = { x: l.map.x + x * cell, y: l.map.y, w: cell, h: l.map.h };
    assert.ok(!overlaps(r, at), `columna ${x}`);
  }
  assert.equal(tdPanelLeft(10, TD_COLS, true), true);
  assert.equal(tdPanelLeft(10, TD_COLS, false), false);
});
