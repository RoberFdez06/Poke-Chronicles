import Phaser from 'phaser';
import { BIG_HUD as B, BIG_MIN_FONT, BIG_W, bigItemGrid, itemRadius, nextNotice, noticeParts, onRound, queueNotice, zoneAlpha, type BigZone, type Notice } from '../data/hudBig';
import type { HudRect } from '../data/hudLayout';
import { iconKey, drawPixelGrid, type IconName } from '../ui/art/icons';
import { itemIconKey } from '../ui/art/itemIcons';
import { roundButton, roundFlash, roundIcon, roundVeil } from '../ui/art/roundButton';
import { drawMegaStoneHud, drawPowerMeterFill, drawPowerSelHud } from '../ui/art/megaFx';
import { addHabitat } from '../ui/art/habitat';
import { gauge, metalPanel, socket, STEEL_EDGE } from '../ui/art/skillArt';
import { standOnFeet, visibleHeight } from '../ui/art/shadow';
import { lightOf } from '../ui/art/tint';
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

export type BigAction = 'dash' | 'parry' | 'ball' | 'form' | 'bomb' | 'potion' | 'active' | 'pause' | 'use';

export interface BigPower {
  name: string;
  /** Textura de su icono. */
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
  /** Hay que elegir cuál: el botón sirve aunque no haya ninguna lista. */
  pick?: boolean;
  state: 'used' | 'idle' | 'ready' | 'on';
  fill: number;
  color: number;
}

export interface BigHudState {
  name: string;
  /** Textura de frente y tipo principal, para el retrato. */
  face: string;
  type: string;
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
  /** Hay cerca un enemigo que se puede capturar. */
  prey: boolean;
  form: BigForm | null;
  active: { id: string; name: string; charge: number; max: number } | null;
  powers: (BigPower | null)[];
  /** Con dedos: hay algo al lado que se puede usar. */
  canUse: boolean;
  /** Hay enemigos delante: los objetos pasivos se apagan y los avisos sin prisa esperan. */
  fighting: boolean;
  /** Dónde está el jugador en pantalla (coordenadas del diseño), para apagar la esquina que tenga encima. */
  at: { x: number; y: number };
  /** Con dedos: dónde están los enemigos, para que los botones no los escondan. */
  foesAt: { x: number; y: number }[];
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
const EDGE = STEEL_EDGE;
const DIM = 0x4a5474;
const GOLD = 0xffd34d;

/** Placa del HUD: el mismo metal que los poderes, del color que se le diga (acero si no). */
function plate(g: Phaser.GameObjects.Graphics, r: HudRect, edge = EDGE, on = false) {
  metalPanel(g, r.x + 3, r.y + 3, r.w - 6, r.h - 6, edge, on);
}

type Txt = Phaser.GameObjects.Text;
/** Lado de la casilla de los iconos de los botones con dedos (13 × 13), según lo grande que sea el botón. */
const cellOf = (r: HudRect): number => Math.max(3, Math.floor((r.w * 0.58) / 13));

interface Tile { g: Phaser.GameObjects.Graphics; label: Txt; secs?: Txt; icon?: Phaser.GameObjects.Image; over?: Phaser.GameObjects.Graphics; shown: string }

export class BigHud {
  private scene: Phaser.Scene;
  private zones: Record<BigZone, Phaser.GameObjects.Container>;
  private alphas: Record<BigZone, number> = { topLeft: 1, topRight: 1, bottomLeft: 1, bottomRight: 1 };
  private shown: Record<string, string> = {};
  private name: Txt;
  private progress: Txt;
  private face: Phaser.GameObjects.Container;
  private faceG: Phaser.GameObjects.Graphics;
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
  /** El aro de la forma de poder: con dedos crece con su botón. */
  private formG: Phaser.GameObjects.Graphics;
  private activeG: Phaser.GameObjects.Graphics;
  private activeIcon: Phaser.GameObjects.Image;
  private powers: Tile[] = [];
  private items: Phaser.GameObjects.Container;
  private itemsTitle: Txt;
  /** Con dedos: el botón de usar, y el brillo de lo que se acaba de tocar. */
  private useG?: Phaser.GameObjects.Graphics;
  private countG: Phaser.GameObjects.Graphics[];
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
    const [px, py, u] = [B.pause.x + B.pause.w / 2, B.pause.y + B.pause.h / 2, B.pause.h >= 100 ? 1.7 : 1];
    const bar = (c: number, x: number, y: number, w: number, h: number) => pauseG.fillStyle(c, 1).fillRect(px + x * u, py + y * u, w * u, h * u);
    for (const x of [-12, 3]) {
      bar(INK, x - 1, -13, 12, 30);
      bar(0xffffff, x, -15, 9, 27);
      bar(0xa8b8e8, x, 9, 9, 3);
    }
    this.button(TL, B.pause, 'pause');
    plate(this.add(TL, s.add.graphics()), B.hp);
    this.faceG = this.add(TL, s.add.graphics());
    this.face = this.add(TL, s.add.container(B.portrait.x + B.portrait.w / 2, B.portrait.y + B.portrait.h / 2));
    this.name = this.text(TL, B.name.x, B.name.y, 22, '#ffffff', 0).setStroke('#0b1120', 4);
    this.progress = this.text(TL, B.progress.x, B.progress.y, BIG_MIN_FONT, '#c8d4f8', 1).setStroke('#0b1120', 4);
    this.hpG = this.add(TL, s.add.graphics());
    this.hpText = this.text(TL, B.hpBar.x + B.hpBar.w / 2, B.hpBar.y + B.hpBar.h / 2, 25, '#ffffff', 0.5).setStroke('#0b1120', 6);
    this.adrG = this.add(TL, s.add.graphics());
    this.adrText = this.text(TL, B.adrenaline.x + B.adrenaline.w / 2, B.adrenaline.y + B.adrenaline.h / 2, BIG_MIN_FONT, '#ffffff', 0.5).setStroke('#0b1120', 5);
    this.meterG = this.add(TL, s.add.graphics());
    this.meterText = this.text(TL, B.meter.x + B.meter.w / 2, B.meter.y + B.meter.h / 2, BIG_MIN_FONT, '#ffffff', 0.5).setStroke('#0b1120', 5).setText('Poder');
    this.countG = B.counters.slice(2).map((r) => this.add(B.touch ? this.side(r) : TL, s.add.graphics()));
    const chips = this.add(TL, s.add.graphics());
    (['coin', 'key', 'bomb', 'potion'] as IconName[]).forEach((id, i) => {
      const r = B.counters[i];
      const keyed = i >= 2;
      const zone = keyed && B.touch ? this.side(r) : TL;
      if (!(keyed && B.touch)) plate(chips, r);
      const y = r.y + (keyed ? 24 : r.h / 2);
      const icon = this.add(zone, s.add.image(r.x + (B.touch ? 30 : 22), y, iconKey(id)));
      icon.setScale(Math.min(2.2, (B.touch ? 34 : 28) / Math.max(icon.width, icon.height)));
      const text = this.text(zone, r.x + (B.touch ? 54 : 39), y, B.touch ? 26 : 23, '#ffffff', 0);
      // Con dedos, bomba y poción son botones: el dibujo en medio (lo pinta paintCounts) y la cuenta en la esquina
      if (keyed && B.touch) {
        icon.setVisible(false).setPosition(r.x + r.w / 2, r.y + r.h / 2);
        text.setOrigin(0.5, 0.5).setPosition(r.x + r.w * 0.84, r.y + r.h * 0.84).setStroke('#0b1120', 8);
      }
      this.counts.push({ icon, text });
      if (i === 2) this.button(zone, r, 'bomb');
      if (i === 3) this.button(zone, r, 'potion');
    });
    this.status = this.text(TL, B.status.x + 2, B.status.y, BIG_MIN_FONT, '#ffe9a8', 0).setOrigin(0, 0).setStroke('#0b1120', 5).setWordWrapWidth(B.status.w, true);

