import Phaser from 'phaser';
import { BIG_HUD as B, BIG_MIN_FONT, bigItemGrid, nextNotice, noticeParts, queueNotice, zoneAlpha, type BigZone, type Notice } from '../data/hudBig';
import type { HudRect } from '../data/hudLayout';
import { iconKey, drawPixelGrid, type IconName } from '../ui/art/icons';
import { itemIconKey } from '../ui/art/itemIcons';
import { drawMegaStoneHud, drawPowerMeterFill, drawPowerSelHud } from '../ui/art/megaFx';
import { lightOf, mixColor } from '../ui/art/hdFx';
import { TOUCH_ICONS } from '../ui/art/touchIcons';
import { drawBallIcon } from '../ui/art/worldArt';
import { fitTextBox, fitTextLine, setFitLine } from '../ui/fitText';
import { drawBox, FONT, HEX, hpColor, lowFx } from '../ui/theme';
import { TOAST_STYLE, type ToastOptions } from '../ui/toast';

/**
 * Interfaz grande de la partida (colocación en data/hudBig.ts): la sala ocupa la pantalla y esto va encima de sus paredes,
 * en las cuatro esquinas. GameScene le pasa cada fotograma lo que hay que enseñar (BigHudState) y esta clase solo repinta
 * lo que cambia. Los avisos salen de uno en uno y, en plena pelea, solo los que hacen falta.
 */

export type BigAction = 'dash' | 'parry' | 'ball' | 'form' | 'bomb' | 'potion' | 'active' | 'pause';

export interface BigPower {
  name: string;
  /** Textura de su icono (64 × 64). */
  icon: string;
  /** Tipo principal y su color (y el segundo, si es un poder fusionado). */
  type: string;
  color: number;
  color2?: number;
  /** Lo que falta de recarga: 0 = listo, 1 = recién usado. */
  left: number;
  /** Segundos que faltan. */
  secs: number;
}

export interface BigForm {
  /** Objeto que la representa, o la Mega Piedra. */
  icon: string;
  mega: boolean;
  label: string;
  state: 'used' | 'idle' | 'ready' | 'on';
  fill: number;
  color: number;
}

export interface BigHudState {
  name: string;
  progress: string;
  /** Clima, huevo, cansancio (una línea cada uno). */
  status: string[];
  foes: number;
  hp: number;
  maxHp: number;
  coins: number;
  keys: number;
  bombs: number;
  potions: number;
  adrenaline: number;
  adrenalineOn: boolean;
  /** Medidor de poder de 0 a 1, o null si no llevas nada que lo use. */
  meter: number | null;
  parry: { left: number; open: boolean; counter: boolean };
  dash: number;
  ball: 'ok' | 'cooldown' | 'done';
  form: BigForm | null;
  active: { id: string; name: string; charge: number; max: number } | null;
  powers: (BigPower | null)[];
  /** Hay enemigos delante: los objetos pasivos se apagan y los avisos sin prisa esperan. */
  fighting: boolean;
  /** Dónde está el jugador en pantalla (coordenadas del diseño), para apagar la esquina que tenga encima. */
  at: { x: number; y: number };
}

export interface BigHudHost {
  scene: Phaser.Scene;
  /**
   * Mete un objeto en `parent` (o en la capa del HUD) y lo deja a la vista de la cámara del HUD. Hay que hacerlo cada vez
   * que cambia de contenedor: al entrar en uno, la escena se lo vuelve a esconder a esa cámara.
   */
  adopt: <T extends Phaser.GameObjects.GameObject>(o: T, parent?: Phaser.GameObjects.Container) => T;
  /** Marca que el ratón está sobre el HUD (para no disparar al hacer clic). */
  over: (o: Phaser.GameObjects.Zone) => Phaser.GameObjects.Zone;
  /** Lo último que se ha usado: teclado, ratón, mando o dedo (sin teclas dibujadas). */
  device: () => string;
  /** Glifo de la tecla o el botón de cada cosa con el dispositivo en uso. */
  glyph: (a: BigAction | 'power', i?: number) => string;
  /** Dibuja un glifo centrado en (x, y). */
  drawGlyph: (x: number, y: number, name: string, h: number, maxW: number) => Phaser.GameObjects.Container;
  use: (a: BigAction, p: Phaser.Input.Pointer) => void;
  cast: (i: number) => void;
  /** Rueda del ratón sobre la forma de poder: cambiar de forma. */
  wheelForm: (d: 1 | -1) => void;
}

const INK = 0x0b1120;
const PANEL = 0x18213a;
const EDGE = 0x4a5a86;
const DIM = 0x3a4560;
const GOLD = 0xffd34d;

