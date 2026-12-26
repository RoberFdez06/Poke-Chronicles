import { defineConfig, type Plugin } from 'vite';

/**
 * El título y Phaser se piden desde main.ts con `import()`: sin esto, el navegador no sabría que hacen falta hasta
 * ejecutarlo. Se anuncian en index.html para que lleguen a la vez que él.
 */
const announceTitle = (): Plugin => ({
  name: 'anunciar-titulo',
  transformIndexHtml: {
    order: 'post',
    handler(_html, { bundle }) {
      const chunks = Object.values(bundle ?? {}).flatMap((c) => (c.type === 'chunk' ? [c] : []));
      const start = chunks.find((c) => c.moduleIds.some((id) => id.endsWith('/boot/startGame.ts')));
      if (!start) return [];
      const files = new Set<string>();
      const add = (name: string) => {
        if (files.has(name)) return;
        files.add(name);
        chunks.find((c) => c.fileName === name)?.imports.forEach(add);
      };
      add(start.fileName);
      const entry = chunks.find((c) => c.isEntry)?.fileName;
      return [...files].filter((f) => f !== entry).map((f) => ({ tag: 'link', attrs: { rel: 'modulepreload', crossorigin: true, href: `./${f}` }, injectTo: 'head' as const }));
    },
  },
});

// Rutas relativas: la web funciona igual en la raíz de un dominio y en https://usuario.github.io/Poke-Chronicles/
export default defineConfig({
  base: './',
  // Phaser sin Matter (el juego solo usa la física arcade) y ya comprimido por ellos, que lo dejan más pequeño
  resolve: { alias: [{ find: /^phaser$/, replacement: 'phaser/dist/phaser-arcade-physics.min.js' }] },
  plugins: [announceTitle()],
  build: {
    rollupOptions: {
      output: {
        // Phaser, en su fichero: no cambia entre versiones del juego y el navegador lo aprovecha
        manualChunks: (id) => (/node_modules\/phaser\//.test(id) || id.includes('commonjsHelpers') ? 'phaser' : undefined),
      },
    },
  },
});
