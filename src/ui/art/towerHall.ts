// El gran salón de descanso de la Torre (una sala de 2 × 2 casillas): suelo de losas con cenefa, alfombras que llevan a cada
// rincón desde la plaza de la columna de luz, el estrado del altar bajo las vidrieras, el puesto de la tienda y el rincón
// del Centro. La forja y el santuario son los decorados de siempre (stage.ts). Solo dibujo; los sitios, en towerExtras.
import Phaser from 'phaser';
import { TOWER_HALL } from '../../level/towerExtras';
import { banner, brazier, column, dark, INK, lite, mix, person, type Pix, pot, rug, sack, slabs } from './pix';
import { pixTexture } from './pixTexture';
import { Q, stageAnim } from './stage';

type Obj = Phaser.GameObjects.GameObject;
const STONE = '#b7a58c';
const NAVY = '#2c3563';
const GOLD = '#e8b84a';
const RUG = '#8f2f4a';
/** Alto de la pared del fondo, en píxeles del dibujo. */
const WALL = 42;

/** Sitio del salón (unidades del mundo, desde su centro) → píxeles del dibujo. */
const at = (p: { x: number; y: number }) => [p.x / Q, p.y / Q] as const;

function floor(p: Pix, w: number, h: number) {
  const [x0, y0] = [-w / 2, -h / 2];
  // Losas grandes al tresbolillo con un rombo de color en cada cruce
  const [cw, ch] = [40, 28];
  for (let j = 0, y = y0; y < h / 2; y += ch, j++) for (let i = 0, x = x0 - (j % 2 ? cw / 2 : 0); x < w / 2; x += cw, i++) {
    const t = p.rnd();
    const c = t < 0.22 ? lite(STONE, 0.1) : t < 0.46 ? dark(STONE, 0.06) : STONE;
    p.r(x, y, cw, ch, c).r(x + 1, y + 1, cw - 2, 1, lite(c, 0.22)).r(x + 1, y + 1, 1, ch - 2, lite(c, 0.12)).r(x, y + ch - 1, cw, 1, dark(STONE, 0.34)).r(x + cw - 1, y, 1, ch, dark(STONE, 0.3)).r(x + 1, y + ch - 2, cw - 2, 1, dark(c, 0.12));
    if (t > 0.9) p.line(x + 9, y + 6, x + 15, y + 13, dark(STONE, 0.22)).line(x + 15, y + 13, x + 13, y + 19, dark(STONE, 0.22));
    if (j % 2 === 0) p.r(x - 2, y - 1, 5, 3, dark(NAVY, 0.1)).r(x - 1, y - 2, 3, 5, dark(NAVY, 0.1)).r(x - 1, y - 1, 3, 3, '#5a78c0').r(x, y - 1, 1, 1, '#c8dcff');
  }
  p.specks(x0, y0, w, h, 900, [dark(STONE, 0.2), lite(STONE, 0.3)], 0.45);
  // Cenefa azul con greca dorada, pegada a las paredes
  const band = 15;
  const strip = (x: number, y: number, bw: number, bh: number) => p.r(x, y, bw, bh, NAVY);
  strip(x0, y0 + WALL, w, band);
  strip(x0, h / 2 - band, w, band);
  strip(x0, y0 + WALL, band, h);
  strip(w / 2 - band, y0 + WALL, band, h);
  const key = (x: number, y: number) => p.r(x, y, 8, 1, GOLD).r(x, y, 1, 6, GOLD).r(x, y + 5, 6, 1, GOLD).r(x + 5, y + 2, 1, 4, GOLD).r(x + 2, y + 2, 4, 1, GOLD);
  for (let x = x0 + 4; x < w / 2 - 8; x += 11) (key(x, y0 + WALL + 5), key(x, h / 2 - band + 4));
  for (let y = y0 + WALL + 20; y < h / 2 - band - 6; y += 11) (key(x0 + 4, y), key(w / 2 - band + 4, y));
  for (const [x, y, bw, bh] of [[x0 + band, y0 + WALL + band, w - band * 2, 1], [x0 + band, h / 2 - band - 1, w - band * 2, 1], [x0 + band, y0 + WALL + band, 1, h - WALL - band * 2], [w / 2 - band - 1, y0 + WALL + band, 1, h - WALL - band * 2]]) p.r(x, y, bw, bh, GOLD);
}

