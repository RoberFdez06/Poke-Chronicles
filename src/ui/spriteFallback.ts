// Sin conexión (T42): si el sprite de la ficha de un Pokémon no llega de PokeAPI, se usa con la misma clave el del paquete de
// public/data/offline/ y, si no está allí, la Poké Ball genérica. Vale para todas las escenas, con importarlo una vez antes
// de crear el juego. La Pokédex y la Defensa (que ponen un «?») y las megas (que se quedan con el de siempre) no lo usan.
import Phaser from 'phaser';
import { offlineSprite, PLACEHOLDER_SPRITE } from '../data/offline';
import { markOffline } from '../data/pokeapi';

/** Claves de los sprites que salen de una ficha (fetchPokemonCard). */
const CARD_KEY = /^(starter|foe|boss|title)-/;

// Phaser copia estas funciones en el cargador de cada escena: cambiar el prototipo de LoaderPlugin no sirve
const types = {} as Pick<Phaser.Loader.LoaderPlugin, 'image'>;
Phaser.Loader.FileTypesManager.install(types as Phaser.Loader.LoaderPlugin);
const loadImage = types.image;
/** Un sprite no ha llegado: se pide su copia guardada con la misma clave. */
function useCopy(this: Phaser.Loader.LoaderPlugin, file: Phaser.Loader.File) {
  if (file.type !== 'image' || !CARD_KEY.test(file.key) || file.url === PLACEHOLDER_SPRITE) return;
  const copy = offlineSprite(String(file.url));
  // Un 404 es que ese dibujo no existe; lo demás, que no hay red o el servidor no responde
  if (copy && (file.xhrLoader as XMLHttpRequest | null)?.status !== 404) markOffline();
  loadImage.call(this, file.key, copy ?? PLACEHOLDER_SPRITE);
}

Phaser.Loader.FileTypesManager.register('image', function (this: Phaser.Loader.LoaderPlugin, ...args: Parameters<typeof loadImage>) {
  // Se mira cada vez: al cerrarse una pantalla, Phaser quita los oyentes de su cargador, que es el mismo cuando vuelve
  const E = Phaser.Loader.Events.FILE_LOAD_ERROR;
  if (!this.listeners(E).includes(useCopy)) this.on(E, useCopy, this);
  return loadImage.apply(this, args);
});

// Si llega algo que no es una imagen (la página de entrada de un wifi, un fichero a medias), Phaser solo lo apunta en la consola y
// ese Pokémon se quedaba sin dibujo: se hace lo mismo que si no hubiera llegado
const imageFile = (Phaser.Loader.FileTypes as unknown as { ImageFile: { prototype: Phaser.Loader.File } }).ImageFile.prototype;
const { onProcessError } = imageFile;
imageFile.onProcessError = function (this: Phaser.Loader.File) {
  if (!CARD_KEY.test(this.key) || this.url === PLACEHOLDER_SPRITE) return onProcessError.call(this);
  this.state = Phaser.Loader.FILE_ERRORED;
  this.loader.queue.delete(this);
  useCopy.call(this.loader, this);
  this.loader.fileProcessComplete(this);
};
