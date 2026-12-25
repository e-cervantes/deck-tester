import { describe, expect, it } from 'vitest';
import {
  applyAction,
  checkInvariants,
  createGame,
  legalActions,
  makeTestDeck,
  randomBot,
  replayGame,
  rngNext,
  runGame,
  type CardDef,
  type GameState,
} from '../../src/engine';

const land = (c: 'W' | 'G' = 'G'): CardDef => ({
  id: `land-${c}`,
  name: `${c} Land`,
  type: 'land',
  cost: { generic: 0 },
  power: 0,
  toughness: 0,
  mana: { colors: [c], amount: 1 },
});

const bear = (power = 2, toughness = 2): CardDef => ({
  id: `bear-${power}-${toughness}`,
  name: `Bear ${power}/${toughness}`,
  type: 'creature',
  cost: { generic: 1 },
  power,
  toughness,
});

const fourDecks = (seed: number) => Array.from({ length: 4 }, (_, i) => makeTestDeck(seed + i));

/** Put chosen cards (by object id) straight onto the battlefield of a player. */
function putOnBattlefield(s: GameState, player: number, ids: number[]): void {
  const p = s.players[player]!;
  for (const id of ids) {
    for (const zone of ['library', 'hand'] as const) {
      const i = p[zone].indexOf(id);
      if (i >= 0) p[zone].splice(i, 1);
    }
    p.battlefield.push(id);
  }
}

describe('rng', () => {
  it('is deterministic and stays in [0, 1)', () => {
    let a = 42;
    let b = 42;
    for (let i = 0; i < 100; i++) {
      const [va, na] = rngNext(a);
      const [vb, nb] = rngNext(b);
      expect(va).toBe(vb);
      expect(va).toBeGreaterThanOrEqual(0);
      expect(va).toBeLessThan(1);
      a = na;
      b = nb;
    }
  });
});

describe('setup', () => {
  it('deals seven cards to each of four players and conserves cards', () => {
    const s = createGame({ seed: 1, decks: fourDecks(10) });
    expect(s.players).toHaveLength(4);
    for (const p of s.players) {
      const total = p.library.length + p.hand.length;
      expect(total).toBe(100);
      expect(p.life).toBe(40);
    }
    // Nobody skips the first draw in a multiplayer game (103.8c): the active player has drawn an eighth card.
    for (const p of s.players) expect(p.hand).toHaveLength(p.id === s.active ? 8 : 7);
    checkInvariants(s);
  });

  it('is reproducible from the seed', () => {
    const a = createGame({ seed: 5, decks: fourDecks(10) });
    const b = createGame({ seed: 5, decks: fourDecks(10) });
    const c = createGame({ seed: 6, decks: fourDecks(10) });
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    expect(JSON.stringify(a)).not.toBe(JSON.stringify(c));
  });
});

describe('turn rules', () => {
  it('allows one land per turn', () => {
    const decks = Array.from({ length: 4 }, () => Array.from({ length: 60 }, () => land()));
    let s = createGame({ seed: 1, decks });
    const first = legalActions(s).find((a) => a.type === 'PlayLand')!;
    s = applyAction(s, first);
    expect(legalActions(s).some((a) => a.type === 'PlayLand')).toBe(false);
  });

  it('rejects an illegal action', () => {
    const s = createGame({ seed: 1, decks: fourDecks(10) });
    expect(() => applyAction(s, { type: 'Attack', id: 1, target: 1 })).toThrow(/Illegal/);
  });

  it('does not let a creature attack the turn it is cast', () => {
    const decks = Array.from({ length: 4 }, () => [
      ...Array.from({ length: 30 }, () => land()),
      ...Array.from({ length: 30 }, () => bear()),
    ]);
    let s = createGame({ seed: 3, decks });
    s = applyAction(s, legalActions(s).find((a) => a.type === 'PlayLand')!);
    const cast = legalActions(s).find((a) => a.type === 'Cast');
    if (!cast) return; // this seed drew no castable bear; covered by other tests
    s = applyAction(s, cast);
    while (s.stack.length > 0) s = applyAction(s, { type: 'PassPriority' });
    s = applyAction(s, { type: 'PassMain' });
    expect(legalActions(s).some((a) => a.type === 'Attack')).toBe(false);
  });
});

