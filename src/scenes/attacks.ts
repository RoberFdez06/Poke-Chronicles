// Motor de ataques (supervisor): saca y mueve los ataques del catálogo src/data/movePatterns.ts — chorros, rayos,
// ondas, lluvias, bombas en parábola, órbitas, olas, cadenas, erupciones, trampas, embestidas y remolinos — para el
// jugador y para enemigos y jefes. La partida (GameScene) le da un `AttackHost` con lo que necesita: crear
// proyectiles, hacer daño y saber dónde está cada uno.
import { clipSegmentToRects, segmentBlocked, type Box } from '../data/projectileRules';
import { circle, type Shape } from '../data/hitbox';
import { markerHit, patternBeamHit, trapHit, trapTrigger, vortexHit } from '../data/attackHitboxes';
import Phaser from 'phaser';
import type { Anim, Motion, Pattern } from '../data/movePatterns';
import type { Look } from '../data/moveSignatures';
import { typeColor } from '../data/types';
import { bakeProjectile, fitProjectile, flap, PROJ_FIT, projOf, projRadius, projRotation, typeImpact, typeTrail } from '../ui/art/typeFx';
import { dustBurst, hitSpark } from '../ui/art/combatFx';
import { animate, drawPixBeam, pixBlast, pixBolt, pixCracks, pixDebris, pixGeyser, pixMarker, pixMuzzle, pixRing, pixSpeedLines, pixFlash, pixSpokes, pixSpikes, darkOf, PX } from '../ui/art/pixelFx';
import { rampFor } from '../ui/art/pixelPalette';
import { lowFx } from '../ui/theme';
import { onStage, stageGraphics } from '../ui/art/pixelStage';
import { skyBolt, stormCloud } from '../ui/art/zapFx';
import { clipBeamToBounds } from '../level/bounds';
import type { Hazard } from '../data/autoMove';
import { rayHazard } from './frenzyRuntime';
import { drawBow, drawFallTrail, drawFissure, drawJetFx, drawOrbit, drawQuakeWave, drawTornado, drawTrail, drawVine, drawWake, drawWaveFx, mineBlastFx, trapFx, waveBreakFx, waveLaunchFx } from '../ui/art/flowFx';

type Sprite = Phaser.Physics.Arcade.Sprite;
type Body = Phaser.Physics.Arcade.Body;
export type Side = 'player' | 'foe';

export interface ShootOpts {
  speed: number;
  size: number;
  type: string;
  dmg: number;
  life: number;
  pierce?: number;
  motion?: Motion;
  anim?: Anim;
  explode?: number;
  /** Motivo de su ataque (garras, luna, corazón…): la forma del proyectil. Sin él, la de su tipo. */
  look?: Look;
}

export interface AttackHost {
  scene: Phaser.Scene;
  /** Crea un proyectil de ese lado en (x, y) hacia `angle` (radianes), ya volando. */
  shoot(side: Side, x: number, y: number, angle: number, o: ShootOpts): Sprite;
  /** Daño a todo lo que esté en el círculo (enemigos si es del jugador; el jugador si es de un enemigo). */
  area(side: Side, x: number, y: number, r: number, dmg: number, type: string, src: Sprite, once?: Set<object>): void;
  /**
   * Daño a todo lo que toque la forma (src/data/hitbox.ts): al jugador si su hitbox (PLAYER_HURT_R en los pies) la
   * toca; a los enemigos, con su radio de cuerpo. La forma es la misma que se dibuja (attackHitboxes.ts).
   */
  hitShape(side: Side, shape: Shape, dmg: number, type: string, src: Sprite, once?: Set<object>): void;
  /** ¿La hitbox del jugador toca la forma? (minas que se arman al pisarlas) */
  playerTouches(shape: Shape): boolean;
  /** Daño a un enemigo concreto (cadenas). */
  hitOne(enemy: Sprite, dmg: number, type: string): void;
  enemies(): Sprite[];
  player(): Sprite;
  /** Hacia dónde apunta ahora el jugador (para chorros y rayos que siguen tu puntería). */
  aim(): Phaser.Math.Vector2;
  room(): { x0: number; y0: number; x1: number; y1: number };
  /** El jugador se lanza (embestida): mueve, protege y deja que el motor golpee. */
  dash(dir: Phaser.Math.Vector2, speed: number, ms: number): void;
  alive(): boolean;
  /**
   * Estructuras sólidas de la sala (paredes, rocas, bloques, muros interiores de las salas grandes). Los rayos se
   * cortan en la primera y las cadenas no saltan a través de ellas (data/projectileRules.ts). Los proyectiles con
   * cuerpo ya chocan por la física; lo que vuela y cae (lob, rain, quake, eruption, mine, vortex) no las mira.
   */
  blockers(): readonly Box[];
  /** Avisa durante `ms` de una zona donde un ataque enemigo va a dar (modo automático del móvil). */
  danger?(ms: number, f: () => Hazard[]): void;
}

/** Zona redonda en el suelo de un ataque enemigo. */
const warnSpot = (h: AttackHost, side: Side, ms: number, x: number, y: number, r: number) => {
  if (side === 'foe') h.danger?.(ms, () => [{ kind: 'circle', x, y, r }]);
};

const now = (h: AttackHost) => h.scene.time.now;
/** Zona del suelo de radio r: la de los enemigos se marca con pixMarker (elipse); la tuya estalla en círculo (pixBlast). */
const zoneOf = (side: Side, x: number, y: number, r: number): Shape => (side === 'foe' ? markerHit(x, y, r) : circle(x, y, r));
const later = (h: AttackHost, ms: number, fn: () => void) => h.scene.time.delayedCall(ms, () => h.alive() && fn());

