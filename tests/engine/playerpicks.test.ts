import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { CardLibrary } from '../../src/data/library';
import { cloneState, creatureStats, legalActions, type Action, type CardDef, type GameState } from '../../src/engine';
import { visibleExile } from '../../src/ui/table';
import { act, blankGame, creature, find, give, giveLands, resolveAll, spell } from '../helpers/scenario';

// Choices the engine used to make for the player (claude-todo.md items 1-5), now asked.
const lib: CardLibrary = JSON.parse(readFileSync('public/data/cards.json', 'utf8'));
const card = (name: string): CardDef => {
  const d = lib[name];
  if (!d) throw new Error(`missing ${name}`);
  expect(d.flagged).toBeUndefined();
  return d;
};
const artifact = (name: string, mv = 1): CardDef => ({ ...creature(name, 0, 0), type: 'artifact', typeLine: 'Artifact', cost: { generic: mv } });
const enchantment = (name: string): CardDef => ({ ...creature(name, 0, 0), type: 'enchantment', typeLine: 'Enchantment' });

/** Pass priority until someone has to answer an ask (or the stack is empty). */
function until(s: GameState): GameState {
  const open = () => s.upToAsks.length || s.targetAsks.length || s.discards.length || s.sacrifices.length || s.pickAsks.length;
  for (let n = 0; n < 60 && s.stack.length && !open(); n++) s = act(s, { type: 'PassPriority' });
  return s;
}
const castIt = (s: GameState, id: number, pred: (a: Action) => boolean = () => true) => until(act(s, find(s, (a) => a.type === 'Cast' && a.id === id && pred(a))));
const use = (s: GameState, id: number, pred: (a: Action) => boolean = () => true) => act(s, find(s, (a) => a.type === 'Activate' && a.id === id && pred(a)));
const ask = (s: GameState) => s.upToAsks[0]!;
const choose = (s: GameState, ...ids: number[]) => {
  for (const id of ids) s = act(s, { type: 'UpToChoice', id });
  return s;
};
const none = (s: GameState) => act(s, { type: 'UpToChoice' });
const at = (id: number) => (a: Action) => (a.type === 'Cast' || a.type === 'Activate') && a.target?.t === 'object' && a.target.id === id;

describe('"with the greatest power" sacrifices', () => {
  const doom = () => {
    const s = blankGame();
    giveLands(s, 0, ['W', 'B', 'R']);
    return { s, id: give(s, 0, card('Crackling Doom')) };
  };
  it('the player picks among creatures tied for the greatest power, and no others', () => {
    const { s: s0, id } = doom();
    const a = give(s0, 1, creature('A', 4, 1), 'battlefield');
    const b = give(s0, 1, creature('B', 4, 6), 'battlefield');
    const small = give(s0, 1, creature('Small', 1, 1), 'battlefield');
    let s = castIt(s0, id);
    expect(s.decider).toBe(1);
    expect(legalActions(s).map((x) => (x as { id: number }).id).sort()).toEqual([a, b].sort());
    s = resolveAll(act(s, { type: 'SacrificeChoice', id: b }));
    expect(s.players[1]!.graveyard).toEqual([b]);
    expect(s.players[1]!.battlefield).toEqual(expect.arrayContaining([a, small]));
  });
  it('a single greatest creature goes without asking', () => {
    const { s: s0, id } = doom();
    const big = give(s0, 1, creature('Big', 4, 4), 'battlefield');
    give(s0, 1, creature('Small', 1, 1), 'battlefield');
    const s = castIt(s0, id);
    expect(s.sacrifices).toEqual([]);
    expect(s.players[1]!.graveyard).toEqual([big]);
  });
  it('Consumed by Greed: the caster picks the creature card the gift returns', () => {
    let s = blankGame();
    giveLands(s, 0, ['B', 'B', 'B', 'B']);
    const cheap = give(s, 0, creature('Cheap', 1, 1), 'graveyard');
    give(s, 0, creature('Dear', 6, 6, { cost: { generic: 6 } }), 'graveyard');
    s = castIt(s, give(s, 0, card('Consumed by Greed')), (a) => a.type === 'Cast' && !!a.gift);
    expect(ask(s)).toMatchObject({ goal: 'giftTo', seats: [1, 2, 3] });
    const hands = s.players.map((p) => p.hand.length);
    s = until(act(s, { type: 'UpToChoice', x: 2 }));
    // The card is a target, chosen as the spell is cast (601.2c).
    expect(s.stack).toHaveLength(1);
    expect(ask(s)).toMatchObject({ goal: 'regrow', exact: true });
    s = resolveAll(choose(s, cheap));
    expect(s.players.slice(1).map((p, k) => p.hand.length - hands[k + 1]!)).toEqual([0, 0, 1]);
    expect(s.players[0]!.hand).toContain(cheap);
  });
});

