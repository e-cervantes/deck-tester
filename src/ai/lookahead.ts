/**
 * Level 3: lookahead.
 *
 * The bot starts from the level 2 bot's choice, tries a few alternatives on a copy of the game, plays each one
 * forward with level 2 bots in every seat, scores the position it reaches and keeps the best. An alternative must be
 * clearly better than the level 2 choice to replace it.
 *
 * It plays fair: the copy holds only what this player may know. Other players' hands and libraries become filler
 * cards, face-down cards too, its own library is put in a made-up order, and the game's random numbers are replaced.
 * It is a pure function of the visible state: the work is limited by a count of engine steps, never by a clock.
 */
import {
  applyAction,
  cloneState,
  creatureValue,
  legalActions,
  sameAction,
  shuffleInPlace,
  Rng,
  type Action,
  type CardDef,
  type Color,
  type GameState,
  type Player,
} from '../engine';
import type { Bot } from '../engine/bot';
import { declareAttackers, makeHeuristicBot, scoreMain } from './heuristic';

/** Tuning, exported so the simulator can compare settings. */
export const LOOKAHEAD = {
  /** Alternatives tried besides the level 2 choice. */
  width: 5,
  /** Spells and abilities the level 2 bot sees no use for that are tried too. */
  ideas: 2,
  /** Turns played forward, this one included. The bot's own next turn always ends it, so an attack sees every answer. */
  turns: { main: 1, attack: 9, block: 1, respond: 1 },
  /** Engine steps for one alternative at most. */
  steps: 90,
  /** How much better than the level 2 choice an alternative has to score. */
  margin: 2,
  /** Engine steps between pauses, so that a slow phone can draw and answer taps while the bot thinks. */
  slice: 8,
};

/** Thinking in slices: every `next()` does a little work, and the last one returns the choice. */
export type Thinking<T = Action> = Generator<undefined, T, undefined>;

const base = makeHeuristicBot(2);

// ---------------------------------------------------------------------------
// What the bot may know
// ---------------------------------------------------------------------------

const FILLERS = new Map<string, CardDef>();

/** A card nobody has seen: a land, or a plain creature of a usual size. */
function filler(kind: number, colors: Color[]): CardDef {
  const key = `${kind}:${colors.join('')}`;
  let d = FILLERS.get(key);
  if (!d) {
    const land = kind === 0;
    const n = kind + 1;
    d = land
      ? ({ name: 'Unknown land', type: 'land', typeLine: 'Land', cost: { generic: 0 }, power: 0, toughness: 0, mana: { colors: colors.length ? colors : [], amount: 1 } } as CardDef)
      : ({ name: 'Unknown card', type: 'creature', typeLine: 'Creature', cost: { generic: n }, power: n, toughness: n } as CardDef);
    FILLERS.set(key, d);
  }
  return d;
}

/** A copy of the game with everything `me` can't see made up. The same visible state always gives the same copy. */
export function visibleTo(s: GameState, me: number): GameState {
  const c = cloneState(s);
  c.logging = false;
  c.log = [];
  const own = c.players[me] as Player;
  // Only public numbers go in the seed.
  let h = 17;
  for (const n of [c.turn, me, c.active, own.hand.length, ...c.players.flatMap((p) => [p.life, p.hand.length, p.library.length, p.battlefield.length, p.graveyard.length])]) h = (Math.imul(h, 31) + n) | 0;
  c.seed = h;
  c.rngState = h;
  const rng = new Rng(h);
  const hide = (id: number, colors: Color[]) => {
    const o = c.objects[id];
    if (!o) return;
    const r = rng.next();
    const def = filler(r < 0.42 ? 0 : 1 + Math.floor(((r - 0.42) / 0.58) * 4), colors);
    c.objects[id] = { ...o, def };
  };
  for (const p of c.players) {
    const colors = p.identity;
    if (p.id === me) {
      // Its own deck is known, the order is not.
      p.library.sort((a, b) => a - b);
      shuffleInPlace(p.library, () => rng.next());
    } else for (const id of [...p.hand, ...p.library]) hide(id, colors);
    for (const id of p.exile) {
      const f = c.objects[id]?.faceDown;
      if (f !== undefined && f !== me) hide(id, colors);
    }
  }
  return c;
}

