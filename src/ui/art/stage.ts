// Decorados de las salas de evento: cada uno es un rincón completo (suelo, pieza central, quien lo lleva y sus cosas) en
// vez de una caja y un texto sobre el césped. El dibujo fijo se pinta una sola vez (pix.ts) y encima va un único Graphics
// con lo que se mueve: llamas, chispas, agua y humo. Con pocos efectos se queda quieto.
import Phaser from 'phaser';
import { lowFx, pixOval, strokePixelOval } from '../theme';
import { pixTexture as texture } from './pixTexture';
import { STORY_PIX, STORY_SIGN } from './storyPix';
import { banner, barrel, brazier, column, crate, dark, INK, lite, person, pokeball, Pix, pot, rug, sack, slabs } from './pix';

/** Unidades del mundo por píxel del dibujo. */
export const Q = 2;
const W = 300;
const H = 220;

type Anim =
  | { k: 'fire'; x: number; y: number; c?: [number, number, number]; s?: number }
  | { k: 'spark'; x: number; y: number; w: number; h: number; c: number; n?: number }
  | { k: 'smoke'; x: number; y: number }
  | { k: 'jet'; x: number; y: number }
  | { k: 'water'; x: number; y: number; rx: number; ry: number }
  | { k: 'bulbs'; x: number; y: number; w: number; n: number };

interface Stage {
  /** Suelo (debajo de todo). */
  floor(p: Pix): void;
  /** Piezas de pie. */
  props(p: Pix): void;
  anim: Anim[];
}

const PURPLE: [number, number, number] = [0x6a3fd0, 0xb07cff, 0xf0dcff];

/** Pista de combate con sus líneas y la Poké Ball en el centro. */
function court(p: Pix, c: string, edge: string) {
  const L = '#fff3e0';
  slabs(p, 146, 88, c, { edge, cw: 24, ch: 12 });
  p.r(-132, -74, 265, 2, L).r(-132, 73, 265, 2, L).r(-132, -74, 2, 148, L).r(131, -74, 2, 148, L).r(-132, -1, 265, 2, L);
  p.ring(0, 0, 40, 32, 2, L).oval(0, 0, 11, 9, L).oval(0, 0, 8, 6, c).oval(0, 0, 4, 3, L);
}

