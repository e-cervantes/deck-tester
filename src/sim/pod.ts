import { makeBot, type BotLevel } from '../ai';
import { buildDeck, type CardLibrary, type DeckEntry } from '../data/library';
import { makeTestCommander, makeTestDeck, runGame, type CardDef, type GameConfig } from '../engine';

export interface PodDeck {
  name: string;
  commander: CardDef | CardDef[];
  cards: CardDef[];
  /** Bot level driving this deck: 0 random, 1 heuristic, 2 threat-aware, 3 lookahead. */
  level: BotLevel;
}

export interface PodStats {
  games: number;
  decks: { name: string; level: number; wins: number; winTurns: number; finalLifeSum: number }[];
  seatWins: number[];
  draws: number;
  timeouts: number;
  stalled: number;
  totalTurns: number;
}

export const emptyStats = (decks: PodDeck[]): PodStats => ({
  games: 0,
  decks: decks.map((d) => ({ name: d.name, level: d.level, wins: 0, winTurns: 0, finalLifeSum: 0 })),
  seatWins: decks.map(() => 0),
  draws: 0,
  timeouts: 0,
  stalled: 0,
  totalTurns: 0,
});

export function mergeStats(a: PodStats, b: PodStats): PodStats {
  return {
    games: a.games + b.games,
    decks: a.decks.map((d, i) => {
      const o = b.decks[i]!;
      return { ...d, wins: d.wins + o.wins, winTurns: d.winTurns + o.winTurns, finalLifeSum: d.finalLifeSum + o.finalLifeSum };
    }),
    seatWins: a.seatWins.map((n, i) => n + (b.seatWins[i] ?? 0)),
    draws: a.draws + b.draws,
    timeouts: a.timeouts + b.timeouts,
    stalled: a.stalled + b.stalled,
    totalTurns: a.totalTurns + b.totalTurns,
  };
}

/** Play games [from, to). Deck i sits in seat (i + game) % seats so every deck plays every seat equally. */
export function playPod(decks: PodDeck[], baseSeed: number, from: number, to: number, maxTurns = 400): PodStats {
  const n = decks.length;
  const stats = emptyStats(decks);
  for (let g = from; g < to; g++) {
    const seed = baseSeed * 100003 + g;
    const order = decks.map((_, i) => (i + g) % n); // order[deck] = seat
    const bySeat: PodDeck[] = [];
    decks.forEach((d, i) => (bySeat[order[i] as number] = d));
    const cfg: GameConfig = {
      seed,
      decks: bySeat.map((d) => d.cards),
      commanders: bySeat.map((d) => d.commander),
    };
    const bots = bySeat.map((d, seat) => makeBot(d.level, seed * 13 + seat));
    const r = runGame(cfg, bots, { maxTurns });
    stats.games++;
    stats.totalTurns += r.state.turn;
    if (r.outcome === 'won') {
      const seat = r.state.winner as number;
      const deck = bySeat[seat] as PodDeck;
      const entry = stats.decks.find((x, i) => decks[i] === deck) as PodStats['decks'][number];
      entry.wins++;
      entry.winTurns += r.state.turn;
      entry.finalLifeSum += r.state.players[seat]!.life;
      stats.seatWins[seat] = (stats.seatWins[seat] ?? 0) + 1;
    } else if (r.outcome === 'draw') stats.draws++;
    else if (r.outcome === 'stalled') stats.stalled++;
    else stats.timeouts++;
  }
  return stats;
}

/** Build a pod from deck ids in the shipped data. */
export function podFromData(ids: string[], levels: BotLevel[], lib: CardLibrary, decks: DeckEntry[]): PodDeck[] {
  return ids.map((id, i) => {
    const entry = decks.find((d) => d.id === id);
    if (!entry) throw new Error(`Unknown deck "${id}". Use --list to see ids.`);
    const b = buildDeck(entry, lib);
    return { name: entry.name, commander: b.commanders, cards: b.cards, level: levels[i % levels.length] as BotLevel };
  });
}

/** Synthetic decks, used when no card data has been built yet. */
export function syntheticPod(levels: BotLevel[], seats = 4): PodDeck[] {
  const colors = [['R', 'G'], ['U', 'B'], ['W', 'U'], ['B', 'R']] as const;
  return Array.from({ length: seats }, (_, i) => ({
    name: `Synthetic ${i + 1}`,
    commander: makeTestCommander(100 + i, [...colors[i % 4]!]),
    cards: makeTestDeck(200 + i, 99, [...colors[i % 4]!]),
    level: levels[i % levels.length] as BotLevel,
  }));
}

export function wilson(wins: number, n: number, z = 1.96): [number, number] {
  if (n === 0) return [0, 0];
  const p = wins / n;
  const d = 1 + (z * z) / n;
  const c = p + (z * z) / (2 * n);
  const m = z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n));
  return [(c - m) / d, (c + m) / d];
}