// ---------------------------------------------------------------------------
// Scoring a position
// ---------------------------------------------------------------------------

function standing(s: GameState, p: Player): number {
  if (p.eliminated) return 0;
  let v = 0;
  let lands = 0;
  for (const id of p.battlefield) {
    const o = s.objects[id]!;
    const d = o.def;
    if (d.type === 'land') lands++;
    else if (d.type === 'creature') v += creatureValue(s, o);
    else if (d.type === 'planeswalker') v += 4 + o.loyalty;
    else v += o.isToken ? 2 : 3 + d.cost.generic * 0.5;
  }
  v += Math.min(lands, 8) * 3 + Math.max(0, lands - 8);
  v += Math.min(p.hand.length, 7) * 4;
  // The last points of life matter most.
  v += p.life > 0 ? 12 * Math.sqrt(p.life) : 0;
  return v;
}

/** How good a position is for `me`. */
export function evaluate(s: GameState, me: number): number {
  const own = s.players[me] as Player;
  if (s.status !== 'playing') return s.status === 'won' && s.winner === me ? 10_000 : -10_000;
  if (own.eliminated) return -10_000 + s.turn;
  let v = standing(s, own);
  for (const q of s.players) {
    if (q.id === me) continue;
    // A player out of the game is worth more than an empty board.
    v += q.eliminated ? 25 : -0.35 * standing(s, q);
  }
  return v;
}

// ---------------------------------------------------------------------------
// Trying things
// ---------------------------------------------------------------------------

/** Play `first` (then level 2 bots for everyone) until `turns` turns later, and score the result. */
function* tryOut(start: GameState, first: (s: GameState, legal: Action[]) => Action | null, me: number, turns: number): Thinking<number> {
  let s = start;
  const until = s.turn + turns;
  let plan: typeof first | null = first;
  for (let n = 0; n < LOOKAHEAD.steps && s.status === 'playing' && s.turn < until && (s.turn === start.turn || s.active !== me); n++) {
    if (n % LOOKAHEAD.slice === LOOKAHEAD.slice - 1) yield;
    const legal = legalActions(s);
    let a: Action | null = null;
    if (plan && s.decider === me) {
      a = plan(s, legal);
      if (!a) plan = null;
    }
    s = applyAction(s, a ?? base(s, legal), { validate: false });
    if ((s.players[me] as Player).eliminated) break;
  }
  return evaluate(s, me);
}

/** The first of a plan is one action; afterwards the level 2 bot goes on. */
const once = (a: Action) => {
  let used = false;
  return () => {
    if (used) return null;
    used = true;
    return a;
  };
};

interface Option {
  action: Action;
  plan: (s: GameState, legal: Action[]) => Action | null;
}

function* pickBest(s: GameState, me: number, options: Option[], turns: number): Thinking {
  const first = options[0] as Option;
  if (options.length === 1) return first.action;
  const seen = visibleTo(s, me);
  let best = first.action;
  let bar = -Infinity;
  for (const [i, o] of options.entries()) {
    yield;
    let v: number;
    try {
      v = yield* tryOut(seen, o.plan, me, turns);
    } catch {
      // A made-up card led somewhere the engine can't go: leave this alternative out.
      if (i === 0) return first.action;
      continue;
    }
    if (i === 0) bar = v + LOOKAHEAD.margin;
    else if (v > bar) {
      bar = v;
      best = o.action;
    }
  }
  return best;
}

const single = (a: Action): Option => ({ action: a, plan: once(a) });

/** The level 2 choice first, then up to `width` others that are not the same. */
function options(first: Action, others: Action[]): Option[] {
  const out = [single(first)];
  for (const a of others) {
    if (out.length > LOOKAHEAD.width) break;
    if (!out.some((o) => sameAction(o.action, a))) out.push(single(a));
  }
  return out;
}

