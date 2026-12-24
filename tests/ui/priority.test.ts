import { afterEach, expect, it, vi } from 'vitest';
import { loadStops, saveStops } from '../../src/ui/priority';

afterEach(() => { vi.unstubAllGlobals(); });

it('keeps valid priority stops once and ignores unknown saved values', () => {
  let value: string | null = null;
  vi.stubGlobal('localStorage', {
    getItem: () => value,
    setItem: (_key: string, next: string) => { value = next; },
  });
  expect(loadStops()).toEqual([]);
  value = 'block,unknown,block';
  expect(loadStops()).toEqual(['block']);
  expect(saveStops(['draw', 'end'])).toBe(true);
  expect(loadStops()).toEqual(['draw', 'end']);
  expect(saveStops([])).toBe(true);
  expect(loadStops()).toEqual([]);
});

it('can start a game without persistent storage', () => {
  const denied = () => { throw new Error('Storage blocked'); };
  vi.stubGlobal('localStorage', { getItem: denied, setItem: denied });
  expect(loadStops()).toEqual([]);
  expect(saveStops(['upkeep'])).toBe(false);
});
