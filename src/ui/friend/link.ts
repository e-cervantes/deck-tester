/**
 * Playing a friend: both phones run the same engine on the same seed and decks, and send each other only the actions.
 * The engine takes actions from one seat at a time (`GameState.decider`), so there is one order both agree on. This
 * class keeps the two games in step over whatever carries the messages (`Wire`), and catches up after a lost connection.
 */
import type { DeckEntry } from '../../data/library';
import type { Action, GameState } from '../../engine';
import type { Session } from '../session';
import type { SharedGame } from '../share';

/** What carries the messages: a WebRTC data channel in the app, a pair of functions in the tests. Ordered and reliable. */
export interface Wire {
  send: (text: string) => void;
  close: () => void;
  onmessage: ((text: string) => void) | null;
  onclose: (() => void) | null;
}

export interface Player {
  name: string;
  deck: DeckEntry;
}

type Message =
  /** In the lobby: who I am and what I play. Sent again when either changes. */
  | { t: 'hello'; version: string; player: Player; lobby: boolean }
  /** The host starts a game, or hands one over to a phone that no longer has it. */
  | { t: 'start'; game: SharedGame }
  /** Where my copy of the game stands. */
  | { t: 'sync'; id: string; n: number; hash: string }
  /** The other phone has a game this one doesn't: ask for it. */
  | { t: 'want'; id: string }
  | { t: 'acts'; id: string; from: number; list: Action[] }
  | { t: 'act'; id: string; i: number; a: Action }
  | { t: 'hash'; id: string; i: number; hash: string }
  | { t: 'ping' }
  /** Left on purpose. */
  | { t: 'bye' };

/** 53-bit hash (cyrb53): not for secrets, only to notice that two copies of a game differ. */
export function hashText(text: string): string {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}
/** The card definitions are in the state, so this also notices two phones with different card data. */
export const hashState = (s: GameState): string => hashText(JSON.stringify({ ...s, log: undefined }));

const PING_MS = 2500;
/** No word for this long: the other phone may be locked. Nothing is lost, the messages wait. */
const QUIET_MS = 9000;

/** A name or deck from the other phone is only ever shown as text; this keeps its shape and size sane. */
export function readPlayer(x: unknown): Player | null {
  const p = x as Partial<Player> | null;
  const d = p?.deck as Partial<DeckEntry> | undefined;
  const text = (v: unknown): v is string => typeof v === 'string' && v.length <= 200;
  if (!p || !text(p.name) || !d || !text(d.id) || !text(d.name)) return null;
  if (!Array.isArray(d.commanders) || !d.commanders.length || d.commanders.length > 2 || !d.commanders.every(text)) return null;
  if (!Array.isArray(d.cards) || !d.cards.every((c) => Array.isArray(c) && text(c[0]) && Number.isInteger(c[1]) && c[1] > 0)) return null;
  if (d.cards.reduce((n, c) => n + c[1], 0) > 250 || !Array.isArray(d.identity) || !d.identity.every((c) => /^[WUBRG]$/.test(c))) return null;
  return {
    name: p.name.slice(0, 16),
    deck: { id: d.id, name: d.name, code: text(d.code) ? d.code : '', releaseDate: '', kind: d.kind === 'precon' ? 'precon' : 'practice', commanders: d.commanders, cards: d.cards, identity: d.identity },
  };
}

export type Problem =
  /** The two copies of the game differ. */
  | 'apart'
  /** They differ before the first action: the phones have different card data. */
  | 'data'
  /** The other phone is in another game. */
  | 'other-game';

export class FriendLink {
  session: Session | null = null;
  /** The other player, as they last said. */
  peer: Player | null = null;
  /** They are in the lobby, ready for a game to start. */
  peerInLobby = false;
  problem: Problem | null = null;
  connected = false;
  /** Connected, but nothing heard for a while. */
  quiet = false;
  /** They chose to leave. */
  left = false;
  /** Both copies stood at the same point since the last (re)connection. */
  synced = false;
  /** Something above changed, or an action arrived (`next`). */
  onchange: (() => void) | null = null;
  /** A game to open: the host started it, or the other phone handed it over. Returns its session. */
  onstart: ((game: SharedGame) => Session | null) | null = null;

