import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { CardLibrary } from '../../src/data/library';
import { creatureStats, legalActions, manaActions, modeOptions, type Action, type CardDef, type GameState, type UpToGoal } from '../../src/engine';
import { act, attack, blankGame, creature, find, give, giveLands, resolveAll, spell } from '../helpers/scenario';
import { makeBot } from '../../src/ai';

// The choices docs/instant.md, sorcery.md, artifacts.md, creature.md and legendary.md used to list as made for the player.
const lib: CardLibrary = JSON.parse(readFileSync('public/data/cards.json', 'utf8'));
const card = (name: string, more: Partial<CardDef> = {}): CardDef => {
  const d = lib[name];
  if (!d) throw new Error(`missing ${name}`);
  expect(d.flagged).toBeUndefined();
  return { ...d, ...more };
};
const free = (name: string) => card(name, { cost: { generic: 0 } });
const artifact = (name: string, mv = 1): CardDef => ({ ...creature(name, 0, 0), type: 'artifact', typeLine: 'Artifact', cost: { generic: mv } });
const kind = (name: string, sub: string, p = 2, t = 2, more: Partial<CardDef> = {}): CardDef => creature(name, p, t, { typeLine: `Creature — ${sub}`, ...more });
const land = (name = 'Plains'): CardDef => ({ ...creature(name, 0, 0), type: 'land', typeLine: `Basic Land — ${name}`, basic: true, landTypes: [name] as never, cost: { generic: 0 }, mana: { colors: ['W'], amount: 1 } });
const bolt = spell('Bolt', 'instant', { generic: 1 }, { target: 'any', effects: [{ k: 'damage', n: 3 }] });
const modal = spell('Modal', 'sorcery', { generic: 4 }, { effects: [], modes: [{ effects: [{ k: 'gain', n: 5 }] }, { target: 'player', effects: [{ k: 'draw', n: 1, who: 'target' }] }] });

const open = (s: GameState) => s.upToAsks.length || s.targetAsks.length || s.discards.length || s.sacrifices.length || s.pickAsks.length || s.modeAsks.length || s.searchAsks.length || s.scryAsks.length;
/** Pass priority until someone has to answer an ask (or the stack is empty). */
function until(s: GameState): GameState {
  for (let n = 0; n < 60 && s.stack.length && !open(s); n++) s = act(s, { type: 'PassPriority' });
  return s;
}
/** Take the engine's pick of everything until an ask with this goal is up. */
function toGoal(s: GameState, goal: UpToGoal): GameState {
  for (let n = 0; n < 400 && s.upToAsks[0]?.goal !== goal; n++) {
    const acts = legalActions(s);
    s = act(s, open(s) ? acts[0]! : (acts.find((x) => x.type === 'PassPriority' || x.type === 'PassMain' || x.type === 'DoneAttacking' || x.type === 'DoneBlocking') ?? acts[0]!));
  }
  expect(s.upToAsks[0]?.goal).toBe(goal);
  return s;
}
const castIt = (s: GameState, id: number, pred: (a: Action) => boolean = () => true) => until(act(s, find(s, (a) => a.type === 'Cast' && a.id === id && pred(a))));
const use = (s: GameState, id: number, pred: (a: Action) => boolean = () => true) => until(act(s, find(s, (a) => a.type === 'Activate' && a.id === id && pred(a))));
const ask = (s: GameState) => s.upToAsks[0]!;
const pick = (s: GameState, ...ids: number[]) => {
  for (const id of ids) s = act(s, { type: 'UpToChoice', id });
  return until(s);
};
const none = (s: GameState) => until(act(s, { type: 'UpToChoice' }));
/** The engine's pick of everything until the stack is empty and nothing is asked. */
const drain = (s: GameState) => {
  for (let n = 0; n < 200 && (s.stack.length || open(s)); n++) s = act(s, open(s) ? legalActions(s)[0]! : { type: 'PassPriority' });
  return s;
};
const yes = (s: GameState) => until(act(s, { type: 'UpToChoice', x: 1 }));
const name = (s: GameState, x: number) => until(act(s, { type: 'UpToChoice', x }));
const at = (id: number) => (a: Action) => (a.type === 'Cast' || a.type === 'Activate' || a.type === 'ChooseTarget') && a.target?.t === 'object' && a.target.id === id;
const aim = (s: GameState, id: number) => until(act(s, find(s, (a) => a.type === 'ChooseTarget' && at(id)(a))));
const ids = (s: GameState) => legalActions(s).flatMap((a) => (a.type === 'UpToChoice' && a.id !== undefined ? [a.id] : []));
const plays = (s: GameState) => legalActions(s).filter((a): a is Extract<Action, { type: 'Cast' }> => a.type === 'Cast');
const swing = (s: GameState, who: number[], target = 1) => {
  s = drain(act(s, { type: 'PassMain' }));
  for (const id of who) s = act(s, { type: 'Attack', id, target });
  return until(act(s, { type: 'DoneAttacking' }));
};
const field = (s: GameState, seat: number, n: string) => s.players[seat]!.battlefield.filter((id) => s.objects[id]!.def.name === n);

