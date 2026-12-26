// El derrumbe de la sala del jefe en pantalla: el suelo de verdad se copia, se parte en losas (level/collapse.ts) y se
// va cayendo a un pozo por el que se ve la arena de abajo, con lo suyo: chorros, rayos, columnas de luz… Al final caen el
// jefe y el jugador (dropIn los hace aterrizar en la arena nueva). Los dibujos están en collapseArt.ts.
import Phaser from 'phaser';
import { TYPE_COLORS } from '../../data/types';
import type { FallTheme } from '../../level/arenaPhase';
import { COLLAPSE_STYLE, collapsePlan, DROP_HELD, MAX_SLABS, slabPose } from '../../level/collapse';
import { fixedViewRect } from '../camView';
import { lowFx } from '../theme';
import { ARENA_TILE, arenaFloorPixels } from './arenaFloor';
import { AIR, airPixels } from './arenaRelic';
import type { ArenaRect } from './bossArena';
import { lightRayPixels, PIT_H, pitWallPixels, SLAB_DEEP, slabSheet } from './collapseArt';
import { mixColor, pixBolt, pixCracks, pixDebris, pixGeyser, pixRing, pixSpikes } from './pixelFx';
import { boardTexture, tileTexture } from './pixTexture';
import { poolPixels } from './wallArt';

/** Unidades del mundo por píxel del dibujo. */
const GP = 1.25;
/** Todo lo que está por debajo de esta altura es suelo (dibujos, sombras, charcos) y se va con las losas. */
const FLOOR_TOP = 0.7;
type Image = Phaser.GameObjects.Image;
type Sprite = Phaser.GameObjects.Sprite;
type Placed = Phaser.GameObjects.GameObject & Phaser.GameObjects.Components.Transform & Phaser.GameObjects.Components.Depth & Phaser.GameObjects.Components.Visible & { getBounds?: () => Phaser.Geom.Rectangle; alpha: number };
/** Lo que está de pie en la sala (rocas, columnas…) y cae con su losa. */
type Prop = Placed & { setTint?: (c: number) => unknown };

export interface CollapseOpts extends ArenaRect {
  /** Arena a la que se cae y su luz. */
  theme: FallTheme;
  glow: number;
  /** Color de la piedra de esta sala. */
  rock: number;
  seed: number;
  /** El jefe primero y luego los demás que están de pie: caen al final. */
  actors: Sprite[];
  props: Phaser.GameObjects.GameObject[];
  /** Lo que tarda en caer todo, ms; los que están de pie caen después, durante `last` ms. */
  ms: number;
  last: number;
}

let count = 0;

/** Copia de un personaje, para moverla sin tocar al de verdad (que se esconde). */
function doubleOf(sc: Phaser.Scene, s: Sprite): Image {
  return sc.add.image(s.x, s.y, s.texture.key, s.frame.name).setOrigin(s.originX, s.originY).setScale(s.scaleX, s.scaleY).setFlip(s.flipX, s.flipY).setDepth(s.depth);
}

/**
 * Rompe el suelo de la sala. Devuelve un objeto que, al destruirse, lo limpia todo (y vuelve a enseñar a los que cayeron).
 */
