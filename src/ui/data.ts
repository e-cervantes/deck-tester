import type { CardLibrary, DeckEntry } from '../data/library';
import { kvGet } from './kv';

export interface Library {
  cards: CardLibrary;
  decks: DeckEntry[];
  meta: { built: string; cards: number; supportedCards: number; decks: number };
}

/** Load the shipped card library and decks (precached by the service worker), plus any decks the user added or downloaded. */
export async function loadLibrary(base = './data/'): Promise<Library> {
  const [cards, decks, meta] = await Promise.all([
    fetch(`${base}cards.json`).then((r) => r.json() as Promise<CardLibrary>),
    fetch(`${base}decks.json`).then((r) => r.json() as Promise<DeckEntry[]>),
    fetch(`${base}meta.json`).then((r) => r.json()),
  ]);
  const extraCards = (await kvGet<CardLibrary>('extra-cards')) ?? {};
  const extraDecks = (await kvGet<DeckEntry[]>('extra-decks')) ?? [];
  const custom = readCustomDecks();
  const have = new Set(decks.map((d) => d.id));
  return {
    cards: { ...cards, ...extraCards },
    decks: [...custom, ...extraDecks.filter((d) => !have.has(d.id)), ...decks],
    meta,
  };
}

const CUSTOM_KEY = 'deck-tester:custom-decks';

export function readCustomDecks(): DeckEntry[] {
  try {
    return JSON.parse(localStorage.getItem(CUSTOM_KEY) ?? '[]') as DeckEntry[];
  } catch {
    return [];
  }
}

export function saveCustomDeck(deck: DeckEntry): void {
  const all = readCustomDecks().filter((d) => d.id !== deck.id);
  all.unshift(deck);
  localStorage.setItem(CUSTOM_KEY, JSON.stringify(all.slice(0, 50)));
}