    // --- Arriba a la derecha (el minimapa lo pinta GameScene con drawMap) ---
    this.foesG = this.add(TR, s.add.graphics());
    this.foesIcon = this.add(TR, s.add.image(B.foes.x + 25, B.foes.y + B.foes.h / 2, iconKey('sword')).setScale(1.8));
    this.foesText = this.text(TR, B.foes.x + 44, B.foes.y + B.foes.h / 2, 21, '#ffffff', 0);

    // --- Abajo a la izquierda ---
    this.itemsTitle = this.text(BL, B.itemsTitle.x + 2, B.itemsTitle.y + B.itemsTitle.h / 2, BIG_MIN_FONT, '#ffffff', 0).setStroke('#0b1120', 5);
    this.items = this.add(BL, s.add.container(0, 0));
    this.activeG = this.add(BL, s.add.graphics());
    this.activeIcon = this.add(BL, s.add.image(B.active.x + 60, B.active.y + 62, iconKey('pokeball')).setScale(4).setVisible(false));
    this.button(BL, B.active, 'active');
    if (B.use) {
      this.useG = this.add(this.side(B.use), s.add.graphics()).setVisible(false);
      this.tile(this.useG, B.use, 0x3fbf6a, 0);
      this.pixIcon(this.useG, 'use', B.use);
      this.button(this.side(B.use), B.use, 'use');
    }
    const names = ['Esquiva', 'Parry', 'Captura', ''];
    (['dash', 'parry', 'ball', 'form'] as BigAction[]).forEach((a, i) => {
      const r = B.actions[i];
      const zone = this.side(r);
      const g = this.add(zone, s.add.graphics());
      this.actions.push({ g, label: fitTextLine(this.text(zone, r.x + 56, r.y + r.h - 20, BIG_MIN_FONT, '#ffffff', 0).setText(names[i]), r.w - 66, 16).setVisible(!B.touch), shown: '' });
      const z = this.button(zone, r, a);
      if (a === 'form') z.on('wheel', (_p: unknown, _dx: number, dy: number) => dy !== 0 && host.wheelForm(dy > 0 ? 1 : -1));
    });
    const f = this.at(B.actions[3]);
    // En un móvil alargado las del pulgar izquierdo están a la derecha y se apagan con las suyas
    this.formG = this.add(this.side(B.actions[3]), s.add.graphics());
    this.formImg = this.add(this.side(B.actions[3]), s.add.image(f.x, f.y, iconKey('pokeball')).setScale(1.7 * f.k).setVisible(false));

