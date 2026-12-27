import { test } from 'node:test';
import assert from 'node:assert/strict';
import { autoDashDir, autoMoveDir, inHazard, MELEE_KEEP, SEEK_FROM } from '../src/data/autoMove.ts';

const P = { x: 500, y: 500 };
const speed = 260;

test('sin nada alrededor se queda quieto', () => {
  assert.deepEqual(autoMoveDir({ player: P, speed }), { x: 0, y: 0 });
});

test('esquiva un proyectil que viene de frente (se aparta de su línea)', () => {
  const d = autoMoveDir({ player: P, speed, shots: [{ x: 300, y: 500, vx: 500, vy: 0, r: 10 }] });
  assert.ok(Math.abs(d.y) > 0.3, `debería apartarse de la línea: ${JSON.stringify(d)}`);
});

test('se aleja de un enemigo cuerpo a cuerpo', () => {
  const d = autoMoveDir({ player: P, speed, foes: [{ x: 560, y: 500, melee: true }] });
  assert.ok(d.x < -0.5, JSON.stringify(d));
});

test('a un tirador lejano no le huye', () => {
  const d = autoMoveDir({ player: P, speed, foes: [{ x: 500 + MELEE_KEEP + 200, y: 500, melee: false }] });
  assert.deepEqual(d, { x: 0, y: 0 });
});

test('sale de una línea de peligro (aviso de jefe)', () => {
  const d = autoMoveDir({ player: P, speed, hazards: [{ kind: 'seg', x1: 0, y1: 500, x2: 1000, y2: 500, w: 60 }] });
  assert.ok(Math.abs(d.y) > 0.8, JSON.stringify(d));
});

test('sale de un círculo de golpe', () => {
  const d = autoMoveDir({ player: P, speed, hazards: [{ kind: 'circle', x: 520, y: 500, r: 120 }] });
  assert.ok(d.x < 0, JSON.stringify(d));
});

test('anillo: el hueco es seguro', () => {
  const ring = { kind: 'ring' as const, cx: 0, cy: 0, rMin: 90, rMax: 110, gapAng: 0, gapW: 1 };
  assert.equal(inHazard(ring, 100, 0), false);
  assert.equal(inHazard(ring, -100, 0), true);
  assert.equal(inHazard(ring, 0, 0), false);
});

test('no se mete en la pared', () => {
  // Enemigo a la derecha y pared a la izquierda: huye en vertical, no contra la pared
  const d = autoMoveDir({ player: P, speed, foes: [{ x: 560, y: 500, melee: true }], walkable: (x) => x > 470 });
  assert.ok(Math.abs(d.y) > 0.5, JSON.stringify(d));
  assert.ok(d.x > -0.3, JSON.stringify(d));
});

test('va a por una moneda cercana y no a una lejana', () => {
  const d = autoMoveDir({ player: P, speed, pickups: [{ x: 500, y: 650 }] });
  assert.ok(d.y > 0.8, JSON.stringify(d));
  assert.deepEqual(autoMoveDir({ player: P, speed, pickups: [{ x: 500, y: 1500 }] }), { x: 0, y: 0 });
});

test('esquivar pesa más que la moneda', () => {
  const d = autoMoveDir({ player: P, speed, pickups: [{ x: 700, y: 500 }], hazards: [{ kind: 'circle', x: 650, y: 500, r: 160 }] });
  assert.ok(d.x <= 0.3, JSON.stringify(d));
});

test('con los enemigos lejos va hacia ellos, y esquivar sigue mandando', () => {
  const foes = [{ x: 500 + SEEK_FROM + 300, y: 500, melee: false }];
  const d = autoMoveDir({ player: P, speed, foes, seek: { x: 1, y: 0 } });
  assert.ok(d.x > 0.9, JSON.stringify(d));
  // El camino puede no ser recto (hay que rodear una pared): sigue el paso que le dan
  assert.ok(autoMoveDir({ player: P, speed, foes, seek: { x: 0, y: -1 } }).y < -0.9);
  // Un golpe avisado justo delante: no se mete en él
  const h = autoMoveDir({ player: P, speed, foes, seek: { x: 1, y: 0 }, hazards: [{ kind: 'circle', x: 620, y: 500, r: 90 }] });
  assert.ok(h.x < 0.6, JSON.stringify(h));
});

// --- Esquiva sola ---

const dash = { player: P, speed, dir: { x: 0, y: 0 }, reach: 60, safe: 0.25 };

test('esquiva sola: solo cuando el disparo ya está encima, y hacia un lado', () => {
  assert.equal(autoDashDir(dash), null);
  // Aún lejos: ya se apartará andando
  assert.equal(autoDashDir({ ...dash, shots: [{ x: 100, y: 500, vx: 400, vy: 0, r: 10 }] }), null);
  const d = autoDashDir({ ...dash, shots: [{ x: 440, y: 500, vx: 400, vy: 0, r: 10 }] })!;
  assert.ok(d, 'debería esquivar');
  // Que pase de largo no cuenta
  assert.equal(autoDashDir({ ...dash, shots: [{ x: 440, y: 440, vx: 400, vy: 0, r: 10 }] }), null);
});

test('esquiva sola: sale de una zona de la que no da tiempo a salir andando, nunca contra la pared', () => {
  const zone = [{ kind: 'circle' as const, x: 470, y: 500, r: 150 }];
  const d = autoDashDir({ ...dash, speed: 100, dir: { x: 1, y: 0 }, hazards: zone })!;
  assert.ok(d.x > 0.5, JSON.stringify(d));
  // Con sitio para salir andando, no la gasta
  assert.equal(autoDashDir({ ...dash, dir: { x: 1, y: 0 }, hazards: [{ kind: 'circle', x: 440, y: 500, r: 90 }] }), null);
  const e = autoDashDir({ ...dash, speed: 100, dir: { x: 1, y: 0 }, hazards: zone, walkable: (x) => x < 530 });
  assert.ok(!e || P.x + e.x * 60 < 530, JSON.stringify(e));
});

test('no atraviesa a un enemigo para llegar a una moneda', () => {
  const o = { player: P, speed, foes: [{ x: 580, y: 500, melee: false, r: 24, vx: 0, vy: 0 }], pickups: [{ x: 660, y: 500 }] };
  let p = { ...P };
  for (let i = 0; i < 40; i++) {
    const d = autoMoveDir({ ...o, player: p });
    p = { x: p.x + d.x * speed * 0.05, y: p.y + d.y * speed * 0.05 };
    assert.ok(Math.hypot(p.x - 580, p.y - 500) > 24 + 10, `paso ${i}: ${JSON.stringify(p)}`);
  }
});
