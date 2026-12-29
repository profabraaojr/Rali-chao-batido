import { defineConfig } from 'vitest/config';
import pkg from './package.json' with { type: 'json' };

export default defineConfig({
  // Relative URLs let the same build run from any folder, including GitHub Pages.
  base: './',
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  // Rapier embeds its WebAssembly in the script, hence the large chunk.
  build: {
    target: 'es2023',
    chunkSizeWarningLimit: 6000,
    // The editor is a separate page. The game never loads its code.
    rolldownOptions: { input: ['index.html', 'editor/index.html'] },
  },
  test: { include: ['tests/unit/**/*.test.ts'] },
});
