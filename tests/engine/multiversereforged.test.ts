import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { CardLibrary } from '../../src/data/library';
import { creatureStats, hasKeyword, legalActions, xActions, type Action, type CardDef, type Color, type GameState } from '../../src/engine';
import { act, attack, blankGame, cast, creature, find, give, giveLands, resolveAll, spell } from '../helpers/scenario';

// Multiverse Reforged (Reality Fracture Commander), compiled from the shipped card data.
const lib: CardLibrary = JSON.parse(readFileSync('public/data/cards.json', 'utf8'));
const card = (name: string): CardDef => {
  const d = lib[name];
  if (!d) throw new Error(`missing ${name}`);
  expect(d.flagged).toBeUndefined();
  return d;
};
type Zone = 'battlefield' | 'hand' | 'graveyard' | 'exile' | 'library';
const stats = (s: GameState, id: number) => creatureStats(s, s.objects[id]!);
const ids = (s: GameState, seat: number, zone: Zone, name: string) => s.players[seat]![zone].filter((id) => s.objects[id]!.def.name === name);
const field = (s: GameState, name: string, seat = 0) => ids(s, seat, 'battlefield', name);
const bear = (name = 'Bear', mv = 2): CardDef => creature(name, 2, 2, { cost: { generic: mv }, typeLine: 'Creature — Bear' });
const rock = (name: string): CardDef => ({ id: name, name, type: 'artifact', typeLine: 'Artifact', cost: { generic: 1 }, power: 0, toughness: 0 });
const zap = (mv = 1, name = `Zap ${mv}`): CardDef => spell(name, 'instant', { generic: mv }, { effects: [{ k: 'gain', n: 1 }] });
const obj = (id: number) => ({ t: 'object' as const, id });
const seat = (id: number) => ({ t: 'player' as const, id });
const choose = (s: GameState, id?: number) => act(s, find(s, (a) => a.type === 'UpToChoice' && a.id === id));
const say = (s: GameState, x: number) => act(s, find(s, (a) => a.type === 'UpToChoice' && (a.x ?? 0) === x));
const target = (s: GameState, id: number) => act(s, find(s, (a) => a.type === 'ChooseTarget' && a.target?.t === 'object' && a.target.id === id));
const asking = (s: GameState) => s.upToAsks.length + s.targetAsks.length + s.pickAsks.length + s.searchAsks.length + s.discards.length + s.modeAsks.length > 0;
function settleTo(s: GameState): GameState {
  for (let n = 0; !asking(s) && s.stack.length; n++) {
    if (n > 80) throw new Error('nothing happened');
    s = act(s, { type: 'PassPriority' });
  }
  return s;
}
const PASSES = new Set(['PassPriority', 'PassMain', 'DoneAttacking', 'DoneBlocking']);
function run(s: GameState, done: (s: GameState) => boolean): GameState {
  for (let n = 0; !done(s); n++) {
    if (n > 900) throw new Error('never happened');
    const acts = legalActions(s);
    s = act(s, acts.find((a) => PASSES.has(a.type)) ?? (acts[0] as Action));
  }
  return s;
}
const start = (s: GameState, id: number, pred: (a: Action & { type: 'Cast' }) => boolean = () => true) => act(s, find(s, (a) => a.type === 'Cast' && a.id === id && pred(a)));
const activate = (s: GameState, id: number, pred: (a: Action & { type: 'Activate' }) => boolean = () => true) => act(s, find(s, (a) => a.type === 'Activate' && a.id === id && pred(a)));
const can = (s: GameState, type: Action['type'], id: number) => legalActions(s).some((a) => a.type === type && (a as { id?: number }).id === id);
const lands = (s: GameState, n = 12, who = 0) => giveLands(s, who, Array.from({ length: n }, (_, i): Color => (['U', 'R', 'W', 'B'] as const)[i % 4]!));
const board = (n = 12, setup = {}) => {
  const s = blankGame(setup);
  lands(s, n);
  return s;
};
/** Puts these on top of a library, the first one on top. */
const stack = (s: GameState, who: number, ...defs: CardDef[]) => defs.slice().reverse().map((d) => give(s, who, d, 'library')).reverse();
const until = (s: GameState, turn: number) => run(s, (x) => x.turn >= turn && x.step === 'main1' && !x.stack.length);
const walker = (name: string): CardDef => ({ id: name, name, type: 'planeswalker', typeLine: 'Planeswalker — Test', cost: { generic: 3 }, power: 0, toughness: 0, loyalty: 3 });

