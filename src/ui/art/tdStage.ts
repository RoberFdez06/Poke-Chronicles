// Lo que hay sobre el suelo de la Defensa de torres y se mueve: el refugio (ventanas, corazón, bandera, humo y su barra
// de vida), los remolinos de entrada, las peanas, las barreras y las trampas. Los dibujos salen de tdThings.ts; aquí se
// colocan y se cambian. Con pocos efectos (lowFx) queda quieto.
import Phaser from 'phaser';
import type { Cell } from '../../data/towerDefense/maps';
import { pathCells } from '../../data/towerDefense/maps';
import type { TrapKind } from '../../data/towerDefense/live';
import { lowFx, pixOval, strokePixelOval } from '../theme';
import { boardTexture } from './pixTexture';
import { lightOf, mixColor } from './tint';
import type { MapGeom } from './tdArt';
import { BASE_FOOT, BASE_HEART, BASE_LOOK, BASE_SIZE, BASE_WINDOWS, barricadePixels, basePixels, PLINTH_SIZE, PLINTH_TOP, plinthPixels, PORTAL_FRAMES, portalPixels, PROP_FOOT, PROP_SIZE, propPixels, sealPixels, trapPixels } from './tdThings';

/** Unidades del mundo por píxel del dibujo: el mismo que el suelo (32 píxeles por casilla de 48). */
const U = 1.5;
const K = 0x161226;

export interface TdPlinth { id: number; x: number; y: number; rarity: number; level: number; branch: 'a' | 'b' | null; selected: boolean }
export interface TdStageState {
  /** Vida de la base, de 0 a 1, y milisegundos de destello que le quedan por un golpe. */
  hp: number;
  flash: number;
  /** Entradas abiertas y rutas por las que se anda (para las flechas del suelo). */
  entries: readonly Cell[];
  routes: readonly (readonly Cell[])[];
  gates: readonly { x: number; y: number; left: number }[];
  traps: readonly { id: number; x: number; y: number; kind: TrapKind; uses: number }[];
  towers: readonly TdPlinth[];
}

export class TdStage {
  private house: Phaser.GameObjects.Image;
  private live: Phaser.GameObjects.Graphics;
  private flow: Phaser.GameObjects.Graphics;
  private pool = new Map<string, Phaser.GameObjects.Image>();
  private seen = new Set<string>();

  constructor(private scene: Phaser.Scene, private geo: MapGeom, private biome: string, private base: { x: number; y: number }, private arrow: number) {
    this.flow = scene.add.graphics().setDepth(0.28);
    this.house = scene.add.image(base.x, base.y + 16, this.houseKey(0)).setOrigin(0.5, BASE_FOOT / BASE_SIZE[1]).setScale(U).setDepth(0.32);
    this.live = scene.add.graphics().setDepth(0.33);
  }

  /** Obstáculo del tipo tema en una casilla con roca. */
  prop(type: string, q: Cell) {
    const v = q.x + q.y * 3;
    return this.scene.add.image(this.mid(q.x, 0), this.geo.oy + (q.y + 1) * this.geo.cell - 6, boardTexture(this.scene, `td-prop-${type}-${v % 2}`, () => propPixels(type, v % 2)))
      .setOrigin(0.5, PROP_FOOT / PROP_SIZE[1]).setScale(1.25).setDepth(10 + q.y);
  }

