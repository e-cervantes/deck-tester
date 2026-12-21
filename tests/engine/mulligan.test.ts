import { describe, expect, it } from 'vitest';
import { applyAction, checkInvariants, createGame, legalActions, replayGame, type Action, type GameConfig } from '../../src/engine';
import { basic } from '../helpers/scenario';

const cfg = (): GameConfig => ({
  seed: 7,
  decks: Array.from({ length: 4 }, () => Array.from({ length: 60 }, (_, i) => basic((['W', 'U', 'G'] as const)[i % 3]))),
  chooseMulligan: [0],
});

describe('opening hand mulligan', () => {
  it('waits for the choosing seat before the first turn; Keep starts the game', () => {
    const s = createGame(cfg());
    expect(s.mulligan).not.toBeNull();
    expect(s.decider).toBe(0);
    expect(s.players[0]!.hand).toHaveLength(7);
    expect(legalActions(s)).toEqual([{ type: 'Keep' }, { type: 'Mulligan' }]);
    const k = applyAction(s, { type: 'Keep' });
    checkInvariants(k);
    expect(k.mulligan).toBeNull();
    expect(k.players[0]!.hand).toHaveLength(7);
  });

  it('the first mulligan is free; each later one puts a card of your choice back', () => {
    let s = createGame(cfg());
    const first = [...s.players[0]!.hand];
    s = applyAction(s, { type: 'Mulligan' });
    expect(s.players[0]!.hand).toHaveLength(7);
    expect(s.players[0]!.hand).not.toEqual(first);
    s = applyAction(s, { type: 'Mulligan' });
    s = applyAction(s, { type: 'Mulligan' });
    s = applyAction(s, { type: 'Keep' });
    expect(s.mulligan?.putBack).toBe(2);
    expect(legalActions(s).every((a) => a.type === 'PutBack')).toBe(true);
    const back = s.players[0]!.hand[0]!;
    s = applyAction(s, { type: 'PutBack', id: back });
    s = applyAction(s, legalActions(s)[0]!);
    checkInvariants(s);
    expect(s.mulligan).toBeNull();
    expect(s.players[0]!.hand.length).toBeLessThanOrEqual(6);
    expect(s.players[0]!.library).toContain(back);
  });

  it('mulligan choices replay to the same game', () => {
    const actions: Action[] = [{ type: 'Mulligan' }, { type: 'Mulligan' }, { type: 'Keep' }];
    let s = createGame(cfg());
    for (const a of actions) s = applyAction(s, a);
    const put: Action = legalActions(s)[3]!;
    s = applyAction(s, put);
    expect(replayGame(cfg(), [...actions, put])).toEqual(s);
  });
});
