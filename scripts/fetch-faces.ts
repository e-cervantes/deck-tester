/**
 * The MTGJSON deck files hold only the front of a card with two faces or halves (adventures, omens, double-faced and
 * split cards). This fetches the printed text of the other face from Scryfall (text only, never images) into
 * data/cache/faces.json: card name -> its second face. `npm run data:fetch` runs it after the decks.
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';

const OUT = 'data/cache/faces.json';
const LAYOUTS = new Set(['adventure', 'modal_dfc', 'transform', 'split', 'aftermath', 'flip', 'prepare', 'meld']);
export interface Face {
  name: string;
  mana_cost?: string;
  type_line?: string;
  oracle_text?: string;
  power?: string;
  toughness?: string;
  loyalty?: string;
  colors?: string[];
}
type Raw = { name: string; layout?: string; identifiers?: { scryfallId?: string } };

const have: Record<string, Face> = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : {};
const want = new Map<string, string>();
for (const f of readdirSync('data/cache/decks')) {
  const d = (JSON.parse(readFileSync(`data/cache/decks/${f}`, 'utf8')) as { data: Record<string, Raw[] | undefined> }).data;
  for (const c of [...(d.commander ?? []), ...(d.mainBoard ?? [])])
    if (c.layout && LAYOUTS.has(c.layout) && !have[c.name] && c.identifiers?.scryfallId) want.set(c.identifiers.scryfallId, c.name);
}
const ids = [...want.keys()];
for (let i = 0; i < ids.length; i += 75) {
  const res = await fetch('https://api.scryfall.com/cards/collection', {
    method: 'POST',
    headers: { 'User-Agent': 'card-data-build/1.0', Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifiers: ids.slice(i, i + 75).map((id) => ({ id })) }),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} from Scryfall`);
  const body = (await res.json()) as { data: { id: string; colors?: string[]; card_faces?: Face[] }[] };
  for (const c of body.data) {
    const b = c.card_faces?.[1];
    if (!b) continue;
    const { name, mana_cost, type_line, oracle_text, power, toughness, loyalty, colors } = b;
    have[want.get(c.id) as string] = { name, mana_cost, type_line, oracle_text, power, toughness, loyalty, colors: colors ?? c.colors };
  }
  await new Promise((r) => setTimeout(r, 300));
}
writeFileSync(OUT, JSON.stringify(Object.fromEntries(Object.entries(have).sort((a, b) => a[0].localeCompare(b[0]))), null, 1));
console.log(`${ids.length} faces asked for, ${Object.keys(have).length} known`);
