// Animaciones de combate (supervisor): chispas al golpear, números de daño, Pokémon que se debilitan, explosión
// final de los jefes, caída del jugador y pequeños detalles (fogonazo al disparar, chispa contra la pared).
// Todo es visual: nunca toca cuerpos físicos ni la lógica. Coordenadas del mundo (cámara de la sala).
import Phaser from 'phaser';
import { textsLevel } from '../floatText';
import { FONT } from '../theme';
import { lick } from './beamArt';
import { embers, shock, spikes } from './burstArt';
import { arc, cloud, GPen, glint, type Puff, strip, TAU, TPen } from './cel';
import { drawMotif } from './motifArt';
import { rampFor, type Ramp, RAMPS } from './pixelPalette';
import { animate, pixMuzzle } from './pixelFx';
import { stageGraphics } from './pixelStage';
import { addShadow } from './shadow';
import { drawRays, drawSun } from './strokes';

const STAR = 'cfx-star';
/** Cerco de los disparos enemigos: 26 px, 1 más por cada lado que el disparo (24), para ponerlo con su misma escala. */
export const FOE_RING = 'cfx-foe-ring';
const WHITE = 0xffffff;
const { Cubic } = Phaser.Math.Easing;
/** Polvo claro, para cualquier suelo. */
const DUST: Ramp = [0x5a4a3c, 0xa08c70, 0xc8b492, 0xe4d4b4, 0xf6ecd4, 0xffffff];
const GOLD: Ramp = RAMPS.voltio;

/** Crea (una vez) las texturas pixel sueltas. Llamar en create(). */
export function bakeCombatFx(scene: Phaser.Scene) {
  const make = (key: string, w: number, h: number, draw: (g: Phaser.GameObjects.Graphics) => void) => {
    if (scene.textures.exists(key)) return;
    const g = scene.make.graphics({}, false);
    draw(g);
    g.generateTexture(key, w, h);
    g.destroy();
    scene.textures.get(key).setFilter(Phaser.Textures.FilterMode.NEAREST);
  };
  // Aro rojo con el borde de fuera oscuro: se ve sobre cualquier suelo
  make(FOE_RING, 26, 26, (g) => {
    for (let y = 0; y < 26; y++) for (let x = 0; x < 26; x++) {
      const d = Math.hypot(x - 12.5, y - 12.5);
      if (d < 10.6 || d >= 13) continue;
      g.fillStyle(d < 11.9 ? 0xff3b3b : 0x2a0410, 1).fillRect(x, y, 1, 1);
    }
  });
  // Estrella de 9x9
  make(STAR, 9, 9, (g) => {
    g.fillStyle(0xffffff, 1).fillRect(4, 0, 1, 9).fillRect(0, 4, 9, 1).fillRect(3, 2, 3, 5).fillRect(2, 3, 5, 3);
  });
}

/** Golpe: estrella blanca de dos fotogramas, rayas que salen disparadas y un aro que se abre. */
export function hitSpark(scene: Phaser.Scene, x: number, y: number, color = 0xffffff, count = 6, scale = 1, depth = 8) {
  const R = rampFor(color);
  const seed = Math.random() * 60;
  animate(scene, depth, 230, (g, k) => {
    const p = new TPen(new GPen(g), x, y, 0, scale);
    for (let i = 0; i < count; i++) {
      const a = (i / count) * TAU + seed;
      const d0 = 8 + 30 * Cubic.Out(k);
      const l = 20 * (1 - k);
      const line = (w: number) => [[Math.cos(a) * d0, Math.sin(a) * d0, 0.4], [Math.cos(a) * (d0 + l * 0.6), Math.sin(a) * (d0 + l * 0.6), w * (1 - k * 0.6)], [Math.cos(a) * (d0 + l), Math.sin(a) * (d0 + l), 0.2]] as const;
      strip(p, line(3.8), R[2]);
      strip(p, line(2), i % 2 ? R[5] : WHITE);
    }
    if (count >= 4) shock(p, k, 26, R, 1, 0.7);
    const f = 1 - k * 2.2;
    if (f > 0) {
      spikes(p, 24 * f, 8, seed, R[4], 0.42);
      spikes(p, 16 * f, 8, seed, WHITE, 0.45);
    }
  }, 36);
}

/**
 * Número de daño que salta y cae en arco, como en los RPG. Crítico: más grande, amarillo y con "!".
 * `heal` en verde con "+".
 */
