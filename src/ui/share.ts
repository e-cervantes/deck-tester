/** Share links keep everything in the URL fragment, so nothing is sent to a server. */
import type { DeckEntry } from '../data/library';
import type { Action } from '../engine';

export interface SharedGame {
  v: 1;
  seed: number;
  /** Deck ids per seat (four, or two for 1v1); seat 0 is the human. */
  decks: string[];
  level: 1 | 2 | 3;
  actions: Action[];
  /** Decks that are not part of the shipped list, embedded so the replay works anywhere. */
  custom?: DeckEntry[];
  /** Free text from "Report a bug". */
  note?: string;
  /** A game against a friend on another phone. Its decks come along, as the other phone may not have them. */
  friend?: {
    /** Names this game, so that two phones know they mean the same one. */
    id: string;
    /** This phone's seat. */
    seat: 0 | 1;
    names: [string, string];
    decks: [DeckEntry, DeckEntry];
  };
  /** The human chooses Keep or Mulligan for the opening hand (games before this option replay without it). */
  mulligan?: true;
}

const toB64 = (bytes: Uint8Array) => {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const fromB64 = (t: string) => {
  const s = atob(t.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
};

async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const out = new Response(new Blob([bytes as BlobPart]).stream().pipeThrough(stream));
  return new Uint8Array(await out.arrayBuffer());
}

async function pack(value: unknown): Promise<string> {
  const raw = new TextEncoder().encode(JSON.stringify(value));
  return toB64(await pipe(raw, new CompressionStream('deflate-raw')));
}

async function unpack<T>(text: string): Promise<T> {
  const raw = await pipe(fromB64(text), new DecompressionStream('deflate-raw'));
  return JSON.parse(new TextDecoder().decode(raw)) as T;
}

export const encodeGame = async (g: SharedGame) => `g=${await pack(g)}`;
export const encodeDeck = async (d: DeckEntry) => `d=${await pack(d)}`;

export type Fragment = { kind: 'game'; game: SharedGame } | { kind: 'deck'; deck: DeckEntry } | null;

/** Parse "#g=..." / "#d=..." (with or without the #). Returns null for anything else or corrupt data. */
export async function parseFragment(hash: string): Promise<Fragment> {
  const h = hash.replace(/^#/, '');
  try {
    if (h.startsWith('g=')) {
      const game = await unpack<SharedGame>(h.slice(2));
      if (game.v !== 1 || !Array.isArray(game.actions) || !Array.isArray(game.decks)) return null;
      return { kind: 'game', game };
    }
    if (h.startsWith('d=')) {
      const deck = await unpack<DeckEntry>(h.slice(2));
      if (!deck || !Array.isArray(deck.cards) || !Array.isArray(deck.commanders)) return null;
      return { kind: 'deck', deck };
    }
  } catch {
    return null;
  }
  return null;
}

export const linkFor = (fragment: string, base = location.href.split('#')[0]) => `${base}#${fragment}`;
