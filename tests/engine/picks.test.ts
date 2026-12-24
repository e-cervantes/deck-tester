import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { CardLibrary } from '../../src/data/library';
import { legalActions, type Action, type CardDef, type GameState } from '../../src/engine';
import { act, blankGame, creature, give, giveLands, resolveAll } from '../helpers/scenario';

// The engine picks listed in claude-todo.md ("Engine: choices the engine still makes for the player"), now asked.
const lib: CardLibrary = JSON.parse(readFileSync('public/data/cards.json', 'utf8'));
const card = (name: string): CardDef => {
  const d = lib[name];
  if (!d) throw new Error(`missing ${name}`);
  expect(d.flagged).toBeUndefined();
  return d;
};
const artifact = (name: string, mv = 1): CardDef => ({ ...creature(name, 0, 0), type: 'artifact', typeLine: 'Artifact', cost: { generic: mv } });
/** Pass priority until someone has to answer an ask (or the stack is empty). */
function until(s: GameState): GameState {
  for (let n = 0; n < 60 && s.stack.length && !s.upToAsks.length && !s.targetAsks.length && !s.sacrifices.length && !s.discards.length; n++) s = act(s, { type: 'PassPriority' });
  return s;
}
const castIt = (s: GameState, id: number, pred: (a: Action) => boolean = () => true) => until(act(s, legalActions(s).find((a) => a.type === 'Cast' && a.id === id && pred(a)) as Action));
const ask = (s: GameState) => s.upToAsks[0]!;
const choose = (s: GameState, ...ids: number[]) => {
  for (const id of ids) s = act(s, { type: 'UpToChoice', id });
  return s;
};
const stop = (s: GameState) => act(s, { type: 'UpToChoice' });
const named = (s: GameState, x: number) => act(s, { type: 'UpToChoice', x });
const play = (s: GameState, id: number) => act(s, legalActions(s).find((a) => a.type === 'PlayLand' && a.id === id) as Action);

