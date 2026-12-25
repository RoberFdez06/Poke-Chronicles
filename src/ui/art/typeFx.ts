// Efectos por tipo: partículas para el rastro de los disparos, el impacto y los estados, y los proyectiles.
// Todo sale de la materia de cada tipo (elementArt.ts).
//
// Uso (en GameScene):
//   bakeTypeFx(this);                                  // una vez en create()
//   typeTrail(this, shot.x, shot.y, 'fire');           // cada ~60 ms mientras vuela un poder
//   typeImpact(this, enemy.x, enemy.y, 'fire', 1.5);   // al golpear (escala opcional)
//   statusPuff(this, enemy.x, enemy.y, 'burn');        // cada ~300 ms mientras dura un estado
import Phaser from 'phaser';
import { lowFx } from '../theme';
import { boltPath, element, elementTexture, neon } from './elementArt';
import { zapBurst } from './zapFx';
import { bakeHdFx, HD, hdTexture, lightOf, mixColor, puff, rgba, sparks } from './hdFx';

export type FxShape = 'flame' | 'drop' | 'bolt' | 'leaf' | 'flake' | 'bubble' | 'rock' | 'star' | 'wisp' | 'ring' | 'shard' | 'gust' | 'dot';

/** Forma y colores de cada tipo (por nombre en inglés de PokeAPI). */
export const TYPE_FX: Record<string, { shape: FxShape; colors: number[]; rise?: boolean }> = {
  fire: { shape: 'flame', colors: [0xff5a1f, 0xffa62b, 0xfff06a], rise: true },
  water: { shape: 'drop', colors: [0x3d8fd6, 0x7cc6ff, 0xffffff] },
  electric: { shape: 'bolt', colors: [0xffe14a, 0xfff6b0, 0xffffff] },
  grass: { shape: 'leaf', colors: [0x48a848, 0x88d870, 0x2f7a32] },
  ice: { shape: 'flake', colors: [0xbfeaff, 0xffffff, 0x7cc6ff] },
  poison: { shape: 'bubble', colors: [0xa040c0, 0xd080f0, 0x6a2080], rise: true },
  ground: { shape: 'rock', colors: [0xc8a060, 0xa07840, 0xe0c890] },
  rock: { shape: 'rock', colors: [0x9a8a60, 0x6e6040, 0xc0b080] },
  fairy: { shape: 'star', colors: [0xff9ad0, 0xffd0f0, 0xffffff], rise: true },
  ghost: { shape: 'wisp', colors: [0x705898, 0xa08ad0, 0x3a2a5a], rise: true },
  psychic: { shape: 'ring', colors: [0xf95587, 0xff9ab8, 0xffffff] },
  dark: { shape: 'wisp', colors: [0x3a3040, 0x5a4a60, 0x201820], rise: true },
  dragon: { shape: 'flame', colors: [0x6f35fc, 0xa080ff, 0xd0c0ff], rise: true },
  steel: { shape: 'shard', colors: [0xb8b8d0, 0xe0e0f0, 0x8888a8] },
  flying: { shape: 'gust', colors: [0xa98ff3, 0xd8ccff, 0xffffff] },
  fighting: { shape: 'star', colors: [0xc22e28, 0xff7a50, 0xffd0a0] },
  bug: { shape: 'dot', colors: [0xa6b91a, 0xd0e050, 0x707c10] },
  normal: { shape: 'star', colors: [0xd8d8c8, 0xffffff, 0xa8a878] },
};

/** Estado → tipo cuyo efecto usa (los estados de STATUS_EFFECTS). */
const STATUS_TYPE: Record<string, string> = {
  burn: 'fire', poison: 'poison', freeze: 'ice', paralysis: 'electric', soak: 'water', drain: 'grass',
  confuse: 'psychic', knockback: 'fighting', fear: 'dark', weaken: 'fairy',
};

const fxFor = (type: string) => TYPE_FX[type] ?? TYPE_FX.normal;

/** Crea (una vez) lo que comparten todos los efectos. La materia de cada tipo se pinta la primera vez que sale. */
export function bakeTypeFx(scene: Phaser.Scene) {
  bakeHdFx(scene);
}

/** Un trozo de la materia del tipo (llama, gota, cristal…); `scale` 1 ≈ 24 px. */
function particle(scene: Phaser.Scene, x: number, y: number, type: string, scale: number, depth: number) {
  const fx = fxFor(type);
  const img = scene.add
    .image(x, y, elementTexture(scene, TYPE_FX[type] ? type : 'normal', Phaser.Math.Between(0, 2)))
    .setScale(0.6 * scale)
    .setDepth(depth)
    .setAngle(fx.rise || type === 'water' ? Phaser.Math.Between(-14, 14) : Phaser.Math.Between(0, 359));
  return { img, fx };
}

