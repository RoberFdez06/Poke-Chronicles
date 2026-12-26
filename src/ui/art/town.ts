// El pueblo del menú principal: cinco edificios (townArt.ts) sobre el camino, cada uno con su cartel. El elegido se
// enciende: luces, halo, cartel de oro que bota y lo suyo saliendo (confeti, destellos, estrellas, chispas o pétalos).
import Phaser from 'phaser';
import { BAND, DCX } from '../layout';
import { FONT, lowFx } from '../theme';
import { mobileUi } from '../uiScale';
import { boardTexture } from './pixTexture';
import { lampPixels, type Place, PLACE_FOOT, PLACE_SIZE, placeGlow, placePixels, platePixels, type PlateTone, TOWN_FRAMES } from './townArt';
import type { VistaLook } from './vistaArt';

/** Unidades de diseño por píxel del dibujo (igual que el paisaje). */
const PX = 2;
/** Altura del suelo de los edificios: el borde de atrás del camino. */
const GROUND = 550;
/** Cada cuánto cambian las banderas, el humo, el fuego… (ms). */
const STEP = 170;
/** Banda lateral de la pantalla más estrecha (16:9): con más sitio, el pueblo se abre. */
const BAND_MIN = 88;

/** `x`: centro con la pantalla más estrecha; `mid`: columna del dibujo que cae ahí; `top`: a cuánto va el cartel. */
const HOMES: Record<Place, { x: number; mid: number; half: number; top: number }> = {
  pokedex: { x: 38, mid: 43, half: 38, top: 90 },
  gacha: { x: 226, mid: 40, half: 32, top: 110 },
  estadio: { x: 480, mid: 72, half: 70, top: 122 },
  forja: { x: 732, mid: 43, half: 40, top: 102 },
  huerto: { x: 922, mid: 41, half: 42, top: 78 },
};
const LAMPS = [132, 314, 637, 827];

/** Cartel con letras. Se cambia de tono sin rehacerlo. */
export class Plate {
  readonly text: Phaser.GameObjects.Text;
  readonly w: number;
  readonly h: number;
  private img: Phaser.GameObjects.Image;
  private icon?: Phaser.GameObjects.Image;

  constructor(private scene: Phaser.Scene, label: string, size: number, private tone: PlateTone, depth: number, private o: { tail?: boolean; icon?: string; minH?: number } = {}) {
    this.img = scene.add.image(0, 0, '__DEFAULT').setScale(PX).setDepth(depth);
    this.text = scene.add.text(0, 0, label, { fontFamily: FONT, fontSize: `${size}px`, fontStyle: 'bold', color: '#ffffff' }).setOrigin(0.5).setDepth(depth + 0.1);
    if (o.icon) this.icon = scene.add.image(0, 0, o.icon).setScale(PX).setDepth(depth + 0.1);
    const even = (v: number) => Math.ceil(v / (PX * 2)) * PX * 2 + PX;
    this.w = even(this.text.width + 26 + (this.icon ? this.icon.displayWidth + 8 : 0));
    this.h = even(Math.max(o.minH ?? 0, this.text.height + 8));
    this.setTone(tone);
  }

  setTone(tone: PlateTone) {
    this.tone = tone;
    const [w, h] = [this.w / PX, this.h / PX];
    this.img.setTexture(boardTexture(this.scene, `cartel-${tone}-${w}-${h}-${this.o.tail ? 1 : 0}`, () => platePixels(w, h, tone, this.o.tail))).setOrigin(0.5, this.h / 2 / this.img.displayHeight);
    const dark = this.tone === 'night';
    this.text.setColor(dark ? '#ffffff' : tone === 'gold' ? '#4c2410' : '#fff4dc').setShadow(PX, PX, dark ? '#0c1024' : tone === 'gold' ? '#ffe89a' : '#4c2a18', 0);
    return this;
  }

  place(x: number, y: number) {
    this.img.setPosition(x, y);
    this.text.setPosition(x + (this.icon ? this.icon.displayWidth / 2 + 4 : 0), y);
    this.icon?.setPosition(x - this.text.width / 2 - 4, y);
    return this;
  }
}

interface Home { id: Place; x: number; img: Phaser.GameObjects.Image; glow: Phaser.GameObjects.Image; plate: Plate; zone: Phaser.GameObjects.Zone }
/** Lo que sale del edificio elegido. */
interface Bit { x: number; y: number; vx: number; vy: number; fall: number; age: number; life: number; color: number; kind: 'paper' | 'star' | 'spark' | 'petal' }