/** Coordenadas en píxeles del dibujo desde el centro de la sala (1 = 2 unidades del mundo). */
export const STAGES = {
  // Mercader: carromato con toldo, género por el suelo y una alfombra con los tres artículos
  merchant: {
    floor(p) {
      slabs(p, 128, 72, '#c9ae82', { edge: '#8f7046' });
      rug(p, -112, -14, 224, 46, '#7a2f5c');
    },
    props(p) {
      p.prop(() => {
        // Carromato
        p.box(-52, -62, 104, 30, '#9a5f34');
        for (let x = -50; x < 52; x += 13) p.r(x, -60, 1, 26, '#6b3f22');
        p.r(-46, -60, 92, 16, '#38203a').r(-52, -44, 104, 4, '#c98f52');
        for (const x of [-34, 34]) {
          p.oval(x, -30, 11, 11, '#6b3f22').oval(x, -30, 8, 8, '#a8713c').oval(x, -30, 3, 3, '#ffd34d');
          p.r(x - 8, -30, 17, 1, '#6b3f22').r(x, -38, 1, 17, '#6b3f22');
        }
        // Toldo de rayas con festón
        for (let k = 0; k < 12; k++) {
          const c = k % 2 ? '#fff0d2' : '#1fa89a';
          p.r(-60 + k * 10, -84, 10, 16, c).r(-60 + k * 10, -84, 10, 3, lite(c, 0.4)).r(-60 + k * 10, -70, 10, 4, dark(c, 0.2));
          p.oval(-55 + k * 10, -66, 4.4, 4, c);
        }
        p.r(-60, -86, 120, 3, '#ffd34d');
        // Frascos y cachivaches en el mostrador del carro
        for (const [x, c] of [[-40, '#e8505b'], [-28, '#58b0ff'], [28, '#7ad05a'], [40, '#ffb03a']] as const) p.ball(x, -49, 4, c).r(x - 1, -55, 2, 3, '#fff0d2');
      }, [0, -20, 56]);
      person(p, 0, -30, { hair: '#5a3826', coat: '#2f7f8c', accent: '#ffd34d', hat: 'ala', beard: true });
      crate(p, -92, -46);
      crate(p, -84, -60, 16, 14);
      sack(p, -104, -24);
      barrel(p, 84, -28);
      barrel(p, 98, -20, '#7f8f4a');
      sack(p, 70, -26, '#e0c48a', true);
      for (const x of [-75, 0, 75]) p.prop(() => p.oval(x, 14, 24, 8, '#8a5a2e').oval(x, 11, 24, 8, '#d49a58').oval(x, 10, 20, 6, '#b5447c').oval(x, 9, 15, 4, '#d8649a'), [x, 18, 26]);
      for (const x of [-116, 116]) brazier(p, x, -34);
    },
    anim: [{ k: 'fire', x: -116, y: -51 }, { k: 'fire', x: 116, y: -51 }, { k: 'spark', x: -100, y: -6, w: 200, h: 24, c: 0xffe9a0, n: 5 }],
  },

  // Altar: templo en ruinas con runas, columnas y fuego morado
  altar: {
    floor(p) {
      slabs(p, 112, 78, '#6a6488', { oval: true, edge: '#46406a', cw: 16 });
      p.ring(0, 6, 82, 50, 2, '#a487f0', '#7a5fd0').ring(0, 6, 72, 43, 1, '#a487f0');
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2;
        const x = Math.cos(a) * 77;
        const y = 6 + Math.sin(a) * 46.5;
        p.r(x - 1, y - 2, 2, 5, '#d9c2ff').r(x - 2, y, 5, 1, '#d9c2ff');
      }
    },
    props(p) {
      column(p, -62, -34, 34);
      column(p, 62, -34, 34);
      column(p, -86, 20, 22, '#8f93ad', true);
      column(p, 86, 20, 26, '#8f93ad', true);
      p.prop(() => {
        for (const [w, y, c] of [[48, 14, '#7d7a9c'], [40, 7, '#8c89ac'], [32, 0, '#9d9abc']] as const) p.box(-w, y, w * 2, 8, c);
        p.box(-22, -18, 44, 20, '#8480a4').box(-27, -23, 54, 6, '#b4b1d0');
        p.r(-16, -13, 32, 10, '#4b3f78').r(-14, -12, 28, 1, '#a487f0');
        for (const x of [-10, 0, 10]) p.r(x - 1, -11, 2, 6, '#c9a8ff').r(x - 2, -9, 5, 1, '#c9a8ff');
        p.oval(0, -24, 14, 3, '#5a4a9a').oval(0, -24, 10, 2, '#a487f0');
      }, [0, 23, 54]);
      for (const x of [-40, 40]) brazier(p, x, -4, '#6a5a9a');
    },
    anim: [
      { k: 'fire', x: -40, y: -21, c: PURPLE }, { k: 'fire', x: 40, y: -21, c: PURPLE },
      { k: 'fire', x: -62, y: -77, c: PURPLE }, { k: 'fire', x: 62, y: -77, c: PURPLE },
      { k: 'spark', x: -60, y: -40, w: 120, h: 70, c: 0xd9c2ff, n: 8 },
    ],
  },

  // Cofre misterioso: cripta con velas, cadenas y monedas de cebo
  trapChest: {
    floor(p) {
      slabs(p, 100, 66, '#5d6472', { edge: '#3c4250', cw: 14, ch: 9 });
      p.oval(0, 8, 46, 24, '#2c2440', 0.45).ring(0, 8, 46, 24, 1, '#a45cd8', '#5d6472');
      for (const [x, y] of [[-30, 22], [-24, 26], [26, 24], [34, 18], [-38, 12], [18, 28]]) p.oval(x, y, 2, 1, '#ffd34d').r(x - 1, y - 1, 1, 1, '#fff6d8');
      p.line(-70, -40, -58, -30, '#3c4250').line(-58, -30, -62, -20, '#3c4250').line(60, 38, 72, 28, '#3c4250').line(72, 28, 84, 32, '#3c4250');
    },
    props(p) {
      for (const s of [-1, 1]) for (let k = 0; k < 7; k++) p.prop(() => p.oval(s * (30 + k * 6), 6 + Math.sin(k) * 2 + k, 3, 2, '#9aa3b4').oval(s * (30 + k * 6), 6 + Math.sin(k) * 2 + k, 1, 1, '#5d6472'));
      for (const [x, y, h] of [[-62, -18, 10], [-54, -14, 6], [62, -18, 10], [54, -13, 7], [-70, 34, 7], [70, 36, 8]]) p.prop(() => p.box(x - 2, y - h, 5, h, '#f0e6c8').r(x, y - h - 1, 1, 1, INK), [x, y, 4]);
      p.prop(() => p.ball(-84, 6, 6, '#e4e0d0').r(-87, 5, 2, 3, INK).r(-83, 5, 2, 3, INK).r(-86, 10, 5, 2, '#c8c2ae'), [-84, 13, 7]);
      column(p, -84, -36, 20, '#6f7688', true);
      column(p, 84, -36, 28, '#6f7688');
    },
    anim: [
      { k: 'fire', x: -62, y: -29, s: 0.6 }, { k: 'fire', x: -54, y: -21, s: 0.6 }, { k: 'fire', x: 62, y: -29, s: 0.6 }, { k: 'fire', x: 54, y: -21, s: 0.6 },
      { k: 'fire', x: -70, y: 26, s: 0.6 }, { k: 'fire', x: 70, y: 27, s: 0.6 }, { k: 'spark', x: -34, y: -26, w: 68, h: 40, c: 0xd9a8ff, n: 6 },
    ],
  },

  // Rival: pista de combate con líneas, banderolas y el entrenador mirando
  rival: {
    floor: (p) => court(p, '#c47a52', '#7d4530'),
    props(p) {
      for (const x of [-138, 138]) banner(p, x, -48, '#c8344a', '#c8344a');
      for (const x of [-70, 70]) banner(p, x, -74, '#2f5fb0', '#2f5fb0');
      p.prop(() => p.box(-22, -78, 44, 7, '#7a86a8').box(-18, -83, 36, 6, '#a0acc8'), [0, -70, 24]);
      person(p, 0, -82, { hair: '#3a2430', coat: '#c8344a', accent: '#ffd34d', hat: 'gorra' });
    },
    anim: [],
  },

  // Sala de desafío: pista de acero con banderolas doradas
  challenge: {
    floor: (p) => court(p, '#6f7a98', '#e8b84a'),
    props(p) {
      for (const x of [-138, 138]) banner(p, x, -48, '#e8a02a', '#c8344a');
      for (const [x, y] of [[-138, 74], [138, 74], [-70, -76], [70, -76]]) brazier(p, x, y, '#e8b84a');
    },
    anim: [{ k: 'fire', x: -138, y: 57 }, { k: 'fire', x: 138, y: 57 }, { k: 'fire', x: -70, y: -93 }, { k: 'fire', x: 70, y: -93 }],
  },

  // Fuente: tres pisos de mármol con chorros, flores y un cuenco a cada lado
  fountain: {
    floor(p) {
      slabs(p, 122, 74, '#b9c4d8', { oval: true, edge: '#7f8cab', cw: 16 });
      p.ring(0, 0, 60, 40, 2, '#8fb8e8', '#dbe8fa');
    },
    props(p) {
      p.prop(() => {
        p.oval(0, 12, 48, 24, '#8f9bb8').oval(0, 6, 48, 24, '#dfe6f4').oval(0, 6, 43, 20, '#8f9bb8').oval(0, 8, 42, 18, '#2f7fd8').oval(0, 9, 36, 14, '#4aa3f0').oval(-6, 6, 20, 6, '#86c8ff');
        for (let k = -3; k <= 3; k++) p.r(k * 13 - 1, 26 - Math.abs(k) * 2.4, 3, 6, '#b4bfd8');
        p.box(-6, -16, 12, 22, '#c4cee4').oval(0, -15, 24, 8, '#8f9bb8').oval(0, -18, 24, 8, '#eaf0fa').oval(0, -18, 20, 6, '#3f93e8').oval(-3, -19, 10, 2, '#a8dcff');
        p.box(-3, -36, 7, 16, '#c4cee4').oval(0, -36, 11, 4, '#8f9bb8').oval(0, -38, 11, 4, '#eaf0fa').oval(0, -38, 8, 2, '#4aa3f0');
        p.ball(0, -47, 5, '#ff8fb8').r(-1, -43, 3, 3, '#eaf0fa');
      }, [0, 30, 54]);
      for (const s of [-1, 1]) {
        p.prop(() => {
          p.box(s * 75 - 6, 22, 12, 14, '#c4cee4').oval(s * 75, 21, 15, 6, '#8f9bb8').oval(s * 75, 18, 15, 6, '#eaf0fa');
          p.oval(s * 75, 18, 12, 4, s < 0 ? '#e8b84a' : '#4aa3f0').oval(s * 75 - 2, 17, 6, 1, s < 0 ? '#fff0b0' : '#a8dcff');
        }, [s * 75, 37, 12]);
      }
      for (const [x, y, f] of [[-92, -18, '#ff8fb8'], [92, -18, '#ffd34d'], [-56, -46, '#c99bff'], [56, -46, '#ff8fb8']] as const) pot(p, x, y, '#3f9d4a', f);
    },
    anim: [{ k: 'jet', x: 0, y: -50 }, { k: 'water', x: 0, y: 8, rx: 38, ry: 15 }, { k: 'spark', x: -40, y: -50, w: 80, h: 70, c: 0xffffff, n: 6 }],
  },

  // Sala del tiempo: un gran reloj en el suelo y relojes de arena
  timeTrial: {
    floor(p) {
      slabs(p, 128, 84, '#4f5678', { oval: true, edge: '#30365a', cw: 18 });
      p.ring(0, 0, 100, 64, 4, '#e8b84a', '#c9942c').ring(0, 0, 92, 58, 1, '#fff0b0').oval(0, 0, 70, 44, '#3a4066', 0.6).ring(0, 0, 70, 44, 1, '#8fa0e8');
      for (let k = 0; k < 60; k++) {
        const a = (k / 60) * Math.PI * 2 - Math.PI / 2;
        const big = k % 5 === 0;
        p.line(Math.cos(a) * (big ? 78 : 85), Math.sin(a) * (big ? 49 : 54), Math.cos(a) * 89, Math.sin(a) * 56, big ? '#fff0b0' : '#9aa6d8', big ? 2 : 1);
      }
    },
    props(p) {
      for (const x of [-122, 122]) p.prop(() => {
        p.box(x - 10, -18, 20, 4, '#e8b84a').box(x - 10, -50, 20, 4, '#e8b84a').r(x - 9, -46, 2, 28, '#c9942c').r(x + 7, -46, 2, 28, '#c9942c');
        for (let j = 0; j < 28; j++) {
          const w = Math.max(1, Math.round(Math.abs(j - 13.5) * 0.45));
          p.r(x - w, -46 + j, w * 2 + 1, 1, j > 20 || (j > 7 && j < 13) ? '#ffd98a' : '#cfe6ff');
        }
      }, [x, -14, 12]);
    },
    anim: [{ k: 'spark', x: -100, y: -60, w: 200, h: 120, c: 0xffe9a0, n: 6 }],
  },

  // Huevo: nido grande en un claro con flores
  egg: {
    floor(p) {
      p.oval(3, 6, 96, 58, '#1a1230', 0.2).oval(0, 0, 96, 58, '#5fae4a').oval(0, 0, 90, 53, '#74c258').oval(-4, -4, 70, 38, '#8ad46a');
      for (let k = 0; k < 90; k++) {
        const a = p.rnd() * 6.28;
        const d = 0.35 + p.rnd() * 0.6;
        const x = Math.cos(a) * 88 * d;
        const y = Math.sin(a) * 50 * d;
        p.r(x, y, 1, 3, '#4c9a3c').r(x + 1, y + 1, 1, 2, '#a8e888');
      }
      for (let k = 0; k < 26; k++) {
        const a = (k / 26) * 6.28;
        const x = Math.cos(a) * (76 + (k % 3) * 6);
        const y = Math.sin(a) * (43 + (k % 3) * 4);
        const c = ['#ff8fb8', '#ffffff', '#ffd34d', '#c99bff'][k % 4];
        p.r(x - 2, y, 5, 1, c).r(x, y - 2, 1, 5, c).r(x - 1, y - 1, 3, 3, c).r(x, y, 1, 1, '#e8702a');
      }
    },
    props(p) {
      p.prop(() => {
        p.oval(0, 12, 40, 16, '#8a5a2e').oval(0, 8, 38, 14, '#b98242').oval(0, 6, 30, 9, '#5a3820');
        for (let k = 0; k < 70; k++) {
          const a = p.rnd() * 6.28;
          const x = Math.cos(a) * 34;
          const y = 9 + Math.sin(a) * 12;
          p.line(x - 6, y + (p.rnd() * 6 - 3), x + 6, y + (p.rnd() * 6 - 3), ['#e0b068', '#c8924a', '#8a5a2e'][k % 3]);
        }
      }, [0, 24, 42]);
      p.prop(() => {
        for (let k = -7; k <= 7; k++) p.line(k * 5, 14 + (k % 2) * 2, k * 5 + 5, 21 - Math.abs(k) * 0.9, ['#e0b068', '#c8924a'][Math.abs(k) % 2], 2);
      });
      p.prop(() => p.line(-54, 20, -44, 10, '#ffffff', 2).line(-52, 21, -45, 15, '#9ad0ff', 1));
    },
    anim: [{ k: 'spark', x: -34, y: -36, w: 68, h: 50, c: 0xffffff, n: 7 }],
  },

  // Sala de juegos: alfombra roja, cuerda de terciopelo y bombillas alrededor de la tragaperras
  slots: {
    floor(p) {
      slabs(p, 128, 82, '#4a2c4e', { edge: '#e8b84a', cw: 14, ch: 14 });
      rug(p, -108, -8, 216, 66, '#a8203a');
      for (const x of [-75, 0, 75]) p.oval(x, 35, 26, 11, '#e8b84a').oval(x, 35, 24, 9, '#7d1230').ring(x, 35, 20, 7, 1, '#ffd98a', '#a8203a');
    },
    props(p) {
      p.prop(() => {
        // Máquina: cuerpo, corona, ventana y bandeja
        p.box(-62, -48, 124, 62, '#c8283c').box(-66, 10, 132, 8, '#7d1230').r(-58, -44, 3, 52, '#ff7a7a', 0.7);
        p.oval(0, -48, 50, 16, '#e8b84a').oval(0, -48, 46, 13, '#7d1230').r(-62, -48, 124, 4, '#e8b84a');
        p.box(-56, -38, 112, 40, '#e8b84a').r(-52, -34, 104, 32, INK);
        for (const x of [-36, 0, 36]) p.r(x - 16, -32, 32, 28, '#d8d2c0').r(x - 16, -28, 32, 20, '#fffaf0').r(x - 16, -32, 32, 2, '#a8a290').r(x - 16, -6, 32, 2, '#a8a290');
        p.r(-30, 5, 60, 6, INK).r(-26, 8, 52, 3, '#ffd34d').r(-20, 7, 8, 1, '#fff6d8').r(6, 7, 10, 1, '#fff6d8');
        // Tres sietes en la corona
        for (const x of [-16, 0, 16]) p.r(x - 3, -57, 7, 2, '#ffd34d').line(x + 3, -56, x, -49, '#ffd34d', 2);
        // Palanca
        p.box(63, -20, 6, 14, '#9aa3b4').r(68, -40, 3, 26, '#c8d0e0').ball(69, -43, 5, '#ff4a5a');
      }, [0, 18, 70]);
      for (const x of [-116, 116]) {
        p.prop(() => p.r(x - 1, -14, 3, 24, '#e8b84a').ball(x, -16, 3, '#ffd34d').oval(x, 10, 5, 2, '#c9942c'), [x, 11, 6]);
        p.prop(() => p.r(x - 1, 32, 3, 24, '#e8b84a').ball(x, 30, 3, '#ffd34d').oval(x, 56, 5, 2, '#c9942c'), [x, 57, 6]);
        p.prop(() => { for (let k = 0; k <= 20; k++) p.r(x - 1, -10 + k * 2.1, 3, 3, k % 6 < 2 ? '#e8505b' : '#a8203a'); });
      }
      sack(p, -86, 4, '#cfa56a', true);
      sack(p, 92, 4, '#cfa56a', true);
    },
    anim: [{ k: 'bulbs', x: -58, y: -42, w: 116, n: 14 }, { k: 'bulbs', x: -58, y: 4, w: 116, n: 14 }, { k: 'spark', x: -80, y: -64, w: 160, h: 50, c: 0xffe9a0, n: 6 }],
  },

  // Ladrón: su escondite, con tienda de campaña, hoguera y botín
  thief: {
    floor(p) {
      p.oval(3, 5, 78, 40, '#1a1230', 0.18).oval(0, 0, 78, 40, '#8f6a42').oval(0, -1, 73, 36, '#a87f52').oval(-6, -5, 48, 20, '#b98f60');
      p.specks(-78, -40, 156, 80, 90, ['#8f6a42', '#c9a274', '#6b4c2c'], 0.7);
    },
    props(p) {
      p.prop(() => {
        for (let j = 0; j < 40; j++) p.r(-j * 0.9 - 30, -48 + j, j * 1.8, 1, j % 10 < 5 ? '#4a5a48' : '#5d705a');
        for (let j = 0; j < 26; j++) p.r(-j * 0.42 - 30, -34 + j, j * 0.84, 1, '#1f1a2c');
        p.r(-31, -52, 2, 6, '#7a5230');
      }, [-30, -8, 40]);
      sack(p, 24, -14, '#cfa56a', true);
      sack(p, 40, -8);
      crate(p, 46, -34, 16, 13);
      p.prop(() => p.line(-6, 20, 10, 14, '#7a4a28', 3).line(-6, 14, 10, 20, '#9a6034', 3).oval(2, 14, 4, 2, '#ff8a3a'), [2, 21, 11]);
      for (let k = 0; k < 8; k++) p.r(2 + Math.cos(k * 0.785) * 13 - 1, 18 + Math.sin(k * 0.785) * 6, 4, 3, k % 2 ? '#8c93a8' : '#6f7688');
    },
    anim: [{ k: 'fire', x: 2, y: 11, s: 1.4 }, { k: 'smoke', x: 2, y: 0 }],
  },

  // Laguna: orilla de arena con embarcadero, barca, cubo y juncos
  fishing: {
    floor(p) {
      p.oval(0, -10, 104, 60, '#c9a86a').oval(0, -10, 100, 57, '#e4cc90').oval(0, -11, 92, 51, '#c9b070').oval(0, -11, 90, 49, INK);
      p.oval(0, -10, 89, 48, '#1b5fae').oval(0, -8, 84, 44, '#2b83d4').oval(0, -6, 74, 36, '#3f9fe8').oval(-8, -10, 48, 20, '#5fb8f6');
      p.specks(-100, -66, 200, 112, 60, ['#fff0c0', '#a88a50'], 0.5);
    },
    props(p) {
      // Embarcadero hasta el sitio desde donde se pesca
      p.prop(() => {
        p.r(-13, 4, 4, 46, '#6b4222').r(10, 4, 4, 46, '#6b4222');
        for (let y = 2; y < 48; y += 6) p.box(-16, y, 33, 5, y % 12 ? '#b5804a' : '#c98f52').r(-13, y + 2, 1, 1, '#6b4222').r(13, y + 2, 1, 1, '#6b4222');
      }, [0, 50, 18]);
      p.prop(() => {
        p.oval(-52, -24, 19, 7, '#7a4a28').oval(-52, -27, 18, 6, '#c8643c').oval(-52, -27, 14, 4, '#6b3f22').r(-58, -28, 12, 2, '#c98f52');
        p.line(-40, -34, -26, -18, '#c98f52', 2);
      });
      for (const [x, y] of [[36, -34], [58, -16], [-34, 8]]) p.prop(() => p.oval(x, y, 9, 4, '#2f8a46').oval(x - 1, y - 1, 7, 2, '#58b860').r(x, y, 9, 1, '#1b5fae').r(x - 3, y - 4, 5, 3, '#ff9fc4').r(x - 2, y - 5, 3, 1, '#ffffff'));
      for (const [x, y] of [[-94, 2], [-86, 12], [94, 0], [86, 14], [80, -44], [-80, -44]]) p.prop(() => {
        for (const [dx, h] of [[-4, 14], [0, 20], [4, 16]]) p.r(x + dx, y - h, 1, h, '#4c9a3c').r(x + dx - 1, y - h - 4, 3, 5, '#7a4a28');
      });
      p.prop(() => p.box(22, 40, 11, 10, '#8c9ab8').oval(27, 40, 5, 2, '#3f9fe8').ring(27, 36, 5, 5, 1, '#5a6480').r(25, 38, 4, 2, '#ff8a3a'), [27, 51, 7]);
    },
    anim: [{ k: 'water', x: 0, y: -8, rx: 76, ry: 38 }, { k: 'spark', x: -70, y: -40, w: 140, h: 56, c: 0xffffff, n: 6 }],
  },

  // Forja: taller con horno de piedra, yunque, herramientas y herrero
  forge: {
    floor(p) {
      slabs(p, 128, 76, '#6d5a54', { edge: '#443634', cw: 16 });
      p.oval(20, -2, 60, 26, '#ff8a3a', 0.1).oval(20, -4, 40, 16, '#ffb03a', 0.12);
      for (const x of [-75, 0, 75]) p.oval(x, 35, 24, 10, '#443634').oval(x, 34, 22, 9, '#8a7468').ring(x, 34, 17, 6, 1, '#ffb03a', '#8a7468');
    },
    props(p) {
      p.prop(() => {
        p.box(-12, -62, 74, 60, '#7d6a68');
        for (let r = 0; r < 7; r++) for (let c = 0; c < 6; c++) p.box(-12 + c * 13 - (r % 2 ? 6 : 0) + (r % 2 && c === 0 ? 6 : 0), -62 + r * 8.5, r % 2 && c === 0 ? 6 : 12, 7, ['#8a7674', '#74625f', '#97827e'][(r * 3 + c) % 3]);
        p.box(8, -82, 34, 22, '#74625f').box(4, -84, 42, 5, '#97827e').box(-16, -34, 82, 5, '#a8713c');
        p.oval(25, -12, 21, 17, INK).r(4, -12, 43, 12, INK).oval(25, -8, 17, 11, '#8a2a12').oval(25, -4, 13, 7, '#e8702a').oval(25, -2, 8, 4, '#ffd34d');
        p.r(4, -2, 43, 2, '#5a5f78');
        for (const x of [12, 20, 28, 36]) p.r(x, -8, 1, 7, '#5a5f78');
      }, [25, 0, 46]);
      person(p, -74, -14, { hair: '#d8d2c8', coat: '#8a3a2a', accent: '#5a2a20', apron: '#c98f52', beard: true, hat: 'cinta', skin: '#d8a078' });
      p.prop(() => {
        // Yunque sobre un tocón
        p.box(-46, -4, 20, 12, '#8a5a2e').oval(-36, -4, 10, 3, '#c98f52');
        p.box(-41, -11, 10, 7, '#5a6078').box(-50, -19, 28, 8, '#9aa3b8').r(-22, -18, 7, 4, '#9aa3b8').r(-50, -19, 34, 1, '#e8eefa');
        p.r(-46, -23, 17, 4, '#ff8a3a').r(-46, -23, 17, 1, '#fff0a0');
      }, [-36, 9, 16]);
      barrel(p, 84, -8, '#4a6a9a');
      p.prop(() => {
        p.box(-116, -58, 34, 4, '#8a5a2e');
        p.r(-112, -54, 2, 16, '#c98f52').box(-115, -40, 8, 5, '#9aa3b8').r(-102, -54, 2, 18, '#c98f52').r(-104, -38, 6, 3, '#9aa3b8').line(-92, -54, -92, -36, '#c8d0e0', 2);
      });
      crate(p, 92, -34);
    },
    anim: [{ k: 'fire', x: 18, y: -6, s: 1.2 }, { k: 'fire', x: 27, y: -5, s: 1.6 }, { k: 'fire', x: 35, y: -6, s: 1.1 }, { k: 'smoke', x: 25, y: -84 }, { k: 'spark', x: -56, y: -44, w: 40, h: 22, c: 0xffc04a, n: 5 }],
  },

  // Santuario de la Mega Piedra: el altar lo dibuja storyArt encima
  megaStone: {
    floor(p) {
      slabs(p, 120, 78, '#5a6c92', { oval: true, edge: '#364468', cw: 16 });
      ['#ff6a8a', '#ffb03a', '#f8f06a', '#6ad88a', '#5ab8ff', '#b07cff'].forEach((c, k) => p.ring(0, 6, 90 - k * 3, 56 - k * 2, 2, c));
    },
    props(p) {
      // Pedestal de tres alturas con engaste de garras; las runas y la piedra las anima storyArt
      p.prop(() => {
        p.box(-36, 12, 72, 8, '#5d6a86').box(-30, 5, 60, 8, '#7382a4').box(-24, -8, 48, 14, '#6473a0').box(-28, -13, 56, 6, '#a4b2d4');
        p.box(-14, -20, 5, 8, '#8c9ac0').box(9, -20, 5, 8, '#8c9ac0').oval(0, -14, 9, 2, '#26304a').r(-26, -12, 52, 1, '#ffd98a').r(-34, 14, 68, 1, '#ffd98a');
      }, [0, 20, 42]);
      for (const [x, y, h, c] of [[-92, -10, 26, '#5ab8ff'], [92, -10, 26, '#ff8fd0'], [-70, 42, 16, '#b07cff'], [70, 42, 16, '#6ad8c8'], [-50, -52, 18, '#ff8fd0'], [50, -52, 18, '#5ab8ff']] as const) {
        p.prop(() => {
          for (const [dx, k] of [[-6, 0.6], [6, 0.7], [0, 1]]) for (let j = 0; j < h * k; j++) {
            const w = Math.min(4, 1 + j * 0.8);
            p.r(x + dx - w, y - h * k + j, w, 1, lite(c, 0.4)).r(x + dx, y - h * k + j, w, 1, j % 5 ? c : dark(c, 0.15));
          }
        }, [x, y, 11]);
      }
    },
    anim: [{ k: 'spark', x: -100, y: -60, w: 200, h: 110, c: 0xffffff, n: 10 }],
  },

  // Encuentro con historia: rincón de camino con farol, cerca y mantel; la historia pone su dibujo en medio
  story: {
    floor(p) {
      slabs(p, 104, 62, '#b89a72', { oval: true, edge: '#80643e', cw: 15 });
      p.oval(0, 14, 62, 26, '#80643e', 0.25);
    },
    props(p) {
      for (const s of [-1, 1]) p.prop(() => {
        for (let k = 0; k < 4; k++) p.box(s * (46 + k * 14) - 2, -56 + k * 6, 4, 16, '#c98f52');
        p.line(s * 44, -50, s * 92, -30, '#b5804a', 2).line(s * 44, -44, s * 92, -24, '#b5804a', 2);
      });
      for (const x of [-86, 86]) p.prop(() => p.r(x - 1, 0, 3, 34, '#5a5f78').box(x - 5, -12, 11, 13, '#3a4060').r(x - 3, -10, 7, 9, '#ffe48a').r(x - 6, -14, 13, 2, '#5a5f78'), [x, 35, 6]);
      pot(p, -98, 14, '#3f9d4a', '#ff8fb8');
      pot(p, 100, 14, '#3f9d4a', '#ffd34d');
    },
    anim: [{ k: 'spark', x: -96, y: -14, w: 20, h: 16, c: 0xfff0a0, n: 2 }, { k: 'spark', x: 76, y: -14, w: 20, h: 16, c: 0xfff0a0, n: 2 }],
  },

  // Sala del objeto: tesoro sobre un pedestal
  item: {
    floor(p) {
      slabs(p, 150, 84, '#8a7452', { edge: '#e8b84a', cw: 20, ch: 12 });
      rug(p, -100, -44, 200, 88, '#a0342e');
      p.ring(0, 0, 40, 26, 2, '#ffd34d', '#c9942c').glow(0, 0, 44, '#ffe48a', 0.14);
    },
    props(p) {
      for (const [x, y] of [[-126, -50], [126, -50], [-126, 62], [126, 62]]) column(p, x, y, 24, '#c9b084');
      for (const x of [-64, 64]) brazier(p, x, -26, '#c9942c');
      p.prop(() => { for (const [x, y] of [[-34, 54], [-26, 56], [-30, 50], [30, 55], [38, 53]]) p.oval(x, y, 4, 2, '#ffd34d').r(x - 2, y - 1, 2, 1, '#fff6d8'); });
    },
    anim: [
      { k: 'fire', x: -64, y: -43 }, { k: 'fire', x: 64, y: -43 }, { k: 'fire', x: -126, y: -87 }, { k: 'fire', x: 126, y: -87 },
      { k: 'spark', x: -30, y: -26, w: 60, h: 40, c: 0xfff0a0, n: 7 },
    ],
  },
} satisfies Record<string, Stage>;
export type StageId = keyof typeof STAGES;