describe('hideaway', () => {
  /** Mosswort Bridge played with these four cards on top; the player hides `pick`. */
  const hide = (defs: CardDef[], pick: number) => {
    let s = blankGame();
    const bridge = give(s, 0, card('Mosswort Bridge'));
    const top = defs.map((d) => give(s, 0, d, 'library'));
    s = until(act(s, { type: 'PlayLand', id: bridge }));
    expect(ask(s)).toMatchObject({ what: 'cards', goal: 'hideaway', max: 1, exact: true });
    expect([...ask(s).candidates].sort()).toEqual([...top].sort());
    s = choose(s, top[pick]!);
    return { s, bridge, top };
  };
  const four = (d: CardDef) => [creature('X1', 1, 1), creature('X2', 5, 5, { cost: { generic: 7 } }), creature('X3', 1, 1), d];
  /** The Bridge untapped with total power 10, activated and resolved. */
  const open = (s: GameState, bridge: number) => {
    s = cloneState(s);
    give(s, 0, creature('Huge', 10, 10), 'battlefield');
    s.objects[bridge]!.tapped = false;
    giveLands(s, 0, ['G']);
    return until(use(s, bridge));
  };

  it('the player hides any of the cards, face down, and the rest go to the bottom', () => {
    const { s, bridge, top } = hide(four(creature('Mine', 2, 2)), 3);
    expect(s.objects[bridge]!.hidden).toBe(top[3]);
    expect(s.players[0]!.exile).toEqual([top[3]]);
    expect([...s.players[0]!.library.slice(0, 3)].sort()).toEqual(top.slice(0, 3).sort());
    expect(visibleExile(s.objects[top[3]!]!, 0)).toBe(true);
    expect(visibleExile(s.objects[top[3]!]!, 1)).toBe(false);
    expect(s.log.join()).not.toContain('Mine');
  });
  it('a hidden creature is cast: it uses the stack, then enters', () => {
    const { s: s0, bridge, top } = hide(four(creature('Mine', 2, 2)), 3);
    let s = open(s0, bridge);
    expect(ask(s).what).toBe('play');
    s = act(s, find(s, (a) => a.type === 'Cast' && a.id === top[3]));
    expect(s.stack.map((i) => i.kind)).toEqual(['spell']);
    expect(s.objects[top[3]!]!.faceDown).toBeUndefined();
    s = resolveAll(s);
    expect(s.players[0]!.battlefield).toContain(top[3]);
    expect(s.players[0]!.spellsTurn?.n).toBe(1);
  });
  it('a hidden sorcery is cast with the target the player names', () => {
    const bolt = spell('Bolt', 'sorcery', { generic: 5 }, { target: 'creature', effects: [{ k: 'damage', n: 3 }] });
    const { s: s0, bridge, top } = hide(four(bolt), 3);
    const s1 = cloneState(s0);
    const a = give(s1, 1, creature('A', 2, 2), 'battlefield');
    const b = give(s1, 2, creature('B', 3, 3), 'battlefield');
    let s = open(s1, bridge);
    s = resolveAll(act(s, find(s, (x) => x.type === 'Cast' && x.id === top[3] && at(b)(x))));
    expect(s.players[2]!.graveyard).toContain(b);
    expect(s.players[1]!.battlefield).toContain(a);
  });
  it('not playing it keeps it hidden for another time', () => {
    const { s: s0, bridge, top } = hide(four(creature('Mine', 2, 2)), 3);
    let s = none(open(s0, bridge));
    expect(s.players[0]!.exile).toEqual([top[3]]);
    expect(s.objects[top[3]!]!.impulse).toBeUndefined();
    expect(legalActions(s).some((a) => a.type === 'Cast' && a.id === top[3])).toBe(false);
    s = cloneState(s);
    s.objects[bridge]!.tapped = false;
    giveLands(s, 0, ['G']);
    s = until(use(s, bridge));
    expect(ask(s).what).toBe('play');
  });
  it('a hidden land needs an unused land drop', () => {
    const { s: s0, bridge, top } = hide(four({ ...card('Forest') }), 3);
    // Mosswort Bridge itself was this turn's land.
    let s = open(s0, bridge);
    expect(s.upToAsks).toEqual([]);
    expect(s.players[0]!.exile).toEqual([top[3]]);
    const s1 = cloneState(s0);
    s1.players[0]!.landsPlayed = 0;
    s = open(s1, bridge);
    s = act(s, { type: 'PlayLand', id: top[3]! });
    expect(s.players[0]!.battlefield).toContain(top[3]);
    expect(s.players[0]!.landsPlayed).toBe(1);
  });
  it('an X spell is cast with X = 0, however much mana there is', () => {
    const { s: s0, bridge, top } = hide(four(creature('Hydra', 1, 1, { xCost: true })), 3);
    const s = open(s0, bridge);
    expect(legalActions(s)).toEqual([{ type: 'UpToChoice' }, expect.objectContaining({ type: 'Cast', id: top[3], x: 0 })]);
  });
});

