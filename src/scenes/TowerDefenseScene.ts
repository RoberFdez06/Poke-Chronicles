// Defensa de torres: la partida. Dibuja el motor (src/data/towerDefense/engine.ts) y le pasa lo que hace el jugador.
// Controles (cada dispositivo vale solo; teclas y botones en data/towerDefense/controls.ts):
// - Un cursor de casillas: flechas/WASD, cruceta o stick (mantener = avanza solo), o el ratón encima.
// - Aceptar (Enter/Espacio, A, clic): con un Pokémon elegido lo coloca; sobre una torre la abre; en una casilla libre
//   sin nada elegido, elige el último Pokémon usado. Cancelar (Esc, B, clic derecho): suelta lo elegido; sin nada, pausa.
// - Equipo: Q/E, LB/RB, rueda o clic. Torre abierta: panel con acciones numeradas (1-4, cruceta y A, o clic).
// - Habilidades Z/X/C/V (LT/RT/Y/L3), oleada N (X), velocidad F (R3), pausa P (Start): cada botón enseña su tecla.
//   Tormenta, Bomba y Refuerzo se apuntan: se mueve el cursor (o el ratón) y aceptar la lanza; cancelar la suelta.
// - Tras cada oleada, 1 de 3 mejoras (1/2/3, flechas o cruceta y aceptar, o clic). Jefes de oleada cada 5 y eventos
//   (niebla, tormenta…) avisados arriba a la derecha del mapa, nunca en el centro.
// Abajo a la derecha, una barra de ayuda cambia según lo elegido y el dispositivo con el que se juega.
// Móvil o tableta táctil (rama `tdmovil`, data/towerDefense/touchTd.ts): disposición propia con columnas de botones de
// ≥ 56 px CSS a los lados y el mapa en su cámara con zoom, arrastre y lupa; colocar, mover y apuntar piden confirmar
// (anillo o «Confirmar»). Teclado, ratón y mando siguen igual.
import Phaser from 'phaser';
import { decimal } from '../data/decimal';
import { fitDesign, LW } from '../ui/layout';
import { touchOnlyDevice } from '../data/controls';
import { DESIGN_ZOOM, canvasToDesign, designToCanvas, designView, cssPerUnit, infoSide, nearestCell, rectContains, ringRadius, sheetSlots, snapRadius, tdTouchLayout, type Rect, type SideDoors, type TdTouchLayout } from '../data/towerDefense/touchTd';
import { TdTouchMap } from '../ui/tdTouchMap';
import { fitTextIn, tdTouchBox, useTdTouch } from '../ui/tdTouchScene';
import { NavInput, PadButtons, UI, MenuList } from '../ui/nav';
import { mobileUi } from '../ui/uiScale';
import { metalPanel, STEEL_EDGE } from '../ui/art/skillArt';
import type { Side } from '../ui/art/doorArt';
import { addGate, addLeaves, slideLeaves } from '../ui/art/doors';
import { decorateRoom, type Gaps } from '../ui/art/roomDecor';
import { WALL_T } from '../ui/art/roomWalls';
import { TD_WALL, tdDeskLayout, tdFloor, tdPanelLeft, tdPanelRect, type TdDeskLayout } from '../data/towerDefense/deskTd';
import { fitTextLine } from '../ui/fitText';
import { COLORS, drawBox, fadeIn, goTo, HEX, lowFx, pixOval, RARITY_COLORS, shorten, strokePixelOval } from '../ui/theme';
import { habitatPixels } from '../ui/art/habitatArt';
import { addTiled, boardTexture } from '../ui/art/pixTexture';
import { mixColor } from '../ui/art/tint';
import { addShadow, sizeShadow } from '../ui/art/shadow';
import { feetOf } from '../ui/art/spriteFeet';
import { ToastStack } from '../ui/toast';
import { playTdChief, playTdMusic, releaseMusic, sfx } from '../ui/audio';
import { currentInput } from '../ui/inputMode';
import { GlyphText } from '../ui/art/keyGlyphs';
import { HoldRepeat, cycle, stepCursor, tdHelp, tdKeyLabel, type TdDevice, type TdHelpContext, type TdKeyAction } from '../data/towerDefense/controls';
import { loadPmd, pmdAnimKey, pmdKey, type PmdSheet } from '../ui/pmdSprites';
import { dir8Row, pmdScale } from '../data/pmdAnim';
import { dressLoose, procAnimate } from '../ui/locoAnim';
import { fetchFormSprites, fetchNextEvolutions, fetchPokemonCard, fetchSpeciesName } from '../data/pokeapi';
import { withTimeout } from '../data/offline';
import { addCandies, addTickets, CANDY_PER_TICKET, claimFirstWin, loadUpgrades } from '../data/save';
import { levelsFor } from '../data/upgrades';
import { typeColor, typeNameEs } from '../data/types';
import { addRock } from '../ui/art/obstacles';
import { bakeFloor } from '../ui/art/tiles';
import { bakeProjectiles, flap, projKey, projRotation, typeImpact, typeTrail } from '../ui/art/typeFx';
import { onStage, stageGraphics } from '../ui/art/pixelStage';
import { towerSkillIcon } from '../ui/art/skillPaint';
import { darkAura, darkBurst } from '../ui/art/darkFx';
import { darkWarning } from '../data/darkMon';
import { dustBurst, bakeCombatFx, bossAura, damageNumber, evolveBurst, evolveGlow, hitSpark, phaseShock, starBurst } from '../ui/art/combatFx';
import { pixBlast, pixBolt, pixDebris, pixFlash, pixRing } from '../ui/art/pixelFx';
import {
  P, bakeTdArt, confetti, drawAbilityFrame, drawAura, drawBar, drawCursor,
  drawRange, tdIcon, tdIconKey, type MapGeom, drawWarnZone, drawStun, drawBoost, drawFog, drawBossBar,
} from '../ui/art/tdArt';
import { biomeById } from '../level/biomes';
import type { BiomeLook } from '../ui/art/tiles';
import { TD_COLS, TD_MAPS, TD_ROWS, baseCell, buildableCells, type TdMap } from '../data/towerDefense/maps';
import { TARGETING_LABEL, TdGame, type TdEnemy, type TdEvent, type TdTower, type TeamMon } from '../data/towerDefense/engine';
import { ABILITIES, ABILITY_INFO, isZoneAbility, type AbilityId } from '../data/towerDefense/abilities';
import { CHIEF_NAMES, CHIEF_SKILL_INFO, bigMonLabel } from '../data/towerDefense/chiefs';
import { STORM_RADIUS, STORM_WARN, WAVE_EVENT_INFO, type WaveEventId } from '../data/towerDefense/events';
import { PERK_ICON, TOWER_PERKS, perkDesc, perkName, type Perk } from '../data/towerDefense/perks';
import { BRANCH_LEVEL, MAX_TOWER_LEVEL, MEGA_LEVEL, STYLE_LABEL, branchInfo, levelLabel, megaMoveOf, megaSpriteName, specialMoveOf, towerCost, towerStats } from '../data/towerDefense/towers';
import { drawMegaAura, towerMegaFx } from '../ui/art/tdMegaArt';
import { roadArrow, TD_ART, tdGroundPixels } from '../ui/art/tdGround';
import { TdStage } from '../ui/art/tdStage';
import { hasThemeProp } from '../ui/art/tdThings';
import { drawLink, drawSynergyGem, drawTrickMark } from '../ui/art/tdRetoArt';
import { TERRAIN_INFO, TERRAIN_FX, isLevelMap } from '../data/towerDefense/variants';
import { levelTheme, themeBanner, themeHint, type ThemeBoost } from '../data/towerDefense/themes';
import { bakeTypeIcons, drawThemeAmbient, pickMotes, typeIcon, type Mote } from '../ui/art/tdThemeArt';
import { TRAP_INFO, TRAP_KINDS, type TrapKind } from '../data/towerDefense/live';
import { TRICK_INFO } from '../data/towerDefense/tricks';
import { TRICK_KINDS, type TrickKind } from '../data/towerDefense/species';
import { ENEMY_KIND_LABEL, MAP_FOES, TRIAL_TEAM, type EnemyKind } from '../data/towerDefense/species';
import { levelSpeciesIds, waveSpawns, waveSpeciesIds } from '../data/towerDefense/waves';
import { isLevelUnlocked, loadTdProgress, starsFor, submitTdOutcome, type TdRewards } from '../data/towerDefense/progress';
import { tdMonKey, type TowerDefenseData } from './TowerDefenseMenuScene';
import { openConfirm } from './ConfirmScene';
import { onFocusLost } from '../ui/focusPause';
import { openControls } from './ControlsScene';
import { markPracticed } from '../data/bossTutorial';
import { newTdCourse, shouldTeachTd, TD_COURSE, TD_LESSON_IDS, TD_PERK_PAGES, TD_LESSONS, tdCourseEvent, tdCourseHeard, tdCourseStep, type TdCourse, type TdGoalEvent, type TdLessonId, type TdLessonPage, type TdLessonSpot } from '../data/towerDefense/lessons';
import { disableTips, markTipSeen } from '../data/tutorial';
import { loadTutorial, saveTutorial } from '../data/save';
import { openTalk } from './TutorTalkScene';
import { accountInfo } from '../net/cloud';
import type { BaseStats } from '../data/pokeStats';

const CELL = 48;
const OX = 12;
const OY = 62;
const GEO: MapGeom = { ox: OX, oy: OY, cell: CELL };
const NAVY = UI.text;
const SPEEDS = [1, 2, 3] as const;
const spriteUrl = (id: number) => `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${id}.png`;
/** Paredes de la sala: unidades por píxel. Hueco de las puertas de los enemigos y lo que sale su portada. */
const WALL_PX = 1.5;
const GATE = 72;
const GATE_STEP = 18;
/** Casillas en las que un enemigo recién salido va de su puerta a donde le toca. */
const EMERGE = 1.7;
interface EntryDoor {
  side: Side;
  gap: Rect;
  /** Caminos que salen de ella. */
  routes: number[];
  /** Casillas de dentro de la puerta al principio del camino, y hacia dónde sale. */
  lead: number;
  dx: number;
  dy: number;
  open: number;
  leaves?: Phaser.GameObjects.Image[];
  bars?: Phaser.GameObjects.Container;
}
/** Tamaño del mapa. */
const MAP_W = TD_COLS * CELL;
const MAP_H = TD_ROWS * CELL;
const sx = (x: number) => OX + x * CELL;
const sy = (y: number) => OY + y * CELL;

/** Marco de una casilla: contorno y metal del color dado, con luz arriba y sombra abajo (el interior no se toca). */
function tdFrame(g: Phaser.GameObjects.Graphics, b: { x: number; y: number; w: number; h: number }, edge: number, on = false) {
  const { x, y, w, h } = b;
  const ring = (d: number, t: number, c: number) => g.fillStyle(c, 1).fillRect(x + d, y + d, w - d * 2, t).fillRect(x + d, y + h - d - t, w - d * 2, t).fillRect(x + d, y + d + t, t, h - (d + t) * 2).fillRect(x + w - d - t, y + d + t, t, h - (d + t) * 2);
  if (on) ring(-4, 2, 0xfffbd0);
  ring(-2, 2, COLORS.ink);
  ring(0, 2, edge);
  g.fillStyle(mixColor(edge, 0xffffff, 0.5), 1).fillRect(x, y, w - 2, 2).fillRect(x, y + 2, 2, h - 4);
  g.fillStyle(mixColor(edge, 0x140c3c, 0.45), 1).fillRect(x + 2, y + h - 2, w - 2, 2);
  ring(2, 2, COLORS.ink);
}

/** Placa de la interfaz, del mismo metal que la de las partidas. */
const steel = (g: Phaser.GameObjects.Graphics, r: Rect) => metalPanel(g, r.x + 2, r.y + 2, r.w - 4, r.h - 4, STEEL_EDGE, false, 2);

/** Botón de la barra o del panel: placa del color dado (sin color: apagada). */
function tdPlate(g: Phaser.GameObjects.Graphics, b: { x: number; y: number; w: number; h: number }, edge?: number, on = false) {
  const { x, y, w, h } = b;
  const c = edge ?? 0x59678f;
  const [hi, lo] = edge === undefined ? [0x2a3252, 0x222a48] : on ? [0x5870c8, 0x4256a8] : [mixColor(c, COLORS.panel, 0.66), mixColor(c, COLORS.well, 0.78)];
  g.fillStyle(lo, 1).fillRect(x + 4, y + 4, w - 8, h - 8);
  g.fillStyle(hi, 1).fillRect(x + 4, y + 4, w - 8, Math.round((h - 8) / 4) * 2);
  g.fillStyle(mixColor(hi, 0xffffff, 0.2), 1).fillRect(x + 4, y + 4, w - 8, 2);
  tdFrame(g, b, c, on);
}

interface Btn {
  x: number;
  y: number;
  w: number;
  h: number;
  text?: Phaser.GameObjects.Text;
  icon?: Phaser.GameObjects.Image;
  /** Paisaje de detrás (casillas del equipo). */
  back?: Phaser.GameObjects.Image;
  zone: Phaser.GameObjects.Zone;
  act: () => void;
  enabled: () => boolean;
  color?: number;
}

interface EnemyView {
  spr: Phaser.GameObjects.Sprite;
  shadow: Phaser.GameObjects.Image;
  /** Ancho y alto de la sombra con el Pokémon a su altura normal. */
  shadowSize: [number, number];
  row: number;
  pmd: boolean;
  bob: number;
}

interface TowerView {
  spr: Phaser.GameObjects.Sprite;
  row: number;
  id: number;
  pmd: boolean;
  /** Lo que hay del ancla del dibujo a sus pies, para posarlo en la peana. */
  foot: number;
}

/** Dónde va el teclado o el mando: el cursor del mapa o las acciones de la torre abierta. */
type Focus = { zone: 'grid' } | { zone: 'panel'; i: number };

export class TowerDefenseScene extends Phaser.Scene {
  private args!: TowerDefenseData;
  private map!: TdMap;
  private td!: TdGame;
  private ready = false;
  private paused = false;
  private ended = false;
  private speedIdx = 0;
  private nav!: NavInput;
  private pad!: PadButtons;
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private toasts!: ToastStack;
  private sheets = new Map<number, PmdSheet>();
  /** Especies del nivel cuyo dibujo está de camino: las oleadas que las traen esperan a que llegue (`artReady`). */
  private coming = new Set<number>();
  /** Lo que lleva parada la partida esperando esos dibujos (ms). */
  private waitMs = 0;
  private names = new Map<number, string>();
  /** Oleada del último aviso de «Pokémon oscuro» normal (uno por oleada). */
  private darkToastWave = -1;
  // Dibujo
  private ambient!: Phaser.GameObjects.Graphics;
  private towerG!: Phaser.GameObjects.Graphics;
  /** Auras de las torres, en el escenario de píxel. */
  private auraG!: Phaser.GameObjects.Graphics;
  private overG!: Phaser.GameObjects.Graphics;
  private uiG!: Phaser.GameObjects.Graphics;
  /** Recarga y foco de las habilidades, encima de sus iconos. */
  private skillG!: Phaser.GameObjects.Graphics;
  /** Ambiente del tipo tema: motas y casillas de niebla de almas (para que suban almas). */
  private motes: Mote[] = [];
  private stage!: TdStage;
  private soulCells: { x: number; y: number }[] = [];
  /** Insignias del tipo tema en las casillas del equipo (torres potenciadas). */
  private themeBadges: (Phaser.GameObjects.Image | null)[] = [];
  private freeCells: { x: number; y: number }[] = [];
  private enemyViews = new Map<number, EnemyView>();
  private towerViews = new Map<number, TowerView>();
  private shotViews = new Map<number, Phaser.GameObjects.Image>();
  private baseFlash = 0;
  private lastAmbient = 0;
  // Interfaz
  private cursor = { x: 0, y: 0 };
  private hover: { x: number; y: number } | null = null;
  private focus: Focus = { zone: 'grid' };
  private placing: number | null = null;
  private selected: number | null = null;
  /** Último Pokémon del equipo elegido (aceptar en una casilla libre sin nada elegido lo toma). */
  private teamSel = 0;
  private repeat = new HoldRepeat();
  private help: GlyphText[] = [];
  private helpKey = '';
  private teamHead!: GlyphText;
  private keyTexts: { t: GlyphText; a: TdKeyAction }[] = [];
  private teamBtns: Btn[] = [];
  private barBtns: Btn[] = [];
  private panelBtns: Btn[] = [];
  private panelTexts: Phaser.GameObjects.Text[] = [];
  private panelKey = '';
  private hud!: { hp: Phaser.GameObjects.Text; money: Phaser.GameObjects.Text; wave: Phaser.GameObjects.Text; next: Phaser.GameObjects.Text; title: Phaser.GameObjects.Text };
  private cdTexts: Phaser.GameObjects.Text[] = [];
  private overlay: Phaser.GameObjects.Container | null = null;
  private overlayList: MenuList | null = null;
  private loadingText!: Phaser.GameObjects.Text;
  /** Habilidad de zona que se está apuntando. */
  private aiming: AbilityId | null = null;
  /** Torre que se está moviendo (se elige la casilla nueva con el cursor). */
  private moving: number | null = null;
  /** Casilla del camino abierta (trampas y barricada). */
  private roadSel: { x: number; y: number } | null = null;
  /** Último «¡Esquiva!» enseñado (para no llenar el mapa de textos). */
  private lastDodge = 0;
  /** Elección de mejora abierta. */
  private perkUi: { c: Phaser.GameObjects.Container; g: Phaser.GameObjects.Graphics; i: number; cards: { x: number; y: number; w: number; h: number }[]; keys: GlyphText[] } | null = null;
  private eventIcon!: Phaser.GameObjects.Image;
  private eventText!: Phaser.GameObjects.Text;
  private bossName!: Phaser.GameObjects.Text;
  private eventIconKey = '';
  // Táctil (rama `tdmovil`)
  private touch = false;
  private tl: TdTouchLayout | null = null;
  private tmap: TdTouchMap | null = null;
  /** Casilla elegida con el dedo que espera confirmación (anillo o «Confirmar»). */
  private pending: { x: number; y: number } | null = null;
  /** Objetos de la interfaz (para rehacerla al girar o cambiar las barras del navegador). */
  private uiObjs: Phaser.GameObjects.GameObject[] = [];
  private touchBtns: { confirm: Btn; cancel: Btn } | null = null;
  private touchHint: Phaser.GameObjects.Text | null = null;
  /** Tutorial del modo: por dónde va, su cartel y si ya ha explicado la ficha de una torre. */
  private course: TdCourse | null = null;
  private courseUi: Phaser.GameObjects.Container | null = null;
  private courseSeen = false;
  private coursePerk = false;
  private hudIcons: Phaser.GameObjects.Image[] = [];
  private themeIcon: Phaser.GameObjects.Image | null = null;
  private allCells: { x: number; y: number }[] = [];
  /** Dónde van el aviso del evento y la barra del jefe (arriba) y su escala. */
  private ev = { x: 0, y: 0, w: 1, s: 1, bossX: 0, bossY: 0, bossW: 1 };
  /** Colocación con ratón, teclado o mando (en táctil, `tl`). */
  private dl: TdDeskLayout | null = null;
  /** Lo que trae la oleada (pared de abajo) y para qué oleada se escribió. */
  private infoTexts: Phaser.GameObjects.Text[] = [];
  private infoKey = '';
  /** La ficha de lo elegido: en qué lado está y lo que ocupa (null, cerrada). */
  private panelLeft = false;
  /** Puertas por las que salen los enemigos. */
  private doors: EntryDoor[] = [];
  private panelBox: Rect | null = null;
  /** Lecciones de Nora por dar, y cuándo se puede (deja ver primero lo que ha pasado). */
  private lessons: TdLessonId[] = [];
  private lessonAt = 0;

  constructor() {
    super('TowerDefense');
  }

  init(data: TowerDefenseData) {
    // Sin equipo (no debería pasar desde el menú): el equipo de prueba
    const trialTeam = TRIAL_TEAM.map((t) => ({ id: t.id, name: t.name, types: [...t.types], rarity: t.rarity, bst: 300 }));
    const hasTeam = !!data?.team?.length;
    this.args = { mapIdx: data?.mapIdx ?? 0, level: data?.level ?? 1, team: hasTeam ? data.team : trialTeam, trial: hasTeam ? data.trial : true, tutorial: data?.tutorial };
    this.course = data?.tutorial ? newTdCourse() : null;
    this.courseUi = null;
    this.courseSeen = false;
    this.coursePerk = false;
    this.map = TD_MAPS[this.args.mapIdx] ?? TD_MAPS[0];
    this.ready = false;
    this.sheets = new Map();
    this.coming = new Set();
    this.paused = false;
    this.ended = false;
    this.speedIdx = 0;
    this.enemyViews = new Map();
    this.towerViews = new Map();
    this.shotViews = new Map();
    this.placing = null;
    this.selected = null;
    this.teamSel = 0;
    this.darkToastWave = -1;
    this.repeat = new HoldRepeat();
    this.help = [];
    this.helpKey = '';
    this.keyTexts = [];
    this.hover = null;
    this.focus = { zone: 'grid' };
    this.cursor = { x: 0, y: 0 };
    this.overlay = null;
    this.overlayList = null;
    this.panelKey = '';
    this.teamBtns = [];
    this.barBtns = [];
    this.panelBtns = [];
    this.panelTexts = [];
    this.cdTexts = [];
    this.aiming = null;
    this.moving = null;
    this.roadSel = null;
    this.lastDodge = 0;
    this.perkUi = null;
    this.eventIconKey = '';
    this.motes = [];
    this.soulCells = [];
    this.themeBadges = [];
    this.touch = false;
    this.tl = null;
    this.tmap = null;
    this.pending = null;
    this.uiObjs = [];
    this.touchBtns = null;
    this.touchHint = null;
    this.hudIcons = [];
    this.themeIcon = null;
    this.dl = null;
    this.lessons = [];
    this.lessonAt = 0;
    this.infoTexts = [];
    this.infoKey = '';
    this.panelLeft = false;
    this.panelBox = null;
  }

  /** Tipo tema del nivel para la música. */
  private musicTheme = 'normal';