  update(t0: number, s: TdStageState) {
    const still = lowFx();
    const t = still ? 0 : t0;
    this.arrows(s.routes, t, still);
    this.home(s, t, still);
    this.seen.clear();
    const swirl = Math.floor(t / 90) % PORTAL_FRAMES;
    for (const q of s.entries) this.put(`p${q.x},${q.y}`, this.mid(q.x, 0), this.mid(q.y, 1), boardTexture(this.scene, `td-portal-${swirl}`, () => portalPixels(swirl)), 0.3);
    const lit = still || Math.floor(t / 420) % 2 === 0;
    for (const q of s.gates) {
      const key = q.left > 0 ? boardTexture(this.scene, `td-barricada-${q.left}`, () => barricadePixels(q.left)) : boardTexture(this.scene, `td-sello-${lit ? 1 : 0}`, () => sealPixels(lit));
      this.put(`g${q.x},${q.y}`, this.mid(q.x, 0), this.mid(q.y, 1) - 3, key, 0.6);
    }
    for (const q of s.traps) {
      const on = q.kind === 'mina' && lit;
      this.put(`t${q.id}`, this.mid(q.x, 0), this.mid(q.y, 1) + 3, boardTexture(this.scene, `td-trampa-${q.kind}-${q.uses}-${on ? 1 : 0}`, () => trapPixels(q.kind, q.uses, on)), 0.6);
    }
    for (const q of s.towers) {
      this.put(`w${q.id}`, q.x, q.y, boardTexture(this.scene, `td-peana-${q.rarity}-${q.level}-${q.branch}`, () => plinthPixels(q.rarity, q.level, q.branch)), 0.61 + q.y * 1e-5)
        .setOrigin(PLINTH_TOP[0] / PLINTH_SIZE[0], PLINTH_TOP[1] / PLINTH_SIZE[1]);
      if (q.selected) strokePixelOval(this.live.fillStyle(lightOf(q.rarity), still ? 0.8 : 0.5 + 0.4 * Math.sin(t / 150)), q.x, q.y + 3, 62, 34);
    }
    for (const [id, im] of this.pool) if (!this.seen.has(id)) {
      im.destroy();
      this.pool.delete(id);
    }
  }

  private mid(v: number, axis: 0 | 1) {
    return (axis ? this.geo.oy : this.geo.ox) + (v + 0.5) * this.geo.cell;
  }
  private put(id: string, x: number, y: number, key: string, depth: number) {
    this.seen.add(id);
    let im = this.pool.get(id);
    if (!im) this.pool.set(id, (im = this.scene.add.image(x, y, key).setScale(U).setDepth(depth)));
    if (im.texture.key !== key) im.setTexture(key);
    return im.setPosition(x, y);
  }
  private houseKey(hurt: number) {
    return boardTexture(this.scene, `td-refugio-${this.biome}-${hurt}`, () => basePixels(this.biome, hurt));
  }

  /** Flechas que avanzan por las rutas abiertas hacia el refugio. */
  private arrows(routes: TdStageState['routes'], t: number, still: boolean) {
    const g = this.flow.clear();
    if (still) return;
    const S = this.geo.cell;
    const head = (t / 260) % 4;
    const done = new Set<string>();
    for (const p of routes) {
      const cells = pathCells(p);
      for (let i = 0; i < cells.length - 2; i++) {
        if ((i + 4 - Math.floor(head)) % 4 !== 0) continue;
        const [a, b] = [cells[i], cells[i + 1]];
        const [dx, dy] = [b.x - a.x, b.y - a.y];
        const k = `${a.x},${a.y},${dx},${dy}`;
        if (done.has(k)) continue;
        done.add(k);
        const [cx, cy] = [this.mid(a.x, 0) + dx * (head % 1) * S, this.mid(a.y, 1) + dy * (head % 1) * S];
        // Punta de cinco píxeles, con su canto claro debajo
        for (let j = -2; j <= 2; j++) for (const w of [0, 1]) {
          const u = 2 - Math.abs(j) - w;
          const [x, y] = [Math.round((cx + (dx * u - dy * j) * U) / U) * U, Math.round((cy + (dy * u + dx * j) * U) / U) * U];
          g.fillStyle(0xffffff, 0.22).fillRect(x, y + U, U, U);
          g.fillStyle(this.arrow, w ? 0.42 : 0.7).fillRect(x, y, U, U);
        }
      }
    }
  }

