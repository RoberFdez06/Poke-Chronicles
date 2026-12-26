// Elegir ruta (supervisor): mapa con el camino que se bifurca desde tu posición hacia cada carta (con pasos que
// avanzan), ventana con el paisaje del bioma en cada carta e icono del premio que flota. Solo dibujo: las rutas salen de level/routes.ts.
import type Phaser from 'phaser';
import { pixOval } from '../theme';
import { OUT, live, stamp, twinkle } from './menuArt';
import { addHabitat } from './habitat';

/** Camino del mapa: de (sx, sy) a la parte de arriba de cada carta, con codo, puntos y pasos que avanzan. */
export function addRouteMap(scene: Phaser.Scene, sx: number, sy: number, ends: { x: number; y: number; hard: boolean }[]) {
  const g = scene.add.graphics();
  const paths = ends.map((e) => {
    const my = Math.round((sy + e.y) / 2);
    return [[sx, sy], [sx, my], [e.x, my], [e.x, e.y]] as const;
  });
  return live(scene, g, (t) => {
    paths.forEach((p, i) => {
      const hard = ends[i].hard;
      for (let s = 0; s < 3; s++) {
        const [x1, y1] = p[s];
        const [x2, y2] = p[s + 1];
        const len = Math.abs(x2 - x1) + Math.abs(y2 - y1);
        for (let d = 0; d <= len; d += 10) {
          const f = len ? d / len : 0;
          const x = Math.round((x1 + (x2 - x1) * f) / 2) * 2;
          const y = Math.round((y1 + (y2 - y1) * f) / 2) * 2;
          g.fillStyle(OUT, 1).fillRect(x - 4, y - 4, 8, 8);
          g.fillStyle(hard ? 0xf0a090 : 0xd8f0b0, 1).fillRect(x - 2, y - 2, 4, 4);
        }
      }
      // Paso que recorre el camino
      const total = p.slice(1).reduce((s, q, k) => s + Math.abs(q[0] - p[k][0]) + Math.abs(q[1] - p[k][1]), 0);
      let d = ((t / 1400 + i * 0.27) % 1) * total;
      for (let s = 0; s < 3; s++) {
        const [x1, y1] = p[s];
        const [x2, y2] = p[s + 1];
        const l = Math.abs(x2 - x1) + Math.abs(y2 - y1);
        if (d <= l) {
          const f = l ? d / l : 0;
          const x = Math.round((x1 + (x2 - x1) * f) / 2) * 2;
          const y = Math.round((y1 + (y2 - y1) * f) / 2) * 2;
          g.fillStyle(0xffffff, 1).fillRect(x - 3, y - 3, 6, 6);
          break;
        }
        d -= l;
      }
    });
    // Marcador «estás aquí»: chincheta roja que bota
    const bob = Math.round(Math.sin(t / 220) * 1.5) * 2;
    pixOval(g.fillStyle(0x000000, 0.35), sx, sy + 4, 20, 8);
    stamp(g, sx - 10, sy - 22 + bob, ['.kkk.', 'kRRWk', 'kRRRk', 'kRRRk', '.kRk.', '..k..'], { k: OUT, R: 0xe04848, W: 0xffffff }, 4);
  }, 70);
}

/** Qué paisaje (habitatArt.ts) representa a cada bioma. */
const BIOME_VIEW: Record<string, string> = { bosque: 'grass', cueva: 'rock', mar: 'water', volcan: 'fire', torre: 'ghost', ciudad: 'dark', nieve: 'ice', pantano: 'poison', cumbre: 'dragon' };

/** Ventana con el paisaje del bioma: (x, y) = esquina. */
export function addBiomeView(scene: Phaser.Scene, x: number, y: number, w: number, h: number, biome: string) {
  return addHabitat(scene, x + w / 2, y + h / 2, w, h, BIOME_VIEW[biome] ?? 'normal', { shadow: 0 });
}

const REWARD_ICON: Record<string, { rows: string[]; pal: Record<string, number> }> = {
  shop: { rows: ['...kk...', '..kGGk..', '..kkkk..', '.kCCCCk.', 'kCCGGCCk', 'kCGCCCCk', 'kCCGGCCk', 'kCCCCGCk', 'kCCGGCCk', '.kkkkkk.'], pal: { G: 0xffd34d, C: 0x6b4f8a } },
  rest: { rows: ['...kk...', '..kWWk..', '.kWkkWk.', 'kWk..kWk', '..kWWk..', 'kkkSSkkk', 'kBBBBBBk', 'kBWBBWBk', '.kSSSSk.', 'kkkkkkkk'], pal: { W: 0x9fd4ef, B: 0x3d8fd6, S: 0xaab8c4 } },
  event: { rows: ['.kkkkkk.', 'kPPPPPPk', 'kPkkkkPk', 'kPPPPkPk', 'kPPPkkPk', 'kPPPkPPk', 'kPPPPPPk', 'kPPPkPPk', 'kPPPPPPk', '.kkkkkk.'], pal: { P: 0xfff3d6 } },
  loot: { rows: ['.kkkkkkkk.', 'kBBBBBBBBk', 'kBbbbbbbBk', 'kkkkGGkkkk', 'kBBkGGkBBk', 'kBBBkkBBBk', 'kBBBBBBBBk', 'kkkkkkkkkk'], pal: { B: 0xc9a27a, b: 0x8f6a46, G: 0xffd34d } },
};

/** Icono del premio que flota, centrado en (cx, cy), con destellos. */
export function addRewardIcon(scene: Phaser.Scene, cx: number, cy: number, reward: string, size = 4) {
  const g = scene.add.graphics();
  const ic = REWARD_ICON[reward] ?? REWARD_ICON.loot;
  const w = ic.rows[0].length * size;
  const h = ic.rows.length * size;
  return live(scene, g, (t) => {
    const bob = Math.round(Math.sin(t / 300) * 1.5) * 2;
    pixOval(g.fillStyle(0x000000, 0.25), cx, cy + h / 2 + 4, w, 8);
    stamp(g, cx - w / 2, cy - h / 2 + bob, ic.rows, { k: OUT, ...ic.pal }, size);
    const k = (t / 1200) % 1;
    twinkle(g, cx + w / 2 + 4, cy - h / 2 + 4 - k * 6, 0xffe066, Math.sin(k * Math.PI), 2);
  }, 90);
}
