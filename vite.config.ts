import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';

/** The app version, from package.json: stamped into storage and saves. */
const APP_VERSION: string = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')).version;

export default defineConfig({
  base: './',
  define: { __APP_VERSION__: JSON.stringify(APP_VERSION) },
  worker: { format: 'es' },
  test: { environment: 'node', setupFiles: ['tests/setup.ts'] },
} as any);
