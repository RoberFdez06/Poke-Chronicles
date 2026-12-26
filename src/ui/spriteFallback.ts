// Sin conexión (T42): si el sprite de la ficha de un Pokémon no llega de PokeAPI, se usa con la misma clave el del paquete de
// public/data/offline/ y, si no está allí, la Poké Ball genérica. Vale para todas las escenas, con importarlo una vez antes
// de crear el juego. La Pokédex y la Defensa (que ponen un «?») y las megas (que se quedan con el de siempre) no lo usan.
import Phaser from 'phaser';
import { offlineSprite, PLACEHOLDER_SPRITE } from '../data/offline';
import { markOffline } from '../data/pokeapi';

type Loader = Phaser.Loader.LoaderPlugin & { savedCopies?: boolean };

/** Claves de los sprites que salen de una ficha (fetchPokemonCard). */
const CARD_KEY = /^(starter|foe|boss|title)-/;

// Phaser copia estas funciones en el cargador de cada escena: cambiar el prototipo de LoaderPlugin no sirve
const types = {} as Pick<Phaser.Loader.LoaderPlugin, 'image'>;
Phaser.Loader.FileTypesManager.install(types as Phaser.Loader.LoaderPlugin);
const loadImage = types.image;
Phaser.Loader.FileTypesManager.register('image', function (this: Loader, ...args: Parameters<typeof loadImage>) {
  if (!this.savedCopies) {
    this.savedCopies = true;
    this.on(Phaser.Loader.Events.FILE_LOAD_ERROR, (file: Phaser.Loader.File) => {
      if (file.type !== 'image' || !CARD_KEY.test(file.key) || file.url === PLACEHOLDER_SPRITE) return;
      const copy = offlineSprite(String(file.url));
      // Un 404 es que ese dibujo no existe; lo demás, que no hay red o el servidor no responde
      if (copy && (file.xhrLoader as XMLHttpRequest | null)?.status !== 404) markOffline();
      loadImage.call(this, file.key, copy ?? PLACEHOLDER_SPRITE);
    });
  }
  return loadImage.apply(this, args);
});