    // --- Abajo a la derecha ---
    if (B.attack) {
      this.attackG = this.add(BR, s.add.graphics());
      this.attackImg = this.add(BR, s.add.image(B.attack.x + B.attack.w / 2, B.attack.y + B.attack.h / 2, iconKey('sword')));
    }
    B.powers.forEach((r, i) => {
      const g = this.add(BR, s.add.graphics());
      const icon = this.add(BR, s.add.image(r.x + r.h / 2 + 2, r.y + r.h / 2, iconKey('disc')).setVisible(false));
      const over = this.add(BR, s.add.graphics());
      const label = this.text(BR, r.x + r.h + 4, r.y + r.h / 2, 21, '#ffffff', 0).setLineSpacing(-4).setVisible(!B.touch);
      const secs = this.text(BR, r.x + r.h / 2, r.y + r.h / 2, 26, '#ffffff', 0.5).setStroke('#0b1120', 7);
      this.powers.push({ g, label, secs, icon, over, shown: '' });
      // Con dedos los lleva ui/touchControls.ts: se arrastran para apuntar
      if (B.touch) return;
      const z = host.over(this.add(BR, s.add.zone(r.x + r.w / 2, r.y + r.h / 2, r.w, r.h).setInteractive({ useHandCursor: true })));
      z.on('pointerdown', (p: Phaser.Input.Pointer) => {
        if (!p.rightButtonDown()) host.cast(i);
      });
    });
  }

  /** Esquina de abajo a la que pertenece un botón. */
  private side(r: HudRect): Phaser.GameObjects.Container {
    return B.touch && r.x > BIG_W / 2 ? this.zones.bottomRight : this.zones.bottomLeft;
  }

  private add<T extends Phaser.GameObjects.GameObject>(zone: Phaser.GameObjects.Container, o: T): T {
    return this.host.adopt(o, zone);
  }

  private text(zone: Phaser.GameObjects.Container, x: number, y: number, size: number, color: string, ox: number): Txt {
    return this.add(zone, this.scene.add.text(x, y, '', { fontFamily: FONT, fontSize: `${Math.round(size * B.font)}px`, fontStyle: 'bold', color }).setOrigin(ox, 0.5));
  }

  /** Centro del dibujo de un botón y cuánto crece: a la izquierda de su nombre, o en medio y más grande con dedos. */
  private at(r: HudRect): { x: number; y: number; k: number } {
    return B.touch ? { x: r.x + r.w / 2, y: r.y + r.h / 2, k: r.w / 66 } : { x: r.x + 30, y: r.y + 35, k: 1 };
  }

  /** Icono de los botones táctiles, en medio de su cuadro. */
  private pixIcon(g: Phaser.GameObjects.Graphics, id: keyof typeof TOUCH_ICONS, r: HudRect) {
    const icon = TOUCH_ICONS[id];
    const c = cellOf(r);
    drawPixelGrid(g, icon as Parameters<typeof drawPixelGrid>[1], Math.round(r.x + (r.w - icon.rows[0].length * c) / 2), Math.round(r.y + (r.h - icon.rows.length * c) / 2), c);
  }

  /** Con dedos, el botón que se toca se enciende un momento (el dedo tapa casi todo lo demás). */
  private press(zone: Phaser.GameObjects.Container, r: HudRect) {
    if (!B.touch) return;
    const g = this.add(zone, this.scene.add.graphics());
    roundFlash(g, r);
    this.scene.tweens.add({ targets: g, alpha: 0, duration: 190, onComplete: () => g.destroy() });
  }