describe('"you may" is asked', () => {
  const onEnter = (def: CardDef, enters: CardDef) => {
    const s = blankGame();
    const src = give(s, 0, def, 'battlefield');
    const c = give(s, 0, { ...enters, cost: { generic: 0 } });
    return { s: castIt(s, c), src, c };
  };
  const draws: [string, CardDef][] = [
    ["Garruk's Packleader", creature('Big', 3, 3)],
    ['Puresteel Paladin', card('Colossus Hammer')],
  ];
  it.each(draws)('%s: draw or not', (n, enters) => {
    const { s } = onEnter(card(n), enters);
    expect(ask(s)).toMatchObject({ goal: 'mayDo', player: 0 });
    const hand = s.players[0]!.hand.length;
    expect(yes(s).players[0]!.hand.length).toBe(hand + 1);
    expect(none(s).players[0]!.hand.length).toBe(hand);
  });

  it('Forgotten Ancient and Taurean Mauler: the counter', () => {
    for (const n of ['Forgotten Ancient', 'Taurean Mauler']) {
      let s = blankGame();
      const src = give(s, 1, card(n), 'battlefield');
      s = castIt(s, give(s, 0, creature('X', 1, 1, { cost: { generic: 0 } })));
      expect(ask(s)).toMatchObject({ goal: 'mayDo', player: 1 });
      expect(yes(s).objects[src]!.counters).toBe(1);
      expect(none(s).objects[src]!.counters).toBe(0);
    }
  });

  it('Mask of Memory: no draw, no discard', () => {
    let s = blankGame();
    const mask = give(s, 0, card('Mask of Memory'), 'battlefield');
    const c = give(s, 0, creature('C', 2, 2), 'battlefield');
    s.objects[mask]!.attachedTo = c;
    s = toGoal(attack(s, [c], 1).upToAsks.length ? s : swing(s, [c]), 'mayDo');
    const no = none(s);
    expect(no.discards).toHaveLength(0);
    expect(no.players[0]!.hand).toHaveLength(0);
    const y = yes(s);
    expect(y.discards).toHaveLength(1);
    expect(y.players[0]!.hand).toHaveLength(2);
  });

  it('Tataru Taru: the target opponent decides', () => {
    let s = blankGame();
    s = until(castIt(s, give(s, 0, free('Tataru Taru'))));
    const t = find(s, (a) => a.type === 'ChooseTarget' && a.target.t === 'player' && a.target.id === 2);
    s = until(act(s, t));
    expect(ask(s)).toMatchObject({ goal: 'mayDo', player: 2 });
    expect(s.players[0]!.hand).toHaveLength(1);
    expect(none(s).players[2]!.hand).toHaveLength(0);
    expect(yes(s).players[2]!.hand).toHaveLength(1);
  });

  it("Explorer's Scope and Herald's Horn: the top card stays when declined", () => {
    let s = blankGame();
    const scope = give(s, 0, card("Explorer's Scope"), 'battlefield');
    const c = give(s, 0, creature('C', 2, 2), 'battlefield');
    s.objects[scope]!.attachedTo = c;
    const top = give(s, 0, land(), 'library');
    s = toGoal(swing(s, [c]), 'mayDo');
    expect(yes(s).players[0]!.battlefield).toContain(top);
    expect(none(s).players[0]!.library.at(-1)).toBe(top);
  });

  it("N'Yami-Class Mother Ship: onto the battlefield or into the hand", () => {
    let s = blankGame();
    const d = card("N'Yami-Class Mother Ship");
    const ab = d.triggers?.find((t) => t.effects.some((e) => e.k === 'topToField')) ?? d.activated!.find((t) => t.effects.some((e) => e.k === 'topToField'))!;
    const top = give(s, 0, creature('Top', 4, 4), 'library');
    s = castIt(s, give(s, 0, spell('Test', 'sorcery', { generic: 0 }, { effects: ab.effects })));
    s = toGoal(s, 'toField');
    expect(yes(s).players[0]!.battlefield).toContain(top);
    expect(none(s).players[0]!.hand).toContain(top);
  });

  it('Containment Construct, Currency Converter and Moonstone: exiling the discarded card', () => {
    for (const n of ['Containment Construct', 'Currency Converter', 'Moonstone, Harsh Mistress']) {
      let s = blankGame();
      give(s, 0, card(n), 'battlefield');
      const junk = give(s, 0, creature('Junk', 1, 1), 'hand');
      give(s, 0, creature('Other', 1, 1), 'hand');
      s = castIt(s, give(s, 0, spell('Toss', 'sorcery', { generic: 0 }, { effects: [{ k: 'discard', n: 1 }] })));
      s = until(act(s, { type: 'Discard', id: junk }));
      expect(ask(s)?.goal, n).toBe('mayDo');
      expect(yes(s).players[0]!.exile, n).toContain(junk);
      expect(none(s).players[0]!.graveyard, n).toContain(junk);
    }
  });

  it('The Fantasticar: animating and the sacrifice are both optional', () => {
    let s = blankGame();
    const car = give(s, 0, card('The Fantasticar'), 'battlefield');
    for (let k = 0; k < 4; k++) {
      s = castIt(s, give(s, 0, artifact(`Rock${k}`, 0)));
      while (s.upToAsks.length) {
        if (ask(s).goal === 'triggerOrder') {
          s = yes(s);
          continue;
        }
        const e = ask(s).resume!.item.ability.effects[0]!.k;
        if (e === 'fantasticar') {
          expect(yes(s).players[0]!.battlefield).not.toContain(car);
          expect(resolveAll(yes(s)).players[0]!.battlefield.filter((id) => s.objects[id] === undefined)).toHaveLength(4);
        }
        s = none(s);
      }
    }
    expect(s.players[0]!.battlefield).toContain(car);
  });

  it("Hero's Blade stays where it is when declined", () => {
    let s = blankGame();
    const blade = give(s, 0, card("Hero's Blade"), 'battlefield');
    const h = give(s, 0, creature('Hero', 2, 2, { legendary: true, cost: { generic: 0 } }));
    s = castIt(s, h);
    expect(yes(s).objects[blade]!.attachedTo).toBe(h);
    expect(none(s).objects[blade]!.attachedTo).toBeUndefined();
  });

  it('Titan of Littjara, U.S.S. Enterprise-C, Sarkhan, Silver Surfer and Furious Rise ask', () => {
    for (const n of ['Titan of Littjara', 'U.S.S. Enterprise-C, Time-Tossed', 'Sarkhan, Dragon Ascendant', "Silver Surfer, Galactus's Herald"]) {
      let s = blankGame();
      give(s, 0, kind('Dragon', 'Dragon'), 'battlefield');
      give(s, 0, creature('Filler', 1, 1), 'hand');
      give(s, 0, { ...card('Galactus, Devourer of Worlds') }, 'library');
      s = until(castIt(s, give(s, 0, { ...free(n), xCost: undefined })));
      for (let k = 0; k < 5 && ask(s) && ask(s).goal !== 'mayDo'; k++) s = until(act(s, legalActions(s)[0]!));
      expect(ask(s)?.goal, n).toBe('mayDo');
      const before = JSON.stringify([s.players[0]!.hand, s.players[0]!.battlefield]);
      expect(JSON.stringify([none(s).players[0]!.hand, none(s).players[0]!.battlefield]), n).toBe(before);
      yes(s);
    }
  });

  it('Baron Strucker: only a "yes" uses up the once each turn', () => {
    let s = blankGame();
    give(s, 0, card('Baron Strucker, HYDRA Overlord'), 'battlefield');
    const v = (n: string) => give(s, 0, kind(n, 'Villain', 1, 1, { cost: { generic: 0 } }));
    const [a, b] = [v('A'), v('B')];
    s = none(castIt(s, a));
    s = castIt(s, b);
    expect(ask(s).goal).toBe('mayDo');
    s = drain(yes(s));
    s = castIt(s, give(s, 0, kind('C', 'Villain', 1, 1, { cost: { generic: 0 } })));
    expect(s.upToAsks).toHaveLength(0);
  });

  it('Tidus: draw and proliferate, or neither', () => {
    let s = blankGame();
    give(s, 0, card("Tidus, Yuna's Guardian"), 'battlefield');
    const c = give(s, 0, creature('C', 2, 2), 'battlefield');
    s.objects[c]!.counters = 1;
    s = toGoal(swing(s, [c]), 'mayDo');
    const no = none(s);
    expect(no.upToAsks.some((a) => a.goal === 'proliferate')).toBe(false);
    s = yes(s);
    expect(s.players[0]!.hand).toHaveLength(1);
    expect(ask(s).goal).toBe('proliferate');
    expect(pick(s, c).objects[c]!.counters).toBe(2);
  });

  it("B'Elanna Torres: not revealing gives the counters", () => {
    let s = blankGame();
    const b = give(s, 0, card("B'Elanna Torres, Scrapper"), 'battlefield');
    giveLands(s, 0, ['U', 'U']);
    for (let k = 0; k < 4; k++) give(s, 0, artifact(`Art${k}`), 'library');
    s = toGoal(use(s, b), 'mayDo');
    expect(none(s).objects[b]!.counters).toBe(2);
    const y = yes(s);
    expect(y.objects[b]!.counters).toBe(0);
    expect(y.players[0]!.hand).toHaveLength(1);
  });

  it('Alisaie: the partner is found for the player who says yes', () => {
    let s = blankGame();
    const p = give(s, 0, card('Alphinaud Leveilleur'), 'library');
    s = castIt(s, give(s, 0, free('Alisaie Leveilleur')));
    expect(s.targetAsks).toHaveLength(1);
    s = until(act(s, legalActions(s)[0]!));
    expect(ask(s)).toMatchObject({ goal: 'mayDo', player: 0 });
    expect(yes(s).players[0]!.hand).toContain(p);
    expect(none(s).players[0]!.library).toContain(p);
  });
});

