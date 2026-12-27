import Phaser from 'phaser';
import { onRound, touchButtons, TOUCH_BTNS, type BigLayout, type TouchBtn, type TouchEdits } from '../data/hudBig';
import { MOBILE_VIEW_CHANGED } from '../data/mobileView';
import { loadTouchEdits, moveBtn, parseTouchEdits, saveTouchEdits, stepSize } from '../data/touchEdits';
import { STICK_KNOB, STICK_R } from '../data/touchPad';
import { roundButton, stickBase, stickKnob } from '../ui/art/roundButton';
import { metalPanel } from '../ui/art/skillArt';
import { TOUCH_ICONS } from '../ui/art/touchIcons';
import { bakeProjectile, projRotation } from '../ui/art/typeFx';
import { drawPixelGrid } from '../ui/art/icons';
import { drawBallIcon } from '../ui/art/worldArt';
import { drawMegaStoneHud } from '../ui/art/megaFx';
import { sfx } from '../ui/audio';
import { H, LW, OFF, W } from '../ui/layout';
import { NavInput } from '../ui/nav';
import { FONT, HEX } from '../ui/theme';
import { cssPerUnit, touchLayoutNow } from '../ui/touchLayoutNow';

const NAME: Record<TouchBtn, string> = {
  attack: 'Atacar', power0: 'Poder 1', power1: 'Poder 2', power2: 'Poder 3', power3: 'Poder 4', dash: 'Esquiva', parry: 'Parry', form: 'Forma de poder',
  use: 'Usar lo de al lado', bomb: 'Bomba', ball: 'Poké Ball', potion: 'Poción', active: 'Objeto activo',
};
const COLOR: Record<TouchBtn, number> = {
  attack: 0xf08030, power0: 0xf08030, power1: 0x6890f0, power2: 0x78c850, power3: 0xf8d030, dash: 0x3f9fe0, parry: 0xffd34d, form: 0x8fd3ff,
  use: 0x3fbf6a, bomb: 0xe05a4a, ball: 0xe05a4a, potion: 0xa85ae0, active: 0xffd34d,
};
/** Lo que se mueve un botón con cada pulsación de teclado o mando (px CSS). */
const STEP = 6;

type Tool = 'less' | 'more' | 'reset' | 'done';
const TOOLS: { id: Tool; x: number; w: number }[] = [{ id: 'less', x: 742, w: 96 }, { id: 'more', x: 1178, w: 96 }, { id: 'reset', x: 790, w: 330 }, { id: 'done', x: 1140, w: 330 }];
const TOOL_H = 92;
const toolY = (id: Tool) => (id === 'less' || id === 'more' ? 330 : 450);

/**
 * Colocar los botones táctiles a tu gusto (Ajustes, en el móvil): se arrastran con el dedo o el ratón. Con teclado o mando, las
 * flechas eligen, Enter o A coge el botón, las flechas lo mueven y Enter o A lo suelta. Se guarda solo.
 */
export class TouchEditScene extends Phaser.Scene {
  private from = '';
  private edits: TouchEdits = parseTouchEdits(null);
  private layout!: BigLayout;
  private nav!: NavInput;
  private views = new Map<TouchBtn, { g: Phaser.GameObjects.Graphics; icon: Phaser.GameObjects.Graphics; img?: Phaser.GameObjects.Image; label?: Phaser.GameObjects.Text }>();
  private frame!: Phaser.GameObjects.Graphics;
  private hint!: Phaser.GameObjects.Text;
  private size!: Phaser.GameObjects.Text;
  private drag?: { id: TouchBtn; pointer: number; x: number; y: number };
  /** Elegido con teclado o mando: un botón o una de las opciones. */
  private sel: TouchBtn | Tool = 'done';
  private held = false;

  constructor() {
    super('TouchEdit');
  }

