import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { CardLibrary } from '../../src/data/library';
import { cloneState, legalActions, poolOf, type Action, type CardDef, type GameState } from '../../src/engine';
import { act, attack, blankGame, creature, give, giveLands, resolveAll } from '../helpers/scenario';

// Decisions the engine used to make for the player (codex-handoff sections 6, 9 and 10), now asked through the
// generic up-to kinds 'cards', 'may' and 'name'.
const lib: CardLibrary = JSON.parse(readFileSync('public/data/cards.json', 'utf8'));
const card = (name: string): CardDef => {
  const d = lib[name];
  if (!d) throw new Error(`missing ${name}`);
  expect(d.flagged).toBeUndefined();
  return d;
};
const artifact = (name: string): CardDef => ({ ...creature(name, 0, 0), type: 'artifact', typeLine: 'Artifact' });
const enchantment = (name: string): CardDef => ({ ...creature(name, 0, 0), type: 'enchantment', typeLine: 'Enchantment' });

/** Pass priority until someone has to answer an up-to ask (or the stack is empty). */
function until(s: GameState): GameState {
  for (let n = 0; n < 60 && s.stack.length && !s.upToAsks.length && !s.targetAsks.length && !s.discards.length; n++) s = act(s, { type: 'PassPriority' });
  return s;
}
const castIt = (s: GameState, id: number, pred: (a: Action) => boolean = () => true) => until(act(s, legalActions(s).find((a) => a.type === 'Cast' && a.id === id && pred(a)) as Action));
const ask = (s: GameState) => s.upToAsks[0]!;
const choose = (s: GameState, ...ids: number[]) => {
  for (const id of ids) s = act(s, { type: 'UpToChoice', id });
  return s;
};
const stop = (s: GameState) => act(s, { type: 'UpToChoice' });
const yes = (s: GameState) => act(s, { type: 'UpToChoice', x: 1 });
const no = (s: GameState) => act(s, { type: 'UpToChoice' });
const lib0 = (s: GameState, seat: number, names: string[]) => names.map((n) => give(s, seat, creature(n, 1, 1), 'library'));
const land = (name: string): CardDef => ({ ...card('Forest'), name, id: name });