const pokeRow = (p: Pix, x: number, y: number, cs: string[]) => cs.forEach((c, k) => pokeball(p, x + k * 11, y, 5, c));

/** Lados de la sala en el dibujo: los muebles se colocan de 0 a 400 y a cada lado sobran 20. */
const [IL, IR] = [-20, 420];
const IW = IR - IL;
/** Interior de 440 × 240 para la tienda y el Centro. `door`: hay puerta arriba. */
function interior(p: Pix, kind: 'shop' | 'center', door: boolean) {
  const shop = kind === 'shop';
  const wall = shop ? '#e0b878' : '#f7d9e2';
  const wood = shop ? '#7a4a2c' : '#d8607f';
  // Suelo: tarima en la tienda, baldosas en el Centro
  if (shop) {
    p.r(IL, 0, IW, 240, '#b87f4c');
    for (let y = 44, k = 0; y < 240; y += 10, k++) {
      const c = ['#bd8551', '#b27a47', '#c48d59'][k % 3];
      p.r(IL, y, IW, 10, c).r(IL, y, IW, 1, lite(c, 0.2)).r(IL, y + 9, IW, 1, '#7d5230');
      for (let x = IL + ((k * 47) % 70); x < IR; x += 70) p.r(x, y, 1, 10, '#7d5230').r(x + 3, y + 4, 1, 1, '#7d5230').r(x - 3, y + 4, 1, 1, '#7d5230');
    }
    p.specks(IL, 44, IW, 196, 286, ['#a06c3c', '#d09a64'], 0.6);
  } else {
    // Baldosas con la junta hundida, su brillo y un rombo donde se juntan cuatro
    for (let y = 44, j = 0; y < 240; y += 20, j++) for (let x = IL, i = 0; x < IR; x += 20, i++) {
      const c = (i + j) % 2 ? '#f8eaee' : ['#efcbd6', '#edc5d2', '#f1d0da'][(i * 7 + j * 3) % 3];
      p.r(x, y, 20, 20, dark(c, 0.16)).r(x + 1, y + 1, 19, 19, c).r(x + 1, y + 1, 18, 1, lite(c, 0.7)).r(x + 1, y + 1, 1, 18, lite(c, 0.5)).r(x + 1, y + 19, 19, 1, dark(c, 0.09));
      if (p.rnd() < 0.22) p.line(x + 5, y + 9, x + 9, y + 5, '#ffffff').line(x + 8, y + 10, x + 10, y + 8, '#ffffff');
    }
    for (let y = 64; y < 240; y += 20) for (let x = 0; x < IR; x += 20) for (let k = -2; k <= 2; k++) p.r(x - 2 + Math.abs(k), y + k, 5 - Math.abs(k) * 2, 1, k < 0 ? '#e889a6' : '#d0607f');
  }
  p.r(IL, 44, IW, 10, '#2a1840', 0.22);
  // Pared del fondo con zócalo, viga y papel pintado
  const doorway = (x: number, w: number) => {
    p.r(x, 0, w, 36, wall);
    for (let i = x + 6; i < x + w; i += 14) p.r(i, 4, 1, 30, dark(wall, 0.1)).r(i + 7, 14, 2, 2, lite(wall, 0.5));
    p.box(x, 34, w, 12, wood).r(x, 34, w, 2, lite(wood, 0.3));
    for (let i = x + 4; i < x + w - 6; i += 18) p.r(i, 38, 12, 5, dark(wood, 0.2)).r(i, 38, 12, 1, dark(wood, 0.45));
    p.box(x, 0, w, 5, dark(wood, 0.15)).r(x, 46, w, 1, INK);
  };
  if (door) {
    doorway(IL, 166 - IL);
    doorway(234, IR - 234);
    for (const x of [162, 232]) p.prop(() => p.box(x, 0, 6, 47, dark(wood, 0.2)).r(x + 1, 2, 1, 42, lite(wood, 0.3)));
  } else doorway(IL, IW);
}