export function damageNumber(scene: Phaser.Scene, x: number, y: number, amount: number, o: { crit?: boolean; color?: string; heal?: boolean; depth?: number } = {}) {
  const n = Math.max(1, Math.round(amount));
  // «Textos en pantalla»: reducidos, cifras más pequeñas; mínimos, solo críticos y el daño que recibes (color propio)
  const level = textsLevel();
  if (level === 'minimal' && !o.crit && !o.color && !o.heal) return;
  const text = o.heal ? `+${n}` : o.crit ? `${n}!` : `${n}`;
  const color = o.color ?? (o.heal ? '#7cf07a' : o.crit ? '#ffd34d' : '#ffffff');
  const size = level === 'full' ? (o.crit ? 26 : 18) : o.crit ? 20 : 14;
  const t = scene.add
    .text(x + Phaser.Math.Between(-8, 8), y, text, { fontFamily: FONT, fontSize: `${size}px`, fontStyle: 'bold', color })
    .setOrigin(0.5)
    .setStroke('#101828', o.crit ? 6 : 5)
    .setDepth(o.depth ?? 16)
    .setScale(o.crit ? 1.8 : 1.4);
  const dx = Phaser.Math.Between(-26, 26);
  // Golpe de escala, sube en arco y cae un poco mientras se apaga
  scene.tweens.add({ targets: t, scale: 1, duration: 140, ease: 'Back.easeOut' });
  scene.tweens.add({ targets: t, x: t.x + dx, duration: 620, ease: 'Linear' });
  scene.tweens.add({
    targets: t, y: y - (o.crit ? 46 : 34), duration: 300, ease: 'Quad.easeOut',
    onComplete: () => scene.tweens.add({ targets: t, y: t.y + 14, alpha: 0, duration: 320, ease: 'Quad.easeIn', onComplete: () => t.destroy() }),
  });
}

/** Polvo que sale a ras de suelo hacia los lados (al debilitarse, al caer, al aterrizar): bocanadas con cabeza y cola. */
export function dustBurst(scene: Phaser.Scene, x: number, y: number, scale = 1, count = 8, depth = 6) {
  const seed = Math.random() * 60;
  const hash = (i: number) => { const v = Math.sin((seed + i) * 127.1) * 43758.5453; return v - Math.floor(v); };
  animate(scene, depth, 520, (g, k) => {
    const puffs: Puff[] = [];
    for (let i = 0; i < count; i++) {
      const a = (i / count) * TAU + hash(i) * 0.5;
      const u = Math.min(1, k * (1.05 + hash(i * 3) * 0.25));
      const d = (12 + 36 * Cubic.Out(u)) * scale;
      const r = (6 + hash(i * 5) * 4) * scale * (u < 0.15 ? 0.6 + u * 2.6 : 1 - ((u - 0.15) / 0.85) ** 1.7);
      for (const [q, m, up] of [[1, 1, 0], [0.78, 0.74, 3], [0.56, 0.5, 1.5], [0.38, 0.3, 0]] as const) {
        puffs.push({ x: x + Math.cos(a) * d * q, y: y + Math.sin(a) * d * q * 0.4 - (u * 8 * q + up) * scale, r: r * m, h: 0.92 - u * 0.6 - (1 - q) * 0.45 });
      }
    }
    cloud(new GPen(g), puffs, DUST, -0.35, -0.6);
  });
}

/** Estrellitas que suben girando (al debilitar a un enemigo, al ganar). */
export function starBurst(scene: Phaser.Scene, x: number, y: number, color = 0xffe066, count = 5, scale = 1, depth = 9) {
  const R = color === 0xffffff ? RAMPS.crema : rampFor(color);
  const stars = Array.from({ length: count }, (_, i) => ({ a: -Math.PI / 2 + (i - (count - 1) / 2) * 0.45, d: (44 + Math.random() * 22) * scale, i }));
  animate(scene, depth, 640, (g, k) => {
    const p = new GPen(g);
    for (const s of stars) {
      const d = s.d * Cubic.Out(k);
      const r = 8.5 * scale * (k < 0.15 ? 0.5 + k * 3.3 : 1 - ((k - 0.15) / 0.85) ** 1.8);
      if (r > 1.2) drawMotif(p, 'estrellas', '', x + Math.cos(s.a) * d, y + Math.sin(s.a) * d + k * k * 14 * scale, r, 0, Math.floor(k * 10) + s.i, s.i, s.i % 2 ? R : RAMPS.crema);
    }
  });
}