/** Placa del HUD: fondo oscuro casi opaco, para que se lea sobre cualquier pared, y un filo de color. */
function plate(g: Phaser.GameObjects.Graphics, r: HudRect, edge = EDGE, fill = PANEL) {
  const { x, y, w, h } = r;
  g.fillStyle(INK, 0.95).fillRect(x + 4, y, w - 8, h).fillRect(x, y + 4, w, h - 8);
  g.fillStyle(edge, 1).fillRect(x + 5, y + 3, w - 10, h - 6).fillRect(x + 3, y + 5, w - 6, h - 10);
  g.fillStyle(fill, 1).fillRect(x + 7, y + 6, w - 14, h - 12).fillRect(x + 6, y + 7, w - 12, h - 14);
}

type Txt = Phaser.GameObjects.Text;
interface Tile { g: Phaser.GameObjects.Graphics; label: Txt; secs?: Txt; icon?: Phaser.GameObjects.Image; over?: Phaser.GameObjects.Graphics; shown: string }

export class BigHud {
  private scene: Phaser.Scene;
  private zones: Record<BigZone, Phaser.GameObjects.Container>;
  private alphas: Record<BigZone, number> = { topLeft: 1, topRight: 1, bottomLeft: 1, bottomRight: 1 };
  private shown: Record<string, string> = {};
  private name: Txt;
  private progress: Txt;
  private hpG: Phaser.GameObjects.Graphics;
  private hpText: Txt;
  private hpShown = 1;
  private hpTrail = 1;
  private hpTrailAt = 0;
  private adrG: Phaser.GameObjects.Graphics;
  private adrText: Txt;
  private meterG: Phaser.GameObjects.Graphics;
  private meterText: Txt;
  private counts: { icon: Phaser.GameObjects.Image; text: Txt }[] = [];
  private status: Txt;
  private foesG: Phaser.GameObjects.Graphics;
  private foesIcon: Phaser.GameObjects.Image;
  private foesText: Txt;
  private actions: Tile[] = [];
  private formImg: Phaser.GameObjects.Image;
  private activeG: Phaser.GameObjects.Graphics;
  private activeIcon: Phaser.GameObjects.Image;
  private activeText: Txt;
  private powers: Tile[] = [];
  private items: Phaser.GameObjects.Container;
  private itemsTitle: Txt;
  private glyphs: Phaser.GameObjects.GameObject[] = [];
  private glyphSig = '';
  // Avisos
  private queue: Notice[] = [];
  private queueOpts = new Map<string, ToastOptions>();
  private notice?: { box: Phaser.GameObjects.Container; until: number; urgent: boolean };
  private tip?: Phaser.GameObjects.Container;
  private fighting = false;