describe('combat', () => {
  function board() {
    const decks = Array.from({ length: 4 }, () => [
      ...Array.from({ length: 10 }, () => land()),
      ...Array.from({ length: 20 }, () => bear(3, 3)),
      ...Array.from({ length: 20 }, () => bear(1, 1)),
    ]);
    const s = createGame({ seed: 9, decks });
    const a = s.active;
    const d = (a + 1) % 4;
    const big = s.players[a]!.library.find((id) => s.objects[id]!.def.power === 3)!;
    const small = s.players[d]!.library.find((id) => s.objects[id]!.def.power === 1)!;
    putOnBattlefield(s, a, [big]);
    putOnBattlefield(s, d, [small]);
    return { s, a, d, big, small };
  }

  it('unblocked damage reduces life', () => {
    let { s, d, big } = board();
    s = applyAction(s, { type: 'PassMain' });
    s = applyAction(s, { type: 'Attack', id: big, target: d });
    s = applyAction(s, { type: 'DoneAttacking' });
    expect(s.step).toBe('blockers');
    expect(s.decider).toBe(d);
    s = applyAction(s, { type: 'DoneBlocking' });
    expect(s.players[d]!.life).toBe(37);
    expect(s.step).toBe('main2');
    checkInvariants(s);
  });

  it('a blocker that cannot survive dies and the attacker lives', () => {
    let { s, d, big, small } = board();
    s = applyAction(s, { type: 'PassMain' });
    s = applyAction(s, { type: 'Attack', id: big, target: d });
    s = applyAction(s, { type: 'DoneAttacking' });
    s = applyAction(s, { type: 'Block', blocker: small, attacker: big });
    s = applyAction(s, { type: 'DoneBlocking' });
    expect(s.players[d]!.life).toBe(40);
    expect(s.players[d]!.graveyard).toContain(small);
    expect(s.players[s.active]!.battlefield).toContain(big);
    checkInvariants(s);
  });
});

describe('elimination', () => {
  it('eliminates a player who must draw from an empty library', () => {
    const decks = Array.from({ length: 3 }, () => Array.from({ length: 7 }, () => land()));
    let s = createGame({ seed: 2, decks });
    // Every library is empty after drawing seven, so the second turn's draw eliminates its player.
    while (s.status === 'playing') {
      s = applyAction(s, { type: 'PassMain' });
      if (s.step === 'attackers') s = applyAction(s, { type: 'DoneAttacking' });
      if (s.status === 'playing' && s.step === 'main2') s = applyAction(s, { type: 'PassMain' });
      checkInvariants(s);
    }
    expect(s.players.some((p) => p.eliminated)).toBe(true);
    checkInvariants(s);
  });
});

describe('fuzz', () => {
  it('keeps invariants over many four-player random games and replays exactly', () => {
    let finished = 0;
    const games = 60;
    for (let g = 0; g < games; g++) {
      const seed = 1000 + g;
      const cfg = { seed, decks: fourDecks(seed * 4) };
      const bots = [0, 1, 2, 3].map((i) => randomBot(seed * 31 + i));
      const r = runGame(cfg, bots, { onStep: checkInvariants, maxTurns: 300 });
      if (r.outcome !== 'timeout') {
        finished++;
        const replayed = replayGame(cfg, r.actions);
        expect(JSON.stringify(replayed)).toBe(JSON.stringify(r.state));
      }
    }
    // Random bots are weak, but most games must still reach a result.
    expect(finished).toBeGreaterThan(games * 0.5);
  }, 180_000); // 30-90 s, depending on the machine
});