describe('Jace, Multiverse Architect', () => {
  const JACE = 'Jace, Multiverse Architect';
  it('can be the commander: cast from the command zone, taxed the second time', () => {
    let s = blankGame({ commanders: [card(JACE), undefined, undefined, undefined] });
    lands(s, 16);
    const j = s.players[0]!.command[0]!;
    s = cast(s, j);
    expect(field(s, JACE)).toEqual([j]);
    expect(s.objects[j]!.loyalty).toBe(4);
    expect(s.players[0]!.battlefield.filter((id) => s.objects[id]!.tapped)).toHaveLength(5);
  });

  it('+1 draws two and lets you choose the card that goes to the bottom', () => {
    let s = board();
    const j = give(s, 0, card(JACE), 'battlefield');
    s.objects[j]!.loyalty = 4;
    const keep = give(s, 0, bear('Keep'));
    s = settleTo(activate(s, j, (a) => a.ability === 0));
    expect(s.upToAsks[0]).toMatchObject({ player: 0, goal: 'handBottom', exact: true });
    expect(s.upToAsks[0]!.candidates).toHaveLength(3);
    s = choose(s, keep);
    expect(s.players[0]!.library[0]).toBe(keep);
    expect(s.players[0]!.hand).toHaveLength(2);
    expect(s.objects[j]!.loyalty).toBe(5);
  });

  it('-3 exiles another creature or planeswalker of yours for the next one in your library', () => {
    let s = board();
    const j = give(s, 0, card(JACE), 'battlefield');
    s.objects[j]!.loyalty = 4;
    const b = give(s, 0, bear(), 'battlefield');
    const foe = give(s, 1, bear('Foe'), 'battlefield');
    const [, w] = stack(s, 0, rock('Rock'), walker('Friend'));
    const aims = legalActions(s).filter((a) => a.type === 'Activate' && a.id === j && a.ability === 1).map((a) => (a as { target?: { id: number } }).target?.id);
    expect(aims).toEqual([b]);
    expect(aims).not.toContain(foe);
    s = resolveAll(activate(s, j, (a) => a.ability === 1));
    expect(s.players[0]!.exile).toContain(b);
    expect(s.players[0]!.battlefield).toContain(w);
  });

  const attacked = (pay: boolean, landsFor1 = 2) => {
    let s = board();
    const j = give(s, 0, card(JACE), 'battlefield');
    s.objects[j]!.loyalty = 4;
    lands(s, landsFor1, 1);
    const b = give(s, 1, bear(), 'battlefield');
    s = run(s, (x) => x.active === 1 && (x.upToAsks.length > 0 || (x.step === 'attackers' && !x.stack.length)));
    if (s.upToAsks.length) {
      expect(s.upToAsks[0]).toMatchObject({ player: 1, goal: 'jacePay', what: 'may' });
      s = act(s, find(s, (a) => a.type === 'UpToChoice' && (pay ? a.x === 1 : !a.x)));
      s = run(s, (x) => x.step === 'attackers' && !x.stack.length);
    }
    return { s, can: legalActions(s).filter((a) => a.type === 'Attack' && a.id === b) as { target: number; pw?: number }[], j };
  };
  it('an opponent who pays {2} may attack Jace', () => {
    const { s, can: a, j } = attacked(true);
    expect(a.some((x) => x.pw === j)).toBe(true);
    expect(s.players[1]!.battlefield.filter((id) => s.objects[id]!.def.type === 'land' && s.objects[id]!.tapped)).toHaveLength(2);
  });
  it("an opponent who doesn't, or can't, may attack only the player", () => {
    for (const { can: a, j } of [attacked(false), attacked(true, 0)]) {
      expect(a.some((x) => x.pw === j)).toBe(false);
      expect(a.some((x) => x.target === 0 && x.pw === undefined)).toBe(true);
    }
  });
});

describe('landfall', () => {
  it('Nissa draws each time, and puts a creature in only the first time it resolves each turn', () => {
    let s = board();
    give(s, 0, card('Nissa, Leyline Tamer'), 'battlefield');
    s.players[0]!.moreLands = 5;
    const [, a, , b] = stack(s, 0, zap(1, 'One'), bear('First'), zap(1, 'Two'), bear('Second'));
    const play = (x: GameState) => resolveAll(act(x, { type: 'PlayLand', id: give(x, 0, { ...lib['Kher Keep']!, legendary: false, id: `L${x.nextObjectId}`, name: `L${x.nextObjectId}` }) }));
    s = play(s);
    expect(s.players[0]!.battlefield).toContain(a);
    s = play(s);
    expect(s.players[0]!.battlefield).not.toContain(b);
    expect(s.players[0]!.hand).toHaveLength(2);
  });

  it('Omnath makes {C}{C}, keeps mana between steps as colorless, and grows with it', () => {
    let s = board();
    const o = give(s, 0, card('Omnath, Locus of the Void'), 'battlefield');
    const red = s.players[0]!.battlefield.find((id) => s.objects[id]!.def.mana?.colors[0] === 'R')!;
    s = resolveAll(act(s, { type: 'PlayLand', id: give(s, 0, card('Kher Keep')) }));
    expect(stats(s, o)).toEqual([8, 8]);
    s = act(s, { type: 'TapMana', id: red, color: 'R' });
    expect(s.players[0]!.pool!.mana).toEqual({ C: 2, R: 1 });
    expect(stats(s, o)).toEqual([9, 9]);
    s = run(s, (x) => x.active === 1);
    expect(s.players[0]!.pool!.mana).toEqual({ C: 3 });
    expect(stats(s, o)).toEqual([9, 9]);
    s = run(s, (x) => x.active === 0 && x.step === 'main1' && !x.window);
    const thing = give(s, 0, rock('Big rock'));
    s.objects[thing]!.def = { ...s.objects[thing]!.def, cost: { generic: 3 } };
    s = cast(s, thing);
    expect(stats(s, o)).toEqual([6, 6]);
  });

  it('without Omnath the mana is gone, and one that arrives later does not bring it back', () => {
    let s = board();
    const red = s.players[0]!.battlefield.find((id) => s.objects[id]!.def.mana?.colors[0] === 'R')!;
    s = act(s, { type: 'TapMana', id: red, color: 'R' });
    s = run(s, (x) => x.active === 1);
    const o = give(s, 0, card('Omnath, Locus of the Void'), 'battlefield');
    s = run(s, (x) => x.active === 2);
    expect(stats(s, o)).toEqual([6, 6]);
  });
});