  constructor(private host: BigHudHost) {
    const s = (this.scene = host.scene);
    const zone = () => host.adopt(s.add.container(0, 0));
    this.zones = { topLeft: zone(), topRight: zone(), bottomLeft: zone(), bottomRight: zone() };
    const { topLeft: TL, topRight: TR, bottomLeft: BL, bottomRight: BR } = this.zones;

    // --- Arriba a la izquierda ---
    const pauseG = this.add(TL, s.add.graphics());
    plate(pauseG, B.pause);
    pauseG.fillStyle(0xffffff, 1).fillRect(B.pause.x + 19, B.pause.y + 17, 8, 26).fillRect(B.pause.x + 33, B.pause.y + 17, 8, 26);
    this.button(TL, B.pause, 'pause');
    plate(this.add(TL, s.add.graphics()), B.hp);
    this.name = this.text(TL, B.name.x, B.name.y, 22, '#ffffff', 0);
    this.progress = this.text(TL, B.progress.x, B.progress.y, BIG_MIN_FONT, '#b8c4e0', 1);
    this.hpG = this.add(TL, s.add.graphics());
    this.hpText = this.text(TL, B.hpBar.x + B.hpBar.w / 2, B.hpBar.y + B.hpBar.h / 2, 27, '#ffffff', 0.5).setStroke('#0b1120', 6);
    this.adrG = this.add(TL, s.add.graphics());
    this.adrText = this.text(TL, B.adrenaline.x + B.adrenaline.w / 2, B.adrenaline.y + B.adrenaline.h / 2, BIG_MIN_FONT, '#ffffff', 0.5).setStroke('#0b1120', 5);
    this.meterG = this.add(TL, s.add.graphics());
    this.meterText = this.text(TL, B.meter.x + B.meter.w / 2, B.meter.y + B.meter.h / 2, BIG_MIN_FONT, '#ffffff', 0.5).setStroke('#0b1120', 5).setText('Poder');
    const countG = this.add(TL, s.add.graphics());
    (['coin', 'key', 'bomb', 'potion'] as IconName[]).forEach((id, i) => {
      const r = B.counters[i];
      const keyed = i >= 2;
      plate(countG, r);
      const y = r.y + (keyed ? 24 : r.h / 2);
      const icon = this.add(TL, s.add.image(r.x + 24, y, iconKey(id)));
      icon.setScale(Math.min(2.2, 34 / Math.max(icon.width, icon.height)));
      this.counts.push({ icon, text: this.text(TL, r.x + 44, y, 26, '#ffffff', 0) });
      if (i === 2) this.button(TL, r, 'bomb');
      if (i === 3) this.button(TL, r, 'potion');
    });
    this.status = this.text(TL, B.status.x + 2, B.status.y, BIG_MIN_FONT, '#ffe9a8', 0).setOrigin(0, 0).setStroke('#0b1120', 5).setWordWrapWidth(B.status.w, true);

    // --- Arriba a la derecha (el minimapa lo pinta GameScene con drawMap) ---
    this.foesG = this.add(TR, s.add.graphics());
    this.foesIcon = this.add(TR, s.add.image(B.foes.x + 28, B.foes.y + B.foes.h / 2, iconKey('sword')).setScale(1.8));
    this.foesText = this.text(TR, B.foes.x + 50, B.foes.y + B.foes.h / 2, 23, '#ffffff', 0);

    // --- Abajo a la izquierda ---
    this.itemsTitle = this.text(BL, B.itemsTitle.x + 2, B.itemsTitle.y + B.itemsTitle.h / 2, BIG_MIN_FONT, '#ffffff', 0).setStroke('#0b1120', 5);
    this.items = this.add(BL, s.add.container(0, 0));
    this.activeG = this.add(BL, s.add.graphics());
    this.activeIcon = this.add(BL, s.add.image(B.active.x + 60, B.active.y + 62, iconKey('pokeball')).setScale(4).setVisible(false));
    this.activeText = this.text(BL, B.active.x + B.active.w / 2, B.active.y + 122, BIG_MIN_FONT, '#ffffff', 0.5);
    this.button(BL, B.active, 'active');
    const names = ['Esquiva', 'Parry', 'Captura', ''];
    (['dash', 'parry', 'ball', 'form'] as BigAction[]).forEach((a, i) => {
      const r = B.actions[i];
      const g = this.add(BL, s.add.graphics());
      this.actions.push({ g, label: fitTextLine(this.text(BL, r.x + 56, r.y + r.h - 20, BIG_MIN_FONT, '#ffffff', 0).setText(names[i]), r.w - 66, 16), shown: '' });
      const z = this.button(BL, r, a);
      if (a === 'form') z.on('wheel', (_p: unknown, _dx: number, dy: number) => dy !== 0 && host.wheelForm(dy > 0 ? 1 : -1));
    });
    this.formImg = this.add(BL, s.add.image(B.actions[3].x + 30, B.actions[3].y + 35, iconKey('pokeball')).setScale(1.7).setVisible(false));

    // --- Abajo a la derecha ---
    B.powers.forEach((r, i) => {
      const g = this.add(BR, s.add.graphics());
      const icon = this.add(BR, s.add.image(r.x + r.h / 2 + 2, r.y + r.h / 2, iconKey('disc')).setVisible(false));
      const over = this.add(BR, s.add.graphics());
      const label = this.text(BR, r.x + r.h + 4, r.y + r.h / 2, 21, '#ffffff', 0).setLineSpacing(-4);
      const secs = this.text(BR, r.x + r.h / 2, r.y + r.h / 2, 26, '#ffffff', 0.5).setStroke('#0b1120', 7);
      this.powers.push({ g, label, secs, icon, over, shown: '' });
      const z = host.over(this.add(BR, s.add.zone(r.x + r.w / 2, r.y + r.h / 2, r.w, r.h).setInteractive({ useHandCursor: true })));
      z.on('pointerdown', (p: Phaser.Input.Pointer) => !p.rightButtonDown() && host.cast(i));
    });
  }

  private add<T extends Phaser.GameObjects.GameObject>(zone: Phaser.GameObjects.Container, o: T): T {
    return this.host.adopt(o, zone);
  }

  private text(zone: Phaser.GameObjects.Container, x: number, y: number, size: number, color: string, ox: number): Txt {
    return this.add(zone, this.scene.add.text(x, y, '', { fontFamily: FONT, fontSize: `${size}px`, fontStyle: 'bold', color }).setOrigin(ox, 0.5));
  }

  private button(zone: Phaser.GameObjects.Container, r: HudRect, a: BigAction): Phaser.GameObjects.Zone {
    const z = this.host.over(this.add(zone, this.scene.add.zone(r.x + r.w / 2, r.y + r.h / 2, r.w, r.h).setInteractive({ useHandCursor: true })));
    z.on('pointerdown', (p: Phaser.Input.Pointer) => (a === 'form' || !p.rightButtonDown()) && this.host.use(a, p));
    return z;
  }

  /** ¿Ha cambiado lo que enseña `k`? */
  private changed(k: string, v: string): boolean {
    if (this.shown[k] === v) return false;
    this.shown[k] = v;
    return true;
  }

  // --- Cada fotograma ---

