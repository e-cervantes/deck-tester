/** Playing a friend: two games kept in step over a pretend connection, and the text of the QR codes. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { makeBot } from '../../src/ai';
import type { CardLibrary, DeckEntry } from '../../src/data/library';
import { decodeCode, encodeCode, fromSdp, toSdp } from '../../src/ui/friend/code';
import { FriendLink, hashState, readPlayer, type Wire } from '../../src/ui/friend/link';
import { Session } from '../../src/ui/session';
import type { SharedGame } from '../../src/ui/share';

const cards: CardLibrary = JSON.parse(readFileSync('public/data/cards.json', 'utf8'));
const decks: DeckEntry[] = JSON.parse(readFileSync('public/data/decks.json', 'utf8'));
const deck = (id: string) => decks.find((d) => d.id === id) as DeckEntry;

/** Two ends of a connection. `cut` drops it without a word, as a phone that locks does. */
function wires() {
  const ends: Wire[] = [];
  let open = true;
  const end = (k: number): Wire => ({
    onmessage: null,
    onclose: null,
    send: (t) => { if (open) queue.push(() => ends[1 - k]!.onmessage?.(t)); },
    close: () => cut(),
  });
  const queue: (() => void)[] = [];
  const cut = () => {
    if (!open) return;
    open = false;
    queue.length = 0;
    for (const e of ends) e.onclose?.();
  };
  ends.push(end(0), end(1));
  return { ends, cut, flush: () => { while (queue.length) queue.shift()!(); } };
}

class Phone {
  session: Session | null = null;
  link: FriendLink;
  bot = makeBot(1, 7);
  library: CardLibrary = cards;
  constructor(readonly seat: 0 | 1, name: string, id: string) {
    this.link = new FriendLink(seat, { name, deck: deck(id) }, 'test');
    this.link.onstart = (g: SharedGame) => (this.session = Session.resume(g, this.library, decks));
  }
  /** One action of the person holding this phone, if it is theirs to take. */
  step(): boolean {
    while (this.link.next());
    const s = this.session!;
    if (s.state.status !== 'playing' || s.state.decider !== s.me || !this.link.synced || this.link.problem) return false;
    s.apply(s.autoAction() ?? this.bot(s.state, s.legal()));
    return true;
  }
}

const phones: Phone[] = [];
function pair(a = 'ReignOfDragons_FDC', b = 'CallingAllAngels_FDC') {
  const host = new Phone(0, 'Ana', a);
  const guest = new Phone(1, 'Ben', b);
  phones.push(host, guest);
  return { host, guest };
}
function connect(host: Phone, guest: Phone) {
  const w = wires();
  host.link.attach(w.ends[0]!);
  guest.link.attach(w.ends[1]!);
  w.flush();
  return w;
}
function play(host: Phone, guest: Phone, w: ReturnType<typeof wires>, steps: number) {
  for (let i = 0; i < steps && host.session!.state.status === 'playing'; i++) {
    const moved = host.step() || guest.step();
    w.flush();
    if (!moved && !host.link.waiting && !guest.link.waiting) throw new Error('nobody can act');
  }
  while (host.link.next() || guest.link.next());
}
const same = (host: Phone, guest: Phone) => {
  expect(guest.session!.actions).toEqual(host.session!.actions);
  expect(hashState(guest.session!.state)).toBe(hashState(host.session!.state));
  expect([host.link.problem, guest.link.problem]).toEqual([null, null]);
};
afterEach(() => {
  for (const p of phones.splice(0)) p.link.close();
  vi.useRealTimers();
});