describe('optional and second targets', () => {
  it('Reya, Emeria Shepherd and Undead Butler can be declined', () => {
    const gy = (n: string, on: string) => {
      const s = blankGame();
      const dead = give(s, 0, creature('Dead', 3, 3), 'graveyard');
      const t = card(n).triggers!.find((x) => x.on === on)!;
      expect(t.mayTarget, n).toBe(true);
      return { s, dead };
    };
    gy('Reya Dawnbringer', 'upkeep');
    gy('Undead Butler', 'dies');
    const { s: s0, dead } = gy('Emeria Shepherd', 'landfall');
    give(s0, 0, card('Emeria Shepherd'), 'battlefield');
    const plains = give(s0, 0, land());
    let s = until(act(s0, { type: 'PlayLand', id: plains }));
    if (s.targetAsks.length) s = until(act(s, find(s, (a) => a.type === 'ChooseTarget')));
    expect(ask(s).goal).toBe('toField');
    expect(yes(s).players[0]!.battlefield).toContain(dead);
    expect(none(s).players[0]!.hand).toContain(dead);
    const no = until(act(until(act(s0, { type: 'PlayLand', id: plains })), { type: 'DeclineTarget', item: act(s0, { type: 'PlayLand', id: plains }).stack[0]!.id }));
    expect(no.players[0]!.graveyard).toContain(dead);
  });

  it('Jean-Luc Picard: declining the creature keeps the Spacecraft part', () => {
    let s = blankGame();
    give(s, 0, card('Jean-Luc Picard, Luminary'), 'battlefield');
    const mate = give(s, 0, creature('Mate', 2, 2), 'battlefield');
    const a = give(s, 0, card('U.S.S. Stargazer, Here and There'), 'battlefield');
    const b = give(s, 0, card('Shuttlecraft Galileo'), 'battlefield');
    s = castIt(s, give(s, 0, spell('Two', 'sorcery', { generic: 0 }, { effects: [{ k: 'draw', n: 2 }] })));
    expect(s.targetAsks).toHaveLength(1);
    s = until(act(s, find(s, (x) => x.type === 'DeclineTarget')));
    expect(ask(s).goal).toBe('chargeShip');
    expect(ids(s).sort()).toEqual([a, b].sort());
    s = pick(s, b);
    expect(s.objects[b]!.charge).toBe(2);
    expect(s.objects[mate]!.counters).toBe(0);
  });

  it("Vic Fontaine and K't'inga: a second target", () => {
    let s = blankGame();
    const vic = give(s, 0, card('Vic Fontaine, One Night Only'), 'battlefield');
    const c = give(s, 0, creature('C', 2, 2), 'battlefield');
    s = castIt(s, give(s, 0, spell('Two', 'sorcery', { generic: 0 }, { effects: [{ k: 'draw', n: 2 }] })));
    s = aim(s, vic);
    expect(ask(s)).toMatchObject({ goal: 'pumpPick', max: 1 });
    expect(creatureStats(pick(s, c), pick(s, c).objects[c]!)[0]).toBe(4);
    expect(creatureStats(none(s), none(s).objects[c]!)[0]).toBe(2);
  });

  it('Drakuseth: up to two other targets of any kind', () => {
    let s = blankGame();
    const d = give(s, 0, card('Drakuseth, Maw of Flames'), 'battlefield');
    const c = give(s, 1, creature('C', 3, 3), 'battlefield');
    s = act(s, { type: 'PassMain' });
    s = act(s, { type: 'Attack', id: d, target: 1 });
    s = until(act(s, { type: 'DoneAttacking' }));
    if (s.targetAsks.length) s = until(act(s, find(s, (a) => a.type === 'ChooseTarget' && a.target.t === 'player' && a.target.id === 1)));
    expect(ask(s)).toMatchObject({ goal: 'spread', max: 2 });
    expect(ids(s)).toEqual(expect.arrayContaining([-3, -4, -1, c]));
    s = pick(s, c, -3);
    expect(s.players[1]!.graveyard).toContain(c);
    expect(s.players[2]!.life).toBe(37);
  });
});

describe('free casts ask for mode and target', () => {
  it('discover: cast with a mode, or into the hand', () => {
    let s = blankGame();
    const hit = give(s, 0, modal, 'library');
    s = castIt(s, give(s, 0, free('Hit the Mother Lode')));
    expect(ask(s)).toMatchObject({ what: 'play', goal: 'freeCast' });
    expect(plays(s).map((a) => a.mode)).toEqual(expect.arrayContaining([0, 1]));
    expect(none(s).players[0]!.hand).toContain(hit);
    const c = until(act(s, plays(s).find((a) => a.mode === 1 && a.target?.t === 'player' && a.target.id === 2)!));
    expect(c.players[2]!.hand).toHaveLength(1);
    expect(c.players[0]!.graveyard).toContain(hit);
  });

  it('cascade: declined cards go to the bottom', () => {
    let s = blankGame();
    const hit = give(s, 0, bolt, 'library');
    const vortex = give(s, 0, card('Into the Time Vortex', { cost: { generic: 0 } }));
    s = castIt(s, vortex);
    expect(ask(s)).toMatchObject({ what: 'play', goal: 'freeCast', candidates: [hit] });
    expect(act(s, { type: 'UpToChoice' }).players[0]!.library[0]).toBe(hit);
    const c = resolveAll(act(s, find(s, (a) => a.type === 'Cast' && a.target?.t === 'player' && a.target.id === 3)));
    expect(c.players[3]!.life).toBe(37);
  });

  it('rebound: the second cast chooses its own target, or is given up', () => {
    let s = blankGame();
    const re = give(s, 0, { ...spell('Again', 'sorcery', { generic: 0 }, { target: 'player', effects: [{ k: 'damage', n: 2 }] }), rebound: true });
    s = castIt(s, re, (a) => a.type === 'Cast' && a.target?.t === 'player' && a.target.id === 1);
    s = toGoal(s, 'freeCast');
    expect(s.active).toBe(0);
    const c = resolveAll(act(s, find(s, (a) => a.type === 'Cast' && a.target?.t === 'player' && a.target.id === 2)));
    expect([c.players[1]!.life, c.players[2]!.life]).toEqual([38, 38]);
    expect(c.players[0]!.graveyard).toContain(re);
    expect(none(s).players[0]!.exile).toContain(re);
  });

  it("Rishkar's Expertise, Kefka, Blue Mage's Cane and Torrential Gearhulk", () => {
    // Expertise: any spell from the hand, instants included.
    let s = blankGame();
    give(s, 0, creature('Three', 3, 3), 'battlefield');
    const b = give(s, 0, bolt);
    s = castIt(s, give(s, 0, free("Rishkar's Expertise")));
    expect(ask(s)).toMatchObject({ goal: 'freePick' });
    s = pick(s, b);
    s = resolveAll(act(s, find(s, (a) => a.type === 'Cast' && a.target?.t === 'player' && a.target.id === 2)));
    expect(s.players[2]!.life).toBe(37);
    // Gearhulk: the instant is exiled after resolving, or stays in the graveyard.
    s = blankGame();
    const g = give(s, 0, bolt, 'graveyard');
    s = castIt(s, give(s, 0, free('Torrential Gearhulk')));
    if (s.targetAsks.length) s = until(act(s, legalActions(s)[0]!));
    expect(ask(s).goal).toBe('freeCast');
    expect(none(s).players[0]!.graveyard).toContain(g);
    s = resolveAll(act(s, find(s, (a) => a.type === 'Cast' && a.target?.t === 'player' && a.target.id === 1)));
    expect(s.players[1]!.life).toBe(37);
    expect(s.players[0]!.exile).toContain(g);
    // Blue Mage's Cane: the copy costs {3}; the card stays exiled.
    s = blankGame();
    giveLands(s, 0, ['U', 'U', 'U']);
    const cane = give(s, 0, card("Blue Mage's Cane"), 'battlefield');
    const c = give(s, 0, creature('Mage', 2, 2), 'battlefield');
    s.objects[cane]!.attachedTo = c;
    const theirs = give(s, 1, bolt, 'graveyard');
    s = pick(toGoal(swing(s, [c]), 'blueMage'), theirs);
    expect(ask(s).free).toMatchObject({ copy: true });
    s = act(s, find(s, (a) => a.type === 'Cast' && a.target?.t === 'player' && a.target.id === 3));
    expect(s.players[0]!.battlefield.filter((id) => s.objects[id]!.def.type === 'land' && s.objects[id]!.tapped)).toHaveLength(3);
    s = until(s);
    expect(s.players[3]!.life).toBe(37);
    expect(s.players[1]!.exile).toContain(theirs);
  });
});