describe('older targets and modes', () => {
  it('Monstrous Onslaught: X is locked in on casting, and the player divides it', () => {
    let s = blankGame();
    giveLands(s, 0, ['G', 'G', 'G', 'G', 'G']);
    const big = give(s, 0, creature('Big', 5, 5), 'battlefield');
    const a = give(s, 1, creature('A', 4, 4), 'battlefield');
    const b = give(s, 2, creature('B', 4, 4), 'battlefield');
    const onslaught = give(s, 0, card('Monstrous Onslaught'));
    s = act(s, find(s, (x) => x.type === 'Cast' && x.id === onslaught));
    // Divided as the spell is cast (601.2d), not as it resolves.
    expect(ask(s)).toMatchObject({ what: 'divide', n: 5 });
    s = act(s, { type: 'UpToChoice', id: a, x: 1 });
    s = act(s, { type: 'UpToChoice', id: b, x: 4 });
    expect(s.objects[b]!.damage).toBe(0);
    s = cloneState(s);
    s.players[0]!.battlefield = s.players[0]!.battlefield.filter((x) => x !== big);
    s.players[0]!.graveyard.push(big);
    s = resolveAll(s);
    expect(s.objects[a]!.damage).toBe(1);
    expect(s.players[2]!.graveyard).toContain(b);
  });
  it('Angel of the Ruins: the player picks the second target, or stops at one', () => {
    const s0 = blankGame();
    giveLands(s0, 0, ['W', 'W', 'W', 'W', 'W', 'W', 'W']);
    const a = give(s0, 1, artifact('A', 5), 'battlefield');
    const b = give(s0, 2, enchantment('B'), 'battlefield');
    const c = give(s0, 3, artifact('C', 3), 'battlefield');
    let s = castIt(s0, give(s0, 0, card('Angel of the Ruins')));
    s = until(act(s, find(s, (x) => x.type === 'ChooseTarget' && x.target.t === 'object' && x.target.id === a)));
    expect(ask(s)).toMatchObject({ what: 'exile', max: 1, best: [c] });
    const picked = resolveAll(choose(s, b));
    expect(picked.players[2]!.exile).toEqual([b]);
    expect(picked.players[3]!.battlefield).toContain(c);
    const stopped = resolveAll(none(s));
    expect(stopped.players[1]!.exile).toEqual([a]);
    expect(stopped.players[2]!.battlefield).toContain(b);
  });
  it.each([0, 1, 2])('read ahead: The Elder Dragon War starts at the chosen chapter (%i)', (k) => {
    const s0 = blankGame();
    giveLands(s0, 0, ['R', 'R', 'R', 'R']);
    give(s0, 1, creature('Foe', 2, 2), 'battlefield');
    give(s0, 0, creature('Card', 1, 1));
    const saga = give(s0, 0, card('The Elder Dragon War'));
    let s = castIt(s0, saga);
    expect(ask(s)).toMatchObject({ what: 'name', goal: 'readAhead', names: ['Chapter I', 'Chapter II', 'Chapter III'] });
    s = act(s, { type: 'UpToChoice', x: k });
    expect(s.objects[saga]!.counters).toBe(k + 1);
    s = until(s);
    expect(s.players[1]!.life).toBe(k === 0 ? 38 : 40);
    expect(s.upToAsks[0]?.goal === 'celes').toBe(k === 1);
    expect(s.players[0]!.battlefield.some((id) => s.objects[id]!.isToken)).toBe(k === 2);
  });
  it('Ram Through and Elder Gargaroth already ask: the creature that bites, and the mode', () => {
    let s = blankGame();
    giveLands(s, 0, ['G', 'G']);
    const a = give(s, 0, creature('A', 5, 5), 'battlefield');
    const b = give(s, 0, creature('B', 3, 3), 'battlefield');
    const foe = give(s, 1, creature('Foe', 6, 6), 'battlefield');
    const ram = give(s, 0, card('Ram Through'));
    expect(legalActions(s).flatMap((x) => (x.type === 'Cast' && x.id === ram ? [x.with] : []))).toEqual([a, b]);
    s = resolveAll(castIt(s, ram, (x) => x.type === 'Cast' && x.with === b));
    expect(s.objects[foe]!.damage).toBe(3);

    s = blankGame();
    const g = give(s, 0, card('Elder Gargaroth'), 'battlefield');
    s = act(act(s, { type: 'PassMain' }), { type: 'Attack', id: g, target: 1 });
    s = act(s, { type: 'DoneAttacking' });
    expect(legalActions(s).map((x) => x.type)).toEqual(['ChooseMode', 'ChooseMode', 'ChooseMode']);
  });
});

