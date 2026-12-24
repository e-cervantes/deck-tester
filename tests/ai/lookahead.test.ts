import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { makeBot } from '../../src/ai';
import { visibleTo } from '../../src/ai/lookahead';
import { buildDeck, type CardLibrary, type DeckEntry } from '../../src/data/library';
import { applyAction, checkInvariants, cloneState, createGame, legalActions, makeTestCommander, makeTestDeck, replayGame, runGame, type GameConfig, type GameState } from '../../src/engine';
import { Session } from '../../src/ui/session';
import { act, blankGame, creature, give } from '../helpers/scenario';

const syntheticCfg = (seed: number): GameConfig => {
  const cols = [['R', 'G'], ['U', 'B'], ['W', 'U'], ['B', 'R']] as const;
  return {
    seed,
    decks: [0, 1, 2, 3].map((i) => makeTestDeck(seed * 4 + i, 99, [...cols[i]!])),
    commanders: [0, 1, 2, 3].map((i) => makeTestCommander(seed + i, [...cols[i]!])),
  };
};
const expert = makeBot(3, 1);
const think = (s: GameState) => expert(s, legalActions(s));

/** Everything `seat` can't see, changed: other hands and libraries, its own library order, and the game's random numbers. */
function scramble(s: GameState, seat: number): GameState {
  const c = cloneState(s);
  c.rngState = (c.rngState ^ 0x5bd1e995) | 0;
  c.seed += 1000;
  // A search or a scry shows the player those cards.
  if (!c.searchAsks.length && !c.scryAsks.length && !c.upToAsks.length) c.players[seat]!.library.reverse();
  for (const p of c.players) {
    if (p.id === seat) continue;
    for (const id of [...p.hand, ...p.library]) {
      const o = c.objects[id]!;
      c.objects[id] = { ...o, def: { ...o.def, name: 'X', type: 'land', cost: { generic: 0 }, power: 0, toughness: 0, spell: undefined, triggers: undefined, mana: { colors: ['G'], amount: 1 } } };
    }
  }
  return c;
}

describe('level 3 lookahead bot', () => {
  it('uses public information only, leaves the game alone and always answers the same', () => {
    let decisions = 0;
    let differs = 0;
    for (let g = 0; g < 4; g++) {
      let s = createGame(syntheticCfg(60 + g));
      const rival = makeBot(2, 2);
      for (let n = 0; n < 260 && s.status === 'playing'; n++) {
        const legal = legalActions(s);
        const simple = rival(s, legal);
        let a = simple;
        if (s.decider === 0) {
          const before = JSON.stringify(s);
          a = expert(s, legal);
          expect(JSON.stringify(s)).toBe(before);
          expect(legal).toContainEqual(a);
          expect(think(scramble(s, 0))).toEqual(a);
          decisions++;
          if (JSON.stringify(a) !== JSON.stringify(simple)) differs++;
        }
        s = applyAction(s, a, { validate: false });
      }
    }
    expect(decisions).toBeGreaterThan(100);
    // It has a mind of its own.
    expect(differs).toBeGreaterThan(0);
  }, 120_000);

  it('makes up what it cannot see', () => {
    const s = createGame(syntheticCfg(7));
    const v = visibleTo(s, 1);
    for (const p of v.players) {
      expect(p.hand).toHaveLength(s.players[p.id]!.hand.length);
      const names = [...p.hand, ...p.library].map((id) => v.objects[id]!.def.name);
      if (p.id === 1) expect(p.hand.map((id) => v.objects[id]!.def)).toEqual(p.hand.map((id) => s.objects[id]!.def));
      else expect(names.every((n) => n.startsWith('Unknown'))).toBe(true);
    }
    expect(v.players[1]!.library).not.toEqual(s.players[1]!.library);
    expect([...v.players[1]!.library].sort()).toEqual([...s.players[1]!.library].sort());
    expect(v.rngState).not.toBe(s.rngState);
  });

  it('finishes games that replay exactly', () => {
    for (let g = 0; g < 2; g++) {
      const cfg = syntheticCfg(410 + g);
      const r = runGame(cfg, [3, 2, 3, 1].map((l, i) => makeBot(l as 1 | 2 | 3, i)), { onStep: checkInvariants, maxTurns: 300 });
      expect(r.outcome).not.toBe('timeout');
      expect(JSON.stringify(replayGame(cfg, r.actions))).toBe(JSON.stringify(r.state));
    }
  }, 120_000);

  it('keeps enough blockers home when attacking would lose the game', () => {
    let s = blankGame();
    s.players[0]!.life = 5;
    for (let k = 0; k < 2; k++) give(s, 0, creature(`Ogre ${k}`, 4, 4), 'battlefield');
    // Tapped, so nothing blocks now; they untap before they attack.
    for (let k = 0; k < 2; k++) s.objects[give(s, 1, creature(`Giant ${k}`, 5, 3), 'battlefield')]!.tapped = true;
    s = act(s, { type: 'PassMain' });
    expect(s.step).toBe('attackers');
    // The simpler bot keeps one creature home; the two Giants then swing back for the win.
    expect(makeBot(2, 1)(s, legalActions(s))).toMatchObject({ type: 'Attack' });
    expect(think(s)).toEqual({ type: 'DoneAttacking' });
  });

  it('takes the win when it is there', () => {
    let s = blankGame();
    for (const q of [2, 3]) {
      s.players[q]!.eliminated = true;
    }
    s.players[0]!.life = 4;
    s.players[1]!.life = 4;
    const ogre = give(s, 0, creature('Ogre', 4, 4), 'battlefield');
    s = act(s, { type: 'PassMain' });
    expect(think(s)).toMatchObject({ type: 'Attack', id: ogre, target: 1 });
  });
});