/** Pared del fondo: sillares, medias columnas y vidrieras con el cielo de noche. */
function backWall(p: Pix, w: number, h: number) {
  const [x0, y0] = [-w / 2, -h / 2];
  const c = '#5b6088';
  p.r(x0, y0, w, WALL, c);
  for (let j = 0; j < 5; j++) for (let x = x0 - (j % 2 ? 9 : 0); x < w / 2; x += 18) {
    const t = p.rnd();
    const s = t < 0.3 ? lite(c, 0.08) : t < 0.6 ? dark(c, 0.1) : c;
    p.r(x, y0 + j * 7, 17, 6, s).r(x, y0 + j * 7, 17, 1, lite(s, 0.16)).r(x + 17, y0 + j * 7, 1, 7, dark(c, 0.35)).r(x, y0 + j * 7 + 6, 18, 1, dark(c, 0.35));
  }
  p.r(x0, y0, w, 3, dark(c, 0.45)).r(x0, y0 + WALL - 8, w, 8, dark(c, 0.2)).r(x0, y0 + WALL - 8, w, 1, lite(c, 0.3)).r(x0, y0 + WALL - 1, w, 1, INK);
  p.r(x0, y0 + WALL, w, 7, '#1a1230', 0.3);
  // Vidrieras: las del altar, más anchas
  const glass = (x: number, gw: number, tint: string[]) => {
    p.r(x - gw / 2 - 2, y0 + 5, gw + 4, 28, INK).r(x - gw / 2 - 1, y0 + 6, gw + 2, 26, '#8a90b8');
    for (let i = 0; i < gw; i++) for (let j = 0; j < 24; j++) {
      const arch = Math.abs(i - gw / 2 + 0.5) / (gw / 2);
      if (j < arch * arch * 8) continue;
      const pane = tint[(Math.floor(i / 5) + Math.floor(j / 6) * 2) % tint.length];
      p.r(x - gw / 2 + i, y0 + 7 + j, 1, 1, i % 5 === 4 || j % 6 === 5 ? '#2a2f52' : (i % 5 === 0 && j % 6 === 0) ? lite(pane, 0.6) : pane);
    }
  };
  const night = ['#2f4a9a', '#3c62b8', '#28387c', '#4a7ad0'];
  const royal = ['#7a48c0', '#e8b84a', '#4a7ad0', '#c04a7a', '#9a6ae0'];
  for (const x of [-26, 26]) glass(x, 30, royal);
  for (const x of [-360, -300, -150, -100, 100, 150, 300, 360]) glass(x, 20, night);
  // Luz de color que dejan en el suelo
  for (const [x, gw, tone] of [[-26, 30, '#b07cff'], [26, 30, '#b07cff'], ...[-360, -300, -150, -100, 100, 150, 300, 360].map((q) => [q, 20, '#7ab0ff'])] as [number, number, string][]) for (let j = 0; j < 40; j++) p.r(x - gw / 2 + 4 + j * 0.35, y0 + WALL + 2 + j, gw - 4, 1, tone, 0.1 * (1 - j / 40));
}

function carpets(p: Pix) {
  const [cx, cy] = at(TOWER_HALL.column);
  const [ax, ay] = at(TOWER_HALL.altar);
  const wide = 40;
  const side = Math.abs(at(TOWER_HALL.forge)[0]);
  // Una cruz con brazos hasta cada rincón
  rug(p, ax - wide / 2, ay + 34, wide, cy - ay - 34, RUG);
  rug(p, cx - side - wide / 2, cy - wide / 2, side * 2 + wide, wide, RUG);
  for (const s of [-1, 1]) {
    const top = at(TOWER_HALL.shop)[1] + 62;
    const low = at(TOWER_HALL.forge)[1] - 74;
    rug(p, cx + s * side - wide / 2, top, wide, low - top, RUG);
    // Medallón donde se cruzan
    p.r(cx + s * side - 15, cy - 15, 31, 31, dark(RUG, 0.3)).r(cx + s * side - 13, cy - 13, 27, 27, GOLD).r(cx + s * side - 12, cy - 12, 25, 25, RUG);
    star(p, cx + s * side, cy, 11, GOLD, '#fff0b0');
  }
  plaza(p, cx, cy);
}

/** Estrella de ocho puntas, cada una con una cara clara y otra oscura. */
function star(p: Pix, x: number, y: number, r: number, c: string, light: string) {
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const len = i % 2 ? r * 0.62 : r;
    for (let d = 0; d <= len; d += 0.5) {
      const half = (1 - d / len) * r * 0.2;
      for (let q = -half; q <= half; q += 0.5) p.r(x + Math.cos(a) * d - Math.sin(a) * q, y + (Math.sin(a) * d + Math.cos(a) * q) * 0.86, 1, 1, q < 0 ? light : c);
    }
  }
}