describe('artifact and tap costs', () => {
  it("Master Transmuter: the player picks the artifact returned and the one put onto the battlefield, or none", () => {
    const s0 = blankGame();
    giveLands(s0, 0, ['U']);
    const mt = give(s0, 0, card('Master Transmuter'), 'battlefield');
    const rock = give(s0, 0, artifact('Rock', 1), 'battlefield');
    const relic = give(s0, 0, artifact('Relic', 4), 'battlefield');
    const x = give(s0, 0, artifact('X', 7));
    const y = give(s0, 0, artifact('Y', 2));
    let s = use(s0, mt);
    expect(ask(s)).toMatchObject({ goal: 'costReturn', exact: true, best: [rock] });
    expect([...ask(s).candidates].sort()).toEqual([mt, rock, relic].sort());
    s = until(choose(s, relic));
    expect(s.players[0]!.hand).toContain(relic);
    expect(ask(s)).toMatchObject({ what: 'toBattlefield', best: [x] });
    expect(choose(s, y).players[0]!.battlefield).toContain(y);
    expect(none(s).players[0]!.hand).toEqual(expect.arrayContaining([relic, x, y]));
  });
  it("Master Transmuter: the engine's pick returns a card, not a token that would stop existing", () => {
    const s0 = blankGame();
    giveLands(s0, 0, ['U']);
    const thopter = give(s0, 0, { ...artifact('Thopter', 0), token: true } as CardDef, 'battlefield');
    s0.objects[thopter]!.isToken = true;
    const mt = give(s0, 0, card('Master Transmuter'), 'battlefield');
    const vessel = give(s0, 0, artifact('Vessel', 2), 'battlefield');
    const s = use(s0, mt);
    expect(ask(s).candidates).toContain(thopter);
    expect(ask(s).best).not.toEqual([thopter]);
    expect(ask(s).candidates.indexOf(thopter)).toBe(ask(s).candidates.length - 1);
    expect([mt, vessel]).toContain(ask(s).best?.[0]);
  });
  it('Sai: the player picks both artifacts before anyone can respond', () => {
    const s0 = blankGame();
    giveLands(s0, 0, ['U', 'U']);
    const sai = give(s0, 0, card('Sai, Master Thopterist'), 'battlefield');
    const ids = ['A', 'B', 'C'].map((n, k) => give(s0, 0, artifact(n, k + 1), 'battlefield'));
    let s = use(s0, sai);
    expect(ask(s)).toMatchObject({ goal: 'costSac', max: 2, exact: true, player: 0 });
    expect(legalActions(s).every((a) => a.type === 'UpToChoice' && a.id !== undefined)).toBe(true);
    s = choose(s, ids[1]!, ids[2]!);
    expect(s.players[0]!.graveyard.sort()).toEqual([ids[1], ids[2]]);
    expect(s.stack).toHaveLength(1);
    s = resolveAll(s);
    expect(s.players[0]!.hand).toHaveLength(1);
  });
  it('Whirler Rogue: the player picks the artifacts that tap', () => {
    const s0 = blankGame();
    const rogue = give(s0, 0, card('Whirler Rogue'), 'battlefield');
    const ids = ['A', 'B', 'C'].map((n) => give(s0, 0, artifact(n), 'battlefield'));
    let s = use(s0, rogue);
    expect(ask(s)).toMatchObject({ goal: 'costTap', max: 2 });
    s = choose(s, ids[0]!, ids[2]!);
    expect(ids.map((i) => s.objects[i]!.tapped)).toEqual([true, false, true]);
  });
  it('Myr Battlesphere: the player picks how many Myr tap; the damage goes to what it attacks', () => {
    const s0 = blankGame();
    const sphere = give(s0, 0, card('Myr Battlesphere'), 'battlefield');
    const myr = [1, 2, 3].map(() => give(s0, 0, creature('Myr', 1, 1, { typeLine: 'Token Artifact Creature — Myr' }), 'battlefield', { token: true }));
    const pw = give(s0, 1, { ...creature('Walker', 0, 0), type: 'planeswalker', typeLine: 'Legendary Planeswalker', loyalty: 5 }, 'battlefield');
    s0.objects[pw]!.loyalty = 5;
    const swing = (walker: boolean) => {
      const s = act(act(s0, { type: 'PassMain' }), { type: 'Attack', id: sphere, target: 1, ...(walker ? { pw } : {}) });
      return until(act(s, { type: 'DoneAttacking' }));
    };
    let s = swing(false);
    expect(ask(s)).toMatchObject({ goal: 'myr', max: 3 });
    const skipped = none(s);
    expect(creatureStats(skipped, skipped.objects[sphere]!)[0]).toBe(4);
    s = none(choose(s, myr[1]!, myr[2]!));
    expect(myr.map((i) => s.objects[i]!.tapped)).toEqual([false, true, true]);
    expect(creatureStats(s, s.objects[sphere]!)[0]).toBe(6);
    expect(s.players[1]!.life).toBe(38);
    s = none(choose(swing(true), myr[0]!));
    expect(s.objects[pw]!.loyalty).toBe(4);
    expect(s.players[1]!.life).toBe(40);
  });
});