/** Copia solo visual de un sprite (textura, frame, volteo, escala, ángulo) para animarlo tras destruir el real. */
function ghostOf(scene: Phaser.Scene, s: Phaser.GameObjects.Sprite) {
  const g = scene.add.sprite(s.x, s.y, s.texture.key, s.frame.name);
  g.setOrigin(s.originX, s.originY).setFlipX(s.flipX).setScale(s.scaleX, s.scaleY).setAngle(s.angle).setDepth(s.depth);
  if (s.isTinted && !s.tintFill) g.setTint(s.tintTopLeft);
  return g;
}

/** Sombra que se encoge con el que cae. */
function fadingShadow(scene: Phaser.Scene, x: number, y: number, w: number, ms: number) {
  const sh = addShadow(scene, x, y, w, w * 0.34).setDepth(0.5);
  scene.tweens.add({ targets: sh, scaleX: sh.scaleX * 0.2, scaleY: sh.scaleY * 0.2, alpha: 0, duration: ms, ease: 'Quad.easeIn', onComplete: () => sh.destroy() });
}

/**
 * Un enemigo se debilita: destello blanco, se encoge contra el suelo con polvo y suelta estrellas. Se llama justo
 * antes de destruir el sprite real (esta copia es solo dibujo). `feetY` es donde estaban sus pies.
 */
export function faintEnemy(scene: Phaser.Scene, s: Phaser.GameObjects.Sprite, feetY: number, color: number) {
  const g = ghostOf(scene, s);
  const w = s.displayWidth;
  fadingShadow(scene, s.x, feetY, Math.max(18, w * 0.5), 520);
  g.setTintFill(0xffffff);
  const sx = g.scaleX;
  const sy = g.scaleY;
  // 1) golpe: crece un pelín en blanco  2) parpadea  3) se aplasta contra el suelo y se desvanece
  scene.tweens.add({ targets: g, scaleX: sx * 1.15, scaleY: sy * 1.15, duration: 70, yoyo: true });
  scene.time.delayedCall(90, () => g.active && g.clearTint().setTint(0xff9a8a));
  scene.time.delayedCall(150, () => g.active && g.setTintFill(0xffffff));
  scene.time.delayedCall(210, () => {
    if (!g.active) return;
    g.clearTint().setTint(0xc8c8d8);
    dustBurst(scene, s.x, feetY, Math.max(0.7, w / 70));
    starBurst(scene, s.x, s.y - s.displayHeight * 0.2, color, 4, Math.max(0.7, w / 80));
    // Origen en los pies para aplastarse hacia abajo
    const dy = feetY - g.y;
    g.setOrigin(g.originX, g.originY + dy / Math.max(1, g.displayHeight));
    g.y = feetY;
    scene.tweens.add({
      targets: g, scaleY: sy * 0.08, scaleX: sx * 1.35, alpha: 0, duration: 300, ease: 'Back.easeIn', onComplete: () => g.destroy(),
    });
  });
}

/**
 * Final del jefe: tiembla echando chispas con explosiones encadenadas, destello blanco y se desvanece. Las
 * explosiones usan `burst(x, y)` (p. ej. el estallido de su tipo).
 */
export function faintBoss(scene: Phaser.Scene, s: Phaser.GameObjects.Sprite, feetY: number, color: number, burst: (x: number, y: number) => void) {
  const g = ghostOf(scene, s);
  const w = s.displayWidth;
  const h = s.displayHeight;
  const cam = scene.cameras.main;
  const x0 = g.x;
  fadingShadow(scene, s.x, feetY, w * 0.5, 1500);
  // Tiembla de lado a lado mientras explota
  scene.tweens.add({ targets: g, x: x0 + 6, duration: 40, yoyo: true, repeat: 14 });
  for (let i = 0; i < 7; i++) {
    scene.time.delayedCall(i * 130, () => {
      if (!g.active) return;
      const px = s.x + Phaser.Math.Between(-w * 0.35, w * 0.35);
      const py = s.y + Phaser.Math.Between(-h * 0.3, h * 0.3);
      burst(px, py);
      hitSpark(scene, px, py, color, 8, 1.4);
      g.setTintFill(i % 2 ? 0xffffff : color);
      scene.time.delayedCall(60, () => g.active && g.clearTint());
      cam.shake(120, 0.006);
    });
  }
  scene.time.delayedCall(950, () => {
    if (!g.active) return;
    cam.flash(260, 255, 255, 255);
    cam.shake(380, 0.012);
    g.setTintFill(0xffffff);
    dustBurst(scene, s.x, feetY, 2.2, 14);
    starBurst(scene, s.x, s.y - h * 0.2, color, 9, 1.6);
    animate(scene, 9, 560, (gr, k) => shock(new TPen(new GPen(gr), s.x, s.y), k, w * 1.1, rampFor(color), 0.8, 1.5));
    scene.tweens.add({ targets: g, alpha: 0, scaleX: g.scaleX * 1.3, scaleY: g.scaleY * 0.1, duration: 520, ease: 'Back.easeIn', onComplete: () => g.destroy() });
  });
}

