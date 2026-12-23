/**
 * Downloads the Commander precon lists from MTGJSON into data/cache/decks/, and MTGJSON's keyword lists
 * (keyword abilities, keyword actions, ability words) into data/cache/keywords.json for scripts/mechanics.ts.
 * Usage: npm run data:fetch   (behind a proxy: NODE_USE_ENV_PROXY=1 npm run data:fetch)
 *
 * Card data comes embedded in the MTGJSON deck files, so the large Scryfall
 * bulk file is not needed. Card images are never downloaded here: the app
 * fetches them from Scryfall on demand.
 */
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';

const BASE = 'https://mtgjson.com/api/v5';
const OUT = 'data/cache';
const UA = 'deck-tester/0.1 (offline commander deck tester; non-commercial)';

async function getJson(url: string): Promise<unknown> {
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' } });
      if (res.ok) return await res.json();
      if (res.status !== 429 && res.status < 500) throw new Error(`HTTP ${res.status} for ${url}`);
    } catch (e) {
      if (attempt === 4) throw e;
    }
    await new Promise((r) => setTimeout(r, 500 * attempt * attempt));
  }
  throw new Error(`failed: ${url}`);
}

mkdirSync(`${OUT}/decks`, { recursive: true });
const list = (await getJson(`${BASE}/DeckList.json`)) as { data: { fileName: string; type: string }[]; meta: unknown };
writeFileSync(`${OUT}/decklist.json`, JSON.stringify(list.meta));
writeFileSync(`${OUT}/keywords.json`, JSON.stringify(await getJson(`${BASE}/Keywords.json`)));
const wanted = list.data.filter((d) => d.type === 'Commander Deck');
console.log(`${wanted.length} commander decks listed`);

let done = 0;
const queue = wanted.filter((d) => !existsSync(`${OUT}/decks/${d.fileName}.json`));
const workers = Array.from({ length: 6 }, async () => {
  for (let d = queue.shift(); d; d = queue.shift()) {
    const body = await getJson(`${BASE}/decks/${d.fileName}.json`);
    writeFileSync(`${OUT}/decks/${d.fileName}.json`, JSON.stringify(body));
    if (++done % 25 === 0) console.log(`  ${done} downloaded`);
  }
});
await Promise.all(workers);
console.log(`done: ${done} new, ${wanted.length - done} already cached`);
