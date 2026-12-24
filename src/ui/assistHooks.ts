import Phaser from 'phaser';
import { assist, slowClock } from '../data/assist';

/** Pone en marcha las ayudas que valen en todo el juego: velocidad de la partida y menos sacudidas y destellos. */
export function installAssist(game: Phaser.Game) {
  // La velocidad solo cambia en la partida: los menús van siempre igual
  const run = () => (game.scene.isActive('Game') ? (game.scene.getScene('Game') as unknown as { assistSpeed?: () => number }) : undefined);
  const clock = slowClock(() => run()?.assistSpeed?.() ?? 1);
  const loop = game.loop as unknown as { step: (t: number) => void };
  const step = loop.step;
  loop.step = function (this: unknown, t: number) {
    step.call(game.loop, clock(t));
  };

  const cam = Phaser.Cameras.Scene2D.Camera.prototype as unknown as Record<'shake' | 'flash', (this: Phaser.Cameras.Scene2D.Camera, ...a: unknown[]) => unknown>;
  const { shake, flash } = cam;
  cam.shake = function (ms = 100, k = 0.05, ...rest) {
    const m = assist().shake;
    return m === 0 ? this : shake.call(this, ms, typeof k === 'number' ? k * m : k, ...rest);
  };
  // Los destellos suaves van con color apagado (el destello tapa menos) y a la mitad de tiempo
  cam.flash = function (ms = 250, r = 255, g = 255, b = 255, ...rest) {
    const m = assist().shake;
    return m === 0 ? this : flash.call(this, (ms as number) * m, (r as number) * m, (g as number) * m, (b as number) * m, ...rest);
  };
}
