import Phaser from 'phaser';
import { W, H, LW, OFF } from '../ui/layout';
import { FONT, lowFx, pixRound } from '../ui/theme';
import { typeColor, typeNameEs } from '../data/types';
import { sfx } from '../ui/audio';
import { DARK_COLORS } from '../data/darkMon';
import { darkIntroSmoke } from '../ui/art/darkFx';
import { TYPE_RAMP } from '../ui/art/pixelPalette';
import { boardTexture } from '../ui/art/pixTexture';
import { standOnFeet } from '../ui/art/shadow';
import { CRACK_FRAMES, crackBoltPixels, halfPixels, ribbonPixels, seamAt, SLOPE, SPOTS, standPixels, streak, tagPixels, VS_W, vsPixels } from '../ui/art/vsArt';

/** Un luchador de la intro: textura (y frame si es una hoja de sprites), nombre y tipos. */
export interface Fighter {
  texture: string;
  frame?: string | number;
  name: string;
  types?: string[];
}

export interface BossIntroData {
  player: Fighter;
  boss: Fighter;
  /** Texto pequeño encima del nombre del jefe, p. ej. "Legendario · Piso 3". */
  subtitle?: string;
  /** Se llama al terminar (o al saltarla): la partida debe parar esta escena y reanudarse. */
  onDone: () => void;
  /** Reto final con trío: los otros dos entran uno a uno detrás del primero. */
  extra?: Fighter[];
  /** Estilo: 'mini' (minijefe, más corto y plateado) o 'final' (reto final, dorado y más largo). */
  tier?: 'mini' | 'final';
  /** Cartel propio en lugar de MINIJEFE (p. ej. «GUARDIÁN» del jefe defensor de la Mega Piedra). */
  tag?: string;
  /** Pokémon oscuro: franja morada y negra, sprite teñido, humo oscuro y aviso «¡POKÉMON OSCURO!». */
  dark?: boolean;
}

const DURATION = 2600;
/** Tamaño de un punto del dibujo en pantalla. */
const PX = 4;
const VS_SCALE = 3;
/** Entrada de cada mitad y despedida (ms). */
const SLIDE = 320;
const LEAVE = 260;
/** Colores del reto final y de los Pokémon oscuros (el resto, los de su tipo). */
const GOLD = [0x4a2408, 0x8c4c10, 0xd08c1c, 0xf8c440, 0xffe68c, 0xfffbe0] as const;
const SHADE = [0x0c0418, 0x260c44, 0x4c1c7c, 0x7c3cb8, 0xb878ec, 0xecd0ff] as const;
type Side = 'up' | 'low';
interface Streak { side: Side; x: number; off: number; len: number; v: number; a: number }

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** Columna del dibujo → píxel de pantalla. */
const sx = (col: number) => W / 2 + (col - VS_W / 2) * PX;

/**
 * Intro de jefe tipo "VS" de los combates Pokémon (supervisor). Se lanza encima de la partida en pausa:
 *   this.scene.launch('BossIntro', { player, boss, subtitle, onDone: () => { this.scene.stop('BossIntro'); this.scene.resume(); } });
 *   this.scene.pause();
 * La pantalla se parte en diagonal (ui/art/vsArt.ts): arriba el jefe y abajo tu Pokémon, cada uno en su peana sobre
 * los colores de su tipo, con una grieta de energía en medio y "VS" que cae de golpe. Al acabar, las mitades se
 * apartan y dejan ver la sala. Se va sola a los 2,6 s. Enter, espacio, Esc, clic o cualquier botón del mando la saltan.
 */
export class BossIntroScene extends Phaser.Scene {
  private info!: BossIntroData;
  private done = false;
  /** Lo que se mueve con cada mitad. */
  private sides: Record<Side, Phaser.GameObjects.Container[]> = { up: [], low: [] };
  private middle: Phaser.GameObjects.GameObject[] = [];
  /** Cintas de los nombres y lo que tienen que correrse para salir por su borde. */
  private ribbons: { box: Phaser.GameObjects.Container; away: number }[] = [];
  private streaks: Streak[] = [];
  private lines?: Phaser.GameObjects.Graphics;
  private bolt?: { img: Phaser.GameObjects.Image; keys: string[]; at: number };

  constructor() {
    super('BossIntro');
  }

  init(data: BossIntroData) {
    this.info = data;
    this.done = false;
    this.sides = { up: [], low: [] };
    this.middle = [];
    this.ribbons = [];
    this.bolt = undefined;
  }

