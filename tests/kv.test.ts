import { describe, expect, it } from 'vitest';
import { initKv, kv } from '../src/kv';
import { loadSave, writeSave, freshSave } from '../src/storage';
import { fakeNative, mem, memStorage, throwingStorage, useStorage } from './helpers';

describe('kv on the web', () => {
  it('passes straight through to localStorage', async () => {
    await initKv(); // not a native platform: nothing to load
    expect(kv.set('infinite-shikaku:a', '1')).toBe(true);
    expect(mem.get('infinite-shikaku:a')).toBe('1');
    expect(kv.get('infinite-shikaku:a')).toBe('1');
    expect(kv.keys()).toEqual(['infinite-shikaku:a']);
    kv.remove('infinite-shikaku:a');
    expect(mem.size).toBe(0);
    await expect(kv.flush()).resolves.toBeUndefined();
  });

  it('keeps the game running when localStorage throws (private mode, full quota)', () => {
    useStorage(throwingStorage());
    expect(kv.get('infinite-shikaku:a')).toBeNull();
    expect(kv.set('infinite-shikaku:a', '1')).toBe(false);
    expect(() => kv.remove('infinite-shikaku:a')).not.toThrow();
    expect(kv.keys()).toEqual([]);
    // and the save layer on top reports failure instead of crashing
    expect(writeSave(freshSave('journey'))).toBe(false);
    expect(loadSave('journey')).toBeNull();
  });

  it('keeps the game running when localStorage does not exist at all', () => {
    useStorage(undefined);
    expect(kv.get('infinite-shikaku:a')).toBeNull();
    expect(kv.set('infinite-shikaku:a', '1')).toBe(false);
    expect(kv.keys()).toEqual([]);
  });
});

describe('kv in the native app', () => {
  it('preloads game keys, reads synchronously and writes through', async () => {
    const ls = memStorage();
    useStorage(ls);
    const { store, data, calls } = fakeNative({
      'infinite-shikaku:save': '{"x":1}',
      'infinite-shikaku:schema': 'a1',
      'other-app:key': 'nope',
    });
    await initKv(store);
    // only game keys are loaded, and reads never touch localStorage
    expect(kv.keys().sort()).toEqual(['infinite-shikaku:save', 'infinite-shikaku:schema']);
    expect(kv.get('infinite-shikaku:save')).toBe('{"x":1}');
    expect(kv.get('other-app:key')).toBeNull();

    // a write is visible at once, and reaches native storage after flush
    kv.set('infinite-shikaku:save', '{"x":2}');
    expect(kv.get('infinite-shikaku:save')).toBe('{"x":2}');
    kv.remove('infinite-shikaku:schema');
    expect(kv.get('infinite-shikaku:schema')).toBeNull();
    await kv.flush();
    expect(data.get('infinite-shikaku:save')).toBe('{"x":2}');
    expect(data.has('infinite-shikaku:schema')).toBe(false);
    expect(ls.length).toBe(0);
    expect(calls).toEqual(['set infinite-shikaku:save', 'remove infinite-shikaku:schema']);
  });

  it('coalesces rapid writes to the newest value per key', async () => {
    const { store, data, calls } = fakeNative();
    await initKv(store);
    for (let i = 0; i < 50; i++) kv.set('infinite-shikaku:save', String(i));
    await kv.flush();
    expect(data.get('infinite-shikaku:save')).toBe('49');
    expect(calls.length).toBe(1);
  });

  it('a set then a remove of the same key reaches native storage as one remove', async () => {
    const { store, data, calls } = fakeNative({ 'infinite-shikaku:save': 'old' });
    await initKv(store);
    kv.set('infinite-shikaku:save', 'new');
    kv.remove('infinite-shikaku:save');
    await kv.flush();
    expect(calls).toEqual(['remove infinite-shikaku:save']);
    expect(data.has('infinite-shikaku:save')).toBe(false);
  });

  it('a failed native write is retried by the next write of that key', async () => {
    const { store, data, calls, failNext } = fakeNative();
    await initKv(store);
    failNext();
    kv.set('infinite-shikaku:save', 'lost');
    await kv.flush();
    expect(data.has('infinite-shikaku:save')).toBe(false);
    // memory still has it, so the game keeps reading the newest value
    expect(kv.get('infinite-shikaku:save')).toBe('lost');
    kv.set('infinite-shikaku:save', 'kept');
    await kv.flush();
    expect(data.get('infinite-shikaku:save')).toBe('kept');
    expect(calls).toEqual(['set infinite-shikaku:save', 'set infinite-shikaku:save']);
  });

  it('writes made while a flush is draining are not lost', async () => {
    const { store, data } = fakeNative();
    await initKv(store);
    kv.set('infinite-shikaku:a', '1');
    const first = kv.flush();
    kv.set('infinite-shikaku:b', '2');
    await first;
    await kv.flush();
    expect(Object.fromEntries(data)).toEqual({ 'infinite-shikaku:a': '1', 'infinite-shikaku:b': '2' });
  });
});
