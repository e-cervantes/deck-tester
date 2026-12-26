/** Two-player games (Commander 1v1): what differs from a game with more players. Comprehensive Rules of 6 November 2026. */
import { describe, expect, it } from 'vitest';
import { applyAction, checkInvariants, createGame, legalActions, mulliganCost, randomBot, replayGame, runGame, type Action, type GameConfig, type GameState } from '../../src/engine';
import { basic, creature } from '../helpers/scenario';

const cfg = (seats: number, extra: Partial<GameConfig> = {}): GameConfig => ({
  seed: 7,
  decks: Array.from({ length: seats }, () => Array.from({ length: 60 }, (_, i) => (i % 5 < 2 ? basic('G') : creature(`Bear ${i}`, 2, 2, { cost: { generic: (i % 5) + 1 } })))),
  ...extra,
});
const all = (seats: number) => Array.from({ length: seats }, (_, i) => i);
const keepAll = (s: GameState): GameState => {
  while (s.mulligan) s = applyAction(s, legalActions(s)[0]!);
  return s;
};

describe('two-player games', () => {
  it('103.8a: the player who goes first skips the draw step of their first turn, the other one does not', () => {
    let s = keepAll(createGame(cfg(2, { chooseMulligan: [0, 1] })));
    const first = s.active;
    expect(s.players[first]!.hand).toHaveLength(7);
    const other = 1 - first;
    while (s.active === first) s = applyAction(s, legalActions(s).find((a) => a.type === 'PassPriority' || a.type === 'DoneAttacking') ?? legalActions(s)[0]!);
    while (s.window === 'upkeep') s = applyAction(s, { type: 'PassPriority' });
    expect(s.active).toBe(other);
    expect(s.players[other]!.hand).toHaveLength(8);
  });

  it('103.8c: with more than two players nobody skips a draw', () => {
    for (const seats of [3, 4]) {
      const s = keepAll(createGame(cfg(seats, { chooseMulligan: all(seats) })));
      expect(s.players[s.active]!.hand).toHaveLength(8);
    }
  });

  it('100.1b, 103.8c: a game that began with three players has no skip after one of them has lost', () => {
    let s = keepAll(createGame(cfg(3, { chooseMulligan: all(3) })));
    const next = (s.active + 1) % 3;
    s = structuredClone(s);
    s.players[(s.active + 2) % 3]!.life = 0;
    while (s.active !== next) s = applyAction(s, legalActions(s).find((a) => a.type === 'PassPriority' || a.type === 'DoneAttacking') ?? legalActions(s)[0]!);
    expect(s.players[next]!.hand).toHaveLength(8);
  });

  it('103.5, 103.5c: no mulligan is free, so each one puts a card on the bottom', () => {
    let s = createGame(cfg(2, { chooseMulligan: [0] }));
    expect([mulliganCost(s, 0), mulliganCost(s, 1), mulliganCost(s, 2)]).toEqual([0, 1, 2]);
    s = applyAction(s, { type: 'Mulligan' });
    expect(s.players[0]!.hand).toHaveLength(7);
    s = applyAction(s, { type: 'Keep' });
    expect(s.mulligan?.putBack).toBe(1);
    const back = legalActions(s)[2] as Extract<Action, { type: 'PutBack' }>;
    s = applyAction(s, back);
    checkInvariants(s);
    expect(s.mulligan).toBeNull();
    expect(s.players[0]!.library[0]).toBe(back.id);
  });

  it('103.5c: with four players the first mulligan stays free', () => {
    const s = createGame(cfg(4, { chooseMulligan: [0] }));
    expect([mulliganCost(s, 1), mulliganCost(s, 2)]).toEqual([0, 1]);
  });

  it("103.5: a bot's automatic redraw costs a card too", () => {
    const sizes = new Set<number>();
    for (let seed = 1; seed <= 60; seed++) {
      const two = createGame(cfg(2, { seed, chooseMulligan: [0] }));
      const plain = createGame(cfg(2, { seed, chooseMulligan: [0], autoMulligan: false }));
      checkInvariants(two);
      const lands = plain.players[1]!.hand.filter((id) => plain.objects[id]!.def.type === 'land').length;
      const n = two.players[1]!.hand.length;
      sizes.add(n);
      expect(n === 7).toBe(lands >= 2 && lands <= 5);
    }
    expect(sizes.has(6)).toBe(true);
  });

  it('903.7, 903.10a: 40 life, and games finish and replay the same', () => {
    for (let seed = 1; seed <= 3; seed++) {
      const c = cfg(2, { seed });
      expect(createGame(c).players.map((p) => p.life)).toEqual([40, 40]);
      const r = runGame(c, [randomBot(seed), randomBot(seed + 1)], { onStep: checkInvariants });
      expect(['won', 'draw']).toContain(r.outcome);
      expect(replayGame(c, r.actions)).toEqual(r.state);
    }
  });
});

describe('conceding', () => {
  it('104.3a, 104.2a: a player may concede whoever decides, and the other one wins', () => {
    for (const seat of [0, 1]) {
      const s = keepAll(createGame(cfg(2, { chooseMulligan: [0, 1] })));
      expect(legalActions(s).some((a) => a.type === 'Concede')).toBe(false);
      const over = applyAction(s, { type: 'Concede', seat });
      checkInvariants(over);
      expect(over).toMatchObject({ status: 'won', winner: 1 - seat });
      expect(() => applyAction(over, { type: 'Concede', seat })).toThrow('Game is over');
    }
    // During the mulligans too.
    expect(applyAction(createGame(cfg(2, { chooseMulligan: [0, 1] })), { type: 'Concede', seat: 1 })).toMatchObject({ status: 'won', winner: 0, mulligan: null });
  });

  it('is refused while more than two players are left (not built, see docs/rules-gaps.md)', () => {
    expect(() => applyAction(createGame(cfg(3)), { type: 'Concede', seat: 0 })).toThrow('Illegal action');
  });
});
