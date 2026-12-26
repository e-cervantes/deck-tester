/**
 * A game in progress. All rules live in the engine: this class only holds the
 * state, the list of actions taken (for replay and sharing), and the bots.
 */
import { makeBot, type ThinkingBot } from '../ai';
import { buildDeck, type CardLibrary, type DeckEntry } from '../data/library';
import {
  applyAction,
  createGame,
  legalActions,
  usefulZeroCasts,
  type Action,
  type Bot,
  type GameConfig,
  type GameState,
} from '../engine';
import type { SharedGame } from './share';

/** The deck of a seat: a friend's game brings its own. */
export const deckOf = (game: Pick<SharedGame, 'decks' | 'friend'>, seat: number, decks: DeckEntry[]): DeckEntry | undefined =>
  game.friend?.decks[seat] ?? decks.find((d) => d.id === game.decks[seat]);

export function configFor(game: Pick<SharedGame, 'seed' | 'decks' | 'mulligan' | 'friend'>, lib: CardLibrary, decks: DeckEntry[]): GameConfig {
  const built = game.decks.map((id, seat) => {
    const entry = deckOf(game, seat, decks);
    if (!entry) throw new Error(`Deck "${id}" is not available`);
    return buildDeck(entry, lib);
  });
  return {
    seed: game.seed,
    decks: built.map((b) => b.cards),
    commanders: built.map((b) => b.commanders),
    ...(game.mulligan ? { chooseMulligan: game.friend ? [0, 1] : [0] } : {}),
    log: true,
  };
}

export class Session {
  state: GameState;
  actions: Action[] = [];
  private bots: Bot[];
  /** The seat of the person holding this device. */
  readonly me: number;
  /** Told of every action once it is played; `remote`: it came from a friend's phone. */
  onapply: ((action: Action, before: GameState, remote: boolean) => void) | null = null;
  readonly stats: { spells: number; lands: number; abilities: number }[];

  constructor(
    readonly game: SharedGame,
    readonly cfg: GameConfig,
  ) {
    this.state = createGame(cfg);
    this.me = game.friend?.seat ?? 0;
    this.stats = cfg.decks.map(() => ({ spells: 0, lands: 0, abilities: 0 }));
    this.bots = cfg.decks.map((_, seat) => makeBot(game.level, game.seed * 31 + seat));
  }

  static resume(game: SharedGame, lib: CardLibrary, decks: DeckEntry[]): Session {
    const s = new Session(game, configFor(game, lib, decks));
    for (const action of game.actions) s.apply(action);
    return s;
  }

  legal(): Action[] {
    return legalActions(this.state);
  }

  /** Apply any action (human, bot or friend) and record it. */
  apply(action: Action, remote = false): void {
    const before = this.state;
    // The player responding on the stack can differ from the active seat.
    const seat = this.stats[this.state.decider]!;
    this.state = applyAction(this.state, action);
    if (action.type === 'Cast') seat.spells++;
    if (action.type === 'PlayLand') seat.lands++;
    if (action.type === 'Activate') seat.abilities++;
    this.actions.push(action);
    this.onapply?.(action, before, remote);
  }

  /** One bot decision. Returns false when it is the human's turn to decide or the game is over. */
  botStep(): boolean {
    if (this.state.status !== 'playing' || this.game.friend || this.state.decider === this.me) return false;
    const bot = this.bots[this.state.decider] as Bot;
    this.apply(bot(this.state, this.legal()));
    return true;
  }

  /**
   * `botStep` for the table: a bot that looks ahead thinks in slices, with a pause after each, so the screen stays
   * alive. It plays the same action. Nothing is played if the game went on (or `stop` says so) in the meantime.
   */
  async botThink(pause: () => Promise<void>, stop: () => boolean = () => false): Promise<boolean> {
    const s = this.state;
    if (s.status !== 'playing' || this.game.friend || s.decider === this.me) return false;
    const bot = this.bots[s.decider] as Bot & Partial<ThinkingBot>;
    if (!bot.think) return this.botStep();
    const thinking = bot.think(s, this.legal());
    let r = thinking.next();
    while (!r.done) {
      await pause();
      if (stop() || this.state !== s) return false;
      r = thinking.next();
    }
    this.apply(r.value);
    return true;
  }

  /**
   * Choices that need no thought are made for the human: passing priority with
   * nothing to respond with, blocking or attacking with no eligible creature.
   */
  autoAction(): Action | null {
    const s = this.state;
    const me = this.me;
    if (s.status !== 'playing' || s.decider !== me) return null;
    const legal = this.legal();
    const only = (types: Action['type'][]) => legal.every((a) => types.includes(a.type));
    // Someone else's spell that targets (removal, a counterspell), or anything aimed at you or yours,
    // waits for you to look at it before you pass.
    const top = s.stack[s.stack.length - 1];
    const t = top?.target;
    const aimed = Object.values(top?.aimed ?? {}).flat();
    const mineHit = aimed.some((id) => id === -(me + 1) || !!s.players[me]?.battlefield.includes(id)) || (!!t && (t.t === 'player' ? t.id === me : t.t === 'object' ? !!s.players[me]?.battlefield.includes(t.id) : s.stack.find((i) => i.id === t.id)?.controller === me));
    const showIt = !!top && top.controller !== me && ((top.kind === 'spell' && (!!t || !!top.picks?.length || aimed.length > 0)) || mineHit);
    // A spell that is worth casting with X = 0 counts too (Tyvar's Stand).
    const zero = (): boolean => usefulZeroCasts(s, me).length > 0;
    if (s.stack.length > 0 && only(['PassPriority']) && !showIt && !zero()) return legal[0] as Action;
    // Priority windows with an empty stack (upkeep, draw, combat, end step): stop only where a spell could matter:
    // another player's end step, or a combat you attack or defend in, and only with a spell you could cast now.
    if (s.stack.length === 0 && s.window) {
      const inCombat = !!s.combat && (s.active === me || s.combat.attackers.some((a) => a.target === me));
      // Scourglass can be used only during your upkeep.
      if (s.window === 'upkeep' && legal.some((a) => a.type === 'Activate' && s.objects[a.id]?.def.activated?.[a.ability]?.cond?.upkeep)) return null;
      const stop = (s.window === 'end' && s.active !== me) || ((s.window === 'attack' || s.window === 'block' || s.window === 'firstStrike') && inCombat);
      // Ninjutsu can be used after blocks; anywhere else the player can set a stop.
      if (!(stop && (legal.some((a) => a.type === 'Cast') || zero())) && !(s.window === 'block' && legal.some((a) => a.type === 'Ninjutsu'))) return legal.find((a) => a.type === 'PassPriority') ?? null;
    }
    if (s.stack.length === 0 && s.step === 'blockers' && only(['DoneBlocking'])) return legal[0] as Action;
    if (s.stack.length === 0 && s.step === 'attackers' && only(['DoneAttacking'])) return legal[0] as Action;
    return null;
  }

  toShared(extra: Partial<SharedGame> = {}): SharedGame {
    return { ...this.game, actions: this.actions, ...extra };
  }
}
