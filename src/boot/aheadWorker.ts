// Pinta los dibujos grandes del título (paisaje y logo) en otro hilo mientras llega Phaser. Los mismos que harían
// ui/art/landscape.ts y ui/art/logo.ts al crearse el título, con las mismas claves.
import { sunPixels, sunSide, VISTA_W, VISTAS, vistaPixels, vistaRows, type VistaLayer } from '../ui/art/vistaArt';
import { logoPixels } from '../ui/art/logoArt';
import type { Painted } from '../ui/art/board';

/** Una textura lista para volcar en un lienzo. */
export interface AheadTexture { key: string; w: number; h: number; rgba: Uint8ClampedArray<ArrayBuffer> }
/** `index`: qué paisaje ha tocado (llega lo primero). */
export type AheadMessage = { index: number } | AheadTexture | { done: true };

const post = (m: AheadMessage, move: Transferable[] = []) => (self as unknown as { postMessage(m: AheadMessage, t: Transferable[]): void }).postMessage(m, move);

/** Como `paintedTexture` (ui/art/pixTexture.ts): 0xTTRRGGBB, con el byte de arriba de lo transparente. */
function send(key: string, { w, h, px }: Painted) {
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let i = 0, k = 0; i < px.length; i++, k += 4) {
    const c = px[i];
    rgba[k] = (c >> 16) & 255;
    rgba[k + 1] = (c >> 8) & 255;
    rgba[k + 2] = c & 255;
    rgba[k + 3] = 255 - (c >>> 24);
  }
  post({ key, w, h, rgba }, [rgba.buffer]);
}

/** Recibe un número al azar entre 0 y 1: con él se elige el paisaje, como en `nextLandscape`. */
self.onmessage = (e: MessageEvent<number>) => {
  const index = Math.floor(e.data * VISTAS.length);
  const art = VISTAS[index];
  post({ index });
  for (const layer of ['sky', 'near', 'mid', 'far', 'clouds'] as VistaLayer[]) send(`vista-${art.id}-${layer}`, { w: VISTA_W, h: vistaRows(art, layer)[1], px: vistaPixels(art, layer) });
  for (const beat of [0, 1, 2]) send(`vista-${art.id}-sol${beat}`, { w: sunSide(art), h: sunSide(art), px: sunPixels(art, beat) });
  send('logo', logoPixels());
  post({ done: true });
};