/**
 * El jugador cae: parpadea en blanco, gira y se queda tumbado y apagado, con polvo. La cámara se acerca un poco.
 * El sprite real se queda (la partida está parada).
 */
export function faintPlayer(scene: Phaser.Scene, s: Phaser.GameObjects.Sprite, feetY: number, zoom: number) {
  s.anims.pause();
  const cam = scene.cameras.main;
  cam.shake(300, 0.01);
  cam.pan(s.x, s.y, 700, 'Sine.easeInOut', true);
  cam.zoomTo(zoom * 1.25, 900, 'Sine.easeInOut', true);
  let k = 0;
  scene.time.addEvent({
    delay: 90, repeat: 5,
    callback: () => (++k % 2 ? s.setTintFill(0xffffff) : s.clearTint()),
  });
  scene.time.delayedCall(600, () => {
    if (!s.active) return;
    s.clearTint().setTint(0x8890a8).setAlpha(1);
    dustBurst(scene, s.x, feetY, 1.4, 10);
    scene.tweens.add({ targets: s, angle: s.flipX ? -90 : 90, y: s.y + s.displayHeight * 0.18, duration: 360, ease: 'Bounce.easeOut' });
  });
}

/** Victoria: el jugador da dos saltitos de alegría entre estrellas. */
export function cheerPlayer(scene: Phaser.Scene, s: Phaser.GameObjects.Sprite) {
  const y0 = s.y;
  scene.tweens.add({ targets: s, y: y0 - 26, duration: 180, yoyo: true, repeat: 1, ease: 'Quad.easeOut', repeatDelay: 80 });
  starBurst(scene, s.x, s.y - 30, 0xffe066, 7, 1.3);
  scene.time.delayedCall(400, () => starBurst(scene, s.x, s.y - 30, 0x7cf07a, 7, 1.3));
}

/** Fogonazo pequeño al disparar, en la dirección del tiro. */
export function muzzle(scene: Phaser.Scene, x: number, y: number, dx: number, dy: number, color: number, depth = 6) {
  pixMuzzle(scene, x, y, Math.atan2(dy, dx), color, 0.52, depth);
}

/** Un disparo se rompe contra la pared o una roca. */
export function wallPop(scene: Phaser.Scene, x: number, y: number, color: number) {
  hitSpark(scene, x, y, color, 4, 0.6, 7);
}

/** Zarpazo: tres cortes que se dibujan de golpe y se afinan (golpes cuerpo a cuerpo). */
export function clawMarks(scene: Phaser.Scene, x: number, y: number, color: number, angle: number, depth = 9) {
  const R = rampFor(color);
  animate(scene, depth, 330, (g, k) => {
    const p = new TPen(new GPen(g), x, y, angle + 0.35);
    // Entran de arriba abajo, aguantan y se cierran
    const grow = Math.min(1, k * 4.5);
    const w = k < 0.35 ? 1 : 1 - (k - 0.35) / 0.65;
    for (const [q, c] of [[2, R[1]], [1.3, R[3]], [0.8, R[5]], [0.4, WHITE]] as const) for (const i of [-1, 0, 1]) {
      const h = (i ? 27 : 35) * 2;
      const pts = Array.from({ length: 9 }, (_, j) => { const u = (j / 8) * grow; return [i * 14 + 11 * (1 - (u * 2 - 1) ** 2), (u - 0.5) * h, 4.4 * Math.sin(Math.min(1, (j + 0.4) / 8) * Math.PI) ** 0.7 * w * q + 0.1] as const; });
      strip(p, pts, c);
    }
    if (k > 0.1) embers(p, k, 40, R, 7, 7, 0.4);
  }, 32);
}

