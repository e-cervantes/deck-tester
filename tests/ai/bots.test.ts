import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { makeBot } from '../../src/ai';
import { buildDeck, deckCoverage, type CardLibrary, type DeckEntry } from '../../src/data/library';
import {
  applyAction,
  checkInvariants,
  cloneState,
  createGame,
  legalActions,
  makeTestCommander,
  makeTestDeck,
  replayGame,
  runGame,
  type Bot,
  type GameConfig,
} from '../../src/engine';

const syntheticCfg = (seed: number): GameConfig => {
  const cols = [['R', 'G'], ['U', 'B'], ['W', 'U'], ['B', 'R']] as const;
  return {
    seed,
    decks: [0, 1, 2, 3].map((i) => makeTestDeck(seed * 4 + i, 99, [...cols[i]!])),
    commanders: [0, 1, 2, 3].map((i) => makeTestCommander(seed + i, [...cols[i]!])),
  };
};

describe('heuristic bots', () => {
  it('finish games, keep invariants and replay exactly', () => {
    for (let g = 0; g < 12; g++) {
      const cfg = syntheticCfg(300 + g);
      const bots = [1, 2, 1, 2].map((l, i) => makeBot(l as 1 | 2, g * 4 + i));
      const r = runGame(cfg, bots, { onStep: checkInvariants, maxTurns: 300 });
      expect(r.outcome).not.toBe('timeout');
      expect(JSON.stringify(replayGame(cfg, r.actions))).toBe(JSON.stringify(r.state));
    }
  }, 60_000);

  it('beat random bots clearly', () => {
    let heuristicWins = 0;
    let games = 0;
    for (let g = 0; g < 40; g++) {
      const cfg = syntheticCfg(900 + g);
      // Rotate which seat is the heuristic bot so deck and seat bias cancel out.
      const seat = g % 4;
      const bots = [0, 1, 2, 3].map((i) => makeBot(i === seat ? 1 : 0, g * 4 + i));
      const r = runGame(cfg, bots, { maxTurns: 300 });
      games++;
      if (r.outcome === 'won' && r.state.winner === seat) heuristicWins++;
    }
    // Fair share is 25%; a competent bot should be well above it.
    expect(heuristicWins / games).toBeGreaterThan(0.4);
  }, 120_000);

  it('only uses public information: scrambling opponents hands and libraries changes nothing', () => {
    for (let g = 0; g < 8; g++) {
      const cfg = syntheticCfg(40 + g);
      const bot = makeBot(2, 1);
      let s = createGame(cfg);
      let steps = 0;
      const rival = makeBot(1, 2);
      while (s.status === 'playing' && steps++ < 400) {
        const legal = legalActions(s);
        const seat = s.decider;
        const real = bot(s, legal);
        // Replace every opponent hand/library object's definition with a plain filler.
        const scrambled = cloneState(s);
        for (const p of scrambled.players) {
          if (p.id === seat) continue;
          for (const id of [...p.hand, ...p.library]) {
            scrambled.objects[id] = { ...scrambled.objects[id]!, def: { ...scrambled.objects[id]!.def, name: 'X', type: 'land', cost: { generic: 0 }, power: 0, toughness: 0, spell: undefined, triggers: undefined, mana: { colors: ['G'], amount: 1 } } };
          }
        }
        expect(bot(scrambled, legalActions(scrambled))).toEqual(real);
        // Seat 0 follows the bot under test; the others use a different bot to vary the states explored.
        s = applyAction(s, seat === 0 ? real : (rival as Bot)(s, legal), { validate: false });
      }
    }
  }, 60_000);
});

const have = existsSync('public/data/decks.json');
(have ? describe : describe.skip)('bots on fully supported precons', () => {
  it('play a four-deck pod to a result', () => {
    const lib: CardLibrary = JSON.parse(readFileSync('public/data/cards.json', 'utf8'));
    const decks: DeckEntry[] = JSON.parse(readFileSync('public/data/decks.json', 'utf8'));
    const pod = decks.filter((d) => deckCoverage(d, lib).fully).slice(0, 4).map((d) => buildDeck(d, lib));
    const cfg = { seed: 5, decks: pod.map((b) => b.cards), commanders: pod.map((b) => b.commander) };
    const r = runGame(cfg, [1, 1, 2, 2].map((l, i) => makeBot(l as 1 | 2, i)), { onStep: checkInvariants, maxTurns: 300 });
    expect(r.outcome).not.toBe('timeout');
  }, 60_000);
});