function plaza(p: Pix, x: number, y: number) {
  const [rx, ry] = [78, 58];
  p.oval(x + 1, y + 4, rx + 2, ry + 2, '#1a1230', 0.3).oval(x, y, rx + 2, ry + 2, INK).oval(x, y, rx, ry, GOLD).oval(x, y, rx - 2, ry - 2, NAVY);
  // Runas en el aro azul
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const [ux, uy] = [x + Math.cos(a) * (rx - 9), y + Math.sin(a) * (ry - 7.5)];
    if (i % 3 === 0) p.r(ux - 2, uy, 5, 1, GOLD).r(ux, uy - 2, 1, 5, GOLD).r(ux - 1, uy - 1, 3, 3, '#fff0b0');
    else p.r(ux - 1, uy - 2, 1, 4, '#7a94d8').r(ux + (i % 2 ? 1 : -2), uy - 1, 2, 1, '#7a94d8');
  }
  p.oval(x, y, rx - 17, ry - 14, GOLD).oval(x, y, rx - 19, ry - 16, '#d8c8aa');
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    p.line(x + Math.cos(a) * 20, y + Math.sin(a) * 15, x + Math.cos(a) * (rx - 21), y + Math.sin(a) * (ry - 18), '#b49e7c');
  }
  p.ring(x, y, 40, 29, 1, '#b49e7c');
  star(p, x, y, 52, '#3a4a8a', '#7a94d8');
  p.oval(x, y, 15, 11, GOLD).oval(x, y, 13, 9, '#d8c8aa');
}

/** Estrado del altar: tres peldaños de piedra violeta con runas. `half`: medio ancho del último. */
function dais(p: Pix, half: number) {
  const c = '#8d86b4';
  [[half + 18, 40], [half + 10, 33], [half + 2, 26]].forEach(([hw, low], k) => {
    const t = lite(c, k * 0.09);
    p.r(-hw + 2, low + 3, hw * 2, 3, '#1a1230', 0.28);
    p.r(-hw - 1, -27 + k * 5, hw * 2 + 2, low + 28 - k * 5, INK).r(-hw, -26 + k * 5, hw * 2, low + 26 - k * 5, t);
    p.r(-hw, -26 + k * 5, hw * 2, 1, lite(t, 0.4)).r(-hw, low - 6, hw * 2, 1, lite(t, 0.35)).r(-hw, low - 5, hw * 2, 5, dark(t, 0.34));
    for (let x = -hw + 12; x < hw - 4; x += 24) p.r(x, low - 5, 1, 5, dark(t, 0.55));
  });
  // Losas de arriba con una cenefa que brilla
  for (let x = -half + 4; x < half - 10; x += 20) p.r(x, -12, 18, 26, lite(c, 0.24)).r(x, -12, 18, 1, lite(c, 0.5)).r(x, 13, 18, 1, dark(c, 0.2));
  for (let x = -half + 10; x < half - 4; x += 12) p.r(x, 17, 5, 1, '#d8b8ff').r(x + 2, 15, 1, 5, '#d8b8ff');
}

const daisSize = (step: number) => [step + 96, 84, 36] as const;

