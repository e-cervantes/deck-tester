import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { deckCoverage, type CardLibrary, type DeckEntry } from '../../src/data/library';
import { replayGame } from '../../src/engine';
import { abilityText, cyclingText, escalateText, rulesSummary } from '../../src/ui/describe';
import { ImageCache, imageUrl, pickToken, tokenKey, tokenSearchUrl } from '../../src/ui/images';
import { deckStats } from '../../src/ui/collection';
import { Session, configFor } from '../../src/ui/session';
import { encodeDeck, encodeGame, parseFragment, type SharedGame } from '../../src/ui/share';
import { updatePrecons } from '../../src/ui/update';

describe('ImageCache', () => {
  const makeFetch = () => {
    const calls: number[] = [];
    let t = 0;
    const fetchImpl = vi.fn(async () => {
      calls.push(t);
      return new Response('img', { status: 200 });
    }) as unknown as typeof fetch;
    return { calls, fetchImpl, clock: () => t, advance: (ms: number) => (t += ms) };
  };

  it('spaces network requests at least intervalMs apart', async () => {
    const f = makeFetch();
    const cache = new ImageCache({
      fetchImpl: (...args) => {
        // Simulate a busy main thread before the first request starts.
        if (!f.calls.length) f.advance(45);
        return f.fetchImpl(...args);
      },
      intervalMs: 100,
      now: f.clock,
      sleep: async (ms) => void f.advance(ms),
      makeUrl: () => 'blob:x',
    });
    await Promise.all(['a', 'b', 'c', 'd'].map((id) => cache.get(id)));
    expect(f.calls).toHaveLength(4);
    for (let i = 1; i < f.calls.length; i++) expect(f.calls[i]! - f.calls[i - 1]!).toBeGreaterThanOrEqual(100);
  });

  it('retries rate limits and gives up on 404s', async () => {
    const urls: string[] = [];
    let n = 0;
    const fetchImpl = (async (u: string) => {
      urls.push(u);
      if (u.includes('ok')) return new Response('', { status: ++n < 3 ? 429 : 200 });
      return new Response('', { status: 404 });
    }) as unknown as typeof fetch;
    const cache = new ImageCache({ fetchImpl, sleep: async () => {}, makeUrl: () => 'blob:x' });
    expect(await cache.get('ok')).toBe('blob:x');
    expect(urls).toHaveLength(3);
    expect(await cache.get('gone')).toBeNull();
    expect(await cache.get('gone')).toBeNull();
    expect(urls.filter((u) => u.includes('gone'))).toHaveLength(1);
  });

  it('finds token art by search, never the other face of a double-faced token', async () => {
    const data = [
      { id: 'dfc', name: 'Dinosaur // Treasure', layout: 'double_faced_token', card_faces: [{ name: 'Dinosaur', type_line: 'Token Creature — Dinosaur', power: '1', toughness: '1', colors: ['R'] }, { name: 'Treasure', type_line: 'Token Artifact — Treasure', colors: [] }] },
      { id: 'zb', name: 'Zombie', layout: 'token', type_line: 'Token Creature — Zombie', power: '2', toughness: '2', colors: ['B'] },
      { id: 'zb-big', name: 'Zombie', layout: 'token', type_line: 'Token Creature — Zombie', power: '5', toughness: '5', colors: ['B'] },
      { id: 'tr', name: 'Treasure', layout: 'token', type_line: 'Token Artifact — Treasure', colors: [] },
    ];
    expect(pickToken(data, { name: 'Treasure', creature: false })).toBe('tr');
    expect(pickToken(data.slice(0, 1), { name: 'Treasure', creature: false })).toBe('dfc#back');
    expect(pickToken(data, { name: 'Zombie', creature: true, power: 5, toughness: 5, colors: ['B'] })).toBe('zb-big');
    expect(pickToken(data, { name: 'Angel', creature: true, power: 4, toughness: 4 })).toBeNull();
    expect(imageUrl('dfc#back', 'small')).toContain('/cards/dfc?format=image&version=small&face=back');

    const urls: string[] = [];
    const fetchImpl = (async (u: string) => {
      urls.push(u);
      return u.includes('/search') ? Response.json({ data }) : new Response('img');
    }) as unknown as typeof fetch;
    const cache = new ImageCache({ fetchImpl, sleep: async () => {}, makeUrl: () => 'blob:x' });
    expect(await cache.get(tokenKey({ name: 'Treasure', creature: false }))).toBe('blob:x');
    expect(urls[0]).toBe(tokenSearchUrl('Treasure'));
    expect(urls[1]).toContain('/cards/tr?format=image');
  });

  it('does not refetch the same image, and returns null when offline without caching the failure', async () => {
    const f = makeFetch();
    const cache = new ImageCache({ fetchImpl: f.fetchImpl, now: f.clock, sleep: async () => {}, makeUrl: () => 'blob:x' });
    await cache.get('a');
    await cache.get('a');
    expect(f.calls).toHaveLength(1);

    const offline = new ImageCache({
      fetchImpl: (async () => {
        throw new TypeError('offline');
      }) as typeof fetch,
      sleep: async () => {},
    });
    expect(await offline.get('x')).toBeNull();
    expect(await offline.get('x')).toBeNull(); // retried, not stuck on the failure
    expect(await offline.get('y', 'small', { network: false })).toBeNull();
  });
});