  create() {
    fadeIn(this);
    fitDesign(this);
    // Táctil: lienzo a todo el ancho (hasta 3:1) y disposición propia (al cerrarse suelta los dedos)
    this.touch = touchOnlyDevice();
    if (this.touch) {
      useTdTouch(this);
      fitDesign(this);
    }
    this.cameras.main.setBackgroundColor(0x0c1024);
    bakeTdArt(this);
    bakeProjectiles(this);
    bakeCombatFx(this);
    bakeTypeIcons(this);
    this.nav = new NavInput(this);
    this.pad = new PadButtons(this);
    // Al perder el foco la ventana o la pestaña, se abre la pausa (openPause ya ignora si hay pausa, confirmación o fin)
    onFocusLost(this, () => this.scene.isActive() && this.openPause());
    const kb = this.input.keyboard!;
    const add = (k: string) => kb.addKey(k, false);
    const names = ['ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'Z', 'X', 'C', 'V', 'N', 'F', 'Q', 'E', 'UP', 'DOWN', 'LEFT', 'RIGHT', 'W', 'A', 'S', 'D', 'T'];
    this.keys = Object.fromEntries(names.map((n) => [n, add(n)]));
    this.input.mouse?.disableContextMenu();
    this.loadingText = this.add.text(480, 320, 'Preparando el mapa…', { fontFamily: UI.FONT, fontSize: '24px', color: '#ffffff' }).setOrigin(0.5);
    void this.prepare();
  }

  // --- Carga: estadísticas reales, evoluciones y sprites ---

  private async prepare() {
    const foes = MAP_FOES[this.map.biome] ?? MAP_FOES.bosque;
    // Para empezar, el equipo y la primera oleada; lo demás llega por detrás mientras se colocan las torres
    const first = [...new Set([...this.args.team.map((p) => p.id), ...waveSpeciesIds(this.map, this.args.level, 1)])];
    const [team] = await Promise.all([this.teamData(), this.loadMons(first)]);
    if (!this.scene.isActive()) return;
    const evoIds = team.map((t) => t.evolveId).filter((n): n is number => !!n);
    for (const id of evoIds) void fetchSpeciesName(id).then((n) => this.names.set(id, n)).catch(() => undefined);
    // Nivel temático: lo que sale de verdad en sus oleadas (tema, bioma, visitas, contra-tipos, minijefes y jefes)
    const rest = [...new Set([...evoIds, ...levelSpeciesIds(this.map, this.args.level), ...Object.values(foes).flat()])].filter((id) => !first.includes(id));
    void this.loadRest(rest, evoIds);
    this.td = new TdGame({ map: this.map, level: this.args.level, team, seed: Date.now() % 100000 });
    // El mapa de este nivel (rutas, rocas y terreno propios: variants.ts)
    this.map = this.td.map;
    // Música del tipo tema del nivel (cada una de las 18 fases suena distinto); al salir, la del menú si aún es la suya
    this.musicTheme = levelTheme(this.map, this.args.level);
    playTdMusic(this.musicTheme);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => releaseMusic((k) => k.startsWith('td:') || k === 'td-jefe'));
    this.loadingText.destroy();
    this.build();
    this.ready = true;
    this.teach('td_place');
    const v = this.td.map.variant;
    // En el tutorial habla Nora, no los avisos del nivel
    if (this.course) return;
    this.toast(`${v.name}: ${v.desc.charAt(0).toLowerCase()}${v.desc.slice(1)}`, v.id >= 3 ? 'warning' : 'info');
    this.showThemeBanner();
  }

  /** El equipo con sus estadísticas reales y en qué acaba evolucionando cada uno. */
  private teamData(): Promise<TeamMon[]> {
    const book = loadUpgrades();
    return Promise.all(
      this.args.team.map(async (p) => {
        const trial = TRIAL_TEAM.find((t) => t.id === p.id);
        const card = !this.args.trial || !trial ? withTimeout(fetchPokemonCard(p.id), 5000, 'estadísticas').catch(() => null) : null;
        const last = async () => {
          let cur = p.id;
          for (let i = 0; i < 2; i++) {
            const next = await withTimeout(fetchNextEvolutions(cur), 4000, 'evolución');
            if (!next.length) break;
            cur = next[0];
          }
          return cur !== p.id ? cur : null;
        };
        const [real, evolveId] = await Promise.all([card, last().catch(() => null)]);
        // Sin conexión: estadísticas aproximadas por su total
        const stats: BaseStats = real?.stats ?? trial?.stats ?? fromBst(p.bst);
        const types: readonly string[] = real?.types.length ? real.types : p.types;
        const lv = this.args.trial ? null : levelsFor(book, p.id);
        return { id: p.id, name: p.name, types, stats, rarity: p.rarity, evolveId, upgrades: lv ? { damage: lv.damage, rate: lv.rate, range: lv.range } : undefined };
      }),
    );
  }

  /** Carga los dibujos de estas especies: la hoja animada o, si no la tienen, el sprite de PokeAPI. */
  private async loadMons(ids: readonly number[]) {
    const { sheets } = this;
    try {
      for (const [id, sheet] of await withTimeout(loadPmd(this, ids), 15000, 'sprites')) sheets.set(id, sheet);
    } catch {
      // sin hojas: valen los sprites de PokeAPI
    }
    // Se ha salido (o se ha vuelto a entrar) mientras tanto
    if (sheets !== this.sheets || !(this.scene.isActive() || this.scene.isPaused())) return;
    // Sprite de PokeAPI para los que no tengan hoja animada (con CORS: procAnimate tiene que leer sus píxeles)
    this.load.crossOrigin = 'anonymous';
    let queued = 0;
    for (const id of ids) {
      if (sheets.has(id) || this.textures.exists(tdMonKey(id))) continue;
      this.load.image(tdMonKey(id), spriteUrl(id));
      queued++;
    }
    if (!queued) return;
    await new Promise<void>((res) => {
      this.load.once(Phaser.Loader.Events.COMPLETE, () => res());
      this.load.start();
    });
  }

  /** Lo que no hace falta para empezar, en dos tandas: la segunda oleada y las evoluciones, y luego todo lo demás. */
  private async loadRest(ids: readonly number[], evoIds: readonly number[]) {
    const { coming } = this;
    for (const id of ids) coming.add(id);
    const soon = new Set([...waveSpeciesIds(this.map, this.args.level, 2), ...evoIds]);
    for (const part of [ids.filter((id) => soon.has(id)), ids.filter((id) => !soon.has(id))]) {
      if (!part.length) continue;
      await this.loadMons(part);
      if (coming !== this.coming) return;
      for (const id of part) coming.delete(id);
    }
  }

  /** ¿Están los dibujos de lo que puede salir ahora? Si faltan, la partida espera: nadie sale con el dibujo provisional. */
  private artReady(): boolean {
    if (!this.coming.size) return true;
    const { td, coming } = this;
    if (td.towers.some((t) => t.evolved !== null && coming.has(t.evolved))) return false;
    // En la preparación, solo cuando la oleada está a punto de salir sola
    if (td.phase === 'prep' && td.prepLeft > 1) return true;
    return !waveSpeciesIds(this.map, this.args.level, Math.max(1, td.phase === 'prep' ? td.wave + 1 : td.wave)).some((id) => coming.has(id));
  }

  /** Aviso del nivel temático arriba a la derecha del mapa (nunca en el centro): insignia, bonus y contra-tipos. */
  private showThemeBanner() {
    const theme = this.td.theme;
    const W = 330;
    const m = this.mapArea();
    const x = m.x + m.w - W - 8;
    const y = m.y + 8;
    const c = this.add.container(0, 0).setDepth(72);
    const g = this.add.graphics();
    const head = this.add.text(x + 44, y + 8, themeBanner(theme), { fontFamily: UI.FONT, fontSize: '13px', fontStyle: 'bold', color: NAVY, wordWrap: { width: W - 54 } });
    const sub = this.add.text(x + 44, y + 12 + head.height, themeHint(theme), { fontFamily: UI.FONT, fontSize: '11px', color: UI.textSoft, wordWrap: { width: W - 54 }, lineSpacing: 1 });
    const h = Math.max(50, 20 + head.height + sub.height);
    drawBox(g, x, y, W, h, { radius: 8 });
    g.fillStyle(typeColor(theme), 1).fillRect(x + 4, y + 6, 4, h - 12);
    c.add([g, typeIcon(this, x + 26, y + h / 2, theme, 2.4), head, sub]);
    c.setAlpha(0);
    this.tweens.add({ targets: c, alpha: 1, duration: 260 });
    this.tweens.add({ targets: c, alpha: 0, delay: 5200, duration: 500, onComplete: () => c.destroy() });
  }

  // --- Nora enseña (data/towerDefense/lessons.ts) ---

  /** Pide una lección: sale en cuanto no haya nada a medias, y solo la primera vez. */
  private teach(id: TdLessonId) {
    if (this.course) {
      // En el tutorial Nora lleva su orden; suelta solo queda la ficha de la torre, la primera vez que se abre
      if (id !== 'td_upgrade' || this.courseSeen || tdCourseStep(this.course)?.id !== 'upgrade') return;
      this.courseSeen = true;
      this.lessons.push(id);
      this.lessonAt = this.time.now + 350;
      return;
    }
    if (this.lessons.includes(id) || !shouldTeachTd(loadTutorial(), id)) return;
    saveTutorial(markTipSeen(loadTutorial(), id));
    this.lessons.push(id);
    this.lessonAt = Math.max(this.lessonAt, this.time.now + 650);
  }

  private lessonTick() {
    const id = this.lessons[0];
    if (!id || this.time.now < this.lessonAt || !this.canAct() || this.perkUi || this.aiming || this.moving !== null) return;
    this.lessons.shift();
    this.say(TD_LESSONS[id], () => undefined);
  }

  /** Nora habla con el juego parado. */
  private say(list: readonly TdLessonPage[], done: () => void) {
    const spots = this.lessonSpots();
    const touch = this.touch || currentInput() === 'touch';
    // Sin lo que señala una página (en móvil no hay cuadro de la oleada; la ficha se ha podido cerrar), se salta
    const pages = list.flatMap((p) => {
      const at = p.spot && spots[p.spot];
      return p.spot && !at ? [] : [{ text: touch ? p.touch ?? p.text : p.text, spot: at ? designToCanvas(at, LW) : undefined }];
    });
    if (!pages.length) return done();
    openTalk(this, pages, () => {
      this.lessonAt = this.time.now + 400;
      done();
    }, () => {
      if (this.course) return this.courseEnd(false);
      // «Salir»: no más lecciones
      saveTutorial(disableTips(loadTutorial()));
      this.lessons = [];
    });
  }

  // --- Tutorial del modo (TD_COURSE) ---

  private courseTick() {
    const c = this.course;
    if (!c || this.ended) return;
    if (this.perkUi && !this.coursePerk) {
      this.coursePerk = true;
      return this.say(TD_PERK_PAGES, () => undefined);
    }
    // La base no cae en el tutorial
    if (this.td.hp < this.td.maxHp * 0.4) this.td.hp = this.td.maxHp;
    if (Phaser.Input.Keyboard.JustDown(this.keys.T)) this.courseEvent('continue');
    const step = tdCourseStep(c);
    if (!step || c.heard || this.lessons.length || this.time.now < this.lessonAt || !this.canAct() || this.perkUi || this.aiming || this.moving !== null) return;
    this.say(step.talk, () => {
      if (step.gift) this.td.money += step.gift;
      if (tdCourseHeard(c)) return this.courseEnd(true);
      this.drawCourse();
    });
  }

  private courseEvent(ev: TdGoalEvent) {
    const c = this.course;
    const r = c ? tdCourseEvent(c, ev) : 'no';
    if (r === 'no') return;
    sfx(ev === 'continue' ? 'select' : r === 'step' ? 'levelup' : 'coin');
    this.lessonAt = this.time.now + (ev === 'wave' ? 2600 : 800);
    this.drawCourse();
  }

  /** Cartel del objetivo: en la pared de abajo, donde va la ayuda (con dedos, encima). */
  private drawCourse() {
    this.courseUi?.destroy();
    this.courseUi = null;
    const c = this.course;
    const goal = c?.heard ? tdCourseStep(c)?.goal : undefined;
    if (!c || !goal) return;
    const L = this.tl;
    const m = L ? L.map : this.dl!.map;
    const h = L ? L.font * 2.1 : 28;
    const box: Rect = L ? { x: m.x + 6, y: m.y + m.h - h - 6, w: m.w - 12, h } : { x: this.dl!.info.x, y: this.dl!.info.y + 1, w: this.dl!.help.x + this.dl!.help.w - this.dl!.info.x, h };
    const font = L ? L.font : 13;
    const mid = box.y + box.h / 2;
    const g = drawBox(this.add.graphics(), box.x, box.y, box.w, box.h, { border: 0xe8b04c });
    const label = (x: number, text: string, color: string, ox: number) => this.add.text(x, mid, text, { fontFamily: UI.FONT, fontSize: `${font}px`, fontStyle: 'bold', color }).setOrigin(ox, 0.5);
    const n = label(box.x + 12, `${c.step + 1} de ${TD_COURSE.length - 1}`, HEX.gold, 0);
    const skip = label(box.x + box.w - 10, L ? 'Saltar paso' : currentInput() === 'gamepad' ? 'Saltar paso: en la pausa' : 'Saltar paso (T)', HEX.textSoft, 1).setInteractive({ useHandCursor: true });
    if (skip.input) (skip.input.hitArea as Phaser.Geom.Rectangle).setTo(-12, -10, skip.width + 24, skip.height + 20);
    skip.on('pointerdown', () => this.courseEvent('continue'));
    const text = label(n.x + n.width + 14, `${goal.text}${goal.n ? `  ${c.count}/${goal.n}` : ''}`, HEX.text, 0);
    fitTextLine(text, skip.x - skip.width - 16 - text.x, 9);
    this.courseUi = this.add.container(0, 0, [g, n, text, skip]).setDepth(74);
  }

  /** Fin del tutorial: se apunta como hecho (y sus lecciones como vistas) y vuelve a la pantalla de modos. */
  private courseEnd(won: boolean) {
    if (this.ended) return;
    this.ended = true;
    this.courseUi?.destroy();
    this.courseUi = null;
    saveTutorial(TD_LESSON_IDS.reduce(markTipSeen, markPracticed(loadTutorial(), 'towerdef')));
    if (won) {
      sfx('clear');
      const m = this.mapArea();
      confetti(this, m.x, m.x + m.w, 90, 101);
      this.toast('¡Tutorial completado!', 'reward');
    }
    this.time.delayedCall(won ? 2200 : 300, () => goTo(this, 'Mode', { select: 'towerdef' }));
  }

  /** Dónde está en la pantalla cada cosa de la que habla Nora (diseño). */
  private lessonSpots(): Partial<Record<TdLessonSpot, Rect>> {
    const join = (rs: readonly Rect[]): Rect => {
      const [x, y] = [Math.min(...rs.map((r) => r.x)), Math.min(...rs.map((r) => r.y))];
      return { x, y, w: Math.max(...rs.map((r) => r.x + r.w)) - x, h: Math.max(...rs.map((r) => r.y + r.h)) - y };
    };
    const b = this.basePos();
    const at = this.tmap?.designOf(b.x, b.y);
    const base = at && { x: at.x - 40, y: at.y - 44, w: 80, h: 76 };
    const L = this.tl;
    if (L) return { stats: L.strip, team: join(L.team), call: L.wave, skills: join(L.abilities), base, panel: this.sheetOpen() ? L.right : undefined };
    const D = this.dl!;
    return { stats: D.stats, team: join(D.team), call: D.call, skills: join(D.abilities), base, panel: this.panelBtns.length ? this.panelBox ?? undefined : undefined, info: D.info };
  }

  // --- Montaje ---

