// Ejecutar con `npm test`. Interfaz de la partida a pantalla completa: la sala llega de borde a borde, nada se pisa ni tapa
// las puertas y del suelo se tapa muy poco.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BIG_BOSS, bigBoss, BIG_H, BIG_HUD, BIG_PROMPT, BIG_W, BIG_WALL, BIG_ZONES, NOTICE_QUEUE, NOTICE_WAIT_MS, bigBounds, bigDoors, bigFloor, bigItemGrid, bigRects, bigTutorial, coverZoom, itemRadius, nextNotice,
  noticeParts, pcLayoutBig, queueNotice, roomCovers, roomFits, setBigLayout, touchLayoutBig, zoneAlpha, type BigLayout, type BigZone, type Notice,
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

/** Con ratón o mando (pantallas cada vez más anchas) y con dedos: en tableta o 16:9, en móviles más largos y con la letra al máximo. */
const LAYOUTS: { name: string; l: BigLayout; off: number; css: number }[] = [
  ...[0, 40, 140, 330].map((off) => ({ name: `ordenador +${off}`, l: pcLayoutBig(off), off, css: 1 })),
  ...[0, 20, 60, 100, 109, 110, 128, 150, 180, 208, 260, 400, 660].flatMap((off) =>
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

test('sin franjas a los lados: la sala y sus paredes llenan la pantalla, mida lo que mida', () => {
  for (const off of [0, 40, 140, 208, 330, 660]) for (const viewH of [BIG_H, 1300]) {
    const viewW = BIG_W + off * 2;
    for (const [kind, x1, y1] of [['room', 960, 560], ['big', 2000, 560], ['big', 960, 1200], ['boss', 2000, 1200]] as const) {
      const floor = { x0: 80, y0: 80, x1, y1 };
      const z = coverZoom(kind, x1 - 80, y1 - 80, viewW, viewH);
      const b = bigBounds(floor, z, viewW, viewH);
      const wall = { x: 80 - BIG_WALL, y: 80 - BIG_WALL, w: x1 - 80 + BIG_WALL * 2, h: y1 - 80 + BIG_WALL * 2 };
      // La vista cabe dentro de los límites, y los límites no salen de las paredes
      assert.ok(b.w * z >= viewW - 0.01 && b.h * z >= viewH - 0.01, `${kind} +${off}: la vista cabe`);
      assert.ok(b.x >= wall.x - 0.01 && b.y >= wall.y - 0.01 && b.x + b.w <= wall.x + wall.w + 0.01 && b.y + b.h <= wall.y + wall.h + 0.01, `${kind} +${off}: se ve lo de fuera`);
    }
  }
  // En 16:9 una sala normal cabe de una vez; en un móvil alargado, la cámara sigue al jugador
  assert.ok(roomFits(coverZoom('room', 880, 480)));
  assert.ok(!roomFits(coverZoom('room', 880, 480, BIG_W + 420), BIG_W + 420));
});

test('el HUD no tapa las puertas y del suelo, muy poco', () => {
  for (const { name, l, off } of LAYOUTS) {
    const floor = bigFloor(l.zoom);
    const doors = Object.entries(bigDoors(l.zoom));
    const area = (r: HudRect) => Math.max(0, Math.min(r.x + r.w, floor.x + floor.w, BIG_W + off) - Math.max(r.x, floor.x, -off)) * Math.max(0, Math.min(r.y + r.h, floor.y + floor.h, BIG_H) - Math.max(r.y, floor.y, 0));
    const total = Object.values(bigRects(l)).reduce((a, r) => a + area(r), 0) / ((BIG_W + off * 2) * BIG_H);
    assert.ok(total < (l.touch ? 0.32 : off ? 0.13 : 0.07), `${name}: tapa el ${Math.round(total * 100)} % del suelo`);
    // Con la sala entera en pantalla, ninguna puerta queda debajo (con dedos, los botones van por delante de las de los lados)
    if (off === 0) for (const [k, r] of Object.entries(bigRects(l))) for (const [d, q] of doors) if (!l.touch || d === 'up' || d === 'down') assert.ok(!hit(r, q), `${name}: ${k} tapa la puerta ${d}`);
    // El cartel del tutorial va arriba, donde sus salas no tienen puerta
    const t = bigTutorial(l);
    assert.ok(t.w > 900, `${name}: ${t.w}`);
    for (const k of ['pause', 'hp', 'map'] as const) assert.ok(!hit(t, l[k]), `${name}: ${k}`);
  }
});

test('con dedos, los botones son cuadrados, grandes y están a los lados', () => {
  for (const { name, l, off, css } of LAYOUTS.filter((x) => x.l.touch)) {
    const btns = [l.active, l.use!, ...l.actions, ...l.powers, l.counters[2], l.counters[3]];
    for (const b of btns) {
      assert.equal(b.w, b.h, name);
      // 36 px CSS o más en cualquier móvil (con 390 px CSS de alto, 40)
      assert.ok(b.w >= (off >= 180 ? 111 : 80), `${name}: ${b.w}`);
      if (css >= 0.36) assert.ok(b.w * css >= 36, `${name}: ${b.w * css}`);
      // Pegados a los lados: en medio, donde se pelea, no hay ninguno
      assert.ok(b.x + b.w <= BIG_W * 0.21 || b.x >= BIG_W * (off >= 110 ? 0.62 : 0.79), `${name}: ${b.x}`);
    }
    // Moverse con la izquierda y pelear con la derecha
    for (const b of [...l.powers, l.actions[0], l.actions[1]]) assert.ok(b.x > BIG_W / 2, name);
    assert.ok(l.active.x < BIG_W / 2, name);
  }
});

test('en un móvil alargado, el pulgar izquierdo tiene sitio y la esquiva es el botón más grande', () => {
  for (const { name, l, off, css } of LAYOUTS.filter((x) => x.l.touch && x.off >= 110)) {
    const btns = [l.active, l.use!, ...l.actions, ...l.powers, l.counters[2], l.counters[3]];
    const left = btns.filter((b) => b.x < BIG_W / 2);
    // De los de la izquierda, solo una columna pegada al borde: a 50 px CSS de él ya se puede mover
    for (const b of left) assert.ok(b.x === 12 - off && b.w <= Math.max(124, 47 / css), `${name}: ${b.x}`);
    // Donde se insinúa el joystick no hay ningún botón, y cabe entero en su mitad
    const { move, r } = l.stick!;
    for (const b of left) assert.ok(move.x - r >= b.x + b.w, `${name}: joystick`);
    assert.ok(move.x + r < BIG_W / 2);
    const dash = l.actions[0];
    for (const b of btns) if (b !== dash) assert.ok(b.w < dash.w, name);
    if (css <= 0.36) assert.ok(dash.w * css >= 53 && l.actions[1].w * css >= 43, `${name}: ${dash.w * css}`);
    // Con la raya de inicio del iPhone, los de abajo se suben lo que mide
    const up = touchLayoutBig(off, 1, css, 50);
    assert.equal(up.actions[0].y, l.actions[0].y - 50);
  }
});

test('la cámara del móvil se acerca de verdad en cualquier pantalla, y la mitad contra un jefe', () => {
  for (const off of [0, 208, 309]) {
    const w = BIG_W + off * 2;
    const z = (kind: 'room' | 'boss', k: number) => coverZoom(kind, 880, 480, w, BIG_H, k);
    assert.ok(Math.abs(z('room', 1.25) / z('room', 1) - 1.25) < 1e-9, String(off));
    assert.ok(Math.abs(z('boss', 1.25) / z('boss', 1) - 1.125) < 1e-9, String(off));
  }
});

test('la barra del jefe va por debajo de la franja de arriba y centrada', () => {
  const { bar, callout } = BIG_BOSS;
  for (const { name, l } of LAYOUTS) {
    const p = bigBoss(l);
    for (const [k, r] of Object.entries(bigRects(l))) assert.ok(!hit(p.bar, r), `${name}: ${k}`);
    assert.equal(p.bar.x + p.bar.w / 2, BIG_W / 2, name);
    assert.ok(p.callout.y > p.bar.y + p.bar.h, name);
  }
  assert.equal(bar.x + bar.w / 2, BIG_W / 2);
  assert.ok(callout.y > bar.y + bar.h);
  assert.equal(BIG_PROMPT.x, BIG_W / 2);
});

test('hasta 24 objetos caben en su sitio, sin montarse en la misma fila', () => {
  for (const { name, l } of LAYOUTS) {
    const area = l.items;
    const r = itemRadius(area);
    for (const n of [0, 1, 4, 5, 10, 16, 24]) {
      const g = bigItemGrid(n, area);
      assert.equal(g.length, n);
      for (const p of g) assert.ok(p.x - r >= area.x - 0.01 && p.x + r <= area.x + area.w + 0.01 && p.y - r >= area.y - 0.01 && p.y + r <= area.y + area.h + 0.01, `${name}: ${n}`);
      for (let i = 1; i < n; i++) if (g[i].y === g[i - 1].y) assert.ok(g[i].x - g[i - 1].x >= r * 2, name);
    }
    // Los 10 que se pueden llevar, sin apretar las filas
    const ten = bigItemGrid(10, area);
    assert.ok(ten.every((p, i) => i === 0 || p.y === ten[i - 1].y || p.y - ten[i - 1].y >= r * 2), name);
  }
});

test('las esquinas del HUD se apagan solo con el jugador debajo', () => {
  try {
    for (const { name, l } of LAYOUTS) {
      setBigLayout(l);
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

test('los consejos caben en dos líneas de su tarjeta', () => {
  for (const id of TIP_IDS) {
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
    const rooms = cells.map((c) => ({ x: c.gx * 1040, y: c.gy * 640, w: 1040, h: 640 }));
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
