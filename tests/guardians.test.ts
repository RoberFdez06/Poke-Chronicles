// Ejecutar con `npm test`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GUARDIAN_IDS, guardianKindLabel, isGuardian, isUltraBeast, MEGA_GUARDIAN, MINIBOSS_HP_CAP, minibossHp, pickGuardian, PSEUDO_LEGENDARY_IDS, ULTRA_IDS } from '../src/data/guardians.ts';
import { ULTRA_BEAST_IDS } from '../src/data/gacha.ts';
import { BOSS_BASE, bossStats, shapeEnemyStats } from '../src/data/pokeStats.ts';
import { enemyStats } from '../src/data/enemies.ts';
import { difficultyFor } from '../src/level/progression.ts';
import { TOWER_MINIBOSS_HP_MUL } from '../src/level/tower.ts';
import { mulberry32 } from '../src/level/floorGen.ts';

test('guardianes: los diez pseudolegendarios y los ultraentes, sin repetir', () => {
  assert.equal(PSEUDO_LEGENDARY_IDS.length, 10);
  for (const id of [149, 248, 373, 376, 445, 635, 706, 784, 887, 998]) assert.ok(PSEUDO_LEGENDARY_IDS.includes(id), `${id}`);
  assert.deepEqual([...ULTRA_IDS].sort((a, b) => a - b), [...ULTRA_BEAST_IDS].sort((a, b) => a - b));
  assert.equal(new Set(GUARDIAN_IDS).size, GUARDIAN_IDS.length);
  assert.equal(GUARDIAN_IDS.length, PSEUDO_LEGENDARY_IDS.length + ULTRA_IDS.length);
  assert.ok(isGuardian(445) && isGuardian(794) && !isGuardian(25) && !isGuardian(150));
  assert.ok(isUltraBeast(794) && !isUltraBeast(445));
  assert.equal(guardianKindLabel(794), 'Ultraente');
  assert.equal(guardianKindLabel(445), 'Pseudolegendario');
});

test('guardianes: el sorteo es de la lista, respeta exclusiones y filtros, y repite con la misma semilla', () => {
  const rng = mulberry32(3);
  const seen = new Set<number>();
  for (let i = 0; i < 500; i++) {
    const id = pickGuardian(rng);
    assert.ok(isGuardian(id));
    seen.add(id);
  }
  assert.ok(seen.size > 15, 'salen casi todos');
  for (let i = 0; i < 100; i++) assert.notEqual(pickGuardian(mulberry32(i), [149]), 149);
  // Solo los que tienen sprite sin conexión
  for (let i = 0; i < 50; i++) assert.ok([248, 794].includes(pickGuardian(mulberry32(i), [], (id) => id === 248 || id === 794)));
  // Excluirlos todos o un filtro que no deja ninguno: vuelve a la lista completa
  assert.ok(isGuardian(pickGuardian(() => 0.5, GUARDIAN_IDS)));
  assert.ok(isGuardian(pickGuardian(() => 0.99999, [], () => false)));
  assert.equal(pickGuardian(mulberry32(9)), pickGuardian(mulberry32(9)));
  assert.ok(MEGA_GUARDIAN.hpMul > 1 && MEGA_GUARDIAN.damageMul > 1 && MEGA_GUARDIAN.tickets > 0);
});

test('el minijefe nunca tiene más vida que el jefe del piso, sea la especie que sea y en el piso que sea', () => {
  // Reparto más tanque que hay: muchísimos PS (Guzzlord) y suma de estadísticas de pseudolegendario; con y sin élite o shiny
  const tank = { hp: 223, attack: 101, defense: 53, spAttack: 97, spDefense: 53, speed: 43 };
  const weak = { hp: 59, attack: 181, defense: 131, spAttack: 59, spDefense: 31, speed: 109 };
  // El jefe con el peor reparto de vida
  const thinBoss = { hp: 50, attack: 120, defense: 90, spAttack: 120, spDefense: 90, speed: 110 };
  for (const floor of [1, 2, 3, 5, 10, 20, 50]) {
    const d = difficultyFor(floor);
    const base = BOSS_BASE.hp * d.hp;
    const boss = bossStats(thinBoss, d).hp;
    for (const b of [tank, weak]) {
      const bst = Object.values(b).reduce((n, v) => n + v, 0);
      for (const extra of [1, 1.5, 2.25]) {
        const sp = shapeEnemyStats(enemyStats(bst, 'charge', d), b).hp * extra;
        const mini = minibossHp(sp, base);
        const guard = minibossHp(sp, base, 'guardian', MEGA_GUARDIAN.hpMul);
        const tower = minibossHp(sp, base, 'tower', TOWER_MINIBOSS_HP_MUL);
        for (const hp of [mini, guard, tower]) assert.ok(hp < boss && hp < base, `piso ${floor}: ${hp} frente a ${boss}`);
        assert.ok(guard >= mini && tower >= mini, 'guardián y minijefe de la Torre aguantan al menos lo que uno normal');
        // Y sigue siendo bastante más que un enemigo corriente
        assert.ok(mini > sp * 1.1 || mini === Math.round(base * MINIBOSS_HP_CAP.mini));
      }
    }
  }
  // La proporción no crece con el piso (antes, el doble en el 5 y el triple en el 20)
  const ratio = (f: number) => {
    const d = difficultyFor(f);
    return minibossHp(shapeEnemyStats(enemyStats(570, 'chase', d), weak).hp, BOSS_BASE.hp * d.hp) / (BOSS_BASE.hp * d.hp);
  };
  assert.ok(Math.abs(ratio(1) - ratio(20)) < 0.02);
});