  private build() {
    const biome = biomeById(this.map.biome);
    const W = MAP_W;
    const H = MAP_H;
    this.stage = new TdStage(this, GEO, this.map.biome, this.basePos(), roadArrow(this.map.biome));
    // Las rocas nuevas del nivel salen como obstáculos del tipo tema (lápidas, bloques de hielo, rocas de magma…)
    const lm = isLevelMap(this.map) ? this.map : null;
    const themed = lm && hasThemeProp(lm.theme) ? lm : null;
    for (const b of this.map.blocked) {
      if (themed && themed.rocks.some((r) => r.x === b.x && r.y === b.y)) {
        this.stage.prop(themed.theme, b);
        continue;
      }
      addRock(this, biome, sx(b.x), sy(b.y), CELL, (b.x * 73856093) ^ (b.y * 19349663)).setDepth(10 + b.y);
    }
    if (lm) {
      this.motes = pickMotes(this.args.mapIdx * 131 + this.args.level, GEO, W, H);
      this.soulCells = lm.terrain.filter((q) => TERRAIN_FX[q.kind].hide).map((q) => ({ x: sx(q.x) + CELL / 2, y: sy(q.y) + CELL / 2 }));
    }
    this.freeCells = buildableCells(this.map);
    this.ambient = this.add.graphics().setDepth(0.43);
    this.towerG = this.add.graphics().setDepth(0.6);
    this.auraG = stageGraphics(this, 1.6);
    this.overG = this.add.graphics().setDepth(40);
    this.uiG = this.add.graphics().setDepth(60);
    this.skillG = this.add.graphics().setDepth(63);

    // Zona del mapa: ratón
    const zone = this.add.zone(OX, OY, W, H).setOrigin(0).setInteractive().setDepth(1);
    // En táctil los dedos van por los gestos del mapa (TdTouchMap); la zona queda para un ratón
    // El ratón mueve el mismo cursor que el teclado y el mando (así solo hay un cursor en pantalla)
    zone.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (this.touch && p.wasTouch) return;
      this.hover = this.cellAt(p);
      if (this.hover && this.canAct()) this.cursor = { ...this.hover };
    });
    zone.on('pointerout', (p: Phaser.Input.Pointer) => {
      if (!(this.touch && p.wasTouch)) this.hover = null;
    });
    zone.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (!this.canAct() || (this.touch && p.wasTouch)) return;
      if (p.rightButtonDown()) return this.cancel();
      const c = this.cellAt(p);
      if (!c) return;
      this.cursor = { ...c };
      this.activateCell(c.x, c.y);
    });
    // Rueda del ratón: Pokémon anterior o siguiente del equipo
    this.input.on('wheel', (_p: unknown, _o: unknown, _dx: number, dy: number) => {
      if (this.canAct() && dy) this.cycleTeam(dy > 0 ? 1 : -1);
    });

    this.setupCamera(W, H);
    this.buildUi();
    this.drawAmbient(0);
  }

  /** La sala: suelo del bioma de lado a lado de la pantalla y sus paredes en los bordes, como en el modo Normal. */
  private buildRoom() {
    const biome = biomeById(this.map.biome);
    const floor = bakeFloor(this, biome);
    const seen = this.tmap!.whole;
    const u = DESIGN_ZOOM / seen.zoom;
    const L = this.tl;
    const see = L ? { side: 30 * u, top: (L.strip.y + L.strip.h + L.pad - L.view.y) * u, bottom: 24 * u } : { side: TD_WALL.side * u, top: TD_WALL.top * u, bottom: TD_WALL.bottom * u };
    const f = tdFloor({ x: OX, y: OY, w: MAP_W, h: MAP_H }, seen, see);
    addTiled(this, f.x, f.y, f.w, f.h, floor).setOrigin(0).setTileScale(1.5).setTilePosition((f.x - OX) / 1.5, (f.y - OY) / 1.5).setDepth(0.09);
    // Las puertas por las que salen los enemigos, con el camino hasta ellas
    const wall = WALL_T * WALL_PX;
    this.doors = this.entryDoors(f);
    const gaps: Gaps = {};
    for (const d of this.doors) (gaps[d.side] ??= []).push(d.side === 'up' || d.side === 'down' ? [d.gap.x, d.gap.x + d.gap.w] : [d.gap.y, d.gap.y + d.gap.h]);
    for (const d of this.doors) {
      const [x, y] = [d.gap.x + d.dx * GATE_STEP, d.gap.y + d.dy * GATE_STEP];
      addTiled(this, x, y, d.gap.w, d.gap.h, floor).setOrigin(0).setTileScale(1.5).setTilePosition((x - OX) / 1.5, (y - OY) / 1.5).setDepth(0.4);
      addGate(this, d.gap, d.side, 'foe', biome.id, WALL_PX, GATE_STEP);
      const { bars, leaves } = addLeaves(this, d.gap, d.side === 'up' || d.side === 'down', 'foe', biome.id, WALL_PX);
      bars.setPosition(bars.x + d.dx * GATE_STEP, bars.y + d.dy * GATE_STEP);
      d.leaves = leaves;
      d.bars = bars;
      d.open = this.doorOpen(d) ? 1 : 0;
      slideLeaves(leaves, d.side === 'up' || d.side === 'down', d.open);
      bars.setVisible(!d.open);
    }
    // Camino, casillas, marcas del tipo y terreno, todo en un solo dibujo (tdGround.ts)
    const lv = isLevelMap(this.map) ? this.map : null;
    const look = { floor: biome.colors.floor, rock: biome.colors.rock, rockTop: biome.colors.rockTop, theme: lv?.theme, terrain: lv?.terrain, seed: this.args.mapIdx * 977 + this.args.level * 31 };
    const art = (v: number) => Math.max(0, Math.ceil((v / CELL) * TD_ART)) + 12;
    const m = { left: art(OX - f.x), right: art(f.x + f.w - OX - MAP_W), top: art(OY - f.y), bottom: art(f.y + f.h - OY - MAP_H) };
    const soil = boardTexture(this, `td-suelo-${Object.values(m).join('-')}`, () => tdGroundPixels(this.map, look, m));
    this.add.image(OX - (m.left * CELL) / TD_ART, OY - (m.top * CELL) / TD_ART, soil).setOrigin(0).setScale(CELL / TD_ART).setDepth(0.42);
    this.events.once('shutdown', () => this.textures.remove(soil));
    // Más allá de la pared, el paisaje del bioma, hasta donde llegue la pantalla
    const [mx, my] = [Math.max(f.x - seen.x, seen.x + seen.w - f.x - f.w, wall) + 4, Math.max(f.y - seen.y, seen.y + seen.h - f.y - f.h, wall) + 4];
    decorateRoom(this, biome, { x: f.x - mx, y: f.y - my, w: f.w + mx * 2, h: f.h + my * 2 }, { x0: f.x, y0: f.y, x1: f.x + f.w, y1: f.y + f.h }, wall, this.args.mapIdx * 977 + this.args.level * 31, 3, {}, {}, gaps, true);
  }

  /** Una puerta por entrada, en la pared por la que llega su camino. */
  private entryDoors(f: Rect): EntryDoor[] {
    const out = new Map<string, EntryDoor>();
    const depth = WALL_T * WALL_PX;
    this.map.paths.forEach((p, route) => {
      const [a, b] = p;
      const known = out.get(`${a.x},${a.y}`);
      if (known) return void known.routes.push(route);
      const [dx, dy] = [Math.sign(b.x - a.x), Math.sign(b.y - a.y)];
      const side = dx > 0 ? 'left' : dx < 0 ? 'right' : dy > 0 ? 'up' : 'down';
      const [cx, cy] = [sx(a.x) + CELL / 2, sy(a.y) + CELL / 2];
      const gap = {
        left: { x: f.x - depth, y: cy - GATE / 2, w: depth, h: GATE }, right: { x: f.x + f.w, y: cy - GATE / 2, w: depth, h: GATE },
        up: { x: cx - GATE / 2, y: f.y - depth, w: GATE, h: depth }, down: { x: cx - GATE / 2, y: f.y + f.h, w: GATE, h: depth },
      }[side];
      const far = { left: cx - f.x, right: f.x + f.w - cx, up: cy - f.y, down: f.y + f.h - cy }[side];
      out.set(`${a.x},${a.y}`, { side, gap, routes: [route], lead: far / CELL + 0.3, dx, dy, open: 0 });
    });
    return [...out.values()];
  }

  /** Las puertas se abren con la oleada y se cierran al acabar; las de las rutas selladas siguen cerradas. */
  private doorOpen(d: EntryDoor): boolean {
    return this.td.phase === 'wave' && d.routes.some((i) => this.td.routeOpen(i));
  }

  /** Abre o cierra las puertas cuando cambian sus rutas. */
  private syncDoors() {
    let heard = false;
    for (const d of this.doors) {
      const to = this.doorOpen(d) ? 1 : 0;
      if (to === d.open || !d.bars?.active || !d.leaves) continue;
      const [from, leaves, bars, across] = [d.open, d.leaves, d.bars, d.side === 'up' || d.side === 'down'];
      d.open = to;
      if (!heard) sfx(to ? 'gymOpen' : 'gymClose');
      heard = true;
      if (to) dustBurst(this, d.gap.x + d.gap.w / 2 + d.dx * (d.gap.w / 2 + GATE_STEP), d.gap.y + d.gap.h / 2 + d.dy * (d.gap.h / 2 + GATE_STEP), 1.1, 8);
      bars.setVisible(true);
      this.tweens.addCounter({ from, to, duration: 420, ease: 'Cubic.easeInOut', onUpdate: (t) => bars.active && slideLeaves(leaves, across, t.getValue() ?? to), onComplete: () => bars.active && bars.setVisible(!d.open) });
    }
  }

  /** Dónde se ve el mapa (diseño). */
  private mapArea(): Rect {
    return this.tl?.map ?? this.dl!.map;
  }

  /** Barra, equipo, panel y avisos, con la disposición de ahora (y se guardan para rehacerlos). */
  private buildUi() {
    const before = new Set(this.children.list);
    if (this.touch) this.tl = this.touchLayoutNow();
    else this.dl = tdDeskLayout(designView(LW), MAP_W, MAP_H, this.td.team.length, ABILITIES.length);
    const L = this.tl;
    this.tmap?.layout(this.mapArea(), L ? L.k / DESIGN_ZOOM : 1);
    this.buildRoom();
    if (this.tl) this.tl = this.touchLayoutNow(this.sideDoors());
    this.buildHud();
    this.buildTeam();
    this.buildBar();
    // Avisos arriba a la izquierda del mapa (nunca en el centro): estrechos, como mucho 2 y breves para no tapar el camino
    this.toasts = L
      ? new ToastStack(this, L.map.x + L.pad, L.map.y + L.pad, Math.min(L.map.w * 0.48, L.font * 20), (c) => c.setDepth(70), 2, (px) => Math.max(px, L.fontMin))
      : new ToastStack(this, this.mapArea().x + 6, this.mapArea().y + 6, 240, (c) => c.setDepth(70), 2);
    this.uiObjs = this.children.list.filter((o) => !before.has(o));
  }

  // --- Cámara del mapa y, en táctil, su disposición ---

  private touchLayoutNow(doors: SideDoors = {}): TdTouchLayout {
    const b = tdTouchBox();
    return tdTouchLayout(designView(LW), cssPerUnit(b.w, b.h, LW), this.td.team.length, ABILITIES.length, doors);
  }

  /** Dónde caen en pantalla (diseño, con el mapa entero) las puertas de los lados, para no taparlas con los botones. */
  private sideDoors(): SideDoors {
    const seen = this.tmap!.whole;
    const u = seen.zoom / DESIGN_ZOOM;
    const out: { left: [number, number][]; right: [number, number][] } = { left: [], right: [] };
    for (const d of this.doors) if (d.side === 'left' || d.side === 'right') out[d.side].push([(d.gap.y - seen.y - 26) * u, (d.gap.y + d.gap.h - seen.y + 26) * u]);
    return out;
  }

  private setupCamera(W: number, H: number) {
    this.allCells = [];
    for (let y = 0; y < TD_ROWS; y++) for (let x = 0; x < TD_COLS; x++) this.allCells.push({ x, y });
    this.tmap = new TdTouchMap(this, { x: OX, y: OY, w: W, h: H }, CELL, {
      tap: (wx, wy, px, py) => this.touchTap(wx, wy, px, py),
      hold: (wx, wy) => {
        this.hover = this.touchCellAt(wx, wy);
      },
      holdEnd: (wx, wy, commit) => {
        if (commit) this.touchPick(wx, wy);
        else this.hover = this.pending;
      },
      blocked: () => !this.canAct(),
    });
  }

  /** Lo llama wideScreen al cambiar el ancho del lienzo (girar, barras del navegador, ventana): se rehace la interfaz. */
  relayoutWide() {
    fitDesign(this);
    if (!this.ready) return;
    const next = this.touch ? this.touchLayoutNow() : null;
    const [view, k] = [this.tl?.view ?? this.dl?.view, this.tl?.k ?? 1];
    if (view && Math.abs(designView(LW).w - view.w) < 0.5 && Math.abs((next?.k ?? 1) - k) < 1e-4) return;
    for (const o of this.uiObjs) o.destroy();
    for (const o of this.panelTexts) o.destroy();
    for (const b of this.panelBtns) {
      b.text?.destroy();
      b.zone.destroy();
    }
    this.teamBtns = [];
    this.barBtns = [];
    this.cdTexts = [];
    this.keyTexts = [];
    this.help = [];
    this.themeBadges = [];
    this.panelBtns = [];
    this.panelTexts = [];
    this.infoTexts = [];
    this.infoKey = '';
    this.hudIcons = [];
    this.themeIcon = null;
    this.panelKey = '';
    this.helpKey = '';
    this.eventIconKey = '';
    this.touchBtns = null;
    this.touchHint = null;
    this.buildUi();
  }

  private needsConfirm(): boolean {
    return this.placing !== null || this.moving !== null || this.aiming !== null;
  }

  /** ¿Hoja de la torre o del camino abierta en la columna derecha (en vez del equipo)? */
  private sheetOpen(): boolean {
    return !!this.tl && this.moving === null && (this.selected !== null || this.roadSel !== null);
  }

  /** Casilla que toca el dedo: la de debajo o la válida más cercana a ≤ 28 px CSS (según lo que se está haciendo). */
  private touchCellAt(wx: number, wy: number): { x: number; y: number } | null {
    const tm = this.tmap;
    if (!tm) return null;
    const r = snapRadius(tm.zoomNow, tm.cssPerCanvas, CELL);
    const free = this.freeCells.filter((c) => !this.td.towerAt(c.x, c.y));
    let cands: { x: number; y: number }[];
    if (this.aiming) cands = this.allCells;
    else if (this.moving !== null) {
      const mv = this.td.towers.find((q) => q.id === this.moving);
      cands = mv ? [...free, { x: mv.x, y: mv.y }] : free;
    } else if (this.placing !== null) cands = [...free, ...this.td.towers.map((t) => ({ x: t.x, y: t.y }))];
    else cands = this.allCells.filter((c) => this.td.towerAt(c.x, c.y) || this.td.isRoad(c.x, c.y) || free.some((f) => f.x === c.x && f.y === c.y));
    return nearestCell(wx, wy, cands, OX, OY, CELL, r);
  }

  /** Toque en el mapa: dentro del anillo de la casilla elegida confirma; si no, elige casilla. */
  private touchTap(wx: number, wy: number, px: number, py: number) {
    const tm = this.tmap;
    if (!tm) return;
    if (this.pending && this.needsConfirm()) {
      const c = tm.screenOf(sx(this.pending.x) + CELL / 2, sy(this.pending.y) + CELL / 2);
      if (Math.hypot(px - c.x, py - c.y) <= ringRadius(tm.cellCanvas, tm.cssPerCanvas)) return this.confirmPending();
    }
    this.touchPick(wx, wy);
  }

  /** Elige la casilla del dedo. Colocar, mover y apuntar esperan confirmación; abrir una torre o el camino, no. */
  private touchPick(wx: number, wy: number) {
    const cell = this.touchCellAt(wx, wy);
    if (!cell) {
      // Fuera del mapa o lejos de todo: cierra lo abierto
      if (!this.needsConfirm() && (this.selected !== null || this.roadSel)) this.cancel();
      return;
    }
    this.cursor = { ...cell };
    if (this.needsConfirm()) {
      // Un Pokémon colocado bajo el dedo mientras eliges dónde poner otro: se abre su torre
      if (this.placing !== null && this.td.towerAt(cell.x, cell.y)) {
        this.pending = null;
        return this.activateCell(cell.x, cell.y);
      }
      this.pending = { ...cell };
      this.hover = { ...cell };
      sfx('select');
      return;
    }
    this.pending = null;
    this.activateCell(cell.x, cell.y);
    // Casilla libre sin nada elegido: queda elegido el último Pokémon y esta casilla espera confirmación
    if (this.needsConfirm()) {
      this.pending = { ...cell };
      this.hover = { ...cell };
    }
  }

  private confirmPending() {
    const c = this.pending;
    if (!c || !this.canAct()) return;
    this.pending = null;
    this.activateCell(c.x, c.y);
    this.hover = null;
  }

  private touchCancel() {
    if (this.moving !== null) {
      this.moving = null;
      this.pending = null;
      this.hover = null;
      this.focus = { zone: 'panel', i: 0 };
      return;
    }
    this.cancel();
  }

  /** Sacudida de la cámara del mapa (en táctil) o de la principal. */
  private shakeCam(ms: number, k: number) {
    if (this.tmap) this.tmap.shake(ms, k);
    else this.cameras.main.shake(ms, k);
  }

  /** Enseña o esconde un botón (y su zona de toque). */
  private showBtn(b: Btn, on: boolean) {
    b.text?.setVisible(on);
    b.icon?.setVisible(on);
    b.back?.setVisible(on);
    if (b.zone.input) b.zone.input.enabled = on;
  }

  /** Línea de ayuda táctil (abajo del mapa). */
  private touchHintText(): string {
    if (this.perkUi || this.ended || this.courseUi) return '';
    const cost = (n: number) => `${n} $`;
    if (this.aiming) return this.pending ? `Toca el anillo o «Confirmar»: lanzar ${ABILITY_INFO[this.aiming].name}` : `Toca el mapa donde lanzar ${ABILITY_INFO[this.aiming].name}`;
    const mv = this.moving !== null ? this.td.towers.find((q) => q.id === this.moving) : undefined;
    if (mv) return this.pending ? `Toca el anillo o «Confirmar»: mover aquí (${cost(this.td.moveCost(mv))})` : `Toca la casilla nueva de ${mv.mon.name}`;
    if (this.selected !== null) return 'Acciones a la derecha · toca fuera para cerrar';
    if (this.roadSel) return 'Trampas y barricada a la derecha · toca fuera para cerrar';
    if (this.placing !== null) {
      const m = this.td.team[this.placing];
      return this.pending ? `Toca el anillo o «Confirmar»: colocar ${m.name} (${cost(towerCost(m))})` : `Toca una casilla libre para ${m.name}`;
    }
    return 'Toca una casilla o un Pokémon · arrastra o pellizca el mapa · mantén el dedo: lupa';
  }

  private toast(text: string, kind: 'info' | 'reward' | 'warning' | 'danger' = 'info') {
    this.toasts.show(text, { kind, ms: kind === 'warning' ? 1800 : 2600 });
  }

  private cellAt(p: Phaser.Input.Pointer): { x: number; y: number } | null {
    // La ficha flota encima del suelo: lo que hay debajo no se pulsa
    const d = canvasToDesign(p.x, p.y, LW);
    if (this.panelBox && this.panelBtns.length && rectContains(this.panelBox, d.x, d.y)) return null;
    const w = this.tmap ? this.tmap.worldAt(p.x, p.y) : this.cameras.main.getWorldPoint(p.x, p.y);
    const x = Math.floor((w.x - OX) / CELL);
    const y = Math.floor((w.y - OY) / CELL);
    return x >= 0 && y >= 0 && x < TD_COLS && y < TD_ROWS ? { x, y } : null;
  }

  private canAct() {
    return this.ready && !this.paused && !this.ended && !this.overlay;
  }

  private makeBtn(x: number, y: number, w: number, h: number, label: string, act: () => void, enabled: () => boolean = () => true, size = 16, color?: number): Btn {
    const text = label
      ? this.add.text(x + w / 2, y + h / 2, label, { fontFamily: UI.FONT, fontSize: `${size}px`, fontStyle: 'bold', color: NAVY, align: 'center' }).setOrigin(0.5).setDepth(62)
      : undefined;
    const zone = this.add.zone(x, y, w, h).setOrigin(0).setInteractive({ useHandCursor: true }).setDepth(63);
    const b: Btn = { x, y, w, h, text, zone, act, enabled, color };
    zone.on('pointerdown', () => {
      if (!this.canAct() || !b.enabled()) return;
      sfx('select');
      b.act();
    });
    return b;
  }

  private buildHud() {
    if (this.tl) return this.buildHudTouch(this.tl);
    const D = this.dl!;
    const g = this.add.graphics().setDepth(55);
    for (const r of [D.title, D.stats, D.wave]) steel(g, r);
    const st = (x: number, y: number, size: number, color = NAVY) =>
      this.add.text(x, y, '', { fontFamily: UI.FONT, fontSize: `${size}px`, fontStyle: 'bold', color }).setOrigin(0, 0.5).setDepth(62);
    // Nombre del mapa con la insignia de su tipo tema
    const mid = D.title.y + D.title.h / 2;
    typeIcon(this, D.title.x + 17, mid, this.td.theme, 1.8).setDepth(62);
    const title = fitTextLine(st(D.title.x + 32, mid, 13).setText(`${this.map.name} · ${this.td.endless ? 'Infinito' : `Nv. ${this.args.level}`}`), D.title.w - 42, 8);
    const x = D.stats.x;
    tdIcon(this, x + 18, mid, 'heart', 2.4).setDepth(62);
    tdIcon(this, x + 152, mid, 'coin', 2.4).setDepth(62);
    this.hud = { hp: st(x + 98, mid, 12), money: st(x + 166, mid, 17, UI.gold), wave: st(D.wave.x + 13, mid, 13), next: st(D.wave.x + 13, mid + 0.5, 11, UI.textSoft), title };
    this.teamHead = new GlyphText(this, D.teamHead.x + D.teamHead.w / 2, D.teamHead.y + D.teamHead.h / 2, '', { size: 11, color: NAVY, stroke: '#0b1120', strokeWidth: 4, originX: 0.5, auto: false, maxWidth: D.teamHead.w }).setDepth(62);
    // El jefe, en la pared de arriba; el evento, en su sitio, o justo debajo si están los dos
    this.ev = { x: D.boss.x, y: D.boss.y, w: D.boss.w, s: 1, bossX: D.boss.x + 3, bossY: D.boss.y + 3, bossW: D.boss.w - 6 };
    const e = this.ev;
    this.bossName = this.add.text(e.bossX + e.bossW / 2, e.bossY + 14, '', { fontFamily: UI.FONT, fontSize: '12px', fontStyle: 'bold', color: '#ffffff' }).setOrigin(0.5, 0).setStroke('#18202c', 4).setDepth(62);
    this.eventIcon = tdIcon(this, e.x + 16, 0, 'chief', 2).setDepth(62).setVisible(false);
    this.eventText = this.add
      .text(e.x + 32, 0, '', { fontFamily: UI.FONT, fontSize: '11px', fontStyle: 'bold', color: '#ffffff', wordWrap: { width: e.w - 40 }, lineSpacing: 1 })
      .setStroke('#18202c', 4)
      .setDepth(62);
  }

  private buildTeam() {
    this.td.team.forEach((m, i) => {
      // Casillas de la columna derecha (en táctil, ≥ 56 px CSS); todo se escala con su lado (`k`)
      const { x, y, w: side } = (this.tl ?? this.dl!).team[i];
      const k = side / 66;
      const b = this.makeBtn(x, y, side, side, '', () => this.pickSlot(i));
      const [pw, ph] = [Math.round((side - 8) / 2), Math.round((side - 8) / 2)];
      const type = m.types[0] ?? 'normal';
      b.back = this.add.image(x + side / 2, y + side / 2, boardTexture(this, `paisaje-${type}-${pw}x${ph}-td`, () => habitatPixels(type, pw, ph, 0.5))).setScale(2).setDepth(56);
      const tex = this.monTexture(m.id);
      b.icon = this.add.image(x + side / 2, y + 28 * k, tex.key, tex.frame).setDepth(62);
      const fit = (44 * k) / Math.max(1, b.icon.width, b.icon.height);
      b.icon.setScale(tex.pmd ? Math.min(2.2 * k, fit * 1.5) : tex.key === tdIconKey('ball') ? 2.6 * k : fit * 1.3);
      b.text = this.add.text(x + side / 2, y + 56 * k, `${towerCost(m)} $`, { fontFamily: UI.FONT, fontSize: `${Math.round(13 * k)}px`, fontStyle: 'bold', color: NAVY }).setOrigin(0.5).setDepth(62);
      this.teamBtns.push(b);
      // Potenciada en este nivel: insignia del tipo tema (o flecha de Ventaja) arriba a la derecha de la casilla
      const boost = this.td.themeBoostOf({ mon: m }).kind;
      this.themeBadges.push(
        boost === 'tema'
          ? typeIcon(this, x + 56 * k, y + 11 * k, this.td.theme, 1.4 * k).setDepth(63)
          : boost === 'ventaja'
            ? this.add.image(x + 57 * k, y + 10 * k, tdIconKey('pkUp')).setScale(1.2 * k).setDepth(63)
            : null,
      );
    });
  }

  /** Táctil: franja de datos encima del mapa y avisos del jefe y del evento arriba a la derecha del mapa. */
  private buildHudTouch(L: TdTouchLayout) {
    const g = this.add.graphics().setDepth(55);
    steel(g, L.strip);
    const cy = L.strip.y + L.strip.h / 2;
    const k = L.font / 15;
    this.hudIcons = [tdIcon(this, 0, cy, 'heart', 3 * k).setDepth(62), tdIcon(this, 0, cy, 'coin', 3 * k).setDepth(62)];
    const st = (size: number, color = NAVY) => this.add.text(0, cy, '', { fontFamily: UI.FONT, fontSize: `${size}px`, fontStyle: 'bold', color }).setOrigin(0, 0.5).setDepth(62);
    this.hud = { hp: st(L.font), money: st(L.fontBig, UI.gold), wave: st(L.font), next: st(L.fontMin), title: st(L.fontMin).setOrigin(1, 0.5) };
    this.hud.title.setText(shorten(`${this.map.name} · ${this.td.endless ? 'Infinito' : `Nv. ${this.args.level}`}`, 26));
    this.themeIcon = typeIcon(this, 0, cy, this.td.theme, 1.8 * k).setDepth(62);
    this.teamHead = new GlyphText(this, 0, 0, '', { size: 12, color: NAVY, auto: false }).setDepth(62).setVisible(false);
    const evW = Math.min(L.map.w * 0.5, L.font * 22);
    const [ex, ey] = [L.map.x + L.map.w - evW - L.pad, L.map.y + L.pad];
    this.ev = { x: ex, y: ey, w: evW, s: L.fontMin / 12, bossX: ex, bossY: ey, bossW: evW };
    const e = this.ev;
    this.bossName = this.add.text(e.x + e.w, e.y + 18 * e.s, '', { fontFamily: UI.FONT, fontSize: `${L.fontMin}px`, fontStyle: 'bold', color: '#ffffff' }).setOrigin(1, 0).setStroke('#18202c', 4).setDepth(62);
    this.eventIcon = tdIcon(this, e.x + 16 * e.s, 0, 'chief', 2 * e.s).setDepth(62).setVisible(false);
    this.eventText = this.add
      .text(e.x + 32 * e.s, 0, '', { fontFamily: UI.FONT, fontSize: `${L.fontMin}px`, fontStyle: 'bold', color: '#ffffff', wordWrap: { width: e.w - 40 * e.s }, lineSpacing: 1 })
      .setStroke('#18202c', 4)
      .setDepth(62);
  }

  /** Táctil: habilidades, oleada, velocidad y pausa en la columna izquierda; Confirmar y Cancelar abajo a la derecha. */
  private buildBarTouch(L: TdTouchLayout) {
    ABILITIES.forEach((id, i) => {
      const r = L.abilities[i];
      const b = this.makeBtn(r.x, r.y, r.w, r.h, '', () => this.useAbility(id));
      b.icon = this.add.image(r.x + r.w / 2, r.y + r.h / 2, towerSkillIcon(this, id)).setDisplaySize(r.w, r.h).setDepth(62);
      b.color = ABILITY_INFO[id].color;
      this.cdTexts.push(this.add.text(r.x + r.w / 2, r.y + r.h / 2, '', { fontFamily: UI.FONT, fontSize: `${L.fontBig}px`, fontStyle: 'bold', color: '#ffffff' }).setOrigin(0.5).setStroke('#18202c', 4).setDepth(64));
      this.barBtns.push(b);
    });
    const R = (r: { x: number; y: number; w: number; h: number }, label: string, act: () => void, en: () => boolean = () => true, color?: number) => {
      const b = this.makeBtn(r.x, r.y, r.w, r.h, label, act, en, L.font, color);
      fitTextIn(b.text, r.w - L.pad * 2, r.h - L.pad, L.font, L.fontMin * 0.8);
      return b;
    };
    this.barBtns.push(R(L.wave, 'Siguiente oleada', () => this.callWave(), () => this.td.phase === 'prep'));
    this.barBtns.push(R(L.speed, 'x1', () => this.cycleSpeed()));
    this.barBtns.push(R(L.pause, 'Pausa', () => this.openPause()));
    this.touchBtns = {
      confirm: R(L.confirm, 'Confirmar', () => this.confirmPending(), () => this.pending !== null, 0x7cf07a),
      cancel: R(L.cancel, 'Cancelar', () => this.touchCancel(), () => true, 0xffc8b8),
    };
    this.touchHint = this.add
      .text(L.map.x + L.map.w / 2, L.map.y + L.map.h - L.pad, '', { fontFamily: UI.FONT, fontSize: `${L.fontMin}px`, color: '#ffffff', align: 'center', wordWrap: { width: L.map.w - L.pad * 4 } })
      .setOrigin(0.5, 1)
      .setStroke('#18202c', 4)
      .setDepth(62);
  }

  private buildBar() {
    if (this.tl) return this.buildBarTouch(this.tl);
    const D = this.dl!;
    // Tecla o botón del mando dibujado en pixel art (no escrito)
    const keyText = (x: number, y: number, a: TdKeyAction, originX = 0, size = 12) => {
      const t = new GlyphText(this, x, y, '', { size, color: NAVY, auto: false, originX }).setDepth(64);
      this.keyTexts.push({ t, a });
    };
    ABILITIES.forEach((id, i) => {
      // Cada habilidad: su cuadro y, en la esquina, la tecla o el botón del mando que la lanza
      const r = D.abilities[i];
      const b = this.makeBtn(r.x, r.y, r.w, r.h, '', () => this.useAbility(id));
      b.icon = this.add.image(r.x + r.w / 2, r.y + r.h / 2, towerSkillIcon(this, id)).setDisplaySize(r.w, r.h).setDepth(62);
      b.color = ABILITY_INFO[id].color;
      this.cdTexts.push(this.add.text(r.x + r.w / 2, r.y + r.h / 2, '', { fontFamily: UI.FONT, fontSize: '19px', fontStyle: 'bold', color: '#ffffff' }).setOrigin(0.5).setStroke('#18202c', 5).setDepth(64));
      keyText(r.x + 4, r.y + r.h - 9, id, 0, 10);
      this.barBtns.push(b);
    });
    const plate = (r: Rect, label: string, act: () => void, en: () => boolean, size: number, key: TdKeyAction) => {
      this.barBtns.push(this.makeBtn(r.x, r.y, r.w, r.h, label, act, en, size));
      keyText(r.x + r.w - 5, r.y + r.h / 2, key, 1, 10);
    };
    plate(D.call, 'Siguiente oleada', () => this.callWave(), () => this.td.phase === 'prep', 12, 'wave');
    plate(D.speed, 'x1', () => this.cycleSpeed(), () => true, 14, 'speed');
    plate(D.pause, '', () => this.openPause(), () => true, 12, 'pause');
    // Ayuda, en la pared de abajo: cambia con lo elegido y con el dispositivo (updateHelp)
    for (let i = 0; i < 2; i++) this.help.push(new GlyphText(this, D.help.x + D.help.w / 2, D.help.y + 10 + i * 14, '', { size: 11, color: '#ffffff', bold: false, originX: 0.5, stroke: '#0b1120', strokeWidth: 4, maxWidth: D.help.w - 12 }).setDepth(62));
  }

  private monTexture(id: number): { key: string; frame?: number; pmd: boolean } {
    const sheet = this.sheets.get(id);
    if (sheet) return { key: pmdKey(id, sheet.hasIdle ? 'idle' : 'walk'), frame: 0, pmd: true };
    return { key: this.staticKey(id), pmd: false };
  }

  /** Sprite de PokeAPI o, si no ha cargado (sin conexión), una Poké Ball de píxeles. */
  private staticKey(id: number): string {
    const k = tdMonKey(id);
    return this.textures.exists(k) && this.textures.get(k).key !== '__MISSING' && this.textures.get(k).getSourceImage().width > 1 ? k : tdIconKey('ball');
  }

  // --- Acciones del jugador ---

  /** Clic o toque en un Pokémon del equipo: lo elige (otra vez, lo suelta). */
  private pickSlot(i: number) {
    if (this.placing === i) return this.cancel();
    this.setPlacing(i);
  }

  private setPlacing(i: number) {
    this.placing = i;
    this.teamSel = i;
    this.selected = null;
    this.moving = null;
    this.roadSel = null;
    this.focus = { zone: 'grid' };
    sfx('select');
  }

  /** Q/E, LB/RB o la rueda: Pokémon anterior o siguiente (sin nada elegido, empieza por el último usado). */
  private cycleTeam(d: number) {
    const n = this.td.team.length;
    if (!n) return;
    this.setPlacing(this.placing === null && this.selected === null ? this.teamSel : cycle(this.placing ?? this.teamSel, d, n));
  }

  private cancel() {
    this.pending = null;
    this.placing = null;
    this.selected = null;
    this.aiming = null;
    this.moving = null;
    this.roadSel = null;
    this.focus = { zone: 'grid' };
  }

  /** Esc o B: cierra la torre, suelta el Pokémon o, si no hay nada elegido, abre la pausa. */
  private back() {
    if (this.moving !== null) {
      // Cancelar el movimiento vuelve a la torre abierta
      this.moving = null;
      this.pending = null;
      this.focus = { zone: 'panel', i: 0 };
      return;
    }
    if (this.placing !== null || this.selected !== null || this.aiming !== null || this.roadSel !== null) return this.cancel();
    this.openPause();
  }

  /** Aceptar sobre una casilla (Enter, Espacio, A, clic o toque). */
  private activateCell(x: number, y: number) {
    if (this.aiming) return this.castAt(this.aiming, x, y);
    if (this.moving !== null) return this.moveTo(x, y);
    const t = this.td.towerAt(x, y);
    if (t) {
      this.placing = null;
      this.roadSel = null;
      this.selected = t.id;
      this.focus = { zone: 'panel', i: 0 };
      sfx('select');
      return;
    }
    if (this.placing !== null) {
      const err = this.td.placeError(this.placing, x, y);
      if (err) {
        sfx('warn');
        this.toast(err, 'warning');
        return;
      }
      const tw = this.td.place(this.placing, x, y)!;
      sfx('buy');
      this.teach('td_wave');
      this.courseEvent('place');
      const cx = sx(x) + CELL / 2;
      const cy = sy(y) + CELL / 2;
      pixRing(this, cx, cy + 10, 30, RARITY_COLORS[tw.mon.rarity], 360, 5);
      if (!lowFx()) starBurst(this, cx, cy, 0xffffff, 4, 0.8, 9);
      // Sigue con el mismo Pokémon mientras pueda colocar más
      if (this.td.placedOf(this.placing) >= this.td.limitOf(this.placing)) this.placing = null;
      return;
    }
    // Con una torre o el camino abiertos, aceptar fuera los cierra
    if (this.selected !== null || (this.roadSel && (this.roadSel.x !== x || this.roadSel.y !== y))) return this.cancel();
    // Camino: trampas y barricada en el panel
    if (this.td.isRoad(x, y)) {
      this.roadSel = { x, y };
      this.focus = { zone: 'panel', i: 0 };
      sfx('select');
      return;
    }
    // Casilla libre sin nada elegido: se elige el último Pokémon usado (el siguiente aceptar lo coloca)
    if (this.freeCells.some((c) => c.x === x && c.y === y) && this.td.team.length) this.setPlacing(Math.min(this.teamSel, this.td.team.length - 1));
  }

  /** Acción `i` del panel de la torre abierta (tecla 1-4, A o clic). */
  private pressPanel(i: number) {
    const b = this.panelBtns[i];
    if (!b) return;
    if (this.focus.zone === 'panel') this.focus.i = i;
    if (!b.enabled()) {
      sfx('warn');
      return;
    }
    sfx('select');
    b.act();
  }

  private selectedTower(): TdTower | undefined {
    return this.selected === null ? undefined : this.td.towers.find((t) => t.id === this.selected);
  }

  private doUpgrade(branch?: 'a' | 'b') {
    const t = this.selectedTower();
    if (!t) return;
    const r = this.td.upgrade(t.id, branch);
    if (r === 'ok') {
      sfx('levelup');
      this.courseEvent('upgrade');
      const cx = sx(t.x) + CELL / 2;
      const cy = sy(t.y) + CELL / 2;
      pixRing(this, cx, cy + 10, 34, 0xffd34d, 420, 5);
      starBurst(this, cx, cy - 10, 0xffd34d, 5, 1, 9);
    } else if (r === 'poor') {
      sfx('warn');
      this.toast('No tienes bastante dinero', 'warning');
    } else if (r === 'branch') {
      this.toast('Elige una rama en el panel (1 o 2)', 'info');
      this.focus = { zone: 'panel', i: 0 };
    }
  }

  private doSell() {
    const t = this.selectedTower();
    if (!t) return;
    const v = this.td.sell(t.id);
    sfx('coin');
    const cx = sx(t.x) + CELL / 2;
    const cy = sy(t.y) + CELL / 2;
    pixDebris(this, cx, cy, RARITY_COLORS[t.mon.rarity], 10, 1, 9);
    this.floatMoney(cx, cy - 10, v);
    this.selected = null;
    if (this.focus.zone === 'panel') this.focus = { zone: 'grid' };
  }

  /** Empieza a mover la torre abierta: el cursor elige la casilla nueva. */
  private startMove() {
    const t = this.selectedTower();
    if (!t) return;
    this.moving = t.id;
    this.pending = null;
    this.cursor = { x: t.x, y: t.y };
    this.focus = { zone: 'grid' };
  }

  private moveTo(x: number, y: number) {
    const t = this.td.towers.find((q) => q.id === this.moving);
    if (!t) return this.cancel();
    // Pulsar la propia torre cancela (en táctil no hay otra forma fácil)
    if (t.x === x && t.y === y) {
      this.moving = null;
      this.focus = { zone: 'panel', i: 0 };
      return;
    }
    const err = this.td.moveError(t.id, x, y);
    if (err) {
      sfx('warn');
      this.toast(err, 'warning');
      return;
    }
    this.td.moveTower(t.id, x, y);
    sfx('buy');
    this.moving = null;
    this.pending = null;
    this.focus = { zone: 'panel', i: 0 };
  }

  private doTrap(kind: TrapKind) {
    const c = this.roadSel;
    if (!c) return;
    const err = this.td.trapError(kind, c.x, c.y);
    if (err) {
      sfx('warn');
      this.toast(err, 'warning');
      return;
    }
    this.td.placeTrap(kind, c.x, c.y);
    sfx('buy');
    pixRing(this, sx(c.x) + CELL / 2, sy(c.y) + CELL / 2, 26, TRAP_INFO[kind].color, 320, 44);
    this.cancel();
  }

  private doBarricade(route: number) {
    const err = this.td.barricadeError(route);
    if (err) {
      sfx('warn');
      this.toast(err, 'warning');
      return;
    }
    this.td.closeRoute(route);
    sfx('door');
    this.cancel();
  }

  private callWave() {
    if (this.td.callNextWave()) sfx('door');
  }

  private cycleSpeed() {
    this.speedIdx = (this.speedIdx + 1) % SPEEDS.length;
  }

  /** Botón o tecla de una habilidad: la global se lanza ya; la de zona se apunta (otra pulsación la lanza en el cursor). */
  private useAbility(id: AbilityId) {
    if (!this.canAct()) return;
    const err = this.td.abilityError(id);
    if (!isZoneAbility(id)) {
      if (err || !this.td.useAbility(id)) {
        sfx('warn');
        this.toast(err ?? 'No disponible', 'warning');
      }
      return;
    }
    if (this.aiming === id) {
      // Táctil con casilla elegida: el botón otra vez la lanza ahí; sin casilla (o sin cursor), cancela
      if (this.tl && this.pending) return this.confirmPending();
      if (currentInput() === 'touch') return this.cancel();
      return this.castAt(id, this.cursor.x, this.cursor.y);
    }
    if (err) {
      sfx('warn');
      this.toast(err, 'warning');
      return;
    }
    this.placing = null;
    this.selected = null;
    this.moving = null;
    this.roadSel = null;
    this.focus = { zone: 'grid' };
    this.aiming = id;
    this.pending = null;
    sfx('select');
  }

  private castAt(id: AbilityId, x: number, y: number) {
    const at = { x: x + 0.5, y: y + 0.5 };
    const err = this.td.abilityError(id, at);
    if (err) {
      sfx('warn');
      this.toast(err, 'warning');
      return;
    }
    this.td.useAbility(id, at);
    this.aiming = null;
    this.pending = null;
  }

  /** Efectos de una habilidad lanzada (llegan como evento del motor). */
  private abilityFx(id: AbilityId, x: number, y: number, hits: { x: number; y: number }[]) {
    const X = (v: number) => OX + v * CELL;
    const Y = (v: number) => OY + v * CELL - 8;
    if (id === 'rayo') {
      sfx('boom');
      for (const p of hits) {
        pixBolt(this, X(p.x) + Phaser.Math.Between(-20, 20), OY - 10, X(p.x), Y(p.y), 0xffd34d, 45);
        pixFlash(this, X(p.x), Y(p.y), 34, 0xffffff, 220, 44);
      }
      if (x || y) pixRing(this, X(x), Y(y) + 8, ABILITY_INFO.rayo.radius * CELL, 0xffd34d, 380, 44);
      this.shakeCam(180, 0.006);
    } else if (id === 'ventisca') {
      sfx('hit');
      const veil = this.add.rectangle(OX, OY, TD_COLS * CELL, TD_ROWS * CELL, 0x8fe0ff, 0.35).setOrigin(0).setDepth(45);
      this.tweens.add({ targets: veil, alpha: 0, duration: 900, onComplete: () => veil.destroy() });
      if (!lowFx()) {
        for (let i = 0; i < 26; i++) typeImpact(this, OX + Math.random() * TD_COLS * CELL, OY + Math.random() * TD_ROWS * CELL, 'ice', 0.8, 2, 46);
      }
      for (const e of this.td.enemies) {
        const p = this.enemyPos(e);
        pixRing(this, p.x, p.y + 8, 24, 0x8fe0ff, 420, 6);
      }
    } else if (id === 'bomba') {
      sfx('boom');
      pixBlast(this, X(x), Y(y), ABILITY_INFO.bomba.radius * CELL, 0xff7a3a, 45);
      pixRing(this, X(x), Y(y) + 8, ABILITY_INFO.bomba.radius * CELL, 0xffd34d, 420, 44);
      if (!lowFx()) pixDebris(this, X(x), Y(y), 0x6a7080, 14, 1.6, 44);
      this.shakeCam(220, 0.01);
    } else {
      sfx('levelup');
      pixRing(this, X(x), Y(y) + 8, ABILITY_INFO.refuerzo.radius * CELL, 0x7cf07a, 500, 44);
      for (const p of hits) starBurst(this, X(p.x), Y(p.y) - 6, 0x7cf07a, 5, 0.9, 44);
    }
  }

  // --- Pausa y resultado ---

  private openPause() {
    if (!this.ready || this.ended || this.overlay) return;
    this.paused = true;
    const c = this.add.container(0, 0).setDepth(100);
    const dim = this.add.rectangle(480, 320, 4000, 4000, 0x000000, 0.6).setInteractive();
    const g = this.add.graphics();
    // Táctil: filas de casi un botón (≥ 48 px CSS) que caben en el alto
    const L = this.tl;
    const rowH = L ? Math.max(48, Math.min(L.btn, Math.floor((640 - L.pad * 2 - L.fontBig * 3) / 4 - 12))) : 48;
    const boxW = L ? Math.max(360, L.font * 17) : 360;
    const boxH = L ? L.fontBig * 3 + 4 * (rowH + 12) + L.pad : 360;
    const boxY = L ? 320 - boxH / 2 : 170;
    drawBox(g, 480 - boxW / 2, boxY, boxW, boxH, { radius: 16 });
    const t = this.add.text(480, L ? boxY + L.fontBig * 1.5 : 205, 'Pausa', { fontFamily: UI.FONT, fontSize: `${L ? L.fontBig * 2 : 30}px`, fontStyle: 'bold', color: NAVY }).setOrigin(0.5);
    c.add([dim, g, t]);
    this.overlay = c;
    this.overlayList = new MenuList(
      this,
      480,
      L ? boxY + L.fontBig * 3 + rowH / 2 : 262,
      ['Continuar', 'Controles', this.course ? 'Saltar este paso' : 'Reiniciar nivel', this.course ? 'Salir del tutorial' : 'Salir a los niveles'],
      (i) => {
        if (i === 0) return this.closePause();
        if (i === 1) return openControls(this);
        const go = () => (i === 2 ? this.restart() : this.toMaps());
        if (this.course) {
          this.closePause();
          return i === 2 ? this.courseEvent('continue') : this.courseEnd(false);
        }
        // Se pierde la partida en curso: se pregunta antes
        const asked = openConfirm(this, i === 2 ? '¿Reiniciar el nivel? Perderás esta partida.' : '¿Salir a los niveles? Perderás esta partida.', (yes) => {
          if (yes) go();
        });
        if (!asked) go();
      },
      { w: boxW - 60, h: rowH, gap: 12, depth: 101, ...(L ? { fontSize: Math.max(24, L.fontBig) } : {}) },
    );
    c.add(this.overlayList.container);
  }

  private closePause() {
    this.overlay?.destroy();
    this.overlay = null;
    this.overlayList = null;
    this.paused = false;
  }

  private restart() {
    goTo(this, 'TowerDefense', this.args);
  }

  private toMaps() {
    if (this.course) return this.courseEnd(false);
    goTo(this, 'TowerDefenseMenu', { mapIdx: this.args.mapIdx, stage: 'levels' });
  }

  private finish() {
    if (this.ended) return;
    if (this.course) return this.courseEnd(true);
    this.ended = true;
    this.placing = null;
    this.selected = null;
    const o = this.td.outcome();
    const stars = starsFor(o.hp, o.maxHp, o.won);
    const rewards = submitTdOutcome({ mapId: this.map.id, level: this.args.level, waves: o.waves, won: o.won, stars, chiefs: o.chiefs });
    // Economía (06/11): primera victoria del día (superar un nivel; el infinito no cuenta), con sus caramelos
    if (o.won && !this.td.endless) {
      const fw = claimFirstWin();
      if (fw.tickets > 0) {
        rewards.firstWin = fw.tickets;
        rewards.tickets += fw.tickets;
        rewards.candies += fw.tickets * CANDY_PER_TICKET;
      }
    }
    // Tickets y caramelos (nunca monedas)
    if (rewards.tickets > 0) addTickets(rewards.tickets);
    if (rewards.candies > 0) addCandies(rewards.candies);
    if (!o.won) {
      const b = this.basePos();
      pixBlast(this, b.x, b.y, 60, 0xff5a4a, 50);
      this.shakeCam(400, 0.012);
    }
    this.time.delayedCall(o.won ? 700 : 1000, () => this.showResult(o.won, stars, o.waves, rewards));
  }

  private showResult(won: boolean, stars: number, waves: number, r: TdRewards) {
    sfx(won ? 'clear' : 'faint');
    const c = this.add.container(0, 0).setDepth(100);
    this.overlay = c;
    const dim = this.add.rectangle(480, 320, 4000, 4000, 0x000000, 0.65).setInteractive();
    const g = this.add.graphics();
    drawBox(g, 230, 86, 500, 486, { radius: 18 });
    // Cinta del título
    const endless = this.td.endless;
    const ribbon = this.add.graphics();
    const rc = endless ? 0x8a5ae0 : won ? 0x2ecc71 : 0xe53935;
    ribbon.fillStyle(0x18202c, 1).fillRect(236, 118, 18, 44).fillRect(706, 118, 18, 44);
    ribbon.fillStyle(darken(rc), 1).fillRect(240, 122, 12, 36).fillRect(708, 122, 12, 36);
    ribbon.fillStyle(0x18202c, 1).fillRect(250, 100, 460, 62);
    ribbon.fillStyle(rc, 1).fillRect(254, 104, 452, 54);
    ribbon.fillStyle(0xffffff, 0.25).fillRect(254, 104, 452, 6);
    ribbon.fillStyle(darken(rc), 1).fillRect(254, 152, 452, 6);
    const title = endless ? `¡Has llegado a la oleada ${waves}!` : won ? '¡Nivel superado!' : 'La base ha caído';
    const tt = this.add.text(480, 131, title, { fontFamily: UI.FONT, fontSize: '28px', fontStyle: 'bold', color: '#ffffff' }).setOrigin(0.5).setStroke('#18202c', 6);
    c.add([dim, g, ribbon, tt]);
    if (!endless) {
      for (let i = 0; i < 3; i++) {
        const on = i < stars;
        const s = tdIcon(this, 400 + i * 80, i === 1 ? 206 : 216, on ? 'star' : 'starOff', 0.1);
        c.add(s);
        this.tweens.add({
          targets: s,
          scale: i === 1 ? 7.5 : 6,
          duration: 320,
          delay: 300 + i * 260,
          ease: 'Back.easeOut',
          onStart: () => {
            if (on) sfx('coin');
          },
          onComplete: () => {
            if (on) starBurst(this, s.x, s.y, 0xffd34d, 6, 1.2, 102);
            // Las estrellas conseguidas laten un poco
            if (on && !lowFx()) this.tweens.add({ targets: s, scale: s.scale * 1.08, yoyo: true, repeat: -1, duration: 600, ease: 'Sine.easeInOut' });
          },
        });
      }
    } else {
      const sk = tdIcon(this, 480, 214, 'skull', 6);
      c.add(sk);
    }
    const lines: string[] = [];
    lines.push(endless ? (r.newRecord ? '¡Nuevo récord en este mapa!' : 'Sin mejorar el récord') : `Oleadas superadas: ${waves}/${this.td.totalWaves}`);
    lines.push(`Vida de la base: ${this.td.hp}/${this.td.maxHp} · Derrotados: ${this.td.kills}`);
    const prize: string[] = [];
    if (r.tickets) prize.push(`+${r.tickets} tickets`);
    if (r.candies) prize.push(`+${r.candies} caramelos`);
    if (prize.length) lines.push(prize.join(' · '));
    if (r.chiefTickets) lines.push(`Jefes vencidos: ${this.td.chiefsBeaten} (+${r.chiefTickets} tickets)`);
    if (r.firstWin) lines.push(`¡Primera victoria del día! (+${r.firstWin} tickets)`);
    if (r.newStars) lines.push(`¡${r.newStars} ${r.newStars === 1 ? 'estrella nueva' : 'estrellas nuevas'}! (premio extra)`);
    if (accountInfo().mode === 'guest') lines.push('Invitado: el progreso no se guarda al cerrar');
    const body = this.add
      .text(480, 266, lines.join('\n'), { fontFamily: UI.FONT, fontSize: '18px', color: NAVY, align: 'center', lineSpacing: 6 })
      .setOrigin(0.5, 0);
    c.add(body);
    if (won) confetti(this, 250, 710, 90, 101);
    const opts: { label: string; act: () => void }[] = [];
    const nextLevel = this.args.level + 1;
    if (won && !endless && nextLevel <= this.map.levels && isLevelUnlocked(loadTdProgress(), this.args.mapIdx, nextLevel)) {
      opts.push({ label: `Siguiente: nivel ${nextLevel}`, act: () => goTo(this, 'TowerDefense', { ...this.args, level: nextLevel }) });
    }
    opts.push({ label: 'Reintentar', act: () => this.restart() });
    opts.push({ label: 'Elegir nivel', act: () => this.toMaps() });
    // Móvil: los botones medían ~31 px reales de alto; algo más altos y con el último un poco más abajo
    const mob = mobileUi();
    const bh = mob ? 48 : 42;
    const step = bh + (mob ? 6 : 8);
    const lastY = mob ? 548 : 540;
    this.overlayList = new MenuList(this, 480, lastY - (opts.length - 1) * step, opts.map((o) => o.label), (i) => opts[i].act(), { w: 320, h: bh, gap: step - bh, fontSize: 20, depth: 101 });
    c.add(this.overlayList.container);
  }

  // --- Bucle ---

  update(time: number, delta: number) {
    if (!this.ready) return;
    this.readInput(delta);
    this.tmap?.update(delta);
    this.lessonTick();
    this.courseTick();
    const playing = !this.paused && !this.ended && !this.overlay;
    const waiting = playing && !this.artReady();
    // Si la espera se nota, se dice (el aviso sigue puesto mientras dure)
    this.waitMs = waiting ? this.waitMs + delta : 0;
    if (this.waitMs > 600) this.toasts.show('Cargando los Pokémon de la oleada…', { kind: 'info', ms: 900 });
    if (playing && !waiting) {
      this.td.step((Math.min(delta, 100) / 1000) * SPEEDS[this.speedIdx]);
      for (const e of this.td.drainEvents()) this.onEvent(e);
      if (this.td.over) this.finish();
      else if (this.td.perkChoice && !this.perkUi) this.openPerks(this.td.perkChoice);
    }
    this.syncEnemies(time);
    this.syncTowers();
    this.syncShots();
    if (time - this.lastAmbient > 90) {
      this.lastAmbient = time;
      this.drawAmbient(time);
    }
    this.drawTowersLayer(time);
    this.drawOverlay(time);
    this.drawUi(time);
  }

  /** Dirección que se mantiene pulsada ahora (teclado y mando), para el cursor con repetición. */
  private heldDir(): { dx: number; dy: number } {
    const k = this.keys;
    const pad = this.input.gamepad?.getPad(0);
    const p = pad && pad.connected ? pad : null;
    const right = k.RIGHT.isDown || k.D.isDown || !!(p && (p.right || p.leftStick.x > 0.5));
    const left = k.LEFT.isDown || k.A.isDown || !!(p && (p.left || p.leftStick.x < -0.5));
    const down = k.DOWN.isDown || k.S.isDown || !!(p && (p.down || p.leftStick.y > 0.5));
    const up = k.UP.isDown || k.W.isDown || !!(p && (p.up || p.leftStick.y < -0.5));
    return { dx: (right ? 1 : 0) - (left ? 1 : 0), dy: (down ? 1 : 0) - (up ? 1 : 0) };
  }

  private readInput(delta: number) {
    const s = this.nav.read();
    const pb = this.pad.read();
    const J = Phaser.Input.Keyboard.JustDown;
    const k = this.keys;
    // Se leen siempre (si no, una pulsación vieja saltaría al abrir una torre)
    const num = [k.ONE, k.TWO, k.THREE, k.FOUR, k.FIVE].findIndex((key) => J(key));
    if (this.perkUi) {
      const d = this.heldDir();
      const st = this.repeat.update(d.dx, d.dy, delta);
      const n = this.perkUi.cards.length;
      if (st.dx || st.dy) this.focusPerk(cycle(this.perkUi.i, st.dx || st.dy, n));
      if (num >= 0 && num < n) this.pickPerk(num);
      else if (s.ok) this.pickPerk(this.perkUi.i);
      return;
    }
    if (this.overlayList) {
      this.repeat.update(0, 0, delta);
      if (this.paused && (s.back || s.pause)) return this.closePause();
      if (s.dy) this.overlayList.move(s.dy);
      if (s.ok) this.overlayList.activate();
      return;
    }
    if (this.ended) return;
    if (s.pause) return this.openPause();
    if (J(k.Z) || pb.has('LT')) this.useAbility('rayo');
    if (J(k.X) || pb.has('RT')) this.useAbility('ventisca');
    if (J(k.C) || pb.has('Y')) this.useAbility('bomba');
    if (J(k.V) || pb.has('L3')) this.useAbility('refuerzo');
    if (J(k.N) || pb.has('X')) this.callWave();
    if (J(k.F) || pb.has('R3')) this.cycleSpeed();
    if (J(k.Q) || pb.has('LB')) this.cycleTeam(-1);
    if (J(k.E) || pb.has('RB')) this.cycleTeam(1);
    if (s.back) return this.back();
    const d = this.heldDir();
    const step = this.repeat.update(d.dx, d.dy, delta);
    const f = this.focus;
    if (f.zone === 'panel') {
      const m = this.panelBtns.length;
      if (!m || (!this.selectedTower() && !this.roadSel)) {
        this.focus = { zone: 'grid' };
        return;
      }
      if (step.dy || step.dx) f.i = cycle(f.i, step.dy || step.dx, m);
      if (num >= 0 && num < m) this.pressPanel(num);
      else if (s.ok) this.pressPanel(f.i);
      return;
    }
    if (step.dx || step.dy) this.cursor = stepCursor(this.cursor, step.dx, step.dy, TD_COLS, TD_ROWS);
    if (s.ok) this.activateCell(this.cursor.x, this.cursor.y);
  }

  // --- Eventos del motor → efectos ---

  private onEvent(e: TdEvent) {
    const X = (x: number) => OX + x * CELL;
    const Y = (y: number) => OY + y * CELL;
    switch (e.t) {
      case 'fire': {
        const t = this.td.towers.find((q) => q.id === e.towerId);
        if (t && e.special) {
          const cx = sx(t.x) + CELL / 2;
          const cy = sy(t.y) + CELL / 2 - 12;
          pixFlash(this, cx, cy, 26, typeColor(t.mon.types[0]), 200, 30);
          this.floatText(cx, cy - 24, t.mega ? megaMoveOf(t.mon) : specialMoveOf(t.mon), t.mega ? '#ffb8f0' : '#ffe9a8', 13);
        }
        if (Math.random() < 0.2) sfx('shot');
        break;
      }
      case 'hit': {
        const x = X(e.x);
        const y = Y(e.y) - 8;
        if (!lowFx() || e.special) typeImpact(this, x, y, e.type, e.special ? 1.3 : 0.7, e.special ? 12 : 4, 30);
        // Salpicadura: círculo real (antes achatado al 60 % y 2 px más arriba, y daba fuera del anillo)
        if (e.splash > 0) pixRing(this, x, y + 8, e.splash * CELL, typeColor(e.type), 300, 7, 1);
        if (e.special) pixBlast(this, x, y, 28, typeColor(e.type), 31);
        // Números: siempre los críticos, súper eficaces y especiales; los normales, uno de cada tres (para no tapar el mapa)
        if (e.mul >= 2 || e.crit || e.special || (!lowFx() && Math.random() < 0.34)) {
          damageNumber(this, x, y - 14, e.dmg, {
            crit: e.crit || e.special,
            color: e.mul >= 2 ? '#ffd34d' : e.mul < 1 ? '#9aa4b8' : e.shielded ? '#8fd0ff' : undefined,
            depth: 50,
          });
        }
        if (e.mul >= 2 && Math.random() < 0.2) this.floatText(x, y - 36, '¡Súper eficaz!', '#ffd34d', 12);
        break;
      }
      case 'chain':
        for (let i = 1; i < e.pts.length; i++) pixBolt(this, X(e.pts[i - 1].x), Y(e.pts[i - 1].y) - 8, X(e.pts[i].x), Y(e.pts[i].y) - 8, typeColor(e.type), 32);
        break;
      case 'kill': {
        const x = X(e.x);
        const y = Y(e.y) - (e.air ? 26 : 8);
        pixDebris(this, x, y, 0xffffff, e.boss ? 24 : 8, e.boss ? 2 : 1, 30);
        this.floatMoney(x, y - 10, e.money);
        if (e.boss || e.chief) {
          sfx('roar');
          pixBlast(this, x, y, e.boss ? 70 : 54, 0xffd34d, 31);
          starBurst(this, x, y, 0xffd34d, 10, 1.6, 32);
          this.shakeCam(320, 0.01);
          this.toast(e.boss ? `¡Has vencido a ${CHIEF_NAMES[e.species] ?? 'el jefe legendario'}!` : `¡Minijefe vencido! +${e.money} $ y tickets al acabar`, 'reward');
        } else sfx('hit');
        break;
      }
      case 'leak': {
        sfx('hurt');
        this.baseFlash = 260;
        const b = this.basePos();
        damageNumber(this, b.x, b.y - 30, e.dmg, { color: '#ff5a4a', depth: 50 });
        hitSpark(this, b.x, b.y - 6, 0xff5a4a, 8, 1.2, 31);
        this.shakeCam(140, 0.004);
        break;
      }
      case 'heal':
        if (!e.base && !lowFx()) damageNumber(this, X(e.x), Y(e.y) - 22, e.amount, { heal: true, depth: 50 });
        break;
      case 'shieldBreak':
        pixDebris(this, X(e.x), Y(e.y) - 8, 0x8fd0ff, 10, 1, 31);
        hitSpark(this, X(e.x), Y(e.y) - 8, 0x8fd0ff, 6, 1, 31);
        break;
      case 'bossPhase':
        sfx('enrage');
        phaseShock(this, X(e.x), Y(e.y), 0xff5a4a, 1.4, 30);
        this.toast(e.phase === 2 ? '¡El jefe llama a su escolta!' : '¡El jefe se enfurece y recupera el escudo!', 'danger');
        break;
      case 'waveStart':
        sfx(e.boss ? 'roar' : 'door');
        playTdChief(!!(e.boss || e.chief), this.musicTheme);
        this.toast(e.boss ? `Oleada ${e.wave}: ¡jefe legendario!` : e.chief ? `Oleada ${e.wave}: ¡minijefe!` : `Oleada ${e.wave}`, e.boss || e.chief ? 'danger' : 'info');
        if (e.event) this.eventStartFx(e.event);
        if (e.theme) this.toast(TRICK_INFO[e.theme as TrickKind].tip, 'warning');
        if (e.adapt) this.toast(`Los Adaptables resisten ${typeNameEs(e.adapt)} en esta oleada`, 'danger');
        this.syncDoors();
        if (e.wave >= 2) this.teach('td_skills');
        this.courseEvent('wave');
        break;
      case 'waveEnd':
        sfx('clear');
        this.courseEvent('waveEnd');
        playTdChief(false, this.musicTheme);
        this.toast(`Oleada superada: +${e.bonus} $${e.perfect ? ' (sin fugas)' : ''}${e.farm ? ` · granjas +${e.farm} $` : ''}${e.interest ? ` · hucha +${e.interest} $` : ''}`, 'reward');
        break;
      case 'chiefIntro':
        this.chiefIntro(e.species, e.skills.map((k) => CHIEF_SKILL_INFO[k].name));
        break;
      case 'chiefWarn': {
        const c = this.td.enemies.find((q) => q.id === e.id);
        const info = CHIEF_SKILL_INFO[e.skill];
        sfx('warn');
        if (c) {
          const p = this.enemyPos(c);
          this.floatText(p.x, p.y - 64, `¡${info.name}!`, '#ffe9a8', 14);
        }
        this.toast(`${CHIEF_NAMES[c?.def.species ?? 0] ?? 'El minijefe'} prepara ${info.name}: ${info.desc.toLowerCase()}`, 'danger');
        break;
      }
      case 'chiefSkill': {
        const info = CHIEF_SKILL_INFO[e.skill];
        const x = X(e.x);
        const y = Y(e.y) - 8;
        if (e.skill === 'aturdir') {
          sfx('boom');
          pixRing(this, x, y + 8, e.r * CELL, info.color, 360, 44, 1);
        } else if (e.skill === 'invocar') {
          sfx('enrage');
          phaseShock(this, x, y, info.color, 1.1, 30);
        } else if (e.skill === 'curar') {
          if (e.ok) {
            sfx('heal');
            pixRing(this, x, y, 40, info.color, 420, 44);
          } else {
            sfx('hit');
            this.toast('¡Recuperación cortada!', 'reward');
            pixDebris(this, x, y, info.color, 10, 1, 44);
          }
        } else if (e.skill === 'acelerar') {
          sfx('enrage');
          pixRing(this, x, y + 8, 30, info.color, 300, 44);
        } else {
          sfx('enrage');
          pixRing(this, x, y, 34, info.color, 420, 44);
          this.toast('¡El jefe se cubre con su Coraza!', 'danger');
        }
        break;
      }
      case 'stun':
        for (const id of e.towerIds) {
          const t = this.td.towers.find((q) => q.id === id);
          if (!t) continue;
          const cx = sx(t.x) + CELL / 2;
          const cy = sy(t.y) + CELL / 2;
          pixBolt(this, cx - 10, cy - 30, cx + 6, cy, 0xffd34d, 45);
          hitSpark(this, cx, cy - 10, 0xffd34d, 6, 1, 45);
        }
        break;
      case 'stormWarn':
        if (Math.random() < 0.5) sfx('warn');
        break;
      case 'storm':
        sfx('boom');
        pixBolt(this, X(e.x) + Phaser.Math.Between(-24, 24), OY - 10, X(e.x), Y(e.y), 0xfff6b0, 45);
        pixFlash(this, X(e.x), Y(e.y), e.r * CELL, 0xffffff, 200, 44);
        break;
      case 'eventEnd':
        this.toast(`Se acaba: ${WAVE_EVENT_INFO[e.id].name}`, 'info');
        break;
      case 'perk': {
        sfx('levelup');
        this.toast(`Mejora: ${perkName(e.perk, typeNameEs)}`, 'reward');
        for (const id of e.towerIds) {
          const t = this.td.towers.find((q) => q.id === id);
          if (t) pixRing(this, sx(t.x) + CELL / 2, sy(t.y) + CELL / 2 + 10, 34, 0x7cf07a, 420, 44);
        }
        break;
      }
      case 'ability':
        this.courseEvent('skill');
        this.abilityFx(e.id, e.x, e.y, e.hits);
        break;
      case 'farm': {
        const t = this.td.towers.find((q) => q.id === e.towerId);
        if (t) {
          const cx = sx(t.x) + CELL / 2;
          const cy = sy(t.y);
          this.floatMoney(cx, cy, e.amount);
          if (!lowFx()) starBurst(this, cx, cy + 10, 0xffd34d, 4, 0.8, 30);
        }
        break;
      }
      case 'evolve': {
        const t = this.td.towers.find((q) => q.id === e.towerId);
        const v = this.towerViews.get(e.towerId);
        if (t) {
          sfx('evolve');
          const cx = sx(t.x) + CELL / 2;
          const cy = sy(t.y) + CELL / 2;
          const done = () => {
            if (!v || !v.spr.active) return;
            this.setTowerSprite(v, t.evolved ?? t.mon.id);
            evolveBurst(this, cx, cy - 12, cy + 8);
          };
          if (lowFx() || !v) done();
          else {
            evolveGlow(this, v.spr, 900, 35);
            this.time.delayedCall(900, done);
          }
          const evoName = t.evolved ? this.names.get(t.evolved) : null;
          this.toast(
            t.evolved
              ? `¡${t.mon.name} evoluciona${evoName ? ` en ${evoName}` : ''}! Ataque: ${specialMoveOf(t.mon)}`
              : `¡${t.mon.name}: nivel final! Ataque: ${specialMoveOf(t.mon)}`,
            'reward',
          );
        }
        break;
      }
      case 'mega':
        this.onMega(e.towerId);
        break;
      case 'dodge':
        if (this.time.now - this.lastDodge > 450) {
          this.lastDodge = this.time.now;
          this.floatText(X(e.x), Y(e.y) - 30, '¡Esquiva!', '#f0f0ff', 11);
        }
        break;
      case 'sabWarn': {
        const t = this.td.towers.find((q) => q.id === e.towerId);
        if (t) this.floatText(sx(t.x) + CELL / 2, sy(t.y) - 10, '¡Sabotaje!', '#ff8a7a', 12);
        sfx('warn');
        break;
      }
      case 'split':
        pixRing(this, X(e.x), Y(e.y) - 6, 22, 0x7cf07a, 260, 31);
        if (!lowFx()) pixDebris(this, X(e.x), Y(e.y) - 6, 0x7cf07a, 6, 0.8, 31);
        break;
      case 'trap':
        if (e.kind === 'mina') {
          sfx('boom');
          pixBlast(this, X(e.x), Y(e.y) - 6, e.r * CELL, 0xff7a3a, 45);
          if (!lowFx()) pixDebris(this, X(e.x), Y(e.y), 0x6a7080, 10, 1.2, 44);
          this.shakeCam(160, 0.006);
        } else {
          pixRing(this, X(e.x), Y(e.y), 22, 0xe8ecf4, 300, 44);
        }
        break;
      case 'routeOpen':
        sfx('enrage');
        phaseShock(this, X(e.x), Y(e.y), 0xb08aff, 1.2, 30);
        pixDebris(this, X(e.x), Y(e.y), 0x6a7080, 14, 1.4, 44);
        this.shakeCam(260, 0.008);
        this.toast(`¡Se abre ${e.label === 'Entrada nueva' ? 'una entrada nueva' : e.label === 'Atajo' ? 'un atajo' : 'un camino alternativo'}!`, 'danger');
        break;
      case 'routeClosed':
        pixRing(this, X(e.x), Y(e.y), 30, 0xb8864a, 360, 44);
        this.toast(`Ruta cerrada con barricada (${this.td.barricades[e.path] ?? 0} oleadas)`, 'reward');
        break;
      case 'routeReopen':
        pixDebris(this, X(e.x), Y(e.y), 0xb8864a, 10, 1, 44);
        this.toast('La barricada se rompe: la ruta vuelve a abrirse', 'warning');
        break;
      case 'move': {
        const t = this.td.towers.find((q) => q.id === e.towerId);
        if (t) {
          pixRing(this, sx(e.fromX) + CELL / 2, sy(e.fromY) + CELL / 2 + 10, 26, 0x8a90a0, 300, 44);
          pixRing(this, sx(t.x) + CELL / 2, sy(t.y) + CELL / 2 + 10, 30, RARITY_COLORS[t.mon.rarity], 360, 44);
        }
        break;
      }
      case 'duo': {
        const a = this.td.towers.find((q) => q.id === e.a);
        const b = this.td.towers.find((q) => q.id === e.b);
        if (a && b) {
          const ax = sx(a.x) + CELL / 2;
          const ay = sy(a.y) + CELL / 2 - 12;
          const bx = sx(b.x) + CELL / 2;
          const by = sy(b.y) + CELL / 2 - 12;
          pixBolt(this, ax, ay, X(e.x), Y(e.y) - 8, typeColor(a.mon.types[0]), 46);
          pixBolt(this, bx, by, X(e.x), Y(e.y) - 8, typeColor(b.mon.types[0]), 46);
          pixBlast(this, X(e.x), Y(e.y) - 8, 40, 0xffd34d, 46);
          if (!lowFx()) starBurst(this, (ax + bx) / 2, (ay + by) / 2, 0xffd34d, 6, 1, 46);
          this.floatText((ax + bx) / 2, Math.min(ay, by) - 22, `¡${e.name}!`, '#ffd34d', 13);
          sfx('boom');
        }
        break;
      }
      default:
        break;
    }
  }

  /** Evento de oleada que empieza: aviso arriba (el banner de la derecha sigue enseñando lo que le queda). */
  private eventStartFx(id: WaveEventId) {
    const info = WAVE_EVENT_INFO[id];
    sfx('warn');
    this.toast(`${info.name}: ${info.desc.toLowerCase()}`, id === 'monedas' ? 'reward' : 'warning');
    if (id === 'monedas' && !lowFx()) for (let i = 0; i < 8; i++) this.floatMoney(OX + 60 + Math.random() * (TD_COLS * CELL - 120), OY + 40 + Math.random() * 120, 0);
  }

  /** Presentación corta del minijefe (pseudolegendario o ultraente): ficha que entra por la derecha (arriba, nunca en el centro). */
  private chiefIntro(species: number, skills: string[]) {
    sfx('roar');
    const name = CHIEF_NAMES[species] ?? 'Minijefe';
    const w = 300;
    const h = 62;
    const m = this.mapArea();
    const x = m.x + m.w - w - 8;
    const y = m.y + 44;
    const c = this.add.container(lowFx() ? 0 : 340, 0).setDepth(72);
    const g = this.add.graphics();
    drawBox(g, x, y, w, h, { radius: 10 });
    g.fillStyle(0xe53935, 1).fillRect(x + 6, y + 6, 6, h - 12);
    const ic = tdIcon(this, x + 36, y + 22, 'chief', 3);
    const tex = this.monTexture(species);
    const mon = this.add.image(x + 36, y + 44, tex.key, tex.frame);
    mon.setScale((28 / Math.max(1, mon.width, mon.height)) * (tex.pmd ? 1.6 : 1.4));
    const t1 = this.add.text(x + 62, y + 8, `MINIJEFE · ${name}`, { fontFamily: UI.FONT, fontSize: '17px', fontStyle: 'bold', color: UI.bad });
    const t2 = this.add.text(x + 62, y + 32, `${bigMonLabel(species)} · ${skills.join(' · ')}`, { fontFamily: UI.FONT, fontSize: '12px', color: NAVY, wordWrap: { width: w - 70 } });
    c.add([g, ic, mon, t1, t2]);
    if (!lowFx()) this.tweens.add({ targets: c, x: 0, duration: 260, ease: 'Back.easeOut' });
    this.time.delayedCall(2800, () => {
      if (!c.active) return;
      this.tweens.add({ targets: c, alpha: 0, x: lowFx() ? 0 : 340, duration: 260, onComplete: () => c.destroy() });
    });
  }

  // --- Mejoras entre oleadas ---

  private openPerks(list: Perk[]) {
    if (this.ended || this.perkUi || this.overlay) return;
    this.cancel();
    const c = this.add.container(0, 0).setDepth(100);
    // En medio del mapa, no de la pantalla
    const area = this.mapArea();
    const mx = area.x + area.w / 2;
    const top = area.y + area.h / 2 - 110;
    const dim = this.add.rectangle(480, 320, 4000, 4000, 0x000000, 0.55).setInteractive();
    const epic = list.some((p) => p.epic);
    const title = this.add
      .text(mx, top - 34, epic ? '¡Jefe vencido! Elige una mejora épica' : 'Elige una mejora', { fontFamily: UI.FONT, fontSize: '24px', fontStyle: 'bold', color: epic ? '#e0c8ff' : '#ffffff' })
      .setOrigin(0.5)
      .setStroke('#18202c', 6);
    const g = this.add.graphics();
    c.add([dim, g, title]);
    const w = 220;
    const h = 260;
    const gap = 16;
    const x0 = mx - (list.length * w + (list.length - 1) * gap) / 2;
    const cards = list.map((_, i) => ({ x: x0 + i * (w + gap), y: top, w, h }));
    const keys: GlyphText[] = [];
    list.forEach((p, i) => {
      const r = cards[i];
      const ic = tdIcon(this, r.x + w / 2, r.y + 62, PERK_ICON[p.id], 5);
      const kind = TOWER_PERKS.has(p.id) ? 'Mejora de torre' : 'Reliquia';
      const t0 = this.add.text(r.x + w / 2, r.y + 112, `${p.epic ? 'Épica · ' : ''}${kind}`, { fontFamily: UI.FONT, fontSize: '11px', fontStyle: 'bold', color: p.epic ? '#d49cff' : UI.textSoft }).setOrigin(0.5, 0);
      const t1 = this.add.text(r.x + w / 2, r.y + 130, perkName(p, typeNameEs), { fontFamily: UI.FONT, fontSize: '17px', fontStyle: 'bold', color: NAVY, align: 'center', wordWrap: { width: w - 20 } }).setOrigin(0.5, 0);
      const t2 = this.add.text(r.x + w / 2, r.y + 160, perkDesc(p, typeNameEs), { fontFamily: UI.FONT, fontSize: '13px', color: NAVY, align: 'center', wordWrap: { width: w - 24 }, lineSpacing: 2 }).setOrigin(0.5, 0);
      const k = new GlyphText(this, r.x + w / 2, r.y + h - 26, '', { size: 13, color: NAVY, originX: 0.5, auto: false });
      keys.push(k);
      const zone = this.add.zone(r.x, r.y, w, h).setOrigin(0).setInteractive({ useHandCursor: true });
      zone.on('pointerover', () => this.focusPerk(i));
      zone.on('pointerdown', (ptr: Phaser.Input.Pointer) => {
        if (!ptr.rightButtonDown()) this.pickPerk(i);
      });
      c.add([ic, t0, t1, t2, zone]);
      c.add(k);
    });
    this.overlay = c;
    this.perkUi = { c, g, i: 0, cards, keys };
    this.focusPerk(0);
    sfx('select');
  }

  private focusPerk(i: number) {
    const u = this.perkUi;
    if (!u) return;
    u.i = i;
    const list = this.td.perkChoice ?? [];
    const g = u.g;
    g.clear();
    const dev = currentInput() as TdDevice;
    u.cards.forEach((r, k) => {
      const p = list[k];
      const on = k === i;
      const band = !p ? 0x2e86de : p.epic ? 0xb08aff : TOWER_PERKS.has(p.id) ? 0x2ecc71 : 0x2e86de;
      drawBox(g, r.x, r.y, r.w, r.h, { selected: on, border: band });
      // Hornacina del icono, con el resplandor de su clase
      drawBox(g, r.x + 62, r.y + 20, r.w - 124, 86, { fill: mixColor(band, COLORS.ink, 0.72), border: band });
      // Tecla para elegirla (1 2 3 en teclado; con mando, A en la marcada)
      const glyph = dev === 'gamepad' ? (on ? '{pad:A}' : '') : dev === 'keyboard' ? `{key:${k + 1}}` : '';
      u.keys[k].setText(glyph, dev);
    });
  }

  private pickPerk(i: number) {
    const u = this.perkUi;
    if (!u) return;
    if (!this.td.choosePerk(i)) return;
    u.c.destroy();
    this.perkUi = null;
    this.overlay = null;
  }

  /** Nivel 6: destello de megaevolución (megaFx) y cambio al sprite de la forma mega de PokeAPI si lo hay. */
  private onMega(towerId: number) {
    const t = this.td.towers.find((q) => q.id === towerId);
    if (!t || t.mega === null) return;
    const v = this.towerViews.get(towerId);
    const cx = sx(t.x) + CELL / 2;
    const cy = sy(t.y) + CELL / 2;
    sfx('evolve');
    const ms = towerMegaFx(this, cx, cy - 8, cy + 16, typeColor(t.mon.types[0]), 40);
    if (v && !lowFx()) evolveGlow(this, v.spr, ms * 0.7, 35);
    const species = t.mega;
    const name = this.names.get(species) ?? (t.evolved ? null : t.mon.name);
    this.toast(`¡${name ? `Mega ${name}` : `${t.mon.name} megaevoluciona`}! Ataque: ${megaMoveOf(t.mon)}`, 'reward');
    const form = megaSpriteName(species);
    const key = `tdmega-${species}`;
    const swap = () => {
      const view = this.towerViews.get(towerId);
      if (!view || !view.spr.active || !this.textures.exists(key)) return;
      view.spr.anims.stop();
      view.pmd = false;
      view.id = -species;
      view.spr.setTexture(key).setScale((46 / Math.max(1, view.spr.width)) * 1.5);
    };
    if (!form) return;
    const loaded = this.textures.exists(key)
      ? Promise.resolve(true)
      : fetchFormSprites(form).then(
          (sp) =>
            new Promise<boolean>((res) => {
              if (!sp?.front || !this.scene.isActive()) return res(false);
              this.load.image(key, sp.front);
              this.load.once(Phaser.Loader.Events.COMPLETE, () => res(this.textures.exists(key)));
              this.load.start();
            }),
        );
    void loaded.then((ok) => {
      if (ok) this.time.delayedCall(Math.max(0, ms * 0.73), swap);
    });
  }

  private floatText(x: number, y: number, text: string, color: string, size = 14) {
    const t = this.add.text(x, y, text, { fontFamily: UI.FONT, fontSize: `${size}px`, fontStyle: 'bold', color }).setOrigin(0.5).setStroke('#18202c', 4).setDepth(52);
    this.tweens.add({ targets: t, y: y - 22, alpha: 0, duration: 900, ease: 'Quad.easeOut', onComplete: () => t.destroy() });
  }

  private floatMoney(x: number, y: number, n: number) {
    const coin = tdIcon(this, x - 14, y, 'coin', 2).setDepth(52);
    const t = this.add.text(x - 6, y, `+${n}`, { fontFamily: UI.FONT, fontSize: '14px', fontStyle: 'bold', color: '#ffd34d' }).setOrigin(0, 0.5).setStroke('#18202c', 4).setDepth(52);
    this.tweens.add({
      targets: [coin, t],
      y: y - 26,
      alpha: 0,
      duration: 900,
      ease: 'Quad.easeOut',
      onComplete: () => {
        coin.destroy();
        t.destroy();
      },
    });
  }

  // --- Sprites ---

  private basePos() {
    const b = baseCell(this.map);
    return { x: sx(b.x) + CELL / 2, y: sy(b.y) + CELL / 2 };
  }

  /** Dónde se ve un enemigo. Al salir viene desde dentro de su puerta: alcanza su sitio de verdad en las primeras casillas. */
  private enemyPos(e: TdEnemy) {
    const d = e.dist < EMERGE ? this.doors.find((q) => q.routes.includes(e.route)) : undefined;
    const back = d ? d.lead * (1 - e.dist / EMERGE) : 0;
    return { x: OX + (e.x - (d?.dx ?? 0) * back) * CELL, y: OY + (e.y - (d?.dy ?? 0) * back) * CELL - (e.def.air ? 26 : 6) };
  }

  private syncEnemies(time: number) {
    const alive = new Set<number>();
    for (const e of this.td.enemies) {
      alive.add(e.id);
      let v = this.enemyViews.get(e.id);
      if (!v) {
        v = this.makeEnemyView(e);
        this.enemyViews.set(e.id, v);
      }
      const p = this.enemyPos(e);
      // Voladores: siguen el camino por encima, con un vuelo suave (sube y baja, se mece) y la sombra en el suelo,
      // separada del cuerpo, que se encoge y se aclara cuando sube
      const fly = e.def.air && !lowFx() ? Math.sin(time / 200 + v.bob) : 0;
      const bob = fly * 5;
      v.spr.setPosition(p.x, p.y + bob).setDepth(e.dist < EMERGE / 2 ? 5 : 10 + e.y + (e.def.air ? 20 : 0));
      if (e.def.air) v.spr.setRotation(lowFx() ? 0 : Math.sin(time / 330 + v.bob) * 0.08);
      const feet = !e.def.air ? feetOf(v.spr) : null;
      const groundY = feet ? v.spr.y + (feet.bottom - v.spr.originY * v.spr.frame.height) * v.spr.scaleY : p.y + (e.def.air ? 36 : 16);
      v.shadow.setPosition(feet ? v.spr.x + (feet.cx - v.spr.originX * v.spr.frame.width) * v.spr.scaleX : p.x, groundY).setDepth(2);
      if (e.def.air) sizeShadow(v.shadow, v.shadowSize[0] * (1 + fly * 0.12), v.shadowSize[1] * (1 + fly * 0.12)).setAlpha(0.5 + fly * 0.1);
      const row = dir8Row(e.dx, e.dy, v.row);
      if (row !== v.row && v.pmd) {
        v.row = row;
        v.spr.setData('row', row);
        v.spr.anims.play(pmdAnimKey(e.def.species, 'walk', row), true);
      }
      if (!v.pmd) v.spr.setFlipX(e.dx > 0);
      // Sin hoja animada (y por tierra: los voladores ya planean arriba): pasos, reptar, botar… según la especie
      // (data/locomotion.ts), para que no se deslicen por el camino
      // Los voladores también: sin hoja, sus alas baten (fotogramas de procAnimate) mientras planean por encima
      const walking = !this.paused && !this.ended && e.frozen <= 0;
      if (!v.pmd && !e.def.air && !lowFx()) dressLoose(v.spr, e.def.types, e.def.species, time, walking);
      else if (!v.pmd) procAnimate(v.spr, e.def.types, e.def.species, time, walking);
      if (v.pmd) v.spr.anims.timeScale = this.paused || this.ended || e.frozen > 0 ? 0 : SPEEDS[this.speedIdx] * (e.slowLeft > 0 ? e.slowMul : 1);
      if (e.frozen > 0) v.spr.setTint(0x9fe0ff);
      else if (e.slowLeft > 0) v.spr.setTint(0xb8c8ff);
      else v.spr.clearTint();
      // En la niebla de almas: casi invisible (no se le puede apuntar)
      const born = Phaser.Math.Clamp(e.dist / (EMERGE * 0.22), 0, 1);
      v.spr.setAlpha((this.td.isHidden(e) ? 0.4 : 1) * born);
      v.shadow.setVisible(born === 1);
    }
    for (const [id, v] of this.enemyViews) {
      if (alive.has(id)) continue;
      this.enemyViews.delete(id);
      v.shadow.destroy();
      if (lowFx()) v.spr.destroy();
      else this.tweens.add({ targets: v.spr, alpha: 0, scaleY: v.spr.scaleY * 0.2, duration: 220, onComplete: () => v.spr.destroy() });
    }
  }

  private makeEnemyView(e: TdEnemy): EnemyView {
    const boss = e.def.kind === 'boss' || e.def.kind === 'chief';
    const size = e.def.kind === 'boss' ? 78 : e.def.kind === 'chief' ? 64 : e.def.kind === 'tank' ? 50 : e.def.kind === 'brood' ? 28 : e.def.kind === 'fast' || e.def.kind === 'dodger' ? 36 : 42;
    const sheet = this.sheets.get(e.def.species);
    let spr: Phaser.GameObjects.Sprite;
    const row = dir8Row(e.dx, e.dy, 2);
    if (sheet) {
      spr = this.add.sprite(0, 0, pmdKey(e.def.species, 'walk'), 0).setScale(pmdScale(size) * 1.25);
      spr.anims.play(pmdAnimKey(e.def.species, 'walk', row));
    } else {
      const key = this.staticKey(e.def.species);
      spr = this.add.sprite(0, 0, key);
      spr.setScale((size / Math.max(1, spr.width)) * (key === tdIconKey('ball') ? 0.7 : 1.4));
    }
    spr.setOrigin(0.5, 0.62);
    const shadowSize: [number, number] = [size * (e.def.air ? 0.45 : 0.7), size * 0.22];
    const shadow = addShadow(this, 0, 0, ...shadowSize).setAlpha(e.def.air ? 0.6 : 1);
    if (boss) {
      bossAura(this, spr, typeColor(e.def.types[0]), () => OY + e.y * CELL + 8, 3);
      phaseShock(this, OX + e.x * CELL, OY + e.y * CELL, typeColor(e.def.types[0]), 1.2, 30);
    }
    spr.setData('pmd', !!sheet).setData('row', row);
    if (e.dark) {
      // Oscuro: aura morada y negra con ojos rojos, estallido y aviso
      // Ojos de al menos 3 px: los enemigos de la defensa son pequeños y con 2 px apenas se ven
      darkAura(this, spr, () => OY + e.y * CELL + 8, { eyeMin: 3 });
      darkBurst(this, OX + e.x * CELL, OY + e.y * CELL);
      // Un aviso por oleada para los normales (ya salen bastantes); minijefes y jefes, siempre
      if (boss || this.darkToastWave !== this.td.wave) {
        if (!boss) this.darkToastWave = this.td.wave;
        this.toast(darkWarning(boss ? (e.def.kind === 'boss' ? 'boss' : 'miniboss') : 'enemy').split('\n')[0], 'danger');
      }
    }
    return { spr, shadow, shadowSize, row, pmd: !!sheet, bob: Math.random() * 6 };
  }

  private setTowerSprite(v: TowerView, id: number) {
    const sheet = this.sheets.get(id);
    v.id = id;
    if (sheet) {
      const anim = sheet.hasIdle ? 'idle' : 'walk';
      v.spr.setTexture(pmdKey(id, anim), 0).setScale(pmdScale(46) * 1.3);
      v.spr.anims.play(pmdAnimKey(id, anim, v.row), true);
      v.pmd = true;
    } else {
      v.spr.anims.stop();
      const key = this.staticKey(id);
      v.spr.setTexture(key);
      v.spr.setScale((46 / Math.max(1, v.spr.width)) * (key === tdIconKey('ball') ? 0.7 : 1.4));
      v.pmd = false;
    }
    v.foot = this.footOf(v.spr);
  }

  /** Del ancla a los pies en el fotograma que tiene puesto (si no se puede leer el dibujo, lo de siempre). */
  private footOf(spr: Phaser.GameObjects.Sprite): number {
    const f = feetOf(spr);
    return f ? (f.bottom - spr.originY * spr.frame.height) * spr.scaleY : 6;
  }

  private syncTowers() {
    const alive = new Set<number>();
    for (const t of this.td.towers) {
      alive.add(t.id);
      let v = this.towerViews.get(t.id);
      const cx = sx(t.x) + CELL / 2;
      const cy = sy(t.y) + CELL / 2;
      if (!v) {
        const spr = this.add.sprite(cx, cy, '__MISSING').setOrigin(0.5, 0.7);
        v = { spr, row: 0, id: 0, pmd: false, foot: 0 };
        this.setTowerSprite(v, t.evolved ?? t.mon.id);
        this.towerViews.set(t.id, v);
        if (!lowFx()) {
          const s0x = spr.scaleX;
          const s0y = spr.scaleY;
          spr.setScale(s0x * 0.2, s0y * 1.6);
          this.tweens.add({ targets: spr, scaleX: s0x, scaleY: s0y, duration: 260, ease: 'Back.easeOut' });
        }
      }
      v.spr.setPosition(cx, cy + 12 - v.foot).setDepth(10 + t.y + 0.5);
      const row = dir8Row(Math.cos(t.facing), Math.sin(t.facing), v.row);
      if (row !== v.row) {
        v.row = row;
        v.spr.setData('row', row);
        if (v.pmd) {
          const sheet = this.sheets.get(v.id)!;
          v.spr.anims.play(pmdAnimKey(v.id, sheet.hasIdle ? 'idle' : 'walk', row), true);
        } else v.spr.setFlipX(Math.cos(t.facing) > 0);
      }
      if (v.pmd) v.spr.anims.timeScale = this.paused || this.ended ? 0 : 1;
    }
    for (const [id, v] of this.towerViews) {
      if (alive.has(id)) continue;
      this.towerViews.delete(id);
      v.spr.destroy();
    }
  }

  private syncShots() {
    const alive = new Set<number>();
    for (const s of this.td.shots) {
      alive.add(s.id);
      let img = this.shotViews.get(s.id);
      if (!img) {
        img = onStage(this.add.image(0, 0, projKey(s.type)).setScale(s.special ? 4.2 : 2.6).setDepth(36));
        this.shotViews.set(s.id, img);
      }
      const x = OX + s.x * CELL;
      const y = OY + s.y * CELL - 10;
      img.setPosition(x, y).setRotation(projRotation(s.type, Math.atan2(s.ty - s.y, s.tx - s.x)));
      flap(img, this.time.now);
      if (!lowFx() && !this.paused && (s.special || Math.random() < 0.3)) typeTrail(this, x, y, s.type, s.special ? 1.2 : 0.7, 35);
    }
    for (const [id, img] of this.shotViews) {
      if (alive.has(id)) continue;
      this.shotViews.delete(id);
      img.destroy();
    }
  }

  // --- Capas dibujadas ---

  private drawAmbient(t: number) {
    const g = this.ambient;
    g.clear();
    if (isLevelMap(this.map)) drawThemeAmbient(g, this.map.theme, this.motes, { x: OX, y: OY, w: TD_COLS * CELL, h: TD_ROWS * CELL }, t, this.soulCells);
    // Rutas selladas (se abren más adelante) o cerradas con barricada
    const wave = Math.max(1, this.td.phase === 'prep' ? this.td.wave + 1 : this.td.wave);
    const gates = this.td.map.routes.flatMap((r, i) => (r.gate && (r.opensAt > wave || this.td.barricades[i]) ? [{ ...r.gate, left: r.opensAt > wave ? 0 : this.td.barricades[i] }] : []));
    this.syncDoors();
    this.stage.update(t, {
      hp: this.td.hp / this.td.maxHp, flash: this.baseFlash, gates, traps: this.td.traps,
      // Flechas solo por las rutas abiertas
      routes: this.td.openRoutes().map((i) => this.map.paths[i]),
      towers: this.td.towers.map((w) => ({ id: w.id, x: sx(w.x) + CELL / 2, y: sy(w.y) + CELL / 2 + 8, rarity: RARITY_COLORS[w.mon.rarity], level: w.level, branch: w.branch, selected: w.id === this.selected })),
    });
  }

  private drawTowersLayer(t: number) {
    const g = this.towerG;
    g.clear();
    this.auraG.clear();
    for (const tw of this.td.towers) {
      const cx = sx(tw.x) + CELL / 2;
      const cy = sy(tw.y) + CELL / 2 + 10;
      if (tw.level >= MEGA_LEVEL) drawMegaAura(this.auraG, cx, cy - 2, t);
      else if (tw.level >= MAX_TOWER_LEVEL) drawAura(this.auraG, cx, cy - 2, typeColor(tw.mon.types[0]), t, tw.evolved !== null);
    }
    // Sinergias: enlaces entre torres vecinas y una gema en cada torre con combo
    const byId = new Map(this.td.towers.map((q) => [q.id, q]));
    for (const l of this.td.synergyLinks()) {
      const a = byId.get(l.a);
      const b = byId.get(l.b);
      if (!a || !b) continue;
      const color = l.kind === 'same' ? typeColor(l.key) : l.color;
      drawLink(g, sx(a.x) + CELL / 2, sy(a.y) + CELL / 2 + 10, sx(b.x) + CELL / 2, sy(b.y) + CELL / 2 + 10, color, l.duo, t);
      if (l.kind === 'combo') {
        for (const q of [a, b]) drawSynergyGem(g, sx(q.x) + 7, sy(q.y) + CELL - 6, color, l.duo);
      }
    }
  }

  private drawOverlay(t: number) {
    const g = this.overG;
    g.clear();
    this.baseFlash = Math.max(0, this.baseFlash - 16);
    const still = lowFx();
    // Barras de vida, escudo y marcas de los enemigos
    for (const e of this.td.enemies) {
      const v = this.enemyViews.get(e.id);
      if (!v) continue;
      const boss = e.def.kind === 'boss' || e.def.kind === 'chief';
      const w = boss ? 64 : 30;
      const x = Math.round(v.spr.x - w / 2);
      const y = Math.round(v.spr.y - (boss ? 58 : 32));
      const r = e.hp / e.def.maxHp;
      drawBar(g, x, y, w, boss ? 6 : 4, r, r > 0.5 ? 0x4cd964 : r > 0.25 ? 0xffcc00 : 0xff3b30);
      if (e.maxShield > 0 && e.shield > 0) drawBar(g, x, y - (boss ? 7 : 5), w, boss ? 4 : 3, e.shield / e.maxShield, 0x5ab4ff, 0x18304a);
      const k = e.def.kind as EnemyKind;
      if (k === 'healer') {
        const pulse = still ? 1 : (Math.sin(t / 200 + e.id) + 1) / 2;
        g.fillStyle(0x18202c, 1).fillRect(x + w + 2, y - 4, 9, 9);
        g.fillStyle(0x7cf07a, 0.6 + 0.4 * pulse).fillRect(x + w + 5, y - 3, 3, 7).fillRect(x + w + 3, y - 1, 7, 3);
        if (!still) strokePixelOval(g.fillStyle(0x7cf07a, 0.22 * pulse), v.spr.x, v.spr.y + 6, 4.4 * CELL * (0.55 + 0.45 * pulse), undefined, P, P);
      } else if (k === 'hastener' && !still) {
        for (let i = 0; i < 3; i++) {
          const a = t / 300 + (i * Math.PI * 2) / 3;
          g.fillStyle(0xffd34d, 0.85).fillRect(Math.round(v.spr.x + Math.cos(a) * 20) - 2, Math.round(v.spr.y + 10 + Math.sin(a) * 7) - 2, P + 1, P + 1);
        }
      } else if (k === 'shielded' && e.shield > 0) {
        strokePixelOval(g.fillStyle(0x8fd0ff, 0.5 + (still ? 0 : 0.3 * Math.sin(t / 150))), v.spr.x, v.spr.y - 2, 40, 44);
      } else if ((TRICK_KINDS as readonly string[]).includes(k) && k !== 'soarer') {
        const color = k === 'adapter' && e.def.resist ? typeColor(e.def.resist) : TRICK_INFO[k as TrickKind].color;
        drawTrickMark(g, k, x + w + 14, y, v.spr.x, v.spr.y, t, color);
      }
      // Saboteador avisando: línea roja hasta la torre y zona que se llena
      if (e.sabWarn) {
        const tw = this.td.towers.find((q) => q.id === e.sabWarn!.towerId);
        if (tw) {
          const tx = sx(tw.x) + CELL / 2;
          const ty = sy(tw.y) + CELL / 2;
          g.lineStyle(2, 0xff5a4a, still ? 0.7 : 0.4 + 0.4 * Math.sin(t / 60)).lineBetween(v.spr.x, v.spr.y, tx, ty);
          drawWarnZone(g, tx, ty, 0.6 * CELL, 0xff5a4a, 1 - e.sabWarn.left / e.sabWarn.total, t);
        }
      }
      if (e.def.air) {
        g.fillStyle(0x18202c, 1).fillRect(x - 12, y - 3, 10, 9);
        g.fillStyle(0xffffff, 1).fillRect(x - 11, y - 2, 3, 2).fillRect(x - 9, y, 4, 2).fillRect(x - 7, y + 2, 4, 2);
      }
      if (e.haste > 0 && !still && Math.random() < 0.06) typeTrail(this, v.spr.x, v.spr.y + 6, 'electric', 0.6, 9);
    }
    // Niebla del evento
    if (this.td.waveEvent === 'niebla') drawFog(g, OX, OY, TD_COLS * CELL, TD_ROWS * CELL, t);
    // Avisos de los jefes y rayos de la tormenta: zona marcada que se llena hasta que pasa
    for (const e of this.td.enemies) {
      const w = e.warn;
      if (!w) continue;
      drawWarnZone(g, OX + w.x * CELL, OY + w.y * CELL, Math.max(0.8, w.r) * CELL, CHIEF_SKILL_INFO[w.skill].color, 1 - w.left / w.total, t);
    }
    for (const m of this.td.storms) drawWarnZone(g, OX + m.x * CELL, OY + m.y * CELL, STORM_RADIUS * CELL, 0xffd34d, 1 - m.left / STORM_WARN, t);
    // Torres aturdidas o con Refuerzo
    for (const tw of this.td.towers) {
      const v = this.towerViews.get(tw.id);
      if (tw.stunned > 0) drawStun(g, sx(tw.x) + CELL / 2, sy(tw.y) - 2, t);
      else if (tw.boost > 0) drawBoost(g, sx(tw.x) + CELL / 2, sy(tw.y) + 6, t);
      if (v) {
        if (tw.stunned > 0) v.spr.setTint(0x8a8aa0);
        else if (tw.boost > 0) v.spr.setTint(0xd8ffd8);
        else v.spr.clearTint();
      }
    }
    // Alcance de la torre elegida y fantasma al colocar
    const sel = this.selectedTower();
    if (sel) drawRange(g, sx(sel.x) + CELL / 2, sy(sel.y) + CELL / 2, this.td.statsOf(sel).range * CELL, true, t);
    // Un solo cursor para todo: lo mueven las flechas, la cruceta o el ratón (en táctil, solo con el dedo encima)
    const touch = currentInput() === 'touch';
    const target = touch ? this.hover : this.cursor;
    if (this.placing !== null && !this.ended) {
      const m = this.td.team[this.placing];
      // Casillas libres en verde suave
      for (const c of this.freeCells) {
        if (this.td.towerAt(c.x, c.y)) continue;
        g.fillStyle(0x7cf07a, 0.08 + (still ? 0 : 0.05 * Math.sin(t / 220))).fillRect(sx(c.x) + 3, sy(c.y) + 3, CELL - 6, CELL - 6);
      }
      if (target) {
        const ok = !this.td.placeError(this.placing, target.x, target.y);
        drawRange(g, sx(target.x) + CELL / 2, sy(target.y) + CELL / 2, towerStats(m, 1, null).range * CELL, ok, t);
        g.fillStyle(ok ? 0x7cf07a : 0xff5a4a, 0.35).fillRect(sx(target.x), sy(target.y), CELL, CELL);
      }
    }
    // Moviendo una torre: casillas libres y la de destino con su alcance
    const mv = this.moving !== null ? this.td.towers.find((q) => q.id === this.moving) : undefined;
    if (mv && !this.ended) {
      for (const c of this.freeCells) {
        if (this.td.towerAt(c.x, c.y)) continue;
        g.fillStyle(0x8fd0ff, 0.08 + (still ? 0 : 0.05 * Math.sin(t / 220))).fillRect(sx(c.x) + 3, sy(c.y) + 3, CELL - 6, CELL - 6);
      }
      g.lineStyle(2, 0x8fd0ff, 0.8).strokeRect(sx(mv.x) + 2, sy(mv.y) + 2, CELL - 4, CELL - 4);
      if (target) {
        const ok = !this.td.moveError(mv.id, target.x, target.y);
        drawRange(g, sx(target.x) + CELL / 2, sy(target.y) + CELL / 2, this.td.statsOf(mv).range * CELL, ok, t);
        g.fillStyle(ok ? 0x8fd0ff : 0xff5a4a, 0.35).fillRect(sx(target.x), sy(target.y), CELL, CELL);
      }
    }
    // Casilla del camino abierta (trampas y barricada): marco y la ruta que se cerraría
    if (this.roadSel && !this.ended) {
      const r = this.td.routeAt(this.roadSel.x, this.roadSel.y);
      if (r >= 0) for (const c of this.td.map.routes[r].own) g.fillStyle(0xb8864a, 0.22).fillRect(sx(c.x) + 4, sy(c.y) + 4, CELL - 8, CELL - 8);
      g.lineStyle(3, 0xffd34d, 0.9).strokeRect(sx(this.roadSel.x) + 1, sy(this.roadSel.y) + 1, CELL - 2, CELL - 2);
    }
    if (this.aiming && target && !this.ended) {
      const info = ABILITY_INFO[this.aiming];
      const cx = sx(target.x) + CELL / 2;
      const cy = sy(target.y) + CELL / 2;
      pixOval(g.fillStyle(info.color, 0.16), cx, cy, info.radius * CELL * 2, undefined, P);
      drawRange(g, cx, cy, info.radius * CELL, true, t);
    }
    // Táctil: anillo de confirmación (≥ 56 px CSS) alrededor de la casilla elegida
    if (this.tmap && this.pending && this.needsConfirm() && !this.ended) {
      const tm = this.tmap;
      const r = ringRadius(tm.cellCanvas, tm.cssPerCanvas) / tm.zoomNow;
      const lw = 3 / Math.max(1e-6, tm.zoomNow * tm.cssPerCanvas);
      const cx = sx(this.pending.x) + CELL / 2;
      const cy = sy(this.pending.y) + CELL / 2;
      const pulse = still ? 1 : 0.75 + 0.25 * Math.sin(t / 160);
      strokePixelOval(g.fillStyle(0x18202c, 0.8), cx, cy, r * 2, r * 2, lw * 2.2, lw);
      strokePixelOval(g.fillStyle(this.aiming ? ABILITY_INFO[this.aiming].color : 0xffd34d, pulse), cx, cy, r * 2, r * 2, lw, lw);
      g.lineStyle(lw, 0xffffff, 0.9).strokeRect(sx(this.pending.x) + 1, sy(this.pending.y) + 1, CELL - 2, CELL - 2);
    }
    if (!touch && this.focus.zone === 'grid' && !this.overlay && !this.ended) drawCursor(g, sx(this.cursor.x), sy(this.cursor.y), CELL, this.aiming ? ABILITY_INFO[this.aiming].color : this.moving !== null ? 0x8fd0ff : this.placing !== null ? 0x7cf07a : 0xffd34d, t);
  }

  private drawUi(t: number) {
    const g = this.uiG;
    g.clear();
    this.skillG.clear();
    const game = this.td;
    const dev = currentInput() as TdDevice;
    const hr = game.hp / game.maxHp;
    const hpColor = hr > 0.5 ? 0x4cd964 : hr > 0.25 ? 0xffcc00 : 0xff3b30;
    if (this.dl) drawBar(g, this.dl.stats.x + 32, this.dl.stats.y + 10, 60, 12, hr, hpColor);
    this.hud.hp.setText(`${game.hp}/${game.maxHp}`);
    this.hud.money.setText(`${game.money}`);
    this.hud.wave.setText(game.endless ? `Oleada ${Math.max(1, game.wave)}` : `Oleada ${Math.max(1, game.wave)}/${game.totalWaves}`);
    this.hud.next.setText(game.phase === 'prep' ? `Llega en ${Math.max(0, Math.ceil(game.prepLeft))} s` : game.phase === 'wave' ? `${game.enemies.length} en el mapa` : '');
    if (this.dl) this.hud.next.setX(this.hud.wave.x + this.hud.wave.width + 10);
    if (this.tl) this.drawStripTouch(g, this.tl, hr, hpColor);
    const sheet = this.sheetOpen();
    const teamShown = !this.tl || (!sheet && this.moving === null);
    // Equipo
    this.teamBtns.forEach((b, i) => {
      // Táctil: con la hoja de la torre o moviendo una torre, el equipo se esconde (su sitio es para las acciones)
      if (this.tl) {
        this.showBtn(b, teamShown);
        this.themeBadges[i]?.setVisible(teamShown);
        if (!teamShown) return;
      }
      const s = b.w / 66;
      const m = game.team[i];
      const afford = game.money >= towerCost(m);
      const full = game.placedOf(i) >= game.limitOf(i);
      const on = this.placing === i;
      const foc = !on && this.placing === null && this.teamSel === i;
      // Marco del color de su rareza alrededor de su paisaje; elegido, de oro
      tdFrame(g, b, on ? COLORS.gold : full || !afford ? 0x59678f : RARITY_COLORS[m.rarity], on);
      if (full || !afford) g.fillStyle(0x0c1230, 0.5).fillRect(b.x + 4, b.y + 4, b.w - 8, b.h - 8);
      g.fillStyle(0x0c1230, 0.86).fillRect(b.x + 4, b.y + b.h - 20 * s, b.w - 8, 20 * s - 4);
      for (let q = 0; q < game.limitOf(i); q++) g.fillStyle(COLORS.ink, 1).fillRect(b.x + (5 + q * 9) * s, b.y + 5 * s, 8 * s, 8 * s).fillStyle(q < game.placedOf(i) ? 0x6cc8ff : 0x3a4672, 1).fillRect(b.x + (6 + q * 9) * s, b.y + 6 * s, 6 * s, 6 * s);
      if (foc) g.lineStyle(2, 0xffd34d, 0.8).strokeRect(b.x - 4, b.y - 4, b.w + 8, b.h + 8);
      b.icon?.setAlpha(afford && !full ? 1 : 0.45);
      b.text?.setColor(afford ? UI.gold : UI.bad);
    });
    // Barra de abajo
    this.barBtns.forEach((b, i) => {
      const NA = ABILITIES.length;
      if (i < NA) {
        const id = ABILITIES[i];
        const left = game.cooldowns[id];
        drawAbilityFrame(this.skillG, b.x, b.y, b.w, ABILITY_INFO[id].color, 1 - left / Math.max(1, game.abilityCooldown(id)), this.aiming === id, t);
        this.cdTexts[i].setText(left > 0 ? `${Math.ceil(left)}` : '');
      } else {
        const en = b.enabled();
        tdPlate(g, b, i === NA ? (en ? 0x58d878 : undefined) : COLORS.frame);
        b.text?.setAlpha(en ? 1 : 0.6);
        // La tecla va dibujada a la derecha del botón (keyTexts); el texto se corre un poco a la izquierda
        const shift = dev === 'touch' ? 0 : -8;
        if (b.text) b.text.x = b.x + b.w / 2 + shift;
        if (i === NA + 1) b.text?.setText(`x${SPEEDS[this.speedIdx]}`);
        if (i === NA + 2) {
          if (b.text) b.text.setText('Pausa');
          else for (const q of [0, 8]) g.fillStyle(COLORS.ink, 1).fillRect(b.x + b.w / 2 - 15 + q, b.y + 8, 7, 16).fillStyle(0xffffff, 1).fillRect(b.x + b.w / 2 - 14 + q, b.y + 9, 5, 14);
        }
        if (i === NA) {
          b.text?.setText(game.phase === 'prep' ? `Oleada ya (+${Math.max(0, Math.floor(game.prepLeft))} $)` : game.phase === 'wave' ? 'Oleada en curso' : '—');
          // Flecha que empuja cuando se puede llamar
          if (en && !lowFx()) {
            const k = Math.floor(t / 200) % 3;
            g.fillStyle(0xc8ffb8, 1).fillRect(b.x + b.w - 14 + k * 2, b.y + 12, 3, 9).fillRect(b.x + b.w - 11 + k * 2, b.y + 14, 3, 5);
          }
        }
      }
    });
    if (this.touchBtns) {
      // Confirmar / Cancelar: solo al colocar, mover o apuntar (y sin la hoja abierta)
      const show = !sheet && this.needsConfirm() && !this.ended;
      for (const b of [this.touchBtns.confirm, this.touchBtns.cancel]) {
        this.showBtn(b, show);
        if (!show) continue;
        const en = b.enabled();
        tdPlate(g, b, en ? b.color ?? COLORS.frame : undefined);
        b.text?.setAlpha(en ? 1 : 0.6);
      }
    }
    if (this.touchHint && this.tl) {
      const txt = this.touchHintText();
      if (this.touchHint.text !== txt) this.touchHint.setText(txt);
      if (txt) {
        const t = this.touchHint;
        g.fillStyle(0x18202c, 0.6).fillRect(t.x - t.width / 2 - 6, t.y - t.height - 2, t.width + 12, t.height + 4);
      }
      // Marco de la lupa (la cámara de la lupa pinta debajo)
      const fr = this.tmap?.loupeFrame();
      if (fr) {
        g.lineStyle(6, 0x18202c, 1).strokeRect(fr.x - 3, fr.y - 3, fr.w + 6, fr.h + 6);
        g.lineStyle(3, 0xffd34d, 1).strokeRect(fr.x - 1, fr.y - 1, fr.w + 2, fr.h + 2);
        const cx = fr.x + fr.w / 2;
        const cy = fr.y + fr.h / 2;
        g.lineStyle(2, 0xffffff, 0.8).lineBetween(cx - 8, cy, cx + 8, cy).lineBetween(cx, cy - 8, cx, cy + 8);
      }
    }
    this.drawTopRight(g);
    this.updatePanel(g);
    this.updateHelp(dev);
  }

  /** Táctil: vida, dinero, oleada y llegada en fila dentro de la franja de encima del mapa; el nombre a la derecha si cabe. */
  private drawStripTouch(g: Phaser.GameObjects.Graphics, L: TdTouchLayout, hr: number, color: number) {
    const cy = L.strip.y + L.strip.h / 2;
    const gap = L.font * 0.4;
    let x = L.strip.x + L.pad * 2;
    const [heart, coin] = this.hudIcons;
    heart?.setPosition(x + heart.displayWidth / 2, cy);
    x += (heart?.displayWidth ?? 0) + gap;
    const bw = L.font * 3;
    drawBar(g, x, cy - L.font * 0.3, bw, L.font * 0.6, hr, color);
    x += bw + gap;
    this.hud.hp.setX(x);
    x += this.hud.hp.width + gap * 3;
    coin?.setPosition(x + coin.displayWidth / 2, cy);
    x += (coin?.displayWidth ?? 0) + gap;
    this.hud.money.setX(x);
    x += this.hud.money.width + gap * 3;
    this.hud.wave.setX(x);
    x += this.hud.wave.width + gap * 3;
    this.hud.next.setX(x);
    x += this.hud.next.width + gap * 3;
    const right = L.strip.x + L.strip.w - L.pad * 2;
    const icon = this.themeIcon;
    const tw = this.hud.title.width + (icon?.displayWidth ?? 0) + gap;
    const fits = right - tw >= x;
    this.hud.title.setVisible(fits).setX(right);
    icon?.setVisible(fits).setPosition(right - this.hud.title.width - gap - (icon.displayWidth / 2), cy);
  }

  /** Arriba a la derecha del mapa: barra grande del jefe y el evento (próximo o en curso, con lo que le queda). */
  private drawTopRight(g: Phaser.GameObjects.Graphics) {
    const game = this.td;
    const boss = game.enemies.find((e) => e.def.kind === 'boss') ?? game.enemies.find((e) => e.def.kind === 'chief');
    if (boss) {
      drawBossBar(g, this.ev.bossX, this.ev.bossY, this.ev.bossW, boss.hp / boss.def.maxHp, boss.maxShield ? boss.shield / boss.maxShield : 0, boss.def.kind === 'boss' ? 0xb08aff : 0xe53935);
      const name = boss.def.kind === 'boss' ? `Jefe · ${CHIEF_NAMES[boss.def.species] ?? this.names.get(boss.def.species) ?? 'legendario'}` : `Minijefe · ${CHIEF_NAMES[boss.def.species] ?? ''}`;
      this.bossName.setText(`${name}  ${Math.max(0, Math.ceil(boss.hp))}/${boss.def.maxHp}`).setVisible(true);
    } else this.bossName.setVisible(false);
    let ev: WaveEventId | null = null;
    let line = '';
    let ratio = -1;
    if (game.phase === 'prep' && !this.ended) {
      ev = game.upcomingEvent;
      if (ev) line = `Próxima oleada: ${WAVE_EVENT_INFO[ev].name}\n${WAVE_EVENT_INFO[ev].desc}`;
      else if (game.upcomingChief) line = '¡La próxima oleada trae un minijefe!\nNo amontones todas las torres';
    } else if (game.phase === 'wave' && game.waveEvent) {
      ev = game.waveEvent;
      const info = WAVE_EVENT_INFO[ev];
      line = `${info.name} · ${Number.isFinite(info.duration) ? `${Math.max(0, Math.ceil(game.eventLeft))} s` : 'toda la oleada'}\n${info.desc}`;
      if (Number.isFinite(info.duration)) ratio = game.eventLeft / info.duration;
    }
    // Con jefe, el evento baja: en ordenador, encima del suelo; en táctil, debajo de la barra del jefe
    const E = this.dl && boss ? { ...this.dl.event, s: 1 } : this.ev;
    const y = boss && this.tl ? E.y + 34 * E.s : E.y;
    if (!line) {
      this.eventText.setVisible(false);
      this.eventIcon.setVisible(false);
      return;
    }
    const color = ev ? WAVE_EVENT_INFO[ev].color : 0xe53935;
    const icon = ev ? EVENT_ICON[ev] : 'chief';
    if (icon !== this.eventIconKey) {
      this.eventIconKey = icon;
      if (icon === 'rayo') this.eventIcon.setTexture(towerSkillIcon(this, icon)).setDisplaySize(26 * E.s, 26 * E.s);
      else this.eventIcon.setTexture(tdIconKey(icon)).setScale(2 * E.s);
    }
    const q = 4 * E.s;
    this.eventText.setWordWrapWidth(E.w - 40 * E.s).setText(line).setPosition(E.x + 34 * E.s, y + (this.dl ? 3 : 5) * E.s).setVisible(true);
    this.eventIcon.setPosition(E.x + 18 * E.s, y + 17 * E.s).setVisible(true);
    const h = this.dl ? Math.max(32, this.eventText.height + 6) : Math.max(36 * E.s, this.eventText.height + 12 * E.s);
    g.fillStyle(0x18202c, 0.82).fillRect(E.x, y, E.w, h);
    g.fillStyle(color, 1).fillRect(E.x, y, q, h);
    if (ratio >= 0) {
      g.fillStyle(0x3a4050, 1).fillRect(E.x + q, y + h - q, E.w - q, q);
      g.fillStyle(color, 1).fillRect(E.x + q, y + h - q, (E.w - q) * Math.max(0, Math.min(1, ratio)), q);
    }
  }

  /** Teclas de los botones, cabecera del equipo y barra de ayuda (solo se reescriben si cambian). */
  private updateHelp(dev: TdDevice) {
    const tw = this.selectedTower();
    const mv = this.moving !== null ? this.td.towers.find((q) => q.id === this.moving) : undefined;
    const ctx: TdHelpContext = this.perkUi
      ? { kind: 'perks' }
      : this.aiming
        ? { kind: 'aiming', name: ABILITY_INFO[this.aiming].name }
        : mv
          ? { kind: 'moving', name: mv.mon.name, cost: this.td.moveCost(mv) }
          : this.roadSel
            ? { kind: 'road', actions: this.panelBtns.length }
            : tw
      ? { kind: 'tower', actions: this.panelBtns.length }
      : this.placing !== null
        ? { kind: 'placing', name: this.td.team[this.placing].name, cost: towerCost(this.td.team[this.placing]), canPlace: this.td.money >= towerCost(this.td.team[this.placing]) }
        : { kind: 'idle' };
    const key = `${dev}|${JSON.stringify(ctx)}`;
    if (key === this.helpKey) return;
    this.helpKey = key;
    const lines = tdHelp(dev, ctx);
    // Con teclas y botones dibujados; se encoge si no cabe en la barra
    this.help.forEach((t, i) => t.setText(lines[i], dev));
    const glyph = (a: TdKeyAction) => (tdKeyLabel(a, dev) ? `{${dev === 'gamepad' ? 'pad' : 'key'}:${tdKeyLabel(a, dev)}}` : '');
    for (const { t, a } of this.keyTexts) t.setText(glyph(a), dev);
    const prev = glyph('prev');
    const next = glyph('next');
    this.teamHead.setText(prev ? `${prev} ${next}` : '', dev);
  }

  private updatePanel(g: Phaser.GameObjects.Graphics) {
    const tw = this.selectedTower();
    const rs = this.roadSel;
    const key = tw
      ? `t${tw.id}-${tw.level}-${tw.branch}-${tw.targeting}-${tw.evolved}-${tw.mega}-${this.td.phase}-${tw.x},${tw.y}`
      : rs
        ? `r${rs.x},${rs.y}-${this.td.traps.length}-${JSON.stringify(this.td.barricades)}-${this.td.phase}-${this.td.wave}`
        : this.placing !== null
          ? `p${this.placing}`
          : `i${this.td.wave}-${this.td.phase}`;
    const at = tw ?? rs ?? (this.placing !== null ? this.cursor : null);
    const left = at ? tdPanelLeft(at.x, TD_COLS, this.panelLeft) : this.panelLeft;
    if (key !== this.panelKey || left !== this.panelLeft) {
      this.panelKey = key;
      this.panelLeft = left;
      this.rebuildPanel(tw);
    }
    if (this.placing !== null && !tw) {
      const c = currentInput() === 'touch' ? this.hover ?? this.cursor : this.cursor;
      this.placePreview(this.td.terrainAt(c.x, c.y), this.td.previewSynergy(this.placing, c.x, c.y));
    }
    if (this.dl) this.drawPanels(g, this.dl);
    else if (this.tl) this.layoutInfoTouch(g, this.tl, tw);
    const panelShown = !this.tl || this.moving === null;
    this.panelBtns.forEach((b, i) => {
      if (this.tl) {
        this.showBtn(b, panelShown);
        if (!panelShown) return;
      }
      const en = b.enabled();
      const foc = this.focus.zone === 'panel' && this.focus.i === i && currentInput() !== 'mouse' && currentInput() !== 'touch';
      tdPlate(g, b, foc ? COLORS.gold : en ? b.color ?? COLORS.frame : undefined, foc);
      b.text?.setAlpha(en ? 1 : 0.6);
    });
    if (tw && this.panelTexts[1]) {
      const s = this.td.statsOf(tw);
      const syn = this.td.synergyOf(tw).names;
      const ter = this.td.terrainAt(tw.x, tw.y);
      this.panelTexts[1].setText(
        `${STYLE_LABEL[s.style]} · ${tw.mon.types.map(typeNameEs).join('/')}\nDaño ${decimal(s.damage)}  Cad. ${decimal(s.rate)}/s\nAlcance ${decimal(s.range, 1)}${s.air ? ' · aéreo' : ''}\n${
          s.income ? `Granja: +${s.income} $/oleada` : syn.length ? shorten(syn.join(', '), 22) : ter ? shorten(`${TERRAIN_INFO[ter].name}: ${TERRAIN_INFO[ter].desc}`, 22) : `Derrotados: ${tw.kills}`
        }`,
      );
    }
  }

  /** Ordenador: fondo de la ficha de lo elegido (solo si hay algo) y de lo que trae la oleada. */
  private drawPanels(g: Phaser.GameObjects.Graphics, D: TdDeskLayout) {
    this.panelBox = null;
    if (this.panelTexts.length) {
      const end = Math.max(...this.panelTexts.map((t) => (t.text ? t.y + t.height : 0)), ...this.panelBtns.map((b) => b.y + b.h));
      const r = tdPanelRect(D, this.panelLeft);
      this.panelBox = { ...r, h: Math.min(r.h, end + 10 - r.y) };
      steel(g, this.panelBox);
    }
    const key = `${this.td.wave}-${this.td.phase}`;
    if (key !== this.infoKey) {
      this.infoKey = key;
      this.rebuildInfo(D);
    }
    // Lo que viene y la ayuda, sobre la pared: solo un fondo oscuro
    for (const r of [this.infoTexts.length ? D.info : null, D.help]) if (r) g.fillStyle(0x0c1230, 0.8).fillRect(r.x, r.y, r.w, r.h).fillStyle(STEEL_EDGE, 0.7).fillRect(r.x, r.y, r.w, 2);
  }

  /** Vista previa al colocar: terreno de la casilla del cursor y sinergias que activaría. */
  private placePreview(ter: string | null, syn: string[]) {
    const t = this.panelTexts.find((o) => o.getData('preview') !== undefined);
    const text = previewText(ter, syn);
    if (t && t.text !== text) t.setText(text);
  }

  private rebuildPanel(tw: TdTower | undefined) {
    for (const o of this.panelTexts) o.destroy();
    for (const b of this.panelBtns) {
      b.text?.destroy();
      b.zone.destroy();
    }
    this.panelTexts = [];
    this.panelBtns = [];
    if (this.tl) return this.rebuildPanelTouch(tw, this.tl);
    const P = tdPanelRect(this.dl!, this.panelLeft);
    const x = P.x + 10;
    const y0 = P.y + 10;
    const pw = P.w - 20;
    const txt = (y: number, s: string, size = 14, color = NAVY, bold = false) => {
      const t = this.add
        .text(x, y, s, { fontFamily: UI.FONT, fontSize: `${size}px`, fontStyle: bold ? 'bold' : 'normal', color, wordWrap: { width: pw }, lineSpacing: 2 })
        .setDepth(62);
      this.panelTexts.push(t);
      return t;
    };
    if (tw) {
      const base = tw.evolved ? this.names.get(tw.evolved) ?? tw.mon.name : tw.mon.name;
      const name = tw.mega !== null ? `Mega ${base}` : base;
      txt(y0, `${shorten(name, 13)}\n${levelLabel(tw.level, tw.evolved !== null)}`, 15, NAVY, true);
      this.teach('td_upgrade');
      txt(y0 + 40, '', 12);
      let by = y0 + 142;
      // Acciones numeradas: la tecla 1-5 hace la de su número
      const btn = (label: string, act: () => void, en: () => boolean, color?: number, h = 34, w = pw, bx = x, gap = 8) => {
        this.panelBtns.push(this.makeBtn(bx, by, w, h, `${this.panelBtns.length + 1} · ${label}`, act, en, w < 100 ? 11 : 12, color));
        by += h + gap;
      };
      const cost = this.td.upgradeCost(tw);
      if (cost === null) {
        txt(by, 'Nivel máximo', 13, UI.prize, true);
        by += 24;
      } else if (tw.level + 1 === BRANCH_LEVEL && !tw.branch) {
        const style = towerStats(tw.mon, 1, null).style;
        const a = branchInfo(style, 'a');
        const bb = branchInfo(style, 'b');
        by -= 24;
        txt(by - 18, `Elige rama por ${cost} $`, 12, NAVY, true);
        // Cada botón, tan alto como su explicación
        const tall = (d: string) => 24 + Math.ceil(d.length / 25) * 12;
        btn(`${a.name}\n${a.desc}`, () => this.doUpgrade('a'), () => this.td.money >= cost, 0xffb0a8, tall(a.desc), pw, x, 6);
        btn(`${bb.name}\n${bb.desc}`, () => this.doUpgrade('b'), () => this.td.money >= cost, 0xa8d0ff, tall(bb.desc), pw, x, 6);
        for (const b of this.panelBtns) b.text?.setWordWrapWidth(pw - 6).setFontSize(10);
      } else {
        const evo = tw.level + 1 === MEGA_LEVEL ? '\nMegaevoluciona' : tw.level + 1 === MAX_TOWER_LEVEL ? (tw.mon.evolveId ? '\nEvoluciona' : '\nAura final') : '';
        btn(`Mejorar · ${cost} $${evo}`, () => this.doUpgrade(), () => this.td.money >= cost, 0xb8f0c8, evo ? 40 : 34);
      }
      btn(`Objetivo: ${TARGETING_LABEL[tw.targeting]}`, () => this.td.cycleTargeting(tw.id), () => true, undefined, 30, pw, x, 6);
      // Mover y vender en la misma fila (en plena oleada cuesta más mover y vender da menos)
      const rowY = by;
      const mc = this.td.moveCost(tw);
      btn(`Mover\n${mc} $`, () => this.startMove(), () => this.td.money >= mc, 0xa8d0ff, 34, (pw - 4) / 2, x);
      by = rowY;
      btn(`Vender\n+${this.td.sellValue(tw)} $`, () => this.doSell(), () => true, 0xffe0a0, 34, (pw - 4) / 2, x + (pw + 4) / 2);
      if (this.focus.zone === 'panel') this.focus.i = Math.min(this.focus.i, this.panelBtns.length - 1);
      return;
    }
    if (this.roadSel) {
      const { x: rx, y: ry } = this.roadSel;
      const trap = this.td.trapAt(rx, ry);
      const ter = this.td.terrainAt(rx, ry);
      txt(y0, 'Camino', 16, NAVY, true);
      txt(
        y0 + 24,
        `${trap ? `Aquí: ${TRAP_INFO[trap.kind].name}\n` : ''}${ter ? `${TERRAIN_INFO[ter].name}: ${TERRAIN_INFO[ter].desc.toLowerCase()}\n` : ''}Trampas: ${this.td.traps.length}/4. Las pisan los de tierra.`,
        11,
      );
      let by = y0 + 118;
      const btn = (label: string, act: () => void, en: () => boolean, color: number, h = 44) => {
        this.panelBtns.push(this.makeBtn(x, by, pw, h, `${this.panelBtns.length + 1} · ${label}`, act, en, 11, color));
        by += h + 8;
      };
      for (const k of TRAP_KINDS) {
        const info = TRAP_INFO[k];
        btn(`${info.name} · ${this.td.trapCost(k)} $\n${info.desc}`, () => this.doTrap(k), () => !this.td.trapError(k, rx, ry), k === 'mina' ? 0xffc8a0 : 0xe8ecf4);
      }
      const route = this.td.routeAt(rx, ry);
      if (route >= 0 && this.td.map.routes.length > 1) {
        const left = this.td.barricades[route];
        btn(
          left ? `Barricada puesta\n(${left} oleada${left > 1 ? 's' : ''})` : `Barricada · ${this.td.barricadeCost()} $\nCierra esta ruta 2 oleadas`,
          () => this.doBarricade(route),
          () => !this.td.barricadeError(route),
          0xd8b080,
        );
      } else txt(by, 'Pulsa en el tramo propio de una ruta (no compartido) para cerrarla con una barricada.', 10, UI.textSoft);
      for (const b of this.panelBtns) b.text?.setWordWrapWidth(pw - 6);
      if (this.focus.zone === 'panel') this.focus.i = Math.min(this.focus.i, this.panelBtns.length - 1);
      return;
    }
    if (this.focus.zone === 'panel') this.focus = { zone: 'grid' };
    if (this.placing !== null) {
      const m = this.td.team[this.placing];
      const s = towerStats(m, 1, null);
      txt(y0, shorten(m.name, 14), 16, NAVY, true);
      txt(
        y0 + 24,
        `${STYLE_LABEL[s.style]} · ${m.types.map(typeNameEs).join('/')}\nCoste ${towerCost(m)} $\nDaño ${decimal(s.damage)}  Cad. ${decimal(s.rate)}/s\nAlcance ${decimal(s.range, 1)}${s.air ? ' · aéreo' : ''}${s.income ? `\nGranja: +${s.income} $/oleada` : ''}\n${boostLine(this.td.themeBoostOf({ mon: m }))}\nColocados ${this.td.placedOf(this.placing)}/${this.td.limitOf(this.placing)}`,
        12,
      );
      // Lo que daría la casilla del cursor: terreno y sinergias con las vecinas
      const c = this.cursor;
      const ter = this.td.terrainAt(c.x, c.y);
      const syn = this.td.previewSynergy(this.placing, c.x, c.y);
      this.panelTexts.push(
        this.add
          .text(x, y0 + 150, '', { fontFamily: UI.FONT, fontSize: '11px', fontStyle: 'bold', color: UI.good, wordWrap: { width: pw }, lineSpacing: 2 })
          .setDepth(62)
          .setData('preview', this.placing),
      );
      this.placePreview(ter, syn);
      return;
    }
  }

  /** Lo que trae la oleada que viene o la que está en marcha. */
  private rebuildInfo(D: TdDeskLayout) {
    for (const o of this.infoTexts) o.destroy();
    this.infoTexts = [];
    if (this.td.over) return;
    const next = this.td.phase === 'wave' ? this.td.wave : this.td.wave + 1;
    // Dos renglones: qué viene y, si hace falta, el consejo
    const txt = (y: number, s: string, size: number, color = NAVY, bold = false) => {
      const t = this.add.text(D.info.x + 11, D.info.y + y, s, { fontFamily: UI.FONT, fontSize: `${size}px`, fontStyle: bold ? 'bold' : 'normal', color }).setOrigin(0, 0.5).setDepth(62);
      this.infoTexts.push(fitTextLine(t, D.info.w - 22, 7));
    };
    const spawns = waveSpawns(this.map, this.args.level, Math.max(1, next));
    const count = new Map<EnemyKind, number>();
    for (const s of spawns) count.set(s.kind, (count.get(s.kind) ?? 0) + 1);
    const parts = [...count.entries()].map(([k, n]) => `${ENEMY_KIND_LABEL[k]} ${n}`);
    const contra = spawns.filter((q) => q.contra).length;
    if (contra) parts.push(`Contra-tipos ${contra}`);
    const trick = [...count.keys()].find((k) => (TRICK_KINDS as readonly string[]).includes(k)) as TrickKind | undefined;
    const tip = trick ? TRICK_INFO[trick].tip : count.get('flying') ? 'Voladores: solo los alcanzan Volador, Eléctrico, Psíquico, Dragón, Fantasma, Hada, Hielo o la rama Táctica.' : '';
    txt(tip ? 11 : 17, `${this.td.phase === 'wave' ? 'En el mapa' : `Oleada ${next}`}: ${parts.join(' · ')}`, 12, NAVY, true);
    if (tip) txt(24, tip, 10, trick ? '#d49cff' : '#ff9a8a');
    if (!trick && count.get('flying')) this.teach('td_air');
  }

  /**
   * Táctil: la hoja de la torre o del camino en la columna derecha (botones ≥ 56 px CSS, medias filas o enteras) y su
   * ficha de texto sobre el mapa, en la mitad contraria a la casilla. Al colocar, solo la ficha (el equipo sigue).
   */
  private rebuildPanelTouch(tw: TdTower | undefined, L: TdTouchLayout) {
    type Spec = { label: string; act: () => void; en: () => boolean; color?: number; span: 1 | 2 };
    const specs: Spec[] = [];
    const cardW = Math.min(L.map.w * 0.5, L.font * 21);
    const txt = (s: string, size: number, color = '#ffffff', bold = false) => {
      const t = this.add
        .text(0, 0, s, { fontFamily: UI.FONT, fontSize: `${size}px`, fontStyle: bold ? 'bold' : 'normal', color, wordWrap: { width: cardW - L.pad * 2 }, lineSpacing: 1 })
        .setStroke('#18202c', 3)
        .setDepth(62);
      this.panelTexts.push(t);
      return t;
    };
    const close: Spec = { label: 'Cerrar', act: () => this.cancel(), en: () => true, span: 1 };
    if (tw) {
      const base = tw.evolved ? this.names.get(tw.evolved) ?? tw.mon.name : tw.mon.name;
      const name = tw.mega !== null ? `Mega ${base}` : base;
      const cost = this.td.upgradeCost(tw);
      txt(`${shorten(name, 16)} · ${levelLabel(tw.level, tw.evolved !== null)}${cost === null ? ' · máximo' : ''}`, L.font, '#ffe9a8', true);
      this.teach('td_upgrade');
      // [1]: estadísticas (las rellena updatePanel en cada fotograma)
      txt('', L.fontMin);
      if (cost !== null && tw.level + 1 === BRANCH_LEVEL && !tw.branch) {
        const style = towerStats(tw.mon, 1, null).style;
        const a = branchInfo(style, 'a');
        const bb = branchInfo(style, 'b');
        specs.push({ label: `${a.name} · ${cost} $`, act: () => this.doUpgrade('a'), en: () => this.td.money >= cost, color: 0xffb0a8, span: 2 });
        specs.push({ label: `${bb.name} · ${cost} $`, act: () => this.doUpgrade('b'), en: () => this.td.money >= cost, color: 0xa8d0ff, span: 2 });
        txt(`Rama ${a.name}: ${a.desc}\nRama ${bb.name}: ${bb.desc}`, L.fontMin, '#ffffff');
      } else if (cost !== null) {
        const evo = tw.level + 1 === MEGA_LEVEL ? '\nMegaevoluciona' : tw.level + 1 === MAX_TOWER_LEVEL ? (tw.mon.evolveId ? '\nEvoluciona' : '\nAura final') : '';
        specs.push({ label: `Mejorar · ${cost} $${evo}`, act: () => this.doUpgrade(), en: () => this.td.money >= cost, color: 0xb8f0c8, span: 2 });
      }
      specs.push({ label: `Objetivo:\n${TARGETING_LABEL[tw.targeting]}`, act: () => this.td.cycleTargeting(tw.id), en: () => true, span: 1 });
      const mc = this.td.moveCost(tw);
      specs.push({ label: `Mover\n${mc} $`, act: () => this.startMove(), en: () => this.td.money >= mc, color: 0xa8d0ff, span: 1 });
      specs.push({ label: `Vender\n+${this.td.sellValue(tw)} $`, act: () => this.doSell(), en: () => true, color: 0xffe0a0, span: 1 });
      specs.push(close);
    } else if (this.roadSel) {
      const { x: rx, y: ry } = this.roadSel;
      const trap = this.td.trapAt(rx, ry);
      const ter = this.td.terrainAt(rx, ry);
      txt('Camino', L.font, '#ffe9a8', true);
      const lines = [
        ...(trap ? [`Aquí: ${TRAP_INFO[trap.kind].name}`] : []),
        ...(ter ? [`${TERRAIN_INFO[ter].name}: ${TERRAIN_INFO[ter].desc.toLowerCase()}`] : []),
        `Trampas: ${this.td.traps.length}/4. Las pisan los de tierra.`,
        ...TRAP_KINDS.map((k) => `${TRAP_INFO[k].name}: ${TRAP_INFO[k].desc}`),
      ];
      for (const k of TRAP_KINDS) {
        const info = TRAP_INFO[k];
        specs.push({ label: `${info.name}\n${this.td.trapCost(k)} $`, act: () => this.doTrap(k), en: () => !this.td.trapError(k, rx, ry), color: k === 'mina' ? 0xffc8a0 : 0xe8ecf4, span: 1 });
      }
      const route = this.td.routeAt(rx, ry);
      if (route >= 0 && this.td.map.routes.length > 1) {
        const left = this.td.barricades[route];
        specs.push({
          label: left ? `Barricada puesta\n(${left} oleada${left > 1 ? 's' : ''})` : `Barricada · ${this.td.barricadeCost()} $\nCierra la ruta 2 oleadas`,
          act: () => this.doBarricade(route),
          en: () => !this.td.barricadeError(route),
          color: 0xd8b080,
          span: 2,
        });
      } else lines.push('Toca el tramo propio de una ruta (no compartido) para cerrarla con una barricada.');
      txt(lines.join('\n'), L.fontMin);
      specs.push(close);
    } else if (this.placing !== null) {
      const m = this.td.team[this.placing];
      const s = towerStats(m, 1, null);
      txt(`${shorten(m.name, 16)} · ${towerCost(m)} $`, L.font, '#ffe9a8', true);
      txt(
        `${STYLE_LABEL[s.style]} · ${m.types.map(typeNameEs).join('/')}\nDaño ${decimal(s.damage)}  Cad. ${decimal(s.rate)}/s  Alcance ${decimal(s.range, 1)}${s.air ? ' · aéreo' : ''}${s.income ? `\nGranja: +${s.income} $/oleada` : ''}${(() => { const b = boostLine(this.td.themeBoostOf({ mon: m })); return b ? `\n${b}` : ''; })()}\nColocados ${this.td.placedOf(this.placing)}/${this.td.limitOf(this.placing)}`,
        L.fontMin,
      );
      const c = this.pending ?? this.cursor;
      txt('', L.fontMin, '#a8f0a0', true).setData('preview', this.placing);
      this.placePreview(this.td.terrainAt(c.x, c.y), this.td.previewSynergy(this.placing, c.x, c.y));
      return;
    } else return;
    const slots = sheetSlots(L.right, L.btn, L.gap, L.rows, specs.map((q) => q.span));
    specs.forEach((q, i) => {
      const r = slots[i];
      if (!r) return;
      const b = this.makeBtn(r.x, r.y, r.w, r.h, q.label, q.act, q.en, L.font, q.color);
      fitTextIn(b.text, r.w - L.pad * 2, r.h - L.pad, L.font, L.fontMin);
      this.panelBtns.push(b);
    });
    if (this.focus.zone === 'panel') this.focus.i = Math.min(this.focus.i, Math.max(0, this.panelBtns.length - 1));
  }

  /** Táctil: coloca la ficha de texto (abajo del mapa, en la mitad contraria a la casilla) y pinta su fondo. */
  private layoutInfoTouch(g: Phaser.GameObjects.Graphics, L: TdTouchLayout, tw: TdTower | undefined) {
    const texts = this.panelTexts.filter((t) => t.text);
    if (!texts.length || !this.tmap) return;
    const cell = tw ? { x: tw.x, y: tw.y } : this.roadSel ?? this.pending ?? this.hover ?? this.cursor;
    const at = this.tmap.designOf(sx(cell.x) + CELL / 2, sy(cell.y) + CELL / 2);
    const cardW = Math.min(L.map.w * 0.5, L.font * 21);
    const h = texts.reduce((a, t) => a + t.height + 2, 0) + L.pad * 2;
    const x = infoSide(at.x, L.map) === 'left' ? L.map.x + L.pad : L.map.x + L.map.w - cardW - L.pad;
    const hintH = this.touchHint?.text ? this.touchHint.height + L.pad * 2 : L.pad;
    const y = Math.max(L.map.y + L.pad, L.map.y + L.map.h - hintH - h);
    g.fillStyle(0x18202c, 0.78).fillRect(x, y, cardW, h);
    g.lineStyle(2, 0xffd34d, 0.6).strokeRect(x, y, cardW, h);
    let ty = y + L.pad;
    for (const t of this.panelTexts) {
      t.setPosition(x + L.pad, ty);
      if (t.text) ty += t.height + 2;
    }
  }
}

