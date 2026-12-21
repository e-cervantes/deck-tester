import type { Bot } from './bot';
import { applyAction, createGame, legalActions } from './game';
import type { Action, GameConfig, GameState } from './types';

export interface RunResult {
  state: GameState;
  actions: Action[];
  outcome: 'won' | 'draw' | 'timeout';
}

export interface RunOptions {
  maxTurns?: number;
  /** Called with the state after every action (used by fuzz tests for invariants). */
  onStep?: (state: GameState) => void;
}

/** Play one game to the end (or the turn cap) with one bot per seat. */
export function runGame(cfg: GameConfig, bots: Bot[], opts: RunOptions = {}): RunResult {
  const maxTurns = opts.maxTurns ?? 400;
  let state = createGame(cfg);
  const actions: Action[] = [];
  opts.onStep?.(state);

  while (state.status === 'playing') {
    if (state.turn > maxTurns) return { state, actions, outcome: 'timeout' };
    const legal = legalActions(state);
    const bot = bots[state.decider] as Bot;
    const action = bot(state, legal);
    actions.push(action);
    state = applyAction(state, action, { validate: false });
    opts.onStep?.(state);
  }
  return { state, actions, outcome: state.status === 'won' ? 'won' : 'draw' };
}

/** Rebuild a game from its config and action list. Same inputs always give the same state. */
export function replayGame(cfg: GameConfig, actions: Action[]): GameState {
  let state = createGame(cfg);
  for (const a of actions) state = applyAction(state, a);
  return state;
}
