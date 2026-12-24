import { randomBot, type Bot } from '../engine';
import { makeHeuristicBot } from './heuristic';
import { makeLookaheadBot, type ThinkingBot } from './lookahead';

export { makeHeuristicBot, makeLookaheadBot };
export type { ThinkingBot };

/** How well a bot plays: 0 random (tests), 1 heuristic (default), 2 threat-aware, 3 lookahead. */
export type BotLevel = 0 | 1 | 2 | 3;

export function makeBot(level: BotLevel, seed: number): Bot {
  return level === 0 ? randomBot(seed) : level === 3 ? makeLookaheadBot() : makeHeuristicBot(level);
}
