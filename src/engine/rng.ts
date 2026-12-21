/**
 * Seeded, serializable RNG (mulberry32). The whole generator state is one
 * 32-bit integer, so it can live inside the game state and replays are exact.
 */
export function rngNext(state: number): [value: number, nextState: number] {
  const a = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  const value = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return [value, a];
}

/** Small stateful wrapper, used by bots and test helpers (never by the engine state). */
export class Rng {
  constructor(public state: number) {}

  next(): number {
    const [v, n] = rngNext(this.state);
    this.state = n;
    return v;
  }

  int(maxExclusive: number): number {
    return Math.floor(this.next() * maxExclusive);
  }

  pick<T>(items: readonly T[]): T {
    return items[this.int(items.length)] as T;
  }
}

/** In-place Fisher-Yates shuffle driven by a `() => number` in [0, 1). */
export function shuffleInPlace<T>(items: T[], rand: () => number): void {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [items[i], items[j]] = [items[j] as T, items[i] as T];
  }
}
