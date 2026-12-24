// Ejecutar con `npm test`. Interfaz grande de la partida: nada se pisa, ni tapa el suelo o las puertas, y la cámara deja
// ver todo el suelo en las salas que se recorren.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BIG_BOSS, BIG_H, BIG_HUD, BIG_PROMPT, BIG_TUTORIAL, BIG_W, BIG_ZONES, BIG_ZOOM, NOTICE_QUEUE, NOTICE_WAIT_MS, bigBounds, bigDoors, bigFloor, bigItemGrid, bigRects, nextNotice, noticeParts,
  queueNotice, roomCovers, zoneAlpha, type BigZone, type Notice,
} from '../src/data/hudBig.ts';
import type { HudRect } from '../src/data/hudLayout.ts';
import { BIG_TIPS, bigTipText, TIP_IDS, tipText } from '../src/data/tutorial.ts';

const hit = (a: HudRect, b: HudRect): boolean => a.x < b.x + b.w - 0.01 && b.x < a.x + a.w - 0.01 && a.y < b.y + b.h - 0.01 && b.y < a.y + a.h - 0.01;

test('la sala se ve entera y ocupa mucho más que antes', () => {
  const f = bigFloor();
  assert.ok(f.x >= 0 && f.y >= 0 && f.x + f.w <= BIG_W && f.y + f.h <= BIG_H);
  // Antes, 1200 × 720
  assert.ok(f.w * f.h > 1200 * 720 * 1.55, `${f.w}×${f.h}`);
});

test('nada se sale de la pantalla ni se pisa', () => {
  const all = Object.entries(bigRects());
  for (const [k, r] of all) assert.ok(r.x >= 0 && r.y >= 0 && r.x + r.w <= BIG_W && r.y + r.h <= BIG_H, k);
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) assert.ok(!hit(all[i][1], all[j][1]), `${all[i][0]} pisa ${all[j][0]}`);
});

test('nada tapa el suelo ni las puertas de una sala normal', () => {
  const floor = bigFloor();
  const doors = Object.entries(bigDoors());
  for (const [k, r] of Object.entries(bigRects())) {
    assert.ok(!hit(r, floor), `${k} tapa el suelo`);
    for (const [d, q] of doors) assert.ok(!hit(r, q), `${k} tapa la puerta ${d}`);
  }
  // El cartel del tutorial solo pasa por la puerta de arriba, que en sus salas no existe
  assert.ok(!hit(BIG_TUTORIAL, floor));
  for (const [d, q] of doors) if (d !== 'up') assert.ok(!hit(BIG_TUTORIAL, q), d);
  for (const k of ['pause', 'hp', 'map'] as const) assert.ok(!hit(BIG_TUTORIAL, BIG_HUD[k]), k);
});

test('la barra del jefe va por debajo de la franja de arriba y centrada', () => {
  const { bar, callout } = BIG_BOSS;
  for (const [k, r] of Object.entries(bigRects())) assert.ok(!hit(bar, r), k);
  assert.equal(bar.x + bar.w / 2, BIG_W / 2);
  assert.ok(callout.y > bar.y + bar.h);
  assert.equal(BIG_PROMPT.x, BIG_W / 2);
});

test('hasta 24 objetos caben en su sitio, sin montarse en la misma fila', () => {
  const area = BIG_HUD.items;
  for (const n of [0, 1, 4, 5, 16, 24]) {
    const g = bigItemGrid(n);
    assert.equal(g.length, n);
    for (const p of g) assert.ok(p.x - 20 >= area.x - 0.01 && p.x + 20 <= area.x + area.w + 0.01 && p.y - 20 >= area.y - 0.01 && p.y + 20 <= area.y + area.h + 0.01, `${n}`);
    for (let i = 1; i < n; i++) if (g[i].y === g[i - 1].y) assert.ok(g[i].x - g[i - 1].x >= 40);
  }
});

test('en las salas que se recorren, la cámara enseña todo el suelo sin que lo tape el HUD', () => {
  // Una sala grande de 2 × 2 casillas
  const floor = { x0: 80, y0: 80, x1: 1840, y1: 1200 };
  for (const kind of ['big', 'boss'] as const) {
    const z = BIG_ZOOM[kind];
    const b = bigBounds(floor, kind);
    // Con la cámara en la esquina de arriba a la izquierda, el suelo empieza ya fuera de las franjas del HUD
    assert.ok((floor.x0 - b.x) * z >= BIG_HUD.items.x + BIG_HUD.items.w, `${kind}: izquierda`);
    assert.ok((floor.y0 - b.y) * z >= (kind === 'boss' ? BIG_BOSS.bar.y + BIG_BOSS.bar.h : BIG_HUD.hp.y + BIG_HUD.hp.h), `${kind}: arriba`);
    assert.ok((b.x + b.w - floor.x1) * z >= BIG_W - BIG_HUD.map.x, `${kind}: derecha`);
    assert.ok((b.y + b.h - floor.y1) * z >= BIG_H - BIG_HUD.powers[0].y, `${kind}: abajo`);
  }
  // Una sala de 2 × 1 es menos alta que la vista: queda centrada, no pegada arriba
  const flat = { x0: 80, y0: 80, x1: 1840, y1: 200 };
  const c = bigBounds(flat, 'big');
  assert.ok(Math.abs(c.h - BIG_H / BIG_ZOOM.big) < 1e-6);
  assert.ok(c.y < flat.y0 && c.y + c.h > flat.y1);
  // En pantalla ancha se ve más a los lados, pero el suelo sigue empezando donde acaba el HUD (centrado con la sala)
  const wide = bigBounds(floor, 'big', 2560);
  assert.ok((floor.x0 - wide.x) * BIG_ZOOM.big >= BIG_HUD.items.x + BIG_HUD.items.w + 320);
});