export function collapse(sc: Phaser.Scene, o: CollapseOpts): Phaser.GameObjects.GameObject {
  const { x0, y0, w, h, glow, ms, last } = o;
  const low = lowFx();
  const style = COLLAPSE_STYLE[o.theme];
  const [W, H] = [Math.round(w / GP), Math.round(h / GP)];
  const plan = collapsePlan(W, H, o.actors.map((a) => [(a.x - x0) / GP, (a.y + a.displayHeight * 0.3 - y0) / GP]), o.seed, low ? 40 : MAX_SLABS);
  const sheet = slabSheet(plan, o.rock, glow);
  const id = `derrumbe-${++count}`;
  const objs: Phaser.GameObjects.GameObject[] = [];
  const keep = <T extends Phaser.GameObjects.GameObject>(x: T) => {
    objs.push(x);
    return x;
  };

  // --- Copia del suelo tal como está, recortada en losas ---
  const area = new Phaser.Geom.Rectangle(x0, y0, w, h);
  const floor = (sc.children.list as Placed[])
    .filter((c) => c.visible && c.alpha > 0 && c.depth < FLOOR_TOP && !(c.cameraFilter & sc.cameras.main.id) && (!c.getBounds || Phaser.Geom.Rectangle.Overlaps(area, c.getBounds())))
    .sort((a, b) => a.depth - b.depth);
  const shot = sc.textures.addDynamicTexture(`${id}-suelo`, W, H)!;
  shot.camera.setOrigin(0).setZoom(1 / GP).setScroll(x0, y0);
  shot.draw(floor);
  plan.slabs.forEach((s, i) => shot.add(i, 0, s.x, s.y, s.w, s.h));
  const top = sc.textures.addDynamicTexture(`${id}-losas`, sheet.w, sheet.h)!;
  top.beginDraw();
  plan.slabs.forEach((_, i) => top.batchDrawFrame(shot.key, i, sheet.at[i].x, sheet.at[i].y));
  top.endDraw();
  const cut = sc.make.image({ key: boardTexture(sc, `${id}-corte`, () => sheet.cut), add: false }).setOrigin(0);
  top.erase(cut);
  cut.destroy();
  const edgeKey = boardTexture(sc, `${id}-cantos`, () => sheet.edge);
  const skirtKey = boardTexture(sc, `${id}-grosor`, () => sheet.skirt);
  [top, sc.textures.get(edgeKey), sc.textures.get(skirtKey)].forEach((t, n) => {
    t.setFilter(Phaser.Textures.FilterMode.NEAREST);
    plan.slabs.forEach((s, i) => t.add(i, 0, sheet.at[i].x, sheet.at[i].y, s.w, s.h + (n === 2 ? SLAB_DEEP : 0)));
  });

  // --- El pozo: la arena de abajo, lejos y a oscuras, su luz y la pared de roca ---
  const under = keep(sc.add.tileSprite(x0, y0, w, h, tileTexture(sc, `arena-${o.theme}`, ARENA_TILE, () => arenaFloorPixels(o.theme))).setOrigin(0).setTileScale(GP * 0.5).setDepth(0.7).setTint(mixColor(0x3c3c4c, glow, 0.22)));
  const [bx, by] = [o.actors[0]?.x ?? x0 + w / 2, o.actors[0]?.y ?? y0 + h / 2];
  const halo = keep(sc.add.image(x0 + w / 2, y0 + h / 2, boardTexture(sc, 'halo-pozo', () => poolPixels(0xffffff, 280, 180, 0.42))).setDisplaySize(w * 1.1, h * 1.1).setTint(glow).setDepth(0.7001));
  keep(sc.add.tileSprite(x0, y0, w, PIT_H * GP, boardTexture(sc, `pozo-${o.rock.toString(16)}-${glow.toString(16)}`, () => pitWallPixels(o.rock, glow))).setOrigin(0).setTileScale(GP).setDepth(0.7002));

  // --- Losas ---
  const lift = style.move === 'flota';
  const slabs = plan.slabs.map((s, i) => {
    const [ox, oy] = [(s.cx - s.x) / s.w, (s.cy - s.y) / s.h];
    const at = [x0 + s.cx * GP, y0 + s.cy * GP] as const;
    const put = (key: string, depth: number, deep = 0) => keep(sc.add.image(at[0], at[1], key, i).setOrigin(ox, (oy * s.h) / (s.h + deep)).setScale(GP).setDepth(depth));
    return { s, x: at[0], y: at[1], skirt: put(skirtKey, 0.705, SLAB_DEEP), top: put(top.key, 0.71), edge: put(edgeKey, 0.711).setVisible(false), lean: ((i * 37) % 21) / 10 - 1, state: 0, props: [] as { o: Prop; x: number; y: number; sx: number; sy: number }[] };
  });
  const slabAt = (x: number, y: number) => slabs[plan.cell[Math.min(H - 1, Math.max(0, Math.floor((y - y0) / GP))) * W + Math.min(W - 1, Math.max(0, Math.floor((x - x0) / GP)))]];
  const rest: Prop[] = [];
  for (const p of o.props as Prop[]) {
    if (!p.active || !p.visible || p.depth < FLOOR_TOP) continue;
    if (p instanceof Phaser.GameObjects.Image || p instanceof Phaser.GameObjects.Sprite) slabAt(p.x, p.y - 12).props.push({ o: p, x: p.x, y: p.y, sx: p.scaleX, sy: p.scaleY });
    else rest.push(p);
  }

  // --- Lo que sube del fondo ---
  const air = AIR[o.theme];
  const motes = Array.from({ length: low ? 0 : 34 }, (_, i) => ({
    im: keep(sc.add.image(x0, y0, boardTexture(sc, `aire-${o.theme}-${i % air.art.length}`, () => airPixels(o.theme, i % air.art.length))).setScale(GP * (1 + (i % 3) * 0.4)).setDepth(4.3).setVisible(false)),
    x: 0, y: 0, born: 0,
  }));
  let mote = 0;
  const spark = (x: number, y: number, now: number) => {
    if (!motes.length) return;
    const m = motes[mote++ % motes.length];
    [m.x, m.y, m.born] = [x, y, now];
    m.im.setVisible(true);
  };
  /** Un hueco recién abierto suelta lo suyo. */
  let bursts = 0;
  const matter = TYPE_COLORS[style.matter];
  const burst = (x: number, y: number) => {
    if (low || bursts++ % 5) return;
    if (style.burst === 'chorro') pixGeyser(sc, x, y + 14, matter, 110 + (bursts % 3) * 24, 34, 4.4);
    else if (style.burst === 'rayo') pixBolt(sc, x + 30, y0 - 20, x, y, matter, 4.4);
    else if (style.burst === 'hielo') pixSpikes(sc, x, y + 10, matter, 46, 520, 4.4);
    else if (style.burst === 'luz') {
      const ray = keep(sc.add.image(x, y + 20, boardTexture(sc, 'luz-pozo', lightRayPixels)).setOrigin(0.5, 1).setScale(GP * 0.3, GP).setTint(mixColor(glow, 0xffffff, 0.25)).setAlpha(0).setBlendMode(Phaser.BlendModes.ADD).setDepth(4.4));
      sc.tweens.add({ targets: ray, alpha: 0.9, scaleX: GP * 1.3, duration: 260, hold: 260, yoyo: true, onComplete: () => ray.destroy() });
    } else pixDebris(sc, x, y, matter, 8, 0.75, 4.4);
  };

  // --- Los que están de pie ---
  const doubles = o.actors.map((s) => ({ s, im: undefined as Image | undefined, y: s.y, sx: s.scaleX, sy: s.scaleY }));

  const fall = Math.max(200, ms * (1 - DROP_HELD) + last - 110);
  const t0 = sc.time.now;
  const flight = style.move === 'vuelve' ? 0.52 : 0.4;
  const tick = () => {
    const now = sc.time.now;
    const k = (now - t0) / ms;
    under.setTileScale(GP * (0.5 + 0.12 * Math.min(1.3, k)));
    halo.setAlpha(0.75 + 0.25 * Math.sin(now / 130));
    for (const b of slabs) {
      if (b.state === 0 && k >= b.s.crack) {
        b.state = 1;
        b.edge.setVisible(true);
        if (!low && (b.s.cx + b.s.cy) % 3 === 0) pixDebris(sc, b.x, b.y, TYPE_COLORS.rock, 3, 0.45, 0.72);
      }
      if (b.state === 0) continue;
      const drop = b.s.drop;
      const p = (k - drop) / flight;
      if (p < 0) {
        // Tiembla antes de soltarse, cada vez más
        const near = 1 - Math.min(1, (drop - k) / 0.14);
        const j = near > 0 ? Math.round((Math.floor(now / 40) % 2 ? 1 : -1) * near * 1.4) * GP : 0;
        [b.top, b.edge, b.skirt].forEach((im) => im.setPosition(b.x + j, b.y + (near > 0.6 ? GP : 0)));
        b.props.forEach((q) => q.o.setPosition(q.x + j, q.y));
        continue;
      }
      if (b.state === 1) {
        b.state = 2;
        const d = lift ? 0.72 : 0.702;
        b.skirt.setDepth(d);
        b.top.setDepth(d + 0.0002);
        b.edge.setDepth(d + 0.0004);
        b.props.forEach((q) => q.o.setDepth(d + 0.0006));
        burst(b.x, b.y);
      }
      if (b.state === 3) continue;
      const q = slabPose(style.move, p, b.lean, bx - b.x, by - b.y);
      const tint = mixColor(0xffffff, mixColor(0x04040a, glow, 0.16), q.dark);
      for (const im of [b.top, b.edge, b.skirt]) im.setPosition(b.x + q.dx, b.y + q.dy).setScale(GP * q.scale, GP * q.scale * q.flip).setAngle(q.angle).setAlpha(q.alpha).setTint(tint);
      for (const { o: pr, x, y, sx, sy } of b.props) {
        pr.setPosition(b.x + q.dx + (x - b.x) * q.scale, b.y + q.dy + (y - b.y) * q.scale * Math.abs(q.flip)).setScale(sx * q.scale, sy * q.scale).setAngle(q.angle);
        pr.alpha = q.alpha;
        pr.setTint?.(tint);
      }
      if (p >= 1) {
        b.state = 3;
        for (const im of [b.top, b.edge, b.skirt]) im.setVisible(false);
        b.props.forEach((r) => r.o.setVisible(false));
      }
    }
    for (const r of rest) r.alpha = Math.min(r.alpha, Math.max(0, 1 - (k - 0.3) / 0.5));
    // Brasas, burbujas o lo que flote en la arena de abajo, por los huecos ya abiertos
    if (motes.length && k > 0.32) for (let n = 0; n < 2; n++) {
      const b = slabs[Math.floor(Math.random() * slabs.length)];
      if (b.state >= 2) spark(b.x + (Math.random() - 0.5) * 40, b.y + 10, now);
    }
    for (const m of motes) {
      if (!m.im.visible) continue;
      const a = (now - m.born) / 900;
      m.im.setPosition(m.x + Math.sin(a * 6 + m.born) * 8, m.y - 130 * a).setAlpha(a < 0.7 ? 1 : (1 - a) / 0.3);
      if (a >= 1) m.im.setVisible(false);
    }
    // El jefe, el jugador y quien quede: un instante en el aire y abajo
    const off = (now - t0) - ms * DROP_HELD;
    if (off >= 0) for (const d of doubles) {
      if (!d.s.active) continue;
      if (!d.im) {
        d.im = keep(doubleOf(sc, d.s));
        d.s.setVisible(false);
      }
      const p = Math.min(1, Math.max(0, (off - 70) / fall));
      const f = p * p;
      d.im.setPosition(d.s.x, d.s.y - Math.sin(Math.min(1, off / 140) * Math.PI) * 6 + (lift ? -120 : 70) * f).setScale(d.sx * (1 - 0.6 * f), d.sy * (1 - 0.6 * f)).setAngle((d.s === o.actors[0] ? -14 : 40) * f).setTint(mixColor(0xffffff, 0x0a0a14, 0.7 * f));
    }
  };
  sc.events.on(Phaser.Scenes.Events.UPDATE, tick);
  tick();

  const root = sc.add.zone(x0, y0, 1, 1);
  root.once(Phaser.GameObjects.Events.DESTROY, () => {
    sc.events.off(Phaser.Scenes.Events.UPDATE, tick);
    objs.forEach((x) => x.destroy());
    doubles.forEach((d) => d.s.active && d.s.setVisible(true));
    for (const k of ['suelo', 'losas', 'corte', 'cantos', 'grosor']) if (sc.textures.exists(`${id}-${k}`)) sc.textures.remove(`${id}-${k}`);
  });
  return root;
}

