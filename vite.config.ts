import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';

/** The app version, from package.json: stamped into storage and saves. */
const APP_VERSION: string = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')).version;

export default defineConfig({
  base: './',
  define: { __APP_VERSION__: JSON.stringify(APP_VERSION) },
  worker: { format: 'es' },
  test: {
    environment: 'node',
    setupFiles: ['tests/setup.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      // DOM, rendering and platform glue: covered by the browser suite (e2e/), not here
      exclude: ['src/main.ts', 'src/render.ts', 'src/scenes/raster.ts', 'src/art.ts', 'src/boot.ts', 'src/native.ts', 'src/audio/index.ts', 'src/gen.worker.ts', 'src/vendor/**', 'src/**/*.d.ts'],
      reporter: ['text-summary', 'text'],
      // a little under the measured values (96 / 95 / 97 / 96 %): fails on lost coverage, not on refactors
      thresholds: { statements: 94, branches: 92, functions: 94, lines: 94 },
    },
  },
} as any);
