// Efectos por tipo: partículas para el rastro de los disparos, el impacto y los estados, y los proyectiles.
// Cada forma es un símbolo suave (glyphs.ts) en blanco que se tiñe con los colores del tipo.
//
// Uso (en GameScene):
//   bakeTypeFx(this);                                  // una vez en create()
//   typeTrail(this, shot.x, shot.y, 'fire');           // cada ~60 ms mientras vuela un poder
//   typeImpact(this, enemy.x, enemy.y, 'fire', 1.5);   // al golpear (escala opcional)
//   statusPuff(this, enemy.x, enemy.y, 'burn');        // cada ~300 ms mientras dura un estado
import Phaser from 'phaser';
import { lowFx } from '../theme';
import { type GlyphId, paintGlyph } from './glyphs';
import { bakeHdFx, HD, hdTexture, lightOf, mixColor, puff, rgba, sparks } from './hdFx';

export type FxShape = 'flame' | 'drop' | 'bolt' | 'leaf' | 'flake' | 'bubble' | 'rock' | 'star' | 'wisp' | 'ring' | 'shard' | 'gust' | 'dot';

/** Símbolo de cada forma (glyphs.ts), con el giro que la deja como la espera PROJ_OFFSET, y su tamaño. */
const SHAPES: Record<FxShape, { id: GlyphId; rot?: number; k?: number }> = {
  flame: { id: 'llamas' }, drop: { id: 'gotas' }, bolt: { id: 'chispas', rot: 0.55, k: 1.1 }, leaf: { id: 'hojas' },
  flake: { id: 'copos' }, bubble: { id: 'anillo' }, rock: { id: 'terrones' }, star: { id: 'estrellas' }, wisp: { id: 'espectros' },
  ring: { id: 'anillo' }, shard: { id: 'esquirla' }, gust: { id: 'rafaga' }, dot: { id: 'bola', k: 0.8 },
};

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

const fxKey = (s: FxShape) => `fx-${s}`;
const fxFor = (type: string) => TYPE_FX[type] ?? TYPE_FX.normal;
/** Las partículas miden 8 × 8 para el juego (la textura, 64 × 64). */
const PX = 3;

/** Crea (una vez) las texturas de todas las formas: blancas, con luz alrededor, para teñir. */
export function bakeTypeFx(scene: Phaser.Scene) {
  bakeHdFx(scene);
  for (const shape of Object.keys(SHAPES) as FxShape[]) {
    const { id, rot, k = 1 } = SHAPES[shape];
    hdTexture(scene, fxKey(shape), 8, 8, 8, (c) => {
      c.shadowColor = '#fff';
      c.shadowBlur = 8;
      c.fillStyle = '#fff';
      paintGlyph(c, id, 4, 4, 5.8 * k, rot);
    });
  }
}

function particle(scene: Phaser.Scene, x: number, y: number, type: string, scale: number, depth: number) {
  const fx = fxFor(type);
  const img = scene.add
    .image(x, y, fxKey(fx.shape))
    .setTint(Phaser.Utils.Array.GetRandom(fx.colors))
    .setScale(PX * scale)
    .setDepth(depth)
    .setAngle(fx.shape === 'flame' || fx.shape === 'wisp' || fx.shape === 'drop' ? 0 : Phaser.Math.Between(0, 3) * 90);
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
    sparks(scene, x, y, c, Math.min(8, count), 62 * scale, depth + 0.2);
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
//   'tail'  la punta del dibujo queda detrás (llama, gota): bola de fuego, gota que cae hacia delante
//   'head'  la parte redonda va delante (fantasma)
//   'aim'   apunta hacia donde va (rayo, hoja, esquirla, ráfaga)
//   'spin'  gira sobre sí mismo (estrella, roca, copo, burbuja, anillo, punto)
export type ProjMode = 'tail' | 'head' | 'aim' | 'spin';
const PROJ_MODE: Record<FxShape, ProjMode> = {
  flame: 'tail', drop: 'tail', wisp: 'head', bolt: 'aim', leaf: 'aim', shard: 'aim', gust: 'aim',
  star: 'spin', rock: 'spin', flake: 'spin', bubble: 'spin', ring: 'spin', dot: 'spin',
};
/** Giro extra para que las formas en diagonal (rayo, hoja, esquirla) apunten bien. */
const PROJ_OFFSET: Partial<Record<FxShape, number>> = { bolt: Math.PI * 0.75, leaf: Math.PI * 0.75, shard: Math.PI * 0.25, gust: Math.PI / 2 };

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
    const { id, rot, k = 1 } = SHAPES[shape];
    const base = colors[0];
    const light = lightOf(base);
    hdTexture(scene, projKey(type), PT, PT, 5, (c) => {
      const M = PT / 2;
      const halo = c.createRadialGradient(M, M, 1, M, M, M);
      halo.addColorStop(0, rgba(light, 0.95));
      halo.addColorStop(0.5, rgba(base, 0.55));
      halo.addColorStop(1, rgba(base, 0));
      c.fillStyle = halo;
      c.fillRect(0, 0, PT, PT);
      // Borde oscuro suave: se ve igual sobre hierba clara que sobre roca
      c.shadowColor = rgba(mixColor(base, 0x05030f, 0.75));
      c.shadowBlur = 7;
      c.fillStyle = rgba(mixColor(base, 0x05030f, 0.45));
      paintGlyph(c, id, M, M, 17.5 * k, rot);
      c.shadowBlur = 0;
      const g = c.createRadialGradient(M, M + 1, 0.5, M, M, 9);
      g.addColorStop(0, '#fff');
      g.addColorStop(0.35, rgba(light));
      g.addColorStop(1, rgba(base));
      c.fillStyle = g;
      paintGlyph(c, id, M, M, 16 * k, rot);
      const core = c.createRadialGradient(M, M, 0, M, M, 5);
      core.addColorStop(0, 'rgba(255,255,255,.95)');
      core.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = core;
      c.fillRect(0, 0, PT, PT);
    });
    // Estela de cometa: resplandor del color, cuerpo claro y núcleo blanco junto a la cabeza
    hdTexture(scene, projTailKey(type), 36, 12, 5, (c) => {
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