function paintShop(p: Pix, door: boolean) {
  interior(p, 'shop', door);
  // Luz de los faroles en el suelo y alfombra de los artículos
  rug(p, 50, 92, 300, 74, '#1f7a5c');
  // Estanterías llenas a los dos lados
  for (const x0 of [10, 262]) p.prop(() => {
    p.box(x0, 6, 128, 58, '#8a5630').r(x0 + 3, 9, 122, 52, '#4a2a1e');
    for (const y of [25, 43, 60]) p.box(x0 + 2, y, 124, 4, '#b5804a');
    for (const x of [x0 + 42, x0 + 84]) p.r(x, 9, 2, 52, '#8a5630');
    // Frascos
    ['#e8505b', '#58a8ff', '#ffb03a', '#a86ae0'].forEach((c, k) => p.ball(x0 + 9 + k * 9, 20, 4, c).r(x0 + 8 + k * 9, 12, 2, 4, '#fff0d2'));
    pokeRow(p, x0 + 51, 19, ['#e8434a', '#3a78d8', '#30303c']);
    // Libros, cajas y rollos
    ['#c8344a', '#2f5fb0', '#3f9d4a', '#e8b84a', '#7a4ab0', '#c8643c'].forEach((c, k) => p.box(x0 + 90 + k * 5.5, 12 + (k % 3), 5, 13 - (k % 3), c));
    p.box(x0 + 7, 33, 14, 10, '#d49a58').r(x0 + 13, 33, 2, 10, '#e8434a').box(x0 + 24, 35, 14, 8, '#7ab0f0').r(x0 + 30, 35, 2, 8, '#fff0d2');
    ['#7ad05a', '#ff8fb8', '#58c8d8', '#ffd34d'].forEach((c, k) => p.ball(x0 + 50 + k * 9, 38, 4, c).r(x0 + 49 + k * 9, 30, 2, 4, '#fff0d2'));
    pokeRow(p, x0 + 93, 37, ['#30303c', '#8a48c8', '#e8434a']);
    for (let k = 0; k < 3; k++) p.box(x0 + 7 + k * 11, 51, 9, 9, ['#e8b84a', '#c8344a', '#3f9d4a'][k]);
    p.box(x0 + 48, 50, 32, 10, '#c98f52').r(x0 + 50, 52, 28, 1, '#8a5630').box(x0 + 90, 52, 13, 8, '#c8a0e8').ball(x0 + 114, 55, 5, '#ff8a3a');
  }, [x0 + 64, 66, 62]);
  // Mostrador con caja registradora y tendero: a la izquierda del paso de la puerta
  const cx = door ? 118 : 200;
  person(p, cx, 76, { hair: '#6b4226', coat: '#2f9d74', accent: '#ffd34d', apron: '#fff0d2', hat: 'gorra' });
  p.prop(() => {
    p.box(cx - 50, 70, 100, 18, '#9a5f34').box(cx - 53, 65, 106, 7, '#d49a58').r(cx - 53, 65, 106, 1, '#f0c48a');
    for (let k = 0; k < 5; k++) p.r(cx - 45 + k * 19, 74, 14, 11, '#7a4628').r(cx - 45 + k * 19, 74, 14, 1, '#5a3220');
    p.box(cx + 22, 53, 22, 13, '#7a86a8').r(cx + 25, 55, 16, 4, '#bff0c8').r(cx + 25, 61, 16, 2, '#3a4060').box(cx + 26, 50, 14, 3, '#a0acc8');
    p.r(cx - 44, 60, 14, 5, '#ffd34d').r(cx - 44, 60, 14, 1, '#fff6d8').r(cx - 42, 56, 10, 4, '#e8b84a').r(cx - 42, 56, 10, 1, '#fff6d8');
  }, [cx, 89, 54]);
  // Mesas redondas de los artículos, con mantel
  for (const x of [100, 200, 300]) p.prop(() => {
    p.oval(x, 136, 27, 10, '#8a2436').oval(x, 128, 27, 10, '#8a2436').r(x - 27, 128, 55, 8, '#8a2436');
    for (let k = -4; k <= 4; k++) p.r(x + k * 6, 134 + (4 - Math.abs(k)), 2, 8, '#c8344a');
    p.oval(x, 126, 27, 10, '#e8b84a').oval(x, 125, 26, 9, '#c8344a').oval(x, 125, 17, 5, '#e05a68').ring(x, 125, 21, 7, 1, '#ffd98a');
  }, [x, 146, 30]);
  // Rincones
  barrel(p, 24, 214);
  barrel(p, 42, 222, '#7f8f4a');
  crate(p, 352, 200);
  crate(p, 372, 206);
  crate(p, 362, 186, 17, 14);
  sack(p, 340, 224, '#e0c48a');
  pot(p, 20, 100, '#3f9d4a', '#ff8fb8');
  pot(p, 382, 100, '#3f9d4a', '#ffd34d');
}

