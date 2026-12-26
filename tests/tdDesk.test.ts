// Ejecutar con `npm test`. Defensa de torres en ordenador: el mapa llena la pantalla y nada de la interfaz lo tapa.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deskRects, tdDeskLayout } from '../src/data/towerDefense/deskTd.ts';
import { designView, inside, overlaps } from '../src/data/towerDefense/touchTd.ts';

const [W, H] = [768, 528];

test('mapa entero y más grande que antes, con la interfaz a los lados sin pisarlo ni pisarse', () => {
  for (const lw of [1920, 2200, 2560, 2592]) {
    const view = designView(lw);
    const l = tdDeskLayout(view, W, H);
    // Antes, 768 × 528 unidades de diseño; ahora, casi un 7 % más de lado
    assert.ok(l.map.w > W * 1.05 && Math.abs(l.map.w / l.map.h - W / H) < 1e-6, `${lw}: ${l.map.w}`);
    assert.ok(Math.abs(l.map.x + l.map.w / 2 - 480) < 1e-6, 'centrado');
    const all = Object.entries(deskRects(l));
    for (const [k, r] of all) {
      assert.ok(inside(r, view) && r.w > 0 && r.h > 0, `${lw}: ${k} se sale`);
      assert.ok(!overlaps(r, l.map), `${lw}: ${k} tapa el mapa`);
    }
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) assert.ok(!overlaps(all[i][1], all[j][1]), `${lw}: ${all[i][0]} pisa ${all[j][0]}`);
  }
});

test('hay sitio de sobra para la ficha de la torre y lo que trae la oleada', () => {
  const l = tdDeskLayout(designView(1920), W, H);
  assert.ok(l.panel.h >= 330, String(l.panel.h));
  assert.ok(l.info.h >= 200, String(l.info.h));
  assert.equal(l.team.length, 6);
  assert.ok(l.abilities.every((r) => r.w >= 70 && r.w === r.h));
});
