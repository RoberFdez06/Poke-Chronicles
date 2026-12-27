// Lo primero que se ejecuta: poco código, para pedir ya la fuente y saber si hay sesión mientras llegan Phaser y el título
// (boot/startGame.ts). Las demás pantallas vienen por detrás con el título ya pintado (boot/lateScenes.ts).
import { loadThemeFont } from './ui/theme';
import { initAccount, warmAccount } from './net/cloud';
import { Ahead } from './boot/ahead';

// T42: caché persistente de PokeAPI, sprites y gritos (sirve lo ya visto al instante y sin conexión)
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => void navigator.serviceWorker.register('sw.js').catch(() => undefined));
}

// La fuente pixel se carga antes de pintar el título (Phaser no espera a las fuentes al dibujar texto). A la vez se
// decide dónde se guarda (T45): invitado (memoria), cuenta (nube) o pruebas (navegador).
const font = loadThemeFont();
const account = initAccount();
const ahead = new Ahead();

void import('./boot/startGame').then(({ startGame }) =>
  startGame({
    font,
    account,
    ahead,
    // Firebase, lo último: solo hace falta si un invitado abre la pantalla Cuenta. Si dijera que sí había sesión, se
    // vuelve a cargar esperándola, pero solo si nadie ha empezado (si no, la próxima vez)
    settled: (untouched) => void warmAccount().then((session) => session && untouched() && location.reload()),
  }),
);
