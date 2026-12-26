// Centro Pokémon: un mostrador curvo con la máquina de curación, la sanadora detrás y una pantalla con el pulso. Al curar,
// las Poké Balls se encienden una a una y salen corazones. El suelo y los muebles de la sala son de stage.ts. Solo dibujo:
// la curación y el «una vez por piso» siguen en GameScene (`useCenter`). Con pocos efectos, todo quieto.
import Phaser from 'phaser';
import { lowFx, pixOval } from '../theme';
import { starBurst } from './combatFx';
import { INK, person, pokeball, type Pix } from './pix';
import { pixRing } from './pixelFx';
import { pixTexture } from './pixTexture';
import { Plaque } from './plaque';
import { buildInterior, Q } from './stage';

const PINK = 0xff6fae;

/** Rectángulo del interior de la sala (el que da GameScene.interior). */
export interface CenterRoom {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface CenterArt {
  /** Pasa a gris (ya usado en este piso) o vuelve a rosa. */
  setUsed(used: boolean): void;
  /** Animación de curar: las bolas se encienden una a una y salen corazones. */
  heal(): void;
  destroy(): void;
}

/** Centro de cada Poké Ball de la máquina, en píxeles desde el centro del mostrador. */
const BAYS = [-43, -30, -17] as const;
const BAY_Y = -21;
/** Ventana del monitor: x, y, ancho y alto. */
const SCREEN = [-52, -43, 44, 9] as const;

const [W, H, OX, OY] = [150, 98, 75, 64];
const WHITE = '#fbfcff';
const ROSE = '#ff8ab4';

function nurse(p: Pix, blink: boolean) {
  const [x, y] = [24, 6];
  // Melena recogida a los lados, por detrás
  for (const s of [-1, 1]) p.prop(() => p.ball(x + s * 8, y - 25, 4, '#3fb8a0'));
  person(p, x, y, { hair: '#3fb8a0', coat: WHITE, accent: ROSE, hat: 'cofia', apron: '#ffe0ec' });
  p.r(x - 3, y - 12, 6, 1, '#ff6f9c').r(x - 1, y - 14, 2, 5, '#ff6f9c');
  if (blink) for (const dx of [-4, 2]) p.r(x + dx, y - 25, 2, 3, '#f2c49b').r(x + dx, y - 23, 2, 1, INK);
}

function machine(p: Pix) {
  // Cuerpo de metal con su monitor y la bandeja de las bolas
  p.prop(() => {
    p.box(-58, -34, 56, 25, '#aab6d0').r(-57, -33, 54, 2, '#e8eefc').r(-58, -12, 56, 3, '#7a86a8');
    p.box(-56, -47, 52, 16, '#d8e0f2').r(-54, -45, 48, 12, '#8a96b8');
    p.r(SCREEN[0] - 1, SCREEN[1] - 1, SCREEN[2] + 2, SCREEN[3] + 2, INK).r(SCREEN[0], SCREEN[1], SCREEN[2], SCREEN[3], '#143a44');
    p.r(-55, -30, 50, 17, '#5a668c').r(-55, -30, 50, 1, '#3a4468').r(-55, -14, 50, 1, '#8a96b8');
  });
  // Corazón luminoso de arriba
  p.prop(() => p.r(-31, -52, 3, 6, '#8a96b8').stamp(-34, -60, ['.rr.rr..', 'rwrrrrr.', 'rwrrrrd.', 'rrrrrrd.', '.rrrrd..', '..rrd...', '...d....'], { r: '#ff5a78', w: '#ffd8e0', d: '#c8344a' }));
  for (const x of BAYS) p.oval(x, BAY_Y + 4, 6, 3, '#2a3350').oval(x, BAY_Y + 3, 5, 2, '#1a2038');
  for (const x of BAYS) pokeball(p, x, BAY_Y, 5);
  // Botones y rejilla del lateral
  p.r(-9, -27, 3, 3, '#58d86a').r(-9, -27, 1, 1, '#e0ffe0').r(-9, -22, 3, 3, '#ffd34d').r(-9, -22, 1, 1, '#fff6d8').r(-9, -17, 3, 1, '#2a3350');
}

function desk(p: Pix) {
  p.prop(() => {
    // Frente de madera clara con paneles, más saliente en el centro
    for (let x = -62; x <= 62; x++) {
      const drop = Math.round(6 * Math.sqrt(1 - (x / 63) ** 2));
      const t = (x + 62) % 21;
      const c = t === 0 ? '#a8744a' : t === 1 ? '#e8be90' : x > 44 ? '#bd8a5c' : '#d0a070';
      p.r(x, -4, 1, 20 + drop, c).r(x, 13 + drop, 1, 3, '#8a5a38').r(x, -4, 1, 3, '#8a5a38').r(x, 12 + drop, 1, 1, '#b07c50');
      if (t > 3 && t < 19) p.r(x, 2, 1, 1, '#b07c50').r(x, 10 + drop, 1, 1, '#e8be90');
      // Franja rosa que recorre el frente
      p.r(x, 5 + Math.round(drop * 0.6), 1, 2, ROSE).r(x, 5 + Math.round(drop * 0.6), 1, 1, '#ffc0d6');
    }
    // Tapa de mármol blanco con canto
    for (let x = -66; x <= 66; x++) {
      const drop = Math.round(6 * Math.sqrt(1 - (x / 67) ** 2));
      p.r(x, -10, 1, 8 + drop, WHITE).r(x, -10, 1, 1, '#ffffff').r(x, -4 + drop, 1, 2, '#c4cce4').r(x, -5 + drop, 1, 1, '#e4e9f6');
    }
    p.specks(-60, -9, 120, 9, 26, ['#e4e9f6', '#d4dcf0'], 0.9);
  }, [2, 20, 66]);
}

/** Lo que hay encima de la tapa, a la derecha: timbre, papeles, ordenador y flores. */
function clutter(p: Pix) {
  p.prop(() => p.box(40, -22, 17, 12, '#d8e0f2').r(42, -20, 13, 8, '#2a4a6a').r(43, -19, 5, 1, '#8ad8ff').r(43, -17, 8, 1, '#8ad8ff').r(43, -15, 6, 1, '#8ad8ff').r(46, -10, 5, 2, '#8a96b8').r(43, -8, 11, 1, '#aab6d0'));
  p.prop(() => p.r(6, -8, 9, 5, '#ffffff').r(7, -7, 6, 1, '#9aa6c4').r(7, -5, 5, 1, '#9aa6c4').line(16, -8, 13, -4, '#e8434a'));
  p.prop(() => p.oval(0, -6, 3, 2, '#e8b84a').r(-1, -9, 2, 1, '#e8b84a').r(-2, -7, 2, 1, '#fff6d8').r(-3, -4, 7, 1, '#8a5a28'));
  p.prop(() => {
    p.box(60, -14, 5, 7, '#7ac0f0');
    for (const [x, y, c] of [[59, -18, '#ff8ab4'], [63, -21, '#ffd34d'], [66, -17, '#ffffff']] as const) p.line(62, -13, x, y, '#3f9d4a').r(x - 1, y, 3, 1, c).r(x, y - 1, 1, 3, c).r(x, y, 1, 1, '#ffb03a');
  });
}

/** `room` null: solo el mostrador (en el salón de la Torre el suelo y los muebles son los suyos, towerHall.ts). */
export function buildCenterArt(scene: Phaser.Scene, room: CenterRoom | null, x: number, y: number, door: boolean): CenterArt {
  const objs: Phaser.GameObjects.GameObject[] = [];
  const keep = <T extends Phaser.GameObjects.GameObject>(o: T): T => (objs.push(o), o);
  const low = lowFx();

  if (room) keep(buildInterior(scene, 'center', room.x0, room.y0, door));
  const tex = (name: string, draw: (p: Pix) => void) => pixTexture(scene, `centro-${name}`, W, H, OX, OY, draw);
  const layer = (name: string, draw: (p: Pix) => void, depth: number) => keep(scene.add.image(x, y, tex(name, draw)).setOrigin(OX / W, OY / H).setScale(Q).setDepth(depth));
  const girl = layer('sanadora-0', (p) => nurse(p, false), 1);
  layer('mostrador', (p) => { desk(p); machine(p); clutter(p); }, 1.05);
  keep(new Plaque(scene, x, y + 38, 'Centro Pokémon', { size: 17, depth: 1.3 }));

  // Lo que cambia: la luz de cada bola y el pulso de la pantalla
  const live = keep(scene.add.graphics({ x, y }).setDepth(1.2));
  const px = (c: number, ax: number, ay: number, w: number, h: number, a = 1) => live.fillStyle(c, a).fillRect(ax * Q, ay * Q, w * Q, h * Q);
  let used = false;
  let lit = -1; // al curar: cuántas bolas llevan encendidas (-1 = no se está curando)
  const BEAT = [0, 0, 0, 0, 0, -1, 0, 0, 2, -3, 3, 0, 0, 0, 0, 0, -1, -1, 0, 0, 0, 0];
  const paint = (t: number) => {
    live.clear();
    BAYS.forEach((bx, k) => {
      const on = lit >= 0 ? k < lit : !used && Math.floor(t / 520) % 3 === k;
      if (used && lit < 0) pixOval(live.fillStyle(0x3a4060, 0.62), bx * Q + 1, BAY_Y * Q + 1, 11 * Q, undefined, Q);
      if (!on) return;
      pixOval(live.fillStyle(lit >= 0 ? 0x8affa8 : 0xffd0e4, lit >= 0 ? 0.55 : 0.32), bx * Q + 1, BAY_Y * Q + 1, 15 * Q, undefined, Q);
      px(0xffffff, bx - 3, BAY_Y - 4, 3, 1, 0.95);
      px(0xffffff, bx - 4, BAY_Y - 3, 1, 2, 0.95);
    });
    // Pulso: la onda avanza y deja estela; gris y plana cuando ya se ha usado
    const [sx, sy, sw, sh] = SCREEN;
    const head = low ? sw - 1 : Math.floor(t / 34) % (sw + 14);
    for (let i = 0; i < sw; i++) {
      const back = head - i;
      if (back < 0 || back > sw) continue;
      const at = (q: number) => (used && lit < 0 ? 0 : BEAT[(lit >= 0 ? q * 2 : q) % BEAT.length]);
      const v = Math.min(at(i), i ? at(i - 1) : 0);
      const tall = Math.abs(at(i) - (i ? at(i - 1) : 0)) + 1;
      const c = lit >= 0 ? 0x8affa8 : used ? 0x7a96a0 : 0xff8ab4;
      px(c, sx + i, sy + (sh >> 1) + v, 1, tall, low ? 1 : Math.max(0.25, 1 - back / 34));
      if (back === 0) px(0xffffff, sx + i, sy + (sh >> 1) + v, 1, tall);
    }
    for (let i = 0; i < sw; i += 2) px(0xffffff, sx + i, sy, 1, 1, 0.08);
  };
  paint(0);
  const heartKey = pixTexture(scene, 'centro-corazon', 9, 8, 0, 0, (p) => p.stamp(0, 0, ['.kk...kk.', 'krrk.krrk', 'krwrkrrrk', 'krrrrrrdk', '.krrrrdk.', '..krrdk..', '...kdk...', '....k....'], { k: INK, r: '#ff5a78', w: '#ffd8e0', d: '#c8344a' }));
  const float = (hx: number, hy: number, s: number, rise: number, ms: number, delay = 0) => {
    const h = scene.add.image(hx, hy, heartKey).setScale(s).setDepth(5);
    scene.tweens.add({ targets: h, y: hy - rise, x: hx + 6, alpha: 0, duration: ms, delay, ease: 'Sine.easeOut', onComplete: () => h.destroy() });
  };
  const t0 = scene.time.now;
  const beat = low ? undefined : scene.time.addEvent({ delay: 60, loop: true, callback: () => {
    const t = scene.time.now - t0;
    paint(t);
    const blink = t % 4100 < 130;
    girl.setTexture(tex(`sanadora-${blink ? 1 : 0}`, (p) => nurse(p, blink)));
  } });
  const hearts = low ? undefined : scene.time.addEvent({ delay: 2600, loop: true, callback: () => { if (!used) float(x - 90 + Math.random() * 50, y - 124, 2, 34, 1500); } });

  return {
    setUsed(u) {
      used = u;
      lit = -1;
      paint(low ? 0 : scene.time.now - t0);
    },
    heal() {
      if (low) {
        lit = 3;
        paint(0);
        return;
      }
      lit = 0;
      // Cada 350 ms se enciende una bola; con la tercera, destello, aro y corazones
      BAYS.forEach((bx, k) => scene.time.delayedCall((k + 1) * 350, () => {
        lit = k + 1;
        starBurst(scene, x + bx * Q, y + BAY_Y * Q, 0xffffff, 3, 0.7, 4);
      }));
      scene.time.delayedCall(1100, () => {
        pixRing(scene, x + BAYS[1] * Q, y + BAY_Y * Q, 80, PINK, 520, 4);
        for (let n = 0; n < 5; n++) float(x - 108 + n * 24, y - 60, 2, 70 + n * 6, 1100, n * 90);
      });
    },
    destroy() {
      beat?.remove();
      hearts?.remove();
      objs.forEach((o) => o.destroy());
    },
  };
}
