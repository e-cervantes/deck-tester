import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { makeBot } from '../../src/ai';
import { buildDeck, type CardLibrary, type DeckEntry } from '../../src/data/library';
import { applyAction, createGame, legalActions } from '../../src/engine';

describe('applyAction returns a new state', () => {
  // Copies used to share empty lists, so an effect that asked for a discard also queued it in the state it came from.
  for (const id of ['ReignOfDragons_FDC', 'KeenEngineering_FDC', 'ScionsSpellcraftFinalFantasyXiv_FIC']) {
    it(`never changes the state it was given (${id})`, () => {
      const lib: CardLibrary = JSON.parse(readFileSync('public/data/cards.json', 'utf8'));
      const decks: DeckEntry[] = JSON.parse(readFileSync('public/data/decks.json', 'utf8'));
      const b = buildDeck(decks.find((d) => d.id === id)!, lib);
      const bot = makeBot(1, 1);
      let s = createGame({ seed: 21, decks: Array(4).fill(b.cards), commanders: Array(4).fill(b.commander) });
      for (let n = 0; n < 450 && s.status === 'playing'; n++) {
        const action = bot(s, legalActions(s));
        const before = JSON.stringify(s);
        const next = applyAction(s, action, { validate: false });
        if (JSON.stringify(s) !== before) throw new Error(`${action.type} on turn ${s.turn} changed the original state`);
        s = next;
      }
      expect(s.turn).toBeGreaterThan(5);
    }, 60_000);
  }
});
