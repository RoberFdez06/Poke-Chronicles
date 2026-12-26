import { defineConfig } from 'vite';

// Rutas relativas: la web funciona igual en la raíz de un dominio y en https://usuario.github.io/Poke-Chronicles/
export default defineConfig({
  base: './',
  // Phaser sin Matter (el juego solo usa la física arcade) y ya comprimido por ellos, que lo dejan más pequeño
  resolve: { alias: [{ find: /^phaser$/, replacement: 'phaser/dist/phaser-arcade-physics.min.js' }] },
});
