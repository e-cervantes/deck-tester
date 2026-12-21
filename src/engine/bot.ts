import { Rng } from './rng';
import type { Action, GameState } from './types';

/** A bot sees the state and the legal actions and returns one of them. */
export type Bot = (state: GameState, actions: Action[]) => Action;

const isDone = (a: Action) =>
  a.type === 'PassMain' || a.type === 'PassPriority' || a.type === 'DoneAttacking' || a.type === 'DoneBlocking';

/**
 * Level 0 bot: random legal actions, biased so games actually progress
 * (plays lands and spells before passing, attacks fairly often).
 * Used for engine smoke tests and fuzzing, not for judging decks.
 */
export function randomBot(seed: number): Bot {
  const rng = new Rng(seed);
  return (state, actions) => {
    const rest = actions.filter((a) => !isDone(a));
    // A creature that must attack removes the option to stop: then only the other actions remain.
    const done = (actions.find(isDone) ?? rest[0]) as Action;
    if (rest.length === 0) return done;
    const pDone = state.step === 'main1' || state.step === 'main2' ? 0.05 : 0.35;
    return rng.next() < pDone ? done : rng.pick(rest);
  };
}