const PARTY = [0xff5c6c, 0xffd046, 0x5cc4ff, 0x7ce07c, 0xc48cff, 0xffffff];
const pick = <T>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];

export class Town {
  readonly homes: Home[];
  private lamps: Phaser.GameObjects.Image[];
  private chosen: Place | null = null;
  private frame = 0;
  private time = 0;
  private next = 0;
  private bits: Bit[] = [];
  private g: Phaser.GameObjects.Graphics;
  private still = lowFx();
  private snow: boolean;
  /** Al atardecer todo se tiñe un poco; el elegido va con sus colores de verdad. */
  private shade: number;

  constructor(private scene: Phaser.Scene, art: VistaLook, places: readonly { id: Place; label: string }[]) {
    const dusk = art.stars !== undefined;
    this.snow = art.near.kind === 'snow';
    this.shade = dusk ? 0xd8b4cc : 0xe2e6f2;
    const lamp = boardTexture(scene, `farola-${dusk ? 1 : 0}`, () => lampPixels(dusk));
    this.lamps = LAMPS.map(() => scene.add.image(0, GROUND + 2, lamp).setOrigin(0.5, 1).setScale(PX).setDepth(0.5).setTint(dusk ? 0xffffff : this.shade));
    this.homes = places.map(({ id, label }) => {
      const [w, h] = PLACE_SIZE[id];
      const origin = [HOMES[id].mid / w, (h - PLACE_FOOT) / h] as const;
      const add = (depth: number) => scene.add.image(0, GROUND, '__DEFAULT').setScale(PX).setDepth(depth);
      const home: Home = {
        id, x: 0, glow: add(0.9), img: add(1),
        plate: new Plate(scene, label, (id === 'estadio' ? 28 : 18) * (mobileUi() ? 1.25 : 1), 'night', 6, { tail: true }),
        zone: scene.add.zone(0, 0, HOMES[id].half * PX * 2, HOMES[id].top * PX + 34).setInteractive({ useHandCursor: true }).setDepth(8),
      };
      home.img.setTexture(this.key(id, 0, false)).setOrigin(...origin);
      home.glow.setTexture(home.img.texture.key).setOrigin(...origin).setVisible(false);
      return home;
    });
    this.g = scene.add.graphics().setDepth(5.5);
    this.layout();
  }

  /** Coloca cada cosa en su sitio (y otra vez al cambiar el ancho de la pantalla). */
  layout() {
    const open = 1 + Math.max(0, BAND - BAND_MIN) / 760;
    const at = (x: number) => Math.round((DCX + (x - DCX) * open) / PX) * PX;
    this.lamps.forEach((l, i) => l.setX(at(LAMPS[i])));
    for (const h of this.homes) {
      const { x, top } = HOMES[h.id];
      h.x = at(x);
      h.img.setX(h.x);
      h.glow.setX(h.x);
      h.plate.place(h.x, this.plateY(h));
      h.zone.setPosition(h.x, GROUND + 6 - (top * PX + 34) / 2);
    }
  }

  private plateY = (h: Home) => GROUND - HOMES[h.id].top * PX - h.plate.h / 2;
  private key(id: Place, frame: number, lit: boolean) {
    return boardTexture(this.scene, `pueblo-${id}-${frame}-${lit ? 1 : 0}${this.snow ? 'n' : ''}`, () => placePixels(id, frame, lit, this.snow));
  }

  /** Enciende uno y apaga los demás (null: todos apagados). */
  select(id: Place | null) {
    if (id === this.chosen) return;
    this.chosen = id;
    this.bits = [];
    this.g.clear();
    for (const h of this.homes) {
      const on = h.id === id;
      h.plate.setTone(on ? 'gold' : 'night').place(h.x, this.plateY(h));
      h.glow.setVisible(on);
      if (on && !this.still) {
        // Un botecito al encenderse
        this.scene.tweens.killTweensOf(h.img);
        this.scene.tweens.add({ targets: [h.img, h.glow], scaleY: { from: PX * 0.94, to: PX }, scaleX: { from: PX * 1.04, to: PX }, duration: 260, ease: 'Back.easeOut' });
      }
      this.paint(h);
    }
  }

  private paint(h: Home) {
    const on = h.id === this.chosen;
    h.img.setTexture(this.key(h.id, this.frame, on));
    if (on) {
      h.img.clearTint();
      h.glow.setTexture(boardTexture(this.scene, `halo-${h.id}-${this.frame}`, () => placeGlow(h.id, this.frame)));
    } else h.img.setTint(this.shade);
  }

