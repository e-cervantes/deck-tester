/**
 * Builds the shipped card library and deck list from the downloaded MTGJSON decks.
 * Usage: npm run data:build  (after npm run data:fetch)
 * Writes public/data/cards.json, decks.json and meta.json.
 */
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { deckCoverage, validateDeck, type CardLibrary, type DeckEntry } from '../src/data/library';
import { convertDeck, type RawDeck } from '../src/data/mtgjson';
import { generatePracticeDecks } from '../src/data/practice';

const IN = 'data/cache/decks';
const OUT = 'public/data';

const lib: CardLibrary = {};
const decks: DeckEntry[] = [];

for (const file of readdirSync(IN).sort()) {
  const raw = (JSON.parse(readFileSync(`${IN}/${file}`, 'utf8')) as { data: RawDeck }).data;
  const converted = convertDeck(file.replace(/\.json$/, ''), raw, lib);
  if (!converted) continue;
  Object.assign(lib, converted.added);
  decks.push(converted.entry);
}

// A Collector's Edition has the same cards as its regular deck (only the printings differ): list the regular one only.
const cardsKey = (d: DeckEntry) => JSON.stringify([d.commanders, [...d.cards].sort((a, b) => a[0].localeCompare(b[0]))]);
const regular = new Set(decks.filter((d) => !/CollectorSEdition/.test(d.id)).map(cardsKey));
const dropped = decks.filter((d) => /CollectorSEdition/.test(d.id) && regular.has(cardsKey(d)));
for (const d of dropped) decks.splice(decks.indexOf(d), 1);
if (dropped.length) console.log(`${dropped.length} Collector's Editions left out (same cards as the regular decks)`);

const practice = generatePracticeDecks(lib);
const all = [...practice, ...decks.sort((a, b) => b.releaseDate.localeCompare(a.releaseDate) || a.name.localeCompare(b.name))];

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
  practice: practice.length,
  fullySupportedDecks: all.filter((d) => deckCoverage(d, lib).fully).length,
};
writeFileSync(`${OUT}/meta.json`, JSON.stringify(meta, null, 1));
console.log(meta, `\n${bad} decks with validation notes`);