function paintCenter(p: Pix, door: boolean) {
  interior(p, 'center', door);
  // La luz de las ventanas cae en el suelo
  for (const x of [22, 322]) for (const dx of [0, 28]) for (let j = 0; j < 46; j++) p.r(x + dx + 6 + j * 0.5, 100 + j, 22, 1, '#fff8d0', 0.4 - j * 0.004);
  rug(p, 118, 104, 164, 52, '#d8456f', '#ffe0b0');
  // Emblema en el suelo, delante de la alfombra
  p.oval(200, 197, 34, 26, '#1a1230', 0.12).oval(200, 195, 33, 25, '#d0607f').oval(200, 195, 31, 23, '#fff4e0').oval(200, 195, 29, 21, '#e8708f').oval(200, 195, 27, 19, '#fbdfe6');
  for (let k = 0; k < 16; k++) p.r(200 + Math.cos((k / 16) * Math.PI * 2) * 30 - 1, 195 + Math.sin((k / 16) * Math.PI * 2) * 22, 2, 1, '#e8b84a');
  pokeball(p, 200, 195, 15, '#f0708f');
  // Ventanas con marco, paisaje y cortinas
  for (const x of [22, 322]) p.prop(() => {
    p.box(x, 5, 56, 28, '#fff6ea').r(x + 3, 8, 50, 21, '#8ad0fa').r(x + 3, 8, 50, 6, '#b4e4ff');
    p.oval(x + 14, 14, 6, 2, '#ffffff').oval(x + 40, 12, 5, 2, '#ffffff');
    // Colinas, solo hasta el alféizar
    for (let i = 3; i < 53; i++) {
      const [a, b] = [25 - 5 * Math.sin(i * 0.11 + 0.4), 24 - 6 * Math.sin(i * 0.09 + 2.6)];
      p.r(x + i, b, 1, 29 - Math.round(b), '#58a44e').r(x + i, a, 1, 29 - Math.round(a), '#7cc862').r(x + i, a, 1, 1, '#a4e07c');
    }
    p.r(x + 27, 8, 2, 21, '#fff6ea').r(x + 3, 18, 50, 1, '#fff6ea').r(x, 29, 56, 4, '#e8d0b8').r(x, 29, 56, 1, '#ffffff');
    for (const s of [0, 1]) for (let j = 0; j < 22; j++) p.r(s ? x + 53 - Math.max(3, 9 - j * 0.35) : x + 3, 7 + j, Math.max(3, 9 - j * 0.35), 1, j % 5 === 4 ? '#e06a8c' : '#f48aa8');
    p.r(x - 1, 4, 58, 3, '#c9942c').r(x - 1, 4, 58, 1, '#ffe48a');
  });
  // Corazones luminosos y tablón de avisos
  for (const x of [98, 278]) p.prop(() => {
    p.box(x, 7, 26, 24, '#ffffff').r(x + 2, 9, 22, 20, '#ffe6ee');
    p.stamp(x + 5, 12, ['..rrr...rrr..', '.rwwrr.rrrrr.', 'rwwrrrrrrrrrr', 'rwrrrrrrrrrrd', 'rrrrrrrrrrrrd', '.rrrrrrrrrrd.', '..rrrrrrrrd..', '...rrrrrrd...', '....rrrrd....', '.....rrd.....', '......d......'], { r: '#ff5a78', w: '#ffd8e0', d: '#c8344a' });
  });
  // Sofás con cojines y patas
  for (const x of [22, 318]) p.prop(() => {
    p.box(x, 62, 60, 17, '#4f7fd8').r(x + 2, 64, 56, 2, '#8ab4ff');
    for (const s of [0, 1]) p.box(x + 1 + s * 29, 76, 29, 11, '#6f9ff0').r(x + 3 + s * 29, 77, 24, 2, '#a8c8ff');
    p.box(x, 87, 60, 5, '#3f68bc').box(x - 5, 69, 8, 23, '#3f6cc8').r(x - 4, 70, 5, 2, '#8ab4ff').box(x + 57, 69, 8, 23, '#3f6cc8').r(x + 58, 70, 5, 2, '#8ab4ff');
    p.r(x - 3, 92, 4, 2, '#6b3f22').r(x + 59, 92, 4, 2, '#6b3f22');
    p.box(x + 6, 67, 13, 11, '#ffd34d').r(x + 9, 70, 7, 1, '#e8a02a').r(x + 9, 73, 7, 1, '#e8a02a').box(x + 42, 68, 12, 10, '#ff8ab4').r(x + 46, 71, 4, 3, '#ffffff');
  }, [x + 30, 94, 36]);
  // Mesitas con revistas y un botellón de agua
  for (const x of [54, 346]) p.prop(() => {
    p.r(x - 13, 120, 2, 8, '#8a5a34').r(x + 12, 120, 2, 8, '#8a5a34').oval(x, 118, 18, 7, '#8a5a34').oval(x, 116, 18, 7, '#d8a870').oval(x, 115, 16, 5, '#e8c090');
    p.box(x - 10, 111, 9, 6, '#5a9ae8').r(x - 8, 113, 5, 1, '#ffffff').box(x + 1, 113, 9, 5, '#e8646a').r(x + 3, 115, 5, 1, '#ffffff');
  }, [x, 128, 19]);
  p.prop(() => p.box(112, 58, 14, 20, '#e8ecf8').r(114, 64, 4, 3, '#e8434a').r(120, 64, 4, 3, '#4a90d8').r(114, 70, 10, 5, '#8a96b8').box(114, 44, 10, 14, '#9adcff').r(116, 46, 2, 9, '#ffffff').r(115, 42, 8, 3, '#4a90d8'), [119, 79, 9]);
  pot(p, 20, 226, '#3f9d4a', '#ff8fb8');
  pot(p, 380, 226, '#3f9d4a', '#ff8fb8');
  pot(p, 38, 230, '#4aa858', '#ffd34d');
  pot(p, 362, 230, '#4aa858', '#ffd34d');
  pot(p, 97, 86);
  pot(p, 303, 86);
}