const have = existsSync('public/data/decks.json');
(have ? describe : describe.skip)('level 3 on fully supported precons', () => {
  it('thinks in slices at the table, and plays the same game', async () => {
    const cards: CardLibrary = JSON.parse(readFileSync('public/data/cards.json', 'utf8'));
    const decks: DeckEntry[] = JSON.parse(readFileSync('public/data/decks.json', 'utf8'));
    const start = () => Session.resume({ v: 1, seed: 3, level: 3, decks: Array(4).fill('ReignOfDragons_FDC'), actions: [] }, cards, decks);
    const [a, b] = [start(), start()];
    const human = makeBot(1, 1);
    let pauses = 0;
    for (let n = 0; n < 160 && a.state.status === 'playing'; n++) {
      if (a.state.decider === 0) {
        const mine = a.autoAction() ?? human(a.state, a.legal());
        a.apply(mine);
        b.apply(mine);
      } else {
        a.botStep();
        expect(await b.botThink(async () => void pauses++)).toBe(true);
      }
    }
    expect(b.actions).toEqual(a.actions);
    expect(pauses).toBeGreaterThan(50);
  }, 120_000);

  it('plays nothing when the player leaves while it thinks', async () => {
    const cards: CardLibrary = JSON.parse(readFileSync('public/data/cards.json', 'utf8'));
    const decks: DeckEntry[] = JSON.parse(readFileSync('public/data/decks.json', 'utf8'));
    const s = Session.resume({ v: 1, seed: 3, level: 3, decks: Array(4).fill('ReignOfDragons_FDC'), actions: [] }, cards, decks);
    const human = makeBot(1, 1);
    for (let n = 0; n < 400; n++) {
      if (s.state.decider === 0) s.apply(s.autoAction() ?? human(s.state, s.legal()));
      else {
        const before = s.actions.length;
        if (!(await s.botThink(async () => {}, () => true))) {
          expect(s.actions).toHaveLength(before);
          return;
        }
      }
    }
    throw new Error('no bot had to think');
  }, 60_000);

  it('plays real cards without breaking the game', () => {
    const lib: CardLibrary = JSON.parse(readFileSync('public/data/cards.json', 'utf8'));
    const decks: DeckEntry[] = JSON.parse(readFileSync('public/data/decks.json', 'utf8'));
    const pod = ['KeenEngineering_FDC', 'ReignOfDragons_FDC', 'TheFantasticFour_MSC', 'WeAreTheBorg_TRC'].map((id) => buildDeck(decks.find((d) => d.id === id)!, lib));
    const cfg = { seed: 12, decks: pod.map((b) => b.cards), commanders: pod.map((b) => b.commander) };
    const r = runGame(cfg, [3, 3, 3, 3].map((l, i) => makeBot(l as 3, i)), { onStep: checkInvariants, maxTurns: 60 });
    expect(JSON.stringify(replayGame(cfg, r.actions))).toBe(JSON.stringify(r.state));
  }, 120_000);
});