describe('playing a friend', () => {
  it('both see the other deck, the host starts, and each plays from their own seat', () => {
    const { host, guest } = pair();
    guest.link.start(1, 'nope');
    const w = connect(host, guest);
    expect(host.link.peer).toMatchObject({ name: 'Ben', deck: { id: 'CallingAllAngels_FDC' } });
    expect(guest.link.peer).toMatchObject({ name: 'Ana', deck: { id: 'ReignOfDragons_FDC' } });
    guest.link.setMe({ name: 'Ben', deck: deck('KeenEngineering_FDC') });
    w.flush();
    host.link.start(5, 'g1');
    w.flush();
    expect([host.session!.me, guest.session!.me]).toEqual([0, 1]);
    expect(host.session!.game.decks).toEqual(['ReignOfDragons_FDC', 'KeenEngineering_FDC']);
    expect(host.session!.state.mulligan?.seats).toHaveLength(2);
    expect([host.link.synced, guest.link.synced]).toEqual([true, true]);
    expect(host.session!.botStep() || guest.session!.botStep()).toBe(false);
    same(host, guest);
  });

  it('a whole game stays the same on both phones', () => {
    const { host, guest } = pair();
    const w = connect(host, guest);
    host.link.start(3, 'g2');
    w.flush();
    play(host, guest, w, 3000);
    expect(host.session!.state.status).toBe('won');
    same(host, guest);
  }, 60_000);

  it('goes on after lost connections, also when the last move never arrived or a phone lost its latest moves', () => {
    const { host, guest } = pair();
    let w = connect(host, guest);
    host.link.start(8, 'g3');
    w.flush();
    for (let round = 0; round < 6; round++) {
      play(host, guest, w, 40);
      // The one to decide plays, and the connection drops before it gets there.
      (host.step() || guest.step());
      w.cut();
      expect([host.link.connected, guest.link.connected]).toEqual([false, false]);
      expect(host.step() || guest.step()).toBe(false);
      if (round % 2) {
        // The guest's app was closed: it opens from a save a few actions old.
        const old = guest.session!.toShared();
        guest.link.close();
        guest.link = new FriendLink(1, { name: 'Ben', deck: deck('CallingAllAngels_FDC') }, 'test');
        guest.session = Session.resume({ ...old, actions: old.actions.slice(0, -5) }, cards, decks);
        guest.link.play(guest.session);
      }
      w = connect(host, guest);
      expect([host.link.synced, guest.link.synced]).toEqual([true, true]);
      same(host, guest);
    }
  }, 60_000);

  it('hands the game over to a phone that no longer has it', () => {
    const { host, guest } = pair();
    let w = connect(host, guest);
    host.link.start(8, 'g4');
    w.flush();
    play(host, guest, w, 60);
    w.cut();
    const fresh = new Phone(1, 'Ben', 'CallingAllAngels_FDC');
    phones.push(fresh);
    w = connect(host, fresh);
    expect(fresh.session!.me).toBe(1);
    same(host, fresh);
    play(host, fresh, w, 40);
    same(host, fresh);
  });

  it('104.3a: either player may concede at any time, also while the other one decides', () => {
    for (const quitter of [0, 1] as const) {
      const { host, guest } = pair();
      const w = connect(host, guest);
      host.link.start(8, `g5${quitter}`);
      w.flush();
      play(host, guest, w, 50);
      const who = quitter ? guest : host;
      const s = who.session!;
      while (s.state.decider === quitter) play(host, guest, w, 1);
      s.apply({ type: 'Concede', seat: quitter });
      w.flush();
      while (host.link.next() || guest.link.next());
      for (const p of [host, guest]) expect(p.session!.state).toMatchObject({ status: 'won', winner: 1 - quitter });
    }
  });

  it('notices phones with different card data before the first action', () => {
    const { host, guest } = pair();
    const name = deck('ReignOfDragons_FDC').cards[0]![0];
    guest.library = { ...cards, [name]: { ...cards[name]!, power: 99 } };
    const w = connect(host, guest);
    host.link.start(8, 'g6');
    w.flush();
    expect([host.link.problem, guest.link.problem]).toEqual(['data', 'data']);
    expect(host.step() || guest.step()).toBe(false);
  });

  it('stops on an action the rules do not allow, and on another game', () => {
    const { host, guest } = pair();
    let w = connect(host, guest);
    host.link.start(8, 'g7');
    w.flush();
    const bad = JSON.stringify({ t: 'act', id: 'g7', i: 0, a: { type: 'PlayLand', id: 1 } });
    guest.link['receive'](JSON.parse(bad));
    expect(guest.link.next()).toBe(false);
    expect(guest.link.problem).toBe('apart');
    w.cut();
    const { host: h2, guest: g2 } = pair();
    w = connect(h2, g2);
    h2.link.start(8, 'g8');
    w.flush();
    w.cut();
    w = connect(host, g2);
    expect(host.link.problem).toBe('other-game');
  });

  it('plays again from the lobby once both are back, and says when the other one leaves or falls silent', () => {
    vi.useFakeTimers();
    const { host, guest } = pair();
    const w = connect(host, guest);
    host.link.start(8, 'g9');
    w.flush();
    host.session!.apply({ type: 'Concede', seat: 0 });
    w.flush();
    guest.link.next();
    host.link.lobby();
    w.flush();
    host.link.start(9, 'g10'); // the guest still looks at the result
    expect(host.link.session).toBeNull();
    guest.link.lobby();
    w.flush();
    host.link.start(9, 'g10');
    w.flush();
    same(host, guest);
    expect(host.session!.game.friend!.id).toBe('g10');
    for (let i = 0; i < 6; i++) vi.advanceTimersByTime(2500); // nothing is delivered
    expect(guest.link.quiet).toBe(true);
    expect(guest.link.connected).toBe(true);
    w.flush();
    expect(guest.link.quiet).toBe(false);
    host.link.close();
    w.flush();
    expect([guest.link.left, guest.link.connected]).toEqual([true, false]);
  });

  it('refuses decks and names of the wrong shape', () => {
    const d = deck('ReignOfDragons_FDC');
    expect(readPlayer({ name: 'A name that is far too long', deck: d })?.name).toHaveLength(16);
    for (const bad of [null, {}, { name: 'x' }, { name: 1, deck: d }, { name: 'x', deck: { ...d, commanders: [] } }, { name: 'x', deck: { ...d, cards: [['Island', 100000]] } }, { name: 'x', deck: { ...d, cards: [['Island', -1]] } }, { name: 'x', deck: { ...d, identity: ['<b>'] } }]) expect(readPlayer(bad)).toBeNull();
  });
});