describe('share links', () => {
  const game: SharedGame = {
    v: 1,
    seed: 123,
    decks: ['a', 'b', 'c', 'd'],
    level: 2,
    actions: Array.from({ length: 300 }, (_, i) => (i % 3 ? { type: 'PassMain' } : { type: 'PlayLand', id: i })),
    note: 'bug',
  };

  it('round-trips a game and compresses it', async () => {
    const frag = await encodeGame(game);
    expect(frag.startsWith('g=')).toBe(true);
    expect(frag.length).toBeLessThan(JSON.stringify(game).length / 3);
    const back = await parseFragment(`#${frag}`);
    expect(back).toEqual({ kind: 'game', game });
  });

  it('round-trips a deck and rejects corrupt or foreign fragments', async () => {
    const deck: DeckEntry = { id: 'custom-1', name: 'Mine', code: 'USR', releaseDate: '2026-01-01', kind: 'practice', commanders: ['X'], cards: [['Forest', 99]], identity: ['G'] };
    const back = await parseFragment(`#${await encodeDeck(deck)}`);
    expect(back).toEqual({ kind: 'deck', deck });
    expect(await parseFragment('#g=!!!notbase64')).toBeNull();
    expect(await parseFragment('#section')).toBeNull();
    expect(await parseFragment('')).toBeNull();
  });
});

const have = existsSync('public/data/decks.json');
(have ? describe : describe.skip)('Session', () => {
  const lib: CardLibrary = have ? JSON.parse(readFileSync('public/data/cards.json', 'utf8')) : {};
  const decks: DeckEntry[] = have ? JSON.parse(readFileSync('public/data/decks.json', 'utf8')) : [];
  const ids = decks.filter((d) => deckCoverage(d, lib).fully).slice(0, 4).map((d) => d.id);
  const game: SharedGame = { v: 1, seed: 9, decks: ids, level: 2, actions: [] };

  it('lets bots play until the human must decide, and the recorded actions replay exactly', () => {
    const s = new Session(game, configFor(game, lib, decks));
    for (let guard = 0; guard < 4000 && s.state.status === 'playing'; guard++) {
      if (s.botStep()) continue;
      const auto = s.autoAction();
      // A trivial human decision is made for them; otherwise play the first non-pass option, else pass.
      const legal = s.legal();
      const pick =
        auto ??
        legal.find((a) => a.type === 'PlayLand' || a.type === 'Cast') ??
        legal.find((a) => a.type === 'PassPriority' || a.type === 'PassMain' || a.type === 'DoneAttacking' || a.type === 'DoneBlocking') ??
        legal[0]!; // a choice with no pass (a land search): take the first option
      s.apply(pick);
      if (s.actions.length > 400) break;
    }
    expect(s.actions.length).toBeGreaterThan(50);
    const resumed = Session.resume(s.toShared(), lib, decks);
    expect(JSON.stringify(resumed.state)).toBe(JSON.stringify(replayGame(s.cfg, s.actions)));
    expect(JSON.stringify(resumed.state)).toBe(JSON.stringify(s.state));
    expect(resumed.stats).toEqual(s.stats);
    expect(s.stats.reduce((sum, seat) => sum + seat.spells, 0)).toBe(s.actions.filter((a) => a.type === 'Cast').length);
    expect(s.stats.reduce((sum, seat) => sum + seat.lands, 0)).toBe(s.actions.filter((a) => a.type === 'PlayLand').length);
  }, 60_000);

  it('counts copies, excludes lands from the mana curve and groups high costs', () => {
    const deck = { ...decks[0]!, cards: [['Forest', 5], ['Sol Ring', 3], ['Blasphemous Act', 2]] } as DeckEntry;
    const stats = deckStats(deck, lib);
    expect(stats.lands).toBe(5);
    expect(stats.curve).toEqual([0, 3, 0, 0, 0, 0, 0, 2]);
  });

  it('throws a clear error for an unknown deck id', () => {
    expect(() => configFor({ seed: 1, decks: ['nope', 'nope', 'nope', 'nope'] }, lib, decks)).toThrow(/not available/);
  });
});

