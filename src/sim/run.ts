/**
 * Headless batch simulator (phase 1: synthetic decks and random bots).
 * Usage: npm run sim -- [games] [seed]
 */
import { checkInvariants, makeTestDeck, randomBot, runGame } from '../engine';

const games = Number(process.argv[2] ?? 200);
const baseSeed = Number(process.argv[3] ?? 1);
const seats = 4;

const wins = Array<number>(seats).fill(0);
let draws = 0;
let timeouts = 0;
let turnsTotal = 0;

for (let g = 0; g < games; g++) {
  const seed = baseSeed * 100003 + g;
  const decks = Array.from({ length: seats }, (_, i) => makeTestDeck(seed * 7 + i));
  const bots = Array.from({ length: seats }, (_, i) => randomBot(seed * 13 + i));
  const r = runGame({ seed, decks }, bots, { onStep: checkInvariants });
  turnsTotal += r.state.turn;
  if (r.outcome === 'won') wins[r.state.winner as number]!++;
  else if (r.outcome === 'draw') draws++;
  else timeouts++;
}

console.log(`${games} games, ${seats} seats, random bots, synthetic decks`);
console.log(`wins by seat: ${wins.join(', ')}  draws: ${draws}  timeouts: ${timeouts}`);
console.log(`average length: ${(turnsTotal / games).toFixed(1)} turns`);