test('las esquinas del HUD se apagan solo con el jugador debajo', () => {
  assert.equal(zoneAlpha('topLeft', 960, 540), 1);
  assert.ok(zoneAlpha('topLeft', 300, 60) < 0.5);
  assert.equal(zoneAlpha('bottomRight', 300, 60), 1);
  assert.ok(zoneAlpha('bottomRight', 1500, 1040) < 0.5);
  // Todo lo que se dibuja está en alguna zona
  const zones = Object.keys(BIG_ZONES) as BigZone[];
  for (const [k, r] of Object.entries(bigRects())) assert.ok(zones.some((z) => zoneAlpha(z, r.x + r.w / 2, r.y + r.h / 2, 0) < 1), k);
});

test('avisos: en plena pelea solo los urgentes; los demás esperan, sin repetirse ni amontonarse', () => {
  const n = (text: string, urgent = false, at = 0): Notice => ({ text, urgent, at });
  let q: Notice[] = [];
  q = queueNotice(q, n('Misión cumplida'));
  q = queueNotice(q, n('Has subido de nivel'));
  assert.equal(nextNotice(q, true, 100), -1, 'peleando, esperan');
  assert.equal(nextNotice(q, false, 100), 0, 'sin enemigos, el primero');
  assert.equal(nextNotice(q, true, NOTICE_WAIT_MS + 1), 0, 'tampoco esperan para siempre');
  q = queueNotice(q, n('¡El suelo quema!', true, 50));
  assert.equal(q[nextNotice(q, true, 100)].text, '¡El suelo quema!');
  assert.equal(queueNotice(q, n('Misión cumplida', false, 60)).filter((x) => x.text === 'Misión cumplida').length, 1);
  for (let i = 0; i < 10; i++) q = queueNotice(q, n(`aviso ${i}`));
  assert.equal(q.length, NOTICE_QUEUE);
  assert.ok(q.some((x) => x.urgent), 'el urgente no se tira');
});

test('los consejos caben en dos líneas de su tarjeta (los de la defensa de torres no salen aquí)', () => {
  for (const id of TIP_IDS) {
    if (id.startsWith('td_')) continue;
    assert.ok(bigTipText(id, false).length <= 80, `${id}: ${bigTipText(id, false).length} letras`);
    assert.ok(!bigTipText(id, false).includes('\n'));
  }
  assert.ok(BIG_TIPS.move);
  assert.equal(bigTipText('move', true), tipText('move', true).replace(/\n/g, ' '));
});

test('las tapas rodean la sala sin pisarla, sin huecos y también en las salas en L', () => {
  const area = (r: HudRect) => r.w * r.h;
  for (const cells of [[{ gx: 3, gy: 2 }], [{ gx: 0, gy: 0 }, { gx: 1, gy: 0 }], [{ gx: 1, gy: 1 }, { gx: 2, gy: 1 }, { gx: 2, gy: 2 }]]) {
    const covers = roomCovers(cells);
    const rooms = cells.map((c) => ({ x: c.gx * 960, y: c.gy * 640, w: 960, h: 640 }));
    const all = [...covers, ...rooms];
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) assert.ok(!hit(all[i], all[j]));
    // Casillas y tapas llenan el rectángulo entero, con una casilla de margen
    const [x0, x1] = [Math.min(...all.map((r) => r.x)), Math.max(...all.map((r) => r.x + r.w))];
    const [y0, y1] = [Math.min(...all.map((r) => r.y)), Math.max(...all.map((r) => r.y + r.h))];
    assert.equal(all.reduce((a, r) => a + area(r), 0), (x1 - x0) * (y1 - y0));
  }
  assert.deepEqual(roomCovers([]), []);
});

test('un aviso con la primera línea larguísima no la mete de título', () => {
  assert.deepEqual(noticeParts('¡Sala limpia!\n+6 tickets'), { title: '¡Sala limpia!', body: '+6 tickets' });
  assert.deepEqual(noticeParts('Pescador Tomás: «¡Los Pokémon de agua no me dejan pescar!»\nEncargo: derrota a 3'), {
    title: 'Pescador Tomás', body: '«¡Los Pokémon de agua no me dejan pescar!»\nEncargo: derrota a 3',
  });
  assert.equal(noticeParts('Una frase muy larga que no cabe de título y que no tiene nada más').title, '');
  assert.deepEqual(noticeParts(''), { title: '', body: '' });
});
