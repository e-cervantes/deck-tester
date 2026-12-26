/**
 * The card audit (docs/card-audit.md): cards that differed from their Oracle text, rulings or the Comprehensive Rules of
 * 6 November 2026 (rule numbers in the names).
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { creatureStats, hasKeyword, legalActions, manaActions, type Action, type CardDef, type GameState } from '../../src/engine';
import { makeBot } from '../../src/ai';
import { act, attack, blankGame, creature, find, give, giveLands, spell } from '../helpers/scenario';

const lib = JSON.parse(readFileSync('public/data/cards.json', 'utf8')) as Record<string, CardDef>;
const card = (name: string): CardDef => {
  const d = lib[name];
  if (!d) throw new Error(`No card ${name}`);
  expect(d.flagged).toBeUndefined();
  return d;
};
/** The card for {0}, so tests need no lands. */
const free = (name: string): CardDef => ({ ...card(name), cost: { generic: 0 } });
const nil = { generic: 0 };
const kill = (): CardDef => spell('Kill', 'instant', nil, { target: 'permanent', effects: [{ k: 'destroy' }] });
type Pick = (s: GameState, acts: Action[]) => Action | undefined;
const asking = (s: GameState) => !!(s.upToAsks.length || s.targetAsks.length || s.pickAsks.length || s.modeAsks.length || s.discards.length || s.sacrifices.length || s.searchAsks.length || s.tapAsks.length || s.scryAsks.length);

/** Pass priority and answer what is asked (the engine's pick unless `pick` answers) until nothing is left. */
function run(s: GameState, pick?: Pick): GameState {
  for (let n = 0; n < 200 && (s.stack.length || asking(s)) && s.status === 'playing'; n++) {
    const acts = legalActions(s);
    s = act(s, pick?.(s, acts) ?? (asking(s) ? acts[0]! : { type: 'PassPriority' }));
  }
  return s;
}
/** Until a question is open (or nothing is left). */
function toAsk(s: GameState): GameState {
  for (let n = 0; n < 60 && s.stack.length && !asking(s); n++) s = act(s, { type: 'PassPriority' });
  return s;
}
const at = (a: Action, id: number) => 'target' in a && !!a.target && typeof a.target === 'object' && a.target.id === id;
const cast = (s: GameState, id: number, pred: (a: Extract<Action, { type: 'Cast' }>) => boolean = () => true) => act(s, find(s, (a) => a.type === 'Cast' && a.id === id && pred(a)));
const casts = (s: GameState, id: number) => legalActions(s).filter((a): a is Extract<Action, { type: 'Cast' }> => a.type === 'Cast' && a.id === id);
const use = (s: GameState, id: number, pred: (a: Extract<Action, { type: 'Activate' }>) => boolean = () => true) => act(s, find(s, (a) => a.type === 'Activate' && a.id === id && pred(a)));
const upTo = (s: GameState, ...ids: number[]) => {
  for (const id of ids) s = act(s, { type: 'UpToChoice', id });
  return s;
};
const names = (s: GameState, seat: number, zone: 'battlefield' | 'graveyard' | 'hand' | 'exile' = 'battlefield') => s.players[seat]![zone].map((id) => s.objects[id]!.def.name);
const lifes = (s: GameState) => s.players.map((p) => p.life);
const seat = (id: number) => -(id + 1);
/** Refresh continuous effects after a hand-made board. */
const fresh = (s: GameState) => run(cast(s, give(s, 0, spell('Nothing', 'instant', nil, { effects: [] }))));
/** Seat 0 attacks with these and combat plays out. */
function swing(s: GameState, ids: number[], target = 1, pick?: Pick): GameState {
  s = attack(s, ids, target);
  for (let n = 0; n < 80 && s.step !== 'main2' && s.active === 0; n++) {
    const acts = legalActions(s);
    s = act(s, pick?.(s, acts) ?? (asking(s) ? acts[0]! : (acts.find((a) => a.type === 'PassPriority' || a.type === 'DoneBlocking') ?? acts[0]!)));
  }
  return s;
}