  /** Capa de una mitad a la profundidad `depth`: entra por la diagonal, cada una desde su lado. */
  private layer(side: Side, depth: number) {
    const from = side === 'up' ? LW : -LW;
    const c = this.add.container(from, -from * SLOPE).setDepth(depth);
    this.sides[side].push(c);
    this.tweens.add({ targets: c, x: 0, y: 0, duration: SLIDE, ease: 'Cubic.easeOut' });
    return c;
  }

  create() {
    const { player, boss, tier, tag } = this.info;
    const dark = !!this.info.dark;
    const low = lowFx();
    const dur = tier === 'final' ? DURATION + 900 : tier === 'mini' ? DURATION - 500 : DURATION;
    const cam = this.cameras.main;
    // Pantalla ancha: el diseño de 1920 centrado y el fondo hasta los bordes
    cam.setViewport(0, 0, LW, H).setScroll(-OFF, 0);
    // Destellos suaves: a un tercio de fuerza, como los de la partida
    cam.flashEffect.alpha = 0.34;

    const bossType = boss.types?.[0] ?? 'normal';
    const mineType = player.types?.[0] ?? 'normal';
    const tones = {
      up: { id: dark ? 'oscuro' : tier === 'final' ? 'oro' : bossType, t: dark ? SHADE : tier === 'final' ? GOLD : TYPE_RAMP[bossType] ?? TYPE_RAMP.normal },
      low: { id: mineType, t: TYPE_RAMP[mineType] ?? TYPE_RAMP.normal },
    };
    const art = (x: number, y: number, key: string) => this.add.image(x, y, key).setScale(PX);

    // Las dos mitades
    for (const side of ['low', 'up'] as const) {
      const { id, t } = tones[side];
      this.layer(side, 1).add(art(W / 2, H / 2, boardTexture(this, `vs-${side}-${id}`, () => halfPixels(side === 'up', t))));
    }
    // Rayas de velocidad: van por la diagonal, cada mitad hacia su lado
    this.lines = this.add.graphics().setDepth(1.2);
    this.streaks = low ? [] : Array.from({ length: 34 }, (_, i) => ({ side: i % 2 ? 'up' : 'low', x: Math.random() * VS_W, off: 12 + Math.random() ** 1.4 * 110, len: 30 + Math.random() * 90, v: 380 + Math.random() * 420, a: 0.14 + Math.random() * 0.2 }) as Streak);
    // Grieta de energía
    const keys = Array.from({ length: low ? 1 : CRACK_FRAMES }, (_, f) => boardTexture(this, `vs-grieta-${tones.up.id}-${tones.low.id}-${f}`, () => crackBoltPixels(f, tones.up.t, tones.low.t)));
    const crack = art(W / 2, H / 2, keys[0]).setDepth(1.5).setVisible(false);
    this.bolt = { img: crack, keys, at: 0 };
    this.middle.push(crack);
    this.time.delayedCall(SLIDE - 90, () => {
      if (this.done) return;
      crack.setVisible(true);
      if (!low) cam.flash(180, 255, 255, 255);
    });

    // Luchadores en sus peanas
    const place = (side: Side, f: Fighter, col: number, floor: number, size: number, delay: number) => {
      const front = this.layer(side, 2);
      const stand = art(sx(col), floor * PX, boardTexture(this, `vs-peana-${tones[side].id}`, () => standPixels(tones[side].t))).setOrigin(0.5, 13 / 34).setScale(PX * size);
      const img = standOnFeet(this.add.image(sx(col), floor * PX + 6, f.texture, f.frame).setFlipX(side === 'low'));
      img.texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
      img.setScale((96 * PX * size) / Math.max(img.width, img.height));
      front.add([stand, img]);
      const from = side === 'up' ? 1 : -1;
      const x = img.x;
      img.x += from * 900;
      this.tweens.add({ targets: img, x, duration: 420, delay, ease: 'Back.easeOut', easeParams: [1.1] });
      if (!low) this.tweens.add({ targets: img, y: img.y - PX * 2, duration: 620, delay: delay + 460, yoyo: true, repeat: -1, ease: 'Stepped', easeParams: [2] });
      return img;
    };
    const extra = this.info.extra ?? [];
    if (extra.length) {
      // Trío: entran uno tras otro, con un golpe de pantalla cada uno, siguiendo la diagonal
      [boss, ...extra].forEach((f, k) => {
        const col = SPOTS.boss[0] - 66 + k * 62;
        place('up', f, col, seamAt(col) - 15, 0.625, 160 + k * 340);
        if (!low) this.time.delayedCall(160 + k * 340 + 300, () => !this.done && cam.shake(140, 0.005));
      });
    } else {
      const img = place('up', boss, ...SPOTS.boss, 1, 180);
      if (dark) img.setTint(DARK_COLORS.tint);
    }
    place('low', player, ...SPOTS.player, 1, 240);
    const [bx, by] = [sx(SPOTS.boss[0]), (SPOTS.boss[1] - 40) * PX];
    if (dark) {
      // Humo morado y negro alrededor del jefe
      darkIntroSmoke(this, bx, by, 190, dur);
      if (!low) cam.flash(260, 90, 30, 140);
    }

    // Nombres en su cinta, que sale del borde de la pantalla
    const name = (side: Side, f: Fighter, y: number, sub?: string) => {
      const left = side === 'up';
      const x = left ? 110 : W - 110;
      const text = (ty: number, s: string, size: number, color: string) => this.add.text(x, ty, s, { fontFamily: FONT, fontSize: `${size}px`, fontStyle: 'bold', color }).setOrigin(left ? 0 : 1, 0.5).setStroke('#0c1022', 10).setShadow(4, 4, '#0c1022', 0, true, true);
      const title = text(sub ? y - 26 : y, capitalize(f.name), 68, '#ffffff');
      const below = sub ? [text(y + 38, sub, 32, '#ffd34d')] : [];
      const h = (sub ? 172 : 116) / PX;
      const w = Math.ceil((Math.max(title.width, ...below.map((t) => t.width)) + 110 + 124 + OFF) / PX);
      const { id, t } = tones[side];
      const back = art(left ? -OFF : W + OFF, y, boardTexture(this, `vs-cinta-${id}-${w}-${h}-${left ? 1 : 0}`, () => ribbonPixels(w, h, t, left))).setOrigin(left ? 0 : 1, 0.5);
      const away = (left ? -1 : 1) * (w * PX + 200);
      const box = this.add.container(away, 0, [back, title, ...below]).setDepth(3);
      this.ribbons.push({ box, away });
      this.tweens.add({ targets: box, x: 0, duration: 380, delay: 260, ease: 'Cubic.easeOut' });
      (left ? f.types ?? [] : []).forEach((ty, i) => {
        const g = this.add.graphics();
        pixRound(g.fillStyle(0x0c1022, 1), -84, -28, 168, 56, 12, 4);
        pixRound(g.fillStyle(typeColor(ty), 1), -80, -24, 160, 48, 12, 4);
        g.fillStyle(0xffffff, 0.35).fillRect(-68, -20, 136, 4);
        const label = this.add.text(0, 0, typeNameEs(ty), { fontFamily: FONT, fontSize: '28px', fontStyle: 'bold', color: '#ffffff' }).setOrigin(0.5).setStroke('#0c1022', 6);
        const chip = this.add.container(110 + 84 + i * 184, y + 128, [g, label]).setAlpha(0);
        box.add(chip);
        this.tweens.add({ targets: chip, alpha: 1, duration: 200, delay: 520 + i * 80 });
      });
    };
    name('up', boss, 262, this.info.subtitle);
    name('low', player, 836);

    // Cartel colgado arriba: MINIJEFE, RETO FINAL, el propio (GUARDIÁN) o el aviso de Pokémon oscuro
    const signs = [...(tier || tag ? [tag ?? (tier === 'final' ? 'RETO FINAL' : 'MINIJEFE')] : []), ...(dark ? ['¡POKÉMON OSCURO!'] : [])];
    if (signs.length) {
      const kind = dark ? 'dark' : tier === 'final' ? 'gold' : 'silver';
      const label = this.add.text(0, 60, signs.join(' · '), { fontFamily: FONT, fontSize: '44px', fontStyle: 'bold', color: tier === 'final' && !dark ? '#ffe68c' : '#ffffff' }).setOrigin(0.5).setStroke('#0c1022', 8);
      const w = Math.ceil((label.width + 110) / PX);
      const board = art(0, 0, boardTexture(this, `vs-cartel-${kind}-${w}`, () => tagPixels(w, kind))).setOrigin(0.5, 0);
      const hang = this.add.container(W / 2, -120, [board, label]).setDepth(5);
      this.middle.push(hang);
      this.tweens.add({ targets: hang, y: 0, duration: 380, delay: 320, ease: 'Bounce.easeOut' });
    }

    // «VS» que cae de golpe en el centro
    const vs = art(W / 2, H / 2, boardTexture(this, 'vs-letras', vsPixels)).setDepth(4).setAlpha(0).setScale(VS_SCALE * 3.6);
    this.middle.push(vs);
    this.tweens.add({
      targets: vs, scale: VS_SCALE, alpha: 1, duration: 240, delay: 560, ease: 'Quad.easeIn',
      onComplete: () => {
        if (this.done) return;
        sfx('boom');
        this.time.delayedCall(120, () => sfx('roar'));
        if (low) return;
        cam.flash(240, 255, 255, 255);
        cam.shake(280, 0.009);
        this.shards();
        this.tweens.add({ targets: vs, scale: VS_SCALE * 1.06, duration: 300, yoyo: true, repeat: -1, ease: 'Stepped', easeParams: [2] });
      },
    });

    // Fin solo o al saltar
    this.time.delayedCall(dur, () => this.finish());
    // Por si el juego va a pocos FPS: termina también en tiempo real. Si se salta, se quita: si no, cortaría la siguiente
    const late = window.setTimeout(() => this.finish(), dur + 1200);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => window.clearTimeout(late));
    const skipAfter = this.time.now + 350;
    const skip = () => this.time.now > skipAfter && this.finish();
    this.input.keyboard?.on('keydown', (e: KeyboardEvent) => ['Enter', ' ', 'Escape', 'Backspace'].includes(e.key) && skip());
    this.input.on('pointerdown', skip);
    this.input.gamepad?.on('down', skip);
  }

  /** Esquirlas que saltan del golpe de las letras. */
  private shards() {
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2 + Math.random() * 0.2;
      const r = 300 + Math.random() * 420;
      const size = PX * (1 + Math.floor(Math.random() * 4));
      const bit = this.add.rectangle(W / 2 + Math.cos(a) * 170, H / 2 + Math.sin(a) * 120, size, size, [0xffffff, 0xffe05c, 0xfca02c, 0xd8602c][i % 4]).setDepth(3.9);
      this.middle.push(bit);
      this.tweens.add({ targets: bit, x: W / 2 + Math.cos(a) * r, y: H / 2 + Math.sin(a) * r * 0.62 + 60, duration: 420 + Math.random() * 260, ease: 'Cubic.easeOut', onComplete: () => bit.setVisible(false) });
    }
  }

  update(_time: number, delta: number) {
    const g = this.lines;
    if (!g?.active) return;
    g.clear();
    for (const s of this.streaks) {
      const go = s.side === 'up' ? -1 : 1;
      s.x += (go * s.v * delta) / 1000;
      if (s.x < -s.len) s.x = VS_W;
      if (s.x > VS_W) s.x = -s.len;
      const x0 = Math.round(s.x);
      const y0 = Math.round(seamAt(x0) + (s.side === 'up' ? -s.off : s.off));
      g.fillStyle(0xffffff, s.a);
      for (const [x, dy, w] of streak(x0, s.len)) g.fillRect(sx(Math.round(x)), (y0 + dy) * PX, Math.ceil(w) * PX, PX);
    }
    const b = this.bolt;
    if (b && b.keys.length > 1) {
      b.at += delta;
      b.img.setTexture(b.keys[Math.floor(b.at / 64) % b.keys.length]);
    }
  }

  private finish() {
    if (this.done) return;
    this.done = true;
    // Las mitades se apartan por la diagonal y dejan ver la sala
    this.lines?.destroy();
    this.tweens.killAll();
    this.tweens.add({ targets: this.middle, alpha: 0, duration: LEAVE * 0.5 });
    for (const { box, away } of this.ribbons) this.tweens.add({ targets: box, x: away, duration: LEAVE * 0.7, ease: 'Cubic.easeIn' });
    for (const side of ['up', 'low'] as const) {
      const to = side === 'up' ? 1 : -1;
      this.tweens.add({ targets: this.sides[side], x: to * LW * 1.1, y: -to * LW * 1.1 * SLOPE, duration: LEAVE, ease: 'Cubic.easeIn' });
    }
    // Igual que goTo: si la animación va lenta, se termina igualmente
    let called = false;
    const end = () => {
      if (called) return;
      called = true;
      this.info.onDone();
    };
    this.time.delayedCall(LEAVE, end);
    window.setTimeout(end, LEAVE + 140);
  }
}