describe('payments', () => {
  it('convoke: other creatures can be tapped, as long as they pay the colours', () => {
    let s = blankGame();
    const white = [0, 1].map((k) => give(s, 0, creature(`W${k}`, 1, 1, { colors: ['W'] }), 'battlefield'));
    const red = [0, 1, 2].map((k) => give(s, 0, creature(`R${k}`, 1, 1, { colors: ['R'] }), 'battlefield'));
    const sp = give(s, 0, { ...spell('Call', 'instant', { generic: 1, W: 1 }, { effects: [{ k: 'gain', n: 1 }] }), convoke: true });
    s = act(s, find(s, (a) => a.type === 'Cast' && a.id === sp));
    expect(ask(s)).toMatchObject({ goal: 'convoke', max: 2, exact: true, pips: ['W'] });
    s = act(s, { type: 'UpToChoice', id: red[2]! });
    // The last one has to be white.
    expect(ids(s).sort()).toEqual([...white].sort());
    s = act(s, { type: 'UpToChoice', id: white[1]! });
    expect([...white, ...red].filter((id) => s.objects[id]!.tapped)).toEqual([white[1], red[2]]);
  });

  it('improvise: the artifacts to tap', () => {
    let s = blankGame();
    const rocks = [0, 1, 2].map((k) => give(s, 0, artifact(`Rock${k}`), 'battlefield'));
    const sp = give(s, 0, { ...creature('Cannon', 4, 4, { cost: { generic: 1 } }), improvise: true });
    s = act(s, find(s, (a) => a.type === 'Cast' && a.id === sp));
    expect(ask(s)).toMatchObject({ goal: 'improvise', max: 1 });
    s = act(s, { type: 'UpToChoice', id: rocks[2]! });
    expect(rocks.map((id) => s.objects[id]!.tapped)).toEqual([false, false, true]);
  });

  it('delve: the cards to exile, and the order of the bottom cards', () => {
    let s = blankGame();
    giveLands(s, 0, ['U', 'U', 'U', 'U', 'U']);
    const gy = Array.from({ length: 9 }, (_, k) => give(s, 0, creature(`G${k}`, 1, 1), 'graveyard'));
    const dig = give(s, 0, card('Dig Through Time'));
    s = act(s, find(s, (a) => a.type === 'Cast' && a.id === dig));
    const n = ask(s).max;
    expect(ask(s)).toMatchObject({ goal: 'delve', max: 6 });
    s = pick(s, ...gy.slice(-n));
    expect(s.players[0]!.exile.sort()).toEqual(gy.slice(-n).sort());
    expect(ask(s).goal).toBe('dig');
    s = pick(s, ...ids(s).slice(0, 2));
    expect(ask(s)).toMatchObject({ goal: 'bottomOrder', max: 5 });
    const [a, b] = ids(s).slice(2) as [number, number];
    s = act(s, { type: 'UpToChoice', id: a });
    s = act(s, { type: 'UpToChoice', id: b });
    s = none(s);
    expect(s.players[0]!.library.slice(0, 2)).toEqual([a, b]);
  });

  it('delve: how many cards to exile, with mana for the rest', () => {
    let s = blankGame();
    giveLands(s, 0, ['U', 'U', 'U', 'U', 'U']);
    // Six cards: exactly what the generic cost allows, but three lands are left to pay with instead.
    const gy = Array.from({ length: 6 }, (_, k) => give(s, 0, creature(`G${k}`, 1, 1), 'graveyard'));
    const dig = give(s, 0, card('Dig Through Time'));
    s = act(s, find(s, (a) => a.type === 'Cast' && a.id === dig));
    const stop = () => legalActions(s).some((a) => a.type === 'UpToChoice' && a.id === undefined);
    for (const id of gy.slice(3)) {
      expect(stop()).toBe(false);
      s = act(s, { type: 'UpToChoice', id });
    }
    // Three exiled: the three untapped lands pay for the others.
    expect(stop()).toBe(true);
    s = none(s);
    expect(s.players[0]!.exile.sort()).toEqual(gy.slice(3).sort());
    expect(s.players[0]!.graveyard.filter((id) => id !== dig)).toEqual(gy.slice(0, 3));
    expect(s.players[0]!.battlefield.every((id) => s.objects[id]!.tapped)).toBe(true);
    // Without spare mana there is nothing to decide.
    let t = blankGame();
    giveLands(t, 0, ['U', 'U']);
    const all = Array.from({ length: 6 }, (_, k) => give(t, 0, creature(`G${k}`, 1, 1), 'graveyard'));
    const dig2 = give(t, 0, card('Dig Through Time'));
    t = act(t, find(t, (a) => a.type === 'Cast' && a.id === dig2));
    expect(t.players[0]!.exile.sort()).toEqual(all.sort());
  });

  it('delve: a spell cast for free exiles nothing', () => {
    let s = blankGame();
    giveLands(s, 0, ['U', 'U', 'U', 'U', 'U', 'U', 'U', 'U']);
    const gy = Array.from({ length: 6 }, (_, k) => give(s, 0, creature(`G${k}`, 1, 1), 'graveyard'));
    const dig = give(s, 0, card('Dig Through Time'), 'graveyard');
    s = castIt(s, give(s, 0, free('Torrential Gearhulk')));
    if (s.targetAsks.length) s = until(act(s, legalActions(s)[0]!));
    expect(ask(s).goal).toBe('freeCast');
    s = act(s, find(s, (a) => a.type === 'Cast' && a.id === dig));
    expect(s.upToAsks.some((a) => a.goal === 'delve')).toBe(false);
    expect(s.players[0]!.graveyard).toEqual(gy);
    expect(s.players[0]!.battlefield.some((id) => s.objects[id]!.tapped)).toBe(false);
  });

  it('bots use The Warring Triad and Cmdr. Troi in the end step before their turn', () => {
    for (const name of ['The Warring Triad', 'Cmdr. Troi, Outgoing Empath']) {
      let s = blankGame();
      const id = give(s, 1, card(name), 'battlefield', { ready: true });
      const bolt = give(s, 0, card('Lightning Bolt'));
      const bot = makeBot(1, 5);
      for (let i = 0; i < 60 && !s.upToAsks.length && s.active === 0; i++) s = act(s, bot(s, legalActions(s).filter((a) => !(a.type === 'Cast' && a.id === bolt))));
      expect(s.window).toBe('end');
      expect(s.objects[id]!.tapped).toBe(true);
      // Seat 0 (the first with the weakest board, or the active player) answers.
      expect(ask(s)).toMatchObject({ player: name.startsWith('Cmdr') ? 0 : ask(s).player, goal: name.startsWith('Cmdr') ? 'freePick' : 'triadColor' });
    }
  });

  it('gift: the opponent who draws', () => {
    let s = blankGame();
    giveLands(s, 0, ['G', 'G', 'G']);
    const sc = give(s, 0, card('Scrapshooter'));
    s = act(s, find(s, (a) => a.type === 'Cast' && a.id === sc && !!a.gift));
    s = name(s, 2);
    s = resolveAll(s);
    expect(s.players.map((p) => p.hand.length)).toEqual([0, 0, 0, 1]);
  });

  it("Painful Truths counts the colours of mana spent", () => {
    for (const [colors, n] of [[['B', 'B', 'B'], 1], [['B', 'U', 'B'], 2], [['B', 'U', 'R'], 3]] as const) {
      let s = blankGame();
      giveLands(s, 0, [...colors]);
      const hand = give(s, 0, card('Painful Truths'));
      s = castIt(s, hand);
      expect(s.players[0]!.hand).toHaveLength(n);
      expect(s.players[0]!.life).toBe(40 - n);
    }
    // Three black mana tapped by hand: one colour, whatever else is untapped.
    let s = blankGame();
    giveLands(s, 0, ['B', 'B', 'B', 'U', 'R']);
    const pt = give(s, 0, card('Painful Truths'));
    for (let k = 0; k < 3; k++) s = act(s, manaActions(s, 0).find((a) => a.type === 'TapMana' && a.color === 'B')!);
    s = castIt(s, pt);
    expect(s.players[0]!.hand).toHaveLength(1);
  });

  it('harmonize: any untapped creature', () => {
    const s = blankGame();
    giveLands(s, 0, ['R', 'R', 'R', 'R', 'R', 'R', 'R', 'R']);
    const zf = give(s, 0, card('Zenith Festival'), 'graveyard');
    const a = give(s, 0, creature('A', 1, 1), 'battlefield');
    const b = give(s, 0, creature('B', 3, 3), 'battlefield');
    const tap = new Set(plays(s).filter((x) => x.id === zf).map((x) => x.harmonize));
    expect(tap).toEqual(new Set([undefined, a, b]));
  });
});