/** El objetivo más cercano a (x, y): un enemigo (lado jugador) o el jugador (lado enemigo). */
export function nearestTarget(h: AttackHost, side: Side, x: number, y: number, exclude?: Set<object>, range = Infinity): Sprite | undefined {
  if (side === 'foe') return h.player();
  let best: Sprite | undefined;
  let bd = range;
  for (const e of h.enemies()) {
    if (!e.active || exclude?.has(e)) continue;
    const d = Phaser.Math.Distance.Between(x, y, e.x, e.y);
    if (d < bd) {
      bd = d;
      best = e;
    }
  }
  return best;
}

/** Distancia de un punto a un segmento. */
function distToSegment(px: number, py: number, x1: number, y1: number, x2: number, y2: number) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const l2 = dx * dx + dy * dy || 1;
  const t = Phaser.Math.Clamp(((px - x1) * dx + (py - y1) * dy) / l2, 0, 1);
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

/** Datos de movimiento de un proyectil (los lee updateShots). */
export function setMotion(s: Sprite, side: Side, angle: number, speed: number, motion: Motion | undefined, anim: Anim | undefined, owner: Sprite, t: number) {
  // Arte: escala del dibujo grande (el cuerpo de colisión no cambia), estela pegada y chispas al chocar
  fitProjectile(s);
  dressProjectile(s);
  s.setData('mv', motion).setData('anim', anim).setData('born', t).setData('ang', angle).setData('spd', speed);
  s.setData('side', side).setData('owner', owner).setData('baseScale', s.scaleX);
}

/**
 * Arte de cada proyectil (una vez): al desaparecer, el golpe de su tipo si ha dado a algo o unos trocitos si se apaga.
 * La estela la pinta `paintTrails` para todos a la vez.
 */
function dressProjectile(s: Sprite) {
  if (s.getData('dressed') || !s.texture.key.startsWith('proj-')) return;
  s.setData('dressed', true).setData('x0', s.x).setData('y0', s.y);
  const sc = s.scene;
  const { type } = projOf(s.texture.key);
  s.once(Phaser.GameObjects.Events.DESTROY, (_o: unknown, fromScene?: boolean) => {
    if (fromScene || !sc.sys.isActive()) return;
    const hit = (s.getData('hit') as Set<object> | undefined)?.size;
    const k = s.scaleX / PROJ_FIT / 2.2;
    if (hit) typeImpact(sc, s.x, s.y, type, 0.85 * k, lowFx() ? 3 : 6);
    else if (!lowFx() && s.visible) typeImpact(sc, s.x, s.y, type, 0.5 * k, 2);
  });
}

/** Los chorros y rayos salen de delante de quien los lanza, no de su barriga (solo el dibujo). */
const MOUTH = 24;

/** Proyectil que hace daño pero no se ve: lo que se ve es el chorro, la ola o el remolino del que forma parte. */
const veil = (s: Sprite) => s.setVisible(false).setData('veiled', true);

/** Triataque: uno de fuego, otro de hielo y otro de rayo. */
const TRIAD = ['fire', 'ice', 'electric'] as const;

/** Tipos cuyo muro es un solo dibujo (ola, llamas, ventisca); los de roca van con sus rocas a la vista. */
const ONE_PIECE = new Set(['water', 'fire', 'ice', 'flying', 'fairy', 'dragon', 'poison']);

const trailG = new WeakMap<Phaser.Physics.Arcade.Group, Phaser.GameObjects.Graphics>();
/** Más proyectiles que estos a la vez y las estelas sobran: solo ensucian y cuestan. */
const MAX_TRAILS = 46;
/** Estelas de todos los proyectiles de un grupo, en un solo dibujo que se rehace cada fotograma. */
function paintTrails(group: Phaser.Physics.Arcade.Group, time: number) {
  let g = trailG.get(group);
  if (lowFx()) return void g?.clear();
  if (!g?.active) {
    g = stageGraphics(group.scene, 3.85);
    trailG.set(group, g);
  }
  g.clear();
  const list = (group.getChildren() as Sprite[]).filter((s) => s.active && s.visible && s.getData('dressed') && !s.getData('orbit') && !s.getData('tailed'));
  if (list.length > MAX_TRAILS) return;
  for (const s of list) {
    const { type, look } = projOf(s.texture.key);
    // Latigazo: la estela es la propia liana
    const vine = type === 'grass' && (s.getData('mv') as Motion | undefined)?.m === 'wave';
    const way = (s.getData('way') as [number, number][] | undefined) ?? [];
    if (!way.length) s.setData('way', way);
    const last = (s.getData('wayAt') as number | undefined) ?? 0;
    if (time - last > 24) {
      s.setData('wayAt', time);
      way.unshift([s.x, s.y]);
      if (way.length > (vine ? 14 : 7)) way.pop();
    }
    const pts: [number, number][] = [[s.x, s.y], ...way.slice(1)];
    if (vine) drawVine(g, pts, projRadius(s), typeColor(type));
    else drawWake(g, pts, projRadius(s), typeColor(type), time, look);
  }
}

/**
 * Lanza un ataque. `dir` es la dirección (normalizada); `dmg`, el daño de cada golpe. Los enemigos lo usan con
 * velocidades más bajas (`slow`) para que se pueda esquivar. `look`: motivo del ataque, para la forma de lo que lanza.
 */
