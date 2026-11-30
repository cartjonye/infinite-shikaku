/**
 * Runs before every test file (vite.config.ts test.setupFiles), so storage exists
 * before src/storage.ts runs its import-time schema check. Each test then starts
 * from empty storage, the web kv backend and no cached profile.
 */
import { beforeEach, vi } from 'vitest';
import { storage } from './helpers';

(globalThis as any).localStorage = storage;

beforeEach(async () => {
  vi.useRealTimers();
  storage.clear();
  (globalThis as any).localStorage = storage;
  const [{ resetKvForTests }, { _resetProfileCache }] = await Promise.all([import('../src/kv'), import('../src/profile')]);
  resetKvForTests();
  _resetProfileCache();
});
