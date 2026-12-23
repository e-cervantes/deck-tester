/**
 * Builds the shipped card library and deck list from the downloaded MTGJSON decks.
 * Usage: npm run data:build  (after npm run data:fetch)
 * Writes public/data/cards.json, decks.json and meta.json.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { deckCoverage, validateDeck, type CardLibrary, type DeckEntry } from '../src/data/library';
import { convertDeck, type RawDeck } from '../src/data/mtgjson';
import { generatePracticeDecks } from '../src/data/practice';

/**
 * Practice decks are frozen in src/data/practice-decks.json: saved games and replays keep only deck ids and
 * actions, so a deck list must not change when more cards become supported. Run with --regen-practice to
 * generate them again from the supported cards (this changes every saved practice game).
 */
const FROZEN = 'src/data/practice-decks.json';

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

const regen = process.argv.includes('--regen-practice') || !existsSync(FROZEN);
const practice: DeckEntry[] = regen ? generatePracticeDecks(lib) : JSON.parse(readFileSync(FROZEN, 'utf8'));
if (regen) writeFileSync(FROZEN, `${JSON.stringify(practice, null, 1)}\n`);
for (const d of practice) {
  const unsupported = [...d.commanders, ...d.cards.map((c) => c[0])].filter((n) => !lib[n] || lib[n]?.flagged);
  if (unsupported.length) throw new Error(`${d.id} has cards that are no longer supported: ${unsupported.join(', ')} (run with --regen-practice)`);
}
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
