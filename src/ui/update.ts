import { convertDeck, type RawDeck } from '../data/mtgjson';
import type { CardLibrary, DeckEntry } from '../data/library';
import type { Library } from './data';
import { kvGet, kvSet } from './kv';

const BASE = 'https://mtgjson.com/api/v5';

/**
 * "Update precon list": looks for Commander precons newer than what is stored,
 * downloads them from MTGJSON (which allows browser requests), compiles their
 * cards and keeps the result in IndexedDB so it also works offline afterwards.
 */
export async function updatePrecons(
  lib: Library,
  onProgress: (done: number, total: number) => void,
  fetchImpl: typeof fetch = (...a) => fetch(...a),
): Promise<{ added: DeckEntry[] }> {
  const list = (await (await fetchImpl(`${BASE}/DeckList.json`)).json()) as { data: { fileName: string; type: string }[] };
  const have = new Set(lib.decks.map((d) => d.id));
  const wanted = list.data.filter((d) => d.type === 'Commander Deck' && !have.has(d.fileName));
  const extraCards = (await kvGet<CardLibrary>('extra-cards')) ?? {};
  const extraDecks = (await kvGet<DeckEntry[]>('extra-decks')) ?? [];
  const added: DeckEntry[] = [];
  let done = 0;
  onProgress(0, wanted.length);
  // Three at a time keeps well inside MTGJSON's fair-use expectations.
  const queue = [...wanted];
  await Promise.all(
    Array.from({ length: 3 }, async () => {
      for (let d = queue.shift(); d; d = queue.shift()) {
        try {
          const res = await fetchImpl(`${BASE}/decks/${d.fileName}.json`);
          const raw = ((await res.json()) as { data: RawDeck }).data;
          const merged = { ...lib.cards, ...extraCards };
          const converted = convertDeck(d.fileName, raw, merged);
          if (converted) {
            Object.assign(extraCards, converted.added);
            extraDecks.push(converted.entry);
            added.push(converted.entry);
          }
        } catch {
          /* skip a deck that fails; the next update retries it */
        }
        onProgress(++done, wanted.length);
      }
    }),
  );
  await kvSet('extra-cards', extraCards);
  await kvSet('extra-decks', extraDecks);
  return { added };
}