/** Onda de choque: tres aros de color que se abren a ras de suelo (cuando un jefe cambia de fase). */
export function phaseShock(scene: Phaser.Scene, x: number, y: number, color: number, scale = 1, depth = 7) {
  const R = color === 0xfff2a8 || color === 0xffe066 || color === 0xffd34d ? GOLD : rampFor(color);
  animate(scene, depth, 900, (g, k) => {
    const p = new TPen(new GPen(g), x, y);
    for (let i = 0; i < 3; i++) {
      const u = (k - i * 0.13) / (0.72 + i * 0.05);
      if (u > 0 && u < 1) shock(p, u, (180 + i * 40) * scale, R, 0.6, 1.4 - i * 0.25);
    }
  });
  starBurst(scene, x, y - 20 * scale, color, 8, scale * 1.2, depth + 2);
  dustBurst(scene, x, y + 10 * scale, scale * 1.6, 14, depth);
}

/**
 * Aura de furia: llamas bajas del color del jefe alrededor de sus pies, y brasas que suben, mientras esté vivo.
 * Se encarga sola de desaparecer cuando el jefe deja de estar activo.
 */
export function bossAura(scene: Phaser.Scene, boss: Phaser.GameObjects.Sprite, color: number, feet: () => number, depth = 2.6) {
  const R = rampFor(color);
  const g = stageGraphics(scene, depth);
  const draw = () => {
    if (!boss.active || !g.active) {
      ev.remove();
      g.destroy();
      return;
    }
    if (!boss.visible) return void g.clear();
    const t = scene.time.now;
    const p = new GPen(g.clear());
    const rx = boss.displayWidth * 0.52;
    const ry = rx * 0.4;
    const [x, y] = [boss.x, feet()];
    const beat = 1 + 0.06 * Math.sin(t / 130);
    p.ball(x, y, rx * 1.25 * beat, ry * 1.25 * beat, R[4], 0.14);
    p.ball(x, y, rx * 0.95 * beat, ry * 0.95 * beat, R[3], 0.32);
    const n = Math.max(9, Math.min(17, Math.round(rx / 5)));
    const at = Array.from({ length: n }, (_, i) => ({ a: (i / n) * TAU + t * 0.0004, i })).sort((u, v) => Math.sin(u.a) - Math.sin(v.a));
    for (const q of at) lick(p, x + Math.cos(q.a) * rx, y + Math.sin(q.a) * ry + 3, -Math.PI / 2 + Math.cos(q.a) * 0.2, rx * (0.36 + 0.12 * Math.sin(t / 105 + q.i * 2.1)), Math.max(4, rx * 0.1), R, t * 0.016 + q.i, 4);
    for (let i = 0; i < 5; i++) {
      const c = t * 0.0011 + i * 0.27;
      const h = c % 1;
      const s = Math.floor(c) * 7 + i;
      const v = Math.sin(s * 127.1) * 43758.5453;
      const r = 2.8 * (1 - h) + 0.5;
      p.ball(x + ((v - Math.floor(v)) - 0.5) * rx * 1.8 + Math.sin(h * 6 + i) * 4, y - h * rx * 1.3, r, r, i % 2 ? R[5] : R[4]);
    }
  };
  const ev = scene.time.addEvent({ delay: 64, loop: true, callback: draw });
  draw();
  return g;
}

/**
 * Evolución estilo GBA: halo blanco que late, chispas que se van acercando en espiral al Pokémon y su silueta que
 * se infla más rápido cada vez. Dura `ms`; al acabar, el que llama hace el cambio de forma y `evolveBurst`.
 */