export function castPattern(h: AttackHost, side: Side, src: Sprite, dir: Phaser.Math.Vector2, p: Pattern, dmg: number, type: string, slow = 1, look?: Look) {
  const sc = h.scene;
  const color = typeColor(type);
  const ang = Math.atan2(dir.y, dir.x);
  const target = () => nearestTarget(h, side, src.x, src.y);
  const fire = (a: number, o: Partial<ShootOpts> & { speed: number; size: number }) => {
    const s = h.shoot(side, src.x, src.y, a, { type, dmg, life: 1100, look, ...o, speed: o.speed * slow });
    setMotion(s, side, a, o.speed * slow, o.motion, o.anim, src, now(h));
    return s;
  };

  switch (p.k) {
    case 'shot': {
      const one = () => {
        if (!src.active) return;
        const a0 = p.burst ? Math.atan2((side === 'player' ? h.aim() : dir).y, (side === 'player' ? h.aim() : dir).x) : ang;
        const n = p.burst ? 1 : p.n;
        // Fogonazo pixel en la boca (arte)
        if (!lowFx()) pixMuzzle(sc, src.x, src.y, a0, color, Math.min(1.4, p.size));
        for (let k = 0; k < n; k++) {
          const a = a0 + (n > 1 ? (k / (n - 1) - 0.5) * p.spread : 0);
          const s = fire(a, { speed: p.speed, size: p.size, motion: p.motion, anim: p.anim, life: p.life ?? 1100, pierce: p.pierce, explode: p.explode });
          if (look === 'triada') s.setTexture(bakeProjectile(sc, TRIAD[k % 3])).setRotation(projRotation(TRIAD[k % 3], a));
        }
      };
      if (p.burst) for (let b = 0; b < p.burst; b++) later(h, b * (p.gap ?? 80), one);
      else one();
      break;
    }

    case 'stream': {
      // Chorro: partículas cortas con algo de dispersión mientras dura; sigue tu puntería
      // Arte: el chorro entero de su tipo, que sigue la puntería; las partículas (invisibles) hacen el daño
      {
        const jg = stageGraphics(sc, 3.9);
        const jt0 = now(h);
        const len = Phaser.Math.Clamp(p.speed * slow * (p.life / 1000), 120, 300);
        const w1 = Phaser.Math.Clamp(Math.tan(p.spread / 2) * len * 2.2, PX * 7, PX * 13);
        const je = sc.time.addEvent({
          delay: 24,
          loop: true,
          callback: () => {
            const el = now(h) - jt0;
            if (!src.active || !h.alive() || el > p.ms + 120) {
              je.remove();
              jg.destroy();
              return;
            }
            const d = side === 'player' ? h.aim() : new Phaser.Math.Vector2(h.player().x - src.x, h.player().y - src.y).normalize();
            const grow = Math.min(1, el / 120) * (el > p.ms ? 1 - (el - p.ms) / 120 : 1);
            jg.clear();
            drawJetFx(jg, src.x + d.x * MOUTH, src.y + d.y * MOUTH, Math.atan2(d.y, d.x), (len - MOUTH) * grow, len - MOUTH, PX * 3, w1, color, el, el > p.ms ? grow : 1, el < p.ms ? grow : 1);
          },
        });
      }
      const ev = sc.time.addEvent({
        delay: p.every,
        repeat: Math.max(0, Math.floor(p.ms / p.every) - 1),
        callback: () => {
          if (!src.active || !h.alive()) return ev.remove();
          const d = side === 'player' ? h.aim() : new Phaser.Math.Vector2(h.player().x - src.x, h.player().y - src.y).normalize();
          const a = Math.atan2(d.y, d.x) + (Math.random() - 0.5) * p.spread;
          const s = fire(a, { speed: p.speed * (0.85 + Math.random() * 0.3), size: p.size * (0.8 + Math.random() * 0.4), life: p.life, pierce: 2 });
          veil(s);
        },
      });
      break;
    }

    case 'beam': {
      // Rayo: aviso fino (enemigos) y luego un haz con núcleo blanco que golpea cada poco
      const g = stageGraphics(sc, 6);
      const warn = side === 'foe' ? 600 : 90;
      const t0 = now(h) + warn;
      const hits = new Map<object, number>();
      if (side === 'foe') h.danger?.(warn + p.ms, () => {
        if (!src.active) return [];
        // Por dónde va el rayo y, si barre, por dónde irá enseguida
        const a = Math.atan2(dir.y, dir.x);
        const at = (t: number) => a + (p.sweep ? (Math.min(1, Math.max(0, t - t0) / p.ms) - 0.5) * p.sweep : 0);
        return (p.sweep ? [0, 150, 300] : [0]).map((d) => rayHazard(src.x, src.y, at(now(h) + d), p.length, p.width + 8));
      });
      const draw = () => {
        const t = now(h);
        const d = side === 'player' ? h.aim() : dir;
        let a = Math.atan2(d.y, d.x);
        // El barrido empieza en −sweep/2: el aviso ya se dibuja ahí (antes avisaba en el centro y salía girado)
        if (p.sweep) a += ((Math.max(0, t - t0) / p.ms) - 0.5) * p.sweep;
        // El haz se corta en el borde de la arena: ni se dibuja ni golpea fuera del mapa
        // …y en la primera estructura (roca, pared, muro interior): los rayos no atraviesan nada
        const len = clipSegmentToRects(src.x, src.y, a, clipBeamToBounds(src.x, src.y, a, p.length, h.room()), h.blockers());
        const x2 = src.x + Math.cos(a) * len;
        const y2 = src.y + Math.sin(a) * len;
        g.clear();
        if (t < t0) {
          const R = rampFor(color);
          g.lineStyle(6, R[1], 1).lineBetween(src.x, src.y, x2, y2).lineStyle(3, R[4], 1).lineBetween(src.x, src.y, x2, y2);
          // Barrido: también se marca hasta dónde llegará
          if (p.sweep) {
            const ae = a + p.sweep;
            const le = clipSegmentToRects(src.x, src.y, ae, clipBeamToBounds(src.x, src.y, ae, p.length, h.room()), h.blockers());
            g.lineStyle(4, R[3], 0.35).lineBetween(src.x, src.y, src.x + Math.cos(ae) * le, src.y + Math.sin(ae) * le);
          }
          return { x2, y2, a, len, on: false };
        }
        if (len > MOUTH + 8) drawPixBeam(g, src.x + Math.cos(a) * MOUTH, src.y + Math.sin(a) * MOUTH, x2, y2, Math.max(PX * 3, p.width), color, t);
        return { x2, y2, a, len, on: true };
      };
      const ev = sc.time.addEvent({
        delay: 30,
        loop: true,
        callback: () => {
          if (!src.active || !h.alive() || now(h) > t0 + p.ms) {
            ev.remove();
            g.destroy();
            return;
          }
          const { x2, y2, a, len, on } = draw();
          if (!on) return;
          // Lo que daña es el núcleo del rayo dibujado (attackHitboxes.patternBeamHit)
          const beam = patternBeamHit(src.x, src.y, a, len, p.width);
          if (Math.random() < 0.5) typeTrail(sc, Phaser.Math.Linear(src.x, x2, Math.random()), Phaser.Math.Linear(src.y, y2, Math.random()), type, 1.2, 7);
          // Cada objetivo recibe un golpe cada 120 ms mientras está dentro
          if (side === 'foe') {
            const pl = h.player();
            if ((hits.get(pl) ?? 0) <= now(h) && h.playerTouches(beam)) {
              hits.set(pl, now(h) + 120);
              h.hitShape('foe', beam, dmg, type, src);
            }
            return;
          }
          for (const e of h.enemies()) {
            if (!e.active) continue;
            const r = ((e.getData('size') as number) ?? 60) * 0.4;
            if (distToSegment(e.x, e.y, src.x, src.y, x2, y2) > (beam.k === 'capsule' ? beam.r : 0) + r) continue;
            if ((hits.get(e) ?? 0) > now(h)) continue;
            hits.set(e, now(h) + 120);
            h.hitOne(e, dmg, type);
          }
        },
      });
      break;
    }

    case 'nova': {
      const rings = p.rings ?? 1;
      for (let r = 0; r < rings; r++) {
        later(h, r * 170, () => {
          if (!src.active) return;
          const off = r * (Math.PI / p.n) + (side === 'foe' ? Math.random() : 0);
          pixRing(sc, src.x, src.y + 10, 70 + r * 20, color, 300, 6);
          // Arte: destello en el centro, rayos que salen entre los proyectiles y un segundo anillo más ancho
          if (!lowFx()) {
            pixFlash(sc, src.x, src.y, 46 + r * 8, color, 220, 8);
            pixSpokes(sc, src.x, src.y, 18, 110 + r * 20, p.n, color, 320, 7.5, off + Math.PI / p.n);
            if (r === 0) pixRing(sc, src.x, src.y + 10, 130, color, 420, 5.5, 0.62);
            sc.cameras.main.shake(70, 0.0025);
          }
          for (let k = 0; k < p.n; k++) fire(off + (k / p.n) * Math.PI * 2, { speed: p.speed, size: p.size, motion: p.motion, anim: p.anim, life: 900 });
        });
      }
      break;
    }

    case 'quake': {
      // Onda en el suelo: un anillo que se abre; golpea una vez a cada uno cuando le pasa por debajo
      const cx = src.x;
      const cy = src.y + 20;
      const once = new Set<object>();
      const g = stageGraphics(sc, 1.5);
      const warn = side === 'foe' ? 500 : 0;
      if (warn) {
        const w = pixMarker(sc, cx, cy, p.radius, color);
        warnSpot(h, side, warn + p.ms, cx, cy, p.radius);
        sc.tweens.add({ targets: w, alpha: 0.3, yoyo: true, repeat: 2, duration: warn / 6, onComplete: () => w.destroy() });
      }
      // Arte (enemigos): el suelo se carga antes de romper: anillo que se cierra hacia el centro
      if (warn && !lowFx()) pixRing(sc, cx, cy, p.radius, darkOf(color), warn, 1.55, 0.65);
      later(h, warn, () => {
        sc.cameras.main.shake(p.ms * 0.6, 0.008);
        dustBurst(sc, cx, cy, 1.6, 12);
        if (!lowFx()) {
          // Pisotón: destello en el centro y un pincho grande que sale y se hunde
          pixFlash(sc, cx, cy, 54, color, 240, 2);
          pixSpikes(sc, cx, cy + 4, color, 42, 520, 2.1);
        }
        const fancyQ = !lowFx();
        const spikeA = Array.from({ length: 10 }, (_, i) => (i / 10) * Math.PI * 2 + Math.random() * 0.3);
        pixCracks(sc, cx, cy, p.radius * 0.8, color, p.ms + 300);
        pixDebris(sc, cx, cy, color, 12, 1.1);
        // Las muy grandes de tipo Normal son eso, una explosión: varias bolas de fuego seguidas
        if (type === 'normal' && fancyQ) for (let i = 0; i < 7; i++) {
          const b = (i / 6) * Math.PI * 2;
          const d = i === 6 ? 0 : p.radius * 0.42;
          later(h, i === 6 ? 0 : 60 + i * 35, () => pixBlast(sc, cx + Math.cos(b) * d, cy + Math.sin(b) * d * 0.65, p.radius * (i === 6 ? 0.42 : 0.28), 0xff6a20));
        }
        const t0 = now(h);
        const ev = sc.time.addEvent({
          delay: 30,
          loop: true,
          callback: () => {
            const k = Math.min(1, (now(h) - t0) / p.ms);
            const r = p.radius * Phaser.Math.Easing.Cubic.Out(k);
            g.clear();
            drawQuakeWave(g, cx, cy, r, k, color, spikeA, fancyQ);
            if (Math.random() < 0.6) {
              const a = Math.random() * Math.PI * 2;
              typeImpact(sc, cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.65, type, 0.6, 3);
            }
            // La onda se dibuja achatada (r × 0,65 r): golpea en esa elipse, no en un círculo
            h.hitShape(side, markerHit(cx, cy, r), dmg, type, src, once);
            if (k >= 1 || !h.alive()) {
              ev.remove();
              g.destroy();
            }
          },
        });
      });
      break;
    }

    case 'rain': {
      // Cae del cielo: marcas en el suelo y, al acabar el aviso, el golpe
      const t = target();
      const base = t ? { x: t.x, y: t.y } : { x: src.x + dir.x * 220, y: src.y + dir.y * 220 };
      const rm = h.room();
      for (let i = 0; i < p.n; i++) {
        later(h, i * p.spacing, () => {
          const first = i === 0;
          const x = Phaser.Math.Clamp(base.x + (first ? 0 : Phaser.Math.Between(-p.area / 2, p.area / 2)), rm.x0 + 30, rm.x1 - 30);
          const y = Phaser.Math.Clamp(base.y + (first ? 0 : Phaser.Math.Between(-p.area / 2, p.area / 2)), rm.y0 + 30, rm.y1 - 30);
          const mark = pixMarker(sc, x, y, p.radius, color);
          warnSpot(h, side, p.delay + 60, x, y, p.radius);
          sc.tweens.add({ targets: mark, scale: { from: 1.3, to: 1 }, duration: p.delay });
          // Eléctrico: se forma una nube y, al acabar el aviso, cae un rayo de verdad (no un objeto)
          if (type === 'electric') {
            stormCloud(sc, x, y - 190, p.delay);
            later(h, p.delay, () => {
              sc.tweens.killTweensOf(mark);
              mark.destroy();
              skyBolt(sc, x, y, p.radius);
              h.hitShape(side, zoneOf(side, x, y, p.radius), dmg, type, src);
            });
            return;
          }
          // Lo que cae: el dibujo del tipo, grande, desde arriba
          const fall = onStage(sc.add.image(x, y - 420, bakeProjectile(sc, type, look)).setScale(p.radius / 17).setDepth(12).setRotation(projRotation(type, Math.PI / 2, look)));
          // Arte: su cola detrás y su sombra, que crece en el suelo
          const streak = lowFx() ? undefined : stageGraphics(sc, 11.9);
          const shade = onStage(sc.add.ellipse(x, y, p.radius * 1.1, p.radius * 0.5, 0x101020, 0.45).setDepth(1.55).setScale(0.2));
          sc.tweens.add({
            targets: fall, y, duration: p.delay, ease: 'Quad.easeIn',
            onUpdate: (tw) => {
              flap(fall, tw.progress * p.delay);
              shade.setScale(0.2 + tw.progress * 0.8);
              if (!streak) return;
              streak.clear();
              drawFallTrail(streak, x, fall.y - 6, 70 + tw.progress * 130, color, now(h));
            },
            onComplete: () => {
              fall.destroy();
              shade.destroy();
              streak?.destroy();
              sc.tweens.killTweensOf(mark);
              mark.destroy();
              if (!h.alive()) return;
              pixBlast(sc, x, y, p.radius, color);
              sc.cameras.main.shake(90, 0.004);
              h.hitShape(side, zoneOf(side, x, y, p.radius), dmg, type, src);
            },
          });
        });
      }
      break;
    }

    case 'lob': {
      // Bomba en parábola con su sombra; estalla al caer
      const t = target();
      for (let i = 0; i < p.n; i++) {
        const a = ang + (p.n > 1 ? (i / (p.n - 1) - 0.5) * p.spread : 0);
        const tx = p.dist === 0 && t ? t.x : src.x + Math.cos(a) * (p.dist || 260);
        const ty = p.dist === 0 && t ? t.y : src.y + Math.sin(a) * (p.dist || 260);
        const x0 = src.x;
        const y0 = src.y;
        const ms = (side === 'foe' ? 900 : 620) / slow;
        const shadow = onStage(sc.add.ellipse(x0, y0 + 20, 38, 15, 0x101020, 0.45).setDepth(1.5));
        const mark = side === 'foe' ? pixMarker(sc, tx, ty, p.radius, color) : !lowFx() ? pixMarker(sc, tx, ty, p.radius * 0.6, color).setAlpha(0.55) : undefined;
        warnSpot(h, side, ms + 60, tx, ty, p.radius);
        const ball = onStage(sc.add.image(x0, y0, bakeProjectile(sc, type, look)).setScale(2.9).setDepth(12));
        // Arte: la cola que deja por el aire
        const glow = lowFx() ? undefined : stageGraphics(sc, 11.9);
        const tail: [number, number][] = [];
        const k = { v: 0 };
        sc.tweens.add({
          targets: k, v: 1, duration: ms, ease: 'Linear',
          onUpdate: () => {
            const x = Phaser.Math.Linear(x0, tx, k.v);
            const y = Phaser.Math.Linear(y0, ty, k.v);
            ball.setPosition(x, y - Math.sin(k.v * Math.PI) * 140).setAngle(k.v * 540);
            flap(ball, k.v * ms);
            shadow.setPosition(x, y + 16).setScale(0.6 + 0.4 * Math.abs(k.v - 0.5) * 2);
            if (glow) {
              tail.unshift([ball.x, ball.y]);
              if (tail.length > 12) tail.pop();
              glow.clear();
              drawTrail(glow, tail, 17, color, k.v * ms);
            }
          },
          onComplete: () => {
            ball.destroy();
            shadow.destroy();
            mark?.destroy();
            glow?.destroy();
            if (!h.alive()) return;
            dustBurst(sc, tx, ty, 1.1, 8);
            pixBlast(sc, tx, ty, p.radius, color);
            h.hitShape(side, zoneOf(side, tx, ty, p.radius), dmg, type, src);
          },
        });
      }
      break;
    }

    case 'orbit': {
      // Giran a tu alrededor golpeando lo que tocan (cada uno puede volver a golpear al mismo cada 400 ms)
      const t0 = now(h);
      const orbs: { s: Sprite; phase: number }[] = [];
      for (let i = 0; i < p.n; i++) {
        const s = h.shoot(side, src.x, src.y, 0, { type, dmg, life: p.ms, speed: 0, size: p.size, pierce: 999, look });
        s.setData('orbit', { src, r: p.radius, phase: (i / p.n) * Math.PI * 2, t0 }).setData('rehit', 400);
        setMotion(s, side, 0, 0, undefined, 'spin', src, t0);
        orbs.push({ s, phase: (i / p.n) * Math.PI * 2 });
      }
      // Arte: anillo de órbita que gira, halo detrás de cada uno y estela en arco (mismo cálculo que updateShots)
      if (!lowFx()) {
        const og = stageGraphics(sc, 3.9);
        const oe = sc.time.addEvent({
          delay: 24,
          loop: true,
          callback: () => {
            const live = orbs.filter((o) => o.s.active);
            if (!src.active || !h.alive() || !live.length) {
              oe.remove();
              og.destroy();
              return;
            }
            const tt = now(h);
            const turn = ((tt - t0) / 1000) * 5;
            og.clear();
            drawOrbit(og, src.x, src.y, p.radius, live.map((o) => o.phase), turn, 12 + p.size * 8, color, tt - t0);
          },
        });
      }
      break;
    }

    case 'wall': {
      // Ola: fila perpendicular a la dirección que avanza junta
      const px = -dir.y;
      const py = dir.x;
      const row: Sprite[] = [];
      for (let i = 0; i < p.n; i++) {
        const off = (i - (p.n - 1) / 2) * p.gap;
        const s = h.shoot(side, src.x + px * off + dir.x * 24, src.y + py * off + dir.y * 24, ang, { type, dmg, life: p.life, speed: p.speed * slow, size: p.size, pierce: 2, look });
        setMotion(s, side, ang, p.speed * slow, undefined, type === 'rock' || type === 'ground' ? 'spin' : 'wobble', src, now(h));
        if (ONE_PIECE.has(type)) veil(s);
        row.push(s);
      }
      // Arte: el muro de su tipo (ola con espuma, llamas, ventisca…) que une la fila
      {
        const wg = stageGraphics(sc, 3.9);
        const wt0 = now(h);
        let last: { x: number; y: number }[] = [];
        waveLaunchFx(sc, src.x + dir.x * 24, src.y + dir.y * 24, { x: px, y: py }, (p.n - 1) * p.gap, color);
        const we = sc.time.addEvent({
          delay: 24,
          loop: true,
          callback: () => {
            if (!h.alive() || !row.some((r) => r.active)) {
              we.remove();
              wg.destroy();
              if (h.alive()) waveBreakFx(sc, last, color);
              return;
            }
            const tt = now(h) - wt0;
            const al = Math.min(1, Math.max(0.15, 1 - (tt - p.life * 0.7) / (p.life * 0.3)));
            last = row.filter((r) => r.active).map((r) => ({ x: r.x, y: r.y }));
            wg.clear();
            drawWaveFx(wg, row, dir, { x: px, y: py }, tt, color, al);
          },
        });
      }
      break;
    }

    case 'chain': {
      // Descarga que salta de un enemigo a otro con un rayo quebrado
      const hit = new Set<object>();
      let from = { x: src.x, y: src.y };
      const jump = (k: number) => {
        if (k >= p.jumps || !h.alive()) return;
        const e = nearestTarget(h, side, from.x, from.y, hit, k === 0 ? p.range * 1.5 : p.range);
        // La descarga no salta a través de paredes ni rocas
        if (!e || segmentBlocked(from.x, from.y, e.x, e.y, h.blockers())) return;
        hit.add(e);
        pixBolt(sc, from.x, from.y, e.x, e.y, color);
        hitSpark(sc, e.x, e.y, color, 6, 1);
        if (side === 'player') h.hitOne(e, dmg, type);
        // El rayo llega a tu sprite: golpe seguro (24 px cubren del centro del dibujo a los pies)
        else h.hitShape('foe', circle(e.x, e.y, 24), dmg, type, src);
        from = { x: e.x, y: e.y };
        later(h, 90, () => jump(k + 1));
      };
      jump(0);
      break;
    }

    case 'eruption': {
      // Columnas que brotan del suelo una tras otra en línea
      const warn = side === 'foe' ? 450 : 0;
      const fancyE = !lowFx();
      // Arte: una fisura incandescente recorre el suelo por delante de las columnas (un solo Graphics)
      if (fancyE) {
        const fx0 = src.x;
        const fy0 = src.y + 10;
        const total = warn + p.steps * p.every + 700;
        const reach = p.gap * (p.steps + 0.4);
        const jit = Array.from({ length: 64 }, () => (Math.random() - 0.5) * PX * 1.6);
        animate(sc, 1.6, total, (g, _k, tt) => {
          const head = Math.min(1, tt / Math.max(1, warn + (p.steps - 1) * p.every + 1)) * reach;
          const fade = tt > total - 400 ? (total - tt) / 400 : 1;
          drawFissure(g, fx0, fy0, dir, head, jit, color, fade, tt);
        }, 40);
      }
      for (let i = 0; i < p.steps; i++) {
        const x = src.x + dir.x * p.gap * (i + 1);
        const y = src.y + dir.y * p.gap * (i + 1) + 10;
        if (warn) {
          const m = pixMarker(sc, x, y, p.radius, color);
          later(h, warn + i * p.every, () => m.destroy());
          warnSpot(h, side, warn + i * p.every + 60, x, y, p.radius);
        }
        later(h, warn + i * p.every, () => {
          // Géiser de lava, columna de agua o pincho de roca, según el tipo
          pixGeyser(sc, x, y, color, 100 + p.radius * 0.6, Math.max(30, p.radius * 0.8));
          dustBurst(sc, x, y, 0.9, 6);
          if (fancyE) {
            // Base del géiser: destello, onda de choque, trozos que saltan y temblor corto
            pixFlash(sc, x, y, p.radius * 0.9, color, 200, 8.5);
            pixRing(sc, x, y + 4, p.radius * 1.2, color, 320, 1.7, 0.5);
            pixDebris(sc, x, y - 10, color, 6, 0.8, 10);
            sc.cameras.main.shake(70, 0.003);
          }
          h.hitShape(side, zoneOf(side, x, y, p.radius), dmg, type, src);
        });
      }
      break;
    }

    case 'mine': {
      // Trampas en el suelo delante de ti: laten y estallan cuando alguien las pisa
      for (let i = 0; i < p.n; i++) {
        const d = 90 + i * 55;
        const a = ang + (Math.random() - 0.5) * 0.9;
        const rm = h.room();
        const x = Phaser.Math.Clamp(src.x + Math.cos(a) * d, rm.x0 + 20, rm.x1 - 20);
        const y = Phaser.Math.Clamp(src.y + Math.sin(a) * d, rm.y0 + 20, rm.y1 - 20);
        // Runa de trampa pixel art que late (supervisor)
        const m = trapFx(sc, x, y, p.radius, color, p.life);
        const t0 = now(h);
        const ev = sc.time.addEvent({
          delay: 90,
          loop: true,
          callback: () => {
            const gone = !h.alive() || now(h) - t0 > p.life;
            // La de un enemigo se arma al pisar su runa (antes nearestTarget devolvía siempre al jugador y estallaba ya)
            const near = !gone && (side === 'foe' ? h.playerTouches(trapTrigger(x, y, p.radius)) : nearestTarget(h, side, x, y, undefined, p.radius * 0.7));
            if (!gone && !near) return;
            ev.remove();
            m.destroy();
            if (gone) return;
            mineBlastFx(sc, x, y, p.radius, color);
            h.hitShape(side, side === 'foe' ? trapHit(x, y, p.radius) : circle(x, y, p.radius), dmg, type, src);
          },
        });
      }
      break;
    }

    case 'dash': {
      // Embestida (solo el jugador): sales disparado y golpeas a todo lo que tocas, con estela
      if (side !== 'player') break;
      const once = new Set<object>();
      const speed = (p.dist / p.ms) * 1000;
      h.dash(dir, speed, p.ms);
      // Arte: onda de arranque detrás, frente de choque en forma de arco delante y golpe de polvo al frenar
      const fancy = !lowFx();
      const bow = fancy ? stageGraphics(sc, src.depth + 0.1) : undefined;
      if (fancy) {
        pixRing(sc, src.x, src.y + 10, 46, color, 260, 3, 0.55);
        pixMuzzle(sc, src.x, src.y, Math.atan2(-dir.y, -dir.x), color, 1.2, 5);
        later(h, p.ms, () => {
          bow?.destroy();
          if (!src.active) return;
          dustBurst(sc, src.x, src.y + 14, 1.2, 8);
          pixRing(sc, src.x, src.y + 14, p.radius * 1.2, color, 300, 3, 0.55);
        });
      }
      const ev = sc.time.addEvent({
        delay: 30,
        repeat: Math.ceil(p.ms / 30),
        callback: () => {
          if (!src.active || !h.alive()) {
            bow?.destroy();
            return ev.remove();
          }
          if (bow?.active) {
            bow.clear();
            drawBow(bow, src.x, src.y, Math.atan2(dir.y, dir.x), p.radius * 0.8, color, now(h));
          }
          const ghost = sc.add.image(src.x, src.y, src.texture.key, src.frame.name).setScale(src.scaleX, src.scaleY).setFlipX(src.flipX)
            .setTintFill(rampFor(color)[3]).setAlpha(0.55).setDepth(src.depth - 0.1);
          sc.tweens.add({ targets: ghost, alpha: 0, duration: 220, onComplete: () => ghost.destroy() });
          typeTrail(sc, src.x, src.y, type, 1.3, 6);
          if (Math.random() < 0.5) pixSpeedLines(sc, src.x, src.y, dir.x, dir.y, color);
          h.area(side, src.x, src.y, p.radius, dmg, type, src, once);
        },
      });
      break;
    }

    case 'vortex': {
      // Remolino que avanza y se queda girando: atrapa y golpea a quien esté dentro
      const x0 = src.x;
      const y0 = src.y;
      // El remolino se queda dentro de la sala (si no, arrastraba a los enemigos al otro lado de la pared)
      const rmV = h.room();
      const tx = Phaser.Math.Clamp(x0 + dir.x * p.dist, rmV.x0 + 50, rmV.x1 - 50);
      const ty = Phaser.Math.Clamp(y0 + dir.y * p.dist, rmV.y0 + 50, rmV.y1 - 50);
      const c = onStage(sc.add.container(x0, y0).setDepth(7));
      const g = sc.add.graphics();
      c.add(g);
      const draw = () => {
        g.clear();
        drawTornado(g, p.radius, color, now(h));
      };
      draw();
      const spin = sc.time.addEvent({ delay: 30, loop: true, callback: () => (c.active ? draw() : spin.remove()) });
      if (side === 'foe') h.danger?.(p.ms, () => (c.active ? [{ kind: 'circle', x: c.x, y: c.y, r: p.radius }] : []));
      sc.tweens.add({ targets: c, x: tx, y: ty, duration: 550 / slow, ease: 'Cubic.easeOut' });
      c.setScale(0.3);
      sc.tweens.add({ targets: c, scale: 1, duration: 300 });
      const t0 = now(h);
      const ev = sc.time.addEvent({
        delay: 240,
        loop: true,
        callback: () => {
          if (!h.alive() || now(h) - t0 > p.ms) {
            ev.remove();
            sc.tweens.add({ targets: c, scale: 0, alpha: 0, duration: 200, onComplete: () => c.destroy() });
            return;
          }
          typeTrail(sc, c.x + Phaser.Math.Between(-30, 30), c.y + Phaser.Math.Between(-20, 20), type, 1.3, 8);
          // Enemigo: daña la sombra del remolino en el suelo; el tuyo, como siempre (y además arrastra)
          if (side === 'foe') h.hitShape('foe', vortexHit(c.x, c.y, p.radius), dmg, type, src);
          else h.area(side, c.x, c.y, p.radius, dmg, type, src);
          // Arrastra hacia el centro (no a los jefes ni al jugador)
          if (side === 'player') {
            for (const e of h.enemies()) {
              const ai = e.getData('ai') as { boss?: boolean; knockUntil: number } | undefined;
              if (!e.active || ai?.boss || Phaser.Math.Distance.Between(e.x, e.y, c.x, c.y) > p.radius * 1.4) continue;
              e.setVelocity((c.x - e.x) * 2.2, (c.y - e.y) * 2.2);
              if (ai) ai.knockUntil = now(h) + 200;
              // Nunca fuera de la sala
              const rm = h.room();
              const cx = Phaser.Math.Clamp(e.x, rm.x0 + 20, rm.x1 - 20);
              const cy = Phaser.Math.Clamp(e.y, rm.y0 + 20, rm.y1 - 20);
              if (cx !== e.x || cy !== e.y) (e.body as Body).reset(cx, cy);
            }
          }
        },
      });
      break;
    }
  }
}