/**
 * Aterrizaje en la arena nueva: cada uno cae de arriba con su sombra (el de verdad está escondido hasta que toca el
 * suelo) y levanta polvo, cascotes y grietas. El primero es el jefe, que pega más fuerte. `onHit(n)`: ha caído el n-ésimo.
 */
export function dropIn(sc: Phaser.Scene, actors: Sprite[], glow: number, onHit: (n: number) => void) {
  const low = lowFx();
  actors.forEach((s, n) => {
    const im = doubleOf(sc, s).setDepth(12);
    const foot = s.y + s.displayHeight * 0.34;
    const shade = sc.add.image(s.x, foot, boardTexture(sc, 'sombra-caida', () => poolPixels(0x000000, 48, 26, 0.6))).setScale(0.4).setDepth(1.2);
    const [sx, sy, y] = [s.scaleX, s.scaleY, s.y];
    s.setVisible(false);
    const land = () => {
      im.destroy();
      shade.destroy();
      if (!s.active) return;
      s.setVisible(true);
      const big = n === 0 ? 1.5 : 1;
      pixRing(sc, s.x, foot, 120 * big, glow, 460, 2.6, 0.5);
      pixCracks(sc, s.x, foot, 62 * big, glow, 900, 1.6);
      if (!low) {
        pixRing(sc, s.x, foot, 70 * big, 0xe8e0d0, 380, 2.6, 0.5);
        pixDebris(sc, s.x, foot - 6, TYPE_COLORS.rock, 10, 0.8 * big, 6);
      }
      onHit(n);
    };
    sc.tweens.add({
      targets: { k: 0 }, k: 1, duration: 300 + n * 90, ease: 'Quad.easeIn',
      onUpdate: (_t: Phaser.Tweens.Tween, v: { k: number }) => {
        im.setPosition(s.x, y - 300 * (1 - v.k)).setScale(sx * (1.25 - 0.25 * v.k), sy * (1.25 - 0.25 * v.k));
        shade.setScale(0.4 + v.k * GP * 1.1);
      },
      onComplete: land,
    });
  });
}