export function evolveGlow(scene: Phaser.Scene, s: Phaser.GameObjects.Sprite, ms = 1320, depth = 12) {
  // Detrás, un sol de luz que crece y late cada vez más deprisa, con sus rayos girando al revés
  animate(scene, Math.min(s.depth - 0.1, 9), ms + 80, (g, k, t) => {
    if (!s.active) return;
    const r = Math.max(84, s.displayWidth * 1.6) * (0.6 + 0.4 * k + 0.09 * Math.sin(k * k * 42)) * Math.min(1, k * 6);
    drawRays(g, s.x, s.y, r, 0xffe85a, t * -4);
    drawSun(g, s.x, s.y, r * (0.3 + 0.36 * k), 0xffe85a, t * 4);
  });
  // Motas de luz que caen en espiral hacia el centro
  animate(scene, depth + 1, ms, (g, k) => {
    if (!s.active) return;
    const p = new GPen(g);
    for (let i = 0; i < 16; i++) {
      const u = (k * 2.6 + i / 16) % 1;
      const pos = (q: number): readonly [number, number] => { const r = 128 * (1 - q); const a = i * 2.4 + q * 3.4; return [s.x + Math.cos(a) * r, s.y + Math.sin(a) * r * 0.75]; };
      const [x, y] = pos(u);
      strip(p, [0, 0.05, 0.1].map((d, j) => [...pos(Math.max(0, u - d)), 2.8 * (1 - j / 2.4)] as const), GOLD[4]);
      glint(p, x, y, 8 * (0.5 + 0.5 * u), i % 2 ? GOLD[5] : WHITE, 0, 0.3);
    }
  });
  // La silueta se infla cada vez más rápido
  const base = s.scaleX;
  const sheet = s.getData('sheet');
  scene.tweens.chain({
    targets: s,
    tweens: [
      { scaleX: base * 1.1, scaleY: base * 1.1, duration: 200, yoyo: true },
      { scaleX: base * 1.14, scaleY: base * 1.14, duration: 150, yoyo: true },
      { scaleX: base * 1.2, scaleY: base * 1.2, duration: 100, yoyo: true },
      { scaleX: base * 1.25, scaleY: base * 1.25, duration: 60, yoyo: true, repeat: 1 },
    ],
    onComplete: () => s.active && s.getData('sheet') === sheet && s.setScale(base),
  });
}

/** Estallido al cambiar de forma. */
export function evolveBurst(scene: Phaser.Scene, x: number, y: number, feetY: number) {
  scene.cameras.main.flash(260, 255, 255, 255);
  phaseShock(scene, x, feetY, 0xfff2a8, 1.2, 14);
  starBurst(scene, x, y, 0xffffff, 10, 1.5, 15);
}

// ---- Tanda 8: parry, botín, adrenalina y revivir (supervisor) ----

/** Destello al recoger botín: unas estrellitas del color del objeto donde estaba antes de volar al HUD. */
export function lootFlash(scene: Phaser.Scene, x: number, y: number, color = 0xffe066, depth = 9) {
  starBurst(scene, x, y, color, 3, 0.7, depth);
}

/** Chispas de adrenalina: se llama cada poco mientras dura; sale una brasa roja y otra amarilla de los pies. */
export function adrenalineTrail(scene: Phaser.Scene, x: number, y: number, depth = 5) {
  hitSpark(scene, x, y + 16, 0xff5a3d, 2, 0.9, depth);
  hitSpark(scene, x + Phaser.Math.Between(-10, 10), y + 8, 0xffd34d, 1, 0.7, depth);
}

/** Revivir («Una más»): destello, columna de luz que sube y estrellas; el jugador se levanta con brillo. */
export function reviveBurst(scene: Phaser.Scene, x: number, y: number, depth = 14) {
  scene.cameras.main.flash(220, 255, 244, 190);
  phaseShock(scene, x, y + 16, 0xfff2a8, 1.1, depth);
  starBurst(scene, x, y, 0xffffff, 9, 1.3, depth + 1);
  // Columna de luz con aros que suben
  animate(scene, depth, 760, (g, k) => {
    const p = new TPen(new GPen(g), x, y + 26);
    const h = 150 * Cubic.Out(Math.min(1, k * 2));
    const w = 30 * (1 - k) ** 0.7;
    for (const [q, c] of [[1.15, GOLD[2]], [0.95, GOLD[4]], [0.7, GOLD[5]], [0.42, WHITE]] as const) strip(p, [[0, 0, w * q], [0, -h * 0.75, w * q * 0.9], [0, -h, w * q * 0.3]], c);
    for (let i = 0; i < 4; i++) { const f = (k * 2 + i / 4) % 1; arc(p, 0, -f * h, w * 1.35, w * 0.45, 2.2, WHITE, 0.15, Math.PI - 0.15, true); }
  });
}