  create(data: { from: string }) {
    this.from = data.from;
    this.edits = loadTouchEdits();
    this.views.clear();
    this.drag = undefined;
    this.held = false;
    this.sel = 'done';
    this.nav = new NavInput(this);
    this.cameras.main.setViewport(0, 0, LW, H).setZoom(1).setScroll(-OFF, 0);
    this.layout = touchLayoutNow(this, this.edits);

    const bg = this.add.graphics();
    bg.fillStyle(0x0d1425, 1).fillRect(-OFF - 4, -4, LW + 8, H + 8);
    // A la izquierda se mueve y a la derecha se pelea
    bg.fillStyle(0x16203c, 1);
    for (let y = 0; y < H; y += 36) bg.fillRect(W / 2 - 3, y, 6, 18);
    const s = this.layout.stick!;
    const base = this.add.graphics({ x: s.move.x, y: s.move.y }).setAlpha(0.5);
    stickBase(base, s.r, 0x5fb8ff);
    const knob = this.add.graphics({ x: s.move.x, y: s.move.y }).setAlpha(0.5);
    stickKnob(knob, (STICK_KNOB * s.r) / STICK_R + 6, 0x5fb8ff);

    const text = (x: number, y: number, size: number, t: string, color: string = HEX.text) =>
      this.add.text(x, y, t, { fontFamily: FONT, fontSize: `${size}px`, fontStyle: 'bold', color, align: 'center' }).setOrigin(0.5).setStroke('#0b1120', 8);
    text(W / 2, 90, 66, 'Coloca los botones', HEX.gold);
    this.hint = text(W / 2, 190, 38, '');
    text(s.move.x, s.move.y - s.r - 50, 32, 'Moverse: donde toques', HEX.textSoft);

    // Tamaño, volver al principio y listo
    this.size = text(W / 2, toolY('less'), 42, '');
    this.frame = this.add.graphics();
    const label: Record<Tool, string> = { less: '-', more: '+', reset: 'Como al principio', done: 'Listo' };
    for (const t of TOOLS) {
      text(t.x, toolY(t.id), t.id === 'less' || t.id === 'more' ? 60 : 36, label[t.id]).setDepth(2);
      this.add.zone(t.x, toolY(t.id), t.w + 20, TOOL_H + 16).setInteractive({ useHandCursor: true }).on('pointerdown', () => this.use(t.id));
    }
    for (const id of TOUCH_BTNS) {
      const g = this.add.graphics().setDepth(3);
      const icon = this.add.graphics().setDepth(4);
      const n = id.startsWith('power') ? String(+id.slice(5) + 1) : '';
      const label2 = n ? text(0, 0, 60, n, '#ffffff').setDepth(5) : undefined;
      const img = id === 'attack' ? this.add.image(0, 0, bakeProjectile(this, 'fire')).setRotation(projRotation('fire', -Math.PI / 4)).setDepth(4) : undefined;
      this.views.set(id, { g, icon, img, label: label2 });
    }
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => this.grab(p));
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => this.dragTo(p));
    const drop = (p: Phaser.Input.Pointer) => this.drag?.pointer === p.id && this.drop();
    this.input.on('pointerup', drop);
    this.input.on('pointerupoutside', drop);
    this.paint();
  }

  /** Pantalla girada o con otras barras: se rehace en su sitio. */
  relayoutWide() {
    this.scene.restart({ from: this.from });
  }

  private grab(p: Phaser.Input.Pointer) {
    if (this.drag) return;
    const [x, y] = [p.x - OFF, p.y];
    const at = touchButtons(this.layout);
    // Si hay dos encima, el más cercano al dedo
    const hit = TOUCH_BTNS.filter((id) => onRound(at[id], x, y, 14))
      .sort((a, b) => Math.hypot(at[a].x + at[a].w / 2 - x, at[a].y + at[a].h / 2 - y) - Math.hypot(at[b].x + at[b].w / 2 - x, at[b].y + at[b].h / 2 - y))[0];
    if (!hit) return;
    this.held = false;
    this.sel = hit;
    this.drag = { id: hit, pointer: p.id, x, y };
    sfx('select');
    this.paint();
  }

  private dragTo(p: Phaser.Input.Pointer) {
    const d = this.drag;
    if (!d || d.pointer !== p.id) return;
    const css = cssPerUnit(this);
    const [x, y] = [p.x - OFF, p.y];
    this.edits = moveBtn(this.edits, d.id, (x - d.x) * css, (y - d.y) * css);
    d.x = x;
    d.y = y;
    this.paint();
  }

  private drop() {
    if (!this.drag) return;
    this.settle(this.drag.id);
    this.drag = undefined;
    this.save();
  }

  /** Se queda donde se ve: si lo han llevado fuera de la pantalla, lo que sobra no cuenta. */
  private settle(id: TouchBtn) {
    const css = cssPerUnit(this);
    const home = touchButtons(touchLayoutNow(this, { ...this.edits, at: {} }))[id];
    const now = touchButtons(this.layout)[id];
    const at = { ...this.edits.at };
    delete at[id];
    const [x, y] = [(now.x - home.x) * css, (now.y - home.y) * css];
    this.edits = Math.hypot(x, y) < 1 ? { ...this.edits, at } : moveBtn({ ...this.edits, at }, id, x, y);
  }

  private save() {
    saveTouchEdits(this.edits);
    this.paint();
  }

  private use(id: Tool) {
    sfx('select');
    if (id === 'done') return this.close();
    if (id === 'reset') this.edits = parseTouchEdits(null);
    else this.edits = stepSize(this.edits, id === 'more' ? 1 : -1);
    this.sel = id;
    this.save();
  }

  private close() {
    // La partida en pausa recoloca la interfaz en el acto
    this.game.events.emit(MOBILE_VIEW_CHANGED);
    this.scene.resume(this.from);
    this.scene.stop();
  }

  private paint() {
    this.layout = touchLayoutNow(this, this.edits);
    const at = touchButtons(this.layout);
    for (const id of TOUCH_BTNS) {
      const v = this.views.get(id)!;
      const r = at[id];
      const [cx, cy] = [r.x + r.w / 2, r.y + r.h / 2];
      roundButton(v.g, r, COLOR[id], { on: this.sel === id });
      v.icon.clear().setPosition(0, 0).setScale(1);
      v.label?.setPosition(cx, cy);
      v.img?.setPosition(cx, cy).setScale(Math.max(1, Math.round((r.w * 0.9) / 48)));
      if (id === 'ball') drawBallIcon(v.icon, cx, cy, 1, false, r.w * 0.27);
      else if (id === 'form') drawMegaStoneHud(v.icon.setPosition(cx, cy).setScale(r.w / 52), 0, 0, 'ready', 0, 0);
      else if (id in TOUCH_ICONS) {
        const icon = TOUCH_ICONS[id as keyof typeof TOUCH_ICONS];
        const c = Math.max(3, Math.floor((r.w * 0.58) / 13));
        drawPixelGrid(v.icon, icon as Parameters<typeof drawPixelGrid>[1], Math.round(cx - (icon.rows[0].length * c) / 2), Math.round(cy - (icon.rows.length * c) / 2), c);
      }
    }
    this.size.setText(`Tamaño: ${this.edits.size} %`);
    this.frame.clear();
    for (const t of TOOLS) metalPanel(this.frame, t.x - t.w / 2, toolY(t.id) - TOOL_H / 2, t.w, TOOL_H, t.id === 'done' ? 0x3fbf6a : 0x6c82bc, this.sel === t.id);
    const name = this.sel in NAME ? NAME[this.sel as TouchBtn] : '';
    this.hint.setText(name ? `${name}${this.held ? ': muévelo y suéltalo' : ''}` : 'Arrastra cada botón a donde te venga bien');
  }

  update() {
    const s = this.nav.read();
    const isBtn = this.sel in NAME;
    if (this.held && isBtn) {
      const id = this.sel as TouchBtn;
      if (s.dx || s.dy) {
        this.edits = moveBtn(this.edits, id, Math.sign(s.dx) * STEP, Math.sign(s.dy) * STEP);
        this.paint();
      }
      if (s.ok || s.back) {
        this.held = false;
        this.settle(id);
        this.save();
      }
      return;
    }
    if (s.back) return this.close();
    if (s.dx || s.dy) {
      const all: (TouchBtn | Tool)[] = [...TOOLS.map((t) => t.id), ...TOUCH_BTNS];
      this.sel = all[(all.indexOf(this.sel) + (Math.sign(s.dx) || Math.sign(s.dy)) + all.length) % all.length];
      sfx('select');
      this.paint();
    }
    if (!s.ok) return;
    if (!isBtn) return this.use(this.sel as Tool);
    this.held = true;
    sfx('select');
    this.paint();
  }
}

/** Abre la pantalla de colocar los botones encima de `scene`, que queda en pausa. */
export function openTouchEdit(scene: Phaser.Scene) {
  scene.scene.launch('TouchEdit', { from: scene.scene.key });
  scene.scene.bringToTop('TouchEdit');
  scene.scene.pause();
}
