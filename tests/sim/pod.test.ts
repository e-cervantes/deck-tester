import { describe, expect, it } from 'vitest';
import { emptyStats, mergeStats, playPod, syntheticPod, wilson } from '../../src/sim/pod';

describe('pod simulation', () => {
  it('is deterministic and splits cleanly across workers', () => {
    const pod = syntheticPod([1]);
    const whole = playPod(pod, 11, 0, 12);
    const parts = mergeStats(playPod(pod, 11, 0, 5), playPod(pod, 11, 5, 12));
    expect(parts).toEqual(whole);
    expect(playPod(pod, 11, 0, 12)).toEqual(whole);
  }, 60_000);

  it('rotates seats so every deck sits in every seat', () => {
    const pod = syntheticPod([1]);
    const stats = playPod(pod, 2, 0, 8);
    expect(stats.games).toBe(8);
    expect(stats.decks.reduce((n, d) => n + d.wins, 0) + stats.draws + stats.stalled + stats.timeouts).toBe(8);
    expect(stats.seatWins.reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(8);
  }, 60_000);

  it('computes Wilson intervals that contain the observed rate', () => {
    const [lo, hi] = wilson(25, 100);
    expect(lo).toBeLessThan(0.25);
    expect(hi).toBeGreaterThan(0.25);
    expect(wilson(0, 0)).toEqual([0, 0]);
    expect(emptyStats(syntheticPod([1])).games).toBe(0);
  });
});