  private home(s: TdStageState, t: number, still: boolean) {
    const g = this.live.clear();
    const hp = Phaser.Math.Clamp(s.hp, 0, 1);
    const hurt = hp > 0.75 ? 0 : hp > 0.5 ? 1 : hp > 0.25 ? 2 : 3;
    this.house.setTexture(this.houseKey(hurt)).setX(this.base.x + (!still && s.flash > 0 ? Math.round(Math.sin(t / 20)) * U : 0));
    if (s.flash > 120) this.house.setTintFill(0xffffff);
    else this.house.clearTint();
    const [x0, y0] = [this.house.x - (BASE_SIZE[0] / 2) * U, this.house.y - BASE_FOOT * U];
    const px = (c: number, x: number, y: number, w: number, h: number, a = 1) => g.fillStyle(c, a).fillRect(x0 + x * U, y0 + y * U, w * U, h * U);
    const pulse = still ? 0.5 : (Math.sin(t / 300) + 1) / 2;
    if (s.flash <= 120) {
      // Luz de las ventanas: tiembla un poco y, con poca vida, falla. La de la derecha se tapia al romperse
      BASE_WINDOWS.forEach(([x, y], i) => {
        if (i === 1 && hurt > 1) return;
        const on = still ? 0.8 : hurt > 2 && Math.sin(t / 37 + i * 5) > 0.3 ? 0.1 : 0.7 + 0.3 * Math.sin(t / (700 + i * 230) + i);
        px(0xffd878, x, y, 7, 7, 0.85 * on);
        px(0xfff4c0, x + 1, y + 1, 3, 3, 0.8 * on);
        px(K, x + 3, y, 1, 7);
        px(K, x, y + 3, 7, 1);
      });
      if (hurt < 3) px(0xffffff, BASE_HEART[0] - 4, BASE_HEART[1] - 3, 9, 6, 0.3 * pulse * pulse);
    }
    // Farol: del color de la vida que queda
    const glow = hp > 0.5 ? 0x7cf07a : hp > 0.25 ? 0xffd34d : 0xff5a4a;
    px(mixColor(glow, 0xffffff, pulse * 0.5), BASE_HEART[0] - 1, 11, 3, 4);
    for (const [r, a] of [[22, 0.1], [13, 0.16]]) pixOval(g.fillStyle(glow, a * (0.4 + 0.6 * pulse)), this.house.x + U / 2, y0 + 13 * U, r, undefined, U);
    // Bandera que ondea en lo alto
    const flag = (BASE_LOOK[this.biome] ?? BASE_LOOK.bosque).flag;
    px(K, 12, 2, 2, 17);
    px(0xffd34d, 12, 1, 2, 1);
    for (let i = 0; i < 11; i++) {
      const wave = still ? 0 : Math.round(Math.sin(t / 170 - i * 0.55) * (0.4 + i * 0.09));
      const shade = still ? 0 : Math.cos(t / 170 - i * 0.55);
      px(K, 14 + i, 2 + wave, 1, 9);
      if (i < 10) {
        px(mixColor(flag, shade > 0 ? 0xffffff : 0x1c1438, Math.abs(shade) * 0.24), 14 + i, 3 + wave, 1, 7);
        px(0xffffff, 14 + i, 3 + wave, 1, 1, 0.5);
      }
    }
    // Humo de la chimenea; cuando está tocado, también negro por los boquetes
    if (!still) {
      const puffs = hurt > 1 ? 7 : 3;
      for (let i = 0; i < puffs; i++) {
        const k = (t / (i < 3 ? 2600 : 1500) + i / 3) % 1;
        const [sx, sy] = i < 3 ? [43, 7] : i % 2 ? [14, 27] : [43, 23];
        const r = 1 + Math.floor(k * 3);
        const [x, y] = [Math.round(sx + Math.sin(t / 500 + i * 2) * 1.5 + k * 5), Math.round(sy - k * 17)];
        px(i < 3 ? 0xf0f0f8 : 0x2c2834, x - r, y - r + 1, r * 2, r * 2 - 1, (i < 3 ? 0.55 : 0.7) * (1 - k));
        px(i < 3 ? 0xf0f0f8 : 0x2c2834, x - r + 1, y - r, r * 2 - 2 || 1, r * 2 + 1, (i < 3 ? 0.55 : 0.7) * (1 - k));
      }
    }
    // Barra de vida al pie
    const W = 40;
    const [bx, by] = [BASE_SIZE[0] / 2 - W / 2, BASE_FOOT + 3];
    px(K, bx - 2, by - 1, W + 4, 6);
    px(0xd8a84a, bx - 1, by - 1, W + 2, 1);
    px(0x2a2a3e, bx, by + 1, W, 3);
    const fill = Math.round(W * hp);
    if (fill > 0) {
      px(glow, bx, by + 1, fill, 3);
      px(lightOf(glow), bx, by + 1, fill, 1);
      px(mixColor(glow, K, 0.35), bx, by + 3, fill, 1);
    }
    for (let i = 1; i < 4; i++) px(K, bx + (W * i) / 4, by + 1, 1, 3, 0.5);
    if (s.flash > 0) px(0xffffff, bx, by + 1, W, 3, Math.min(0.6, s.flash / 400));
  }
}