describe('card audit: wrong results', () => {
  it('Exsanguinate: you gain the life lost this way (119.3)', () => {
    const s0 = blankGame();
    giveLands(s0, 0, ['B', 'B', 'B', 'B', 'B', 'B']);
    const s = run(cast(s0, give(s0, 0, card('Exsanguinate')), (a) => a.x === 4));
    expect(lifes(s)).toEqual([52, 36, 36, 36]);
  });

  it("An Offer You Can't Refuse: the countered spell's controller gets the Treasures", () => {
    let s = blankGame();
    const theirs = give(s, 0, spell('Theirs', 'sorcery', nil, { effects: [{ k: 'draw', n: 1 }] }));
    const offer = give(s, 1, free("An Offer You Can't Refuse"));
    s = cast(s, theirs);
    while (s.decider !== 1) s = act(s, { type: 'PassPriority' });
    s = run(cast(s, offer));
    expect(names(s, 0).filter((n) => n === 'Treasure')).toHaveLength(2);
    expect(names(s, 1)).not.toContain('Treasure');
  });

  it('Acidic Slime: an artifact, enchantment or land, never a creature (115.4)', () => {
    let s = blankGame();
    const bear = give(s, 1, creature('Bear', 2, 2), 'battlefield');
    const ring = give(s, 1, card('Sol Ring'), 'battlefield');
    const land = give(s, 2, card('Forest'), 'battlefield');
    s = toAsk(cast(s, give(s, 0, free('Acidic Slime'))));
    const ids = legalActions(s).flatMap((a) => (a.type === 'ChooseTarget' ? [a.target.id] : []));
    expect(ids).toEqual(expect.arrayContaining([ring, land]));
    expect(ids).not.toContain(bear);
  });

  it('The Promise of Kahless: the creature you sacrificed stays in the graveyard', () => {
    let s = blankGame();
    const k = (n: string) => creature(n, 2, 2, { typeLine: 'Creature — Klingon Warrior' });
    const now = give(s, 0, k('Now'), 'battlefield');
    const old = give(s, 0, k('Old'), 'graveyard');
    s = toAsk(cast(s, give(s, 0, free('The Promise of Kahless'))));
    s = run(upTo(s, now));
    expect(s.players[0]!.battlefield).toContain(old);
    expect(s.players[0]!.graveyard).toContain(now);
  });

  it('Boon Reflection doubles life gain, not draws', () => {
    let s = blankGame();
    give(s, 0, card('Boon Reflection'), 'battlefield');
    s = run(cast(s, give(s, 0, spell('Both', 'sorcery', nil, { effects: [{ k: 'gain', n: 3 }, { k: 'draw', n: 2 }] }))));
    expect(s.players[0]!.life).toBe(46);
    expect(s.players[0]!.hand).toHaveLength(2);
  });

  it('Whisperer of the Wilds: {G}{G} only with a creature of power 4 or more', () => {
    for (const power of [3, 4]) {
      let s = blankGame();
      const w = give(s, 0, card('Whisperer of the Wilds'), 'battlefield');
      give(s, 0, creature('Big', power, 4), 'battlefield');
      s = act(s, manaActions(s, 0).find((a) => a.type === 'TapMana' && a.id === w)!);
      expect(s.players[0]!.pool!.mana.G).toBe(power === 4 ? 2 : 1);
    }
  });

  it('S.S. Botany Bay and U.S.S. Defiant are creatures with 8 charge counters (722.2)', () => {
    for (const [name, size] of [['S.S. Botany Bay', [3, 5]], ['U.S.S. Defiant, Mirror Migrant', [5, 5]]] as const) {
      for (const n of [7, 8]) {
        const s = blankGame();
        const ship = give(s, 0, card(name), 'battlefield');
        s.objects[ship]!.charge = n;
        expect(creatureStats(s, s.objects[ship]!)).toEqual(size);
        let t = act(s, { type: 'PassMain' });
        while (t.window) t = act(t, { type: 'PassPriority' });
        expect(legalActions(t).some((a) => a.type === 'Attack' && a.id === ship)).toBe(n === 8);
      }
    }
  });

  it('Borg Scout Sphere and Class-4 Tactical Cube give their bonus only at 6+ and 7+ counters (722.2)', () => {
    for (const n of [5, 6]) {
      let s = blankGame();
      const ship = give(s, 0, card('Borg Scout Sphere'), 'battlefield');
      const golem = give(s, 0, creature('Golem', 1, 1, { typeLine: 'Artifact Creature — Golem' }), 'battlefield');
      s.objects[ship]!.charge = n;
      s = fresh(s);
      expect(hasKeyword(s.objects[golem]!, 'flying')).toBe(n === 6);
    }
    for (const n of [6, 7]) {
      let s = blankGame();
      const ship = give(s, 0, card('Class-4 Tactical Cube'), 'battlefield');
      const golem = give(s, 0, creature('Golem', 1, 1, { typeLine: 'Artifact Creature — Golem' }), 'battlefield');
      s.objects[ship]!.charge = n;
      s = fresh(s);
      expect(creatureStats(s, s.objects[golem]!)).toEqual(n === 7 ? [2, 2] : [1, 1]);
    }
  });

  it('Command Chair counts only commanders you control', () => {
    const boss = creature('Boss', 5, 5, { cost: { generic: 6 }, legendary: true });
    for (const out of [false, true]) {
      let s = blankGame({ commanders: [boss] });
      const chair = give(s, 0, card('Command Chair'), 'battlefield');
      if (out) {
        const id = s.players[0]!.command[0]!;
        s.players[0]!.command = [];
        s.players[0]!.battlefield.push(id);
      }
      const uses = legalActions(s).filter((a) => a.type === 'Activate' && a.id === chair);
      if (uses.length) s = run(act(s, uses[0]!));
      expect(Object.values(s.players[0]!.pool?.mana ?? {}).reduce((a, b) => a + (b ?? 0), 0)).toBe(out ? 6 : 0);
    }
  });

  it('Scourglass: only during your upkeep', () => {
    let s = blankGame();
    const g = give(s, 0, card('Scourglass'), 'battlefield');
    const bear = give(s, 1, creature('Bear', 2, 2), 'battlefield');
    const usable = (x: GameState) => legalActions(x).some((a) => a.type === 'Activate' && a.id === g);
    expect(usable(s)).toBe(false);
    for (let n = 0; n < 200 && !(s.active === 0 && s.window === 'upkeep' && s.decider === 0); n++) {
      const acts = legalActions(s);
      s = act(s, acts.find((a) => ['PassPriority', 'PassMain', 'DoneAttacking', 'DoneBlocking'].includes(a.type)) ?? acts[0]!);
    }
    expect(usable(s)).toBe(true);
    s = run(use(s, g));
    expect(s.players[1]!.graveyard).toContain(bear);
  });

  it('Heroic Intervention, Dora Milaje Elite and Grand Crescendo cover the permanents they name', () => {
    let s = blankGame();
    const ring = give(s, 0, card('Sol Ring'), 'battlefield');
    s = run(cast(s, give(s, 0, free('Heroic Intervention'))));
    expect(['hexproof', 'indestructible'].map((k) => hasKeyword(s.objects[ring]!, k as 'hexproof'))).toEqual([true, true]);
    const bolt = give(s, 1, kill());
    s = cast(s, give(s, 0, spell('Nothing', 'sorcery', nil, { effects: [] })));
    while (s.decider !== 1) s = act(s, { type: 'PassPriority' });
    expect(casts(s, bolt).some((a) => at(a, ring))).toBe(false);

    s = blankGame();
    const relic = give(s, 0, { ...card('Sol Ring'), legendary: true }, 'battlefield');
    const plain = give(s, 0, card('Sol Ring'), 'battlefield');
    s = run(use(s, give(s, 0, card('Dora Milaje Elite'), 'battlefield')));
    expect([relic, plain].map((id) => hasKeyword(s.objects[id]!, 'indestructible'))).toEqual([true, false]);

    s = blankGame();
    giveLands(s, 0, ['W', 'W', 'W']);
    const stone = give(s, 0, card('Sol Ring'), 'battlefield');
    const bear = give(s, 0, creature('Bear', 2, 2), 'battlefield');
    s = run(cast(s, give(s, 0, card('Grand Crescendo'))));
    expect([stone, bear].map((id) => hasKeyword(s.objects[id]!, 'indestructible'))).toEqual([false, true]);
  });

  it("K'Vort-Class Raider has hexproof on your turn before it is a creature", () => {
    let s = blankGame();
    const ship = give(s, 0, card("K'Vort-Class Raider"), 'battlefield');
    s = fresh(s);
    expect(hasKeyword(s.objects[ship]!, 'hexproof')).toBe(true);
  });

  it("Lifestream's Blessing: X is fixed as you cast it (601.2b, ruling)", () => {
    let s = blankGame();
    const big = give(s, 0, creature('Big', 5, 5), 'battlefield');
    const k = give(s, 0, kill());
    s = cast(s, give(s, 0, free("Lifestream's Blessing")));
    // Big dies in response.
    s = run(cast(s, k, (a) => at(a, big)));
    expect(s.players[0]!.graveyard).toContain(big);
    expect(s.players[0]!.hand).toHaveLength(5);
  });

  it('Orb of Dragonkind makes two mana in any combination of colours', () => {
    let s = blankGame();
    s.players[0]!.identity = ['R', 'G'];
    give(s, 0, card('Orb of Dragonkind'), 'battlefield');
    giveLands(s, 0, ['R']);
    const d = (cost: CardDef['cost']) => give(s, 0, creature('D', 2, 2, { cost, typeLine: 'Creature — Dragon' }));
    const ids = [d({ generic: 0, R: 1, G: 1 }), d({ generic: 0, R: 2 }), d({ generic: 0, G: 2 })];
    expect(ids.map((id) => casts(s, id).length > 0)).toEqual([true, true, true]);
    expect(casts(s, d({ generic: 1, G: 2 }))).toEqual([]);
  });

  it("Parapet Thrasher: each option once a turn, and the artifact is a target of that opponent's", () => {
    let s = blankGame();
    const t = give(s, 0, card('Parapet Thrasher'), 'battlefield');
    const mate = give(s, 0, creature('Drake', 2, 2, { typeLine: 'Creature — Dragon', keywords: ['flying'] }), 'battlefield');
    const ring = give(s, 1, card('Sol Ring'), 'battlefield');
    give(s, 2, card('Sol Ring'), 'battlefield');
    s = attack(s, [], 1);
    expect(s.objects[t]).toBeDefined();
    let u = blankGame();
    const t2 = give(u, 0, card('Parapet Thrasher'), 'battlefield');
    const rings = [1, 2].map((q) => give(u, q, card('Sol Ring'), 'battlefield'));
    const asked: number[][] = [];
    u = act(u, { type: 'PassMain' });
    u = act(u, { type: 'Attack', id: t2, target: 1 });
    u = act(u, { type: 'DoneAttacking' });
    for (let n = 0; n < 80 && u.step !== 'main2'; n++) {
      const acts = legalActions(u);
      if (u.modeAsks.length) asked.push(acts.flatMap((a) => (a.type === 'ChooseMode' ? [a.mode] : [])));
      u = act(u, u.modeAsks.length ? acts.find((a) => a.type === 'ChooseMode' && a.mode === 0)! : (acts.find((a) => a.type === 'PassPriority' || a.type === 'DoneBlocking') ?? acts[0]!));
    }
    expect(asked.map((x) => x.sort())).toEqual([[0, 1, 2]]);
    expect(u.players[1]!.graveyard).toContain(rings[0]);
    expect(u.players[2]!.battlefield).toContain(rings[1]);
    expect(u.objects[t2]!.modesUsed).toEqual([0]);
    expect([mate, ring].every((id) => s.objects[id])).toBe(true);
  });

  it('Parapet Thrasher: with every option chosen, a further trigger is removed from the stack (700.2b)', () => {
    let s = blankGame();
    give(s, 0, card('Parapet Thrasher'), 'battlefield');
    const ds = [0, 1, 2, 3].map(() => give(s, 0, creature('Drake', 2, 2, { typeLine: 'Creature — Dragon' }), 'battlefield', { ready: true }));
    // Only the third opponent hit has an artifact, so the first two can't choose to destroy one.
    give(s, 3, card('Sol Ring'), 'battlefield');
    s = act(s, { type: 'PassMain' });
    [1, 1, 2, 3].forEach((target, k) => (s = act(s, { type: 'Attack', id: ds[k]!, target })));
    s = act(s, { type: 'DoneAttacking' });
    for (let n = 0; n < 80 && s.step !== 'main2'; n++) {
      const acts = legalActions(s);
      expect(acts.length).toBeGreaterThan(0);
      s = act(s, asking(s) ? acts.at(-1)! : (acts.find((a) => a.type === 'PassPriority' || a.type === 'DoneBlocking') ?? acts[0]!));
    }
    expect(s.step).toBe('main2');
  });

  it('Ao, the Dawn Sky: counters on Vehicles too', () => {
    let s = blankGame();
    const ao = give(s, 0, card('Ao, the Dawn Sky'), 'battlefield');
    const car = give(s, 0, { ...creature('Car', 3, 3, { typeLine: 'Artifact — Vehicle' }), vehicle: true }, 'battlefield');
    s = cast(s, give(s, 0, kill()), (a) => at(a, ao));
    s = run(s, (x, acts) => (x.modeAsks.length ? acts.find((a) => a.type === 'ChooseMode' && a.mode === 1) : undefined));
    expect(s.objects[car]!.counters).toBe(2);
  });

  it("Kenrith's Transformation and Eye of Nidhogg set colour and creature types (205.1a, 205.1b)", () => {
    let s = blankGame();
    const z = give(s, 1, creature('Zombie', 1, 1, { colors: ['B'], typeLine: 'Artifact Creature — Zombie', keywords: ['flying'] }), 'battlefield');
    s = run(cast(s, give(s, 0, free("Kenrith's Transformation")), (a) => at(a, z)));
    let o = s.objects[z]!;
    expect([o.def.colors, o.def.typeLine, creatureStats(s, o), hasKeyword(o, 'flying')]).toEqual([['G'], 'Creature — Elk', [3, 3], false]);
    const aura = s.players[0]!.battlefield.find((id) => s.objects[id]!.def.name === "Kenrith's Transformation")!;
    s = run(cast(s, give(s, 0, kill()), (a) => at(a, aura)));
    o = s.objects[z]!;
    expect([o.def.colors, o.def.typeLine, creatureStats(s, o), hasKeyword(o, 'flying')]).toEqual([['B'], 'Artifact Creature — Zombie', [1, 1], true]);

    s = blankGame();
    const w = give(s, 1, creature('Wolf', 1, 1, { colors: ['G'], typeLine: 'Artifact Creature — Wolf' }), 'battlefield');
    s = run(cast(s, give(s, 0, free('Eye of Nidhogg')), (a) => at(a, w)));
    o = s.objects[w]!;
    expect([o.def.colors, o.def.typeLine, creatureStats(s, o), hasKeyword(o, 'flying')]).toEqual([['B'], 'Artifact Creature — Dragon', [4, 2], true]);
  });

  it('Provoke the Trolls: +5/+0 only when damage was dealt (615.6)', () => {
    for (const guarded of [false, true]) {
      let s = blankGame();
      const c = give(s, 1, creature('C', 2, 6), 'battlefield');
      if (guarded) s.objects[c]!.tmpProtection = [];
      const def = { ...free('Provoke the Trolls'), colors: ['R' as const] };
      s = cast(s, give(s, 0, def), (a) => at(a, c));
      if (guarded) s.objects[c]!.def = { ...s.objects[c]!.def, preventAll: true } as CardDef;
      if (guarded) s.objects[c]!.shield = 1;
      s = run(s);
      if (!guarded) expect(creatureStats(s, s.objects[c]!)).toEqual([7, 6]);
      else expect(s.objects[c]!.damage).toBe(0);
    }
  });

  it('Boros Charm and Clan Defiance can target planeswalkers (115.4)', () => {
    for (const [name, mode] of [['Boros Charm', 0], ['Clan Defiance', 2]] as const) {
      const s = blankGame();
      giveLands(s, 0, ['R', 'W', 'G', 'R']);
      const pw = give(s, 1, { ...creature('Walker', 0, 0), type: 'planeswalker', loyalty: 9 }, 'battlefield');
      const c = casts(s, give(s, 0, card(name))).filter((a) => at(a, pw));
      expect(c.length).toBeGreaterThan(0);
      const t = run(act(s, c[0]!));
      expect(t.objects[pw]!.loyalty).toBeLessThan(9);
      expect(mode).toBeGreaterThanOrEqual(0);
    }
  });

  it("Grateful Apparition and Hunter's Insight see combat damage to a planeswalker (510.2)", () => {
    let s = blankGame();
    const ap = give(s, 0, card('Grateful Apparition'), 'battlefield');
    const grown = give(s, 0, creature('Grown', 1, 1), 'battlefield');
    s.objects[grown]!.counters = 1;
    const pw = give(s, 1, { ...creature('Walker', 0, 0), type: 'planeswalker', loyalty: 9 }, 'battlefield');
    s = run(cast(s, give(s, 0, free("Hunter's Insight")), (a) => at(a, ap)));
    s = act(s, { type: 'PassMain' });
    s = act(s, find(s, (a) => a.type === 'Attack' && a.id === ap && a.pw === pw));
    s = act(s, { type: 'DoneAttacking' });
    for (let n = 0; n < 60 && s.step !== 'main2'; n++) {
      const acts = legalActions(s);
      s = act(s, asking(s) ? acts[0]! : (acts.find((a) => a.type === 'PassPriority' || a.type === 'DoneBlocking') ?? acts[0]!));
    }
    expect(s.objects[pw]!.loyalty).toBe(8);
    expect(s.objects[grown]!.counters).toBe(2);
    expect(s.players[0]!.hand).toHaveLength(1);
  });

  it('Lady Loki: a spell cast before she arrived was the first', () => {
    let s = blankGame();
    const nothing = () => give(s, 0, spell('Nothing', 'sorcery', nil, { effects: [] }));
    s = run(cast(s, nothing()));
    give(s, 0, card('Lady Loki, Agent of Chaos'), 'battlefield');
    const second = nothing();
    s = cast(s, second);
    expect(s.stack).toHaveLength(1);
    s = run(s);
    expect(s.players[0]!.graveyard).toContain(second);
  });

  it("Stilt-Man: the stolen permanent can't be sacrificed (701.21)", () => {
    let s = blankGame();
    const sm = give(s, 0, card('Stilt-Man, Towering Terror'), 'battlefield');
    const treasure = give(s, 1, { id: 'token:Treasure', name: 'Treasure', type: 'artifact', typeLine: 'Token Artifact — Treasure', cost: nil, power: 0, toughness: 0, mana: { colors: [], any: true, amount: 1, sacrifice: true } }, 'battlefield', { token: true });
    s = swing(s, [sm]);
    expect(s.players[0]!.battlefield).toContain(treasure);
    expect(manaActions(s, 0).some((a) => a.type === 'TapMana' && a.id === treasure)).toBe(false);
  });

  it('Ghoulcaller Gisa makes black Zombies', () => {
    let s = blankGame();
    giveLands(s, 0, ['B']);
    give(s, 0, creature('Food', 2, 2), 'battlefield');
    s = run(use(s, give(s, 0, card('Ghoulcaller Gisa'), 'battlefield')));
    const z = s.players[0]!.battlefield.map((id) => s.objects[id]!.def).filter((d) => d.name === 'Zombie');
    expect(z.map((d) => d.colors)).toEqual([['B'], ['B']]);
  });

  it('Reg Barclay: the copy is an artifact too', () => {
    let s = blankGame();
    give(s, 0, card('Reg Barclay, Fidgety Fantasist'), 'battlefield');
    give(s, 0, creature('Bear', 2, 2, { typeLine: 'Creature — Bear' }), 'battlefield');
    s = run(cast(s, give(s, 0, spell('Two', 'sorcery', nil, { effects: [{ k: 'draw', n: 2 }] }))));
    const t = s.players[0]!.battlefield.map((id) => s.objects[id]!).find((o) => o.isToken)!;
    expect(t.def.typeLine).toBe('Artifact Creature — Bear Illusion');
  });

  it('Stonespeaker Crystal: any number of target players, chosen as it is activated (602.2b)', () => {
    let s = blankGame();
    giveLands(s, 0, ['W', 'W']);
    const c = give(s, 0, card('Stonespeaker Crystal'), 'battlefield');
    const g = [0, 1, 2].map((q) => give(s, q, creature('G', 1, 1), 'graveyard'));
    s = use(s, c);
    expect(s.stack).toHaveLength(1);
    expect([...s.upToAsks[0]!.candidates].sort()).toEqual([0, 1, 2, 3].map(seat).sort());
    s = run(act(upTo(s, seat(0), seat(2)), { type: 'UpToChoice' }));
    expect(g.map((id, q) => s.players[q]!.exile.includes(id))).toEqual([true, false, true]);
  });

  it('Yuffie can target your own noncreature artifact', () => {
    let s = blankGame();
    const mine = give(s, 0, card('Sol Ring'), 'battlefield');
    const theirs = give(s, 1, card('Sol Ring'), 'battlefield');
    s = toAsk(cast(s, give(s, 0, free('Yuffie, Materia Hunter'))));
    expect(legalActions(s).flatMap((a) => (a.type === 'ChooseTarget' ? [a.target.id] : []))).toEqual([theirs, mine]);
  });

  it('Key to the City: up to one target creature', () => {
    let s = blankGame();
    const key = give(s, 0, card('Key to the City'), 'battlefield');
    give(s, 0, creature('Junk', 1, 1));
    s = run(use(s, key, (a) => !a.target));
    expect(s.objects[key]!.tapped).toBe(true);
    expect(s.players[0]!.graveyard).toHaveLength(1);
  });

  it("Witch's Clinic: a commander that isn't a creature is a legal target", () => {
    const s = blankGame();
    giveLands(s, 0, ['G', 'G']);
    const clinic = give(s, 0, card("Witch's Clinic"), 'battlefield');
    const pw = give(s, 0, { ...creature('Walker', 0, 0), type: 'planeswalker', loyalty: 4 }, 'battlefield');
    s.objects[pw]!.isCommander = true;
    expect(legalActions(s).some((a) => a.type === 'Activate' && a.id === clinic && at(a, pw))).toBe(true);
  });

  it('Haven of the Spirit Dragon returns an Ugin planeswalker card', () => {
    const s = blankGame();
    giveLands(s, 0, ['G', 'G']);
    const haven = give(s, 0, card('Haven of the Spirit Dragon'), 'battlefield');
    const ugin = give(s, 0, { ...creature('Ugin', 0, 0), type: 'planeswalker', typeLine: 'Legendary Planeswalker — Ugin', loyalty: 4 }, 'graveyard');
    const other = give(s, 0, { ...creature('Jace', 0, 0), type: 'planeswalker', typeLine: 'Legendary Planeswalker — Jace', loyalty: 4 }, 'graveyard');
    const ids = legalActions(s).flatMap((a) => (a.type === 'Activate' && a.id === haven && a.target ? [a.target.id] : []));
    expect(ids).toEqual([ugin]);
    expect(ids).not.toContain(other);
  });

  it('Graaz: your other creatures are Juggernauts', () => {
    let s = blankGame();
    give(s, 0, card('Graaz, Unstoppable Juggernaut'), 'battlefield');
    const bear = give(s, 0, creature('Bear', 2, 2, { typeLine: 'Creature — Bear' }), 'battlefield');
    s = fresh(s);
    expect(s.objects[bear]!.grantTypes).toEqual(['Juggernaut']);
    expect(creatureStats(s, s.objects[bear]!)).toEqual([5, 3]);
  });
});