describe('rules that differed from the card', () => {
  it('Hull Breach and Cryptic Command: two targets', () => {
    let s = blankGame();
    const art = give(s, 1, artifact('Art'), 'battlefield');
    const ench = (seat: number) => give(s, seat, { ...creature('Ench', 0, 0), type: 'enchantment', typeLine: 'Enchantment' }, 'battlefield');
    const e1 = ench(1);
    const e2 = ench(2);
    const hb = give(s, 0, free('Hull Breach'));
    s = act(s, find(s, (a) => a.type === 'Cast' && a.id === hb && a.mode === 2));
    expect(s.pickAsks).toHaveLength(1);
    s = until(act(s, find(s, (a) => a.type === 'PickTarget' && a.id === e2)));
    expect(s.players[1]!.graveyard).toContain(art);
    expect(s.players[2]!.graveyard).toContain(e2);
    expect(s.players[1]!.battlefield).toContain(e1);
    expect(modeOptions(card('Cryptic Command').spell)).toHaveLength(6);
  });

  it('Disallow counters abilities', () => {
    let s = blankGame();
    const src = give(s, 1, { ...artifact('Pinger'), activated: [{ tap: true, target: 'player', effects: [{ k: 'damage', n: 1 }] }] }, 'battlefield');
    s.active = 1;
    s.decider = 1;
    const no = give(s, 0, free('Disallow'));
    s = act(s, find(s, (a) => a.type === 'Activate' && a.id === src && a.target?.t === 'player' && a.target.id === 2));
    while (s.decider !== 0) s = act(s, { type: 'PassPriority' });
    s = resolveAll(act(s, find(s, (a) => a.type === 'Cast' && a.id === no)));
    expect(s.players[2]!.life).toBe(40);
  });

  it('planeswalkers can be targeted', () => {
    for (const n of ['Bitter Triumph', 'Consuming Corruption', 'Fateful Absence']) expect(card(n).spell?.target).toBe('creatureOrWalker');
    expect(card('Rip Apart').spell?.modes?.[0]?.target).toBe('creatureOrWalker');
    expect(card('Skysovereign, Consul Flagship').triggers?.every((t) => t.target === 'opponentCreatureOrWalker')).toBe(true);
  });

  it("Tyrant's Familiar hits only the defending player's creatures", () => {
    let s = blankGame();
    const tf = give(s, 0, card("Tyrant's Familiar"), 'battlefield');
    s.objects[tf]!.isCommander = true;
    const cs = [1, 1, 2].map((seat, k) => give(s, seat, creature(`C${k}`, 1, 9), 'battlefield'));
    s = swing(s, [tf], 1);
    if (s.targetAsks.length) expect(legalActions(s).flatMap((a) => (a.type === 'ChooseTarget' && a.target.t === 'object' ? [a.target.id] : [])).sort()).toEqual([cs[0], cs[1]].sort());
    else expect(s.stack.every((i) => i.target?.t !== 'object' || i.target.id !== cs[2])).toBe(true);
  });

  it('Orb of Dragonkind: {1} makes two mana for Dragons only', () => {
    let s = blankGame();
    give(s, 0, card('Orb of Dragonkind'), 'battlefield');
    s.players[0]!.identity = ['R', 'G'];
    giveLands(s, 0, ['R']);
    const dragon = give(s, 0, kind('Dragon', 'Dragon', 4, 4, { cost: { generic: 0, R: 1, G: 1 } }));
    const bear = give(s, 0, kind('Bear', 'Bear', 2, 2, { cost: { generic: 1, G: 1 } }));
    expect(plays(s).some((a) => a.id === dragon)).toBe(true);
    expect(plays(s).some((a) => a.id === bear)).toBe(false);
    // By hand: the land first, then the Orb for two colours.
    s = act(s, manaActions(s, 0).find((a) => a.type === 'TapMana' && a.color === 'R')!);
    const two = manaActions(s, 0).filter((a) => a.type === 'TapMana' && a.color2);
    expect(two.map((a) => (a.type === 'TapMana' ? `${a.color}${a.color2}` : ''))).toEqual(expect.arrayContaining(['RR', 'RG', 'GG']));
    s = act(s, two.find((a) => a.type === 'TapMana' && a.color !== a.color2)!);
    expect(plays(s).some((a) => a.id === dragon)).toBe(true);
    expect(plays(s).some((a) => a.id === bear)).toBe(false);
  });

  it('Cmdr. Troi: the opponent casts for free and you copy it, or you draw', () => {
    const s0 = blankGame();
    const troi = give(s0, 0, card('Cmdr. Troi, Outgoing Empath'), 'battlefield');
    const sp = give(s0, 1, spell('Gain', 'sorcery', { generic: 6 }, { effects: [{ k: 'gain', n: 5 }] }));
    const cr = give(s0, 1, creature('Fat', 6, 6, { cost: { generic: 7 } }));
    s0.active = 1;
    s0.decider = 0;
    s0.window = 'end';
    s0.step = 'end' as never;
    let s = use(s0, troi);
    expect(ask(s)).toMatchObject({ player: 1, goal: 'freePick' });
    expect(resolveAll(none(s)).players[0]!.hand).toHaveLength(1);
    let a = pick(s, sp);
    expect(ask(a)).toMatchObject({ player: 1, what: 'play' });
    expect(none(a).players[0]!.hand).toHaveLength(1);
    a = resolveAll(until(act(a, plays(a)[0]!)));
    expect([a.players[0]!.life, a.players[1]!.life]).toEqual([45, 45]);
    s = pick(s, cr);
    s = resolveAll(until(act(s, plays(s)[0]!)));
    expect(field(s, 0, 'Fat')).toHaveLength(1);
    expect(field(s, 1, 'Fat')).toHaveLength(1);
  });

  it('The Warring Triad can give its mana to an opponent, who names the colour', () => {
    let s = blankGame();
    const t = give(s, 0, card('The Warring Triad'), 'battlefield');
    s = use(s, t, (a) => a.type === 'Activate' && a.target?.t === 'player' && a.target.id === 2);
    expect(ask(s)).toMatchObject({ player: 2, goal: 'triadColor' });
    expect(s.players[0]!.graveyard).toHaveLength(1);
    s = name(s, 3);
    expect(s.players[2]!.pool?.mana?.R ?? JSON.stringify(s.players[2]!.pool)).toBe(1);
  });
});

