// Fondo de los menús: un paisaje pixel art en capas que se deslizan a distinta velocidad, con un sol que late, brillos en
// el mar, pájaros y motas en el aire. El dibujo se pinta en vistaArt.ts; aquí solo se coloca y se mueve.
import Phaser from 'phaser';
import { BAND, COVER_H, COVER_W, DCX, DCY, DW, U } from '../layout';
import { mulberry32 } from '../../level/floorGen';
import { lowFx } from '../theme';
import { WIDE_RESIZED } from '../wideScreen';
import { boardTexture } from './pixTexture';
import { sunPixels, sunSide, VISTA_H, VISTA_W, VISTAS, vistaPixels, vistaRows, type VistaLayer, type VistaLook } from './vistaArt';

/** Unidades de diseño por píxel del dibujo. */
const PX = 2;
/** Altura por la que caminan los Pokémon del menú: el centro del camino. */
export const WALK_Y = 584;
/** Capas de atrás a delante: velocidad (unidades por segundo) y profundidad. */
const STRIPS: readonly (readonly [VistaLayer, number, number])[] = [['sky', 0, -10], ['clouds', 11, -9], ['far', 6, -8], ['mid', 16, -7], ['near', 32, -6]];
/** Ancho de una copia de la capa; con tres se cubre hasta la pantalla más ancha. */
const SPAN = VISTA_W * PX;
/** Cada cuánto se redibuja lo que flota (ms). */
const TICK = 70;

/** Alas arriba y alas abiertas. */
const BIRD = [[[0, 0], [1, 1], [2, 2], [3, 1], [4, 0]], [[0, 1], [1, 1], [2, 2], [3, 1], [4, 1]]] as const;

export interface Landscape {
  art: VistaLook;
  /** Llamar en update(): mueve las capas. `dt` en milisegundos. */
  update(dt: number): void;
}

/**
 * Monta el paisaje a pantalla completa por debajo de todo (profundidades de -10 a -5). `rooted`: el suelo no se mueve,
 * solo las nubes (el menú principal tiene un pueblo encima).
 */
export function addLandscape(scene: Phaser.Scene, art: VistaLook, rooted = false): Landscape {
  const strips = STRIPS.map(([layer, pace, depth]) => {
    const speed = rooted && layer !== 'clouds' ? 0 : pace;
    const [row, h] = vistaRows(art, layer);
    const key = boardTexture(scene, `vista-${art.id}-${layer}`, () => ({ w: VISTA_W, h, px: vistaPixels(art, layer) }));
    return { speed, at: 0, imgs: [0, 1, 2].map(() => scene.add.image(0, row * PX, key).setOrigin(0).setScale(PX).setDepth(depth)) };
  });
  const suns = [0, 1, 2].map((beat) => boardTexture(scene, `vista-${art.id}-sol${beat}`, () => ({ w: sunSide(art), h: sunSide(art), px: sunPixels(art, beat) })));
  const sun = scene.add.image(0, art.sun.y * PX, suns[0]).setScale(PX).setDepth(-9.5);
  // Las capas van a píxeles enteros de pantalla: si no, los cuadraditos bailan al moverse
  const place = () => {
    for (const s of strips) s.imgs.forEach((im, i) => im.setX(-BAND + Math.round((i * SPAN - s.at) * U) / U));
    sun.setX(DW + BAND - art.sun.right * PX);
  };

  const rng = mulberry32(7);
  const birds = scene.add.graphics().setDepth(-7.5);
  const shine = art.mid.kind === 'sea' ? scene.add.graphics().setDepth(-6.5) : null;
  const air = scene.add.graphics().setDepth(-5);
  const snowing = art.near.kind === 'snow';
  const glow = art.stars !== undefined || art.id === 'bosque';
  // Copos por toda la pantalla; luciérnagas o semillas, cerca del suelo
  const motes = Array.from({ length: snowing ? 46 : 16 }, () => ({ x: rng(), y: snowing ? rng() * VISTA_H : 186 + rng() * 92, v: 0.5 + rng() * 0.5, ph: rng() * 9 }));
  const flock = [[0, 0], [15, 6], [27, -3], [38, 9]];
  let time = 0;
  let acc = 0;
  const dot = (g: Phaser.GameObjects.Graphics, x: number, y: number, w = 1, h = 1) => g.fillRect(-BAND + Math.floor(x) * PX, Math.floor(y) * PX, w * PX, h * PX);
  const drawAir = () => {
    const wide = COVER_W / PX;
    air.clear();
    for (const m of motes) {
      const sway = Math.sin(time / 1100 + m.ph);
      // Van con el suelo, cada una a su paso, y vuelven a entrar por el otro lado
      const x = ((((m.x * wide - (time / 1000) * (snowing ? 9 : 13) * m.v + sway * 5) % wide) + wide) % wide);
      if (snowing) air.fillStyle(0xffffff, 0.6 + 0.4 * m.v).fillRect(-BAND + Math.floor(x) * PX, Math.floor((m.y + (time / 1000) * 20 * m.v) % VISTA_H) * PX, PX * (m.v > 0.8 ? 2 : 1), PX * (m.v > 0.8 ? 2 : 1));
      else {
        const y = m.y + Math.sin(time / 900 + m.ph * 2) * 6;
        if (glow) {
          // Luciérnaga: un punto con su halo, que se enciende y se apaga
          const on = Math.sin(time / 620 + m.ph * 3);
          if (on < -0.1) continue;
          air.fillStyle(art.mote, on > 0.5 ? 0.3 : 0.14);
          dot(air, x - 1, y, 3, 1);
          dot(air, x, y - 1, 1, 3);
          air.fillStyle(on > 0.5 ? 0xffffff : art.mote, 0.95);
          dot(air, x, y);
        } else {
          air.fillStyle(art.mote, 0.9);
          dot(air, x, y);
          dot(air, x - 1, y - 1);
          dot(air, x + 1, y - 1);
        }
      }
    }
    // Una bandada cruza el cielo cada medio minuto
    birds.clear().fillStyle(art.stars ? 0x3a1e4c : 0x2c4a86, 1);
    const lead = wide + 60 - ((time / 1000 + 12) % 32) * 26;
    flock.forEach(([dx, dy], i) => {
      const y = 84 + dy + Math.sin(time / 1300 + i) * 3;
      for (const [px, py] of BIRD[Math.floor(time / 210 + i * 0.7) % 4 < 2 ? 0 : 1]) dot(birds, lead + dx + px, y + py);
    });
    if (shine) {
      // El sol en el agua: rayitas que tiemblan, más anchas cuanto más cerca
      const flick = mulberry32(Math.floor(time / 210));
      const cx = wide - art.sun.right;
      shine.clear();
      for (let y = 201; y < 252; y += 1 + Math.floor((y - 200) / 16)) {
        const half = 5 + (y - 200) * 0.42;
        shine.fillStyle(y < 212 ? art.sun.color : art.sun.glow, 0.92 - (y - 200) / 90);
        for (let k = 0; k < 3; k++) dot(shine, cx + (flick() - 0.5) * half * 2 - half * 0.3, y, Math.round(2 + flick() * half * 0.7));
      }
    }
    sun.setTexture(suns[[0, 1, 2, 1][Math.floor(time / 460) % 4]]);
  };
  place();
  drawAir();
  // Al ensanchar la ventana, el paisaje se recoloca (también si está quieto)
  scene.game.events.on(WIDE_RESIZED, place);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => scene.game.events.off(WIDE_RESIZED, place));
  return {
    art,
    update(dt) {
      for (const s of strips) s.at = (s.at + (s.speed * dt) / 1000) % SPAN;
      place();
      time += dt;
      acc += dt;
      if (acc < TICK) return;
      acc %= TICK;
      drawAir();
    },
  };
}