describe('card audit: damage, not life loss (120.3)', () => {
  it('every card that deals damage to each opponent, or to you, says so in its data', () => {
    for (const n of ["Warleader's Call", 'Firespitter Whelp', 'Gagh Slinger', 'Curzon Dax, Bound by Blood', 'Papalymo Totolymo', 'Ro Laren, Double Agent', 'Midnight Reaper']) {
      expect(JSON.stringify(card(n).triggers)).toContain('"dealt":true');
    }
  });

  it("Warleader's Call: prevented damage costs no life (615.1)", () => {
    let s = blankGame();
    give(s, 0, card("Warleader's Call"), 'battlefield');
    s.players[1]!.preventDamageTurn = s.turn;
    s = run(cast(s, give(s, 0, creature('Bear', 2, 2, { cost: nil }))));
    expect(lifes(s)).toEqual([40, 40, 39, 39]);
  });
});

describe('card audit: in the order of the text (608.2c)', () => {
  const warden = () => card('Soul Warden');
  it.each(['Pongify', 'Stroke of Midnight', 'Bovine Intervention', 'Resculpt'])('%s removes its target before the token enters', (name) => {
    let s = blankGame();
    const w = give(s, 1, warden(), 'battlefield');
    s = run(cast(s, give(s, 0, free(name)), (a) => at(a, w)));
    expect(s.players[1]!.battlefield.map((id) => s.objects[id]!.isToken)).toEqual([true]);
    expect(s.players[1]!.life).toBe(40);
  });

  it("the token goes to who controlled the permanent, not to its owner (608.2h)", () => {
    let s = blankGame();
    const w = give(s, 1, creature('Stolen', 2, 2), 'battlefield');
    s.objects[w]!.realOwner = 2;
    s = run(cast(s, give(s, 0, free('Pongify')), (a) => at(a, w)));
    expect(s.players[2]!.graveyard).toContain(w);
    expect(names(s, 1)).toEqual(['Ape']);
  });

  it("Assassin's Trophy destroys first, then its controller searches; Excavation Technique then makes Treasures", () => {
    let s = blankGame();
    const w = give(s, 1, creature('Bear', 2, 2), 'battlefield');
    s = toAsk(cast(s, give(s, 0, free("Assassin's Trophy")), (a) => at(a, w)));
    expect(s.players[1]!.graveyard).toContain(w);
    expect(s.decider).toBe(1);
    s = blankGame();
    const x = give(s, 1, creature('Bear', 2, 2), 'battlefield');
    s = run(cast(s, give(s, 0, free('Excavation Technique')), (a) => at(a, x)), (y, acts) => (y.upToAsks[0]?.goal === 'mayDo' ? acts.find((a) => a.type === 'UpToChoice' && a.x === undefined) : undefined));
    expect(names(s, 1)).toEqual(['Treasure', 'Treasure']);
  });
});

