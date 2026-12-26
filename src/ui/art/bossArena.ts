// La sala del jefe. Al entrar (bossAmbience): su dibujo en el suelo, cosas suyas por los rincones, luz de su color y lo
// que flota en el aire (brasas, burbujas, nieve, lluvia…). Al caer a la arena nueva (addArenaGround): suelo propio de cada
// tema (arenaPhase.fallTheme). El reto final lleva un sello de oro y cuatro pilares que se encienden. Con pocos efectos,
// todo quieto. Los dibujos están en arenaFloor.ts y arenaRelic.ts.
import Phaser from 'phaser';
import type { FallTheme } from '../../level/arenaPhase';
import { mulberry32 } from '../../level/floorGen';
import { lowFx } from '../theme';
import { ARENA_TILE, arenaFloorPixels } from './arenaFloor';
import { AIR, airPixels, type Emblem, EMBLEM_FRAMES, emblemPixels, finalPillarPixels, RELIC_KINDS, RELIC_SIZE, relicPixels } from './arenaRelic';
import { lightOf, pixBolt, pixFlash } from './pixelFx';
import { addTiled, boardTexture, tileTexture } from './pixTexture';
import { PILLAR_FOOT, PILLAR_SIZE } from './obstacleParts';
import { arenaRingPixels } from './arenaRing';
import type { BiomeLook } from './tiles';
import { poolPixels } from './wallArt';

/** Unidades del mundo por píxel del dibujo. */
const GP = 1.25;
type Obj = Phaser.GameObjects.GameObject;
type Image = Phaser.GameObjects.Image;
export interface ArenaRect { x0: number; y0: number; w: number; h: number }

/** El dibujo del centro, que gira o late si es de los que se mueven. */
function addEmblem(sc: Phaser.Scene, kind: Emblem, cx: number, cy: number, depth: number, alpha: number): Obj[] {
  const n = lowFx() ? 1 : EMBLEM_FRAMES[kind as FallTheme] ?? 1;
  const keys = Array.from({ length: n }, (_, k) => boardTexture(sc, `emblema-${kind}-${k}`, () => emblemPixels(kind, k)));
  const im = sc.add.image(Math.round(cx / GP) * GP, Math.round(cy / GP) * GP, keys[0]).setScale(GP).setDepth(depth).setAlpha(alpha);
  const out: Obj[] = [im];
  let step: (() => void) | undefined;
  if (n > 1) {
    let k = 0;
    step = () => im.setTexture(keys[(k = (k + 1) % n)]);
  } else if (kind === 'tiempo') {
    // Agujas del reloj: la larga da una vuelta cada doce pasos
    const g = sc.add.graphics().setDepth(depth + 0.001).setAlpha(alpha);
    out.push(g);
    let k = 0;
    const hand = (a: number, len: number, c: number) => {
      for (let d = 4; d < len; d += 1.5) {
        const [x, y] = [cx + Math.sin(a) * d * GP, cy - Math.cos(a) * d * GP * 0.64];
        g.fillStyle(c, 1).fillRect(Math.round(x / GP) * GP - GP, Math.round(y / GP) * GP - GP, GP * 3, GP * 2);
      }
    };
    step = () => {
      g.clear();
      hand((k / 144) * Math.PI * 2 + 1, 52, 0xffe49a);
      hand((k++ / 12) * Math.PI * 2, 88, 0xffffff);
    };
    step();
  }
  if (step && !lowFx()) {
    const ev = sc.time.addEvent({ delay: kind === 'tiempo' ? 500 : 130, loop: true, callback: step });
    im.once(Phaser.GameObjects.Events.DESTROY, () => ev.remove());
  }
  return out;
}

