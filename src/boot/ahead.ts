// Lo que aheadWorker.ts va pintando por delante para el título. Si no llega a tiempo o el navegador no deja usar otro
// hilo, no pasa nada: el título lo pinta él, como siempre.
import type Phaser from 'phaser';
import type { AheadMessage, AheadTexture } from './aheadWorker';

export class Ahead {
  private index = -1;
  private textures: AheadTexture[] = [];
  private finish: () => void = () => undefined;
  /** Se ha pintado todo (o no se va a poder). */
  readonly done = new Promise<void>((ok) => (this.finish = ok));

  constructor() {
    try {
      const w = new Worker(new URL('./aheadWorker.ts', import.meta.url), { type: 'module' });
      w.onmessage = ({ data }: MessageEvent<AheadMessage>) => {
        if ('index' in data) this.index = data.index;
        else if ('key' in data) this.textures.push(data);
        else {
          w.terminate();
          this.finish();
        }
      };
      w.onerror = (e) => {
        e.preventDefault();
        this.finish();
      };
      w.postMessage(Math.random());
    } catch {
      this.finish();
    }
  }

  /** Pasa al juego lo que haya llegado. Llamar justo antes de crear el título. */
  handOver(game: Phaser.Game) {
    if (this.index < 0) return;
    // El título sortea su paisaje si no hay ninguno puesto (ui/art/landscape.ts, `nextLandscape`)
    game.registry.set('landscapeIdx', this.index);
    for (const { key, w, h, rgba } of this.textures) {
      const t = game.textures.exists(key) ? null : game.textures.createCanvas(key, w, h);
      if (!t) continue;
      t.context.putImageData(new ImageData(rgba, w, h), 0, 0);
      t.refresh();
      t.setFilter(1); // Phaser.Textures.FilterMode.NEAREST
    }
    this.textures = [];
  }
}