describe('Sublime Epiphany', () => {
  it('the caster picks the ability it counters', () => {
    let s = blankGame();
    giveLands(s, 0, ['U', 'U', 'U', 'U', 'U', 'U']);
    const pinger = (n: string) => creature(n, 1, 1, { activated: [{ tap: true, effects: [{ k: 'gain', n: 5 }] }] });
    const a = give(s, 0, pinger('Mine'), 'battlefield');
    const b = give(s, 1, pinger('Low'), 'battlefield');
    const c = give(s, 1, pinger('High'), 'battlefield');
    const epiphany = give(s, 0, card('Sublime Epiphany'));
    s = act(use(s, a), { type: 'PassPriority' });
    s = use(use(s, b), c);
    while (s.decider !== 0) s = act(s, { type: 'PassPriority' });
    // Mode 2 alone is the set whose only bit is bit 1.
    s = castIt(s, epiphany, (x) => x.type === 'Cast' && x.mode === 1);
    expect(ask(s)).toMatchObject({ goal: 'counterAbility', names: ["High's ability", "Low's ability", "Mine's ability"] });
    s = resolveAll(act(s, { type: 'UpToChoice', x: 1 }));
    expect(s.players[1]!.life).toBe(45);
    expect(s.players[0]!.life).toBe(45);
  });
});