/** Suelo de la arena a la que se cae, con su dibujo: tapa el del bioma y queda debajo de las sombras de la sala. */
export function addArenaGround(sc: Phaser.Scene, r: ArenaRect, theme: FallTheme): Obj[] {
  const key = tileTexture(sc, `arena-${theme}`, ARENA_TILE, () => arenaFloorPixels(theme));
  const floor = addTiled(sc, r.x0, r.y0, r.w, r.h, key).setOrigin(0).setTileScale(GP).setTilePosition(Math.round(r.x0 / GP), Math.round(r.y0 / GP)).setDepth(0.285);
  return [floor, ...addEmblem(sc, theme, r.x0 + r.w / 2, r.y0 + r.h / 2, 0.286, theme === 'raices' || theme === 'arcoiris' ? 0.7 : 0.82)];
}

export interface BossAmbienceOpts extends ArenaRect {
  /** Tema del jefe, su luz (FALL_GLOW) y la semilla del reparto. */
  theme: FallTheme;
  glow: number;
  seed: number;
  final?: boolean;
  /** Bioma del piso: el ruedo es de su piedra. */
  biome: BiomeLook;
}

export function bossAmbience(sc: Phaser.Scene, o: BossAmbienceOpts) {
  const { x0, y0, w, h, final } = o;
  const [cx, cy] = [x0 + w / 2, y0 + h / 2];
  const low = lowFx();
  let theme = o.theme;
  let level = 1;
  const timers: Phaser.Time.TimerEvent[] = [];
  const snap = (v: number) => Math.round(v / GP) * GP;

  // Luz de su color en el centro de la sala, que respira
  const halo = sc.add.image(cx, cy, boardTexture(sc, 'halo-jefe', () => poolPixels(0xffffff, 560, 360, 0.3))).setScale(GP).setDepth(0.283).setTint(o.glow);
  if (!low) sc.tweens.add({ targets: halo, alpha: { from: 0.55, to: 1 }, duration: 1300, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  const fixed: Obj[] = [halo];

  /** Pilares del reto final (pie de cada uno). */
  const posts = final ? [[70, 94], [w - 70, 94], [70, h - 40], [w - 70, h - 40]].map(([x, y]) => [x0 + x, y0 + y]) : [];

  // --- Lo propio del tema: cambia al caer a otra arena ---
  let own: Obj[] = [];
  let motes: { im: Image; x: number; y: number; k: number; p: number }[] = [];
  const dress = (ground: boolean) => {
    own.forEach((x) => x.destroy());
    own = [];
    const rng = mulberry32((o.seed ^ (theme.length * 0x9e37)) >>> 0);
    // El dibujo del suelo (en la arena nueva ya lo pone addArenaGround)
    if (ground) {
      own.push(sc.add.image(snap(cx), snap(cy), boardTexture(sc, `ruedo-${final ? 'final' : o.biome.id}`, () => arenaRingPixels(o.biome.colors, final))).setScale(GP).setDepth(0.282));
      own.push(...addEmblem(sc, final ? 'final' : theme, cx, cy, 0.284, final ? 0.85 : 0.6));
    }
    // Pegadas a las paredes y lejos de las puertas, que están en medio de cada lado
    const n = Math.round((w + h) / 150);
    for (let i = 0; i < n; i++) {
      const side = i % 4;
      const u = (rng() < 0.5 ? 0.06 : 0.62) + rng() * 0.32;
      const d = 20 + rng() * 22;
      const x = side < 2 ? x0 + u * w : side === 2 ? x0 + d + 6 : x0 + w - d - 6;
      const y = side >= 2 ? y0 + 40 + u * (h - 60) : side === 0 ? y0 + d + 26 : y0 + h - d + 8;
      const k = Math.floor(rng() * RELIC_KINDS);
      if (posts.some(([px, py]) => Math.hypot(px - x, py - y) < 74)) continue;
      own.push(sc.add.image(snap(x), snap(y), boardTexture(sc, `reliquia-${theme}-${k}`, () => relicPixels(theme, k))).setOrigin(0.5, 45 / RELIC_SIZE[1]).setScale(GP).setFlipX(rng() < 0.5).setDepth(0.46));
    }
    const air = AIR[theme];
    const total = low ? 0 : Math.round(air.n * Math.max(1, (w * h) / (880 * 560)) ** 0.7);
    motes = Array.from({ length: total }, (_, i) => {
      const a = i % air.art.length;
      const im = sc.add.image(0, 0, boardTexture(sc, `aire-${theme}-${a}`, () => airPixels(theme, a))).setScale(GP).setDepth(theme === 'tormenta' ? 11 : 4.2);
      own.push(im);
      return { im, x: rng() * w, y: rng() * h, k: 0.6 + rng() * 0.8, p: rng() * 6.3 };
    });
  };
  dress(true);

  const t0 = sc.time.now;
  const mod = (v: number, n: number) => ((v % n) + n) % n;
  const drift = () => {
    const t = (sc.time.now - t0) / 1000;
    const { vx, vy, sway, blink } = AIR[theme];
    for (const m of motes) {
      const s = m.k * (level > 1 ? 1.5 : 1);
      const x = mod(m.x + vx * s * t + Math.sin(t * 1.7 * m.k + m.p) * sway, w);
      const y = mod(m.y + vy * s * t, h);
      m.im.setPosition(snap(x0 + x), snap(y0 + y)).setVisible(!blink || Math.sin(t * 5 * m.k + m.p) > -0.55);
    }
  };
  if (!low) {
    drift();
    timers.push(sc.time.addEvent({ delay: 48, loop: true, callback: drift }));
  }

  // --- Rayos: en la tormenta y en el reto final (más a menudo en la fase 2) ---
  const strike = () => {
    if (final || AIR[theme].bolts) {
      const [tx, ty] = [x0 + 80 + Math.random() * (w - 160), y0 + 80 + Math.random() * (h - 160)];
      const c = final ? lightOf(o.glow) : 0xffe450;
      pixBolt(sc, tx + (Math.random() - 0.5) * 120, y0 - 20, tx, ty, Math.random() < 0.5 ? 0xffffff : c, 4.4);
      pixFlash(sc, tx, ty, 50, c, 200, 4.4);
      sc.cameras.main.flash(90, 255, 250, 220);
    }
    timers.push(sc.time.delayedCall((level > 1 ? 1800 : 3000) + Math.random() * 3000, strike));
  };
  if (!low) timers.push(sc.time.delayedCall(1600, strike));

  // --- Reto final: pilares que se encienden uno tras otro ---
  if (final) {
    const key = (f: number) => boardTexture(sc, `pilar-final-${f}`, () => finalPillarPixels(f));
    posts.forEach(([x, y], i) => {
      const im = sc.add.image(snap(x), snap(y), key(low ? 0 : -1)).setOrigin(0.5, PILLAR_FOOT / PILLAR_SIZE[1]).setScale(GP * 1.2).setDepth(1.2);
      fixed.push(im);
      if (low) return;
      timers.push(sc.time.delayedCall(500 + i * 260, () => {
        pixFlash(sc, im.x, im.y - 80, 40, 0xffd34d, 260, 4.3);
        let f = i;
        timers.push(sc.time.addEvent({ delay: 110, loop: true, callback: () => im.active && im.setTexture(key(f++ % 4)) }));
      }));
    });
  }

  const stop = () => timers.forEach((e) => e.remove());
  sc.events.once(Phaser.Scenes.Events.SHUTDOWN, stop);
  return {
    /** Fase 2: más luz y todo más deprisa. */
    intensify() {
      if (level > 1) return;
      level = 2;
      halo.setScale(GP * 1.25);
    },
    /** Se ha caído a la arena de otro tema: cambian la luz, las cosas de los rincones y el aire. */
    setTheme(next: FallTheme, glow: number) {
      theme = next;
      halo.setTint(glow).setDepth(0.287);
      dress(false);
    },
    destroy() {
      stop();
      const all = [...fixed, ...own];
      sc.tweens.killTweensOf(halo);
      sc.tweens.add({ targets: all, alpha: 0, duration: 900, onComplete: () => all.forEach((x) => x.destroy()) });
    },
  };
}