/** Paisaje siguiente cada vez que se pide (va rotando entre visitas al menú); el primero, al azar. */
export function nextLandscape(scene: Phaser.Scene): VistaLook {
  const i = ((scene.registry.get('landscapeIdx') as number | undefined) ?? Math.floor(Math.random() * VISTAS.length)) % VISTAS.length;
  scene.registry.set('landscapeIdx', i + 1);
  // El resto de pantallas usan el mismo paisaje que el menú (addMenuBackdrop)
  scene.registry.set('landscapeArt', VISTAS[i]);
  return VISTAS[i];
}

/** El paisaje puesto. En el título aún no hay: se sortea, y el menú se abre con ese mismo. */
function currentLandscape(scene: Phaser.Scene): VistaLook {
  const now = scene.registry.get('landscapeArt') as VistaLook | undefined;
  if (now) return now;
  const art = nextLandscape(scene);
  scene.registry.set('landscapeIdx', VISTAS.indexOf(art));
  return art;
}

/**
 * Fondo para el resto de pantallas de menú: el mismo paisaje animado, oscurecido para que se lean bien
 * los cuadros y los textos blancos. Llamar en create(); se anima sola. `foot`: dónde empieza la franja de abajo.
 */
export function addMenuBackdrop(scene: Phaser.Scene, dim = 0.55, foot = 582): Landscape {
  const land = addLandscape(scene, currentLandscape(scene));
  scene.add.rectangle(DCX, DCY, 2400, COVER_H + 4, 0x101828, dim).setDepth(-4);
  // Franja de la ayuda, más oscura desde `foot` y con el borde tramado: el texto se lee también sobre nieve o arena
  const band = scene.add.graphics().setDepth(-3.9).fillStyle(0x0b1222, 0.44).fillRect(DCX - 1200, foot, 2400, COVER_H + 4 - foot);
  for (let i = 0; i < 300; i++) band.fillRect(DCX - 1200 + i * 8, foot - 4, 4, 4).fillRect(DCX - 1196 + i * 8, foot - 8, i % 2 ? 4 : 0, 4);
  // Con efectos bajos (N21) el paisaje se queda quieto
  if (lowFx()) return land;
  const tick = (_t: number, delta: number) => land.update(delta);
  scene.events.on(Phaser.Scenes.Events.UPDATE, tick);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => scene.events.off(Phaser.Scenes.Events.UPDATE, tick));
  return land;
}