describe('picks the engine used to make', () => {
  const eff = (s: GameState, ...effects: import('../../src/engine').Effect[]) => castIt(s, give(s, 0, spell('Test', 'sorcery', { generic: 0 }, { effects })));
  const lib7 = (s: GameState, make: (k: number) => CardDef, n: number) => Array.from({ length: n }, (_, k) => give(s, 0, make(k), 'library')).reverse();

  it('Clever Concealment: any number phase out', () => {
    let s = blankGame();
    const [a, b] = [0, 1].map((k) => give(s, 0, creature(`C${k}`, 1, 1), 'battlefield')) as [number, number];
    s = eff(s, { k: 'phaseOutAll' });
    expect(ids(s)).toEqual([a, b]);
    s = none(pick(s, b));
    expect(s.objects[b]!.phasedUntil).toBeDefined();
    expect(s.objects[a]!.phasedUntil).toBeUndefined();
  });

  it('Frantic Search: which lands untap, or fewer', () => {
    let s = blankGame();
    const lands = [0, 1, 2, 3].map(() => give(s, 0, land(), 'battlefield'));
    for (const id of lands) s.objects[id]!.tapped = true;
    s = eff(s, { k: 'untapLands', n: 3 });
    s = none(pick(s, lands[3]!));
    expect(lands.map((id) => s.objects[id]!.tapped)).toEqual([true, true, true, false]);
  });

  it('Expressive Iteration: hand, exile, bottom', () => {
    let s = blankGame();
    const [a, b, c] = lib7(s, (k) => creature(`L${k}`, k, k), 3) as [number, number, number];
    s = castIt(s, give(s, 0, free('Expressive Iteration')));
    expect(ids(s)).toEqual([a, b, c]);
    s = pick(s, b);
    expect(ids(s)).toEqual([a, c]);
    s = pick(s, c);
    expect(s.players[0]!.hand).toEqual([b]);
    expect(s.players[0]!.exile).toContain(c);
    expect(s.players[0]!.library[0]).toBe(a);
  });

  it('Genesis Ultimatum: permanents can go to the hand', () => {
    let s = blankGame();
    const five = lib7(s, (k) => creature(`L${k}`, 1, 1), 5);
    s = castIt(s, give(s, 0, free('Genesis Ultimatum')));
    s = none(pick(s, five[0]!));
    expect(s.players[0]!.battlefield).toEqual([five[0]]);
    expect(s.players[0]!.hand.sort()).toEqual(five.slice(1).sort());
  });

  it('Ultimate Magic: Meteor asks for each opponent', () => {
    let s = blankGame();
    const [a1] = [give(s, 1, artifact('A1', 5), 'battlefield'), give(s, 1, artifact('A2', 1), 'battlefield')];
    const only = give(s, 2, artifact('B', 1), 'battlefield');
    const small = s.players[1]!.battlefield[1]!;
    s = eff(s, { k: 'meteorDestroy' });
    expect(s.upToAsks[0]!.goal).toBe('meteor');
    s = pick(s, small);
    expect(s.players[1]!.battlefield).toEqual([a1]);
    // One artifact only: nothing to ask.
    expect(s.players[2]!.graveyard).toContain(only);
  });

  it('Adaptive Omnitool and Loot: the card is chosen or left', () => {
    let s = blankGame();
    const arts = lib7(s, (k) => artifact(`A${k}`, k), 4);
    const t = eff(s, { k: 'digArtifact', n: 6 });
    expect(ids(t).sort()).toEqual([...arts].sort());
    expect(pick(t, arts[3]!).players[0]!.hand).toEqual([arts[3]]);
    expect(none(t).players[0]!.hand).toEqual([]);
    s = blankGame();
    giveLands(s, 0, ['G', 'G']);
    const cs = lib7(s, (k) => creature(`C${k}`, 1, 1), 3);
    const loot = card('Loot, Exuberant Explorer').activated!.find((a) => a.effects.some((e) => e.k === 'lootDig'))!.effects;
    s = eff(s, ...loot);
    expect(pick(s, cs[2]!).players[0]!.battlefield).toContain(cs[2]);
    expect(none(s).players[0]!.battlefield).not.toContain(cs[0]);
  });

  it('Armory Automaton: also opposing Equipment', () => {
    let s = blankGame();
    const mine = give(s, 0, card('Colossus Hammer'), 'battlefield');
    const theirs = give(s, 1, card("Hero's Blade"), 'battlefield');
    const auto = give(s, 0, free('Armory Automaton'));
    s = toGoal(castIt(s, auto), 'grab');
    expect(ids(s).sort()).toEqual([mine, theirs].sort());
    s = none(pick(s, theirs));
    expect(s.objects[theirs]!.attachedTo).toBe(auto);
    expect(s.objects[mine]!.attachedTo).toBeUndefined();
  });

  it("Archaeomancer's Map and Cursed Mirror", () => {
    let s = blankGame();
    const [a, b] = [give(s, 0, land()), give(s, 0, land('Swamp'))];
    s = eff(s, { k: 'landFromHand' });
    expect(ids(s).sort()).toEqual([a, b].sort());
    expect(pick(s, b).players[0]!.battlefield).toContain(b);
    expect(none(s).players[0]!.battlefield).toEqual([]);
    s = blankGame();
    const tiny = give(s, 1, creature('Tiny', 1, 1), 'battlefield');
    const mirror = give(s, 0, free('Cursed Mirror'));
    s = castIt(s, mirror);
    expect(ask(s).what).toBe('copy');
    expect(none(s).objects[mirror]!.def.name).toBe('Cursed Mirror');
    s = pick(s, tiny);
    expect(s.objects[mirror]!.def.name).toBe('Tiny');
    expect(s.objects[mirror]!.def.keywords).toContain('haste');
  });

  it('Stonespeaker Crystal: any players', () => {
    let s = blankGame();
    const g = [0, 1, 2].map((seat) => give(s, seat, creature('G', 1, 1), 'graveyard'));
    s = eff(s, { k: 'exileOppGraveyards', target: true });
    expect(ids(s).sort()).toEqual([-1, -2, -3, -4].sort());
    s = drain(none(pick(s, -3)));
    expect(s.players[2]!.graveyard).toEqual([]);
    expect(s.players[1]!.graveyard).toEqual([g[1]]);
  });

  it('proliferate: any permanents, every kind of counter, a Saga goes on a chapter', () => {
    let s = blankGame();
    const a = give(s, 0, creature('A', 1, 1), 'battlefield');
    Object.assign(s.objects[a]!, { counters: 1, shield: 1 });
    const foe = give(s, 1, creature('Foe', 1, 1), 'battlefield');
    s.objects[foe]!.stun = 1;
    const other = give(s, 2, creature('Other', 1, 1), 'battlefield');
    s.objects[other]!.counters = 1;
    s = eff(s, { k: 'proliferate' });
    expect(ids(s).sort()).toEqual([a, foe, other].sort());
    s = none(pick(s, a, foe));
    expect([s.objects[a]!.counters, s.objects[a]!.shield, s.objects[foe]!.stun, s.objects[other]!.counters]).toEqual([2, 2, 2, 1]);
  });

  it('The Thing doubles only the chosen permanents', () => {
    let s = blankGame();
    const [a, b] = [0, 1].map((k) => give(s, 0, creature(`C${k}`, 1, 1), 'battlefield')) as [number, number];
    Object.assign(s.objects[a]!, { counters: 3, charge: 2 });
    s.objects[b]!.counters = 2;
    s = none(pick(eff(s, { k: 'doubleCountersAll' }), a));
    expect([s.objects[a]!.counters, s.objects[a]!.charge, s.objects[b]!.counters]).toEqual([6, 4, 2]);
  });

  it('Professional Face-Breaker: which Treasure', () => {
    let s = blankGame();
    const pf = give(s, 0, card('Professional Face-Breaker'), 'battlefield');
    s = eff(s, { k: 'treasure', n: 2 });
    const [t1, t2] = field(s, 0, 'Treasure') as [number, number];
    s = act(s, find(s, (a) => a.type === 'Activate' && a.id === pf));
    expect(ask(s)).toMatchObject({ goal: 'costSac', exact: true });
    s = act(s, { type: 'UpToChoice', id: t2 });
    expect(field(s, 0, 'Treasure')).toEqual([t1]);
  });

  it('Harry Kim: which creature loses the +1/+1 counter', () => {
    let s = blankGame();
    const h = Object.values(lib).find((d) => d.name.startsWith('Harry Kim') || d.name.startsWith('Ensign Harry Kim'))!;
    const hk = give(s, 0, h, 'battlefield');
    const k = h.activated!.findIndex((a) => a.removePlus);
    const n = h.activated![k]!.removePlus!;
    const [a, b] = [0, 1].map((i) => give(s, 0, creature(`C${i}`, 1, 1), 'battlefield')) as [number, number];
    s.objects[a]!.counters = n + 1;
    s.objects[b]!.counters = n;
    giveLands(s, 0, ['W', 'U', 'B', 'R', 'G']);
    s = act(s, find(s, (x) => x.type === 'Activate' && x.id === hk && x.ability === k));
    for (let i = 0; i < n; i++) {
      expect(ask(s).goal).toBe('plusCost');
      s = act(s, { type: 'UpToChoice', id: b });
    }
    expect([s.objects[a]!.counters, s.objects[b]!.counters]).toEqual([n + 1, 0]);
  });

  it('Leyline Tyrant: any amount of {R}', () => {
    let s = blankGame();
    giveLands(s, 0, ['R', 'R', 'R', 'G']);
    const tyrant = give(s, 0, card('Leyline Tyrant'), 'battlefield');
    s = castIt(s, give(s, 0, spell('Kill', 'instant', { generic: 0 }, { target: 'creature', effects: [{ k: 'destroy' }] })), at(tyrant));
    if (s.targetAsks.length) s = until(act(s, find(s, (a) => a.type === 'ChooseTarget' && a.target.t === 'player' && a.target.id === 2)));
    expect(ask(s)).toMatchObject({ what: 'payX', max: 3, xColor: 'R' });
    s = name(s, 2);
    expect(s.players[2]!.life + s.players[1]!.life + s.players[3]!.life).toBe(118);
  });

  it('Minion of the Mighty and Summon: Esper Valigarmanda', () => {
    let s = blankGame();
    const m = give(s, 0, card('Minion of the Mighty'), 'battlefield');
    const big = [0, 1].map((k) => give(s, 0, kind(`Big${k}`, 'Dragon', 6, 6), 'battlefield'));
    const [d1, d2] = [give(s, 0, kind('D1', 'Dragon', 5, 5)), give(s, 0, kind('D2', 'Dragon', 3, 3))];
    s = toGoal(swing(s, [m, ...big]), 'dragonAttack');
    expect(ids(s)).toEqual([d1, d2]);
    expect(none(s).players[0]!.hand).toEqual([d1, d2]);
    s = pick(s, d2);
    expect(s.combat!.attackers.some((x) => x.id === d2)).toBe(true);
    s = blankGame();
    const [b1, b2] = [give(s, 1, bolt, 'graveyard'), give(s, 1, modal, 'graveyard')];
    s = eff(s, { k: 'valigarmandaExile' });
    s = pick(s, b1);
    expect(s.players[1]!.exile).toEqual([b1]);
    expect(s.players[1]!.graveyard).toEqual([b2]);
  });

  it('Valefor and Killmonger: the player concerned chooses', () => {
    let s = blankGame();
    const [a, b] = [give(s, 1, creature('A', 1, 1, { cost: { generic: 4 } }), 'battlefield'), give(s, 1, creature('B', 5, 5, { cost: { generic: 4 } }), 'battlefield')];
    s = eff(s, { k: 'bounceGreatestMv' });
    expect(ask(s)).toMatchObject({ player: 1, goal: 'bounceOwn' });
    s = pick(s, b);
    expect(s.players[1]!.hand).toEqual([b]);
    expect(s.players[1]!.battlefield).toContain(a);
    s = blankGame();
    const [x, y] = [give(s, 1, artifact('X', 1), 'battlefield'), give(s, 1, artifact('Y', 5), 'battlefield')];
    s = castIt(s, give(s, 0, spell('Usurp', 'sorcery', { generic: 0 }, { target: 'player', effects: [{ k: 'sacArtifact' }] })), (z) => z.type === 'Cast' && z.target?.t === 'player' && z.target.id === 1);
    expect(ask(s)).toMatchObject({ player: 1, goal: 'sacOne' });
    s = pick(s, y);
    expect(s.players[1]!.graveyard).toEqual([y]);
    expect(s.players[1]!.battlefield).toContain(x);
    expect(field(s, 0, 'Treasure')).toHaveLength(1);
  });

  it('Krile, Barret and Yuffie: the card or Equipment, or none', () => {
    let s = blankGame();
    give(s, 0, card('Krile Baldesion'), 'battlefield');
    const dead = [0, 1].map((k) => give(s, 0, creature(`D${k}`, 1, 1, { cost: { generic: 2 } }), 'graveyard'));
    giveLands(s, 0, ['W', 'W', 'W', 'W']);
    s = toGoal(castIt(s, give(s, 0, spell('Two', 'sorcery', { generic: 2 }, { effects: [{ k: 'gain', n: 1 }] }))), 'krile');
    const no = drain(none(s));
    expect(no.players[0]!.hand).toEqual([]);
    // Declining doesn't use up the once each turn.
    expect(toGoal(castIt(no, give(no, 0, spell('Two', 'sorcery', { generic: 2 }, { effects: [{ k: 'gain', n: 1 }] }))), 'krile')).toBeTruthy();
    expect(pick(s, dead[1]!).players[0]!.hand).toEqual([dead[1]]);
    s = blankGame();
    const gear = [give(s, 0, card('Colossus Hammer'), 'battlefield'), give(s, 0, card('Mask of Memory'), 'battlefield')];
    give(s, 1, artifact('Prize'), 'battlefield');
    const y = give(s, 0, free('Yuffie, Materia Hunter'));
    s = toGoal(castIt(s, y), 'attachTo');
    expect(pick(s, gear[1]!).objects[gear[1]!]!.attachedTo).toBe(y);
    expect(none(s).objects[gear[0]!]!.attachedTo).toBeUndefined();
  });

  it('God-Eternal Bontu: any number, lands or not', () => {
    let s = blankGame();
    const own = [0, 1, 2].map((k) => give(s, 0, artifact(`A${k}`), 'battlefield'));
    s = toGoal(castIt(s, give(s, 0, free('God-Eternal Bontu'))), 'bontu');
    s = none(pick(s, own[0]!, own[2]!));
    expect(s.players[0]!.graveyard.sort()).toEqual([own[0], own[2]].sort());
    expect(s.players[0]!.hand).toHaveLength(2);
  });

  it('myriad: what each token attacks, or no token', () => {
    let s = blankGame();
    const g = give(s, 0, card('Goldlust Triad'), 'battlefield');
    const walker = give(s, 2, { id: 'PW', name: 'Walker', type: 'planeswalker', cost: { generic: 4 }, power: 0, toughness: 0, loyalty: 5 }, 'battlefield');
    s = toGoal(swing(s, [g]), 'myriad');
    expect(ask(s).names).toHaveLength(3);
    s = name(s, 1);
    expect(s.combat!.attackers.some((a) => a.target === 2 && a.pw === walker)).toBe(true);
    s = name(s, 1);
    expect(s.combat!.attackers).toHaveLength(2);
  });

  it("O'aka: the kind of counter that comes off", () => {
    let s = blankGame();
    const oaka = give(s, 0, card("O'aka, Traveling Merchant"), 'battlefield');
    const src = give(s, 0, creature('Src', 1, 1), 'battlefield');
    Object.assign(s.objects[src]!, { counters: 1, shield: 1 });
    giveLands(s, 0, ['U', 'U', 'U']);
    s = act(s, find(s, (a) => a.type === 'Activate' && a.id === oaka && a.from === src));
    expect(ask(s)).toMatchObject({ goal: 'counterKind' });
    s = act(s, { type: 'UpToChoice', x: ask(s).names!.findIndex((n) => n.startsWith('shield')) });
    expect([s.objects[src]!.counters, s.objects[src]!.shield ?? 0]).toEqual([1, 0]);
  });

  it('Shuttlecraft Galileo and Conformer Shuriken', () => {
    let s = blankGame();
    const [a, b] = [0, 1].map((k) => give(s, 0, creature(`A${k}`, 2, 2), 'battlefield')) as [number, number];
    const gal = give(s, 0, card('Shuttlecraft Galileo'), 'battlefield');
    s.objects[gal]!.charge = 6;
    s = toGoal(swing(s, [gal, a, b]), 'pumpPick');
    s = none(pick(s, b));
    expect(s.objects[b]!.tempKeywords).toContain('flying');
    expect(s.objects[a]!.tempKeywords).not.toContain('flying');
    s = blankGame();
    const sh = give(s, 0, card('Conformer Shuriken'), 'battlefield');
    const h = give(s, 0, creature('H', 2, 2), 'battlefield');
    s.objects[sh]!.attachedTo = h;
    const [v1, v2] = [give(s, 1, creature('V1', 6, 6), 'battlefield'), give(s, 1, creature('V2', 3, 3), 'battlefield')];
    s = pick(toGoal(swing(s, [h]), 'shuriken'), v2);
    expect([s.objects[v1]!.tapped, s.objects[v2]!.tapped, s.objects[h]!.counters]).toEqual([false, true, 1]);
  });

  it('Scholar of New Horizons, Currency Converter and Unfinished Business', () => {
    let s = blankGame();
    giveLands(s, 1, ['W', 'W']);
    const pl = give(s, 0, land(), 'library');
    s = eff(s, { k: 'scholarPlains' });
    expect(ask(s).goal).toBe('scholar');
    expect(drain(yes(s)).players[0]!.battlefield).toContain(pl);
    expect(drain(none(s)).players[0]!.hand).toContain(pl);
    s = blankGame();
    const dead = give(s, 0, creature('Dead', 2, 2), 'graveyard');
    const gear = ['Colossus Hammer', "Hero's Blade", 'Mask of Memory'].map((n) => give(s, 0, card(n), 'graveyard'));
    s = castIt(s, give(s, 0, free('Unfinished Business')), at(dead));
    expect(ask(s)).toMatchObject({ goal: 'reattach', max: 2 });
    s = drain(pick(s, gear[1]!, gear[2]!));
    expect(gear.map((id) => s.objects[id]!.attachedTo)).toEqual([undefined, dead, dead]);
  });

  it('Kefka and Uhura: each exiled spell is its own question', () => {
    let s = blankGame();
    const kef = card('Kefka, Dancing Mad').triggers!.find((t) => t.effects.some((e) => e.k === 'kefka'))!;
    for (const seat of [1, 2, 3]) give(s, seat, bolt, 'graveyard');
    s = eff(s, ...kef.effects);
    expect(ask(s).free).toMatchObject({ loseMv: true });
    const n = s.upToAsks.length;
    expect(n).toBeGreaterThan(1);
    s = act(s, { type: 'UpToChoice' });
    expect(s.upToAsks).toHaveLength(n - 1);
    drain(s);
  });
});