/** Una partícula detrás de un disparo de ese tipo: se queda atrás y se desvanece. */
export function typeTrail(scene: Phaser.Scene, x: number, y: number, type: string, scale = 1, depth = 6) {
  if (Math.random() < 0.5) puff(scene, HD.glow, x, y, { color: fxFor(type).colors[0], size: 34 * scale, to: 12 * scale, ms: 300, depth: depth - 0.1, alpha: 0.7 });
  const { img, fx } = particle(scene, x + Phaser.Math.Between(-4, 4), y + Phaser.Math.Between(-4, 4), type, scale * 0.8, depth);
  scene.tweens.add({
    targets: img, alpha: 0, scale: img.scale * 0.4, y: img.y + (fx.rise ? -18 : 8), duration: 360,
    onComplete: () => img.destroy(),
  });
}

/** Explosión de partículas de ese tipo al golpear. */
export function typeImpact(scene: Phaser.Scene, x: number, y: number, type: string, scale = 1, count = 9, depth = 7) {
  // Golpe de verdad (no un simple roce): fogonazo, onda y chispas
  if (count >= 5 && !lowFx()) {
    const c = fxFor(type).colors[0];
    puff(scene, HD.glow, x, y, { color: c, size: 70 * scale, to: 150 * scale, ms: 260, depth: depth - 0.1, alpha: 0.9 });
    puff(scene, HD.flare, x, y, { color: fxFor(type).colors[1], size: 60 * scale, to: 120 * scale, ms: 200, depth: depth + 0.1, angle: Math.random() });
    puff(scene, HD.ring, x, y, { color: c, size: 24 * scale, to: 110 * scale, ms: 280, depth: depth - 0.1, flat: 0.75 });
    if (type === 'electric') zapBurst(scene, x, y, 60 * scale, 6, depth + 0.2);
    else sparks(scene, x, y, c, Math.min(8, count), 62 * scale, depth + 0.2);
  }
  for (let i = 0; i < count; i++) {
    const { img, fx } = particle(scene, x, y, type, scale, depth);
    const a = (i / count) * Math.PI * 2 + Math.random() * 0.5;
    const d = (28 + Math.random() * 30) * scale;
    scene.tweens.add({
      targets: img, x: x + Math.cos(a) * d, y: y + Math.sin(a) * d + (fx.rise ? -14 : 6), alpha: 0, angle: img.angle + 90,
      duration: 380 + Math.random() * 200, ease: 'Cubic.easeOut', onComplete: () => img.destroy(),
    });
  }
}

/** Una bocanada del estado (quemado, envenenado, congelado…) sobre un enemigo. */
export function statusPuff(scene: Phaser.Scene, x: number, y: number, status: string, scale = 1, depth = 7) {
  const type = STATUS_TYPE[status] ?? status;
  for (let i = 0; i < 2; i++) {
    const { img } = particle(scene, x + Phaser.Math.Between(-16, 16), y + Phaser.Math.Between(-8, 8), type, scale * 0.7, depth);
    scene.tweens.add({
      targets: img, y: img.y - 26 * scale, alpha: 0, duration: 520, delay: i * 90, onComplete: () => img.destroy(),
    });
  }
}

// --- Proyectiles con la forma de su tipo (supervisor, 19/10) ---
// Cada disparo es la forma del tipo (llama, gota, rayo, hoja, copo…) en 24x24 con borde oscuro, luz y núcleo blanco,
// en los colores del tipo (sin teñir). Cómo se orienta al volar:
//   'tail'  la punta del dibujo queda detrás (llama, gota, fuego fatuo): bola de fuego, gota que cae hacia delante
//   'head'  la parte redonda va delante
//   'aim'   apunta hacia donde va (hoja, esquirla, ráfaga, aguijón)
//   'spin'  gira sobre sí mismo (estrella, roca, copo, burbuja, anillo, plasma)
export type ProjMode = 'tail' | 'head' | 'aim' | 'spin';
const PROJ_MODE: Record<FxShape, ProjMode> = {
  flame: 'tail', drop: 'tail', wisp: 'tail', bolt: 'spin', leaf: 'aim', shard: 'aim', gust: 'aim',
  star: 'spin', rock: 'spin', flake: 'spin', bubble: 'spin', ring: 'spin', dot: 'aim',
};
/**
 * La materia de elementArt.ts apunta hacia arriba (la llama y la gota, con la cola arriba): giro para dejarla como la
 * espera projRotation en cada forma.
 */
const FRONT: Partial<Record<FxShape, number>> = { leaf: -Math.PI * 0.75, shard: -Math.PI / 4 };
/** Giro extra para que las formas en diagonal (rayo, hoja, esquirla) apunten bien. */
const PROJ_OFFSET: Partial<Record<FxShape, number>> = { dot: Math.PI, leaf: Math.PI * 0.75, shard: Math.PI * 0.25, gust: Math.PI / 2 };