/** Lo que se mueve en un decorado; todo en un solo Graphics que se repinta a saltos. (x, y) = centro en el mundo. */
export function stageAnim(scene: Phaser.Scene, x: number, y: number, list: readonly Anim[], depth = 2.4): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics({ x, y }).setDepth(depth);
  const px = (ax: number, ay: number, w: number, h: number, c: number, a = 1) => g.fillStyle(c, a).fillRect(Math.round(ax) * Q, Math.round(ay) * Q, w * Q, h * Q);
  const draw = () => {
    g.clear();
    const t = lowFx() ? 600 : scene.time.now;
    list.forEach((o, n) => {
      if (o.k === 'fire') {
        const s = o.s ?? 1;
        const c = o.c ?? [0xe8502a, 0xffa02a, 0xfff0a0];
        const f = Math.floor(t / 110) + n * 3;
        if (s >= 1) for (const [r, a] of [[16, 0.05], [11, 0.07], [7, 0.1]]) pixOval(g.fillStyle(c[1], a), o.x * Q, o.y * Q, r * Q * s * 2, undefined, Q);
        const col = [3, 6, 9, 7, 4].map((h, i) => Math.max(1, Math.round((h + ((f * (i + 2)) % 3) - 1) * s)));
        col.forEach((h, i) => px(o.x + (i - 2) * Math.max(1, s), o.y - h, Math.max(1, Math.round(s)), h, c[0]));
        [3, 5, 3].forEach((h, i) => px(o.x + (i - 1) * Math.max(1, s), o.y - h * s, Math.max(1, Math.round(s)), Math.max(1, Math.round(h * s)), c[1]));
        px(o.x, o.y - 3 * s, Math.max(1, Math.round(s)), Math.max(1, Math.round(3 * s)), c[2]);
      } else if (o.k === 'spark') {
        for (let i = 0; i < (o.n ?? 4); i++) {
          const v = (t / 1500 + i * 0.371 + n * 0.17) % 1;
          const cyc = Math.floor(t / 1500 + i * 0.371 + n * 0.17);
          const sx = o.x + (((i * 73 + cyc * 41) % 97) / 97) * o.w;
          const sy = o.y + (((i * 31 + cyc * 67) % 89) / 89) * o.h - v * 5;
          const a = Math.sin(v * Math.PI);
          px(sx, sy, 1, 1, 0xffffff, a);
          px(sx - 1, sy, 3, 1, o.c, a * 0.7);
          px(sx, sy - 1, 1, 3, o.c, a * 0.7);
        }
      } else if (o.k === 'smoke') {
        for (let i = 0; i < 4; i++) {
          const v = (t / 2600 + i / 4) % 1;
          pixOval(g.fillStyle(0xe8e4f0, (1 - v) * 0.35), Math.round(o.x + Math.sin(v * 5 + i) * 4) * Q, Math.round(o.y - v * 34) * Q, (4 + v * 10) * Q, undefined, Q);
        }
      } else if (o.k === 'jet') {
        for (let i = 0; i < 14; i++) {
          const v = (t / 900 + i / 14) % 1;
          const s = i % 2 ? 1 : -1;
          px(o.x + s * v * (12 + (i % 3) * 5), o.y - Math.sin(v * Math.PI) * 9 + v * 36, 1, 2, i % 3 ? 0xa8dcff : 0xffffff, 0.95 - v * 0.4);
        }
      } else if (o.k === 'water') {
        for (let i = 0; i < 4; i++) {
          const v = (t / 2800 + i / 4) % 1;
          const wx = o.x + [-0.5, 0.35, 0.05, -0.15][i] * o.rx;
          const wy = o.y + [0.2, -0.3, 0.45, -0.45][i] * o.ry;
          strokePixelOval(g.fillStyle(0xdff2ff, (1 - v) * 0.7), Math.round(wx) * Q, Math.round(wy) * Q, v * o.rx * 0.6 * Q, v * o.ry * 0.5 * Q, Q, Q);
        }
      } else {
        const phase = Math.floor(t / 180);
        for (let i = 0; i < o.n; i++) {
          const on = (i + phase) % 3 === 0;
          const bx = o.x + (i / (o.n - 1)) * o.w - 1;
          px(bx, o.y, 3, 3, on ? 0xfff6b0 : 0xa86a1c);
          if (on) pixOval(g.fillStyle(0xffe48a, 0.25), (bx + 1.5) * Q, (o.y + 1.5) * Q, 10 * Q, undefined, Q);
        }
      }
    });
  };
  draw();
  if (!lowFx()) {
    const ev = scene.time.addEvent({ delay: 90, loop: true, callback: () => g.active && draw() });
    g.once(Phaser.GameObjects.Events.DESTROY, () => ev.remove());
  }
  return g;
}

