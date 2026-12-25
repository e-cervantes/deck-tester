import { COLORS, type CardDef, type Color } from '../engine/types';

/** A deck as shipped in decks.json: names plus counts, resolved against the card library. */
export interface DeckEntry {
  id: string;
  name: string;
  /** Set code, e.g. "WOC". */
  code: string;
  releaseDate: string;
  /** 'practice': a deck the player made (custom-...); the shipped decks are all precons. */
  kind: 'precon' | 'practice';
  /** Commander names; the first one is the seat's commander, a second (partner) plays from the deck. */
  commanders: string[];
  cards: [name: string, count: number][];
  identity: Color[];
  note?: string;
}

export type CardLibrary = Record<string, CardDef>;

export interface Coverage {
  /** Non-basic cards (counting copies). */
  total: number;
  supported: number;
  fully: boolean;
  /** Names of the unsupported cards, most copies first. */
  unsupported: string[];
}

export interface BuiltDeck {
  commander: CardDef;
  /** Both of them for a deck with partners (702.124). */
  commanders: CardDef[];
  cards: CardDef[];
  /** Cards that were not in the library and were replaced by a flagged vanilla stand-in. */
  missing: string[];
}

export function lookup(lib: CardLibrary, name: string, missing?: string[]): CardDef {
  const def = lib[name];
  if (def) return def;
  // Unknown cards fall back to a flagged vanilla body, never a crash.
  missing?.push(name);
  return {
    id: `unknown:${name}`,
    name,
    type: 'creature',
    cost: { generic: 2 },
    power: 2,
    toughness: 2,
    flagged: 'unknown card (not in the card library)',
  };
}

/** Turn a deck entry into its commander (or two partners) plus the other cards ready for `createGame`. */
export function buildDeck(entry: DeckEntry, lib: CardLibrary): BuiltDeck {
  const missing: string[] = [];
  const commanders = entry.commanders.map((name) => lookup(lib, name, missing));
  const cards: CardDef[] = [];
  for (const [name, count] of entry.cards) {
    for (let i = 0; i < count; i++) cards.push(lookup(lib, name, missing));
  }
  return { commander: commanders[0] as CardDef, commanders, cards, missing };
}

export function deckCoverage(entry: DeckEntry, lib: CardLibrary): Coverage {
  let total = 0;
  let supported = 0;
  const bad = new Map<string, number>();
  const all: [string, number][] = [...entry.commanders.map((c) => [c, 1] as [string, number]), ...entry.cards];
  for (const [name, count] of all) {
    const def = lib[name];
    if (def?.basic) continue;
    total += count;
    if (def && !def.flagged) supported += count;
    else bad.set(name, (bad.get(name) ?? 0) + count);
  }
  return {
    total,
    supported,
    fully: supported === total,
    unsupported: [...bad.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([n]) => n),
  };
}

/** Commander legality checks. Practice decks may repeat cards. */
export function validateDeck(entry: DeckEntry, lib: CardLibrary): string[] {
  const problems: string[] = [];
  const count = entry.commanders.length + entry.cards.reduce((n, [, c]) => n + c, 0);
  if (count !== 100) problems.push(`has ${count} cards, expected 100`);
  const seen = new Set<string>();
  for (const [name, c] of entry.cards) {
    const def = lib[name];
    if (!def) problems.push(`unknown card ${name}`);
    if (entry.kind === 'precon' && c > 1 && !def?.basic) problems.push(`${c} copies of ${name}`);
    if (seen.has(name)) problems.push(`${name} listed twice`);
    seen.add(name);
  }
  const cmd = lib[entry.commanders[0] ?? ''];
  if (!cmd) problems.push('missing commander');
  else if (cmd.type !== 'creature' && !cmd.legendary) problems.push('commander is not a creature');
  const allowed = new Set<Color>(entry.identity);
  for (const [name] of entry.cards) {
    for (const c of lib[name]?.identity ?? []) {
      if (!allowed.has(c)) problems.push(`${name} is outside the commander's colour identity`);
    }
  }
  return problems;
}

export const BASIC_NAMES: Record<Color, string> = {
  W: 'Plains',
  U: 'Island',
  B: 'Swamp',
  R: 'Mountain',
  G: 'Forest',
};
export { COLORS };

/**
 * Work is focused on the five Foundations Commander precons. Every other real precon stays locked in the app
 * until all five are fully supported (every non-basic card implemented).
 */
export const FOCUS_DECK_IDS: readonly string[] = [
  'CallingAllAngels_FDC',
  'KeenEngineering_FDC',
  'ReignOfDragons_FDC',
  'TramplesaurusRex_FDC',
  'WretchedRanks_FDC',
];

export function focusComplete(decks: DeckEntry[], lib: CardLibrary): boolean {
  return FOCUS_DECK_IDS.every((id) => {
    const d = decks.find((x) => x.id === id);
    return !!d && deckCoverage(d, lib).fully;
  });
}

/** Locked decks are real precons outside the focus set while the focus set is unfinished. */
export function isLocked(deck: DeckEntry, decks: DeckEntry[], lib: CardLibrary): boolean {
  if (deck.kind !== 'precon' || FOCUS_DECK_IDS.includes(deck.id)) return false;
  return !focusComplete(decks, lib);
}