  private wire: Wire | null = null;
  private inbox: Action[] = [];
  private hashes = new Map<number, string>();
  private theirs = new Map<number, string>();
  private timer: ReturnType<typeof setInterval> | undefined;
  private heard = 0;

  constructor(
    /** 0 hosts, 1 joins. */
    readonly seat: 0 | 1,
    private me: Player,
    private readonly version: string,
  ) {}

  /** The first connection, or a new one after it was lost. */
  attach(wire: Wire): void {
    this.drop();
    this.wire = wire;
    this.connected = true;
    this.quiet = this.left = this.synced = this.peerInLobby = false;
    this.heard = Date.now();
    wire.onmessage = (text) => {
      if (this.wire !== wire) return;
      this.heard = Date.now();
      this.quiet = false;
      let m: Message;
      try {
        m = JSON.parse(text) as Message;
      } catch {
        return;
      }
      this.receive(m);
      if (m.t !== 'ping') this.onchange?.();
    };
    wire.onclose = () => {
      if (this.wire !== wire) return;
      this.drop();
      this.onchange?.();
    };
    this.timer = setInterval(() => {
      this.send({ t: 'ping' });
      const quiet = Date.now() - this.heard > QUIET_MS;
      if (quiet !== this.quiet) {
        this.quiet = quiet;
        this.onchange?.();
      }
    }, PING_MS);
    this.hello();
    if (this.session) this.sync();
    this.onchange?.();
  }

  private drop(): void {
    clearInterval(this.timer);
    const old = this.wire;
    this.wire = null;
    this.connected = this.synced = false;
    if (old) old.onclose = old.onmessage = null;
    old?.close();
  }

  /** Leave for good: the other phone is told, so it does not wait. */
  close(): void {
    this.send({ t: 'bye' });
    const old = this.wire;
    this.wire = null;
    clearInterval(this.timer);
    this.connected = this.synced = false;
    this.onchange = this.onstart = null;
    if (this.session) this.session.onapply = null;
    // The goodbye needs a moment to go out.
    if (old) {
      old.onclose = old.onmessage = null;
      setTimeout(() => old.close(), 300);
    }
  }

  private send(m: Message): void {
    this.wire?.send(JSON.stringify(m));
  }

  private hello(): void {
    this.send({ t: 'hello', version: this.version, player: this.me, lobby: !this.session });
  }

  /** Change your name or deck while in the lobby. */
  setMe(me: Player): void {
    this.me = me;
    this.hello();
  }

  /** Back to the lobby after a game, still connected. */
  lobby(): void {
    if (this.session) this.session.onapply = null;
    this.session = null;
    this.problem = null;
    this.inbox = [];
    this.hello();
  }

  get id(): string | undefined {
    return this.session?.game.friend?.id;
  }

  /** The host: both decks are chosen, start. */
  start(seed: number, id: string): void {
    if (this.seat !== 0 || !this.peer || !this.peerInLobby || !this.connected) return;
    const game: SharedGame = {
      v: 1, seed, level: 1, decks: [this.me.deck.id, this.peer.deck.id], actions: [], mulligan: true,
      friend: { id, seat: 0, names: [this.me.name, this.peer.name], decks: [this.me.deck, this.peer.deck] },
    };
    this.send({ t: 'start', game });
    this.open(game, 0);
  }

  private open(game: SharedGame, seat: 0 | 1): void {
    if (!game.friend) return;
    this.peerInLobby = false;
    const session = this.onstart?.({ ...game, friend: { ...game.friend, seat } });
    if (session) this.play(session);
  }

  /** Keep this game in step with the other phone's. */
  play(session: Session): void {
    this.session = session;
    this.problem = null;
    this.inbox = [];
    this.hashes.clear();
    this.theirs.clear();
    session.onapply = (action, before, remote) => {
      if (!remote) this.send({ t: 'act', id: this.id as string, i: session.actions.length - 1, a: action });
      if (before.turn !== session.state.turn) this.mark();
    };
    if (this.connected) this.sync();
  }