/** Puesto de la tienda: estantería con género, tres mesas con mantel, toldo de rayas y la tendera. `gap`: de mesa a mesa. */
function stall(p: Pix, gap: number) {
  const half = gap + 34;
  // Tarima
  p.r(-half - 8 + 2, 34, half * 2 + 16, 3, '#1a1230', 0.28).r(-half - 9, -62, half * 2 + 18, 96, INK);
  for (let y = -61, k = 0; y < 33; y += 8, k++) {
    const c = ['#a8713c', '#9a6534', '#b47c46'][k % 3];
    p.r(-half - 8, y, half * 2 + 16, 8, c).r(-half - 8, y, half * 2 + 16, 1, lite(c, 0.2)).r(-half - 8, y + 7, half * 2 + 16, 1, '#6b4222');
    for (let x = -half + ((k * 37) % 50); x < half; x += 50) p.r(x, y, 1, 8, '#6b4222');
  }
  // Estantería del fondo
  p.prop(() => {
    p.box(-half, -78, half * 2, 34, '#7a4a2c').r(-half + 3, -75, half * 2 - 6, 28, '#3a2018');
    for (const y of [-62, -48]) p.box(-half + 2, y, half * 2 - 4, 3, '#b5804a');
    const goods = ['#e8505b', '#58a8ff', '#ffb03a', '#a86ae0', '#7ad05a', '#ff8fb8', '#58c8d8'];
    for (let i = 0, x = -half + 9; x < half - 6; x += 11, i++) {
      if (i % 3 === 2) p.box(x - 4, -72, 8, 10, goods[i % 7]).r(x - 1, -72, 2, 10, lite(goods[i % 7], 0.5));
      else p.ball(x, -66, 4, goods[i % 7]).r(x - 1, -73, 2, 4, '#fff0d2');
      if (i % 2) p.box(x - 4, -56, 9, 8, goods[(i + 3) % 7]);
      else p.ball(x, -53, 4, goods[(i + 3) % 7]);
    }
  }, [0, -44, half]);
  person(p, 0, -26, { hair: '#d8783a', coat: '#3a5aa8', accent: GOLD, apron: '#fff0d2', hat: 'ala' });
  // Mesas con mantel, una por artículo
  for (const x of [-gap, 0, gap]) p.prop(() => {
    const c = '#2f7a5c';
    p.oval(x, 15, 21, 8, dark(c, 0.3)).r(x - 21, 8, 43, 7, dark(c, 0.3));
    for (let k = -3; k <= 3; k++) p.r(x + k * 6, 13 + (3 - Math.abs(k)), 2, 7, c);
    p.oval(x, 7, 21, 8, GOLD).oval(x, 6, 20, 7, c).oval(x, 6, 13, 4, lite(c, 0.25)).ring(x, 6, 16, 5, 1, '#ffe9a8');
  }, [x, 22, 23]);
  sack(p, half - 3, -20, '#e0c48a', true);
}

/** Toldo del puesto: va por encima de todo. */
function awning(p: Pix, half: number) {
  p.prop(() => {
    for (const x of [-half - 6, half + 3]) p.box(x, -8, 4, 88, '#8a5630');
    const w = half * 2 + 20;
    for (let i = 0; i < w; i++) {
      const c = Math.floor(i / 11) % 2 ? '#fdf3dc' : '#d8434f';
      const drop = Math.round(Math.sin(((i % 11) / 11) * Math.PI) * 4);
      p.r(-w / 2 + i, -26, 1, 14, c).r(-w / 2 + i, -26, 1, 2, lite(c, 0.4)).r(-w / 2 + i, -12, 1, 4 + drop, dark(c, 0.16)).r(-w / 2 + i, -9 + drop, 1, 1, dark(c, 0.4));
    }
    p.box(-w / 2, -29, w, 4, '#a8713c');
  });
}

/** Rincón del Centro: baldosas rosas con ribete, sofás y plantas. El mostrador lo pone centerArt. */
function clinic(p: Pix) {
  const [hw, hh] = [130, 62];
  p.r(-hw + 2, hh + 3, hw * 2, 3, '#1a1230', 0.25).r(-hw - 1, -hh - 1, hw * 2 + 2, hh * 2 + 3, INK).r(-hw, -hh, hw * 2, hh * 2 + 1, '#d8607f').r(-hw + 2, -hh + 2, hw * 2 - 4, hh * 2 - 3, '#ffffff');
  for (let y = -hh + 4, j = 0; y < hh - 4; y += 13, j++) for (let x = -hw + 4, i = 0; x < hw - 4; x += 14, i++) {
    const c = (i + j) % 2 ? '#fdf3f5' : '#f3d3dc';
    p.r(x, y, Math.min(14, hw - 4 - x), Math.min(13, hh - 4 - y), c).r(x, y, 13, 1, '#ffffff').r(x, y + 12, 13, 1, dark(c, 0.1));
  }
  rug(p, -74, 10, 148, 40, '#e0507a', '#ffffff');
}
function clinicProps(p: Pix) {
  for (const x of [-122, 63]) p.prop(() => {
    p.box(x, -46, 60, 14, '#5a8ae0').box(x, -34, 60, 12, '#7aa8f4').box(x - 4, -40, 7, 20, '#4a74c8').box(x + 57, -40, 7, 20, '#4a74c8').r(x + 30, -34, 1, 11, '#4a74c8').box(x + 8, -42, 13, 10, '#ffd34d');
  }, [x + 30, -19, 34]);
  pot(p, -121, 54, '#3f9d4a', '#ff8fb8');
  pot(p, 121, 54, '#3f9d4a', '#ff8fb8');
}

