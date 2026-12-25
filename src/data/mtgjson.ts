import { COLORS, type CardDef, type Color } from '../engine/types';
import { compileCard, type Face, type RawCard } from './compile';
import type { CardLibrary, DeckEntry } from './library';

/** The part of an MTGJSON deck file ("data" object) that we read. */
export interface RawDeck {
  name: string;
  code: string;
  releaseDate: string;
  commander?: RawCard[];
  mainBoard: (RawCard & { count: number })[];
}

/**
 * Convert an MTGJSON deck into a deck entry, compiling any card not yet in `lib`
 * (new cards are added to `lib` and returned in `added`). Rules text is kept for the card detail sheet;
 * images come from Scryfall. `faces`: the second face or half of the cards that have one.
 */
export function convertDeck(id: string, d: RawDeck, lib: CardLibrary, faces: Record<string, Face> = {}): { entry: DeckEntry; added: Record<string, CardDef> } | null {
  if (!d.commander?.length) return null;
  const added: Record<string, CardDef> = {};
  for (const raw of [...d.commander, ...d.mainBoard]) {
    if (lib[raw.name] || added[raw.name]) continue;
    const { def } = compileCard(faces[raw.name] ? { ...raw, back: faces[raw.name] } : raw);
    added[raw.name] = def;
  }
  const counts = new Map<string, number>();
  for (const c of d.mainBoard) counts.set(c.name, (counts.get(c.name) ?? 0) + c.count);
  const identity = new Set<Color>();
  for (const c of d.commander) for (const x of c.colorIdentity ?? []) identity.add(x as Color);
  return {
    entry: {
      id,
      name: d.name,
      code: d.code,
      releaseDate: d.releaseDate,
      kind: 'precon',
      commanders: d.commander.map((c) => c.name),
      cards: [...counts.entries()],
      identity: COLORS.filter((c) => identity.has(c)),
    },
    added,
  };
}
