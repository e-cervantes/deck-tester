import { randomBot, type Bot } from '../engine';
import { makeHeuristicBot, type BotLevel } from './heuristic';

export { makeHeuristicBot };
export type { BotLevel };

/** Level 0 random (tests), 1 heuristic (default), 2 threat-aware. Level 3 (lookahead) is not implemented. */
export function makeBot(level: 0 | 1 | 2, seed: number): Bot {
  return level === 0 ? randomBot(seed) : makeHeuristicBot(level);
}