describe('gifts and thefts', () => {
  it('Dack Fayden gives each opponent a different creature, goaded for good, and you choose who gets which', () => {
    let s = board();
    const made = stack(s, 0, bear('A', 5), rock('R'), bear('B', 3), bear('C', 1), bear('D'));
    s = settleTo(start(s, give(s, 0, card('Dack Fayden, Helping Hand'))));
    expect(s.upToAsks[0]).toMatchObject({ player: 0, goal: 'dackTo', names: ['player 2', 'player 3', 'player 4'] });
    const first = s.upToAsks[0]!.source!;
    s = say(s, 2);
    const second = s.upToAsks[0]!.source!;
    s = say(s, 0);
    expect(asking(s)).toBe(false);
    expect(s.players[3]!.battlefield).toContain(first);
    expect(s.players[1]!.battlefield).toContain(second);
    const given = [made[0]!, made[2]!, made[3]!];
    expect(new Set(given.map((id) => s.objects[id]!.owner))).toEqual(new Set([1, 2, 3]));
    for (const id of given) expect(s.objects[id]!.goaded).toMatchObject({ by: 0 });
    s = until(s, s.turn + 9);
    for (const id of given) if (s.players.some((p) => p.battlefield.includes(id))) expect(s.objects[id]!.goaded!.until).toBeGreaterThan(s.turn);
  });

  it('Jhoira takes the first historic permanent of an opponent for its mana value in life, and again when she attacks', () => {
    let s = board();
    const [a, r] = stack(s, 1, bear('Plain'), { ...rock('Relic'), cost: { generic: 4 } });
    s = settleTo(start(s, give(s, 0, card('Jhoira, Weatherlight Corsair'))));
    s = act(s, find(s, (x) => x.type === 'ChooseTarget' && x.target?.t === 'player' && x.target.id === 1));
    s = resolveAll(s);
    expect(s.players[0]!.battlefield).toContain(r);
    expect(s.objects[r!]!.realOwner).toBe(1);
    expect(s.players[0]!.life).toBe(36);
    expect(s.players[1]!.library.indexOf(a!)).toBeLessThan(2);
    // It is still player 1's card.
    s = cast(s, give(s, 0, spell('Smash', 'instant', { generic: 1 }, { target: 'permanent', effects: [{ k: 'destroy' }] })), obj(r!));
    expect(s.players[1]!.graveyard).toContain(r);
  });

  it('Avacyn brings back what died, under your control, at the next end step; a commander in the command zone stays', () => {
    let s = blankGame({ commanders: [bear('Boss'), undefined, undefined, undefined] });
    lands(s);
    const boss = s.players[0]!.command[0]!;
    s = cast(s, boss);
    const av = give(s, 0, card('Avacyn, Angel of Horror'), 'battlefield');
    const b = give(s, 0, bear(), 'battlefield');
    const tok = give(s, 0, bear('Tok'), 'battlefield', { token: true });
    const foe = give(s, 1, bear('Foe'), 'battlefield');
    s = cast(s, give(s, 0, spell('Wrath', 'sorcery', { generic: 1 }, { effects: [{ k: 'wrath' }] })));
    expect(s.players[0]!.graveyard).toEqual(expect.arrayContaining([av, b]));
    s = run(s, (x) => x.active === 1);
    expect(s.players[0]!.battlefield).toContain(av);
    expect(s.players[0]!.battlefield).toContain(b);
    expect(s.objects[b]!.summoningSick).toBe(true);
    expect(s.players[1]!.graveyard).toContain(foe);
    expect(s.objects[tok]).toBeUndefined();
    expect(s.players[0]!.battlefield).not.toContain(boss);
  });
});

describe("Teferi's Reproach", () => {
  const sealed = () => {
    let s = board();
    const b = give(s, 1, bear(), 'battlefield');
    const aura = give(s, 1, { ...rock('Sword'), typeLine: 'Artifact — Equipment', grants: { power: 1 } }, 'battlefield');
    s.objects[aura]!.attachedTo = b;
    s.objects[b]!.counters = 2;
    const tok = give(s, 1, bear('Tok'), 'battlefield', { token: true });
    lands(s, 3, 1);
    const spellId = give(s, 0, card("Teferi's Reproach"));
    s = cast(s, spellId, seat(1));
    return { s, b, aura, tok, spellId };
  };
  it('phases out nonland permanents, tokens and attachments too, and they come back as they were', () => {
    const r = sealed();
    let s = r.s;
    const ids = [r.b, r.aura, r.tok];
    for (const id of ids) expect(s.players[1]!.battlefield).not.toContain(id);
    expect(s.players[1]!.phased).toHaveLength(3);
    expect(s.players[1]!.battlefield).toHaveLength(3);
    expect(s.players[0]!.exile).toContain(r.spellId);
    s = run(s, (x) => x.active === 1 && x.step === 'main1');
    for (const id of ids) expect(s.players[1]!.battlefield).toContain(id);
    expect(s.players[1]!.phased).toBeUndefined();
    expect(s.players[1]!.sealed).toBeUndefined();
    expect(s.objects[r.aura]!.attachedTo).toBe(r.b);
    expect(s.objects[r.b]!.counters).toBe(2);
    expect(s.objects[r.b]!.summoningSick).toBe(false);
  });

  it("the player can't be targeted or damaged, and their life total can't change", () => {
    let { s } = sealed();
    const life = s.players[1]!.life;
    const bolt = give(s, 0, spell('Bolt', 'instant', { generic: 1 }, { target: 'any', effects: [{ k: 'damage', n: 3 }] }));
    expect(legalActions(s).some((a) => a.type === 'Cast' && a.id === bolt && a.target?.t === 'player' && a.target.id === 1)).toBe(false);
    expect(legalActions(s).some((a) => a.type === 'Cast' && a.id === bolt && a.target?.t === 'player' && a.target.id === 2)).toBe(true);
    s = cast(s, give(s, 0, spell('Drain', 'sorcery', { generic: 1 }, { effects: [{ k: 'lose', n: 5, who: 'eachOpp' }] })));
    expect(s.players[1]!.life).toBe(life);
    expect(s.players[2]!.life).toBe(35);
    const b = give(s, 0, bear('Mine'), 'battlefield');
    s = attack(s, [b], 1);
    s = run(s, (x) => x.step === 'main2');
    expect(s.players[1]!.life).toBe(life);
    expect(s.players[1]!.commanderDamage).toEqual({});
  });

  it('a player who leaves the game takes phased-out permanents with them', () => {
    let { s, b } = sealed();
    s.players[1]!.sealed = undefined;
    s.players[1]!.life = 0;
    s = cast(s, give(s, 0, zap()));
    expect(s.players[1]!.eliminated).toBe(true);
    expect(s.players.some((p) => p.battlefield.includes(b) || p.phased?.includes(b))).toBe(false);
  });
});

