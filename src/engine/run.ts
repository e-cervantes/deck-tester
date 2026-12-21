import type { Bot } from './bot';
import { applyAction, createGame, legalActions } from './game';
import type { Action, GameConfig, GameState } from './types';

export interface RunResult {
  state: GameState;
  actions: Action[];
  outcome: 'won' | 'draw' | 'timeout' | 'stalled';
}

export interface RunOptions {
  maxTurns?: number;
  /** End the game as 'stalled' when nothing changes for this many full rounds (default 8, 0 disables). */
  stallRounds?: number;
  /** Called with the state after every action (used by fuzz tests for invariants). */
  onStep?: (state: GameState) => void;
}

/** Play one game to the end (or the turn cap) with one bot per seat. */
export function runGame(cfg: GameConfig, bots: Bot[], opts: RunOptions = {}): RunResult {
  const maxTurns = opts.maxTurns ?? 400;
  const stallRounds = opts.stallRounds ?? 8;
  let state = createGame(cfg);
  const actions: Action[] = [];
  opts.onStep?.(state);

  // Repeated-state detection: the board signature at the start of each turn.
  let lastTurn = state.turn;
  let lastSig = '';
  let sameTurns = 0;

  while (state.status === 'playing') {
    if (state.turn > maxTurns) return { state, actions, outcome: 'timeout' };
    if (stallRounds > 0 && state.turn !== lastTurn) {
      lastTurn = state.turn;
      const sig = boardSignature(state);
      sameTurns = sig === lastSig ? sameTurns + 1 : 0;
      lastSig = sig;
      if (sameTurns >= stallRounds * state.players.filter((p) => !p.eliminated).length) {
        return { state, actions, outcome: 'stalled' };
      }
    }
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

/** Everything that changes when a game is making progress (libraries and hands are ignored: they shrink and grow regardless). */
function boardSignature(s: GameState): string {
  return s.players
    .map((p) => `${p.life}:${p.battlefield.length}:${p.graveyard.length}:${p.exile.length}:${p.command.length}`)
    .join('|');
}