  update(st: BigHudState) {
    const now = this.scene.time.now;
    this.fighting = st.fighting;
    this.fade(st);
    this.paintGlyphs(st);
    if (this.changed('name', st.name)) setFitLine(this.name, st.name, B.name.maxW, 16);
    if (this.changed('progress', st.progress)) setFitLine(this.progress, st.progress, B.progress.maxW, 16);
    this.paintHp(st, now);
    this.paintBars(st);
    [st.coins, st.keys, st.bombs, st.potions].forEach((n, i) => {
      if (this.changed(`n${i}`, String(n))) setFitLine(this.counts[i].text, String(n), 34, 14);
    });
    if (this.changed('status', st.status.join('|'))) this.status.setText(st.status.join('\n'));
    if (this.changed('foes', String(st.foes))) {
      const on = st.foes > 0;
      this.foesG.clear();
      if (on) plate(this.foesG, B.foes, 0xc8483a);
      this.foesIcon.setVisible(on);
      setFitLine(this.foesText.setVisible(on), st.foes === 1 ? 'Queda 1' : `Quedan ${st.foes}`, B.foes.w - 60, 16);
    }
    this.paintActions(st);
    this.paintActive(st);
    st.powers.forEach((p, i) => this.paintPower(i, p));
    this.stepNotices(now);
  }

  /** Última foto al acabar la partida (después ya no se actualiza): la vida a cero, sin su rastro a medias. */
  settle(st: BigHudState) {
    this.hpShown = Math.max(0, st.hp / Math.max(1, st.maxHp));
    this.hpTrail = 0;
    this.update(st);
  }

  /** Escondido mientras dura la presentación del jefe (sus bandas ocupan toda la pantalla). */
  private hidden = false;
  hide(on: boolean) {
    this.hidden = on;
    for (const z of Object.keys(this.zones) as BigZone[]) {
      this.alphas[z] = on ? 0 : 1;
      this.scene.tweens.add({ targets: this.zones[z], alpha: this.alphas[z], duration: lowFx() ? 0 : 220 });
    }
  }

  /** La esquina que tiene al jugador debajo se vuelve casi transparente, y los objetos pasivos se apagan en plena pelea. */
  private fade(st: BigHudState) {
    if (this.hidden) return;
    for (const z of Object.keys(this.zones) as BigZone[]) {
      const to = zoneAlpha(z, st.at.x, st.at.y);
      const a = this.alphas[z] + (to - this.alphas[z]) * 0.2;
      this.alphas[z] = Math.abs(to - a) < 0.01 ? to : a;
      if (this.zones[z].alpha !== this.alphas[z]) this.zones[z].setAlpha(this.alphas[z]);
    }
    const it = st.fighting ? 0.45 : 1;
    if (this.items.alpha !== it) {
      this.items.setAlpha(it);
      this.itemsTitle.setAlpha(it);
    }
  }

  private paintHp(st: BigHudState, now: number) {
    const max = Math.max(1, st.maxHp);
    const r = Math.max(0, Math.min(1, st.hp / max));
    if (r < this.hpShown) {
      if (this.hpTrail < this.hpShown) this.hpTrail = this.hpShown;
      this.hpTrailAt = now + 380;
    }
    this.hpShown = r;
    if (now > this.hpTrailAt) this.hpTrail = Math.max(r, this.hpTrail - 0.02);
    // Con poca vida late en rojo: se nota sin mirar la cifra
    const low = r > 0 && r <= 0.3;
    const pulse = low && !lowFx() ? Math.floor(now / 130) % 6 : 0;
    if (!this.changed('hp', `${r.toFixed(3)}:${this.hpTrail.toFixed(3)}:${low}:${pulse}`)) return;
    const { x, y, w, h } = B.hpBar;
    const g = this.hpG.clear();
    g.fillStyle(low && pulse < 3 ? 0xff4a3a : INK, 1).fillRect(x - 3, y, w + 6, h).fillRect(x, y - 3, w, h + 6);
    g.fillStyle(0x2a3348, 1).fillRect(x, y, w, h);
    if (this.hpTrail > r) g.fillStyle(0xfff4d6, 0.9).fillRect(x + w * r, y, w * (this.hpTrail - r), h);
    if (r > 0) {
      const bw = Math.max(4, w * r);
      g.fillStyle(hpColor(r), 1).fillRect(x, y, bw, h);
      g.fillStyle(0xffffff, 0.28).fillRect(x, y, bw, Math.round(h * 0.28));
      g.fillStyle(0x000000, 0.2).fillRect(x, y + h - 5, bw, 5);
    }
    this.hpText.setText(`${Math.max(0, Math.ceil(st.hp))}/${st.maxHp}`).setColor(low ? '#ffd0c8' : '#ffffff');
  }