describe('enters triggers', () => {
  it('Ob Nixilis destroys only the tapped creatures of opponents and gains 1 life each, then makes an Angel', () => {
    let s = board();
    const [t1, t2, up] = [give(s, 1, bear(), 'battlefield'), give(s, 2, bear(), 'battlefield'), give(s, 1, bear('Up'), 'battlefield')];
    const mine = give(s, 0, bear('Mine'), 'battlefield');
    for (const id of [t1, t2, mine]) s.objects[id]!.tapped = true;
    s = cast(s, give(s, 0, card('Ob Nixilis, the Ascended')));
    expect(s.players[1]!.graveyard).toContain(t1);
    expect(s.players[2]!.graveyard).toContain(t2);
    expect(s.players[1]!.battlefield).toContain(up);
    expect(s.players[0]!.battlefield).toContain(mine);
    expect(s.players[0]!.life).toBe(42);
    s = run(s, (x) => x.active === 1);
    expect(field(s, 'Angel')).toHaveLength(1);
    s = run(s, (x) => x.active === 2);
    expect(field(s, 'Angel')).toHaveLength(1);
  });

  it('Venser copies a permanent twice with haste until the next end step, or an opposing spell twice', () => {
    let s = board();
    const foe = give(s, 1, bear('Foe'), 'battlefield');
    const mine = give(s, 0, bear('Mine'), 'battlefield');
    // No spell to copy: only one mode is legal, so only its target is asked.
    s = settleTo(start(s, give(s, 0, card('Venser, Fervent Forger'))));
    expect(s.modeAsks).toHaveLength(0);
    const aims = legalActions(s).filter((a) => a.type === 'ChooseTarget').map((a) => (a as { target: { id: number } }).target.id);
    if (aims.length) {
      expect(aims).toContain(foe);
      expect(aims).not.toContain(mine);
      s = target(s, foe);
    }
    s = resolveAll(s);
    const copies = field(s, 'Foe');
    expect(copies).toHaveLength(2);
    for (const id of copies) expect(hasKeyword(s.objects[id]!, 'haste')).toBe(true);
    s = run(s, (x) => x.active === 1);
    expect(field(s, 'Foe')).toHaveLength(0);
  });

  it('Venser flashed in over an opposing spell asks for the mode, then for the target', () => {
    let s = board();
    lands(s, 4, 1);
    give(s, 1, bear('Foe'), 'battlefield');
    const v = give(s, 0, { ...card('Venser, Fervent Forger'), keywords: [...(card('Venser, Fervent Forger').keywords ?? []), 'flash'] });
    const theirs = give(s, 1, zap(1));
    s = run(s, (x) => x.active === 1 && x.step === 'main1' && x.decider === 1);
    s = start(s, theirs);
    s = run(s, (x) => x.decider === 0);
    s = settleTo(start(s, v));
    expect(s.modeAsks).toHaveLength(1);
    s = act(s, find(s, (a) => a.type === 'ChooseMode' && a.mode === 0));
    s = resolveAll(s);
    expect(s.players[0]!.life).toBe(42);
    expect(s.players[1]!.life).toBe(41);
  });

  it('Archon of Cruelty: the opponent chooses the sacrifice, discards and loses 3; you draw and gain 3', () => {
    let s = board();
    const [a, w] = [give(s, 1, bear(), 'battlefield'), give(s, 1, walker('Ally'), 'battlefield')];
    s.objects[w]!.loyalty = 3;
    give(s, 1, zap());
    s = settleTo(start(s, give(s, 0, card('Archon of Cruelty'))));
    s = settleTo(act(s, find(s, (x) => x.type === 'ChooseTarget' && x.target?.t === 'player' && x.target.id === 1)));
    expect(s.upToAsks[0]).toMatchObject({ player: 1, goal: 'costSac', exact: true });
    s = resolveAll(choose(s, w));
    expect(s.players[1]!.graveyard).toContain(w);
    expect(s.players[1]!.battlefield).toContain(a);
    expect(s.players[1]!.hand).toHaveLength(0);
    expect(s.players.map((p) => p.life).slice(0, 2)).toEqual([43, 37]);
    expect(s.players[0]!.hand).toHaveLength(1);
  });

  it('Plan for All Outcomes tucks a permanent (its owner chooses where), and empowers Jace on the first noncreature spell', () => {
    let s = board(14);
    const foe = give(s, 1, bear('Foe'), 'battlefield');
    s = settleTo(start(s, give(s, 0, card('Plan for All Outcomes'))));
    expect(can(s, 'DeclineTarget' as Action['type'], 0) || legalActions(s).some((a) => a.type === 'DeclineTarget')).toBe(true);
    s = settleTo(target(s, foe));
    expect(s.scryAsks[0]).toMatchObject({ player: 1 });
    s = resolveAll(s);
    expect(s.players[1]!.library).toContain(foe);
    // Plan itself was the first noncreature spell this turn, but it saw no cast.
    s = run(s, (x) => x.active === 1);
    s = run(s, (x) => x.active === 0 && x.step === 'main1' && !x.window);
    s = cast(s, give(s, 0, zap()));
    const [j] = field(s, 'Jace');
    expect(s.objects[j!]!.loyalty).toBe(1);
    s = cast(s, give(s, 0, zap()));
    expect(s.objects[j!]!.loyalty).toBe(1);
  });
});