  /** Compare the copies at this point of the game. */
  private mark(): void {
    const s = this.session as Session;
    const i = s.actions.length;
    const hash = hashState(s.state);
    this.hashes.set(i, hash);
    this.send({ t: 'hash', id: this.id as string, i, hash });
    this.compare(i);
  }

  private compare(i: number): void {
    const a = this.hashes.get(i);
    const b = this.theirs.get(i);
    if (a === undefined || b === undefined) return;
    this.hashes.delete(i);
    this.theirs.delete(i);
    if (a !== b) this.problem ??= i === 0 ? 'data' : 'apart';
  }

  private sync(): void {
    // Actions that arrived but were not shown yet count too.
    while (this.next());
    const s = this.session as Session;
    this.send({ t: 'sync', id: this.id as string, n: s.actions.length, hash: hashState(s.state) });
  }

  /** The next action from the other phone, if one is waiting: plays it. */
  next(): boolean {
    const s = this.session;
    const a = this.inbox[0];
    if (!s || a === undefined || this.problem) return false;
    this.inbox.shift();
    if (s.state.status !== 'playing') return this.inbox.length > 0;
    try {
      s.apply(a, true);
    } catch {
      this.problem = 'apart';
      return false;
    }
    return true;
  }
  get waiting(): number {
    return this.problem ? 0 : this.inbox.length;
  }

  private receive(m: Message): void {
    switch (m.t) {
      case 'hello': {
        const p = readPlayer(m.player);
        if (!p) return;
        this.peer = p;
        this.peerInLobby = m.lobby === true;
        return;
      }
      case 'start':
        // Only while waiting in the lobby: a game in progress is never replaced.
        if (this.session || !m.game?.friend || !Array.isArray(m.game.actions) || !m.game.friend.decks.every((deck, i) => readPlayer({ name: m.game.friend?.names[i], deck }))) return;
        // The other phone sends its own seat along: this one has the other.
        this.open(m.game, m.game.friend.seat === 0 ? 1 : 0);
        return;
      case 'bye':
        this.left = true;
        this.drop();
        return;
      case 'sync': {
        if (!this.session) return this.send({ t: 'want', id: m.id });
        if (m.id !== this.id) {
          this.problem = 'other-game';
          return;
        }
        while (this.next());
        const s = this.session;
        const n = s.actions.length;
        if (m.n < n) this.send({ t: 'acts', id: m.id, from: m.n, list: s.actions.slice(m.n) });
        else if (m.n === n) {
          this.hashes.set(n, hashState(s.state));
          this.theirs.set(n, m.hash);
          this.compare(n);
        }
        // Behind: their `acts` are on the way.
        this.synced = m.n <= n;
        return;
      }
      case 'want':
        if (!this.session || m.id !== this.id) return;
        this.send({ t: 'start', game: this.session.toShared() });
        this.sync();
        return;
    }
    const s = this.session;
    if (!s || !('id' in m) || m.id !== this.id) return;
    if (m.t === 'acts') {
      const have = s.actions.length + this.inbox.length;
      if (m.from <= have) this.inbox.push(...m.list.slice(have - m.from));
      while (this.next());
      if (!this.synced) {
        this.synced = true;
        // Tell them where we are now, so both check the same point.
        this.sync();
      }
    } else if (m.t === 'act') {
      const have = s.actions.length + this.inbox.length;
      // Conceding can come at any time (104.3a); everything else in order, from the seat that decides.
      if (m.a?.type === 'Concede') this.inbox = [{ type: 'Concede', seat: 1 - s.me }];
      else if (m.i === have) this.inbox.push(m.a);
      else if (m.i > have) this.sync();
    } else if (m.t === 'hash') {
      this.theirs.set(m.i, m.hash);
      this.compare(m.i);
    }
  }
}