describe('the codes', () => {
  const sdp = ['v=0', 'a=ice-ufrag:Ab+/', 'a=ice-pwd:0123456789abcdefghijkl', `a=fingerprint:sha-256 ${Array.from({ length: 32 }, (_, i) => (i * 8 + 7).toString(16).padStart(2, '0').toUpperCase()).join(':')}`,
    'a=candidate:1 1 udp 2113937151 127.0.0.1 5000 typ host', 'a=candidate:2 1 tcp 1518280447 192.168.1.5 9 typ host tcptype active',
    'a=candidate:3 1 udp 2122262783 2001:db8::5 50100 typ host', 'a=candidate:4 1 udp 2122194687 192.168.1.5 50101 typ host', ''].join('\r\n');

  it('carry what the other phone needs, and nothing it cannot use', () => {
    const code = fromSdp('host', sdp, '0.98.0');
    expect(code.addresses).toEqual([{ host: '192.168.1.5', port: 50101 }, { host: '2001:db8::5', port: 50100 }]);
    const text = encodeCode(code);
    expect(text.length).toBeLessThan(150);
    expect(decodeCode(text)).toEqual(code);
    const again = fromSdp('host', toSdp(decodeCode(text)!), '0.98.0');
    expect(again).toEqual(code);
    const reply = encodeCode({ ...code, kind: 'join', answers: 'Ab+/' });
    expect(decodeCode(reply)).toMatchObject({ kind: 'join', answers: 'Ab+/' });
    expect(toSdp(decodeCode(reply)!)).toContain('a=setup:active');
  });

  it('are refused when they are not ours or were tampered with', () => {
    const text = encodeCode(fromSdp('host', sdp, '0.98.0'));
    for (const bad of ['', 'https://example.com', text.slice(0, 60), text.replace('DT1H', 'DT1J'), text.replace('0.98.0', '0 98')]) expect(decodeCode(bad)).toBeNull();
    // An address that would write its own line into the description is left out.
    expect(toSdp(decodeCode(text.replace('192.168.1.5', '1\r\na=evil'))!)).not.toContain('evil');
  });
});