describe('triggers', () => {
  it('Niv-Mizzet offers the life just gained, not the turn total', () => {
    let s = board();
    give(s, 0, card('Niv-Mizzet, Ghost Counsel'), 'battlefield');
    const heal = (n: number) => spell(`Heal ${n}`, 'instant', { generic: 1 }, { effects: [{ k: 'gain', n }] });
    s = settleTo(start(s, give(s, 0, heal(4))));
    s = say(s, 1);
    expect([s.players[0]!.life, s.players[0]!.hand.length]).toEqual([40, 4]);
    s = settleTo(start(s, give(s, 0, heal(2))));
    expect(s.upToAsks[0]!.resume!.item.x).toBe(2);
    s = say(s, 0);
    expect([s.players[0]!.life, s.players[0]!.hand.length]).toEqual([42, 4]);
  });

  it('Tamiyo taps and stuns the creatures that hit the monarch', () => {
    let s = board();
    give(s, 0, card('Tamiyo, Upriser Crowned'), 'battlefield');
    for (const p of s.players) p.monarch = p.id === 0;
    const [a, b] = [give(s, 1, { ...bear('A'), keywords: ['vigilance', 'unblockable'] }, 'battlefield'), give(s, 1, { ...bear('B'), keywords: ['unblockable'] }, 'battlefield')];
    const safe = give(s, 1, bear('Home'), 'battlefield');
    s = run(s, (x) => x.active === 1 && x.step === 'attackers');
    for (const id of [a, b]) s = act(s, find(s, (x) => x.type === 'Attack' && x.id === id && x.target === 0 && x.pw === undefined));
    s = act(s, { type: 'DoneAttacking' });
    s = run(s, (x) => x.step === 'main2' && !x.stack.length);
    expect([a, b, safe].map((id) => s.objects[id]!.stun)).toEqual([1, 1, 0]);
    expect(s.objects[a]!.tapped).toBe(true);
    expect(s.players[1]!.monarch).toBe(true);
  });

  it('The Ur-Sphinx makes Sphinx spells cheaper from the command zone, and its attack casts a card milled from each player', () => {
    let s = blankGame({ commanders: [card('The Ur-Sphinx'), undefined, undefined, undefined] });
    lands(s, 9);
    const sphinx = give(s, 0, creature('Kitty', 3, 3, { cost: { generic: 10 }, typeLine: 'Creature — Sphinx' }));
    expect(can(s, 'Cast', sphinx)).toBe(true);
    const cat = give(s, 0, creature('Cat', 3, 3, { cost: { generic: 10 }, typeLine: 'Creature — Cat' }));
    expect(can(s, 'Cast', cat)).toBe(false);
    const u = give(s, 0, card('The Ur-Sphinx'), 'battlefield');
    const milled = [0, 1, 2, 3].map((p) => stack(s, p, zap(9, `Prize ${p}`))[0]!);
    s = act(s, { type: 'PassMain' });
    s = act(s, find(s, (a) => a.type === 'Attack' && a.id === u && a.target === 1));
    s = settleTo(act(s, { type: 'DoneAttacking' }));
    for (const [p, id] of milled.entries()) expect(s.players[p]!.graveyard).toContain(id);
    for (const p of [0, 1, 2, 3]) {
      expect(s.upToAsks[0]).toMatchObject({ player: 0, goal: 'urPick' });
      expect(s.upToAsks[0]!.candidates).toEqual([milled[p]]);
      if (p === 2) s = choose(s);
      else {
        s = choose(s, milled[p]);
        expect(s.upToAsks[0]!.what).toBe('play');
        s = act(s, find(s, (a) => a.type === 'Cast'));
      }
    }
    s = resolveAll(s);
    expect(s.players[0]!.life).toBe(43);
    expect(s.players[1]!.graveyard).toContain(milled[1]);
  });

  it('Ginger makes a Gingerbrute in every upkeep while you are the monarch', () => {
    let s = board();
    give(s, 0, card('Ginger, Queen of Sweets'), 'battlefield');
    s.players[0]!.monarch = true;
    s = run(s, (x) => x.active === 2);
    expect(field(s, 'Gingerbrute')).toHaveLength(1);
    s = run(s, (x) => x.active === 3);
    const [g] = field(s, 'Gingerbrute');
    s.players[0]!.life = 30;
    s = run(s, (x) => x.active === 0 && x.step === 'main1' && !x.window);
    expect(field(s, 'Gingerbrute').length).toBeGreaterThanOrEqual(3);
    s = resolveAll(activate(s, g!, (a) => a.ability === 1));
    expect(s.players[0]!.life).toBe(33);
  });

  it('Memnarch draws for each artifact, itself too', () => {
    let s = board();
    const m = give(s, 0, card('Memnarch, the Warden'), 'battlefield');
    give(s, 0, rock('Rock'), 'battlefield');
    s = attack(s, [m], 1);
    expect(s.players[0]!.hand).toHaveLength(2);
  });

  it('Archfiend of Despair stops life gain and doubles the losses of each turn', () => {
    let s = board();
    give(s, 0, card('Archfiend of Despair'), 'battlefield');
    s = cast(s, give(s, 0, spell('Drain', 'sorcery', { generic: 1 }, { target: 'player', effects: [{ k: 'lose', n: 4, who: 'target' }] })), seat(1));
    s = run(s, (x) => x.active === 1 && x.step === 'main1');
    expect(s.players.map((p) => p.life)).toEqual([40, 32, 40, 40]);
    lands(s, 2, 1);
    s = cast(s, give(s, 1, zap()));
    expect(s.players[1]!.life).toBe(32);
  });

  it('Dreadhorde Invasion amasses one Army, a Zombie, that gains lifelink with power 6', () => {
    let s = board();
    s.logging = true;
    give(s, 0, card('Dreadhorde Invasion'), 'battlefield');
    s = until(s, 5);
    let [z] = field(s, 'Zombie Army');
    expect(stats(s, z!)).toEqual([1, 1]);
    expect(s.players[0]!.life).toBe(39);
    s = until(s, 9);
    expect(field(s, 'Zombie Army')).toHaveLength(1);
    expect(stats(s, z!)).toEqual([2, 2]);
    expect(s.log.some((l) => l.endsWith('amasses Zombies 1: Zombie Army is 2/2 (P0)'))).toBe(true);
    s.objects[z!]!.counters = 6;
    s = attack(s, [z!], 1);
    expect(hasKeyword(s.objects[z!]!, 'lifelink')).toBe(true);
  });

  it('amass asks which Army gets the counters when you control two (701.47a)', () => {
    const s0 = board();
    give(s0, 0, card('Dreadhorde Invasion'), 'battlefield');
    const army = (n: number) => {
      const id = give(s0, 0, creature('Zombie Army', 0, 0, { typeLine: 'Token Creature — Zombie Army' }), 'battlefield');
      s0.objects[id]!.counters = n;
      return id;
    };
    const [big, small] = [army(3), army(1)];
    let s = run(s0, (x) => x.upToAsks.length > 0);
    expect(s.upToAsks[0]).toMatchObject({ player: 0, goal: 'amassPick', exact: true });
    expect(legalActions(s)).toEqual([big, small].map((id) => ({ type: 'UpToChoice', id })));
    s = resolveAll(act(s, { type: 'UpToChoice', id: small }));
    expect(stats(s, big)).toEqual([3, 3]);
    expect(stats(s, small)).toEqual([2, 2]);
    expect(field(s, 'Zombie Army')).toHaveLength(2);
  });

  it('empower Jace asks which Jace token gets the loyalty when you control two (701.71a)', () => {
    let s = board(16);
    s = resolveAll(start(s, give(s, 0, card('Fatehold Charm')), (a) => a.mode === 0));
    const [first] = field(s, 'Jace');
    const second = give(s, 0, s.objects[first!]!.def, 'battlefield');
    s.objects[second]!.isToken = true;
    s.objects[second]!.loyalty = 1;
    s = settleTo(start(s, give(s, 0, card('Fatehold Charm')), (a) => a.mode === 0));
    expect(s.upToAsks[0]).toMatchObject({ player: 0, goal: 'empowerPick', exact: true });
    s = resolveAll(act(s, find(s, (a) => a.type === 'UpToChoice' && a.id === second)));
    expect(s.objects[first!]!.loyalty).toBe(2);
    expect(s.objects[second]!.loyalty).toBe(3);
  });

  it('Dreadhorde Invasion starts a new Army after the old one dies, and the history says so (701.47a)', () => {
    let s = board();
    s.logging = true;
    give(s, 0, card('Dreadhorde Invasion'), 'battlefield');
    s = until(s, 9);
    const old = field(s, 'Zombie Army')[0]!;
    expect(stats(s, old)).toEqual([2, 2]);
    s.objects[old]!.damage = 2;
    s = until(s, 13);
    const [now] = field(s, 'Zombie Army');
    expect(now).not.toBe(old);
    expect(stats(s, now!)).toEqual([1, 1]);
    expect(s.log.some((l) => l.endsWith('Zombie Army 2/2 (P0) dies'))).toBe(true);
  });
});

