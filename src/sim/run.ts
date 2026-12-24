/**
 * Headless batch simulator.
 *
 *   npm run sim -- [games] [seed] [--decks id,id,id,id] [--bots 1,1,2,2]
 *                  [--workers N] [--max-turns N] [--json] [--list]
 *
 * Deck i plays seat (i + game) % 4, so every deck plays every seat equally
 * and seat bias cancels out. With no --decks it uses four fully supported
 * precons (or synthetic decks if the card data has not been built).
 */
import type { BotLevel } from '../ai';
import { existsSync, readFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { Worker } from 'node:worker_threads';
import { deckCoverage, type CardLibrary, type DeckEntry } from '../data/library';
import { emptyStats, mergeStats, wilson, type PodStats } from './pod';

const argv = process.argv.slice(2);
const flag = (name: string): string | undefined => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 ? argv[i + 1] : undefined;
};
const bool = (name: string) => argv.includes(`--${name}`);
const positional = argv.filter((a, i) => !a.startsWith('--') && !(argv[i - 1] ?? '').startsWith('--'));

const games = Number(positional[0] ?? 200);
const seed = Number(positional[1] ?? 1);
const dataDir = flag('data') ?? 'public/data';
const haveData = existsSync(`${dataDir}/decks.json`);
const decks: DeckEntry[] = haveData ? JSON.parse(readFileSync(`${dataDir}/decks.json`, 'utf8')) : [];
const lib: CardLibrary = haveData ? JSON.parse(readFileSync(`${dataDir}/cards.json`, 'utf8')) : {};

if (bool('list')) {
  for (const d of decks) console.log(`${d.id.padEnd(40)} ${d.kind.padEnd(8)} ${d.name}`);
  process.exit(0);
}

/** A varied default pod: four fully supported precons in different colours, falling back to the first four fully supported. */
function defaultPod(all: DeckEntry[]): string[] {
  const full = all.filter((d) => deckCoverage(d, lib).fully).map((d) => d.id);
  const preferred = ['CallingAllAngels_FDC', 'KeenEngineering_FDC', 'WretchedRanks_FDC', 'ReignOfDragons_FDC'].filter((id) => full.includes(id));
  return preferred.length === 4 ? preferred : full.slice(0, 4);
}

const ids: string[] | null = flag('decks')
  ? (flag('decks') as string).split(',')
  : haveData
    ? defaultPod(decks)
    : null;
const levels = (flag('bots') ?? '1').split(',').map(Number) as BotLevel[];
const maxTurns = Number(flag('max-turns') ?? 400);
const workers = Math.max(1, Math.min(Number(flag('workers') ?? cpus().length), games));

const started = Date.now();
const chunk = Math.ceil(games / workers);
const parts = await Promise.all(
  Array.from({ length: workers }, (_, w) => {
    const from = w * chunk;
    const to = Math.min(games, from + chunk);
    if (from >= to) return Promise.resolve(null);
    return new Promise<PodStats>((resolve, reject) => {
      const worker = new Worker(new URL('./worker.ts', import.meta.url), {
        workerData: { ids, levels, seed, from, to, dataDir, maxTurns },
        execArgv: process.execArgv,
      });
      worker.once('message', resolve);
      worker.once('error', reject);
    });
  }),
);
const results = parts.filter((p): p is PodStats => p !== null);
const total = results.reduce((a, b) => mergeStats(a, b), emptyStats(results[0]!.decks.map((d) => ({ ...d, commander: null as never, cards: [], level: d.level as BotLevel }))));
const seconds = (Date.now() - started) / 1000;

if (bool('json')) {
  console.log(JSON.stringify({ seed, seconds, ...total }, null, 1));
} else {
  const finished = total.decks.reduce((n, d) => n + d.wins, 0);
  console.log(`${total.games} games, seed ${seed}, ${workers} worker(s), ${seconds.toFixed(1)}s (${(total.games / seconds).toFixed(1)} games/s)`);
  console.log('');
  console.log('deck'.padEnd(44) + 'bot  wins   win%   95% interval  avg win turn');
  for (const d of total.decks) {
    const [lo, hi] = wilson(d.wins, total.games);
    const avg = d.wins ? (d.winTurns / d.wins).toFixed(0) : '-';
    console.log(
      `${d.name.slice(0, 43).padEnd(44)}L${d.level}  ${String(d.wins).padStart(5)} ${((100 * d.wins) / total.games).toFixed(1).padStart(5)}%  ${(100 * lo).toFixed(1).padStart(5)}-${(100 * hi).toFixed(1).padEnd(5)}%  ${avg}`,
    );
  }
  console.log('');
  console.log(`wins by seat: ${total.seatWins.join(', ')}   (fair share is ${(total.games / total.seatWins.length).toFixed(0)} each)`);
  console.log(`decided: ${finished}  draws: ${total.draws}  stalled: ${total.stalled}  timeouts: ${total.timeouts}`);
  console.log(`average length: ${(total.totalTurns / total.games).toFixed(1)} turns (about ${(total.totalTurns / total.games / total.decks.length).toFixed(1)} rounds)`);
}