/** Decorado de un evento centrado en (x, y). Devuelve sus objetos, para guardarlos con los de la sala. */
export function buildStage(scene: Phaser.Scene, id: StageId, x: number, y: number): Phaser.GameObjects.GameObject[] {
  const s: Stage = STAGES[id];
  const cy = H / 2 + 6;
  const floor = texture(scene, `stage-${id}-suelo`, W, H, W / 2, cy, (p) => s.floor(p));
  const props = texture(scene, `stage-${id}`, W, H, W / 2, cy, (p) => s.props(p));
  const img = (key: string, depth: number) => scene.add.image(x - (W / 2) * Q, y - cy * Q, key).setOrigin(0).setScale(Q).setDepth(depth);
  return [img(floor, 0.4), img(props, 1.8), ...(s.anim.length ? [stageAnim(scene, x, y, s.anim)] : [])];
}

/** Piezas sueltas de un evento (se mueven solas o se cogen): (x, y) = centro de la sala en el mundo. */
const PIECES = {
  chest(p: Pix) {
    p.prop(() => {
      // Cofre morado con herrajes de oro y ojo en la cerradura
      p.box(-24, -8, 48, 22, '#6b3f9a').oval(0, -9, 24, 11, '#7f4db2').r(-24, -10, 48, 4, '#7f4db2').oval(-4, -14, 16, 4, '#a06fd4');
      for (const x of [-24, -13, 9, 20]) p.r(x, -18 + Math.abs(x + 2) * 0.12, 4, 32, '#e8b84a').r(x, -18 + Math.abs(x + 2) * 0.12, 1, 32, '#fff0b0');
      p.r(-24, -7, 48, 3, '#c9942c').r(-24, 12, 48, 2, '#c9942c');
      p.oval(0, -3, 7, 7, '#e8b84a').oval(0, -3, 5, 5, INK).oval(0, -3, 3, 3, '#ff5a7a').r(-1, -6, 2, 6, INK);
    }, [0, 15, 30]);
  },
  egg(p: Pix) {
    p.prop(() => {
      const c = '#fdf3dc';
      p.oval(0, -8, 17, 21, '#cdb48e').oval(-1, -9, 15.5, 19.5, c).oval(-5, -15, 7, 8, '#ffffff');
      for (const [x, y, r] of [[-8, -3, 4], [6, -14, 3], [9, 0, 3], [-1, 6, 3], [-5, -22, 2]]) p.oval(x, y, r, r, '#5fae4a').oval(x - 0.5, y - 0.5, r - 1.5, r - 1.5, '#8ad46a');
    });
  },
  orb(p: Pix) {
    p.glow(0, 0, 22, '#b07cff', 0.16);
    p.prop(() => p.ball(0, 0, 11, '#8a5cf0').ring(0, 1, 15, 4, 2, '#ffd98a', '#e8b84a').oval(-3, -4, 3, 2, '#ffffff'));
  },
};
export function buildPiece(scene: Phaser.Scene, id: keyof typeof PIECES, x: number, y: number, depth = 3): Phaser.GameObjects.Image {
  // El eje queda a los pies, para que al balancearse no se vaya de su sitio
  const key = texture(scene, `piece-${id}`, 80, 80, 40, 50, (p) => PIECES[id](p));
  const foot = id === 'orb' ? 50 : 66;
  return scene.add.image(x, y + (foot - 50) * Q, key).setOrigin(0.5, foot / 80).setScale(Q).setDepth(depth);
}