describe('choices the engine used to make', () => {
  it('"Sacrifices a creature with the greatest power": the player chooses among the tied creatures only', () => {
    let s = blankGame();
    giveLands(s, 0, ['R', 'W', 'B']);
    const a = give(s, 1, creature('Ogre A', 4, 4), 'battlefield');
    const b = give(s, 1, creature('Ogre B', 4, 4), 'battlefield');
    const small = give(s, 1, creature('Goblin', 1, 1), 'battlefield');
    s = castIt(s, give(s, 0, card('Crackling Doom')));
    expect(s.sacrifices[0]).toMatchObject({ player: 1, greatest: true });
    expect(s.decider).toBe(1);
    const offered = legalActions(s).map((x) => (x as { id?: number }).id);
    expect(offered.sort()).toEqual([a, b].sort());
    expect(offered).not.toContain(small);
    s = act(s, { type: 'SacrificeChoice', id: b });
    expect(s.players[1]!.graveyard).toContain(b);
    expect(s.players[1]!.battlefield).toContain(a);
  });

  it('with one creature of greatest power there is nothing to choose', () => {
    let s = blankGame();
    giveLands(s, 0, ['R', 'W', 'B']);
    const big = give(s, 1, creature('Ogre', 4, 4), 'battlefield');
    give(s, 1, creature('Goblin', 1, 1), 'battlefield');
    s = resolveAll(castIt(s, give(s, 0, card('Crackling Doom'))));
    expect(s.sacrifices).toHaveLength(0);
    expect(s.players[1]!.graveyard).toContain(big);
  });

  it('Hideaway: the player chooses the card; a hidden sorcery is cast for free', () => {
    let s = blankGame();
    const filler = give(s, 0, creature('Filler', 1, 1), 'library');
    const bear = give(s, 0, { ...creature('Bear', 2, 2), cost: { generic: 2 } }, 'library');
    const draw = give(s, 0, { ...creature('Divination', 0, 0), type: 'sorcery', typeLine: 'Sorcery', cost: { generic: 3 }, spell: { effects: [{ k: 'draw', n: 2 }] } } as CardDef, 'library');
    const top = [...s.players[0]!.library].slice(-4).reverse();
    const bridge = give(s, 0, card('Mosswort Bridge'));
    s = until(play(s, bridge));
    expect(ask(s)).toMatchObject({ what: 'cards', goal: 'hideaway', exact: true, max: 1 });
    expect(ask(s).candidates).toEqual(top);
    s = resolveAll(choose(s, draw));
    expect(s.objects[bridge]!.hidden).toBe(draw);
    expect(s.players[0]!.exile).toContain(draw);
    // The other three went to the bottom.
    expect(s.players[0]!.library.slice(0, 3).sort()).toEqual([filler, bear, top.find((id) => ![filler, bear, draw].includes(id))!].sort());
    // Total power 10: play the hidden sorcery without paying for it.
    give(s, 0, creature('Huge', 10, 10), 'battlefield');
    giveLands(s, 0, ['G']);
    s.objects[bridge]!.tapped = false;
    const hand = s.players[0]!.hand.length;
    s = resolveAll(act(s, legalActions(s).find((a) => a.type === 'Activate' && a.id === bridge) as Action));
    expect(s.players[0]!.hand.length).toBe(hand + 2);
    expect(s.players[0]!.graveyard).toContain(draw);
  });

  it('Read ahead: the player chooses the chapter to start at', () => {
    let s = blankGame();
    giveLands(s, 0, ['R', 'R', 'R', 'R']);
    const war = give(s, 0, card('The Elder Dragon War'));
    s = act(s, legalActions(s).find((a) => a.type === 'Cast' && a.id === war) as Action);
    for (let n = 0; n < 20 && !s.upToAsks.length; n++) s = act(s, { type: 'PassPriority' });
    expect(ask(s)).toMatchObject({ what: 'name', goal: 'readAhead', names: ['Chapter I', 'Chapter II', 'Chapter III'] });
    expect(s.objects[war]!.counters).toBe(0);
    s = resolveAll(named(s, 2));
    expect(s.players[0]!.battlefield.map((id) => s.objects[id]!.def.name)).toContain('Dragon');
    expect(s.players[0]!.graveyard).toContain(war);
  });

  it('Angel of the Ruins: the second artifact or enchantment is the player\'s choice', () => {
    let s = blankGame();
    giveLands(s, 0, ['W', 'W', 'W', 'W', 'W', 'W', 'W']);
    const x = give(s, 1, artifact('Rock', 5), 'battlefield');
    const y = give(s, 2, artifact('Pebble', 1), 'battlefield');
    const z = give(s, 3, artifact('Boulder', 3), 'battlefield');
    const angel = give(s, 0, card('Angel of the Ruins'));
    s = act(s, legalActions(s).find((a) => a.type === 'Cast' && a.id === angel) as Action);
    s = until(s);
    for (let n = 0; n < 20 && !s.targetAsks.length && !s.upToAsks.length; n++) s = act(s, { type: 'PassPriority' });
    s = act(s, { type: 'ChooseTarget', item: s.targetAsks[0]!, target: { t: 'object', id: x } });
    s = until(s);
    expect(ask(s)).toMatchObject({ what: 'exile', max: 1 });
    // The Angel is an artifact creature, so it may exile itself too; the first target is gone.
    expect(ask(s).candidates.sort()).toEqual([y, z, angel].sort());
    expect(ask(s).best).toEqual([z]);
    s = resolveAll(choose(s, y));
    expect(s.players[1]!.exile).toContain(x);
    expect(s.players[2]!.exile).toContain(y);
    expect(s.players[3]!.battlefield).toContain(z);
  });

  it('Monstrous Onslaught: the caster divides the damage', () => {
    let s = blankGame();
    giveLands(s, 0, ['G', 'G', 'G', 'G', 'G']);
    give(s, 0, creature('Big', 4, 4), 'battlefield');
    const a = give(s, 1, creature('A', 2, 2), 'battlefield');
    const b = give(s, 2, creature('B', 5, 5), 'battlefield');
    s = castIt(s, give(s, 0, card('Monstrous Onslaught')));
    expect(ask(s)).toMatchObject({ what: 'divide', n: 4 });
    s = act(s, { type: 'UpToChoice', id: a, x: 1 });
    s = resolveAll(act(s, { type: 'UpToChoice', id: b, x: 3 }));
    expect(s.objects[a]!.damage).toBe(1);
    expect(s.objects[b]!.damage).toBe(3);
  });

  it('Master Transmuter: the player chooses the artifact to return and the one to put onto the battlefield', () => {
    let s = blankGame();
    giveLands(s, 0, ['U']);
    const mt = give(s, 0, card('Master Transmuter'), 'battlefield');
    const cheap = give(s, 0, artifact('Cheap', 1), 'battlefield');
    const dear = give(s, 0, artifact('Dear', 6), 'battlefield');
    const inHand = give(s, 0, artifact('Spare', 2));
    const bigHand = give(s, 0, artifact('Colossus', 9));
    s = act(s, legalActions(s).find((a) => a.type === 'Activate' && a.id === mt) as Action);
    expect(ask(s)).toMatchObject({ what: 'cards', goal: 'returnArtifact', exact: true, max: 1 });
    expect(ask(s).candidates).toEqual(expect.arrayContaining([cheap, dear, mt]));
    s = until(choose(s, dear));
    expect(s.players[0]!.hand).toContain(dear);
    expect(s.players[0]!.battlefield).toContain(cheap);
    expect(ask(s)).toMatchObject({ what: 'cards', goal: 'heroToField', zone: 'hand', best: [bigHand] });
    s = resolveAll(choose(s, inHand));
    expect(s.players[0]!.battlefield).toContain(inHand);
    expect(s.players[0]!.hand).toContain(bigHand);
  });

  it('Sai: the player chooses the two artifacts to sacrifice', () => {
    let s = blankGame();
    giveLands(s, 0, ['U', 'U']);
    const sai = give(s, 0, card('Sai, Master Thopterist'), 'battlefield');
    const [a, b, c] = ['A', 'B', 'C'].map((n) => give(s, 0, artifact(n, 2), 'battlefield')) as [number, number, number];
    s = act(s, legalActions(s).find((x) => x.type === 'Activate' && x.id === sai) as Action);
    expect(ask(s)).toMatchObject({ what: 'cards', goal: 'sacArtifacts', exact: true, max: 2 });
    s = resolveAll(choose(s, a, c));
    expect(s.players[0]!.graveyard).toEqual(expect.arrayContaining([a, c]));
    expect(s.players[0]!.battlefield).toContain(b);
    expect(s.players[0]!.hand).toHaveLength(1);
  });

  it('Myr Battlesphere: the player chooses how many Myr to tap', () => {
    let s = blankGame();
    const sphere = give(s, 0, card('Myr Battlesphere'), 'battlefield', { ready: true });
    const myr = [1, 2, 3].map((n) => give(s, 0, { ...artifact(`Myr ${n}`), type: 'creature', typeLine: 'Artifact Creature — Myr', power: 1, toughness: 1 }, 'battlefield', { ready: true }));
    s = act(s, { type: 'PassMain' });
    s = act(s, { type: 'Attack', id: sphere, target: 1 });
    s = act(s, { type: 'DoneAttacking' });
    s = until(s);
    for (let n = 0; n < 20 && !s.upToAsks.length; n++) s = act(s, { type: 'PassPriority' });
    expect(ask(s)).toMatchObject({ what: 'cards', goal: 'battlesphere', max: 3 });
    s = stop(choose(s, myr[0]!, myr[1]!));
    expect(s.players[1]!.life).toBe(38);
    expect(s.objects[myr[0]!]!.tapped).toBe(true);
    expect(s.objects[myr[2]!]!.tapped).toBe(false);
  });

  it('Sublime Epiphany: the caster chooses which ability on the stack to counter', () => {
    let s = blankGame();
    giveLands(s, 0, ['U', 'U', 'U', 'U', 'U', 'U']);
    const se = give(s, 0, card('Sublime Epiphany'));
    // Two triggered abilities on the stack: an opponent's and the caster's own.
    const theirs = { id: s.nextItemId++, kind: 'ability' as const, source: 0, sourceName: 'Their Trigger', controller: 1, target: null, ability: { effects: [{ k: 'draw', n: 1 } as const] } };
    const mine = { id: s.nextItemId++, kind: 'ability' as const, source: 0, sourceName: 'My Trigger', controller: 0, target: null, ability: { effects: [{ k: 'draw', n: 1 } as const] } };
    s.stack.push(theirs, mine);
    const counterAbility = legalActions(s).find((a) => a.type === 'Cast' && a.id === se && a.mode === 1) as Action;
    expect(counterAbility).toBeDefined();
    s = act(s, counterAbility);
    for (let n = 0; n < 20 && !s.upToAsks.length && s.stack.some((i) => i.objectId === se); n++) s = act(s, { type: 'PassPriority' });
    expect(ask(s)).toMatchObject({ what: 'name', goal: 'counterAbility', best: [1] });
    expect(ask(s).names).toEqual(['My Trigger (yours)', 'Their Trigger (seat 2)']);
    s = named(s, 0);
    expect(s.stack.map((i) => i.sourceName)).toEqual(['Their Trigger']);
  });
});
