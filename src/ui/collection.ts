import { buildDeck, type CardLibrary, type DeckEntry } from '../data/library';

export function savedIds(key: 'favorites' | 'recent'): string[] {
  try {
    const ids = JSON.parse(localStorage.getItem(`deck-tester:${key}`) ?? '[]');
    if (Array.isArray(ids)) return ids.filter((id) => typeof id === 'string');
  } catch { /* Ignore malformed preferences. */ }
  return [];
}

export function rememberDeck(id: string) {
  const ids = [id, ...savedIds('recent').filter((old) => old !== id)].slice(0, 10);
  try { localStorage.setItem('deck-tester:recent', JSON.stringify(ids)); } catch { /* Optional history. */ }
}

export function deckStats(deck: DeckEntry, library: CardLibrary) {
  const { cards, missing } = buildDeck(deck, library);
  const curve = Array<number>(8).fill(0);
  let lands = 0;
  let creatures = 0;
  for (const card of cards) {
    if (card.type === 'land') { lands++; continue; }
    if (card.type === 'creature') creatures++;
    const cost = Object.values(card.cost).reduce((sum, n) => sum + n, 0);
    curve[Math.min(7, cost)]!++;
  }
  return { curve, lands, creatures, other: cards.length - lands - creatures, missing: missing.length };
}