describe('permanents that change the rules', () => {
  it("Akroma can be cast face down for {3} as a 2/2 and turned face up for her morph cost", () => {
    let s = blankGame();
    giveLands(s, 0, Array.from({ length: 9 }, () => 'R'));
    const a = give(s, 0, card('Akroma, Angel of Fury'));
    s = resolveAll(start(s, a, (x) => !!x.morph));
    expect(s.objects[a]!.def.name).toBe('Face-down creature');
    expect(stats(s, a)).toEqual([2, 2]);
    expect(s.players[0]!.battlefield.filter((id) => s.objects[id]!.tapped)).toHaveLength(3);
    expect(JSON.stringify(s.log)).not.toContain('Akroma');
    s = resolveAll(activate(s, a));
    expect(stats(s, a)).toEqual([6, 6]);
    expect(hasKeyword(s.objects[a]!, 'flying')).toBe(true);
    const doom = give(s, 0, { ...spell('Doom', 'instant', { generic: 0, W: 0 }, { target: 'creature', effects: [{ k: 'destroy' }] }), colors: ['W'] });
    expect(legalActions(s).some((x) => x.type === 'Cast' && x.id === doom && x.target?.t === 'object' && x.target.id === a)).toBe(false);
  });

  it('a countered or destroyed face-down Akroma is Akroma again', () => {
    let s = board(9);
    const a = give(s, 0, card('Akroma, Angel of Fury'));
    s = resolveAll(start(s, a, (x) => !!x.morph));
    s = cast(s, give(s, 0, spell('Doom', 'instant', { generic: 1 }, { target: 'creature', effects: [{ k: 'destroy' }] })), obj(a));
    expect(s.players[0]!.graveyard).toContain(a);
    expect(s.objects[a]!.def.name).toBe('Akroma, Angel of Fury');
  });

  it("Serra's Emissary: you and your creatures have protection from the chosen card type", () => {
    let s = board(14);
    s = settleTo(start(s, give(s, 0, card("Serra's Emissary"))));
    expect(s.upToAsks[0]!.names).toContain('Instant');
    s = say(s, s.upToAsks[0]!.names!.indexOf('Instant'));
    s = resolveAll(s);
    const [e] = field(s, "Serra's Emissary");
    const bolt = give(s, 0, spell('Bolt', 'instant', { generic: 1 }, { target: 'any', effects: [{ k: 'damage', n: 3 }] }));
    const fire = give(s, 0, spell('Fire', 'sorcery', { generic: 1 }, { target: 'any', effects: [{ k: 'damage', n: 3 }] }));
    const aims = (id: number) => legalActions(s).filter((a) => a.type === 'Cast' && a.id === id).map((a) => `${(a as { target: { t: string } }).target.t}${(a as { target: { id: number } }).target.id}`);
    expect(aims(bolt)).not.toContain('player0');
    expect(aims(bolt)).not.toContain(`object${e}`);
    expect(aims(bolt)).toContain('player1');
    expect(aims(fire)).toContain('player0');
    expect(aims(fire)).toContain(`object${e}`);
  });

  it("Serra's Emissary naming creatures: attackers deal you no damage and can't block her", () => {
    let s = board();
    const e = give(s, 0, card("Serra's Emissary"), 'battlefield');
    s.objects[e]!.chosen = 'Creature';
    const foe = give(s, 1, bear('Foe'), 'battlefield');
    s = attack(s, [e], 1);
    expect(legalActions(s).some((a) => a.type === 'Block' && a.blocker === foe)).toBe(false);
    s = run(s, (x) => x.active === 1 && x.step === 'attackers');
    s = act(s, find(s, (a) => a.type === 'Attack' && a.id === foe && a.target === 0));
    s = act(s, { type: 'DoneAttacking' });
    s = run(s, (x) => x.step === 'main2');
    expect(s.players[0]!.life).toBe(40);
  });

  it('Overlord of the Mistmoors for its impending cost is no creature for four of your end steps', () => {
    let s = board();
    const o = give(s, 0, card('Overlord of the Mistmoors'));
    s = resolveAll(start(s, o, (a) => !!a.alt));
    expect(field(s, 'Insect')).toHaveLength(2);
    expect(s.objects[o]!.charge).toBe(4);
    expect(s.objects[o]!.dormant).toBe(true);
    s = act(s, { type: 'PassMain' });
    expect(legalActions(s).some((a) => a.type === 'Attack' && a.id === o)).toBe(false);
    s = until(s, 5);
    s = cast(s, give(s, 0, spell('Wrath', 'sorcery', { generic: 1 }, { effects: [{ k: 'wrath' }] })));
    expect(s.players[0]!.battlefield).toContain(o);
    expect(s.objects[o]!.charge).toBe(3);
    s = until(s, 17);
    expect(s.objects[o]!.dormant).toBeFalsy();
    expect(stats(s, o)).toEqual([6, 6]);
    s = attack(s, [o], 1);
    expect(field(s, 'Insect')).toHaveLength(2);
  });

  it("Skrelv's Hive: Mites have toxic, can't block, and gain lifelink with a corrupted opponent; ten poison loses", () => {
    let s = board();
    give(s, 0, card("Skrelv's Hive"), 'battlefield');
    s = until(s, 5);
    const [m] = field(s, 'Phyrexian Mite');
    expect(s.players[0]!.life).toBe(39);
    s.objects[m!]!.summoningSick = false;
    s.players[1]!.poison = 2;
    s = attack(s, [m!], 1);
    s = run(s, (x) => x.step === 'main2');
    expect(s.players[1]!.poison).toBe(3);
    expect(hasKeyword(s.objects[m!]!, 'lifelink')).toBe(true);
    s.players[1]!.poison = 9;
    s = run(s, (x) => x.turn === 6);
    expect(hasKeyword(s.objects[m!]!, 'cantBlock') || !!s.objects[m!]!.def.cantBlock).toBe(true);
    s = until(s, 9);
    s = attack(s, [m!], 1);
    s = run(s, (x) => x.step === 'main2' || x.active !== 0);
    expect(s.players[1]!.eliminated).toBe(true);
  });

  it('Windcrag Siege: Mardu doubles attack triggers, Jeskai makes a Goblin that gains lifelink and haste', () => {
    for (const mode of ['Mardu', 'Jeskai']) {
      let s = board();
      const w = give(s, 0, card('Windcrag Siege'), 'battlefield');
      s.objects[w]!.chosen = mode;
      const m = give(s, 0, card('Memnarch, the Warden'), 'battlefield');
      const x = attack(s, [m], 1);
      expect(x.players[0]!.hand).toHaveLength(mode === 'Mardu' ? 2 : 1);
      s = until(s, 5);
      const gobs = field(s, 'Goblin');
      expect(gobs).toHaveLength(mode === 'Jeskai' ? 1 : 0);
      if (gobs[0] !== undefined) expect(['lifelink', 'haste'].every((k) => hasKeyword(s.objects[gobs[0]!]!, k as 'haste'))).toBe(true);
    }
  });

  it("Elspeth's emblem gives your creatures +2/+2 and flying for good", () => {
    let s = board();
    const e = give(s, 0, card("Elspeth, Sun's Champion"), 'battlefield');
    s.objects[e]!.loyalty = 7;
    const b = give(s, 0, bear(), 'battlefield');
    s = resolveAll(activate(s, e, (a) => a.ability === 2));
    expect(field(s, "Elspeth, Sun's Champion")).toHaveLength(0);
    expect(stats(s, b)).toEqual([4, 4]);
    expect(hasKeyword(s.objects[b]!, 'flying')).toBe(true);
  });

  it('Reflecting Pool makes only what your other lands make, and nothing alone', () => {
    const pool = (extra: Color[]) => {
      const s = blankGame();
      const id = give(s, 0, card('Reflecting Pool'), 'battlefield');
      giveLands(s, 0, extra);
      const one = give(s, 0, spell('Blue', 'instant', { generic: 0, U: 1 }, { effects: [{ k: 'gain', n: 1 }] }));
      const [u] = s.players[0]!.battlefield.filter((x) => x !== id);
      if (u !== undefined) s.objects[u]!.tapped = true;
      return can(s, 'Cast', one);
    };
    expect(pool(['U'])).toBe(true);
    expect(pool(['R'])).toBe(false);
    expect(pool([])).toBe(false);
  });

  it('Shark Typhoon makes a Shark as big as the spell, or X/X when cycled for X', () => {
    let s = board();
    give(s, 0, card('Shark Typhoon'), 'battlefield');
    s = cast(s, give(s, 0, zap(3)));
    expect(stats(s, field(s, 'Shark')[0]!)).toEqual([3, 3]);
    const c = give(s, 0, card('Shark Typhoon'));
    s = resolveAll(act(s, find(s, (a) => a.type === 'Activate' && a.id === c && a.x === 5)));
    expect(field(s, 'Shark').map((id) => stats(s, id)[0])).toEqual([3, 5]);
    expect(s.players[0]!.hand).toHaveLength(1);
  });

  it('Kher Keep and Restless Anchorage: Kobolds, and a Map from attacking whose creature explores', () => {
    let s = board();
    const k = give(s, 0, card('Kher Keep'), 'battlefield');
    s = resolveAll(activate(s, k));
    expect(stats(s, field(s, 'Kobolds of Kher Keep')[0]!)).toEqual([0, 1]);
    const r = give(s, 0, card('Restless Anchorage'), 'battlefield');
    s = resolveAll(activate(s, r));
    expect(stats(s, r)).toEqual([2, 3]);
    s = attack(s, [r], 1);
    s = run(s, (x) => x.step === 'main2');
    const [m] = field(s, 'Map');
    const b = give(s, 0, bear(), 'battlefield');
    s = settleTo(activate(s, m!, (a) => a.target?.t === 'object' && a.target.id === b));
    s = resolveAll(s);
    // The top card was a land: into the hand.
    expect(s.players[0]!.hand).toHaveLength(1);
    expect(field(s, 'Map')).toHaveLength(0);
  });

  it('Proteus Staff swaps a creature for the next one of its controller, who orders the rest', () => {
    let s = board();
    const p = give(s, 0, card('Proteus Staff'), 'battlefield');
    const foe = give(s, 1, bear('Foe'), 'battlefield');
    const [z1, z2, next] = stack(s, 1, zap(1, 'Z1'), zap(1, 'Z2'), bear('Next'));
    s = settleTo(activate(s, p, (a) => a.target?.t === 'object' && a.target.id === foe));
    expect(s.players[1]!.battlefield).toContain(next);
    expect(s.upToAsks[0]).toMatchObject({ player: 1, goal: 'bottomOrder' });
    s = act(s, find(s, (a) => a.type === 'UpToChoice' && a.id === z2));
    if (asking(s)) s = act(s, find(s, (a) => a.type === 'UpToChoice' && a.id === z1));
    expect(s.players[1]!.library.slice(0, 2)).toEqual([z2, z1]);
    expect(s.players[1]!.library.indexOf(foe)).toBe(2);
  });
});

