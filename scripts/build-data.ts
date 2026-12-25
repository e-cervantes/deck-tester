/**
 * Builds the shipped card library and deck list from the downloaded MTGJSON decks.
 * Usage: npm run data:build  (after npm run data:fetch)
 * Writes public/data/cards.json, decks.json and meta.json.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { deckCoverage, validateDeck, type CardLibrary, type DeckEntry } from '../src/data/library';
import type { Face } from '../src/data/compile';
import { convertDeck, type RawDeck } from '../src/data/mtgjson';

const IN = 'data/cache/decks';
const OUT = 'public/data';

const FACES = 'data/cache/faces.json';
const faces: Record<string, Face> = existsSync(FACES) ? JSON.parse(readFileSync(FACES, 'utf8')) : {};
if (!Object.keys(faces).length) console.warn('no second faces: run npm run data:fetch');
const lib: CardLibrary = {};
const decks: DeckEntry[] = [];

for (const file of readdirSync(IN).sort()) {
  const raw = (JSON.parse(readFileSync(`${IN}/${file}`, 'utf8')) as { data: RawDeck }).data;
  const converted = convertDeck(file.replace(/\.json$/, ''), raw, lib, faces);
  if (!converted) continue;
  Object.assign(lib, converted.added);
  decks.push(converted.entry);
}

// Decks with the same commanders and cards are listed once: Collector's Editions (only the printings differ)
// and Commander Anthology reprints. The regular deck is kept over a Collector's Edition, then the first release.
const cardsKey = (d: DeckEntry) => JSON.stringify([d.commanders, [...d.cards].sort((a, b) => a[0].localeCompare(b[0]))]);
const collector = (d: DeckEntry) => /CollectorSEdition/.test(d.id);
const kept = new Map<string, DeckEntry>();
const dropped: DeckEntry[] = [];
for (const d of [...decks].sort((a, b) => Number(collector(a)) - Number(collector(b)) || a.releaseDate.localeCompare(b.releaseDate) || a.id.localeCompare(b.id))) {
  const key = cardsKey(d);
  if (kept.has(key)) dropped.push(d);
  else kept.set(key, d);
}
for (const d of dropped) decks.splice(decks.indexOf(d), 1);
if (dropped.length) console.log(`${dropped.length} duplicate decks left out: ${dropped.map((d) => d.id).join(', ')}`);

const all = [...decks.sort((a, b) => b.releaseDate.localeCompare(a.releaseDate) || a.name.localeCompare(b.name))];

let bad = 0;
for (const d of all) {
  const problems = validateDeck(d, lib);
  if (problems.length) {
    bad++;
    console.warn(`${d.name}: ${problems.slice(0, 3).join('; ')}`);
  }
}

mkdirSync(OUT, { recursive: true });
writeFileSync(`${OUT}/cards.json`, JSON.stringify(lib));
writeFileSync(`${OUT}/decks.json`, JSON.stringify(all));
const supportedCards = Object.values(lib).filter((c) => !c.flagged).length;
const meta = {
  built: new Date().toISOString().slice(0, 10),
  source: 'MTGJSON deck files (card data) - images are fetched from Scryfall at runtime',
  cards: Object.keys(lib).length,
  supportedCards,
  decks: all.length,
  precons: decks.length,
  fullySupportedDecks: all.filter((d) => deckCoverage(d, lib).fully).length,
};
writeFileSync(`${OUT}/meta.json`, JSON.stringify(meta, null, 1));
console.log(meta, `\n${bad} decks with validation notes`);