  private paintBars(st: BigHudState) {
    if (this.changed('adr', `${Math.round(st.adrenaline * 60)}:${st.adrenalineOn}`)) {
      const r = B.adrenaline;
      const g = this.adrG.clear();
      plate(g, r, st.adrenalineOn ? 0xff6a3d : EDGE, 0x101828);
      if (st.adrenaline > 0) g.fillStyle(st.adrenalineOn ? 0xff3d3d : 0xe07a2a, 1).fillRect(r.x + 7, r.y + 7, Math.max(2, (r.w - 14) * st.adrenaline), r.h - 14);
      this.adrText.setText(st.adrenalineOn ? '¡Adrenalina!' : 'Adrenalina');
    }
    const full = st.meter !== null && st.meter >= 1 && !lowFx();
    if (this.changed('meter', st.meter === null ? 'no' : `${Math.round(st.meter * 60)}${full ? `:${Math.floor(this.scene.game.loop.time / 60)}` : ''}`)) {
      const r = B.meter;
      const g = this.meterG.clear();
      this.meterText.setVisible(st.meter !== null);
      if (st.meter !== null) {
        plate(g, r, st.meter >= 1 ? GOLD : EDGE, 0x101828);
        drawPowerMeterFill(g, r.x + 5, r.y + 5, r.w - 10, r.h - 10, st.meter, this.scene.game.loop.time);
      }
    }
  }

  /** Botón cuadrado: placa y, mientras recarga, un velo que baja. */
  private tile(g: Phaser.GameObjects.Graphics, r: HudRect, edge: number, left: number) {
    plate(g.clear(), r, left > 0 ? DIM : edge);
    if (left <= 0) return;
    const h = (r.h - 12) * Math.min(1, left);
    g.fillStyle(0x000000, 0.45).fillRect(r.x + 6, r.y + 6, r.w - 12, h);
    g.fillStyle(0xffffff, 0.35).fillRect(r.x + 6, r.y + 6 + h, r.w - 12, 2);
  }

  private paintActions(st: BigHudState) {
    const icon = (g: Phaser.GameObjects.Graphics, id: 'dash' | 'parry', r: HudRect) => drawPixelGrid(g, TOUCH_ICONS[id] as Parameters<typeof drawPixelGrid>[1], r.x + 12, r.y + 15, 2.7);
    const [dash, parry, ball, form] = this.actions;
    const q = (v: number) => Math.ceil(v * 24);
    if (this.changed('dash', String(q(st.dash)))) {
      this.tile(dash.g, B.actions[0], 0x3f9fe0, st.dash);
      icon(dash.g, 'dash', B.actions[0]);
      dash.label.setAlpha(st.dash > 0 ? 0.5 : 1);
    }
    const p = st.parry;
    if (this.changed('parry', `${q(p.left)}:${p.open}:${p.counter}`)) {
      const r = B.actions[1];
      this.tile(parry.g, r, p.open ? 0xffffff : p.counter ? 0xff6b3d : GOLD, p.open ? 0 : p.left);
      if (p.open || p.counter) parry.g.fillStyle(p.open ? 0xffffff : 0xff6b3d, 0.3).fillRect(r.x + 6, r.y + 6, r.w - 12, r.h - 12);
      icon(parry.g, 'parry', r);
      parry.label.setAlpha(p.left > 0 && !p.open ? 0.5 : 1);
    }
    if (this.changed('ball', st.ball)) {
      const r = B.actions[2];
      const ok = st.ball === 'ok';
      this.tile(ball.g, r, 0xe05a4a, ok ? 0 : 1);
      drawBallIcon(ball.g, r.x + 30, r.y + 35, ok ? 1 : 0.4, st.ball === 'done', 18);
      ball.label.setAlpha(ok ? 1 : 0.5);
    }
    const f = st.form;
    const anim = f && (f.state === 'ready' || f.state === 'on') && !lowFx() ? Math.floor(this.scene.game.loop.time / 80) : 0;
    if (this.changed('form', f ? `${f.icon}:${f.mega}:${f.label}:${f.state}:${Math.round(f.fill * 20)}:${anim}` : 'no')) {
      const r = B.actions[3];
      form.g.clear();
      form.label.setVisible(!!f);
      this.formImg.setVisible(false);
      if (!f) return;
      this.tile(form.g, r, f.state === 'ready' || f.state === 'on' ? f.color : EDGE, 0);
      if (f.mega) drawMegaStoneHud(form.g, r.x + 30, r.y + 35, f.state, f.fill, this.scene.game.loop.time);
      else {
        drawPowerSelHud(form.g, r.x + 30, r.y + 35, f.state, f.fill, this.scene.game.loop.time, f.color);
        this.formImg.setTexture(this.scene.textures.exists(f.icon) ? f.icon : iconKey('pokeball')).setVisible(true).setAlpha(f.state === 'used' ? 0.45 : 1);
      }
      setFitLine(form.label, f.label, r.w - 64, 14).setAlpha(f.state === 'idle' || f.state === 'used' ? 0.55 : 1);
    }
  }

