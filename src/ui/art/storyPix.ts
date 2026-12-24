// Dibujo de cada historia con decisiones, con el mismo pincel que los decorados (pix.ts). (0, 0) = centro de la sala;
// se apoyan en y = 15.
import { banner, dark, INK, lite, type Pix, sack } from './pix';

export const STORY_PIX: Record<string, (p: Pix) => void> = {
  mochila(p) {
    p.prop(() => {
      p.oval(0, -20, 10, 6, '#7a4a28').oval(0, -20, 6, 3, INK);
      p.oval(0, -4, 22, 19, '#c8643c').r(-21, -4, 43, 17, '#c8643c').box(-21, 8, 43, 6, '#a84e2c').r(-18, -14, 4, 20, lite('#c8643c'));
      p.oval(0, -10, 21, 10, '#a84e2c').oval(0, -12, 19, 8, '#d9774f').r(-3, -8, 7, 9, '#ffd34d').r(-1, -5, 3, 3, '#7a4a28');
      p.box(-14, 1, 28, 10, '#d9774f').r(-14, 1, 28, 2, '#a84e2c');
      p.box(-26, -4, 6, 14, '#a84e2c').box(21, -4, 6, 14, '#a84e2c').box(-16, -26, 32, 6, '#4a9a8c');
    }, [0, 15, 27]);
    p.prop(() => p.oval(34, 12, 4, 3, '#ffd34d').oval(41, 15, 4, 2, '#ffd34d').r(33, 10, 2, 1, '#ffffff'), [37, 17, 8]);
  },
  herido(p) {
    p.prop(() => {
      for (let k = 0; k < 40; k++) p.line(-32 + p.rnd() * 60, 8 + p.rnd() * 8, -28 + p.rnd() * 60, 8 + p.rnd() * 8, ['#5fae4a', '#3f8a3a', '#8ad46a'][k % 3], 2);
    }, [0, 17, 36]);
    p.prop(() => {
      p.r(18, -4, 12, 5, '#c8924a').oval(32, -6, 5, 6, '#e0b068');
      p.oval(2, 2, 20, 11, '#e0b068').oval(0, 0, 17, 8, '#f0cc8a').oval(2, 8, 14, 4, '#fff0d2');
      p.r(-26, -22, 6, 11, '#c8924a').r(-10, -22, 6, 11, '#c8924a').r(-24, -20, 2, 8, '#ff9f9f').r(-8, -20, 2, 8, '#ff9f9f');
      p.oval(-15, -6, 13, 11, '#e0b068').oval(-16, -8, 10, 8, '#f0cc8a').oval(-17, 0, 6, 4, '#fff0d2');
      p.r(-23, -6, 5, 1, INK).r(-13, -6, 5, 1, INK).r(-18, -2, 2, 2, INK).r(-8, -4, 1, 3, '#58a8ff');
      p.box(2, -6, 14, 7, '#ffffff').r(8, -5, 2, 5, '#e8505b').r(6, -3, 6, 2, '#e8505b');
    });
  },
  viajero(p) {
    p.prop(() => {
      for (let j = 0; j < 40; j++) p.r(-24 - j * 0.85, -26 + j, j * 1.7, 1, j % 12 < 6 ? '#3f7fc0' : '#5a9ae0');
      for (let j = 0; j < 27; j++) p.r(-24 - j * 0.42, -13 + j, j * 0.84, 1, '#1f1a2c');
      p.r(-25, -31, 2, 7, '#7a5230').r(-23, -31, 7, 4, '#ffd34d');
    }, [-24, 15, 38]);
    p.prop(() => p.line(20, 16, 40, 9, '#7a4a28', 3).line(20, 9, 40, 16, '#9a6034', 3));
    p.prop(() => p.line(18, 10, 28, -14, '#8c93a8').line(42, 10, 31, -14, '#8c93a8').ball(30, -4, 6, '#4a5068', 5).r(24, -8, 12, 1, '#8c93a8'));
    p.oval(30, 9, 5, 4, '#e8702a').oval(30, 10, 3, 2, '#ffd34d');
    sack(p, 48, 12);
  },
  eco(p) {
    p.prop(() => {
      p.box(-23, -34, 4, 36, '#8a5a2e').box(20, -34, 4, 36, '#8a5a2e');
      for (let j = 0; j < 12; j++) p.r(-6 - j * 2.2, -48 + j, 13 + j * 4.4, 1, j % 4 === 3 ? '#8a2f2a' : '#c8503c');
      p.r(0, -34, 1, 18, '#e0d0a8').box(-4, -18, 9, 7, '#a8713c').r(-4, -16, 9, 1, '#8c93a8');
      p.oval(0, 6, 28, 11, '#6f7688').oval(0, 0, 28, 10, '#a8b0c4').oval(0, 0, 22, 7, INK).oval(0, 2, 18, 4, '#1b3f7a');
      for (let r = 0; r < 2; r++) for (let k = -2; k <= 2; k++) p.box(k * 10 - 5 + (r ? 3 : 0), 8 + r * 5 - Math.abs(k), 9, 4, r ? '#7f879c' : '#949cb2');
    }, [0, 17, 32]);
    for (const [x, c] of [[-34, '#ff8fb8'], [34, '#ffd34d']] as const) p.r(x, 10, 1, 6, '#3f8a3a').r(x - 1, 8, 3, 3, c).r(x, 9, 1, 1, '#ffffff');
  },
  fuente(p) {
    p.prop(() => {
      p.oval(0, 10, 34, 11, '#8f9bb8').oval(0, 6, 34, 11, '#dfe6f4').oval(0, 6, 29, 8, '#2f7fd8').oval(-4, 5, 18, 4, '#86c8ff');
      p.box(-4, -14, 9, 20, '#c4cee4').oval(0, -14, 16, 5, '#8f9bb8').oval(0, -16, 16, 5, '#eaf0fa').oval(0, -16, 12, 3, '#4aa3f0').ball(0, -23, 5, '#8fd8c8');
      for (const s of [-1, 1]) for (let k = 0; k < 12; k++) p.r(s * (13 + k * 0.7), -15 + k * 1.7, 1, 2, '#c8ecff');
    }, [0, 19, 38]);
  },
  gimnasio(p) {
    banner(p, -30, 14, '#c8344a', '#c8344a');
    banner(p, 30, 14, '#2f5fb0', '#2f5fb0');
    p.prop(() => {
      p.box(-18, 4, 36, 12, '#a0acc8').box(-14, -2, 28, 7, '#c4cee4');
      p.oval(0, -20, 12, 12, '#c9942c').oval(0, -21, 10, 10, '#ffd34d').oval(-3, -25, 5, 3, '#fff6c8').box(-3, -10, 6, 8, '#c9942c');
      p.oval(0, -21, 4, 4, '#e8505b').r(-1, -23, 2, 1, '#ffffff');
    }, [0, 17, 24]);
  },
  huevo(p) {
    p.prop(() => {
      p.oval(0, 10, 28, 9, '#8a5a2e').oval(0, 6, 26, 7, '#5a3820');
      for (let k = 0; k < 50; k++) {
        const a = p.rnd() * 6.28;
        p.line(Math.cos(a) * 23 - 5, 8 + Math.sin(a) * 7, Math.cos(a) * 23 + 5, 9 + Math.sin(a) * 7, ['#e0b068', '#c8924a', '#8a5a2e'][k % 3]);
      }
    }, [0, 17, 30]);
    p.prop(() => p.oval(0, -6, 13, 16, '#b8a0d8').oval(-1, -7, 11.5, 14.5, '#e8dcfa').oval(-4, -12, 5, 5, '#ffffff').oval(5, -10, 3, 3, '#a87ae0').oval(-6, 0, 3, 3, '#a87ae0').oval(4, 3, 2, 2, '#a87ae0'));
    p.prop(() => { for (let k = -5; k <= 5; k++) p.line(k * 4, 9 + (k % 2), k * 4 + 4, 14 - Math.abs(k) * 0.6, '#e0b068', 2); });
  },
  tormenta(p) {
    p.oval(0, 14, 34, 8, '#3a5a8a', 0.6).oval(-4, 13, 20, 4, '#7ab0e8', 0.7);
    p.prop(() => p.line(6, -22, -4, -6, '#ffd34d', 4).line(-4, -6, 6, -6, '#ffd34d', 4).line(6, -6, -4, 12, '#ffd34d', 4).line(5, -22, -4, -7, '#fff6d8', 1));
    p.prop(() => p.ball(-22, -30, 13, '#5a6284', 11).ball(20, -30, 14, '#5a6284', 11).ball(0, -38, 17, '#6f789c', 13).r(-32, -29, 64, 8, '#4a5270'));
    for (const [x, y] of [[-26, -14], [-14, -4], [-20, 4], [16, -12], [24, 0], [18, 8]]) p.line(x, y, x - 2, y + 5, '#8fd0ff');
  },
  apuesta(p) {
    p.prop(() => {
      p.box(-34, 4, 5, 13, '#6b3f22').box(30, 4, 5, 13, '#6b3f22').box(-40, -4, 80, 10, '#8a5a2e').box(-38, -12, 76, 10, '#2f8a5a').r(-35, -10, 70, 1, '#8ad4a8');
      for (const [x, c] of [[-22, '#c8344a'], [0, '#c8344a'], [22, '#c8344a']] as const) {
        for (let j = 0; j < 16; j++) p.r(x - 5 - j * 0.25, -25 + j, 10 + j * 0.5, 1, j === 3 || j === 13 ? '#ffd34d' : j < 8 ? lite(c, 0.12) : c);
        p.oval(x, -25, 5, 1, dark(c));
      }
      p.oval(11, -6, 3, 2, '#ffd34d').r(-32, -7, 5, 4, '#ffffff').r(-31, -6, 1, 1, '#c8344a').r(28, -8, 5, 4, '#ffffff');
    }, [0, 18, 42]);
  },
  estatua(p) {
    p.prop(() => {
      p.box(-26, 6, 52, 10, '#7d86a0').box(-20, 0, 40, 7, '#98a2bc');
      for (const x of [-16, -6, 4, 14]) p.r(x, 9, 3, 4, '#8fd3ff').r(x + 1, 8, 1, 1, '#ffffff');
      p.box(-13, -20, 26, 21, '#8e97b2').box(-18, -17, 6, 14, '#7d86a0').box(12, -17, 6, 14, '#7d86a0').r(-6, -14, 12, 9, '#7d86a0').r(-2, -12, 4, 5, '#8fd3ff');
      p.oval(0, -30, 13, 12, '#98a2bc').oval(-3, -33, 7, 6, '#b8c0d6');
      for (const s of [-1, 1]) p.line(s * 9, -39, s * 16, -50, '#98a2bc', 4);
      p.r(-7, -32, 5, 3, '#ff5a6a').r(3, -32, 5, 3, '#ff5a6a').r(-6, -32, 2, 1, '#ffffff').r(4, -32, 2, 1, '#ffffff').r(-4, -24, 9, 2, '#5d667e');
      p.r(-12, -20, 5, 3, '#5fae4a').r(8, -2, 5, 3, '#5fae4a').r(-25, 6, 7, 3, '#5fae4a').line(4, -18, 10, -8, '#5d667e');
    }, [0, 17, 32]);
  },
};

/** Si una historia no tiene dibujo: un cartel de madera. */
export const STORY_SIGN = (p: Pix) => void p.prop(() => p.box(-2, -6, 5, 22, '#8a5a2e').box(-24, -28, 49, 22, '#d49a58').r(-20, -23, 40, 2, '#8a5a2e').r(-20, -17, 34, 2, '#8a5a2e').r(-20, -11, 26, 2, '#8a5a2e'), [0, 16, 14]);