describe('cards the player now chooses', () => {
  it('Celes discards the cards the player picks, then draws that many plus one', () => {
    let s = blankGame();
    giveLands(s, 0, ['W', 'U', 'B', 'R']);
    const a = give(s, 0, creature('A', 1, 1), 'hand');
    const b = give(s, 0, creature('B', 1, 1), 'hand');
    lib0(s, 0, ['D1', 'D2', 'D3']);
    s = castIt(s, give(s, 0, card('Celes, Rune Knight'), 'hand'));
    expect(ask(s)).toMatchObject({ what: 'cards', goal: 'celes', zone: 'hand' });
    s = stop(choose(s, b));
    s = resolveAll(s);
    expect(s.players[0]!.graveyard).toContain(b);
    expect(s.players[0]!.hand).toContain(a);
    expect(s.players[0]!.hand).toHaveLength(3);
  });

  it('Rejoin the Fight: each opponent chooses a creature card not chosen yet', () => {
    let s = blankGame();
    giveLands(s, 0, ['B', 'B', 'B', 'B', 'B', 'B']);
    const big = give(s, 0, creature('Big', 6, 6), 'graveyard');
    const mid = give(s, 0, creature('Mid', 3, 3), 'graveyard');
    const small = give(s, 0, creature('Small', 1, 1), 'graveyard');
    for (const n of ['M1', 'M2', 'M3']) give(s, 0, artifact(n), 'library');
    s = castIt(s, give(s, 0, card('Rejoin the Fight'), 'hand'));
    expect(ask(s)).toMatchObject({ goal: 'rejoin', player: 1, exact: true });
    s = choose(s, big);
    expect(ask(s).player).toBe(2);
    expect(ask(s).candidates).not.toContain(big);
    s = choose(s, mid);
    expect(ask(s).candidates).toEqual([small]);
    s = resolveAll(choose(s, small));
    expect(s.players[0]!.battlefield).toEqual(expect.arrayContaining([big, mid, small]));
  });

  it('Tragic Arrogance: the caster keeps one of each kind for every player', () => {
    let s = blankGame();
    giveLands(s, 0, ['W', 'W', 'W', 'W', 'W']);
    const art1 = give(s, 1, artifact('Art One'), 'battlefield');
    const art2 = give(s, 1, artifact('Art Two'), 'battlefield');
    const ench = give(s, 1, enchantment('Ench'), 'battlefield');
    const bear = give(s, 0, creature('Bear', 2, 2), 'battlefield');
    s = castIt(s, give(s, 0, card('Tragic Arrogance'), 'hand'));
    const seen: number[][] = [];
    while (s.upToAsks.length) {
      seen.push(ask(s).candidates);
      const c = ask(s).candidates;
      s = choose(s, c.includes(art2) ? art2 : (c[0] as number));
    }
    s = resolveAll(s);
    expect(seen).toContainEqual(expect.arrayContaining([art1, art2]));
    expect(s.players[1]!.battlefield).toContain(art2);
    expect(s.players[1]!.battlefield).not.toContain(art1);
    expect(s.players[1]!.battlefield).toContain(ench);
    expect(s.players[0]!.battlefield).toContain(bear);
  });

  it('Snort: each player says whether they discard their hand; only those who did take damage', () => {
    let s = blankGame();
    giveLands(s, 0, ['R', 'R', 'R', 'R']);
    for (const seat of [0, 1, 2, 3]) {
      give(s, seat, creature(`H${seat}`, 1, 1), 'hand');
      lib0(s, seat, ['x1', 'x2', 'x3', 'x4', 'x5']);
    }
    s = castIt(s, give(s, 0, card('Snort'), 'hand'));
    const order: number[] = [];
    for (const answer of [true, true, false, true]) {
      expect(ask(s)).toMatchObject({ what: 'may', goal: 'wheel' });
      order.push(ask(s).player);
      s = answer ? yes(s) : no(s);
    }
    s = resolveAll(s);
    expect(order).toEqual([0, 1, 2, 3]);
    expect(s.players[1]!.life).toBe(35);
    expect(s.players[2]!.life).toBe(40);
    expect(s.players[2]!.hand).toHaveLength(1);
    expect(s.players[3]!.hand).toHaveLength(5);
  });

  it('Espers to Magicite: the player picks the creature card to copy, or none', () => {
    let s = blankGame();
    giveLands(s, 0, ['B', 'B', 'B', 'B']);
    const ogre = give(s, 1, creature('Ogre', 3, 3), 'graveyard');
    give(s, 2, creature('Elf', 1, 1), 'graveyard');
    s = castIt(s, give(s, 0, card('Espers to Magicite'), 'hand'));
    expect(ask(s).goal).toBe('espers');
    const t = resolveAll(stop(cloneState(s)));
    expect(t.players[0]!.battlefield.filter((id) => t.objects[id]!.isToken)).toHaveLength(0);
    s = resolveAll(choose(s, ogre));
    const tok = s.players[0]!.battlefield.find((id) => s.objects[id]!.isToken)!;
    expect(s.objects[tok]!.def.name).toBe('Ogre');
    expect(s.objects[tok]!.def.type).toBe('artifact');
  });

  it('Coin of Fate: the activator exiles two creature cards, an opponent picks the one for the bottom', () => {
    let s = blankGame();
    const coin = give(s, 0, card('Coin of Fate'), 'battlefield');
    giveLands(s, 0, ['W', 'W', 'W', 'W']);
    const a = give(s, 0, creature('A', 5, 5), 'graveyard');
    const b = give(s, 0, creature('B', 2, 2), 'graveyard');
    give(s, 0, creature('C', 1, 1), 'graveyard');
    s = until(act(s, legalActions(s).find((x) => x.type === 'Activate' && x.id === coin) as Action));
    expect(ask(s)).toMatchObject({ goal: 'coinExile', player: 0, max: 2, exact: true });
    s = choose(s, a, b);
    expect(ask(s)).toMatchObject({ goal: 'coinPick', player: 1 });
    s = resolveAll(choose(s, b));
    expect(s.players[0]!.battlefield).toContain(a);
    expect(s.players[0]!.library[0]).toBe(b);
    expect(s.players[0]!.monarch).toBe(true);
  });

  it('Dig Through Time: exactly two of the top seven, the rest to the bottom', () => {
    let s = blankGame();
    giveLands(s, 0, ['U', 'U', 'U', 'U', 'U', 'U', 'U', 'U']);
    const top = lib0(s, 0, ['L1', 'L2', 'L3', 'L4', 'L5', 'L6', 'L7']);
    s = castIt(s, give(s, 0, card('Dig Through Time'), 'hand'));
    expect(ask(s)).toMatchObject({ goal: 'dig', max: 2, exact: true });
    expect(legalActions(s).every((a) => a.type === 'UpToChoice' && a.id !== undefined)).toBe(true);
    s = resolveAll(choose(s, top[0]!, top[1]!));
    expect(s.players[0]!.hand).toEqual(expect.arrayContaining([top[0], top[1]]));
    expect(s.players[0]!.library.slice(0, 5).sort()).toEqual(top.slice(2).sort());
  });

  it('Heart-Shaped Herb: the player may sacrifice the creature they choose, or none', () => {
    let s = blankGame();
    const herb = give(s, 0, card('Heart-Shaped Herb'), 'battlefield');
    giveLands(s, 0, ['G', 'G']);
    const bear = give(s, 0, creature('Bear', 2, 2), 'battlefield');
    s = until(act(s, legalActions(s).find((x) => x.type === 'Activate' && x.id === herb) as Action));
    expect(ask(s).goal).toBe('herb');
    s = resolveAll(choose(s, bear));
    expect(s.objects[bear]!.counters).toBe(3);
    expect(s.players[0]!.monarch).toBe(true);
  });

  it('Wakanda Forever!: one permanent onto the battlefield, then one into the hand, each chosen', () => {
    let s = blankGame();
    giveLands(s, 0, ['G', 'G', 'G', 'G', 'G', 'G']);
    const top = lib0(s, 0, ['P1', 'P2', 'P3', 'P4', 'P5', 'P6']);
    s = castIt(s, give(s, 0, card('Wakanda Forever!'), 'hand'));
    expect(ask(s).goal).toBe('wakandaField');
    s = choose(s, top[2]!);
    expect(ask(s).goal).toBe('wakandaHand');
    expect(ask(s).candidates).not.toContain(top[2]);
    s = resolveAll(choose(s, top[4]!));
    expect(s.players[0]!.battlefield).toContain(top[2]);
    expect(s.objects[top[2]!]!.counterKeywords).toContain('indestructible');
    expect(s.players[0]!.hand).toContain(top[4]);
    expect(s.players[0]!.graveyard).toEqual(expect.arrayContaining([top[0], top[1], top[3], top[5]]));
  });

  it('Satyr Wayfinder: the player picks the land among the four, or none', () => {
    let s = blankGame();
    giveLands(s, 0, ['G', 'G']);
    const forest = give(s, 0, land('Woods'), 'library');
    const island = give(s, 0, land('Shore'), 'library');
    lib0(s, 0, ['N1', 'N2']);
    s = castIt(s, give(s, 0, card('Satyr Wayfinder'), 'hand'));
    expect(ask(s)).toMatchObject({ goal: 'satyr' });
    expect(ask(s).candidates.sort()).toEqual([forest, island].sort());
    s = resolveAll(choose(s, island));
    expect(s.players[0]!.hand).toContain(island);
    expect(s.players[0]!.graveyard).toContain(forest);
  });

  it('Invisible Force Field: the player picks up to four permanents', () => {
    let s = blankGame();
    giveLands(s, 0, ['W', 'W']);
    const a = give(s, 0, creature('A', 1, 1), 'battlefield');
    const b = give(s, 0, creature('B', 1, 1), 'battlefield');
    s = castIt(s, give(s, 0, card('Invisible Force Field'), 'hand'));
    expect(ask(s)).toMatchObject({ goal: 'indestructible', max: 4 });
    s = resolveAll(stop(choose(s, b)));
    expect(s.objects[b]!.tempKeywords).toContain('indestructible');
    expect(s.objects[a]!.tempKeywords).not.toContain('indestructible');
  });

  it('Ultimate Nullification: the caster chooses the legend to sacrifice', () => {
    const s = blankGame();
    giveLands(s, 0, ['W', 'W', 'U', 'U', 'G', 'G', 'G']);
    const a = give(s, 0, { ...creature('Reed', 2, 2), legendary: true }, 'battlefield');
    const b = give(s, 0, { ...creature('Sue', 5, 5), legendary: true }, 'battlefield');
    const nul = give(s, 0, card('Ultimate Nullification'), 'hand');
    const casts = legalActions(s).filter((x) => x.type === 'Cast' && x.id === nul);
    expect(casts.map((x) => (x.type === 'Cast' ? x.sac : -1)).sort()).toEqual([a, b].sort());
    const t = act(s, casts.find((x) => x.type === 'Cast' && x.sac === b) as Action);
    expect(t.players[0]!.graveyard).toContain(b);
    expect(t.players[0]!.battlefield).toContain(a);
  });

  it('Ponder: the player may shuffle, or orders the three cards', () => {
    let s = blankGame();
    giveLands(s, 0, ['U']);
    const [c1, c2, c3] = lib0(s, 0, ['T1', 'T2', 'T3']);
    s = castIt(s, give(s, 0, card('Ponder'), 'hand'));
    expect(ask(s)).toMatchObject({ what: 'may', goal: 'ponderShuffle' });
    s = no(s);
    expect(ask(s)).toMatchObject({ goal: 'ponderOrder', exact: true, max: 3 });
    // c1 on top, then c3, then c2; then Ponder draws the top one.
    s = resolveAll(choose(s, c1!, c3!, c2!));
    expect(s.players[0]!.hand).toContain(c1);
    expect(s.players[0]!.library.slice(-2)).toEqual([c2, c3]);
  });

  it('Gift of Perfection: the player chooses which revealed creature card to assimilate', () => {
    let s = blankGame();
    giveLands(s, 0, ['U', 'U', 'U', 'U', 'U']);
    const x = give(s, 1, creature('X', 2, 2), 'library');
    const y = give(s, 2, creature('Y', 5, 5), 'library');
    give(s, 3, creature('Z', 1, 1), 'library');
    s = castIt(s, give(s, 0, card('Gift of Perfection'), 'hand'));
    expect(ask(s)).toMatchObject({ goal: 'gift', exact: true });
    s = resolveAll(choose(s, x));
    expect(s.players[0]!.battlefield).toContain(x);
    expect(s.players[2]!.library[0]).toBe(y);
  });

  it('S.S. Botany Bay: each opponent picks their own card; the controller may exile one of theirs', () => {
    let s = blankGame();
    const ship = give(s, 0, card('S.S. Botany Bay'), 'battlefield', { ready: true });
    const theirs = [give(s, 1, creature('O1', 1, 1), 'graveyard'), give(s, 1, creature('O2', 1, 1), 'graveyard')];
    const mine = give(s, 0, creature('Mine', 4, 4), 'graveyard');
    s = until(act(s, legalActions(s).find((x) => x.type === 'Activate' && x.id === ship && x.ability === 0) as Action));
    expect(ask(s)).toMatchObject({ goal: 'botany', player: 1 });
    s = choose(s, theirs[1]!);
    expect(ask(s)).toMatchObject({ goal: 'botanyOwn', player: 0 });
    s = resolveAll(choose(s, mine));
    expect(s.players[1]!.exile).toContain(theirs[1]);
    expect(s.objects[ship]!.linked).toContain(mine);
  });

  it('Hugh: replicate is paid as many times as the player says', () => {
    let s = blankGame();
    give(s, 0, card('Hugh, First of Many'), 'battlefield');
    giveLands(s, 0, ['U', 'U', 'U', 'U', 'U', 'U', 'U']);
    const rock = give(s, 0, artifact('Rock'), 'hand');
    s = castIt(s, rock);
    expect(ask(s)).toMatchObject({ what: 'may', goal: 'replicate' });
    s = until(yes(s));
    expect(ask(s).goal).toBe('replicate');
    s = resolveAll(yes(s));
    expect(s.players[0]!.battlefield.filter((id) => s.objects[id]!.def.name === 'Rock')).toHaveLength(3);
  });

  it('a "you may pay" trigger asks first (Speed, Young Avenger)', () => {
    let s = blankGame();
    const speed = give(s, 0, card('Speed, Young Avenger'), 'battlefield', { ready: true });
    giveLands(s, 0, ['R', 'R']);
    const zap = give(s, 0, { ...creature('Zap', 0, 0), type: 'sorcery', typeLine: 'Sorcery', cost: { generic: 0 }, spell: { effects: [] } }, 'hand');
    s = castIt(s, zap);
    for (let n = 0; n < 20 && !s.upToAsks.length && (s.stack.length || s.targetAsks.length); n++) s = s.targetAsks.length ? act(s, legalActions(s)[0] as Action) : act(s, { type: 'PassPriority' });
    expect(ask(s)).toMatchObject({ what: 'may', goal: 'payTrigger' });
    const t = resolveAll(no(cloneState(s)));
    expect(t.objects[speed]!.hasteOnlyTurn).toBeUndefined();
    s = resolveAll(yes(s));
    expect(s.objects[speed]!.hasteOnlyTurn).toBe(s.turn);
  });

  it('a land that chooses as it enters lets its controller change the pick (Secluded Courtyard)', () => {
    let s = blankGame();
    give(s, 0, creature('Elf', 1, 1, { typeLine: 'Creature — Elf' }), 'library');
    give(s, 0, creature('Goblin', 1, 1, { typeLine: 'Creature — Goblin' }), 'library');
    const yard = give(s, 0, card('Secluded Courtyard'), 'hand');
    s = act(s, { type: 'PlayLand', id: yard });
    expect(ask(s)).toMatchObject({ what: 'name', goal: 'chosen' });
    const names = ask(s).names!;
    s = act(s, { type: 'UpToChoice', x: names.indexOf('Goblin') });
    expect(s.objects[yard]!.chosen).toBe('Goblin');
  });

  it('Pavel Chekov: each upkeep the player chooses how their draws go', () => {
    let s = blankGame();
    give(s, 0, card('Pavel Chekov, First Posting'), 'battlefield');
    // Nonland cards on top, a land under them.
    const ground = give(s, 0, land('Ground'), 'library');
    lib0(s, 0, ['N1', 'N2', 'N3']);
    for (let n = 0; n < 400 && !(s.upToAsks[0]?.goal === 'chekov') && s.status === 'playing'; n++) s = act(s, legalActions(s)[0] as Action);
    expect(ask(s)).toMatchObject({ what: 'name', goal: 'chekov', player: 0 });
    expect(s.window).toBe('upkeep');
    s = act(s, { type: 'UpToChoice', x: 1 });
    expect(s.players[0]!.chekovMode).toBe('land');
    for (let n = 0; n < 40 && (s.window === 'upkeep' || s.window === 'draw' || s.stack.length); n++) s = act(s, legalActions(s)[0] as Action);
    expect(s.players[0]!.hand).toContain(ground);
  });

  it('Photon names the colour of its mana', () => {
    let s = blankGame();
    const photon = give(s, 0, card('Photon, Mighty Marvel'), 'battlefield', { ready: true });
    s = attack(s, [photon], 1);
    for (let n = 0; n < 40 && !s.upToAsks.length && s.status === 'playing' && s.step !== 'main2'; n++) s = act(s, legalActions(s)[0] as Action);
    expect(ask(s)).toMatchObject({ what: 'name', goal: 'poolColor' });
    s = act(s, { type: 'UpToChoice', x: 2 });
    expect(poolOf(s, s.players[0]!)).toMatchObject({ B: 2 });
  });

  it('Combustible Gearhulk: the targeted opponent decides between the draw and the damage', () => {
    let s = blankGame();
    giveLands(s, 0, ['R', 'R', 'R', 'R', 'R', 'R']);
    for (const n of ['A', 'B', 'C']) give(s, 0, { ...creature(n, 1, 1), cost: { generic: 2 } }, 'library');
    const hulk = give(s, 0, card('Combustible Gearhulk'), 'hand');
    s = until(act(s, legalActions(s).find((a) => a.type === 'Cast' && a.id === hulk) as Action));
    for (let n = 0; n < 20 && !s.upToAsks.length; n++) s = s.targetAsks.length ? act(s, legalActions(s)[0] as Action) : act(s, { type: 'PassPriority' });
    expect(ask(s)).toMatchObject({ what: 'may', goal: 'gearhulk' });
    const victim = ask(s).player;
    const drew = resolveAll(yes(cloneState(s)));
    expect(drew.players[0]!.hand).toHaveLength(3);
    s = resolveAll(no(s));
    expect(s.players[victim]!.life).toBe(34);
    expect(s.players[0]!.graveyard).toHaveLength(3);
  });

  it("G'raha Tia: the player decides whether to pay X life for a Hero", () => {
    let s = blankGame();
    give(s, 0, card("G'raha Tia, Scion Reborn"), 'battlefield');
    giveLands(s, 0, ['U', 'U', 'U']);
    const zap = give(s, 0, { ...creature('Zap', 0, 0), type: 'sorcery', typeLine: 'Sorcery', cost: { generic: 3 }, spell: { effects: [] } }, 'hand');
    s = castIt(s, zap);
    expect(ask(s)).toMatchObject({ what: 'may', goal: 'graha', n: 3 });
    const t = resolveAll(no(cloneState(s)));
    expect(t.players[0]!.life).toBe(40);
    s = resolveAll(yes(s));
    expect(s.players[0]!.life).toBe(37);
    const hero = s.players[0]!.battlefield.find((id) => s.objects[id]!.def.name === 'Hero')!;
    expect(s.objects[hero]!.counters).toBe(3);
  });
});