  private paintActive(st: BigHudState) {
    const a = st.active;
    const ready = !!a && a.charge >= a.max;
    const beat = ready && !lowFx() ? Math.floor(this.scene.time.now / 260) % 2 : 0;
    if (!this.changed('active', a ? `${a.id}:${a.charge}/${a.max}:${beat}` : 'no')) return;
    const r = B.active;
    const g = this.activeG.clear();
    plate(g, r, ready ? (beat ? 0xffe680 : GOLD) : EDGE);
    this.activeIcon.setVisible(!!a);
    if (!a) {
      this.activeText.setPosition(r.x + r.w / 2, r.y + r.h / 2).setText('Sin objeto\nactivo').setAlign('center').setAlpha(0.6);
      return;
    }
    g.fillStyle(0x000000, 0.3).fillCircle(r.x + 60, r.y + 62, 42);
    const key = this.scene.textures.exists(itemIconKey(a.id)) ? itemIconKey(a.id) : iconKey('pokeball');
    this.activeIcon.setTexture(key).setAlpha(ready ? 1 : 0.5);
    this.activeIcon.setScale(Math.min(4, 60 / Math.max(1, this.activeIcon.width, this.activeIcon.height)));
    setFitLine(this.activeText.setPosition(r.x + r.w / 2, r.y + 122).setAlpha(1), a.name, r.w - 24, 15).setColor(ready ? '#ffe680' : '#ffffff');
    const sw = (r.w - 28) / a.max;
    for (let k = 0; k < a.max; k++) g.fillStyle(k < a.charge ? 0x3fc35a : 0x404a5c, 1).fillRect(r.x + 14 + k * sw, r.y + 142, sw - 4, 14);
  }

  private paintPower(i: number, p: BigPower | null) {
    const t = this.powers[i];
    const r = B.powers[i];
    const secs = p && p.left > 0 && p.secs >= 0.15 ? p.secs.toFixed(1).replace('.', ',') : '';
    if (!this.changed(`p${i}`, p ? `${p.name}:${p.type}:${p.color}:${p.color2 ?? ''}:${Math.ceil(p.left * 30)}:${secs}` : 'no')) return;
    if (!p) {
      plate(t.g.clear(), r, DIM);
      t.icon?.setVisible(false);
      t.over?.clear();
      t.secs?.setText('');
      t.label.setData('fitName', '').setText('Vacío').setFontSize(BIG_MIN_FONT).setY(r.y + r.h / 2).setAlpha(0.35);
      return;
    }
    const ready = p.left <= 0;
    // Ficha con degradado del color del tipo (dos si es un poder fusionado); apagada mientras recarga
    const g = t.g.clear();
    const c1 = mixColor(p.color, 0x0b0e20, ready ? 0.5 : 0.78);
    const c2 = mixColor(p.color2 ?? p.color, 0x0b0e20, ready ? 0.82 : 0.9);
    g.fillStyle(0x05060f, 0.95).fillRoundedRect(r.x, r.y, r.w, r.h, 14);
    g.fillStyle(ready ? p.color : mixColor(p.color, 0x0b0e20, 0.55), 1).fillRoundedRect(r.x + 2, r.y + 2, r.w - 4, r.h - 4, 12);
    g.fillStyle(c2, 1).fillRoundedRect(r.x + 5, r.y + 5, r.w - 10, r.h - 10, 10);
    g.fillGradientStyle(c1, c2, c1, c2, 1).fillRect(r.x + 12, r.y + 6, r.w - 24, r.h - 12);
    if (ready) g.fillStyle(0xffffff, 0.16).fillRoundedRect(r.x + 7, r.y + 6, r.w - 14, r.h * 0.32, 8);
    const size = r.h - 14;
    const cx = r.x + 9 + size / 2;
    const cy = r.y + r.h / 2;
    t.icon?.setVisible(true).setTexture(p.icon).setPosition(cx, cy).setDisplaySize(size, size).setAlpha(ready ? 1 : 0.75);
    // Recarga: sombra que se retira como un reloj encima del icono
    const ov = t.over?.clear();
    if (ov && !ready) {
      const from = -Math.PI / 2 + (1 - Math.min(1, p.left)) * Math.PI * 2;
      ov.fillStyle(0x05060f, 0.62).slice(cx, cy, size / 2, from, Math.PI * 1.5, false).fillPath();
      ov.lineStyle(3, lightOf(p.color), 1).beginPath().arc(cx, cy, size / 2 - 1, -Math.PI / 2, from, false).strokePath();
    }
    t.secs?.setPosition(cx, cy);
    t.secs?.setText(secs);
    // El nombre se encaja una vez: en una línea o en dos, sin bajar de 15 px salvo nombres larguísimos
    if (t.label.getData('fitName') !== p.name) {
      t.label.setData('fitName', p.name).setFontSize(21).setText(p.name).setY(r.y + r.h / 2);
      const long = t.label.width > r.w - r.h - 14;
      const two = long && p.name.includes(' ');
      fitTextLine(t.label.setText(two ? p.name.replace(' ', '\n') : p.name), r.w - r.h - 14, 13);
    }
    t.label.setAlpha(p.left > 0 ? 0.45 : 1);
  }

