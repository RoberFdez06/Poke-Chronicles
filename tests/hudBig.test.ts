// Ejecutar con `npm test`. Interfaz grande de la partida: nada se pisa, ni tapa el suelo o las puertas, y la cámara deja
// ver todo el suelo en las salas que se recorren.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BIG_BOSS, BIG_H, BIG_HUD, BIG_PROMPT, BIG_W, BIG_ZONES, BIG_ZOOM, NOTICE_QUEUE, NOTICE_WAIT_MS, bigBounds, bigDoors, bigFloor, bigItemGrid, bigRects, bigTutorial, nextNotice, noticeParts,
  queueNotice, roomCovers, setBigLayout, touchLayoutBig, zoneAlpha, type BigLayout, type BigZone, type Notice,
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

/** Lo de siempre y con dedos: en tableta o 16:9, en móviles cada vez más largos y con la letra al máximo. */
const LAYOUTS: { name: string; l: BigLayout; off: number; css: number }[] = [
  { name: 'ordenador', l: BIG_HUD, off: 0, css: 1 },
  ...[0, 20, 60, 100, 140, 149, 150, 180, 208, 260, 400, 660].flatMap((off) =>
    [[1, 0.36], [1.5, 0.36], [1, 0.53], [1, 0.3]].map(([ui, css]) => ({ name: `móvil +${off} ×${ui} (${css})`, l: touchLayoutBig(off, ui, css), off, css })),
  ),
];

test('nada se sale de la pantalla ni se pisa', () => {
  for (const { name, l, off } of LAYOUTS) {
    const all = Object.entries(bigRects(l));
    for (const [k, r] of all) assert.ok(r.x >= -off && r.y >= 0 && r.x + r.w <= BIG_W + off && r.y + r.h <= BIG_H && r.w > 0 && r.h > 0, `${name}: ${k}`);
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) assert.ok(!hit(all[i][1], all[j][1]), `${name}: ${all[i][0]} pisa ${all[j][0]}`);
  }
});

test('nada tapa el suelo ni las puertas de una sala normal', () => {
  for (const { name, l } of LAYOUTS) {
    const floor = bigFloor(l.zoom);
    const doors = Object.entries(bigDoors(l.zoom));
    for (const [k, r] of Object.entries(bigRects(l))) {
      assert.ok(!hit(r, floor), `${name}: ${k} tapa el suelo`);
      for (const [d, q] of doors) assert.ok(!hit(r, q), `${name}: ${k} tapa la puerta ${d}`);
    }
    // El cartel del tutorial solo pasa por la puerta de arriba, que en sus salas no existe
    const t = bigTutorial(l);
    assert.ok(!hit(t, floor) && t.w > 1000, name);
    for (const [d, q] of doors) if (d !== 'up') assert.ok(!hit(t, q), d);
    for (const k of ['pause', 'hp', 'map'] as const) assert.ok(!hit(t, l[k]), `${name}: ${k}`);
  }
});

test('con dedos, los botones son cuadrados, grandes y están a los lados', () => {
  for (const { name, l, off, css } of LAYOUTS.filter((x) => x.l.touch)) {
    const floor = bigFloor(l.zoom);
    const btns = [l.active, l.use!, ...l.actions, ...l.powers, l.counters[2], l.counters[3]];
    for (const b of btns) {
      assert.equal(b.w, b.h, name);
      // 36 px CSS o más en cualquier móvil (con 390 px CSS de alto, 40)
      assert.ok(b.w >= (off >= 180 ? 111 : 80), `${name}: ${b.w}`);
      if (css >= 0.36) assert.ok(b.w * css >= 36, `${name}: ${b.w * css}`);
      assert.ok(b.x + b.w <= floor.x || b.x >= floor.x + floor.w, name);
    }
    // Moverse con la izquierda y pelear con la derecha
    for (const b of [...l.powers, l.actions[0], l.actions[1]]) assert.ok(b.x > BIG_W / 2, name);
    for (const b of [l.active, l.use!, l.actions[2], l.actions[3]]) assert.ok(b.x < BIG_W / 2, name);
  }
});

test('la barra del jefe va por debajo de la franja de arriba y centrada', () => {
  const { bar, callout } = BIG_BOSS;
  for (const { name, l } of LAYOUTS) for (const [k, r] of Object.entries(bigRects(l))) assert.ok(!hit(bar, r), `${name}: ${k}`);
  assert.equal(bar.x + bar.w / 2, BIG_W / 2);
  assert.ok(callout.y > bar.y + bar.h);
  assert.equal(BIG_PROMPT.x, BIG_W / 2);
});

test('hasta 24 objetos caben en su sitio, sin montarse en la misma fila', () => {
  for (const { name, l } of LAYOUTS) {
    const area = l.items;
    for (const n of [0, 1, 4, 5, 10, 16, 24]) {
      const g = bigItemGrid(n, area);
      assert.equal(g.length, n);
      for (const p of g) assert.ok(p.x - 20 >= area.x - 0.01 && p.x + 20 <= area.x + area.w + 0.01 && p.y - 20 >= area.y - 0.01 && p.y + 20 <= area.y + area.h + 0.01, `${name}: ${n}`);
      for (let i = 1; i < n; i++) if (g[i].y === g[i - 1].y) assert.ok(g[i].x - g[i - 1].x >= 40);
    }
    // Los 10 que se pueden llevar, sin apretar las filas
    const ten = bigItemGrid(10, area);
    assert.ok(ten.every((p, i) => i === 0 || p.y === ten[i - 1].y || p.y - ten[i - 1].y >= 40), name);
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
  try {
    for (const { name, l } of LAYOUTS) {
      setBigLayout(l.touch ? l : null);
      assert.equal(BIG_HUD, l);
      const zones = Object.keys(BIG_ZONES) as BigZone[];
      for (const z of zones) assert.equal(zoneAlpha(z, 960, 540), 1, name);
      const mid = (r: HudRect) => [r.x + r.w / 2, r.y + r.h / 2] as const;
      assert.ok(zoneAlpha('topLeft', ...mid(l.hp)) < 0.5);
      assert.equal(zoneAlpha('bottomRight', ...mid(l.hp)), 1);
      assert.ok(zoneAlpha('bottomRight', ...mid(l.powers[0])) < 0.5);
      // Todo lo que se dibuja está en alguna zona
      for (const [k, r] of Object.entries(bigRects(l))) assert.ok(zones.some((z) => zoneAlpha(z, ...mid(r), 0) < 1), `${name}: ${k}`);
    }
  } finally {
    setBigLayout(null);
  }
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