function mainOptions(s: GameState, actions: Action[], me: number, first: Action): Option[] {
  const scored = actions
    .filter((a) => a.type === 'Cast' || a.type === 'Activate')
    .map((a) => ({ a, v: scoreMain(s, a, me, 2) }))
    .sort((x, y) => y.v - x.v);
  // One of each card or ability first, so that targets of one spell don't crowd out the rest.
  const key = (a: Action) => (a.type === 'Cast' ? `c${a.id}:${a.mode ?? ''}` : a.type === 'Activate' ? `a${a.id}:${a.ability}` : '');
  const seen = new Set([key(first)]);
  const wanted: Action[] = [];
  const later: Action[] = [];
  const ideas: Action[] = [];
  for (const { a, v } of scored) {
    if (seen.has(key(a))) later.push(a);
    else if (v > 0) {
      seen.add(key(a));
      wanted.push(a);
    } else if (ideas.length < LOOKAHEAD.ideas) {
      seen.add(key(a));
      ideas.push(a);
    }
  }
  const pass = actions.filter((a) => a.type === 'PassMain');
  return options(first, [...wanted.slice(0, LOOKAHEAD.width - LOOKAHEAD.ideas - 1), ...pass, ...ideas, ...later]);
}

function attackOptions(s: GameState, actions: Action[], me: number, first: Action): Option[] {
  const out: Option[] = [{ action: first, plan: (g, legal) => (g.step === 'attackers' && !g.window && !g.stack.length ? base(g, legal) : null) }];
  const done = actions.find((a) => a.type === 'DoneAttacking');
  if (done && first.type !== 'DoneAttacking') out.push(single(done));
  const sent = s.combat?.attackers[0]?.target;
  for (const q of s.players) {
    if (q.id === me || q.eliminated) continue;
    // Once an attack has begun, only who joins it is still open.
    if (sent !== undefined && q.id !== sent) continue;
    // The attack the level 2 bot would make at this player, and everything at them.
    const at = (g: GameState, legal: Action[]) => (g.step === 'attackers' && !g.window && !g.stack.length && g.decider === me ? declareAttackers(g, legal, me, 2, q.id) : null);
    const all = (g: GameState, legal: Action[]) =>
      g.step === 'attackers' && !g.window && !g.stack.length ? (legal.find((a) => a.type === 'Attack' && a.target === q.id && a.pw === undefined) ?? legal.find((a) => a.type === 'DoneAttacking') ?? null) : null;
    for (const plan of [at, all]) {
      const a = plan(s, actions);
      if (a && a.type === 'Attack' && a.target === q.id) out.push({ action: a, plan });
    }
  }
  return out;
}

function* think(s: GameState, actions: Action[]): Thinking {
  const first = base(s, actions);
  if (actions.length < 2 || s.mulligan) return first;
  const me = s.decider;
  const T = LOOKAHEAD.turns;
  if (s.modeAsks.length || s.targetAsks.length) return yield* pickBest(s, me, options(first, actions), T.respond);
  if (s.discards.length || s.sacrifices.length || s.tapAsks.length || s.holdAsks.length || s.pickAsks.length || s.searchAsks.length || s.scryAsks.length || s.upToAsks.length) return first;
  if (s.stack.length || s.window) {
    // Instants: in answer to something, or in combat.
    if (!s.stack.length && s.window !== 'attack' && s.window !== 'block') return first;
    if (s.stack.length && s.stack[s.stack.length - 1]!.controller === me) return first;
    return yield* pickBest(s, me, options(first, actions.filter((a) => a.type === 'Cast' || a.type === 'PassPriority')), T.respond);
  }
  if (s.step === 'main1' || s.step === 'main2') return first.type === 'PlayLand' ? first : yield* pickBest(s, me, mainOptions(s, actions, me, first), T.main);
  if (s.step === 'attackers') return yield* pickBest(s, me, attackOptions(s, actions, me, first), T.attack);
  if (s.step === 'blockers' && actions.some((a) => a.type === 'Unblock')) return first;
  if (s.step === 'blockers') return yield* pickBest(s, me, options(first, actions.filter((a) => a.type === 'Block' || a.type === 'DoneBlocking')), T.block);
  return first;
}

export interface ThinkingBot extends Bot {
  /** The same choice as calling the bot, in slices. */
  think(s: GameState, actions: Action[]): Thinking;
}

export function makeLookaheadBot(): ThinkingBot {
  const bot = (s: GameState, actions: Action[]): Action => {
    const t = think(s, actions);
    for (;;) {
      const r = t.next();
      if (r.done) return r.value;
    }
  };
  return Object.assign(bot, { think });
}
