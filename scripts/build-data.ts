/**
 * Builds the shipped card library and deck list from the downloaded MTGJSON decks.
 * Usage: npm run data:build  (after npm run data:fetch)
 * Writes public/data/cards.json, decks.json and meta.json.
 */
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { compileCard, type RawCard } from '../src/data/compile';
import { deckCoverage, validateDeck, type CardLibrary, type DeckEntry } from '../src/data/library';
import { generatePracticeDecks } from '../src/data/practice';
import { COLORS, type Color } from '../src/engine/types';

const IN = 'data/cache/decks';
const OUT = 'public/data';

interface RawDeck {
  name: string;
  code: string;
  releaseDate: string;
  commander: RawCard[];
  mainBoard: (RawCard & { count: number })[];
}

const lib: CardLibrary = {};
const decks: DeckEntry[] = [];

const register = (raw: RawCard) => {
  if (lib[raw.name]) return;
  const { def } = compileCard(raw);
  // Rules text is not shipped (images come from Scryfall); keep what the UI and tests need.
  delete def.text;
  lib[raw.name] = def;
};

for (const file of readdirSync(IN).sort()) {
  const d = (JSON.parse(readFileSync(`${IN}/${file}`, 'utf8')) as { data: RawDeck }).data;
  if (!d.commander?.length) continue;
  for (const c of [...d.commander, ...d.mainBoard]) register(c);
  const counts = new Map<string, number>();
  for (const c of d.mainBoard) counts.set(c.name, (counts.get(c.name) ?? 0) + c.count);
  const identity = new Set<Color>();
  for (const c of d.commander) for (const x of c.colorIdentity ?? []) identity.add(x as Color);
  decks.push({
    id: file.replace(/\.json$/, ''),
    name: d.name,
    code: d.code,
    releaseDate: d.releaseDate,
    kind: 'precon',
    commanders: d.commander.map((c) => c.name),
    cards: [...counts.entries()],
    identity: COLORS.filter((c) => identity.has(c)),
  });
}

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