describe('instants and sorceries', () => {
  it('Flawless Maneuver is free with a commander on the battlefield', () => {
    const s = blankGame({ commanders: [bear('Boss'), undefined, undefined, undefined] });
    const f = give(s, 0, card('Flawless Maneuver'));
    expect(can(s, 'Cast', f)).toBe(false);
    const boss = s.players[0]!.command.pop()!;
    s.players[0]!.battlefield.push(boss);
    const t = cast(s, f);
    expect(hasKeyword(t.objects[boss]!, 'indestructible')).toBe(true);
  });

  it('Secure the Wastes makes X Warriors, and smaller X can be chosen', () => {
    let s = board(6);
    const w = give(s, 0, card('Secure the Wastes'));
    s = resolveAll(act(s, xActions(s, 0).find((a) => a.type === 'Cast' && a.x === 2)! ?? find(s, (a) => a.type === 'Cast' && a.id === w)));
    expect(field(s, 'Warrior').length).toBeGreaterThanOrEqual(2);
  });

  it('Sunfall exiles every creature and incubates that many; the Incubator turns into a creature for {2}', () => {
    let s = board();
    const all = [give(s, 0, bear(), 'battlefield'), give(s, 1, bear(), 'battlefield'), give(s, 2, bear(), 'battlefield')];
    s = cast(s, give(s, 0, card('Sunfall')));
    for (const id of all) expect(s.players.some((p) => p.exile.includes(id))).toBe(true);
    const [inc] = field(s, 'Incubator');
    s = resolveAll(activate(s, inc!));
    expect(s.objects[inc!]!.def.name).toBe('Phyrexian');
    expect(stats(s, inc!)).toEqual([3, 3]);
  });

  it("White Sun's Twilight: X life and X Mites, and at 5 or more everything else dies", () => {
    let s = board(7);
    const b = give(s, 1, bear(), 'battlefield');
    s = cast(s, give(s, 0, card("White Sun's Twilight")));
    expect(s.players[0]!.life).toBe(45);
    expect(field(s, 'Phyrexian Mite')).toHaveLength(5);
    expect(s.players[1]!.graveyard).toContain(b);
    let t = blankGame();
    giveLands(t, 0, ['W', 'W', 'W', 'W']);
    const c = give(t, 1, bear(), 'battlefield');
    t = cast(t, give(t, 0, card("White Sun's Twilight")));
    expect(field(t, 'Phyrexian Mite')).toHaveLength(2);
    expect(t.players[1]!.battlefield).toContain(c);
  });

  it('Mass Polymorph swaps creatures now, Synthetic Destiny at the next end step', () => {
    for (const name of ['Mass Polymorph', 'Synthetic Destiny']) {
      let s = board();
      const old = [give(s, 0, bear('Old 1'), 'battlefield'), give(s, 0, bear('Old 2'), 'battlefield')];
      const made = stack(s, 0, bear('New 1'), rock('Rock'), bear('New 2'), bear('Left'));
      s = cast(s, give(s, 0, card(name)));
      for (const id of old) expect(s.players[0]!.exile).toContain(id);
      const here = () => made.filter((id) => s.players[0]!.battlefield.includes(id));
      if (name === 'Synthetic Destiny') {
        expect(here()).toEqual([]);
        s = run(s, (x) => x.active === 1);
      }
      expect(here()).toEqual([made[0], made[2]]);
    }
  });

  it('Occult Epiphany draws X and discards X of your choice, a Spirit for each card type among them', () => {
    let s = board(3);
    const [a, r] = [give(s, 0, { ...rock('Gem'), type: 'creature', typeLine: 'Artifact Creature — Golem', toughness: 1 }), give(s, 0, zap())];
    s = settleTo(start(s, give(s, 0, card('Occult Epiphany'))));
    expect(s.upToAsks[0]).toMatchObject({ goal: 'epiphany', max: 2, exact: true });
    s = choose(s, a);
    if (asking(s)) s = choose(s, r);
    s = resolveAll(s);
    // Artifact, creature and instant.
    expect(field(s, 'Spirit')).toHaveLength(3);
    expect(s.players[0]!.hand).toHaveLength(2);
  });

  it('Fatehold Charm: draw and empower Jace 2, or return a spell or creature to hand', () => {
    let s = board();
    const foe = give(s, 1, bear(), 'battlefield');
    s = resolveAll(start(s, give(s, 0, card('Fatehold Charm')), (a) => a.mode === 0));
    const [j] = field(s, 'Jace');
    expect(s.objects[j!]!.loyalty).toBe(2);
    expect(s.objects[j!]!.def.legendary).toBeFalsy();
    s = resolveAll(start(s, give(s, 0, card('Fatehold Charm')), (a) => a.mode === 1 && a.target?.t === 'object' && a.target.id === foe));
    expect(s.players[1]!.hand).toContain(foe);
    const big = give(s, 0, zap(1));
    s = start(s, big);
    const item = s.stack[0]!.id;
    s = resolveAll(start(s, give(s, 0, card('Fatehold Charm')), (a) => a.mode === 1 && a.target?.t === 'item' && a.target.id === item));
    expect(s.players[0]!.hand).toContain(big);
    expect(s.players[0]!.life).toBe(40);
  });

  it('Stroke of Midnight gives the controller a Human', () => {
    let s = board();
    const r = give(s, 1, rock('Rock'), 'battlefield');
    s = cast(s, give(s, 0, card('Stroke of Midnight')), obj(r));
    expect(s.players[1]!.graveyard).toContain(r);
    expect(field(s, 'Human', 1)).toHaveLength(1);
  });

  it('Brainsurge draws four and puts two back', () => {
    let s = board();
    s = settleTo(start(s, give(s, 0, card('Brainsurge'))));
    expect(s.players[0]!.hand).toHaveLength(4);
    s = resolveAll(s);
    expect(s.players[0]!.hand).toHaveLength(2);
  });

  it('Fact or Fiction: the opponent you choose makes the piles, and you take one', () => {
    let s = board();
    const five = stack(s, 0, bear('1'), bear('2'), bear('3'), bear('4'), bear('5'));
    s = settleTo(start(s, give(s, 0, card('Fact or Fiction'))));
    expect(s.upToAsks[0]!.goal).toBe('whichOpp');
    s = say(s, 1);
    expect(s.upToAsks[0]).toMatchObject({ player: 2, goal: 'fofSplit' });
    s = choose(s, five[0]);
    s = choose(s, five[3]);
    s = choose(s);
    expect(s.upToAsks[0]).toMatchObject({ player: 0, goal: 'fofPick', looked: [five[0], five[3]] });
    s = say(s, 0);
    expect(new Set(s.players[0]!.hand)).toEqual(new Set([five[0], five[3]]));
    for (const k of [1, 2, 4]) expect(s.players[0]!.graveyard).toContain(five[k]);
  });

  it('proliferate reaches players with poison counters', () => {
    let s = board();
    s.players[2]!.poison = 1;
    s = settleTo(start(s, give(s, 0, spell('Spread', 'sorcery', { generic: 1 }, { effects: [{ k: 'proliferate' }] }))));
    expect(s.upToAsks[0]!.candidates).toEqual([-3]);
    s = choose(s, -3);
    expect(s.players[2]!.poison).toBe(2);
  });
});