/** Línea del bonus del nivel temático para el panel de colocar (vacía si no tiene). */
function boostLine(b: ThemeBoost): string {
  if (b.kind === 'tema') return `Tipo tema: +${Math.round((b.damage - 1) * 100)} % daño`;
  if (b.kind === 'ventaja') return `Ventaja: +${Math.round((b.damage - 1) * 100)} % daño`;
  return '';
}

/** Texto de la vista previa al colocar (terreno de la casilla y sinergias que activaría). */
function previewText(ter: string | null, syn: string[]): string {
  const parts: string[] = [];
  if (ter) parts.push(`Casilla: ${TERRAIN_INFO[ter as keyof typeof TERRAIN_INFO].name} (${TERRAIN_INFO[ter as keyof typeof TERRAIN_INFO].desc})`);
  if (syn.length) parts.push(`Sinergia: ${syn.join(', ')}`);
  return parts.join('\n');
}

function fromBst(bst: number): BaseStats {
  const v = Math.round(Math.max(30, bst) / 6);
  return { hp: v, attack: v, defense: v, spAttack: v, spDefense: v, speed: v };
}

/** Icono pixel de cada evento. */
const EVENT_ICON: Record<WaveEventId, string> = { niebla: 'evNiebla', tormenta: 'rayo', desvio: 'evDesvio', doble: 'evDoble', veloces: 'speed', monedas: 'coin' };

const darken = (c: number) =>
  (Math.round(((c >> 16) & 255) * 0.65) << 16) | (Math.round(((c >> 8) & 255) * 0.65) << 8) | Math.round((c & 255) * 0.65);