/** Bandas de cine arriba y abajo (fijas a la cámara) que entran en `inMs`, esperan y salen. Se destruyen solas. */
export function letterbox(scene: Phaser.Scene, inMs: number, holdMs: number, outMs: number, depth = 70) {
  // Con zoom, lo fijo a la cámara se escala alrededor del centro del visor: se mide lo que ve de verdad (camView.ts)
  const v = fixedViewRect(scene.cameras.main, 24);
  const bar = Math.round(v.h * 0.1);
  const cx = v.x + v.w / 2;
  const top = scene.add.rectangle(cx, v.y - bar / 2, v.w, bar, 0x000000, 1).setScrollFactor(0).setDepth(depth);
  const bot = scene.add.rectangle(cx, v.y + v.h + bar / 2, v.w, bar, 0x000000, 1).setScrollFactor(0).setDepth(depth);
  scene.tweens.add({ targets: top, y: v.y + bar / 2, duration: inMs, ease: 'Cubic.easeOut' });
  scene.tweens.add({ targets: bot, y: v.y + v.h - bar / 2, duration: inMs, ease: 'Cubic.easeOut' });
  scene.time.delayedCall(inMs + holdMs, () => {
    scene.tweens.add({ targets: top, y: v.y - bar / 2, duration: outMs, ease: 'Cubic.easeIn', onComplete: () => top.destroy() });
    scene.tweens.add({ targets: bot, y: v.y + v.h + bar / 2, duration: outMs, ease: 'Cubic.easeIn', onComplete: () => bot.destroy() });
  });
}