describe('updatePrecons', () => {
  it('downloads only decks that are not already known and compiles their cards', async () => {
    const raw = (name: string) => ({
      data: {
        name,
        code: 'TST',
        releaseDate: '2027-01-01',
        commander: [{ name: 'Boss', type: 'Legendary Creature — Elf', types: ['Creature'], supertypes: ['Legendary'], manaCost: '{G}', power: '2', toughness: '2', colorIdentity: ['G'], text: '' }],
        mainBoard: [
          { name: 'Forest', count: 98, type: 'Basic Land — Forest', types: ['Land'], supertypes: ['Basic'], subtypes: ['Forest'], text: '({T}: Add {G}.)' },
          { name: 'Bolt', count: 1, type: 'Instant', types: ['Instant'], manaCost: '{R}', text: 'Bolt deals 3 damage to any target.' },
        ],
      },
    });
    const fetched: string[] = [];
    const fetchImpl = (async (url: string) => {
      fetched.push(url);
      if (url.endsWith('DeckList.json')) {
        return new Response(JSON.stringify({ data: [{ fileName: 'Known_TST', type: 'Commander Deck' }, { fileName: 'New_TST', type: 'Commander Deck' }, { fileName: 'Other_TST', type: 'Theme Deck' }] }));
      }
      return new Response(JSON.stringify(raw('New Deck')));
    }) as unknown as typeof fetch;
    const lib = { cards: {}, decks: [{ id: 'Known_TST' } as DeckEntry], meta: { built: '', cards: 0, supportedCards: 0, decks: 1 } };
    const progress: string[] = [];
    const { added } = await updatePrecons(lib, (d, t) => progress.push(`${d}/${t}`), fetchImpl);
    expect(added.map((d) => d.id)).toEqual(['New_TST']);
    expect(fetched.some((u) => u.includes('Known_TST'))).toBe(false);
    expect(fetched.some((u) => u.includes('Other_TST'))).toBe(false);
    expect(progress.at(-1)).toBe('1/1');
  });
});

describe('describe', () => {
  it('names the creature type of lords and "all Zombies" abilities', () => {
    expect(abilityText({ effects: [{ k: 'pumpAll', all: true, power: 0, toughness: 0, keywords: ['menace'], filter: { subtype: 'Zombie' } }] })).toBe(
      'all Zombies gain menace until end of turn',
    );
    expect(abilityText({ effects: [{ k: 'pumpAll', power: 2, toughness: 1 }] })).toBe('your creatures get +2/+1 until end of turn');
    const lord = { anthem: { power: 1, toughness: 1, filter: { subtype: 'Zombie' }, other: true } } as unknown as Parameters<typeof rulesSummary>[0];
    expect(rulesSummary(lord)).toContain('Other Zombies you control get +1/+1');
  });
});

describe('mobile costs and effects', () => {
  it('uses the selected option’s combined cost', () => {
    expect(escalateText({ effects: [], extraCost: { generic: 0, G: 2 } })).toBe('+{G}{G}');
    expect(escalateText({ effects: [], tapCost: 2 })).toBe('Tap 2 creatures');
    expect(escalateText({ effects: [] })).toBe('No extra cost');
  });

  it('distinguishes a typed land search from a draw with an additional effect', () => {
    const cycling = { tap: false, cycling: true, fromHand: true, mana: { generic: 2 } };
    expect(cyclingText({ ...cycling, effects: [{ k: 'ramp', n: 0, tapped: false, toHand: 1, types: ['Plains'] }] }))
      .toContain('Plainscycling · 2');
    // Shark Typhoon: one button for each X, with what that X costs.
    expect(cyclingText({ ...cycling, mana: { generic: 1, U: 1 }, xCost: true, effects: [{ k: 'draw', n: 1 }] }, 2)).toBe('Cycle · X=2 · 3 U · Discard to draw a card');
    expect(cyclingText({ ...cycling, effects: [{ k: 'draw', n: 1 }, { k: 'destroyArtEnch' }] }))
      .toBe('Cycle · 2 · Discard to draw a card · destroy all artifacts and enchantments');
  });
});