  /** La puerta de un edificio, para entrar por ella. */
  door(id: Place) {
    return { x: this.homes.find((h) => h.id === id)!.x, y: GROUND - 60 };
  }

  update(dt: number) {
    if (this.still) return;
    this.time += dt;
    const f = Math.floor(this.time / STEP) % TOWN_FRAMES;
    if (f !== this.frame) {
      this.frame = f;
      this.homes.forEach((h) => this.paint(h));
    }
    const h = this.homes.find((o) => o.id === this.chosen);
    if (h) {
      // El cartel bota a saltos de un píxel
      h.plate.place(h.x, this.plateY(h) - Math.round((Math.sin(this.time / 210) + 1) * 1.5) * PX);
      h.glow.setAlpha(Math.floor(this.time / 340) % 2 ? 0.72 : 1);
      if (this.time > this.next) {
        this.next = this.time + 90;
        this.spawn(h);
      }
    }
    this.drawBits(dt);
  }

  private spawn({ id, x }: Home) {
    const r = Math.random;
    const add = (o: Partial<Bit> & Pick<Bit, 'x' | 'y' | 'kind' | 'color' | 'life'>) => this.bits.push({ vx: 0, vy: 0, fall: 0, age: 0, ...o });
    if (id === 'estadio') add({ x: x + (r() - 0.5) * 300, y: GROUND - 250 + r() * 60, vx: 8 + r() * 14, vy: 34 + r() * 40, life: 3200, color: pick(PARTY), kind: 'paper' });
    else if (id === 'gacha') {
      const a = r() * Math.PI * 2;
      add({ x: x + Math.cos(a) * (66 + r() * 22), y: GROUND - 124 + Math.sin(a) * (66 + r() * 22), life: 420, color: pick([0xffffff, 0xfff0a0, 0xffd046]), kind: 'star' });
    } else if (id === 'pokedex') { if (r() < 0.55) add({ x: x - 48, y: GROUND - 176, vx: -22 - r() * 46, vy: -18 - r() * 44, fall: 10, life: 1300, color: pick([0xffffff, 0xfff0a0, 0x9cecff]), kind: 'star' }); }
    else if (id === 'forja') {
      add({ x: x + 36 + r() * 18, y: GROUND - 176, vx: (r() - 0.4) * 44, vy: -60 - r() * 50, fall: 60, life: 1100, color: pick([0xffd060, 0xff9030, 0xfff4b8]), kind: 'spark' });
      if (r() < 0.4) add({ x: x + (r() - 0.5) * 40, y: GROUND - 14, vx: (r() - 0.5) * 60, vy: -40 - r() * 40, fall: 130, life: 700, color: 0xffb040, kind: 'spark' });
    } else if (r() < 0.7) add({ x: x + (r() - 0.6) * 170, y: GROUND - 30 - r() * 120, vx: 10 + r() * 16, vy: -14 - r() * 16, life: 2300, color: pick([0xffa0c0, 0xffffff, 0xffe070, 0xa8e870]), kind: 'petal' });
  }

  private drawBits(dt: number) {
    const g = this.g.clear();
    const s = dt / 1000;
    this.bits = this.bits.filter((b) => (b.age += dt) < b.life);
    for (const b of this.bits) {
      b.x += b.vx * s;
      b.y += b.vy * s;
      b.vy += b.fall * s;
      const u = b.age / b.life;
      const sway = b.kind === 'paper' || b.kind === 'petal' ? Math.sin(b.age / 260 + b.color) * 7 : 0;
      const [x, y] = [Math.round((b.x + sway) / PX) * PX, Math.round(b.y / PX) * PX];
      g.fillStyle(b.color, u > 0.75 ? 0.5 : 1);
      const turn = Math.floor(b.age / 130) % 3;
      if (b.kind === 'star') {
        const n = u < 0.25 || u > 0.7 ? 1 : 2;
        g.fillRect(x - n * PX, y, (n * 2 + 1) * PX, PX).fillRect(x, y - n * PX, PX, (n * 2 + 1) * PX);
      } else if (b.kind === 'paper') g.fillRect(x, y, turn === 1 ? PX : PX * 3, turn === 2 ? PX : PX * 2);
      else if (b.kind === 'petal') g.fillRect(x, y, PX * 2, PX).fillRect(x + (turn ? PX : 0), y + PX, PX * 2, PX);
      else g.fillRect(x, y, PX, u < 0.4 ? PX * 2 : PX);
    }
  }
}