export const projKey = (type: string) => `proj-${TYPE_FX[type] ? type : 'normal'}`;
export const projMode = (type: string): ProjMode => PROJ_MODE[fxFor(type).shape];

/** Ángulo (radianes) del dibujo para un proyectil que va en dirección `a`. */
export function projRotation(type: string, a: number): number {
  const shape = fxFor(type).shape;
  switch (PROJ_MODE[shape]) {
    case 'tail':
      return a - Math.PI / 2;
    case 'head':
      return a + Math.PI / 2;
    case 'aim':
      return a + (PROJ_OFFSET[shape] ?? 0) + Math.PI / 2;
    default:
      return 0;
  }
}

/**
 * Las texturas de proyectil miden 24x24 (forma 8x8 a 2 px por celda, contorno, núcleo blanco y halo), pero se
 * dibujan a `PROJ_FIT` de la escala que pida la partida: el dibujo sale ~1,5 veces más grande que el de 10x10 de
 * antes y el halo lo rodea. `fitProjectile` deja el cuerpo de colisión exactamente como era (10x10 a la escala
 * original).
 */
export const PROJ_FIT = 0.75;
const PT = 24;

/** Ajusta (una sola vez) escala y cuerpo de un proyectil recién creado con `projKey`. */
export function fitProjectile(s: Phaser.Physics.Arcade.Sprite) {
  if (s.getData('pfit') || !s.texture.key.startsWith('proj-')) return;
  s.setData('pfit', true);
  s.setScale(s.scaleX * PROJ_FIT, s.scaleY * PROJ_FIT);
  (s.body as Phaser.Physics.Arcade.Body | null)?.setSize(10 / PROJ_FIT, 10 / PROJ_FIT, true);
}

export const projTailKey = (type: string) => `projtail-${TYPE_FX[type] ? type : 'normal'}`;

/** Crea (una vez) las texturas de proyectil de todos los tipos (24x24) y su estela (36x12, la cabeza a la derecha). */
export function bakeProjectiles(scene: Phaser.Scene) {
  for (const type of Object.keys(TYPE_FX)) {
    const { shape, colors } = TYPE_FX[type];
    const base = type === 'electric' ? 0xffc81e : colors[0];
    const light = lightOf(base);
    hdTexture(scene, projKey(type), PT, PT, 6, (c) => {
      const M = PT / 2;
      // Borde oscuro suave: se ve igual sobre hierba clara que sobre roca
      const rim = c.createRadialGradient(M, M, 5, M, M, 10.5);
      rim.addColorStop(0, rgba(mixColor(base, 0x05030f, 0.6), 0.5));
      rim.addColorStop(1, rgba(mixColor(base, 0x05030f, 0.7), 0));
      c.fillStyle = rim;
      c.fillRect(0, 0, PT, PT);
      element(c, type, M, M, type === 'electric' ? 6 : 7, FRONT[shape] ?? 0, 7);
    });
    // Estela de cometa: resplandor del color, cuerpo claro y núcleo blanco junto a la cabeza
    hdTexture(scene, projTailKey(type), 36, 12, 5, (c) => {
      if (type === 'electric') {
        // Descarga quebrada en vez de cometa
        for (const [k, w] of [[3, 0.55], [9, 0.3], [14, 0.3]]) neon(c, boltPath(k === 3 ? 1 : 10, 6, 36, 6, k === 3 ? 4.5 : 6, k), w, base);
        return;
      }
      for (const [half, col, a] of [[6, base, 0.6], [3.4, light, 0.9], [1.5, 0xffffff, 1]] as const) {
        const g = c.createLinearGradient(0, 0, 36, 0);
        g.addColorStop(0, rgba(col, 0));
        g.addColorStop(0.55, rgba(col, a * 0.4));
        g.addColorStop(1, rgba(col, a));
        c.fillStyle = g;
        c.beginPath();
        c.moveTo(0, 6);
        c.quadraticCurveTo(24, 6 - half, 36, 6 - half * 0.9);
        c.lineTo(36, 6 + half * 0.9);
        c.quadraticCurveTo(24, 6 + half, 0, 6);
        c.fill();
      }
    });
  }
  // Destello de impacto (estrella de luz, 14x14)
  hdTexture(scene, 'proj-flash', 14, 14, 8, (c) => {
    const g = c.createRadialGradient(7, 7, 0, 7, 7, 7);
    g.addColorStop(0, '#fff');
    g.addColorStop(0.3, 'rgba(255,255,255,.7)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    for (const [a, b] of [[7, 0.9], [0.9, 7], [3.2, 3.2]]) {
      c.beginPath();
      c.ellipse(7, 7, a, b, 0, 0, Math.PI * 2);
      c.fill();
    }
  });
}