  /** Teclas o botones de cada cosa: se rehacen al cambiar de teclado a mando (o de tecla en Ajustes). */
  private paintGlyphs(st: BigHudState) {
    const h = this.host;
    const device = h.device();
    const sig = `${device === 'gamepad' || device === 'touch' ? device : 'key'}:${!!st.form}:${!!st.active}`;
    if (sig === this.glyphSig) return;
    this.glyphSig = sig;
    this.glyphs.forEach((o) => o.destroy());
    this.glyphs = [];
    if (device === 'touch') return;
    const spec: [BigZone, number, number, number, number, string | null][] = [
      ['topLeft', B.counters[2].x + 48, B.counters[2].y + 53, 22, 60, h.glyph('bomb')],
      ['topLeft', B.counters[3].x + 48, B.counters[3].y + 53, 22, 60, h.glyph('potion')],
      ['bottomLeft', B.actions[0].x + 98, B.actions[0].y + 22, 26, 84, h.glyph('dash')],
      ['bottomLeft', B.actions[1].x + 98, B.actions[1].y + 22, 26, 84, h.glyph('parry')],
      ['bottomLeft', B.actions[2].x + 98, B.actions[2].y + 22, 26, 84, h.glyph('ball')],
      ['bottomLeft', B.actions[3].x + 98, B.actions[3].y + 22, 26, 84, st.form ? h.glyph('form') : null],
      ['bottomLeft', B.active.x + 136, B.active.y + 24, 28, 74, st.active ? h.glyph('active') : null],
      ...B.powers.map((r, i): [BigZone, number, number, number, number, string | null] => ['bottomRight', r.x + 17, r.y + r.h - 15, 24, 40, h.glyph('power', i)]),
    ];
    for (const [zone, x, y, size, maxW, name] of spec) {
      if (!name) continue;
      const gl = h.drawGlyph(x, y, name, size, maxW);
      this.glyphs.push(h.adopt(gl, this.zones[zone]));
    }
  }

  /** Se han podido cambiar las teclas (Ajustes, desde la pausa): se redibujan. */
  refreshKeys() {
    this.glyphSig = '';
  }

  /** Mete en una esquina algo que pinta otro (minimapa, combo), para que se apague con ella. */
  adoptIn<T extends Phaser.GameObjects.GameObject>(zone: BigZone, o: T): T {
    return this.add(this.zones[zone], o);
  }

  // --- Objetos pasivos ---

  setItems(title: string, list: readonly { id: string; n: number; level: number }[]) {
    this.itemsTitle.setText(title);
    this.items.removeAll(true);
    const s = this.scene;
    const cells = bigItemGrid(list.length);
    list.forEach((it, k) => {
      const { x, y } = cells[k];
      const key = s.textures.exists(itemIconKey(it.id)) ? itemIconKey(it.id) : iconKey('bag');
      const img = s.add.image(x, y, key);
      img.setScale(Math.min(2.2, 34 / Math.max(1, img.width, img.height)));
      const objs: Phaser.GameObjects.GameObject[] = [s.add.circle(x, y, 20, INK, 0.6), img];
      const small = (tx: number, ty: number, text: string, color: string, o: number) =>
        objs.push(s.add.text(tx, ty, text, { fontFamily: FONT, fontSize: '17px', fontStyle: 'bold', color }).setOrigin(o, 0.5).setStroke('#0b1120', 5));
      if (it.level > 0) small(x - 20, y - 13, `+${it.level}`, '#ffcc80', 0);
      if (it.n > 1) small(x + 21, y + 13, `x${it.n}`, '#ffffff', 1);
      for (const o of objs) this.host.adopt(o, this.items);
    });
  }

  // --- Avisos (de uno en uno) y consejos, en la franja de arriba a la derecha ---

  /** Mismo uso que ToastStack.show: la primera línea es el título. */
  show(text: string, o: ToastOptions = {}) {
    const urgent = o.kind === 'danger' || o.kind === 'warning';
    this.queueOpts.set(text, o);
    this.queue = queueNotice(this.queue, { text, urgent, at: this.scene.time.now });
    // Uno con prisa no espera a que se vaya el que hay
    if (urgent && this.notice && !this.notice.urgent) this.notice.until = Math.min(this.notice.until, this.scene.time.now + 150);
  }

  clear() {
    this.queue = [];
    this.queueOpts.clear();
    this.notice?.box.destroy();
    this.notice = undefined;
  }

  /** Como en ToastStack; aquí el sitio de los avisos es fijo. */
  setTop(_y: number) {}

  private stepNotices(now: number) {
    if (this.notice) {
      if (now < this.notice.until) return;
      const { box } = this.notice;
      this.notice = undefined;
      this.scene.tweens.add({ targets: box, y: -90, alpha: 0, duration: lowFx() ? 0 : 160, ease: 'Quad.easeIn', onComplete: () => box.destroy() });
    }
    const i = nextNotice(this.queue, this.fighting, now);
    if (i < 0) {
      if (this.tip && !this.tip.visible) this.tip.setVisible(true);
      return;
    }
    const [n] = this.queue.splice(i, 1);
    const o = this.queueOpts.get(n.text) ?? {};
    this.queueOpts.delete(n.text);
    this.tip?.setVisible(false);
    const style = TOAST_STYLE[o.kind ?? 'info'];
    const { title, body } = noticeParts(n.text);
    const box = this.card(title, body, '#' + style.color.toString(16).padStart(6, '0'), style.color, o.icon ?? style.icon, o.tint, B.notice.w - 24);
    this.notice = { box, urgent: n.urgent, until: now + (o.ms ?? Math.min(4500, 1900 + n.text.length * 28)) };
    if (!lowFx()) {
      box.setY(-90);
      this.scene.tweens.add({ targets: box, y: 0, duration: 200, ease: 'Back.easeOut' });
    }
  }

