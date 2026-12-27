// Imágenes pedidas por adelantado: mientras caes por la trampilla se van pidiendo las del piso siguiente, y al llegar se ponen
// como texturas sin esperar. Se quedan en la memoria de la página hasta que se usan o hasta que se piden las de otro piso.
import type Phaser from 'phaser';
import { withTimeout } from '../data/offline';

/** Una textura que hace falta: su clave, su dirección y, si es una hoja, cómo se corta. */
export interface ImageFile {
  key: string;
  url: string;
  frame?: { frameWidth: number; frameHeight: number };
}

const early = new Map<string, Promise<HTMLImageElement | null>>();
/** Lo mismo que espera el cargador del juego por una imagen (main.ts). */
const WAIT_MS = 8000;

function get(url: string): Promise<HTMLImageElement | null> {
  const job = new Promise<HTMLImageElement>((ok, fail) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => ok(img);
    img.onerror = fail;
    img.src = url;
  });
  return withTimeout(job, WAIT_MS).catch(() => null);
}

/** Va pidiendo las que todavía no son texturas. */
export function askEarly(scene: Phaser.Scene, files: readonly ImageFile[]) {
  early.clear();
  for (const f of files) if (!scene.textures.exists(f.key) && !early.has(f.url)) early.set(f.url, get(f.url));
}

/** Pone como texturas las que ya se habían pedido. Las demás, y las que no llegaron, las pide el cargador como siempre. */
export async function useEarly(scene: Phaser.Scene, files: readonly ImageFile[]): Promise<void> {
  await Promise.all(
    files.map(async ({ key, url, frame }) => {
      const img = await early.get(url);
      early.delete(url);
      if (!img || scene.textures.exists(key)) return;
      if (frame) scene.textures.addSpriteSheet(key, img, frame);
      else scene.textures.addImage(key, img);
    }),
  );
}