  private button(zone: Phaser.GameObjects.Container, r: HudRect, a: BigAction): Phaser.GameObjects.Zone {
    const z = this.host.over(this.add(zone, this.scene.add.zone(r.x + r.w / 2, r.y + r.h / 2, r.w, r.h)));
    // Con dedos, el botón es redondo y perdona un poco alrededor
    if (B.touch && a !== 'pause') z.setInteractive(new Phaser.Geom.Circle(r.w / 2, r.h / 2, r.w / 2 + 8), Phaser.Geom.Circle.Contains);
    else z.setInteractive({ useHandCursor: true });
    z.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (a !== 'form' && p.rightButtonDown()) return;
      if ((a === 'use' && !this.useG?.visible) || this.off.has(r)) return;
      this.press(zone, r);
      this.host.use(a, p);
    });
    return z;
  }

  /** ¿Ha cambiado lo que enseña `k`? */
  private changed(k: string, v: string): boolean {
    if (this.shown[k] === v) return false;
    this.shown[k] = v;
    return true;
  }

  /** Con dedos, lo que ahora no sirve (sin pociones, sin objeto activo, ranura vacía…) no se dibuja ni estorba al dedo. */
  private off = new Set<HudRect>();
  private serve(r: HudRect, on: boolean, ...objs: (Phaser.GameObjects.Components.Visible | undefined)[]) {
    if (!B.touch) return;
    if (on) this.off.delete(r);
    else this.off.add(r);
    for (const o of objs) o?.setVisible(on);
  }

  private attackG?: Phaser.GameObjects.Graphics;
  private attackImg?: Phaser.GameObjects.Image;

  /** Botón de atacar: el disparo de tu Pokémon, que sigue al dedo al apuntar (`x`, `y`: de -1 a 1). */
  attack(o: { icon: string; color: number; held: boolean; x: number; y: number; angle: number }) {
    const r = B.attack;
    if (!r || !this.attackG || !this.attackImg) return;
    if (this.changed('attack', `${o.color}:${o.held}`)) roundButton(this.attackG, r, o.color, { on: o.held });
    if (this.changed('attackIcon', o.icon)) {
      this.attackImg.setTexture(o.icon);
      this.attackImg.setScale(Math.max(1, Math.round(((r.w * 0.9) / Math.max(1, this.attackImg.width, this.attackImg.height)) * 2) / 2));
    }
    const reach = r.w * 0.24;
    this.attackImg.setPosition(r.x + r.w / 2 + o.x * reach, r.y + r.h / 2 + o.y * reach).setRotation(o.angle);
  }

  /** La colocación que se está usando. */
  get layout() {
    return B;
  }

  /** Qué ranura de poder hay en (x, y), o -1. */
  powerAt(x: number, y: number): number {
    return B.powers.findIndex((r) => !this.off.has(r) && onRound(r, x, y, 10));
  }

  /** Brillo de la ranura que se toca. */
  pressPower(i: number) {
    this.press(this.zones.bottomRight, B.powers[i]);
  }

  /** Botones que se pueden tocar ahora mismo (los poderes y atacar van aparte: ui/touchControls.ts). */
  buttons(): HudRect[] {
    return [B.pause, B.active, B.counters[2], B.counters[3], ...B.actions, ...(B.use && this.useG?.visible ? [B.use] : [])].filter((r) => !this.off.has(r));
  }

  // --- Cada fotograma ---

  update(st: BigHudState) {
    const now = this.scene.time.now;
    this.fighting = st.fighting;
    this.fade(st);
    this.paintGlyphs(st);
    if (this.changed('name', st.name)) setFitLine(this.name, st.name, B.name.maxW, 16);
    if (this.changed('progress', st.progress)) setFitLine(this.progress, st.progress, B.progress.maxW, 16);
    this.paintFace(st);
    this.paintHp(st, now);
    this.paintBars(st);
    [st.coins, st.keys, st.bombs, st.potions].forEach((n, i) => {
      if (this.changed(`n${i}`, String(n))) setFitLine(this.counts[i].text, String(n), B.touch ? B.counters[i].w - 66 : B.counters[i].w - 46, 12);
    });
    if (B.touch) this.paintCounts(st);
    this.useG?.setVisible(st.canUse);
    if (this.changed('status', st.status.join('|'))) this.status.setText(st.status.join('\n'));
    if (this.changed('foes', String(st.foes))) {
      const on = st.foes > 0;
      this.foesG.clear();
      if (on) plate(this.foesG, B.foes, 0xe0483a);
      this.foesIcon.setVisible(on);
      setFitLine(this.foesText.setVisible(on), st.foes === 1 ? 'Queda 1' : `Quedan ${st.foes}`, B.foes.w - 54, 14);
    }
    this.paintActions(st);
    this.paintActive(st);
    st.powers.forEach((p, i) => this.paintPower(i, p));
    this.stepNotices(now);
  }

  /** Bomba y poción con dedos: botones que se apagan si no queda ninguna. */
  private paintCounts(st: BigHudState) {
    if (!this.changed('counts', `${st.bombs > 0}:${st.potions > 0}`)) return;
    ([['bomb', st.bombs, 0xe05a4a], ['potion', st.potions, 0xa85ae0]] as const).forEach(([id, n, color], k) => {
      const r = B.counters[2 + k];
      const g = this.countG[k].clear();
      this.serve(r, n > 0, this.counts[2 + k].text);
      if (n <= 0) return;
      roundButton(g, r, color);
      this.pixIcon(g, id, r);
    });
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
      const under = (z === 'bottomLeft' || z === 'bottomRight') && st.foesAt.some((f) => zoneAlpha(z, f.x, f.y, 0) < 1);
      const to = Math.min(zoneAlpha(z, st.at.x, st.at.y), under ? 0.6 : B.touch && z === 'bottomRight' ? 0.92 : 1);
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

  /** Retrato: tu Pokémon en el paisaje de su tipo. Se rehace al evolucionar o cambiar de forma. */
  private paintFace(st: BigHudState) {
    const s = this.scene;
    if (!s.textures.exists(st.face) || !this.changed('face', `${st.face}:${st.type}`)) return;
    this.face.removeAll(true);
    const { w, h } = B.portrait;
    const [iw, ih] = [w - 18, h - 18];
    const mon = standOnFeet(s.add.image(0, ih / 2 - 3, st.face));
    // A tamaño entero o medio: nunca más alto que la ventana, salvo las orejas o los cuernos, que asoman un poco
    const tall = visibleHeight(mon.setScale(1));
    mon.setScale(Math.max(1, Math.min(2, Math.floor((ih + 4) / Math.max(1, tall)))) * (tall > ih + 6 ? (ih + 6) / tall : 1));
    for (const o of [...addHabitat(s, 0, 0, iw, ih, st.type, { ground: 0.6, shadow: 44 }), mon]) this.host.adopt(o, this.face);
  }

  /** Golpe: el retrato da un respingo y se enciende en blanco. */
  private hitFace() {
    const mon = this.face.list[this.face.list.length - 1] as Phaser.GameObjects.Image | undefined;
    if (!mon || lowFx()) return;
    mon.setTintFill(0xffffff);
    this.scene.time.delayedCall(90, () => mon.active && mon.clearTint());
    this.scene.tweens.killTweensOf(this.face);
    this.face.x = B.portrait.x + B.portrait.w / 2;
    this.scene.tweens.add({ targets: this.face, x: this.face.x + 5, duration: 45, yoyo: true, repeat: 2 });
  }

  private paintHp(st: BigHudState, now: number) {
    const max = Math.max(1, st.maxHp);
    const r = Math.max(0, Math.min(1, st.hp / max));
    if (r < this.hpShown - 0.004) this.hitFace();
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
    const hurt = low && pulse < 3;
    gauge(this.hpG.clear(), x, y, w, h, r, hpColor(r), { ghost: this.hpTrail, ticks: 10, edge: hurt ? 0xff4a3a : undefined });
    if (this.changed('hurt', String(hurt))) plate(this.faceG.clear(), B.portrait, hurt ? 0xff4a3a : GOLD);
    this.hpText.setText(`${Math.max(0, Math.ceil(st.hp))}/${st.maxHp}`).setColor(low ? '#ffd0c8' : '#ffffff');
  }

  private paintBars(st: BigHudState) {
    if (this.changed('adr', `${Math.round(st.adrenaline * 60)}:${st.adrenalineOn}`)) {
      const r = B.adrenaline;
      gauge(this.adrG.clear(), r.x + 9, r.y + 8, r.w - 18, r.h - 17, st.adrenaline, st.adrenalineOn ? 0xff3d3d : 0xff8a2a, { ticks: 4, edge: st.adrenalineOn ? 0xff8a3d : undefined });
      this.adrText.setText(st.adrenalineOn ? '¡Adrenalina!' : 'Adrenalina');
    }
    const full = st.meter !== null && st.meter >= 1 && !lowFx();
    if (this.changed('meter', st.meter === null ? 'no' : `${Math.round(st.meter * 60)}${full ? `:${Math.floor(this.scene.game.loop.time / 60)}` : ''}`)) {
      const r = B.meter;
      const g = this.meterG.clear();
      this.meterText.setVisible(st.meter !== null);
      if (st.meter !== null) {
        gauge(g, r.x + 9, r.y + 8, r.w - 18, r.h - 17, 0, GOLD, { edge: st.meter >= 1 ? GOLD : undefined });
        drawPowerMeterFill(g, r.x + 7, r.y + 6, r.w - 14, r.h - 13, st.meter, this.scene.game.loop.time);
      }
    }
  }

  /** Botón: placa y, mientras recarga, un velo que baja (con dedos, redondo y con un aro que se llena). */
  private tile(g: Phaser.GameObjects.Graphics, r: HudRect, edge: number, left: number, on = false) {
    if (B.touch) return roundButton(g, r, edge, { left, on });
    plate(g.clear(), r, left > 0 ? DIM : edge);
    if (left <= 0) return;
    const h = Math.round(((r.h - 18) * Math.min(1, left)) / 3) * 3;
    g.fillStyle(0x05060f, 0.5).fillRect(r.x + 9, r.y + 9, r.w - 18, h);
    g.fillStyle(lightOf(edge), 0.8).fillRect(r.x + 9, r.y + 9 + Math.max(0, h - 3), r.w - 18, 3);
  }

  private paintActions(st: BigHudState) {
    const icon = (g: Phaser.GameObjects.Graphics, id: 'dash' | 'parry', r: HudRect) => (B.touch ? this.pixIcon(g, id, r) : drawPixelGrid(g, TOUCH_ICONS[id] as Parameters<typeof drawPixelGrid>[1], r.x + 12, r.y + 15, 2.7));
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
      this.tile(parry.g, r, p.open ? 0xffffff : p.counter ? 0xff6b3d : GOLD, p.open ? 0 : p.left, p.open || p.counter);
      if (!B.touch && (p.open || p.counter)) parry.g.fillStyle(p.open ? 0xffffff : 0xff6b3d, 0.3).fillRect(r.x + 6, r.y + 6, r.w - 12, r.h - 12);
      icon(parry.g, 'parry', r);
      parry.label.setAlpha(p.left > 0 && !p.open ? 0.5 : 1);
    }
    if (this.changed('ball', `${st.ball}:${B.touch && st.prey}`)) {
      const r = B.actions[2];
      const ok = st.ball === 'ok';
      // Con dedos solo sale cuando hay alguien a quien capturar
      this.serve(r, st.ball !== 'done' && st.prey, ball.g);
      this.tile(ball.g, r, 0xe05a4a, ok ? 0 : 1);
      const c = this.at(r);
      drawBallIcon(ball.g, c.x, c.y, ok ? 1 : 0.4, st.ball === 'done', 18 * c.k);
      ball.label.setAlpha(ok ? 1 : 0.5);
    }
    const f = st.form;
    const anim = f && (f.state === 'ready' || f.state === 'on') && !lowFx() ? Math.floor(this.scene.game.loop.time / 80) : 0;
    if (this.changed('form', f ? `${f.icon}:${f.mega}:${f.label}:${f.state}:${Math.round(f.fill * 20)}:${anim}` : 'no')) {
      const r = B.actions[3];
      form.g.clear();
      // Sin poder usarla todavía, el botón solo estorba
      this.formG.clear();
      const useful = !!f && (f.state === 'ready' || f.state === 'on' || !!f.pick);
      this.serve(r, useful);
      if (B.touch && !useful) return void form.label.setVisible(false), void this.formImg.setVisible(false);
      form.label.setVisible(!!f && !B.touch);
      this.formImg.setVisible(false);
      if (!f) return;
      this.tile(form.g, r, f.state === 'ready' || f.state === 'on' ? f.color : EDGE, 0, f.state === 'ready' || f.state === 'on');
      const c = this.at(r);
      this.formG.setPosition(c.x, c.y).setScale(B.touch ? c.k * 1.3 : 1);
      if (f.mega) drawMegaStoneHud(this.formG, 0, 0, f.state, f.fill, this.scene.game.loop.time);
      else {
        drawPowerSelHud(this.formG, 0, 0, f.state, f.fill, this.scene.game.loop.time, f.color);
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
    this.activeIcon.setVisible(!!a);
    this.serve(r, !!a);
    if (B.touch) return a ? this.paintActiveRound(g, a, ready, !!beat) : undefined;
    plate(g, r, ready ? GOLD : EDGE, ready && !!beat);
    this.paintActiveBox(g, a, ready);
  }

  /** Con dedos: su dibujo en medio y el aro hace de cargas. */
  private paintActiveRound(g: Phaser.GameObjects.Graphics, a: NonNullable<BigHudState['active']>, ready: boolean, beat: boolean) {
    const r = B.active;
    roundButton(g, r, GOLD, { left: ready ? 0 : Math.max(0.02, 1 - a.charge / Math.max(1, a.max)), on: beat });
    this.activeIcon.setTexture(this.scene.textures.exists(itemIconKey(a.id)) ? itemIconKey(a.id) : iconKey('pokeball')).setAlpha(ready ? 1 : 0.5).setPosition(r.x + r.w / 2, r.y + r.h / 2);
    this.activeIcon.setScale(Math.min(4, (r.w * 0.5) / Math.max(1, this.activeIcon.width, this.activeIcon.height)));
  }

  /** Su dibujo en medio y las cargas debajo; sin objeto, la estrella apagada. */
  private paintActiveBox(g: Phaser.GameObjects.Graphics, a: BigHudState['active'], ready: boolean) {
    const r = B.active;
    if (!a) {
      this.pixIcon(g, 'active', r);
      g.fillStyle(0x0b1120, 0.7).fillRect(r.x + 9, r.y + 9, r.w - 18, r.h - 18);
      return;
    }
    const [cx, cy, k] = [r.x + r.w / 2, r.y + r.h / 2 - 8, r.w / 120];
    socket(g, cx, cy, 38 * k, ready ? GOLD : EDGE);
    this.activeIcon.setTexture(this.scene.textures.exists(itemIconKey(a.id)) ? itemIconKey(a.id) : iconKey('pokeball')).setAlpha(ready ? 1 : 0.5).setPosition(cx, cy);
    this.activeIcon.setScale(Math.min(4, (56 * k) / Math.max(1, this.activeIcon.width, this.activeIcon.height)));
    const sw = (r.w - 26) / a.max;
    for (let i = 0; i < a.max; i++) {
      g.fillStyle(INK, 1).fillRect(r.x + 13 + i * sw, r.y + r.h - 26, sw - 3, 13);
      g.fillStyle(i < a.charge ? 0x3fc35a : 0x26305a, 1).fillRect(r.x + 16 + i * sw, r.y + r.h - 23, sw - 9, 7);
    }
  }

  private paintPower(i: number, p: BigPower | null) {
    const t = this.powers[i];
    const r = B.powers[i];
    const secs = p && p.left > 0 && p.secs >= 0.15 ? p.secs.toFixed(1).replace('.', ',') : '';
    if (!this.changed(`p${i}`, p ? `${p.name}:${p.type}:${p.color}:${p.color2 ?? ''}:${Math.ceil(p.left * 30)}:${secs}` : 'no')) return;
    this.serve(r, !!p);
    if (!p) {
      t.g.clear();
      if (!B.touch) plate(t.g, r, DIM);
      t.icon?.setVisible(false);
      t.over?.clear();
      t.secs?.setText('');
      t.label.setData('fitName', '').setText('Vacío').setFontSize(BIG_MIN_FONT).setY(r.y + r.h / 2).setAlpha(0.35);
      return;
    }
    const ready = p.left <= 0;
    if (B.touch) return this.paintPowerRound(t, r, p, secs);
    // Placa de metal del color del tipo (dorada si es un poder fusionado); de acero mientras recarga
    metalPanel(t.g.clear(), r.x + 4, r.y + 4, r.w - 8, r.h - 8, !ready ? EDGE : p.color2 !== undefined ? GOLD : p.color);
    const size = r.h - 16;
    const cx = r.x + 9 + size / 2;
    const cy = r.y + r.h / 2;
    t.icon?.setVisible(true).setTexture(p.icon).setPosition(cx, cy).setDisplaySize(size, size).setAlpha(ready ? 1 : 0.75);
    // Recarga: persiana que se va recogiendo encima del icono
    const ov = t.over?.clear();
    if (ov && !ready) {
      const [x0, y0, side] = [cx - size / 2 + 3, cy - size / 2 + 3, size - 6];
      const drop = Math.round((side * Math.min(1, p.left)) / 3) * 3;
      ov.fillStyle(0x05060f, 0.66).fillRect(x0, y0, side, drop);
      ov.fillStyle(lightOf(p.color), 1).fillRect(x0, y0 + Math.max(0, drop - 3), side, 3);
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

  /** Con dedos: el dibujo del poder recortado en redondo, su aro de recarga y los segundos. */
  private paintPowerRound(t: Tile, r: HudRect, p: BigPower, secs: string) {
    const ready = p.left <= 0;
    roundButton(t.g, r, p.color2 !== undefined ? GOLD : p.color, { left: p.left });
    const size = r.w - 26;
    t.icon?.setVisible(true).setTexture(roundIcon(this.scene, p.icon)).setPosition(r.x + r.w / 2, r.y + r.h / 2).setDisplaySize(size, size).setAlpha(1);
    if (ready) t.over?.clear();
    else if (t.over) roundVeil(t.over, r, 0.62);
    t.secs?.setPosition(r.x + r.w / 2, r.y + r.h / 2).setText(secs);
  }

  /** Teclas o botones de cada cosa: se rehacen al cambiar de teclado a mando (o de tecla en Ajustes). */
  private paintGlyphs(st: BigHudState) {
    const h = this.host;
    const device = h.device();
    const sig = `${device === 'gamepad' || device === 'touch' ? device : 'key'}:${!!st.form}:${!!st.active}:${this.off.size}`;
    if (sig === this.glyphSig) return;
    this.glyphSig = sig;
    this.glyphs.forEach((o) => o.destroy());
    this.glyphs = [];
    // Con dedos no hay teclas; con un mando enchufado a la tableta, su botón en la esquina de cada cuadro
    if (device === 'touch' || (B.touch && device !== 'gamepad')) return;
    if (B.touch) return this.touchGlyphs();
    const spec: [BigZone, number, number, number, number, string | null][] = [
      ['topLeft', B.counters[2].x + B.counters[2].w / 2, B.counters[2].y + 49, 20, 56, h.glyph('bomb')],
      ['topLeft', B.counters[3].x + B.counters[3].w / 2, B.counters[3].y + 49, 20, 56, h.glyph('potion')],
      ['bottomLeft', B.actions[0].x + 98, B.actions[0].y + 22, 26, 84, h.glyph('dash')],
      ['bottomLeft', B.actions[1].x + 98, B.actions[1].y + 22, 26, 84, h.glyph('parry')],
      ['bottomLeft', B.actions[2].x + 98, B.actions[2].y + 22, 26, 84, h.glyph('ball')],
      ['bottomLeft', B.actions[3].x + 98, B.actions[3].y + 22, 26, 84, st.form ? h.glyph('form') : null],
      ['bottomLeft', B.active.x + B.active.w - 26, B.active.y + 18, 24, 62, st.active ? h.glyph('active') : null],
      ...B.powers.map((r, i): [BigZone, number, number, number, number, string | null] => ['bottomRight', r.x + 17, r.y + r.h - 15, 24, 40, h.glyph('power', i)]),
    ];
    for (const [zone, x, y, size, maxW, name] of spec) {
      if (!name) continue;
      const gl = h.drawGlyph(x, y, name, size, maxW);
      this.glyphs.push(h.adopt(gl, this.zones[zone]));
    }
  }

  private touchGlyphs() {
    const h = this.host;
    const spec: [HudRect, string][] = [
      [B.counters[2], h.glyph('bomb')], [B.counters[3], h.glyph('potion')], [B.active, h.glyph('active')],
      ...(['dash', 'parry', 'ball', 'form'] as const).map((a, i): [HudRect, string] => [B.actions[i], h.glyph(a)]),
      ...B.powers.map((r, i): [HudRect, string] => [r, h.glyph('power', i)]),
    ];
    for (const [r, name] of spec) if (!this.off.has(r)) this.glyphs.push(h.adopt(h.drawGlyph(r.x + 24, r.y + 20, name, 26, 44), this.side(r)));
  }

  /** Quita todo (al cambiar de sitio: girar el móvil, barras del navegador). */
  destroy() {
    this.clear();
    this.tip?.destroy();
    this.scene.tweens.killTweensOf(Object.values(this.zones));
    for (const z of Object.values(this.zones)) z.destroy();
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
    // En la columna de la pared solo cabe la cuenta
    this.itemsTitle.setText(B.touch && list.length === 0 ? '' : B.itemsTitle.w < 100 ? title.replace(/^\D+/, '') : title);
    this.items.removeAll(true);
    const s = this.scene;
    const cells = bigItemGrid(list.length);
    list.forEach((it, k) => {
      const { x, y } = cells[k];
      const key = s.textures.exists(itemIconKey(it.id)) ? itemIconKey(it.id) : iconKey('bag');
      const img = s.add.image(x, y, key);
      const r = itemRadius();
      img.setScale(Math.min(2, (r + 8) / Math.max(1, img.width, img.height)));
      const hole = s.add.graphics();
      socket(hole, x, y, r + 1);
      const objs: Phaser.GameObjects.GameObject[] = [hole, img];
      const small = (tx: number, ty: number, text: string, color: string, o: number) =>
        objs.push(s.add.text(tx, ty, text, { fontFamily: FONT, fontSize: '17px', fontStyle: 'bold', color }).setOrigin(o, 0.5).setStroke('#0b1120', 5));
      if (it.level > 0) small(x - r, y - 12, `+${it.level}`, '#ffcc80', 0);
      if (it.n > 1) small(x + r + 1, y + 12, `x${it.n}`, '#ffffff', 1);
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
  private card(title: string, body: string, color: string, strip: number, icon: IconName | null, tint: number | undefined, w: number, minH = 0): Phaser.GameObjects.Container {
    const s = this.scene;
    const r = B.notice;
    const tx = r.x + (icon ? 66 : 24);
    const tw = r.x + w - tx;
    const head = fitTextLine(s.add.text(tx, r.y + 8, title, { fontFamily: FONT, fontSize: `${Math.round(25 * B.font)}px`, fontStyle: 'bold', color }), tw, 18);
    const top = title ? Math.round(30 * B.font + 8) : 12;
    const text = s.add.text(tx, r.y + (body ? top : 0), body, { fontFamily: FONT, fontSize: `${Math.round(20 * B.font)}px`, color: HEX.text, lineSpacing: -2 });
    let h = r.h;
    if (body) {
      // Una línea si cabe con letra de 17 o más (28 en un móvil); si no, las que hagan falta (hasta 4)
      const least = B.font >= 1.5 ? 28 : 17;
      if (!body.includes('\n')) while (text.width > tw && parseInt(String(text.style.fontSize), 10) > least) text.setFontSize(parseInt(String(text.style.fontSize), 10) - 1);
      if (body.includes('\n') || text.width > tw) fitTextBox(text.setFontSize(Math.round(19 * B.font)), tw, 92 * B.font, 16);
      h = Math.max(r.h, minH, top + text.height + 12);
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
    // En un móvil, dos botones que se acierten con el dedo
    const big = B.font >= 1.5;
    const btnW = big ? 230 : 176;
    const box = this.card(title, body, HEX.prize, 0xe0a800, null, undefined, r.w - btnW - 10, big ? 150 : 0);
    const button = (y: number, label: string, all: boolean) => {
      const b = fitTextLine(s.add.text(r.x + r.w - 18, y, label, { fontFamily: FONT, fontSize: big ? '33px' : '20px', fontStyle: 'bold', color: HEX.prize }).setOrigin(1, 0.5), btnW, 14);
      if (big) b.setPadding(16, 16);
      b.setInteractive({ useHandCursor: true });
      b.on('pointerover', () => b.setColor(HEX.text));
      b.on('pointerout', () => b.setColor(HEX.prize));
      b.on('pointerdown', (_p: unknown, _x: unknown, _y: unknown, ev: Phaser.Types.Input.EventData) => {
        ev?.stopPropagation?.();
        close(all);
      });
      this.host.adopt(b, box);
    };
    button(r.y + (big ? 42 : 22), labels.ok, false);
    button(r.y + (big ? 112 : 49), labels.off, true);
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