  /** Tarjeta clara con icono, título grande y texto; crece hacia abajo solo si el texto no cabe en la franja. */
  private card(title: string, body: string, color: string, strip: number, icon: IconName | null, tint: number | undefined, w: number): Phaser.GameObjects.Container {
    const s = this.scene;
    const r = B.notice;
    const tx = r.x + (icon ? 66 : 24);
    const tw = r.x + w - tx;
    const head = fitTextLine(s.add.text(tx, r.y + 8, title, { fontFamily: FONT, fontSize: '25px', fontStyle: 'bold', color }), tw, 18);
    const top = title ? 38 : 12;
    const text = s.add.text(tx, r.y + (body ? top : 0), body, { fontFamily: FONT, fontSize: '20px', color: HEX.text, lineSpacing: -2 });
    let h = r.h;
    if (body) {
      // Una línea si cabe con letra de 17 o más; si no, las que hagan falta (hasta 4)
      if (!body.includes('\n')) while (text.width > tw && parseInt(String(text.style.fontSize), 10) > 17) text.setFontSize(parseInt(String(text.style.fontSize), 10) - 1);
      if (body.includes('\n') || text.width > tw) fitTextBox(text.setFontSize(19), tw, 92, 16);
      h = Math.max(r.h, top + text.height + 12);
      if (!title) text.setY(r.y + (h - text.height) / 2);
    } else head.setY(r.y + (r.h - head.height) / 2);
    const g = drawBox(s.add.graphics(), r.x, r.y, r.w, h, { radius: 12 });
    g.fillStyle(strip, 1).fillRect(r.x + 8, r.y + 10, 8, h - 20);
    const parts: Phaser.GameObjects.GameObject[] = [g];
    if (icon) {
      const img = s.add.image(r.x + 41, r.y + h / 2, iconKey(icon)).setScale(2.3);
      if (tint !== undefined) img.setTint(tint);
      parts.push(img);
    }
    parts.push(head, text);
    const box = this.host.adopt(s.add.container(0, 0), this.zones.topRight);
    for (const o of parts) this.host.adopt(o, box);
    return box;
  }

  /** Consejo del tutorial en el mismo sitio (se esconde mientras sale un aviso). Devuelve su caja, para cerrarlo. */
  showTip(title: string, body: string, labels: { ok: string; off: string }, close: (all: boolean) => void): Phaser.GameObjects.Container {
    const s = this.scene;
    const r = B.notice;
    const btnW = 176;
    const box = this.card(title, body, '#b8860b', 0xe0a800, null, undefined, r.w - btnW - 10);
    const button = (y: number, label: string, all: boolean) => {
      const b = fitTextLine(s.add.text(r.x + r.w - 18, y, label, { fontFamily: FONT, fontSize: '20px', fontStyle: 'bold', color: '#b8860b' }).setOrigin(1, 0.5), btnW, 14);
      b.setInteractive({ useHandCursor: true });
      b.on('pointerover', () => b.setColor(HEX.text));
      b.on('pointerout', () => b.setColor('#b8860b'));
      b.on('pointerdown', (_p: unknown, _x: unknown, _y: unknown, ev: Phaser.Types.Input.EventData) => {
        ev?.stopPropagation?.();
        close(all);
      });
      this.host.adopt(b, box);
    };
    button(r.y + 22, labels.ok, false);
    button(r.y + 49, labels.off, true);
    this.tip = box;
    box.once(Phaser.GameObjects.Events.DESTROY, () => this.tip === box && (this.tip = undefined));
    if (this.notice) box.setVisible(false);
    return box;
  }

  /** Destino en pantalla de lo recogido, para que vuele hasta su contador (y el texto que da el saltito). */
  target(kind: 'coin' | 'key' | 'bomb' | 'potion' | 'hp' | 'power' | 'active' | 'item'): { x: number; y: number; text?: Txt } {
    const k = ['coin', 'key', 'bomb', 'potion'].indexOf(kind);
    if (k >= 0) return { x: this.counts[k].icon.x, y: this.counts[k].icon.y, text: this.counts[k].text };
    const r = kind === 'hp' ? B.hpBar : kind === 'power' ? B.powers[1] : kind === 'active' ? B.active : B.items;
    return { x: r.x + r.w / 2, y: r.y + r.h / 2, text: kind === 'hp' ? this.hpText : undefined };
  }
}