/**
 * Mueve y anima los proyectiles de un grupo cada fotograma: ondas, zigzag, aceleración, persecución, bumerán,
 * espiral, órbitas, y latido/parpadeo/bamboleo.
 */
export function updateShots(h: AttackHost, group: Phaser.Physics.Arcade.Group, time: number, dt: number) {
  for (const c of group.getChildren()) {
    const s = c as Sprite;
    const body = s.body as Body | null;
    if (!s.active || !body) continue;
    const born = (s.getData('born') as number | undefined) ?? time;
    const t = time - born;
    const side = (s.getData('side') as Side | undefined) ?? 'player';

    const orbit = s.getData('orbit') as { src: Sprite; r: number; phase: number; t0: number } | undefined;
    if (orbit) {
      if (!orbit.src.active) {
        s.destroy();
        continue;
      }
      const a = orbit.phase + ((time - orbit.t0) / 1000) * 5;
      body.reset(orbit.src.x + Math.cos(a) * orbit.r, orbit.src.y + Math.sin(a) * orbit.r * 0.8);
      const re = s.getData('rehit') as number | undefined;
      if (re && time >= ((s.getData('rehitAt') as number | undefined) ?? 0)) {
        (s.getData('hit') as Set<Sprite> | undefined)?.clear();
        s.setData('rehitAt', time + re);
      }
    }

    const mv = s.getData('mv') as Motion | undefined;
    const spd = (s.getData('spd') as number | undefined) ?? 0;
    let ang = (s.getData('ang') as number | undefined) ?? 0;
    if (mv && spd > 0) {
      let a = ang;
      let speed = spd;
      let extra = new Phaser.Math.Vector2(0, 0);
      switch (mv.m) {
        case 'wave': {
          const w = 2 * Math.PI * mv.freq;
          const lateral = mv.amp * w * Math.cos(w * (t / 1000));
          extra = new Phaser.Math.Vector2(-Math.sin(ang), Math.cos(ang)).scale(lateral);
          break;
        }
        case 'zigzag':
          a = ang + (Math.floor(t / mv.every) % 2 ? 1 : -1) * (mv.angle / 2);
          break;
        case 'accel':
          speed = spd * Phaser.Math.Linear(1, mv.to, Math.min(1, t / mv.ms));
          break;
        case 'homing': {
          if (t >= (mv.delay ?? 0)) {
            const tg = nearestTarget(h, side, s.x, s.y, undefined, side === 'player' ? 520 : Infinity);
            if (tg) {
              const want = Math.atan2(tg.y - s.y, tg.x - s.x);
              const diff = Phaser.Math.Angle.Wrap(want - ang);
              const step = mv.turn * (dt / 1000);
              ang += Phaser.Math.Clamp(diff, -step, step);
              s.setData('ang', ang);
            }
          }
          a = ang;
          break;
        }
        case 'boomerang': {
          if (t > mv.outMs) {
            const o = s.getData('owner') as Sprite | undefined;
            if (!o?.active) {
              s.destroy();
              continue;
            }
            a = Math.atan2(o.y - s.y, o.x - s.x);
            speed = spd * 1.15;
            if (Phaser.Math.Distance.Between(o.x, o.y, s.x, s.y) < 30) {
              s.destroy();
              continue;
            }
            if (!s.getData('back')) {
              s.setData('back', true);
              (s.getData('hit') as Set<Sprite> | undefined)?.clear(); // a la vuelta puede volver a dar
            }
          } else {
            speed = spd * (1 - (t / mv.outMs) * 0.6);
          }
          break;
        }
        case 'spiral':
          ang += mv.turn * (dt / 1000);
          s.setData('ang', ang);
          a = ang;
          break;
        default:
          break;
      }
      body.velocity.set(Math.cos(a) * speed + extra.x, Math.sin(a) * speed + extra.y);
    }

    // Fotogramas y animación del propio proyectil
    if (s.visible) flap(s, t);
    const anim = s.getData('anim') as Anim | undefined;
    const base = (s.getData('baseScale') as number | undefined) ?? s.scaleX;
    switch (anim) {
      case 'pulse':
        s.setScale(base * (1 + 0.18 * Math.sin(t / 60)));
        break;
      case 'flicker':
        s.setScale(base * (0.9 + 0.2 * (Math.floor(t / 60) % 2)));
        break;
      case 'wobble':
        s.setScale(base * (1 + 0.15 * Math.sin(t / 50)), base * (1 - 0.15 * Math.sin(t / 50)));
        break;
      case 'spin':
        s.rotation += (dt / 1000) * 12;
        break;
      default:
        break;
    }
  }
  paintTrails(group, time);
}