interface Rect { x0: number; y0: number; x1: number; y1: number; cx: number; cy: number }

/** Monta el salón en el rectángulo de la sala grande. */
export function buildTowerHall(scene: Phaser.Scene, g: Rect): Obj[] {
  const [w, h] = [Math.round((g.x1 - g.x0) / Q), Math.round((g.y1 - g.y0) / Q)];
  const out: Obj[] = [];
  const put = (key: string, spot: { x: number; y: number }, size: readonly [number, number, number], depth: number, draw: (p: Pix) => void, flip = false) => {
    const [pw, ph, oy] = size;
    const im = scene.add.image(g.cx + spot.x, g.cy + spot.y, pixTexture(scene, `salon-${key}`, pw, ph, pw / 2, oy, draw)).setOrigin(0.5, oy / ph).setScale(Q).setDepth(depth).setFlipX(flip);
    out.push(im);
    return im;
  };
  const H = TOWER_HALL;
  put('suelo', { x: 0, y: 0 }, [w, h, h / 2], 0.345, (p) => {
    floor(p, w, h);
    backWall(p, w, h);
    carpets(p);
  });
  put('centro-suelo', H.center, [272, 140, 66], 0.38, clinic);
  put('centro', H.center, [272, 140, 66], 1, clinicProps);
  put('altar', H.altar, daisSize(H.altar.step), 0.38, (p) => dais(p, H.altar.step / Q + 24));
  const gap = H.shop.step / Q;
  put('tienda', H.shop, [gap * 2 + 100, 130, 88], 1, (p) => stall(p, gap));
  put('toldo', { x: H.shop.x, y: H.shop.y - 126 }, [gap * 2 + 100, 130, 34], 5.6, (p) => awning(p, gap + 34));
  // Columnas y braseros que acompañan las alfombras, banderolas y plantas
  const fires: { k: 'fire'; x: number; y: number; s: number }[] = [];
  const [cx, cy] = at(H.column);
  for (const [x, y] of [[-100, -52], [100, -52], [-100, 62], [100, 62]]) {
    put('columna', { x: (cx + x) * Q, y: (cy + y) * Q }, [26, 72, 66], y < 0 ? 1.9 : 1.95, (p) => {
      column(p, 0, 0, 34, '#a39cc4');
      p.prop(() => p.box(-6, -48, 13, 5, '#5a5f78').r(-5, -49, 11, 1, '#e8702a'));
    });
    fires.push({ k: 'fire', x: cx + x, y: cy + y - 48, s: 1 });
  }
  const [ax, ay] = at(H.altar);
  for (const s of [-1, 1]) {
    put('brasero', { x: (ax + s * 92) * Q, y: (ay + 26) * Q }, [18, 24, 20], 1.9, (p) => brazier(p, 0, 0, '#c9942c'));
    fires.push({ k: 'fire', x: ax + s * 92, y: ay + 9, s: 1 });
    put('bandera', { x: (ax + s * 66) * Q, y: (ay - 26) * Q }, [26, 50, 46], 0.9, (p) => banner(p, 0, 0, '#6a3fa8', GOLD));
  }
  for (const [x, y] of [[-412, -60], [412, -60], [-412, 40], [412, 40], [-60, 236], [60, 236]]) put('planta', { x: x * Q, y: y * Q }, [30, 40, 34], 1.9, (p) => pot(p, 0, 0, mix('#3f9d4a', '#2f7a8a', 0.2), '#ffd34d'));
  out.push(stageAnim(scene, g.cx, g.cy, [...fires, { k: 'spark', x: ax - 40, y: ay - 30, w: 80, h: 40, c: 0xd8b8ff, n: 5 }, { k: 'spark', x: cx - 60, y: cy - 40, w: 120, h: 80, c: 0xfff0a0, n: 6 }], 2.4));
  return out;
}

/** El estrado solo (para el tutorial de la Torre). */
export function buildAltarDais(scene: Phaser.Scene, x: number, y: number, step: number): Phaser.GameObjects.Image {
  const [w, h, oy] = daisSize(step);
  return scene.add.image(x, y, pixTexture(scene, `estrado-${step}`, w, h, w / 2, oy, (p) => dais(p, step / Q + 24))).setOrigin(0.5, oy / h).setScale(Q).setDepth(0.38);
}