/** Dibujo de una historia con decisiones (storyPix.ts), centrado en (x, y). */
export function buildStoryPiece(scene: Phaser.Scene, id: string, x: number, y: number): Phaser.GameObjects.Image {
  const key = texture(scene, `story-${id}`, 130, 100, 65, 66, STORY_PIX[id] ?? STORY_SIGN);
  return scene.add.image(x - 130, y - 132, key).setOrigin(0).setScale(Q).setDepth(2);
}
export const exclaimTexture = (scene: Phaser.Scene) =>
  texture(scene, 'story-mark', 14, 26, 7, 13, (p) => void p.prop(() => p.box(-3, -10, 6, 12, '#ffd34d').box(-3, 5, 6, 5, '#ffd34d')));

/** Interior completo de la tienda o del Centro, sobre el suelo de la sala (x0, y0 = esquina del interior, 880 × 480). */
export function buildInterior(scene: Phaser.Scene, kind: 'shop' | 'center', x0: number, y0: number, door: boolean): Phaser.GameObjects.Image {
  const key = texture(scene, `interior-${kind}-${door ? 1 : 0}`, IW, 240, -IL, 0, (p) => (kind === 'shop' ? paintShop(p, door) : paintCenter(p, door)));
  return scene.add.image(x0, y0, key).setOrigin(0).setScale(Q).setDepth(0.4);
}