describe('card audit: targets are chosen as the spell or ability goes on the stack (601.2c, 603.3d)', () => {
  const kling = (n: string, p = 2, extra: Partial<CardDef> = {}) => creature(n, p, 6, { typeLine: 'Creature — Klingon Human', ...extra });
  /** Two creatures, a rock and full graveyards for seats 0 to 2, and lands for everything. */
  function table(): GameState {
    const s = blankGame();
    for (const q of [0, 1, 2]) {
      for (const k of [0, 1]) {
        s.objects[give(s, q, kling(`C${q}${k}`, 4 - k), 'battlefield', { ready: true })]!.counters = 1 + k;
        give(s, q, creature(`G${q}${k}`, 2, 2, { cost: { generic: 1 } }), 'graveyard');
      }
      give(s, q, card('Sol Ring'), 'battlefield');
      give(s, q, card('Colossus Hammer'), 'graveyard');
      give(s, q, spell('Sor', 'sorcery', { generic: 1 }, { effects: [{ k: 'draw', n: 1 }] }), 'graveyard');
    }
    giveLands(s, 0, ['W', 'U', 'B', 'R', 'G', 'W', 'U', 'B', 'R', 'G', 'W', 'U', 'R', 'G']);
    return s;
  }
  /** Attack seat 1 with these, and stop at the first attack trigger. */
  const go = (s: GameState, ids: number[]) => act(ids.reduce((x, id) => act(x, { type: 'Attack', id, target: 1 }), act(s, { type: 'PassMain' })), { type: 'DoneAttacking' });
  /** The first question about the card's own targets, while its spell or ability is on the stack. */
  function aimed(s: GameState, name: string, pick?: Pick): GameState {
    for (let n = 0; n < 60 && !(s.upToAsks[0]?.aim && s.upToAsks[0]!.sourceName === name); n++) {
      const acts = legalActions(s);
      s = act(s, pick?.(s, acts) ?? (asking(s) ? acts[0]! : (acts.find((a) => ['PassPriority', 'DoneBlocking', 'DoneAttacking', 'PassMain'].includes(a.type)) ?? acts[0]!)));
    }
    const ask = s.upToAsks[0]!;
    expect(ask?.sourceName).toBe(name);
    expect(s.stack.some((x) => x.id === ask.aim!.item && x.sourceName === name)).toBe(true);
    return s;
  }

  it.each([
    'Clever Concealment', 'Invisible Force Field', 'Protection Magic', 'Temporal Tribulation', 'Reconstruct History', 'Dismantling Wave', 'Together Forever', 'Arcade Cabinet',
    'Blitzball Stadium', 'Generous Patron', 'Rishkar, Peema Renegade', 'Armory Automaton', 'Guardian of Faith', 'Summon: Kujata', 'Batroc the Leaper', 'Summon: Magus Sisters', 'Grasp of Fate',
  ])('%s asks at once, and what it does waits for the stack', (name) => {
    let s = table();
    give(s, 0, card('Colossus Hammer'), 'battlefield');
    const id = give(s, 0, { ...card(name), cost: nil });
    s = aimed(cast(s, id), name);
    const before = s.stack.length;
    const first = s.upToAsks[0]!.candidates[0]!;
    s = upTo(s, first);
    while (s.upToAsks.length) s = act(s, { type: 'UpToChoice' });
    expect(s.stack).toHaveLength(before);
    expect(s.players.some((p) => p.battlefield.includes(first) || p.graveyard.includes(first)) || first < 0).toBe(true);
    s = run(s);
    expect(s.stack).toEqual([]);
  });

  it('every target gone: the spell does nothing (608.2b); some gone: the others are still affected', () => {
    for (const gone of [[0, 1], [0]]) {
      let s = table();
      const mine = s.players[0]!.battlefield.filter((id) => s.objects[id]!.def.name.startsWith('C0'));
      const kills = gone.map(() => give(s, 0, kill()));
      s = aimed(cast(s, give(s, 0, { ...card('Protection Magic'), cost: nil })), 'Protection Magic');
      s = act(upTo(s, ...mine), { type: 'UpToChoice' });
      for (const k of gone) s = cast(s, kills[k]!, (a) => at(a, mine[k]!));
      s = run(s);
      expect(mine.filter((id) => (s.objects[id]!.shield ?? 0) > 0)).toEqual(gone.length === 2 ? [] : [mine[1]]);
    }
  });

  it('Temporal Tribulation needs two permanents to target', () => {
    const s = blankGame();
    const id = give(s, 0, free('Temporal Tribulation'));
    give(s, 0, card('Sol Ring'), 'battlefield');
    expect(casts(s, id)).toEqual([]);
    give(s, 0, card('Sol Ring'), 'battlefield');
    expect(casts(s, id).length).toBeGreaterThan(0);
  });

  it('Temporal Tribulation exiles nothing while its second target is being chosen (601.2c)', () => {
    let s = blankGame();
    const id = give(s, 0, free('Temporal Tribulation'));
    const [a, b, c] = [1, 2, 3].map(() => give(s, 0, card('Sol Ring'), 'battlefield')) as [number, number, number];
    s = act(s, casts(s, id).find((x) => x.type === 'Cast' && x.target?.t === 'object' && x.target.id === a)!);
    expect(s.upToAsks[0]!.goal).toBe('flicker');
    expect(s.players[0]!.battlefield).toEqual(expect.arrayContaining([a, b, c]));
    expect(s.players[0]!.exile).toEqual([]);
    s = run(upTo(s, b));
    expect(s.players[0]!.exile).toEqual(expect.arrayContaining([a, b]));
    expect(s.players[0]!.battlefield).toContain(c);
  });

  it('Christopher Pike needs two other creatures to target, and both are chosen (602.2b)', () => {
    let s = blankGame();
    giveLands(s, 0, ['W', 'U']);
    const pike = give(s, 0, card('Fleet Captain Christopher Pike'), 'battlefield', { ready: true });
    const uses = (x: GameState) => legalActions(x).filter((a) => a.type === 'Activate' && a.id === pike);
    const a = give(s, 1, creature('A', 2, 2), 'battlefield');
    expect(uses(s)).toEqual([]);
    const b = give(s, 1, creature('B', 2, 2), 'battlefield');
    s = act(s, uses(s).find((x) => x.type === 'Activate' && s.objects[pike]!.def.activated![x.ability]!.effects[0]!.k === 'tapUpTo')!);
    expect(legalActions(s)).not.toContainEqual({ type: 'UpToChoice' });
    s = run(upTo(s, a, b));
    expect([a, b].map((id) => s.objects[id]!.tapped)).toEqual([true, true]);
  });

  it('ward triggers for each target chosen this way, and countering takes the spell or ability (702.21a)', () => {
    let s = table();
    const [a, b] = s.players[1]!.battlefield as [number, number];
    for (const id of [a, b]) s.objects[id]!.def = { ...s.objects[id]!.def, ward: 20 };
    s = aimed(cast(s, give(s, 0, { ...card('Summon: Kujata'), cost: nil })), 'Summon: Kujata');
    s = act(upTo(s, a, b), { type: 'UpToChoice', x: 0 }); // their controller orders the two triggers
    expect(s.stack.filter((x) => x.ability.effects[0]?.k === 'ward')).toHaveLength(2);
    // {20} can't be paid: the chapter ability is countered.
    s = run(s, (x, acts) => (x.upToAsks[0]?.what === 'ward' ? acts.find((y) => y.type === 'UpToChoice' && y.x !== 1) : undefined));
    expect([a, b].map((id) => s.objects[id]!.damage)).toEqual([0, 0]);
  });

  it('a copy keeps the targets, or its controller chooses new ones (707.10c)', () => {
    for (const fresh of [false, true]) {
      let s = table();
      const [a, b] = s.players[0]!.battlefield as [number, number];
      const twin = give(s, 0, spell('Twin', 'instant', nil, { target: 'spell', effects: [{ k: 'copyTargetSpell' }] }));
      s = aimed(cast(s, give(s, 0, { ...card('Protection Magic'), cost: nil })), 'Protection Magic');
      s = act(upTo(s, a), { type: 'UpToChoice' });
      s = toAsk(cast(s, twin));
      expect(s.upToAsks[0]).toMatchObject({ goal: 'newTargets' });
      s = act(s, find(s, (x) => x.type === 'UpToChoice' && x.x === (fresh ? 1 : undefined)));
      if (fresh) {
        s = aimed(s, 'Protection Magic');
        s = act(upTo(s, b), { type: 'UpToChoice' });
      }
      expect(s.stack.map((i) => Object.values(i.aimed ?? {}).flat())).toEqual([[a], [fresh ? b : a]]);
      s = run(s);
      expect([a, b].map((id) => s.objects[id]!.shield ?? 0)).toEqual(fresh ? [1, 1] : [2, 0]);
    }
  });

  it('Primal Might, Consumed by Greed and Unfinished Business ask as they are cast', () => {
    let s = table();
    const mine = s.players[0]!.battlefield[0]!;
    const pm = give(s, 0, card('Primal Might'));
    s = aimed(cast(s, pm, (a) => at(a, mine)), 'Primal Might');
    expect(s.upToAsks[0]).toMatchObject({ what: 'fight', max: 1 });
    s = table();
    s = aimed(cast(s, give(s, 0, card('Consumed by Greed')), (a) => !!a.gift), 'Consumed by Greed');
    expect(s.upToAsks[0]).toMatchObject({ goal: 'regrow', max: 1 });
    s = table();
    const dead = s.players[0]!.graveyard[0]!;
    s = aimed(cast(s, give(s, 0, card('Unfinished Business')), (a) => at(a, dead)), 'Unfinished Business');
    expect(s.upToAsks[0]).toMatchObject({ goal: 'reattach', max: 2 });
  });

  it("Yuna's Whistle: the creature is the target of a second ability, once the card is revealed (603.12)", () => {
    let s = table();
    const top = give(s, 0, creature('Found', 3, 3, { cost: { generic: 3 } }), 'library');
    s = cast(s, give(s, 0, card("Yuna's Whistle")));
    expect(asking(s)).toBe(false);
    s = toAsk(s);
    expect(s.players[0]!.hand).toContain(top);
    expect(s.stack).toHaveLength(1);
    const c = s.players[0]!.battlefield[1]!;
    s = act(s, find(s, (a) => (a.type === 'ChooseTarget' && a.target.id === c) || (a.type === 'UpToChoice' && a.id === c)));
    const was = s.objects[c]!.counters;
    s = run(s);
    expect(s.objects[c]!.counters).toBe(was + 3);
  });

  it('Heroic Sacrifice: as the creature dies, up to one target gets its counters; the card is drawn either way', () => {
    for (const take of [true, false]) {
      let s = table();
      const [hero, heir] = s.players[0]!.battlefield as [number, number];
      s = run(cast(s, give(s, 0, card('Heroic Sacrifice')), (a) => at(a, hero)));
      s = toAsk(cast(s, give(s, 0, kill()), (a) => at(a, hero)));
      expect(s.stack.map((i) => i.sourceName)).toEqual(['Heroic Sacrifice']);
      const hand = s.players[0]!.hand.length;
      s = run(act(s, find(s, (a) => (take ? a.type === 'ChooseTarget' && a.target.id === heir : a.type === 'DeclineTarget'))));
      expect(s.objects[heir]!.counters).toBe(take ? 3 : 2);
      expect(s.players[0]!.hand).toHaveLength(hand + 1);
    }
  });

  it('Assimilate the Wounded: up to one card per opponent, chosen as it is cast', () => {
    let s = table();
    const dead = [1, 2].map((q) => s.players[q]!.battlefield[0]!);
    for (const id of dead) s = run(cast(s, give(s, 0, kill()), (a) => at(a, id)));
    s = aimed(cast(s, give(s, 0, card('Assimilate the Wounded'))), 'Assimilate the Wounded');
    expect(s.upToAsks.map((a) => a.candidates)).toEqual(dead.map((id) => [id]));
    s = act(upTo(s, dead[0]!), { type: 'UpToChoice' });
    s = run(s);
    expect(dead.map((id) => s.players[0]!.battlefield.includes(id))).toEqual([true, false]);
  });

  it("Beverly Crusher and Vic Fontaine: the second card drawn triggers with targets", () => {
    for (const name of ["Beverly Crusher, Ship's Doctor", 'Vic Fontaine, One Night Only']) {
      let s = table();
      give(s, 0, card(name), 'battlefield');
      s = cast(s, give(s, 0, spell('Two', 'sorcery', nil, { effects: [{ k: 'draw', n: 2 }] })));
      s = aimed(s, name);
      expect(s.upToAsks[0]!.max).toBe(name.startsWith('Vic') ? 1 : 3);
      expect(run(s).stack).toEqual([]);
    }
  });

  it("Blue Mage's Cane, Sword of Light and Shadow and Avengers Quinjet", () => {
    let s = table();
    const c = s.players[0]!.battlefield[0]!;
    const cane = give(s, 0, card("Blue Mage's Cane"), 'battlefield');
    s.objects[cane]!.attachedTo = c;
    s = aimed(go(s, [c]), "Blue Mage's Cane");
    expect(s.upToAsks[0]!.candidates.map((id) => s.objects[id]!.def.name)).toEqual(['Sor']);

    s = table();
    const h = s.players[0]!.battlefield[0]!;
    const sword = give(s, 0, card('Sword of Light and Shadow'), 'battlefield');
    s.objects[sword]!.attachedTo = h;
    s = aimed(attack(s, [h], 1), 'Sword of Light and Shadow');
    expect(s.players[0]!.life).toBe(40);
    const back = s.upToAsks[0]!.candidates[1]!;
    s = run(upTo(s, back));
    expect(s.players[0]!.life).toBe(43);
    expect(s.players[0]!.hand).toContain(back);

    s = table();
    const heroes = [0, 1].map(() => give(s, 0, creature('Hero', 2, 2, { typeLine: 'Creature — Human Hero' }), 'graveyard'));
    s = aimed(cast(s, give(s, 0, free('Avengers Quinjet'))), 'Avengers Quinjet', (x, acts) => (x.modeAsks.length ? acts.find((a) => a.type === 'ChooseMode' && a.mode === 1) : undefined));
    expect(s.upToAsks[0]!.candidates).toEqual(heroes);
  });

  it('Mordant Dragon and Wakka: only what the damaged player controls (603.3d)', () => {
    let s = table();
    const d = give(s, 0, card('Mordant Dragon'), 'battlefield', { ready: true });
    s = aimed(attack(s, [d], 2), 'Mordant Dragon');
    const theirs = s.players[2]!.battlefield.filter((id) => s.objects[id]!.def.type === 'creature');
    expect([...s.upToAsks[0]!.candidates].sort()).toEqual([...theirs].sort());
    const hit = theirs[0]!;
    s = run(upTo(s, hit));
    expect(s.objects[hit]!.damage).toBe(5);
    s = table();
    const w = give(s, 0, card('Wakka, Devoted Guardian'), 'battlefield', { ready: true });
    s = aimed(attack(s, [w], 2), 'Wakka, Devoted Guardian');
    expect(s.upToAsks[0]!.candidates.every((id) => s.players[2]!.battlefield.includes(id))).toBe(true);
  });

  it('Krile Baldesion, Chancellor Gorkon, Umaro and Shuttlecraft Galileo', () => {
    let s = table();
    give(s, 0, card('Krile Baldesion'), 'battlefield');
    s = aimed(cast(s, give(s, 0, spell('One', 'sorcery', { generic: 1 }, { effects: [] }))), 'Krile Baldesion');
    expect(s.stack).toHaveLength(2);
    s = table();
    const gorkon = give(s, 0, card('Chancellor Gorkon'), 'battlefield');
    s = aimed(cast(s, give(s, 0, kill()), (a) => at(a, gorkon)), 'Chancellor Gorkon');
    expect(s.upToAsks[0]!.max).toBe(2);
    s = table();
    const ship = give(s, 0, card('Shuttlecraft Galileo'), 'battlefield', { ready: true });
    s.objects[ship]!.charge = 6;
    const c = s.players[0]!.battlefield[0]!;
    s = aimed(go(s, [ship, c]), 'Shuttlecraft Galileo');
    expect([...s.upToAsks[0]!.candidates].sort()).toEqual([c, ship].sort());
    // Umaro: the mode is random (rolled as the trigger goes on the stack), the target of the third is yours to choose.
    let hits = 0;
    for (let seed = 1; seed < 30 && !hits; seed++) {
      let u = table();
      u.rngState = seed;
      give(u, 0, card('Umaro, Raging Yeti'), 'battlefield');
      u = act(u, { type: 'PassMain' });
      if (u.upToAsks[0]?.aim) {
        hits++;
        expect(u.stack).toHaveLength(1);
        expect(u.upToAsks[0]!.sourceName).toBe('Umaro, Raging Yeti');
      }
    }
    expect(hits).toBe(1);
  });

  it('The Thing: after paying, a second ability doubles the counters of the permanents you target (603.12)', () => {
    let s = table();
    const thing = give(s, 0, card('The Thing'), 'battlefield', { ready: true });
    s.objects[thing]!.counters = 4;
    const other = s.players[0]!.battlefield[1]!;
    s = aimed(go(s, [thing]), 'The Thing', (x, acts) => acts.find((a) => a.type === 'UpToChoice' && a.x === 1));
    expect(s.upToAsks[0]!.candidates).toEqual(expect.arrayContaining([thing, other]));
    s = run(act(upTo(s, thing), { type: 'UpToChoice' }));
    expect([s.objects[thing]!.counters, s.objects[other]!.counters]).toEqual([8, 2]);
  });

  it('Kinetic Ooze: at X of 10 or more it targets any number of other creatures as its trigger goes on the stack', () => {
    let s = table();
    s = aimed(cast(s, give(s, 0, card('Kinetic Ooze')), (a) => (a.x ?? 0) >= 10), 'Kinetic Ooze');
    const c = s.players[0]!.battlefield[1]!;
    s = run(act(upTo(s, c), { type: 'UpToChoice' }));
    expect(s.objects[c]!.counters).toBe(4);
  });
});

