// Lo primero que se ejecuta: poco código, para pedir ya la fuente y la cuenta mientras llegan Phaser y el título
// (boot/startGame.ts). Las demás pantallas vienen por detrás con el título ya pintado (boot/lateScenes.ts).
import { loadThemeFont } from './ui/theme';
import { initAccount } from './net/cloud';

// T42: caché persistente de PokeAPI, sprites y gritos (sirve lo ya visto al instante y sin conexión)
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => void navigator.serviceWorker.register('sw.js').catch(() => undefined));
}

// La fuente pixel se carga antes de pintar el título (Phaser no espera a las fuentes al dibujar texto). A la vez se
// decide dónde se guarda (T45): invitado (memoria), cuenta (nube) o pruebas (navegador).
const ready = Promise.all([loadThemeFont(), initAccount()]);

void import('./boot/startGame').then(({ startGame }) => startGame(ready));