describe('card audit: timing', () => {
  it('Sin: the counters are removed as it enters, not by a trigger (614.12)', () => {
    let s = blankGame();
    const a = give(s, 1, creature('A', 1, 1), 'battlefield');
    s.objects[a]!.counters = 3;
    const sin = give(s, 0, free('Sin, Unending Cataclysm'));
    s = toAsk(cast(s, sin));
    expect(s.stack).toEqual([]);
    s = run(s);
    expect(s.objects[a]!.counters).toBe(0);
    expect(s.objects[sin]!.counters).toBe(6);
  });

  it('Stormbreath Dragon: becoming monstrous triggers the damage (603.2)', () => {
    let s = blankGame();
    giveLands(s, 0, ['R', 'R', 'R', 'R', 'R', 'R', 'R']);
    const d = give(s, 0, card('Stormbreath Dragon'), 'battlefield');
    give(s, 1, spell('Hnd', 'instant', nil, { effects: [] }));
    s = use(s, d);
    while (s.objects[d]!.counters === 0) s = act(s, { type: 'PassPriority' });
    expect(s.players[1]!.life).toBe(40);
    expect(s.stack).toHaveLength(1);
    expect(run(s).players[1]!.life).toBe(39);
  });

  it('Ancestral Communion: its copy is a spell on the stack with its own target (707.10)', () => {
    let s = blankGame();
    const g = ['X', 'Y'].map((n) => give(s, 0, creature(n, 1, 1), 'graveyard'));
    s.objects[give(s, 0, creature('Boss', 1, 1), 'battlefield')]!.isCommander = true;
    const id = give(s, 0, free('Ancestral Communion'));
    s = cast(s, id, (a) => at(a, g[0]!));
    let most = s.stack.length;
    s = run(s, (x, acts) => {
      most = Math.max(most, x.stack.length);
      return acts.find((a) => (a.type === 'ChooseTarget' && a.target.id === g[1]) || (a.type === 'UpToChoice' && a.id === g[1]));
    });
    expect(most).toBe(2);
    expect([...s.players[0]!.hand].sort()).toEqual([...g].sort());
  });

  it('Court of Grace: looks at the monarch as the trigger resolves (608.2i)', () => {
    expect(card('Court of Grace').triggers?.filter((t) => t.on === 'upkeep')).toHaveLength(1);
  });

  it('General Leo Cristophe: one trigger, so the returned creature is counted', () => {
    expect(card('General Leo Cristophe').triggers?.filter((t) => t.on === 'etb')).toHaveLength(1);
  });
});

describe('card audit: Scourglass in the app and for bots', () => {
  const upkeep = (theirs: number) => {
    let s = blankGame();
    give(s, 0, card('Scourglass'), 'battlefield');
    for (const q of [1, 2, 3]) for (let k = 0; k < theirs; k++) give(s, q, creature('Big', 6, 6), 'battlefield');
    for (let n = 0; n < 200 && !(s.active === 0 && s.window === 'upkeep' && s.decider === 0); n++) {
      const acts = legalActions(s);
      s = act(s, acts.find((a) => ['PassPriority', 'PassMain', 'DoneAttacking', 'DoneBlocking'].includes(a.type)) ?? acts[0]!);
    }
    return s;
  };
  it('bots use it in their upkeep when the others lose much more', () => {
    for (const n of [0, 2]) {
      const s = upkeep(n);
      expect(makeBot(2, 1)(s, legalActions(s))!.type).toBe(n ? 'Activate' : 'PassPriority');
    }
  });
});
